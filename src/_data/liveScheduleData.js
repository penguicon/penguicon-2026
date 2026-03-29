const fs = require("node:fs");
const https = require("node:https");
const path = require("node:path");
const yaml = require("js-yaml");

const SCHEDULE_SOURCE_URL = "https://penguicon2026.sched.com/api/session/list";
const SCHEDULE_LIST_URL = "https://penguicon2026.sched.com/list/simple";
const LOCAL_SCHEDULE_FALLBACK_PATH = path.join(__dirname, "schedule.yaml");

/**
 * @param {string} value
 * @returns {string[]}
 */
const splitCommaSeparated = (value) => {
  return String(value || "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
};

/**
 * @param {string[]} values
 * @returns {string[]}
 */
const uniqueValues = (values) => {
  const valueByKey = new Map();
  values.forEach((value) => {
    const trimmed = String(value || "").trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (!valueByKey.has(key)) valueByKey.set(key, trimmed);
  });
  return Array.from(valueByKey.values());
};

/**
 * @param {string} value
 * @returns {string}
 */
const decodeHtmlEntities = (value) => {
  return String(value || "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
};

/**
 * @param {string} value
 * @returns {string}
 */
const stripHtml = (value) => {
  return decodeHtmlEntities(value)
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
};

/**
 * @param {string} value
 * @returns {{ date: string, time: string } | null}
 */
const parseSchedDateParts = (value) => {
  const trimmed = String(value || "").trim();
  if (!trimmed) return null;

  const match = trimmed.match(/^(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})(?::\d{2})?$/);
  if (!match) return null;

  return {
    date: match[1],
    time: match[2],
  };
};

/**
 * @param {string} startValue
 * @param {string} endValue
 * @returns {string}
 */
const formatSessionDatetime = (startValue, endValue) => {
  const startAt = parseSchedDateParts(startValue);
  const endAt = parseSchedDateParts(endValue);

  if (!startAt && !endAt) return "";
  if (!startAt) return endAt ? endAt.date : "";
  if (!endAt) return `${startAt.date} ${startAt.time}`;
  if (startAt.date === endAt.date) return `${startAt.date} ${startAt.time}-${endAt.time}`;
  return `${startAt.date} ${startAt.time}-${endAt.date} ${endAt.time}`;
};

/**
 * @returns {string}
 */
const getSchedApiKey = () => {
  return String(process.env.SCHED_API_KEY || "").trim();
};

/**
 * @returns {boolean}
 */
const localScheduleFallbackEnabled = () => {
  if (getSchedApiKey()) return false;

  const environmentMarkers = [
    process.env.URL,
    process.env.DEPLOY_URL,
    process.env.DEPLOY_PRIME_URL,
    process.env.CONTEXT,
  ];

  return environmentMarkers.every((value) => String(value || "").trim().length === 0);
};

/**
 * @returns {string}
 */
const buildSchedApiUrl = () => {
  const apiKey = getSchedApiKey();
  if (!apiKey) {
    throw new Error("Missing required SCHED_API_KEY environment variable for Sched schedule import.");
  }

  const url = new URL(SCHEDULE_SOURCE_URL);
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("format", "json");
  return url.toString();
};

/**
 * @param {string} url
 * @param {number} redirectCount
 * @returns {Promise<string>}
 */
const requestText = (url, redirectCount = 0) => {
  return new Promise((resolve, reject) => {
    const request = https.get(url, {
      headers: {
        Accept: "application/json,text/plain,*/*",
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)",
      },
    }, (response) => {
      const statusCode = response.statusCode || 0;
      const location = response.headers.location;

      if (statusCode >= 300 && statusCode < 400 && location) {
        response.resume();
        if (redirectCount >= 5) {
          reject(new Error(`Too many redirects while requesting ${url}`));
          return;
        }

        const nextUrl = new URL(location, url).toString();
        resolve(requestText(nextUrl, redirectCount + 1));
        return;
      }

      const chunks = [];
      response.on("data", (chunk) => chunks.push(Buffer.from(chunk)));
      response.on("end", () => {
        const body = Buffer.concat(chunks).toString("utf8");
        if (statusCode < 200 || statusCode >= 300) {
          reject(new Error(`Sched API returned ${statusCode}: ${body.slice(0, 200)}`));
          return;
        }
        resolve(body);
      });
    });

    request.on("error", reject);
  });
};

/**
 * @param {{
 *   name?: string,
 *   event_start?: string,
 *   event_end?: string,
 *   event_type?: string,
 *   event_subtype?: string,
 *   description?: string,
 *   venue?: string,
 *   tags?: string,
 *   speakers?: string,
 *   moderators?: string,
 *   artists?: string,
 *   staff?: string,
 *   active?: string
 * }} rawSession
 * @returns {{
 *   title: string,
 *   datetime: string,
 *   room: string,
 *   tags: string[],
 *   programparticipants: string[],
 *   description: string
 * }}
 */
