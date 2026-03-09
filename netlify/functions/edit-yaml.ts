import { randomBytes, randomInt, timingSafeEqual } from "crypto";
import jsYaml from "js-yaml";

type EditTarget = "participants" | "schedule" | "vendors";
type EditMode = "create" | "update";

type EditMatch = {
  field: string;
  value: string;
};

type EditRequest = {
  target: EditTarget;
  mode: EditMode;
  index: number | null;
  record: Record<string, unknown>;
  match: EditMatch | null;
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

type GitLabTargetConfig = {
  filePath: string;
  labelField: string;
  requiredFields: string[];
  allowedFields: string[];
  booleanFields: string[];
  arrayFields: string[];
  noun: string;
};

const baseHeaders: Record<string, string> = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};

const targetConfigs: Record<EditTarget, GitLabTargetConfig> = {
  participants: {
    filePath: "src/_data/programparticipants.yaml",
    labelField: "name",
    requiredFields: ["name", "filename"],
    allowedFields: ["name", "guestofhonor", "filename", "description", "website1", "website2"],
    booleanFields: ["guestofhonor"],
    arrayFields: [],
    noun: "participant",
  },
  schedule: {
    filePath: "src/_data/schedule.yaml",
    labelField: "title",
    requiredFields: ["title"],
    allowedFields: ["title", "datetime", "room", "AV", "programparticipants", "tags", "description", "published"],
    booleanFields: ["published"],
    arrayFields: ["programparticipants", "tags"],
    noun: "schedule item",
  },
  vendors: {
    filePath: "src/_data/vendors.yaml",
    labelField: "business_name",
    requiredFields: ["business_name"],
    allowedFields: ["business_name", "contact_person", "category", "description"],
    booleanFields: [],
    arrayFields: [],
    noun: "vendor",
  },
};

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

const isEditTarget = (value: unknown): value is EditTarget => {
  return value === "participants" || value === "schedule" || value === "vendors";
};

const isEditMode = (value: unknown): value is EditMode => {
  return value === "create" || value === "update";
};

const isJsonContentType = (value: string | undefined): boolean => {
  if (!value) return false;
  return value.split(";")[0].trim().toLowerCase() === "application/json";
};

