import { randomBytes } from "crypto";

import editablePagesConfig from "../../src/_data/editablePagesConfig.json";

type EditMarkdownRequest = {
  path: string;
  body: string;
  expectedKey: string;
  editToken: string;
  summary: string;
};

type HandlerEvent = {
  httpMethod: string;
  body: string | null;
  headers: Record<string, string | undefined>;
};

type HandlerResponse = {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
};

type EditablePageConfigEntry = {
  repoPath: string;
  fallbackLabel: string;
};

const corsHeaders: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const responseHeaders: Record<string, string> = {
  ...corsHeaders,
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};

const normalizeEditablePagesConfig = (raw: unknown): EditablePageConfigEntry[] => {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) return null;
      const record = item as Record<string, unknown>;
      const repoPath = typeof record.repoPath === "string" ? record.repoPath.trim() : "";
      const fallbackLabel = typeof record.fallbackLabel === "string" ? record.fallbackLabel.trim() : "";
      if (!repoPath) return null;
      return { repoPath, fallbackLabel };
    })
    .filter((item): item is EditablePageConfigEntry => Boolean(item));
};

const allowedPaths = new Set<string>(normalizeEditablePagesConfig(editablePagesConfig).map((page) => page.repoPath));

const jsonResponse = (statusCode: number, body: Record<string, unknown>): HandlerResponse => {
  return {
    statusCode,
    headers: responseHeaders,
    body: JSON.stringify(body),
  };
};

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
};

const normalizeString = (value: unknown): string => {
  if (value == null) return "";
  return String(value);
};

const parseJsonBody = (body: string | null): { ok: true; value: unknown } | { ok: false; error: string } => {
  if (!body) return { ok: true, value: null };
  try {
    return { ok: true, value: JSON.parse(body) as unknown };
  } catch {
    return { ok: false, error: "Invalid JSON body." };
  }
};

const normalizeRequest = (raw: unknown): { ok: true; value: EditMarkdownRequest } | { ok: false; error: string } => {
  if (!isRecord(raw)) return { ok: false, error: "Invalid JSON payload." };

  const pagePath = normalizeString(raw.path).trim();
  const body = normalizeString(raw.body);
  const expectedKey = normalizeString(raw.expectedKey).trim();
  const editToken = normalizeString(raw.editToken);
  const summary = normalizeString(raw.summary);

  if (!pagePath) return { ok: false, error: "Missing field: path." };
  if (!allowedPaths.has(pagePath)) return { ok: false, error: "This page is not editable." };
  if (!expectedKey) return { ok: false, error: "Missing field: expectedKey." };

  return {
    ok: true,
    value: {
      path: pagePath,
      body,
      expectedKey,
      editToken,
      summary,
    },
  };
};

const fnv1a64Hex = (input: string): string => {
  const data = Buffer.from(input, "utf8");
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;

  for (const byte of data) {
    hash ^= BigInt(byte);
    hash = (hash * prime) & 0xffffffffffffffffn;
  }

  return hash.toString(16).padStart(16, "0");
};

const normalizeHashText = (text: string): string => {
  return text.replace(/\r\n/g, "\n");
};

const computeTextKey = (text: string): string => {
  return fnv1a64Hex(normalizeHashText(text));
};

const splitFrontMatter = (markdown: string): { frontMatter: string; body: string } => {
  const match = markdown.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/);
  if (!match) return { frontMatter: "", body: markdown };
  const frontMatter = match[0];
  return { frontMatter, body: markdown.slice(frontMatter.length) };
};

const normalizeLineEndings = (text: string, newline: "\n" | "\r\n"): string => {
  const asLf = text.replace(/\r\n/g, "\n");
  return newline === "\r\n" ? asLf.replace(/\n/g, "\r\n") : asLf;
};

const stripTrailingNewline = (text: string): string => {
  if (text.endsWith("\r\n")) return text.slice(0, -2);
  if (text.endsWith("\n")) return text.slice(0, -1);
  return text;
};

const ensureTrailingNewline = (text: string, newline: "\n" | "\r\n"): string => {
  if (text.endsWith("\n")) return text;
  return `${text}${newline}`;
};

