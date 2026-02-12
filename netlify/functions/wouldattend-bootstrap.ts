import {
  buildCorsHeaders,
  extractQueryParam,
  getHeader,
  HandlerEvent,
  HandlerResponse,
  isRecord,
  jsonResponse,
  normalizeSessionId,
  normalizeString,
  wouldAttendSnapshotFormName,
} from "./wouldattend-shared";
import {
  wouldAttendBootstrapCacheMs,
  wouldAttendRefreshIntervalMinutes,
} from "./wouldattend-config";
import { getFormId, listFormSubmissionsPage, NetlifySubmission } from "./wouldattend-netlify-api";
import { runWouldAttendRollup } from "./wouldattend-rollup";

type SnapshotPayload = {
  version: number;
  generatedAt: string;
  processedEvents: number;
  acceptedEvents: number;
  countsBySessionId: Record<string, number>;
};

type SnapshotCache = {
  expiresAtMs: number;
  snapshot: SnapshotPayload | null;
};

type AutoRollupResult = {
  triggered: boolean;
  succeeded: boolean;
};

let snapshotCache: SnapshotCache | null = null;
let autoRollupInFlight: Promise<boolean> | null = null;
let lastAutoRollupAttemptMs = 0;

const minuteMs = 60_000;
const minAutoRollupIntervalMs = 5 * minuteMs;

const safeInteger = (value: unknown, fallback: number): number => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.floor(parsed);
};

const refreshIntervalMinutes = (): number => {
  return wouldAttendRefreshIntervalMinutes;
};

const bootstrapCacheMs = (): number => {
  return wouldAttendBootstrapCacheMs;
};

const staleSnapshotThresholdMs = (): number => {
  return Math.max(refreshIntervalMinutes() * 2 * minuteMs, minAutoRollupIntervalMs);
};

const parseSnapshot = (submission: NetlifySubmission): SnapshotPayload | null => {
  const snapshotJson = normalizeString(submission.data.snapshot_json).trim();
  if (!snapshotJson) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(snapshotJson) as unknown;
  } catch {
    return null;
  }

  if (!isRecord(parsed)) return null;

  const generatedAt = normalizeString(parsed.generatedAt || submission.data.generated_at || submission.createdAt).trim();
  if (!generatedAt) return null;
  const generatedAtDate = new Date(generatedAt);
  if (!Number.isFinite(generatedAtDate.getTime())) return null;

  const countsRaw = isRecord(parsed.countsBySessionId) ? parsed.countsBySessionId : {};
  const countsBySessionId: Record<string, number> = {};
  const processedEvents = Math.max(
    0,
    safeInteger(parsed.processedEvents ?? submission.data.processed_events, 0),
  );
  const acceptedEvents = Math.max(
    0,
    safeInteger(parsed.acceptedEvents ?? submission.data.accepted_events, 0),
  );

  Object.keys(countsRaw).forEach((key) => {
    const sessionId = normalizeSessionId(key);
    if (!sessionId) return;

    const count = Number(countsRaw[key]);
    if (!Number.isFinite(count)) return;
    const normalizedCount = Math.max(0, Math.floor(count));
    if (normalizedCount <= 0) return;
    countsBySessionId[sessionId] = normalizedCount;
  });

  return {
    version: safeInteger(parsed.version, 1),
    generatedAt: generatedAtDate.toISOString(),
    processedEvents,
    acceptedEvents,
    countsBySessionId,
  };
};

const selectLatestSnapshot = (submissions: NetlifySubmission[]): SnapshotPayload | null => {
  const parsedSnapshots = submissions
    .map((submission) => parseSnapshot(submission))
    .filter((snapshot): snapshot is SnapshotPayload => Boolean(snapshot));

  if (!parsedSnapshots.length) return null;

  const sorted = parsedSnapshots.sort((a, b) => {
    if (a.processedEvents !== b.processedEvents) {
      return b.processedEvents - a.processedEvents;
    }
    if (a.acceptedEvents !== b.acceptedEvents) {
      return b.acceptedEvents - a.acceptedEvents;
    }
    return new Date(b.generatedAt).getTime() - new Date(a.generatedAt).getTime();
  });
  return sorted[0];
};

const loadLatestSnapshot = async (
  forceRefresh = false,
): Promise<{ ok: true; snapshot: SnapshotPayload | null } | { ok: false; error: string }> => {
  if (!forceRefresh && snapshotCache && Date.now() < snapshotCache.expiresAtMs) {
    return { ok: true, snapshot: snapshotCache.snapshot };
  }

  const formResult = await getFormId(wouldAttendSnapshotFormName);
  if (!formResult.ok) {
    snapshotCache = {
      snapshot: null,
      expiresAtMs: Date.now() + bootstrapCacheMs(),
    };
    return { ok: false, error: formResult.error };
  }

  const submissionsResult = await listFormSubmissionsPage(formResult.formId, 1, 30);
  if (!submissionsResult.ok) {
    snapshotCache = {
      snapshot: null,
      expiresAtMs: Date.now() + bootstrapCacheMs(),
    };
    return { ok: false, error: submissionsResult.error };
  }

  const snapshot = selectLatestSnapshot(submissionsResult.submissions);
  snapshotCache = {
    snapshot,
    expiresAtMs: Date.now() + bootstrapCacheMs(),
  };

  return { ok: true, snapshot };
};

