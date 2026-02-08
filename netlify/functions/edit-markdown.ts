import { randomBytes, timingSafeEqual } from "crypto";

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

const baseHeaders: Record<string, string> = {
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

const jsonResponse = (statusCode: number, body: Record<string, unknown>, headers: Record<string, string>): HandlerResponse => {
  return {
    statusCode,
    headers: {
      ...baseHeaders,
      ...headers,
    },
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

const isJsonContentType = (value: string | undefined): boolean => {
  if (!value) return false;
  return value.split(";")[0].trim().toLowerCase() === "application/json";
};

const splitEnvList = (value: string | undefined): string[] => {
  if (!value) return [];
  return value
    .split(/[\s,]+/g)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
};

const normalizeOrigin = (value: string): string => {
  return value.trim().replace(/\/+$/g, "");
};

const allowedOrigins = (() => {
  const origins = new Set<string>();

  const addOrigin = (origin: string | undefined): void => {
    if (!origin) return;
    const normalized = normalizeOrigin(origin);
    if (!normalized) return;
    origins.add(normalized);
  };

  splitEnvList(process.env.EDIT_ALLOWED_ORIGINS).forEach((origin) => addOrigin(origin));
  addOrigin(process.env.URL);
  addOrigin(process.env.DEPLOY_URL);
  addOrigin(process.env.DEPLOY_PRIME_URL);

  const isDev = normalizeString(process.env.NETLIFY_DEV).trim().toLowerCase() === "true"
    || normalizeString(process.env.CONTEXT).trim().toLowerCase() === "dev";
  if (isDev) {
    addOrigin("http://localhost:8888");
    addOrigin("http://127.0.0.1:8888");
    addOrigin("http://localhost:8080");
    addOrigin("http://127.0.0.1:8080");
  }

  return origins;
})();

const buildCorsHeaders = (origin: string | undefined): Record<string, string> => {
  if (!origin) return {};

  const normalized = normalizeOrigin(origin);
  if (!normalized || !allowedOrigins.has(normalized)) return {};

  return {
    "Access-Control-Allow-Origin": normalized,
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
};

const tokensMatch = (provided: string, expected: string): boolean => {
  const providedBytes = Buffer.from(provided, "utf8");
  const expectedBytes = Buffer.from(expected, "utf8");
  if (providedBytes.length !== expectedBytes.length) return false;
  return timingSafeEqual(providedBytes, expectedBytes);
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
  const corsHeaders = buildCorsHeaders(event.headers.origin || event.headers.Origin);
  const json = (statusCode: number, body: Record<string, unknown>): HandlerResponse => jsonResponse(statusCode, body, corsHeaders);

  if (event.httpMethod === "OPTIONS") {
    return {
      statusCode: 204,
      headers: {
        ...corsHeaders,
        "Cache-Control": "no-store",
      },
      body: "",
    };
  }

  if (event.httpMethod !== "POST") {
    return json(405, { error: "Method not allowed." });
  }

  if (!isJsonContentType(event.headers["content-type"] || event.headers["Content-Type"])) {
    return json(415, { error: "Content-Type must be application/json." });
  }

  const parsedBody = parseJsonBody(event.body);
  if (!parsedBody.ok) return json(400, { error: parsedBody.error });

  const normalized = normalizeRequest(parsedBody.value);
  if (!normalized.ok) return json(400, { error: normalized.error });

  const editSiteToken = process.env.EDIT_SITE_TOKEN;
  if (!editSiteToken) return json(500, { error: "Server not configured (missing EDIT_SITE_TOKEN)." });
  if (!tokensMatch(normalized.value.editToken, editSiteToken)) return json(401, { error: "Invalid edit token." });

  const gitlabToken = process.env.GITLAB_TOKEN;
  const gitlabProject = process.env.GITLAB_PROJECT || process.env.GITLAB_PROJECT_ID;
  if (!gitlabToken) return json(500, { error: "Server not configured (missing GITLAB_TOKEN)." });
  if (!gitlabProject) return json(500, { error: "Server not configured (missing GITLAB_PROJECT or GITLAB_PROJECT_ID)." });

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
    return json(502, { error: `GitLab file fetch failed: ${fileResult.error}` });
  }

  if (!isRecord(fileResult.value) || typeof fileResult.value.content !== "string") {
    return json(502, { error: "Unexpected GitLab file response." });
  }

  const existingMarkdown = Buffer.from(fileResult.value.content, "base64").toString("utf8");
  const existingUsesCrlf = existingMarkdown.includes("\r\n");
  const existingEndsWithNewline = existingMarkdown.endsWith("\n");
  const newline: "\n" | "\r\n" = existingUsesCrlf ? "\r\n" : "\n";

  const { frontMatter, body } = splitFrontMatter(existingMarkdown);
  const currentKey = computeTextKey(body);
  if (!currentKey) return json(502, { error: "Unable to validate page content." });
  if (currentKey !== normalized.value.expectedKey) {
    return json(409, { error: "This page has changed since you loaded it. Refresh and try again." });
  }

  const updatedBody = normalizeLineEndings(normalized.value.body, newline);
  let updatedMarkdown = `${frontMatter}${updatedBody}`;

  if (existingEndsWithNewline) {
    updatedMarkdown = ensureTrailingNewline(updatedMarkdown, newline);
  } else {
    updatedMarkdown = stripTrailingNewline(updatedMarkdown);
  }

  if (updatedMarkdown === existingMarkdown) {
    return json(400, { error: "No changes detected." });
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
    return json(502, { error: `GitLab commit failed: ${commitResult.error}` });
  }

  if (directCommit) {
    const commitWebUrl = isRecord(commitResult.value) && typeof commitResult.value.web_url === "string"
      ? commitResult.value.web_url.trim()
      : "";
    const responseBody: Record<string, unknown> = {
      branch: targetBranch,
      targetProject: gitlabProject,
      targetBranch,
      title,
      path: normalized.value.path,
    };
    if (commitWebUrl) responseBody.commitUrl = commitWebUrl;

    console.info("Edit markdown succeeded.", {
      flow: "direct-commit",
      project: gitlabProject,
      path: normalized.value.path,
      targetBranch,
      commitUrl: commitWebUrl || null,
    });

    return json(200, responseBody);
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
    return json(502, { error: `GitLab merge request failed: ${mrResult.error}` });
  }

  if (!isRecord(mrResult.value) || typeof mrResult.value.web_url !== "string" || !mrResult.value.web_url.trim()) {
    return json(502, { error: "Unexpected GitLab merge request response." });
  }

  const mergeRequestUrl = mrResult.value.web_url.trim();

  console.info("Edit markdown succeeded.", {
    flow: "merge-request",
    project: gitlabProject,
    path: normalized.value.path,
    sourceBranch: branchName,
    targetBranch,
    mergeRequestUrl,
  });

  return json(200, {
    mergeRequestUrl,
    branch: branchName,
    targetProject: gitlabProject,
    targetBranch,
    title,
    path: normalized.value.path,
  });
};
