import {
  buildCorsHeaders,
  getHeader,
  HandlerEvent,
  HandlerResponse,
  isRecord,
  jsonResponse,
  normalizeSessionId,
  normalizeString,
  parseBoolean,
  signaturesMatch,
  signWouldAttendEvent,
  submitNetlifyForm,
  wouldAttendEventFormName,
  wouldAttendSnapshotFormName,
  wouldAttendSnapshotFormPath,
} from "./wouldattend-shared";
import { getFormId, listAllFormSubmissions, NetlifySubmission } from "./wouldattend-netlify-api";

type ParsedWouldAttendEvent = {
  eventId: string;
  sessionId: string;
  voterHash: string;
  setVoted: boolean;
  occurredAt: string;
  timestampMs: number;
};

type SnapshotPayload = {
  version: number;
  generatedAt: string;
  processedEvents: number;
  acceptedEvents: number;
  uniqueStates: number;
  countsBySessionId: Record<string, number>;
};

type RollupRunResult = {
  ok: boolean;
  statusCode: number;
  body: Record<string, unknown>;
};

const voterHashPattern = /^[a-f0-9]{64}$/;
const eventIdPattern = /^[a-f0-9]{8,64}$/;

const parseOccurredAt = (raw: string): { occurredAt: string; timestampMs: number } | null => {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  const timestampMs = parsed.getTime();
  if (!Number.isFinite(timestampMs)) return null;
  return {
    occurredAt: parsed.toISOString(),
    timestampMs,
  };
};

const parseEventFromSubmission = (
  submission: NetlifySubmission,
  signingSecret: string,
): ParsedWouldAttendEvent | null => {
  const data = isRecord(submission.data) ? submission.data : null;
  if (!data) return null;

  const version = normalizeString(data.version).trim();
  if (version !== "1") return null;

  const eventId = normalizeString(data.event_id).trim().toLowerCase();
  if (!eventIdPattern.test(eventId)) return null;

  const sessionId = normalizeSessionId(data.session_id);
  if (!sessionId) return null;

  const voterHash = normalizeString(data.voter_hash).trim().toLowerCase();
  if (!voterHashPattern.test(voterHash)) return null;

  const setVoted = parseBoolean(data.set_voted);
  if (setVoted == null) return null;

  const occurredAtCandidate = normalizeString(data.occurred_at).trim() || normalizeString(submission.createdAt).trim();
  const parsedOccurredAt = parseOccurredAt(occurredAtCandidate);
  if (!parsedOccurredAt) return null;

  const providedSignature = normalizeString(data.sig).trim().toLowerCase();
  if (!providedSignature) return null;

  const expectedSignature = signWouldAttendEvent(
    {
      version,
      eventId,
      sessionId,
      voterHash,
      setVoted,
      occurredAt: parsedOccurredAt.occurredAt,
    },
    signingSecret,
  );

  if (!signaturesMatch(providedSignature, expectedSignature)) return null;

  return {
    eventId,
    sessionId,
    voterHash,
    setVoted,
    occurredAt: parsedOccurredAt.occurredAt,
    timestampMs: parsedOccurredAt.timestampMs,
  };
};

const buildSnapshot = (events: ParsedWouldAttendEvent[], processedEventCount: number): SnapshotPayload => {
  const latestStateByKey = new Map<string, ParsedWouldAttendEvent>();

  events.forEach((event) => {
    const stateKey = `${event.sessionId}|${event.voterHash}`;
    const existing = latestStateByKey.get(stateKey);
    if (!existing) {
      latestStateByKey.set(stateKey, event);
      return;
    }

    const shouldReplace = event.timestampMs > existing.timestampMs
      || (event.timestampMs === existing.timestampMs && event.eventId > existing.eventId);
    if (shouldReplace) latestStateByKey.set(stateKey, event);
  });

  const countsMap = new Map<string, number>();
  latestStateByKey.forEach((state) => {
    if (!state.setVoted) return;
    const current = countsMap.get(state.sessionId) ?? 0;
    countsMap.set(state.sessionId, current + 1);
  });

  const countsBySessionId: Record<string, number> = {};
  Array.from(countsMap.keys()).sort((a, b) => a.localeCompare(b)).forEach((sessionId) => {
    const count = countsMap.get(sessionId) ?? 0;
    if (count > 0) countsBySessionId[sessionId] = count;
  });

  return {
    version: 1,
    generatedAt: new Date().toISOString(),
    processedEvents: Math.max(0, Math.floor(processedEventCount)),
    acceptedEvents: events.length,
    uniqueStates: latestStateByKey.size,
    countsBySessionId,
  };
};

