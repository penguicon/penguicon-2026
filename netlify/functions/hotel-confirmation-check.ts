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

type CheckConfirmationRequest = {
  confirmationNumber: string;
};

type RateLimitEntry = {
  count: number;
  resetAt: number;
};

const baseHeaders: Record<string, string> = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const confirmationNumberPattern = /^\d{8}$/;
const rateLimitWindowMs = 5 * 60 * 1000;
const rateLimitMaxRequests = 20;
const ipRateLimits = new Map<string, RateLimitEntry>();

const hotelConfirmationNumbers = new Set<string>([
  "74208993",
  "87717609",
  "81874336",
  "81874329",
  "70335320",
  "94508225",
  "93520077",
  "85734221",
  "90456889",
  "83008816",
  "95523669",
  "89732453",
  "86844782",
  "95240374",
  "81713754",
  "86031132",
  "74737880",
  "98985120",
  "92136732",
  "82546714",
  "82546713",
  "99544981",
  "85659458",
  "74885690",
  "91275426",
  "95659934",
  "74779136",
  "84186123",
  "72463629",
  "87926447",
  "95340557",
  "81929610",
  "90614941",
  "87562517",
  "91441455",
  "74943058",
  "83148605",
  "30226128",
  "91201222",
  "89756772",
  "30227616",
  "92563554",
  "92560862",
  "75924262",
  "96602997",
  "86337334",
  "91673982",
  "72524798",
  "83534660",
  "92555080",
  "97177056",
  "85781854",
  "82016324",
  "72628297",
  "98799010",
  "74781381",
  "78254521",
  "86577941",
  "95704741",
  "80493194",
  "73959625",
  "83257448",
  "80708859",
  "78438629",
  "87881334",
  "80161961",
  "93956039",
  "75388649",
  "84127767",
  "89027284",
  "84233636",
  "79165892",
  "86531744",
  "76773108",
  "82623274",
  "79022545",
  "94450157",
  "82451455",
  "74825078",
  "72433901",
  "99324387",
  "71929920",
  "83811941",
  "78883689",
  "99285565",
  "99838838",
  "82882637",
  "94076317",
  "94072261",
  "90656671",
  "30229222",
  "79454284",
  "83041152",
  "80430552",
  "93488218",
  "80736802",
  "82551005",
  "82551003",
  "30228742",
  "76673790",
  "83449367",
  "99179050",
  "83941120",
  "83941119",
  "84429808",
  "89154229",
  "83963364",
  "82258251",
  "99433054",
  "94461929",
  "94458270",
  "83176763",
  "79089518",
  "84758136",
  "83274629",
]);

const jsonResponse = (statusCode: number, body: Record<string, unknown>, headers: Record<string, string> = {}): HandlerResponse => {
  return {
    statusCode,
    headers: {
      ...baseHeaders,
      ...headers,
    },
    body: JSON.stringify(body),
  };
};

const normalizeString = (value: unknown): string => {
  if (value == null) return "";
  return String(value);
};

const isRecord = (value: unknown): value is Record<string, unknown> => {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
};

const getHeader = (headers: Record<string, string | undefined>, name: string): string => {
  const direct = headers[name];
  if (typeof direct === "string" && direct) return direct;

  const normalizedName = name.trim().toLowerCase();
  for (const key of Object.keys(headers)) {
    if (key.trim().toLowerCase() !== normalizedName) continue;
    const value = headers[key];
    if (typeof value === "string" && value) return value;
  }

  return "";
};

const firstCsvValue = (value: string): string => {
  const [first] = value.split(",", 1);
  return normalizeString(first).trim();
};

const getClientIp = (headers: Record<string, string | undefined>): string => {
  const netlifyClientIp = normalizeString(getHeader(headers, "x-nf-client-connection-ip")).trim();
  if (netlifyClientIp) return netlifyClientIp;

  const forwardedFor = normalizeString(getHeader(headers, "x-forwarded-for")).trim();
  if (forwardedFor) {
    const firstForwarded = firstCsvValue(forwardedFor);
    if (firstForwarded) return firstForwarded;
  }

  const realIp = normalizeString(getHeader(headers, "x-real-ip")).trim();
  if (realIp) return realIp;

  return "unknown";
};