const truncateForLog = (value: string, limit: number): string => {
  if (value.length <= limit) return value;
  return `${value.slice(0, limit)}…`;
};

const formatGitLabError = (body: unknown, status: number): string => {
  if (typeof body === "string") {
    const trimmed = body.trim();
    if (trimmed) return `${truncateForLog(trimmed, 600)} (status ${status}).`;
  }

  if (isRecord(body)) {
    const message = body.message;
    if (typeof message === "string" && message.trim()) return `${truncateForLog(message.trim(), 600)} (status ${status}).`;
    if (message != null) {
      return `${truncateForLog(JSON.stringify(message), 600)} (status ${status}).`;
    }

    const errorDescription = body.error_description;
    if (typeof errorDescription === "string" && errorDescription.trim()) {
      return `${truncateForLog(errorDescription.trim(), 600)} (status ${status}).`;
    }

    const error = body.error;
    if (typeof error === "string" && error.trim()) return `${truncateForLog(error.trim(), 600)} (status ${status}).`;
    if (error != null) return `${truncateForLog(JSON.stringify(error), 600)} (status ${status}).`;

    return `${truncateForLog(JSON.stringify(body), 600)} (status ${status}).`;
  }

  return `GitLab request failed (status ${status}).`;
};

const gitlabFetchJson = async (
  url: string,
  init: RequestInit,
): Promise<{ ok: true; value: unknown } | { ok: false; status: number; error: string; details: unknown }> => {
  const response = await fetch(url, init);
  const contentType = response.headers.get("content-type") || "";
  const body: unknown = await (async () => {
    if (!contentType.includes("application/json")) return response.text();
    try {
      return await response.json();
    } catch {
      return response.text();
    }
  })();

  if (!response.ok) {
    const error = formatGitLabError(body, response.status);
    console.error("GitLab request failed.", { url, status: response.status, body });
    return { ok: false, status: response.status, error, details: body };
  }

  return { ok: true, value: body };
};

const buildTitle = (pagePath: string, summary: string): string => {
  const trimmed = summary.trim();
  if (trimmed) return trimmed;
  if (pagePath === "src/index.md") return "Update page: home";
  const fileName = pagePath.split("/").slice(-1)[0] || pagePath;
  const baseName = fileName.replace(/\.md$/i, "");
  return `Update page: ${baseName}`;
};

