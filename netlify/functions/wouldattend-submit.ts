import { randomBytes } from "crypto";

import {
  buildCorsHeaders,
  getHeader,
  getOrCreateVoterCookie,
  HandlerEvent,
  HandlerResponse,
  hashVoterId,
  isJsonContentType,
  isRecord,
  jsonResponse,
  normalizeSessionId,
  normalizeString,
  parseBoolean,
  parseJsonBody,
  signWouldAttendEvent,
  submitNetlifyForm,
  wouldAttendEventFormName,
  wouldAttendEventFormPath,
} from "./wouldattend-shared";

type SubmitWouldAttendRequest = {
  sessionId: string;
  setVoted: boolean;
};

const normalizeRequest = (raw: unknown): { ok: true; value: SubmitWouldAttendRequest } | { ok: false; error: string } => {
  if (!isRecord(raw)) return { ok: false, error: "Invalid JSON payload." };

  const sessionId = normalizeSessionId(raw.sessionId);
  if (!sessionId) return { ok: false, error: "Invalid or missing sessionId." };

  const parsedSetVoted = parseBoolean(raw.setVoted);
  if (parsedSetVoted == null) {
    return { ok: false, error: "Invalid or missing setVoted (expected true/false)." };
  }

  return {
    ok: true,
    value: {
      sessionId,
      setVoted: parsedSetVoted,
    },
  };
};

const methodFromEvent = (event: HandlerEvent): string => {
  return normalizeString(event.httpMethod).trim().toUpperCase();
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

  try {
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

    if (method !== "POST") {
      return json(405, { error: "Method not allowed." });
    }

    const contentType = getHeader(event.headers, "content-type") || getHeader(event.headers, "Content-Type");
    if (!isJsonContentType(contentType)) {
      return json(415, { error: "Content-Type must be application/json." });
    }

    const parsedBody = parseJsonBody(event.body);
    if (!parsedBody.ok) return json(400, { error: parsedBody.error });

    const normalized = normalizeRequest(parsedBody.value);
    if (!normalized.ok) return json(400, { error: normalized.error });

    const signingSecret = normalizeString(process.env.WOULDATTEND_HMAC_SECRET).trim();
    if (!signingSecret) {
      return json(500, { error: "Server not configured (missing WOULDATTEND_HMAC_SECRET)." });
    }

    const cookieHeader = getHeader(event.headers, "cookie") || getHeader(event.headers, "Cookie");
    const voter = getOrCreateVoterCookie(cookieHeader);
    const voterHash = hashVoterId(voter.voterId, signingSecret);

    const occurredAt = new Date().toISOString();
    const eventId = randomBytes(8).toString("hex");
    const version = "1";

    const signature = signWouldAttendEvent(
      {
        version,
        eventId,
        sessionId: normalized.value.sessionId,
        voterHash,
        setVoted: normalized.value.setVoted,
        occurredAt,
      },
      signingSecret,
    );

    const submitResult = await submitNetlifyForm(
      wouldAttendEventFormPath,
      wouldAttendEventFormName,
      {
        event_id: eventId,
        session_id: normalized.value.sessionId,
        voter_hash: voterHash,
        set_voted: normalized.value.setVoted ? "1" : "0",
        occurred_at: occurredAt,
        sig: signature,
        version,
      },
      event.headers,
    );

    if (!submitResult.ok) {
      console.error("[wouldattend-submit] Failed to record wouldattend event.", {
        status: submitResult.status,
        error: submitResult.error,
        attempts: submitResult.attempts,
      });
      return json(500, {
        error: "Failed to record wouldattend event.",
        details: submitResult.error,
        attempts: submitResult.attempts,
      });
    }

    const responseHeaders: Record<string, string> = {};
    if (voter.setCookie) responseHeaders["Set-Cookie"] = voter.setCookie;

    return json(200, {
      sessionId: normalized.value.sessionId,
      voted: normalized.value.setVoted,
      queuedAt: occurredAt,
    }, responseHeaders);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected server error.";
    console.error("[wouldattend-submit] Unhandled error.", error);
    return json(500, {
      error: "Unexpected server error while recording wouldattend.",
      details: message,
    });
  }
};