const normalizeString = (value: unknown): string => {
  if (value == null) return "";
  return String(value);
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

const normalizeBoolean = (value: unknown): boolean => {
  if (typeof value === "boolean") return value;
  if (typeof value === "string") return value.trim().toLowerCase() === "true";
  if (typeof value === "number") return value !== 0;
  return Boolean(value);
};

const normalizeStringArray = (value: unknown): string[] => {
  if (Array.isArray(value)) {
    return value
      .map((item) => normalizeString(item).trim())
      .filter((item) => item.length > 0);
  }
  const single = normalizeString(value).trim();
  return single ? [single] : [];
};

const normalizeScheduleAv = (value: unknown): "yes" | "no" | "maybe" => {
  const normalized = normalizeString(value).trim().toLowerCase();
  if (normalized === "yes") return "yes";
  if (normalized === "no") return "no";
  if (normalized === "maybe") return "maybe";
  return "maybe";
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

const computeRecordKey = (target: EditTarget, record: unknown): string => {
  if (!isRecord(record)) return "";
  const normalized = normalizeRecordForTarget(target, record);
  return fnv1a64Hex(JSON.stringify(normalized));
};

const recordMatches = (record: unknown, match: EditMatch): boolean => {
  if (!isRecord(record)) return false;
  const actual = normalizeString(record[match.field]).trim();
  return actual === match.value;
};

type YamlListSegment = {
  body: string;
  trailing: string;
};

const splitYamlListSegments = (yamlText: string): { prefix: string; segments: YamlListSegment[] } | null => {
  const startPattern = /^- /gm;
  const starts: number[] = [];
  let match: RegExpExecArray | null = startPattern.exec(yamlText);

  while (match) {
    starts.push(match.index);
    match = startPattern.exec(yamlText);
  }

  if (starts.length === 0) return null;

  const prefix = yamlText.slice(0, starts[0]);
  const segments = starts.map((start, index) => {
    const end = starts[index + 1] ?? yamlText.length;
    const slice = yamlText.slice(start, end);
    const trailingMatch = slice.match(/(\s*)$/);
    const trailing = trailingMatch?.[1] ?? "";
    const body = trailing.length > 0 ? slice.slice(0, slice.length - trailing.length) : slice;
    return { body, trailing };
  });

  return { prefix, segments };
};

const inferItemSeparator = (segments: YamlListSegment[]): string => {
  const separators = segments.slice(0, -1).map((segment) => segment.trailing).filter((sep) => sep.length > 0);
  if (separators.length === 0) return "\n";

  const counts = new Map<string, number>();
  separators.forEach((sep) => counts.set(sep, (counts.get(sep) ?? 0) + 1));

  let best = separators[0];
  let bestCount = counts.get(best) ?? 0;

  counts.forEach((count, sep) => {
    if (count > bestCount) {
      best = sep;
      bestCount = count;
    }
  });

  return best || "\n";
};

const escapeYamlDoubleQuoted = (value: string): string => {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/"/g, "\\\"")
    .replace(/\r?\n/g, " ");
};

const yamlDoubleQuoted = (value: string): string => {
  return `"${escapeYamlDoubleQuoted(value)}"`;
};

const yamlScalar = (value: string): string => {
  const trimmed = value.trim();
  if (!trimmed) return "\"\"";
  if (/[\r\n\t]/.test(value)) return yamlDoubleQuoted(trimmed);
  if (/^\s|\s$/.test(value)) return yamlDoubleQuoted(value);
  if (trimmed.startsWith("-") || trimmed.startsWith("?") || trimmed.startsWith(":")) return yamlDoubleQuoted(trimmed);
  if (trimmed.includes(": ")) return yamlDoubleQuoted(trimmed);
  if (trimmed.includes("#")) return yamlDoubleQuoted(trimmed);
  return trimmed;
};

const wrapFoldedLines = (value: string, width: number): string[] => {
  const normalized = value.replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];

  const paragraphs = normalized.split(/\n\s*\n/g);
  /** @type {string[]} */
  const lines: string[] = [];

  paragraphs.forEach((paragraph, paragraphIndex) => {
    const words = paragraph
      .replace(/\s+/g, " ")
      .trim()
      .split(" ")
      .filter((word) => word.length > 0);

    let currentLine = "";
    words.forEach((word) => {
      if (!currentLine) {
        currentLine = word;
        return;
      }
      if (`${currentLine} ${word}`.length <= width) {
        currentLine = `${currentLine} ${word}`;
      } else {
        lines.push(currentLine);
        currentLine = word;
      }
    });

    if (currentLine) lines.push(currentLine);
    if (paragraphIndex < paragraphs.length - 1) lines.push("");
  });

  return lines;
};

const renderExtraFields = (record: Record<string, unknown>, knownFields: string[]): string[] => {
  /** @type {Record<string, unknown>} */
  const extras: Record<string, unknown> = {};
  Object.keys(record).forEach((key) => {
    if (knownFields.includes(key)) return;
    extras[key] = record[key];
  });

  if (Object.keys(extras).length === 0) return [];

  const dumped = jsYaml.dump(extras, {
    indent: 2,
    lineWidth: 120,
    noRefs: true,
    sortKeys: false,
  }).trimEnd();

  if (!dumped) return [];
  return dumped.split(/\r?\n/).map((line) => (line ? `  ${line}` : line));
};

