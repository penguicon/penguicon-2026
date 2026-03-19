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
  "30226128",
  "30227616",
  "30228742",
  "30229222",
  "70121764",
  "70206408",
  "70313433",
  "70335320",
  "70450581",
  "71682370",
  "71801986",
  "71929920",
  "72420250",
  "72463629",
  "72524798",
  "72628297",
  "72723170",
  "72754532",
  "72893327",
  "72929611",
  "73365820",
  "73959625",
  "74208993",
  "74306680",
  "74779136",
  "74781381",
  "74822158",
  "74825078",
  "74885690",
  "74943058",
  "74975612",
  "75093996",
  "75388649",
  "75445954",
  "75468899",
  "75484814",
  "75497165",
  "75723712",
  "75924262",
  "75928553",
  "76673790",
  "76773108",
  "77050436",
  "77183602",
  "78087678",
  "78193932",
  "78254521",
  "78387767",
  "78438629",
  "78566958",
  "78578270",
  "78883689",
  "79022545",
  "79089518",
  "79165892",
  "79383883",
  "79454284",
  "79573650",
  "79912670",
  "79969697",
  "80161961",
  "80416043",
  "80430552",
  "80493194",
  "80708859",
  "80736802",
  "81088566",
  "81249763",
  "81494054",
  "81696948",
  "81713754",
  "81874329",
  "81874336",
  "81929610",
  "82016324",
  "82258251",
  "82451455",
  "82546713",
  "82546714",
  "82551003",
  "82551005",
  "82623274",
  "82684541",
  "82804153",
  "82882637",
  "83008816",
  "83041152",
  "83148605",
  "83162327",
  "83176763",
  "83257448",
  "83274629",
  "83438361",
  "83449367",
  "83534660",
  "83811941",
  "83941119",
  "83941120",
  "83963364",
  "84127767",
  "84186123",
  "84233636",
  "84429808",
  "85323844",
  "85659458",
  "85734221",
  "85781854",
  "86031132",
  "86337334",
  "86359434",
  "86466697",
  "86531744",
  "86577941",
  "86844782",
  "87073498",
  "87562517",
  "87675014",
  "87717609",
  "87881334",
  "87926447",
  "88393301",
  "88421611",
  "88446583",
  "88535886",
  "88754167",
  "88838026",
  "88970610",
  "89027284",
  "89154229",
  "89732453",
  "89756772",
  "89789396",
  "90456889",
  "90590249",
  "90614941",
  "90656671",
  "90830965",
  "91201222",
  "91275426",
  "91441455",
  "91673982",
  "91740167",
  "92136732",
  "92283872",
  "92555080",
  "92560862",
  "92563554",
  "93080971",
  "93488218",
  "93520077",
  "93835357",
  "93956039",
  "94023244",
  "94072261",
  "94076317",
  "94450157",
  "94458270",
  "94461929",
  "94508225",
  "94695062",
  "95066622",
  "95151602",
  "95240374",
  "95340557",
  "95523669",
  "95659934",
  "95704741",
  "95983716",
  "96008031",
  "96320857",
  "96370871",
  "96456413",
  "96602997",
  "96630209",
  "97177056",
  "97819119",
  "98008359",
  "98799010",
  "99014620",
  "99054667",
  "99121205",
  "99144057",
  "99179050",
  "99285565",
  "99324387",
  "99433054",
  "99544981",
  "99657490",
  "99838838",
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
