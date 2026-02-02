// Shared response helpers for Netlify Functions
// Standardizes { ok, data, error } while preserving existing payload shapes.

function buildBody(statusCode, payload) {
  const isOk = statusCode >= 200 && statusCode < 300;
  let body = {};
  if (payload && typeof payload === 'object') {
    body = { ...payload };
  } else if (payload !== undefined) {
    body = { data: payload };
  }

  // Add ok flag; keep prior shape intact
  body.ok = isOk;

  // Back-compat: if success is commonly used by callers, default to true on success
  if (isOk && body.success === undefined) {
    body.success = true;
  }

  // Ensure error structure on failures
  if (!isOk) {
    if (typeof body.error !== 'string') {
      body.error = body.error?.message || body.message || 'Request failed';
    }
    // avoid misleading success markers
    body.success = false;
  }

  return body;
}

function json(statusCode, payload, extraHeaders) {
  const body = buildBody(statusCode, payload);
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      ...extraHeaders,
    },
    body: JSON.stringify(body),
  };
}

function ok(payload, headers) { return json(200, payload, headers); }
function created(payload, headers) { return json(201, payload, headers); }
function badRequest(message, details, headers) { return json(400, { error: message, details }, headers); }
function unauthorized(message = 'Unauthorized', headers) { return json(401, { error: message }, headers); }
function notFound(message = 'Not found', headers) { return json(404, { error: message }, headers); }
function serverError(message, details, headers) { return json(500, { error: message || 'Server error', details }, headers); }

module.exports = {
  json,
  ok,
  created,
  badRequest,
  unauthorized,
  notFound,
  serverError,
};