const renderYamlItem = (target: EditTarget, record: unknown): string | null => {
  if (!isRecord(record)) return null;

  if (target === "participants") {
    const name = normalizeString(record.name).trim();
    const guestofhonor = normalizeBoolean(record.guestofhonor);
    const filename = normalizeString(record.filename).trim();
    const description = normalizeString(record.description);
    const website1 = normalizeString(record.website1);
    const website2 = normalizeString(record.website2);

    const lines = [
      `- name: ${yamlScalar(name)}`,
      `  guestofhonor: ${guestofhonor ? "true" : "false"}`,
      `  filename: ${yamlScalar(filename)}`,
    ];

    if (description.trim()) {
      lines.push("  description: |");
      description.replace(/\r\n/g, "\n").split("\n").forEach((line) => {
        lines.push(`    ${line}`);
      });
    } else {
      lines.push("  description: \"\"");
    }

    lines.push(`  website1: ${yamlDoubleQuoted(website1.trim())}`);
    lines.push(`  website2: ${yamlDoubleQuoted(website2.trim())}`);

    lines.push(...renderExtraFields(record, ["name", "guestofhonor", "filename", "description", "website1", "website2"]));
    return lines.join("\n");
  }

  if (target === "schedule") {
    const title = normalizeString(record.title).trim();
    const datetime = normalizeString(record.datetime).trim();
    const room = normalizeString(record.room).trim();
    const av = normalizeScheduleAv(record.AV);
    const programparticipants = normalizeStringArray(record.programparticipants);
    const tags = normalizeStringArray(record.tags);
    const description = normalizeString(record.description);
    const published = normalizeBoolean(record.published);

    const lines = [
      `- title: ${yamlDoubleQuoted(title)}`,
      `  datetime: ${yamlDoubleQuoted(datetime)}`,
      `  room: ${yamlDoubleQuoted(room)}`,
      `  AV: ${yamlDoubleQuoted(av)}`,
    ];

    if (programparticipants.length > 0) {
      lines.push("  programparticipants:");
      programparticipants.forEach((name) => lines.push(`    - ${yamlScalar(name)}`));
    } else {
      lines.push("  programparticipants: []");
    }

    if (tags.length > 0) {
      lines.push("  tags:");
      tags.forEach((tag) => lines.push(`    - ${yamlScalar(tag)}`));
    } else {
      lines.push("  tags: []");
    }

    if (description.trim()) {
      lines.push("  description: >");
      const wrapped = wrapFoldedLines(description, 72);
      if (wrapped.length === 0) {
        lines.push("    ");
      } else {
        wrapped.forEach((line) => lines.push(`    ${line}`));
      }
    } else {
      lines.push("  description: \"\"");
    }

    lines.push(`  published: ${published ? "true" : "false"}`);

    lines.push(...renderExtraFields(record, ["title", "datetime", "room", "AV", "programparticipants", "tags", "description", "published"]));
    return lines.join("\n");
  }

  if (target === "vendors") {
    const businessName = normalizeString(record.business_name).trim();
    const contactPerson = normalizeString(record.contact_person).trim();
    const category = normalizeString(record.category).trim();
    const description = normalizeString(record.description).replace(/\r?\n/g, " ").trim();

    const lines = [
      `- business_name: ${yamlDoubleQuoted(businessName)}`,
      `  contact_person: ${yamlDoubleQuoted(contactPerson)}`,
      `  category: ${yamlDoubleQuoted(category)}`,
      `  description: ${yamlDoubleQuoted(description)}`,
    ];

    lines.push(...renderExtraFields(record, ["business_name", "contact_person", "category", "description"]));
    return lines.join("\n");
  }

  return null;
};

const deepEqual = (a: unknown, b: unknown): boolean => {
  if (Object.is(a, b)) return true;

  if (typeof a !== typeof b) return false;
  if (a == null || b == null) return a === b;

  if (Array.isArray(a)) {
    if (!Array.isArray(b)) return false;
    if (a.length !== b.length) return false;
    return a.every((item, index) => deepEqual(item, b[index]));
  }

  if (isRecord(a)) {
    if (!isRecord(b)) return false;
    const aKeys = Object.keys(a).sort();
    const bKeys = Object.keys(b).sort();
    if (aKeys.length !== bKeys.length) return false;
    for (let index = 0; index < aKeys.length; index += 1) {
      if (aKeys[index] !== bKeys[index]) return false;
    }
    return aKeys.every((key) => deepEqual(a[key], b[key]));
  }

  return false;
};