const snapshotIsStale = (snapshot: SnapshotPayload | null): boolean => {
  if (!snapshot) return true;
  const generatedAtMs = new Date(snapshot.generatedAt).getTime();
  if (!Number.isFinite(generatedAtMs)) return true;
  const ageMs = Date.now() - generatedAtMs;
  return ageMs > staleSnapshotThresholdMs();
};

const canAttemptAutoRollup = (): boolean => {
  if (autoRollupInFlight) return true;
  return Date.now() - lastAutoRollupAttemptMs >= minAutoRollupIntervalMs;
};

const runAutoRollup = async (
  headers?: Record<string, string | undefined>,
): Promise<AutoRollupResult> => {
  if (autoRollupInFlight) {
    const inFlightSucceeded = await autoRollupInFlight;
    return {
      triggered: true,
      succeeded: inFlightSucceeded,
    };
  }

  if (!canAttemptAutoRollup()) {
    return {
      triggered: false,
      succeeded: false,
    };
  }

  lastAutoRollupAttemptMs = Date.now();

  // Single-flight rollup prevents burst traffic from spawning overlapping jobs.
  autoRollupInFlight = (async (): Promise<boolean> => {
    const rollupResult = await runWouldAttendRollup(headers);
    if (!rollupResult.ok) {
      console.error("[wouldattend-bootstrap] Auto-rollup failed.", {
        statusCode: rollupResult.statusCode,
        body: rollupResult.body,
      });
      return false;
    }
    return true;
  })().finally(() => {
    autoRollupInFlight = null;
  });

  const succeeded = await autoRollupInFlight;
  return {
    triggered: true,
    succeeded,
  };
};

const parseRequestedSessionIds = (event: HandlerEvent): string[] => {
  const raw = extractQueryParam(event, "sessionIds");
  if (!raw) return [];

  const unique = new Set<string>();
  raw.split(",").forEach((part) => {
    const sessionId = normalizeSessionId(part);
    if (!sessionId) return;
    unique.add(sessionId);
  });

  return Array.from(unique).slice(0, 300);
};

const methodFromEvent = (event: HandlerEvent): string => {
  return normalizeString(event.httpMethod).trim().toUpperCase();
};

export const handler = async (event: HandlerEvent): Promise<HandlerResponse> => {
  const requestOrigin = getHeader(event.headers, "origin");
  const corsHeaders = buildCorsHeaders(requestOrigin);
  const json = (statusCode: number, body: Record<string, unknown>): HandlerResponse => {
    return jsonResponse(statusCode, body, corsHeaders);
  };

  const method = methodFromEvent(event);

  if (method === "OPTIONS") {
    return {
      statusCode: 204,
      headers: {
        ...corsHeaders,
        "Cache-Control": "no-store",
      },
      body: "",
    };
  }

  if (method !== "GET") {
    return json(405, { error: "Method not allowed." });
  }

  const sessionIds = parseRequestedSessionIds(event);
  const firstSnapshotResult = await loadLatestSnapshot();
  const firstSnapshot = firstSnapshotResult.ok ? firstSnapshotResult.snapshot : null;

  const shouldAttemptAutoRollup = !firstSnapshotResult.ok || snapshotIsStale(firstSnapshot);
  const autoRollupResult = shouldAttemptAutoRollup
    ? await runAutoRollup(event.headers)
    : {
      triggered: false,
      succeeded: false,
    };
  const snapshotResult = autoRollupResult.succeeded
    ? await loadLatestSnapshot(true)
    : firstSnapshotResult;

  const sessionCounts: Record<string, number> = {};
  sessionIds.forEach((sessionId) => {
    sessionCounts[sessionId] = 0;
  });

  const snapshot = snapshotResult.ok ? snapshotResult.snapshot : null;
  if (snapshot) {
    sessionIds.forEach((sessionId) => {
      const count = snapshot.countsBySessionId[sessionId];
      if (!Number.isFinite(count)) return;
      sessionCounts[sessionId] = Math.max(0, Math.floor(count));
    });
  }

  const body: Record<string, unknown> = {
    sessionCounts,
    generatedAt: snapshot ? snapshot.generatedAt : null,
    refreshIntervalMinutes: refreshIntervalMinutes(),
    autoRollupTriggered: autoRollupResult.triggered,
  };

  if (!snapshotResult.ok) {
    body.warning = snapshotResult.error;
  }

  return json(200, body);
};
