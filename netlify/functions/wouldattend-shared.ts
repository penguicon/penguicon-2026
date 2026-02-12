import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import {
  wouldAttendAllowedOrigins,
  wouldAttendLocalDevOrigins,
  wouldAttendSiteBaseUrl,
} from "./wouldattend-config";

export type HandlerEvent = {
  httpMethod?: string;
  body?: string | null;
  headers?: Record<string, string | undefined>;
  queryStringParameters?: Record<string, string | undefined>;
  rawUrl?: string;
};

export type HandlerResponse = {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
};

export type SignedWouldAttendEvent = {
  version: string;
  eventId: string;
  sessionId: string;
  voterHash: string;
  setVoted: boolean;
  occurredAt: string;
};

export const wouldAttendEventFormName = "wouldattend-events";
export const wouldAttendSnapshotFormName = "wouldattend-snapshots";
export const wouldAttendEventFormPath = "/wouldattend-event/";
export const wouldAttendSnapshotFormPath = "/wouldattend-snapshot/";
export const wouldAttendCookieName = "wouldattend_id";

const baseHeaders: Record<string, string> = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};

const sessionIdPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const normalizeString = (value: unknown): string => {
  if (value == null) return "";
  return String(value);
};

export const isRecord = (value: unknown): value is Record<string, unknown> => {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
};

export const splitEnvList = (value: string | undefined): string[] => {
  if (!value) return [];
  return value
    .split(/[\s,]+/g)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
};

export const normalizeOrigin = (value: string): string => {
  return value.trim().replace(/\/+$/g, "");
};

export const isJsonContentType = (value: string | undefined): boolean => {
  if (!value) return false;
  return value.split(";")[0].trim().toLowerCase() === "application/json";
};