const parseJsonBody = (body: string | null): { ok: true; value: unknown } | { ok: false; error: string } => {
  if (!body) return { ok: true, value: null };
  try {
    return { ok: true, value: JSON.parse(body) as unknown };
  } catch {
    return { ok: false, error: "Invalid JSON body." };
  }
};

const normalizeRequest = (raw: unknown): { ok: true; value: EditRequest } | { ok: false; error: string } => {
  if (!isRecord(raw)) return { ok: false, error: "Invalid JSON payload." };

  const target = raw.target;
  const mode = raw.mode;
  const index = raw.index;
  const record = raw.record;
  const match = raw.match;
  const expectedKey = raw.expectedKey;
  const editToken = raw.editToken;
  const summary = raw.summary;

  if (!isEditTarget(target)) return { ok: false, error: "Invalid target." };
  if (!isEditMode(mode)) return { ok: false, error: "Invalid mode." };
  const normalizedIndex = typeof index === "number" && Number.isFinite(index) ? index : null;
  const normalizedMatch = isRecord(match) && typeof match.field === "string" && typeof match.value === "string"
    ? { field: match.field.trim(), value: match.value.trim() }
    : null;
  const normalizedExpectedKey = normalizeString(expectedKey).trim();

  if (mode === "update" && normalizedIndex == null && !normalizedMatch) {
    return { ok: false, error: "Index or match is required for updates." };
  }

  if (!isRecord(record)) return { ok: false, error: "Record must be an object." };

  return {
    ok: true,
    value: {
      target,
      mode,
      index: normalizedIndex,
      record,
      match: normalizedMatch,
      expectedKey: normalizedExpectedKey,
      editToken: normalizeString(editToken).trim(),
      summary: normalizeString(summary),
    },
  };
};

const normalizeRecordForTarget = (target: EditTarget, record: Record<string, unknown>): Record<string, unknown> => {
  const config = targetConfigs[target];

  /** @type {Record<string, unknown>} */
  const normalized: Record<string, unknown> = {};

  config.allowedFields.forEach((field) => {
    if (config.booleanFields.includes(field)) {
      normalized[field] = normalizeBoolean(record[field]);
      return;
    }
    if (config.arrayFields.includes(field)) {
      normalized[field] = normalizeStringArray(record[field]);
      return;
    }
    normalized[field] = normalizeString(record[field]);
  });

  return normalized;
};

const validateRequiredFields = (record: Record<string, unknown>, requiredFields: string[]): string | null => {
  for (const field of requiredFields) {
    const value = record[field];
    if (typeof value !== "string") return `Missing field: ${field}`;
    if (!value.trim()) return `Missing field: ${field}`;
  }
  return null;
};

const truncateForLog = (value: string, limit: number): string => {
  if (value.length <= limit) return value;
  return `${value.slice(0, limit)}…`;
};