const normalizeSession = (rawSession) => {
  const title = String(rawSession?.name || "").trim();
  const tags = uniqueValues([
    ...splitCommaSeparated(rawSession?.event_type || ""),
    ...splitCommaSeparated(rawSession?.event_subtype || ""),
    ...splitCommaSeparated(rawSession?.tags || ""),
  ]);
  const programparticipants = uniqueValues([
    ...splitCommaSeparated(rawSession?.speakers || ""),
    ...splitCommaSeparated(rawSession?.moderators || ""),
    ...splitCommaSeparated(rawSession?.artists || ""),
    ...splitCommaSeparated(rawSession?.staff || ""),
  ]);

  return {
    title,
    datetime: formatSessionDatetime(rawSession?.event_start || "", rawSession?.event_end || ""),
    room: String(rawSession?.venue || "").trim(),
    tags,
    programparticipants,
    description: stripHtml(rawSession?.description || ""),
  };
};

/**
 * @param {unknown} value
 * @returns {string[]}
 */
const normalizeStringList = (value) => {
  if (Array.isArray(value)) {
    return value
      .map((item) => String(item || "").trim())
      .filter(Boolean);
  }

  const text = String(value || "").trim();
  return text ? [text] : [];
};

/**
 * @param {unknown} rawSession
 * @returns {{
 *   title: string,
 *   datetime: string,
 *   room: string,
 *   tags: string[],
 *   programparticipants: string[],
 *   description: string
 * } | null}
 */
const normalizeLocalScheduleItem = (rawSession) => {
  if (!rawSession || typeof rawSession !== "object" || Array.isArray(rawSession)) return null;
  if (rawSession.fake === true) return null;

  const title = String(rawSession.title || "").trim();
  if (!title) return null;

  return {
    title,
    datetime: String(rawSession.datetime || "").trim(),
    room: String(rawSession.room || "").trim(),
    tags: normalizeStringList(rawSession.tags),
    programparticipants: normalizeStringList(rawSession.programparticipants),
    description: stripHtml(String(rawSession.description || "").trim()),
  };
};

/**
 * @returns {Promise<{
 *   items: Array<{
 *     title: string,
 *     datetime: string,
 *     room: string,
 *     tags: string[],
 *     programparticipants: string[],
 *     description: string
 *   }>,
 *   listUrl: string,
 *   sourceUrl: string,
 *   isFallback: boolean
 * }>}
 */
const loadLocalScheduleFallback = async () => {
  try {
    const fileContents = fs.readFileSync(LOCAL_SCHEDULE_FALLBACK_PATH, "utf8");
    const parsed = yaml.load(fileContents);
    const items = Array.isArray(parsed)
      ? parsed
        .map((session) => normalizeLocalScheduleItem(session))
        .filter(Boolean)
      : [];

    console.warn("[liveScheduleData] SCHED_API_KEY is not set. Using local schedule.yaml fallback for local development.");

    return {
      items,
      listUrl: SCHEDULE_LIST_URL,
      sourceUrl: SCHEDULE_SOURCE_URL,
      isFallback: true,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error.";
    console.warn(`[liveScheduleData] Failed to load local schedule fallback: ${message}`);
    return {
      items: [],
      listUrl: SCHEDULE_LIST_URL,
      sourceUrl: SCHEDULE_SOURCE_URL,
      isFallback: true,
    };
  }
};

module.exports = async () => {
  if (localScheduleFallbackEnabled()) {
    return loadLocalScheduleFallback();
  }

  const responseText = await requestText(buildSchedApiUrl());
  const trimmedResponse = responseText.trim();
  if (trimmedResponse.startsWith("ERR:")) {
    throw new Error(`Sched API request failed: ${trimmedResponse}`);
  }

  let parsed;
  try {
    parsed = JSON.parse(trimmedResponse);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown JSON parse error.";
    throw new Error(`Sched API returned invalid JSON: ${message}`);
  }

  if (!Array.isArray(parsed)) {
    throw new Error("Sched API returned a non-array payload.");
  }

  const items = parsed
    .filter((session) => String(session?.active || "Y").trim().toUpperCase() !== "N")
    .sort((first, second) => {
      const firstKey = `${String(first?.event_start || "").trim()}\u0000${String(first?.name || "").trim()}`;
      const secondKey = `${String(second?.event_start || "").trim()}\u0000${String(second?.name || "").trim()}`;
      return firstKey.localeCompare(secondKey);
    })
    .map((session) => normalizeSession(session))
    .filter((session) => session.title.length > 0);

  return {
    items,
    listUrl: SCHEDULE_LIST_URL,
    sourceUrl: SCHEDULE_SOURCE_URL,
  };
};