const methodFromEvent = (event: HandlerEvent): string => {
  return normalizeString(event.httpMethod).trim().toUpperCase();
};

export const runWouldAttendRollup = async (
  headers?: Record<string, string | undefined>,
): Promise<RollupRunResult> => {
  try {
    const signingSecret = normalizeString(process.env.WOULDATTEND_HMAC_SECRET).trim();
    if (!signingSecret) {
      return {
        ok: false,
        statusCode: 500,
        body: { error: "Server not configured (missing WOULDATTEND_HMAC_SECRET)." },
      };
    }

    const eventForm = await getFormId(wouldAttendEventFormName);
    if (!eventForm.ok) {
      console.error("[wouldattend-rollup] Missing/invalid event form.", { error: eventForm.error });
      return {
        ok: false,
        statusCode: 500,
        body: {
          error: eventForm.error,
        },
      };
    }

    const submissionsResult = await listAllFormSubmissions(eventForm.formId, 250, 100);
    if (!submissionsResult.ok) {
      console.error("[wouldattend-rollup] Failed to read event submissions.", { error: submissionsResult.error });
      return {
        ok: false,
        statusCode: 500,
        body: {
          error: submissionsResult.error,
        },
      };
    }

    const parsedEvents: ParsedWouldAttendEvent[] = [];
    submissionsResult.submissions.forEach((submission) => {
      const parsed = parseEventFromSubmission(submission, signingSecret);
      if (parsed) parsedEvents.push(parsed);
    });

    const snapshot = buildSnapshot(parsedEvents, submissionsResult.submissions.length);

    const submitResult = await submitNetlifyForm(
      wouldAttendSnapshotFormPath,
      wouldAttendSnapshotFormName,
      {
        generated_at: snapshot.generatedAt,
        snapshot_json: JSON.stringify(snapshot),
        processed_events: String(snapshot.processedEvents),
        accepted_events: String(snapshot.acceptedEvents),
        unique_states: String(snapshot.uniqueStates),
        version: String(snapshot.version),
      },
      headers,
    );

    if (!submitResult.ok) {
      console.error("[wouldattend-rollup] Failed to write snapshot.", {
        status: submitResult.status,
        error: submitResult.error,
        attempts: submitResult.attempts,
      });
      return {
        ok: false,
        statusCode: 500,
        body: {
          error: "Failed to write wouldattend snapshot.",
          details: submitResult.error,
          attempts: submitResult.attempts,
        },
      };
    }

    return {
      ok: true,
      statusCode: 200,
      body: {
        generatedAt: snapshot.generatedAt,
        sessionCount: Object.keys(snapshot.countsBySessionId).length,
        processedEvents: snapshot.processedEvents,
        acceptedEvents: snapshot.acceptedEvents,
        uniqueStates: snapshot.uniqueStates,
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected rollup error.";
    console.error("[wouldattend-rollup] Unhandled error.", error);
    return {
      ok: false,
      statusCode: 500,
      body: {
        error: message,
      },
    };
  }
};

export const handler = async (event: HandlerEvent): Promise<HandlerResponse> => {
  const requestOrigin = getHeader(event.headers, "origin");
  const corsHeaders = buildCorsHeaders(requestOrigin);
  const json = (statusCode: number, body: Record<string, unknown>, headers: Record<string, string> = {}): HandlerResponse => {
    return jsonResponse(statusCode, body, {
      ...corsHeaders,
      ...headers,
    });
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

  if (method && method !== "GET" && method !== "POST") {
    return json(405, { error: "Method not allowed." });
  }

  const rollupResult = await runWouldAttendRollup(event.headers);
  return json(rollupResult.statusCode, rollupResult.body);
};
