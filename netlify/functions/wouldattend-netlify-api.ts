import { isRecord, normalizeString } from "./wouldattend-shared";

export type NetlifySubmission = {
  id: string;
  createdAt: string;
  data: Record<string, unknown>;
};

const netlifyApiBase = "https://api.netlify.com/api/v1";

type NetlifyApiConfig = {
  accessToken: string;
  siteId: string;
};

type FormIdCacheEntry = {
  formId: string;
  cachedAtMs: number;
};

const formIdCache = new Map<string, FormIdCacheEntry>();
const formIdCacheTtlMs = 5 * 60 * 1000;

const getNetlifyApiConfig = (): { ok: true; value: NetlifyApiConfig } | { ok: false; error: string } => {
  const accessToken = normalizeString(process.env.NETLIFY_ACCESS_TOKEN).trim();
  const siteId = normalizeString(process.env.NETLIFY_SITE_ID).trim();
  if (!accessToken) {
    return { ok: false, error: "Server not configured (missing NETLIFY_ACCESS_TOKEN)." };
  }
  if (!siteId) {
    return { ok: false, error: "Server not configured (missing NETLIFY_SITE_ID)." };
  }

  return {
    ok: true,
    value: {
      accessToken,
      siteId,
    },
  };
};

const fetchNetlifyJson = async (
  path: string,
  config: NetlifyApiConfig,
): Promise<{ ok: true; value: unknown } | { ok: false; error: string; status: number }> => {
  const response = await fetch(`${netlifyApiBase}${path}`, {
    headers: {
      Authorization: `Bearer ${config.accessToken}`,
      Accept: "application/json",
    },
  });

  const contentType = normalizeString(response.headers.get("content-type")).toLowerCase();
  const body: unknown = await (async () => {
    if (contentType.includes("application/json")) {
      try {
        return await response.json();
      } catch {
        return null;
      }
    }
    return response.text();
  })();

  if (!response.ok) {
    const errorText = (() => {
      if (typeof body === "string") return body.trim();
      if (isRecord(body)) {
        const message = body.message;
        if (typeof message === "string") return message.trim();
        return JSON.stringify(body);
      }
      return "";
    })();

    return {
      ok: false,
      status: response.status,
      error: errorText || `Netlify API request failed with status ${response.status}.`,
    };
  }

  return { ok: true, value: body };
};

const findFormIdByName = (payload: unknown, formName: string): string => {
  if (!Array.isArray(payload)) return "";
  for (const form of payload) {
    if (!isRecord(form)) continue;
    const name = normalizeString(form.name).trim();
    if (name !== formName) continue;
    const id = normalizeString(form.id).trim();
    if (id) return id;
  }
  return "";
};

export const getFormId = async (formName: string): Promise<{ ok: true; formId: string } | { ok: false; error: string }> => {
  const normalizedFormName = normalizeString(formName).trim();
  if (!normalizedFormName) return { ok: false, error: "Missing form name." };

  const cacheEntry = formIdCache.get(normalizedFormName);
  if (cacheEntry && Date.now() - cacheEntry.cachedAtMs < formIdCacheTtlMs) {
    return { ok: true, formId: cacheEntry.formId };
  }

  const configResult = getNetlifyApiConfig();
  if (!configResult.ok) return { ok: false, error: configResult.error };

  const formsResult = await fetchNetlifyJson(`/sites/${encodeURIComponent(configResult.value.siteId)}/forms`, configResult.value);
  if (!formsResult.ok) return { ok: false, error: formsResult.error };

  const formId = findFormIdByName(formsResult.value, normalizedFormName);
  if (!formId) return { ok: false, error: `Netlify form not found: ${normalizedFormName}.` };

  formIdCache.set(normalizedFormName, {
    formId,
    cachedAtMs: Date.now(),
  });

  return { ok: true, formId };
};

const normalizeSubmission = (value: unknown): NetlifySubmission | null => {
  if (!isRecord(value)) return null;

  const id = normalizeString(value.id).trim();
  if (!id) return null;

  const createdAt = normalizeString(value.created_at || value.createdAt).trim();
  const data = isRecord(value.data) ? value.data : {};

  return {
    id,
    createdAt,
    data,
  };
};

export const listFormSubmissionsPage = async (
  formId: string,
  page: number,
  perPage: number,
): Promise<{ ok: true; submissions: NetlifySubmission[] } | { ok: false; error: string }> => {
  const normalizedFormId = normalizeString(formId).trim();
  if (!normalizedFormId) return { ok: false, error: "Missing form id." };

  const configResult = getNetlifyApiConfig();
  if (!configResult.ok) return { ok: false, error: configResult.error };

  const safePage = Number.isFinite(page) && page > 0 ? Math.floor(page) : 1;
  const safePerPage = Number.isFinite(perPage) && perPage > 0 ? Math.floor(perPage) : 100;

  const result = await fetchNetlifyJson(
    `/forms/${encodeURIComponent(normalizedFormId)}/submissions?page=${safePage}&per_page=${safePerPage}`,
    configResult.value,
  );

  if (!result.ok) return { ok: false, error: result.error };

  const submissions = Array.isArray(result.value)
    ? result.value
      .map((entry) => normalizeSubmission(entry))
      .filter((entry): entry is NetlifySubmission => Boolean(entry))
    : [];

  return { ok: true, submissions };
};

export const listAllFormSubmissions = async (
  formId: string,
  maxPages = 100,
  perPage = 100,
): Promise<{ ok: true; submissions: NetlifySubmission[] } | { ok: false; error: string }> => {
  const allSubmissions: NetlifySubmission[] = [];
  const safeMaxPages = Number.isFinite(maxPages) && maxPages > 0 ? Math.floor(maxPages) : 100;
  const safePerPage = Number.isFinite(perPage) && perPage > 0 ? Math.floor(perPage) : 100;
  const pages = Array.from({ length: safeMaxPages }, (_value, index) => index + 1);

  for (const page of pages) {
    const result = await listFormSubmissionsPage(formId, page, safePerPage);
    if (!result.ok) return result;

    allSubmissions.push(...result.submissions);
    if (result.submissions.length < safePerPage) break;
  }

  return { ok: true, submissions: allSubmissions };
};