const describeError = (error: unknown): string => {
  if (error instanceof Error && error.message.trim()) return error.message.trim();
  return "Unknown error.";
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
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch (error) {
    const message = describeError(error);
    console.error("GitLab request threw before a response was received.", { url, error });
    return {
      ok: false,
      status: 502,
      error: `Unable to reach GitLab: ${message}`,
      details: message,
    };
  }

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

const buildTitle = (target: EditTarget, mode: EditMode, record: Record<string, unknown>, summary: string): string => {
  const trimmed = summary.trim();
  if (trimmed) return trimmed;

  const config = targetConfigs[target];
  const verb = mode === "create" ? "Add" : "Update";
  const label = typeof record[config.labelField] === "string" && record[config.labelField].trim()
    ? record[config.labelField].trim()
    : config.noun;
  return `${verb} ${config.noun}: ${label}`;
};

type AppliedEdit = {
  data: unknown[];
  editedIndex: number;
};

const applyEdit = (
  target: EditTarget,
  mode: EditMode,
  index: number | null,
  original: unknown[],
  record: Record<string, unknown>,
): AppliedEdit => {
  const next = original.slice();
  if (mode === "create") {
    const createIndex = target === "schedule" ? randomInt(next.length + 1) : next.length;
    next.splice(createIndex, 0, record);
    return {
      data: next,
      editedIndex: createIndex,
    };
  }

  if (index == null || index < 0 || index >= next.length) {
    throw new Error("Index is out of range.");
  }

  const existing = next[index];
  if (isRecord(existing)) {
    next[index] = { ...existing, ...record };
    return {
      data: next,
      editedIndex: index,
    };
  }

  next[index] = record;
  return {
    data: next,
    editedIndex: index,
  };
};

const tokensMatch = (provided: string, expected: string): boolean => {
  const providedBytes = Buffer.from(provided, "utf8");
  const expectedBytes = Buffer.from(expected, "utf8");
  if (providedBytes.length !== expectedBytes.length) return false;
  return timingSafeEqual(providedBytes, expectedBytes);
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

  try {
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
  const targetConfig = targetConfigs[normalized.value.target];

  const record = normalizeRecordForTarget(normalized.value.target, normalized.value.record);
  const requiredError = validateRequiredFields(record, targetConfig.requiredFields);
  if (requiredError) return json(400, { error: requiredError });

  const editFlow = normalizeString(process.env.GITLAB_EDIT_FLOW).trim().toLowerCase();
  const directCommit = editFlow === "commit" || editFlow === "direct";

  const title = buildTitle(normalized.value.target, normalized.value.mode, record, normalized.value.summary);
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const randomSuffix = randomBytes(4).toString("hex");
  const branchName = `site-edits/${normalized.value.target}/${timestamp}-${randomSuffix}`;

  const projectId = encodeURIComponent(gitlabProject);
  const filePath = encodeURIComponent(targetConfig.filePath);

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

  const existingYaml = Buffer.from(fileResult.value.content, "base64").toString("utf8");
  const existingData = (() => {
    try {
      return jsYaml.load(existingYaml) as unknown;
    } catch {
      return null;
    }
  })();
  if (!existingData) return json(502, { error: "Unable to parse YAML file content." });
  if (!Array.isArray(existingData)) return json(502, { error: "YAML file must contain a list at the top level." });

  const match = normalized.value.match;
  if (match && !targetConfig.allowedFields.includes(match.field)) {
    return json(400, { error: "Invalid match field." });
  }

  let resolvedIndex: number | null = null;
  if (normalized.value.mode === "update") {
    const requestedIndex = normalized.value.index;
    const expectedKey = normalized.value.expectedKey;

    if (
      match
      && requestedIndex != null
      && requestedIndex >= 0
      && requestedIndex < existingData.length
      && recordMatches(existingData[requestedIndex], match)
    ) {
      resolvedIndex = requestedIndex;
    } else if (match) {
      const matches: number[] = [];
      for (let index = 0; index < existingData.length; index += 1) {
        if (recordMatches(existingData[index], match)) matches.push(index);
      }

      if (matches.length === 1) {
        resolvedIndex = matches[0];
      } else if (matches.length > 1 && expectedKey) {
        const keyedMatches = matches.filter((index) => computeRecordKey(normalized.value.target, existingData[index]) === expectedKey);
        if (keyedMatches.length === 1) {
          resolvedIndex = keyedMatches[0];
        } else {
          return json(409, { error: "Multiple matching records found. Refresh the page and try again." });
        }
      } else if (matches.length === 0 && expectedKey) {
        const keyMatches = existingData
          .map((record, index) => (computeRecordKey(normalized.value.target, record) === expectedKey ? index : -1))
          .filter((index) => index !== -1);
        if (keyMatches.length === 1) {
          resolvedIndex = keyMatches[0];
        } else {
          return json(409, { error: "Record not found. Refresh the page and try again." });
        }
      } else if (matches.length === 0) {
        return json(409, { error: "Record not found. Refresh the page and try again." });
      } else {
        return json(409, { error: "Multiple matching records found. Refresh the page and try again." });
      }
    } else if (requestedIndex != null && requestedIndex >= 0 && requestedIndex < existingData.length) {
      resolvedIndex = requestedIndex;
    } else {
      return json(400, { error: "Index is out of range." });
    }

    if (expectedKey) {
      const currentKey = computeRecordKey(normalized.value.target, existingData[resolvedIndex]);
      if (!currentKey) return json(409, { error: "Unable to validate record. Refresh the page and try again." });
      if (currentKey !== expectedKey) {
        return json(409, { error: "This record has changed since you loaded the page. Refresh and try again." });
      }
    }
  }

  let appliedEdit: AppliedEdit;
  try {
    const updateIndex = normalized.value.mode === "update" ? resolvedIndex : normalized.value.index;
    appliedEdit = applyEdit(normalized.value.target, normalized.value.mode, updateIndex, existingData, record);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to apply edit.";
    return json(400, { error: message });
  }
  const updatedData = appliedEdit.data;

  if (deepEqual(existingData, updatedData)) {
    return json(400, { error: "No changes detected." });
  }

  const updatedYaml = (() => {
    const updatedIndex = appliedEdit.editedIndex;
    const renderedItem = renderYamlItem(normalized.value.target, updatedData[updatedIndex]);
    const split = renderedItem ? splitYamlListSegments(existingYaml) : null;

    if (split && renderedItem && split.segments.length === existingData.length) {
      if (normalized.value.mode === "update") {
        if (updatedIndex >= 0 && updatedIndex < split.segments.length) {
          split.segments[updatedIndex] = {
            body: renderedItem,
            trailing: split.segments[updatedIndex].trailing,
          };

          const patched = `${split.prefix}${split.segments.map((segment) => `${segment.body}${segment.trailing}`).join("")}`;
          return patched.endsWith("\n") ? patched : `${patched}\n`;
        }
      } else {
        const endSeparator = split.segments.length > 0 ? split.segments[split.segments.length - 1].trailing : "\n";
        const itemSeparator = inferItemSeparator(split.segments);
        const updatedSegments = split.segments.slice();

        if (updatedSegments.length === 0) {
          updatedSegments.push({
            body: renderedItem,
            trailing: endSeparator || "\n",
          });
        } else if (updatedIndex <= 0) {
          updatedSegments.unshift({
            body: renderedItem,
            trailing: itemSeparator,
          });
        } else if (updatedIndex >= updatedSegments.length) {
          updatedSegments[updatedSegments.length - 1] = {
            body: updatedSegments[updatedSegments.length - 1].body,
            trailing: itemSeparator,
          };

          updatedSegments.push({
            body: renderedItem,
            trailing: endSeparator || "\n",
          });
        } else {
          updatedSegments[updatedIndex - 1] = {
            body: updatedSegments[updatedIndex - 1].body,
            trailing: itemSeparator,
          };

          updatedSegments.splice(updatedIndex, 0, {
            body: renderedItem,
            trailing: itemSeparator,
          });
        }

        const patched = `${split.prefix}${updatedSegments.map((segment) => `${segment.body}${segment.trailing}`).join("")}`;
        return patched.endsWith("\n") ? patched : `${patched}\n`;
      }
    }

    const dumped = jsYaml.dump(updatedData, {
      indent: 2,
      lineWidth: 120,
      noRefs: true,
      sortKeys: false,
    });
    return `${dumped.trimEnd()}\n`;
  })();

  const commitUrl = `${apiBase}/projects/${projectId}/repository/commits`;
  const commitBody: Record<string, unknown> = {
    branch: directCommit ? targetBranch : branchName,
    commit_message: title,
    actions: [
      {
        action: "update",
        file_path: targetConfig.filePath,
        content: updatedYaml,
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
    };
    if (commitWebUrl) responseBody.commitUrl = commitWebUrl;

    console.info("Edit yaml succeeded.", {
      flow: "direct-commit",
      project: gitlabProject,
      target: normalized.value.target,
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
      description: `Submitted from /edit-${normalized.value.target}.\n\nFile: ${targetConfig.filePath}`,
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

  console.info("Edit yaml succeeded.", {
    flow: "merge-request",
    project: gitlabProject,
    target: normalized.value.target,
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
  });
  } catch (error) {
    console.error("Unhandled edit-yaml error.", {
      error,
      message: describeError(error),
    });
    return json(500, { error: "Unexpected server error while processing edit." });
  }
};