export const handler = async (event: HandlerEvent): Promise<HandlerResponse> => {
  if (event.httpMethod === "OPTIONS") {
    return {
      statusCode: 204,
      headers: corsHeaders,
      body: "",
    };
  }

  if (event.httpMethod !== "POST") {
    return jsonResponse(405, { error: "Method not allowed." });
  }

  const parsedBody = parseJsonBody(event.body);
  if (!parsedBody.ok) return jsonResponse(400, { error: parsedBody.error });

  const normalized = normalizeRequest(parsedBody.value);
  if (!normalized.ok) return jsonResponse(400, { error: normalized.error });

  const editSiteToken = process.env.EDIT_SITE_TOKEN;
  if (!editSiteToken) return jsonResponse(500, { error: "Server not configured (missing EDIT_SITE_TOKEN)." });
  if (normalized.value.editToken !== editSiteToken) return jsonResponse(401, { error: "Invalid edit token." });

  const gitlabToken = process.env.GITLAB_TOKEN;
  const gitlabProject = process.env.GITLAB_PROJECT || process.env.GITLAB_PROJECT_ID;
  if (!gitlabToken) return jsonResponse(500, { error: "Server not configured (missing GITLAB_TOKEN)." });
  if (!gitlabProject) return jsonResponse(500, { error: "Server not configured (missing GITLAB_PROJECT or GITLAB_PROJECT_ID)." });

  const apiBase = process.env.GITLAB_API_BASE || "https://gitlab.com/api/v4";
  const targetBranch = process.env.GITLAB_TARGET_BRANCH || "main";

  const editFlow = normalizeString(process.env.GITLAB_EDIT_FLOW).trim().toLowerCase();
  const directCommit = editFlow === "commit" || editFlow === "direct";

  const title = buildTitle(normalized.value.path, normalized.value.summary);
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const randomSuffix = randomBytes(4).toString("hex");
  const branchName = `site-edits/pages/${timestamp}-${randomSuffix}`;

  const projectId = encodeURIComponent(gitlabProject);
  const filePath = encodeURIComponent(normalized.value.path);

  const fileUrl = `${apiBase}/projects/${projectId}/repository/files/${filePath}?ref=${encodeURIComponent(targetBranch)}`;
  const fileResult = await gitlabFetchJson(fileUrl, {
    method: "GET",
    headers: {
      "PRIVATE-TOKEN": gitlabToken,
    },
  });

  if (!fileResult.ok) {
    return jsonResponse(502, { error: `GitLab file fetch failed: ${fileResult.error}` });
  }

  if (!isRecord(fileResult.value) || typeof fileResult.value.content !== "string") {
    return jsonResponse(502, { error: "Unexpected GitLab file response." });
  }

  const existingMarkdown = Buffer.from(fileResult.value.content, "base64").toString("utf8");
  const existingUsesCrlf = existingMarkdown.includes("\r\n");
  const existingEndsWithNewline = existingMarkdown.endsWith("\n");
  const newline: "\n" | "\r\n" = existingUsesCrlf ? "\r\n" : "\n";

  const { frontMatter, body } = splitFrontMatter(existingMarkdown);
  const currentKey = computeTextKey(body);
  if (!currentKey) return jsonResponse(502, { error: "Unable to validate page content." });
  if (currentKey !== normalized.value.expectedKey) {
    return jsonResponse(409, { error: "This page has changed since you loaded it. Refresh and try again." });
  }

  const updatedBody = normalizeLineEndings(normalized.value.body, newline);
  let updatedMarkdown = `${frontMatter}${updatedBody}`;

  if (existingEndsWithNewline) {
    updatedMarkdown = ensureTrailingNewline(updatedMarkdown, newline);
  } else {
    updatedMarkdown = stripTrailingNewline(updatedMarkdown);
  }

  if (updatedMarkdown === existingMarkdown) {
    return jsonResponse(400, { error: "No changes detected." });
  }

  const commitUrl = `${apiBase}/projects/${projectId}/repository/commits`;
  const commitBody: Record<string, unknown> = {
    branch: directCommit ? targetBranch : branchName,
    commit_message: title,
    actions: [
      {
        action: "update",
        file_path: normalized.value.path,
        content: updatedMarkdown,
      },
    ],
  };

  if (!directCommit) {
    commitBody.start_branch = targetBranch;
  }

  const commitResult = await gitlabFetchJson(commitUrl, {
    method: "POST",
    headers: {
      "PRIVATE-TOKEN": gitlabToken,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(commitBody),
  });

  if (!commitResult.ok) {
    return jsonResponse(502, { error: `GitLab commit failed: ${commitResult.error}` });
  }

  if (directCommit) {
    const commitWebUrl = isRecord(commitResult.value) && typeof commitResult.value.web_url === "string"
      ? commitResult.value.web_url
      : "";
    return jsonResponse(200, {
      commitUrl: commitWebUrl,
      branch: targetBranch,
      title,
      path: normalized.value.path,
    });
  }

  const mrUrl = `${apiBase}/projects/${projectId}/merge_requests`;
  const mrResult = await gitlabFetchJson(mrUrl, {
    method: "POST",
    headers: {
      "PRIVATE-TOKEN": gitlabToken,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      source_branch: branchName,
      target_branch: targetBranch,
      title,
      description: `Submitted from /edit-pages.\n\nFile: ${normalized.value.path}`,
      remove_source_branch: true,
    }),
  });

  if (!mrResult.ok) {
    return jsonResponse(502, { error: `GitLab merge request failed: ${mrResult.error}` });
  }

  if (!isRecord(mrResult.value) || typeof mrResult.value.web_url !== "string") {
    return jsonResponse(502, { error: "Unexpected GitLab merge request response." });
  }

  return jsonResponse(200, {
    mergeRequestUrl: mrResult.value.web_url,
    branch: branchName,
    title,
    path: normalized.value.path,
  });
};