const pruneExpiredRateLimits = (now: number): void => {
  for (const [ip, entry] of ipRateLimits.entries()) {
    if (entry.resetAt <= now) {
      ipRateLimits.delete(ip);
    }
  }
};

const checkAndConsumeRateLimit = (clientIp: string, now: number): { allowed: true } | { allowed: false; retryAfterSeconds: number } => {
  const existing = ipRateLimits.get(clientIp);

  if (!existing || existing.resetAt <= now) {
    ipRateLimits.set(clientIp, {
      count: 1,
      resetAt: now + rateLimitWindowMs,
    });
    return { allowed: true };
  }

  if (existing.count >= rateLimitMaxRequests) {
    const retryAfterSeconds = Math.max(1, Math.ceil((existing.resetAt - now) / 1000));
    return {
      allowed: false,
      retryAfterSeconds,
    };
  }

  existing.count += 1;
  ipRateLimits.set(clientIp, existing);
  return { allowed: true };
};

const isJsonContentType = (value: string | undefined): boolean => {
  if (!value) return false;
  return value.split(";")[0].trim().toLowerCase() === "application/json";
};

const parseJsonBody = (rawBody: string | null): { ok: true; value: unknown } | { ok: false; error: string } => {
  if (typeof rawBody !== "string" || !rawBody.trim()) {
    return { ok: false, error: "Missing JSON request body." };
  }

  try {
    return {
      ok: true,
      value: JSON.parse(rawBody),
    };
  } catch {
    return { ok: false, error: "Malformed JSON request body." };
  }
};

const normalizeRequest = (raw: unknown): { ok: true; value: CheckConfirmationRequest } | { ok: false; error: string } => {
  if (!isRecord(raw)) return { ok: false, error: "Invalid JSON payload." };

  const confirmationNumber = normalizeString(raw.confirmationNumber).trim();
  if (!confirmationNumberPattern.test(confirmationNumber)) {
    return { ok: false, error: "confirmationNumber must be exactly 8 digits." };
  }

  return {
    ok: true,
    value: {
      confirmationNumber,
    },
  };
};

const methodFromEvent = (event: HandlerEvent): string => {
  return normalizeString(event.httpMethod).trim().toUpperCase();
};

export const handler = async (event: HandlerEvent): Promise<HandlerResponse> => {
  try {
    const method = methodFromEvent(event);

    if (method === "OPTIONS") {
      return {
        statusCode: 204,
        headers: baseHeaders,
        body: "",
      };
    }

    if (method !== "POST") {
      return jsonResponse(405, { error: "Method not allowed." });
    }

    const now = Date.now();
    pruneExpiredRateLimits(now);

    const clientIp = getClientIp(event.headers);
    const rateLimitResult = checkAndConsumeRateLimit(clientIp, now);
    if (!rateLimitResult.allowed) {
      return jsonResponse(
        429,
        {
          error: "Too many attempts from this IP. Please wait and try again.",
          retryAfterSeconds: rateLimitResult.retryAfterSeconds,
        },
        {
          "Retry-After": String(rateLimitResult.retryAfterSeconds),
        },
      );
    }

    const contentType = getHeader(event.headers, "content-type");
    if (!isJsonContentType(contentType)) {
      return jsonResponse(415, { error: "Content-Type must be application/json." });
    }

    const parsed = parseJsonBody(event.body);
    if (!parsed.ok) return jsonResponse(400, { error: parsed.error });

    const normalized = normalizeRequest(parsed.value);
    if (!normalized.ok) return jsonResponse(400, { error: normalized.error });

    const inBlock = hotelConfirmationNumbers.has(normalized.value.confirmationNumber);
    const message = inBlock
      ? "That confirmation number is in the Penguicon room block."
      : "That confirmation number is not in the Penguicon room block. Please email conchair26@penguicon.org for assistance.";

    return jsonResponse(200, {
      inBlock,
      message,
    });
  } catch (error) {
    console.error("[hotel-confirmation-check] Unhandled error.", error);
    return jsonResponse(500, { error: "Unexpected server error." });
  }
};
