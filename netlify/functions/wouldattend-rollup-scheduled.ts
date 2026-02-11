import { runWouldAttendRollup } from "./wouldattend-rollup";
import { wouldAttendRollupSchedule } from "./wouldattend-config";

type RollupHeaders = Record<string, string | undefined>;

const jsonHeaders: HeadersInit = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};

const requestHeaders = (request: Request): RollupHeaders => {
  const headers: RollupHeaders = {};
  request.headers.forEach((value, key) => {
    headers[key] = value;
  });
  return headers;
};

const responseFromRollup = (statusCode: number, body: Record<string, unknown>): Response => {
  return new Response(JSON.stringify(body), {
    status: statusCode,
    headers: jsonHeaders,
  });
};

export const config = {
  schedule: wouldAttendRollupSchedule,
};

const handler = async (request: Request): Promise<Response> => {
  const rollupResult = await runWouldAttendRollup(requestHeaders(request));
  return responseFromRollup(rollupResult.statusCode, rollupResult.body);
};

export default handler;