export const jsonResponse = (
  statusCode: number,
  body: Record<string, unknown>,
  extraHeaders: Record<string, string> = {},
): HandlerResponse => {
  return {
    statusCode,
    headers: {
      ...baseHeaders,
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  };
};

export const getHeader = (headers: Record<string, string | undefined> | undefined, name: string): string | undefined => {
  if (!headers) return undefined;
  const target = name.trim().toLowerCase();
  const keys = Object.keys(headers);
  for (const key of keys) {
    if (key.toLowerCase() !== target) continue;
    const value = headers[key];
    if (value == null) return undefined;
    return value;
  }
  return undefined;
};

const allowedOrigins = (): Set<string> => {
  const origins = new Set<string>();
  const add = (origin: string | undefined): void => {
    if (!origin) return;
    const normalized = normalizeOrigin(origin);
    if (!normalized) return;
    origins.add(normalized);
  };

  wouldAttendAllowedOrigins.forEach((origin) => add(origin));
  add(process.env.URL);
  add(process.env.DEPLOY_URL);
  add(process.env.DEPLOY_PRIME_URL);

  const isDev = normalizeString(process.env.NETLIFY_DEV).trim().toLowerCase() === "true"
    || normalizeString(process.env.CONTEXT).trim().toLowerCase() === "dev";
  if (isDev) {
    wouldAttendLocalDevOrigins.forEach((origin) => add(origin));
  }

  return origins;
};

export const buildCorsHeaders = (originHeader: string | undefined): Record<string, string> => {
  if (!originHeader) return {};
  const normalizedOrigin = normalizeOrigin(originHeader);
  if (!normalizedOrigin) return {};

  const origins = allowedOrigins();
  if (!origins.has(normalizedOrigin)) return {};

  return {
    "Access-Control-Allow-Origin": normalizedOrigin,
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Vary": "Origin",
  };
};

export const parseJsonBody = (body: string | null | undefined): { ok: true; value: unknown } | { ok: false; error: string } => {
  if (!body) return { ok: true, value: null };
  try {
    const parsed = JSON.parse(body) as unknown;
    return { ok: true, value: parsed };
  } catch {
    return { ok: false, error: "Invalid JSON body." };
  }
};

export const normalizeSessionId = (value: unknown): string => {
  const raw = normalizeString(value).trim().toLowerCase();
  if (!raw) return "";
  const slug = raw
    .replace(/['"]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (!slug) return "";
  if (slug.length > 120) return "";
  if (!sessionIdPattern.test(slug)) return "";
  return slug;
};

export const parseCookies = (cookieHeader: string | undefined): Record<string, string> => {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;

  const pairs = cookieHeader.split(";");
  pairs.forEach((pair) => {
    const equalsIndex = pair.indexOf("=");
    if (equalsIndex <= 0) return;
    const rawName = pair.slice(0, equalsIndex).trim();
    const rawValue = pair.slice(equalsIndex + 1).trim();
    if (!rawName) return;
    try {
      result[rawName] = decodeURIComponent(rawValue);
    } catch {
      result[rawName] = rawValue;
    }
  });

  return result;
};

const secureCookieEnabled = (): boolean => {
  const isDev = normalizeString(process.env.NETLIFY_DEV).trim().toLowerCase() === "true"
    || normalizeString(process.env.CONTEXT).trim().toLowerCase() === "dev";
  return !isDev;
};

const makeCookie = (name: string, value: string, maxAgeSeconds: number): string => {
  const parts = [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    `Max-Age=${Math.max(0, Math.floor(maxAgeSeconds))}`,
    "SameSite=Lax",
  ];
  if (secureCookieEnabled()) parts.push("Secure");
  return parts.join("; ");
};

export const getOrCreateVoterCookie = (cookieHeader: string | undefined): { voterId: string; setCookie?: string } => {
  const cookies = parseCookies(cookieHeader);
  const existing = normalizeString(cookies[wouldAttendCookieName]).trim();
  if (/^[a-f0-9]{32}$/i.test(existing)) {
    return { voterId: existing.toLowerCase() };
  }

  const voterId = randomBytes(16).toString("hex");
  return {
    voterId,
    setCookie: makeCookie(wouldAttendCookieName, voterId, 60 * 60 * 24 * 365),
  };
};

const hmacHex = (secret: string, value: string): string => {
  return createHmac("sha256", secret).update(value, "utf8").digest("hex");
};

export const hashVoterId = (voterId: string, secret: string): string => {
  return hmacHex(secret, voterId);
};

const canonicalSignedEvent = (event: SignedWouldAttendEvent): string => {
  return [
    event.version,
    event.eventId,
    event.sessionId,
    event.voterHash,
    event.setVoted ? "1" : "0",
    event.occurredAt,
  ].join("|");
};

export const signWouldAttendEvent = (event: SignedWouldAttendEvent, secret: string): string => {
  return hmacHex(secret, canonicalSignedEvent(event));
};

export const signaturesMatch = (provided: string, expected: string): boolean => {
  const providedBytes = Buffer.from(provided, "utf8");
  const expectedBytes = Buffer.from(expected, "utf8");
  if (providedBytes.length !== expectedBytes.length) return false;
  return timingSafeEqual(providedBytes, expectedBytes);
};

const normalizeBaseUrl = (value: string): string => {
  const trimmed = value.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    parsed.hash = "";
    parsed.search = "";
    const normalized = parsed.toString().replace(/\/+$/g, "");
    return normalized;
  } catch {
    return "";
  }
};

const originFromHeaders = (headers: Record<string, string | undefined> | undefined): string => {
  const forwardedHost = normalizeString(getHeader(headers, "x-forwarded-host")).trim();
  const host = forwardedHost || normalizeString(getHeader(headers, "host")).trim();
  if (!host) return "";

  const forwardedProto = normalizeString(getHeader(headers, "x-forwarded-proto")).trim().toLowerCase();
  const proto = forwardedProto === "http" || forwardedProto === "https"
    ? forwardedProto
    : secureCookieEnabled()
      ? "https"
      : "http";
  return normalizeBaseUrl(`${proto}://${host}`);
};

const resolveSiteBaseUrls = (headers?: Record<string, string | undefined>): string[] => {
  const urls: string[] = [];
  const add = (value: string): void => {
    const normalized = normalizeBaseUrl(value);
    if (!normalized) return;
    if (urls.includes(normalized)) return;
    urls.push(normalized);
  };

  add(wouldAttendSiteBaseUrl);
  add(normalizeString(process.env.URL));
  add(normalizeString(process.env.DEPLOY_PRIME_URL));
  add(normalizeString(process.env.DEPLOY_URL));
  add(originFromHeaders(headers));

  return urls;
};

export const resolveSiteBaseUrl = (headers?: Record<string, string | undefined>): string => {
  const candidates = resolveSiteBaseUrls(headers);
  return candidates[0] || "";
};

export const submitNetlifyForm = async (
  formPath: string,
  formName: string,
  fields: Record<string, string>,
  headers?: Record<string, string | undefined>,
): Promise<{ ok: true } | { ok: false; error: string; status: number; attempts: string[] }> => {
  const baseUrls = resolveSiteBaseUrls(headers);
  if (!baseUrls.length) {
    return {
      ok: false,
      error: "Could not resolve site URL for form submission.",
      status: 500,
      attempts: [],
    };
  }

  const formValues = new URLSearchParams({
    "form-name": formName,
    ...fields,
  });

  let lastError = "Unknown form submission failure.";
  let lastStatus = 500;
  const attempts: string[] = [];

  for (const baseUrl of baseUrls) {
    const targetUrl = `${baseUrl}${formPath.startsWith("/") ? formPath : `/${formPath}`}`;
    const attemptContext = `[wouldattend] form=${formName} url=${targetUrl}`;
    try {
      const response = await fetch(targetUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
        },
        body: formValues.toString(),
      });

      if (response.ok) {
        console.log(`${attemptContext} status=${response.status} ok=true`);
        return { ok: true };
      }

      const text = await response.text();
      lastStatus = response.status;
      lastError = text.trim() || `Form submission failed with status ${response.status}.`;
      attempts.push(`${targetUrl} -> HTTP ${response.status}: ${lastError}`);
      console.warn(`${attemptContext} status=${response.status} ok=false body=${lastError.slice(0, 240)}`);
    } catch (error) {
      lastStatus = 502;
      if (error instanceof Error) {
        lastError = error.message || "Network error during form submission.";
      } else {
        lastError = "Network error during form submission.";
      }
      attempts.push(`${targetUrl} -> network error: ${lastError}`);
      console.error(`${attemptContext} ok=false error=${lastError}`);
    }
  }

  return {
    ok: false,
    status: lastStatus,
    error: lastError,
    attempts,
  };
};

export const extractQueryParam = (event: HandlerEvent, key: string): string => {
  const fromMap = event.queryStringParameters?.[key];
  if (typeof fromMap === "string") return fromMap;

  const rawUrl = normalizeString(event.rawUrl).trim();
  if (!rawUrl) return "";

  try {
    const parsed = new URL(rawUrl);
    return parsed.searchParams.get(key) || "";
  } catch {
    return "";
  }
};

export const parseBoolean = (value: unknown): boolean | null => {
  if (typeof value === "boolean") return value;
  if (typeof value === "number") {
    if (value === 1) return true;
    if (value === 0) return false;
    return null;
  }

  const normalized = normalizeString(value).trim().toLowerCase();
  if (normalized === "true" || normalized === "1" || normalized === "yes") return true;
  if (normalized === "false" || normalized === "0" || normalized === "no") return false;
  return null;
};
