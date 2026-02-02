/**
 * Shared API Client
 * - Centralizes fetch, JSON handling, timeouts, and retry/backoff
 * - UMD-style export: window.ApiClient in browser, module.exports in CommonJS
 */
(function (global) {
  const DEFAULTS = {
    timeout: 30000,
    retries: 2,
    retryDelayBase: 500, // ms
  };

  function sleep(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  function isRetriable(error, status) {
    if (error && error.name === 'AbortError') return true;
    if (!status) return false;
    // Retry 429 and 5xx
    return status === 429 || (status >= 500 && status < 600);
  }

  async function request(url, options = {}) {
    const cfg = { ...DEFAULTS, ...options };
    let lastError = null;

    for (let attempt = 0; attempt <= cfg.retries; attempt++) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), cfg.timeout);

      try {
        const resp = await fetch(url, { ...options, signal: controller.signal });
        clearTimeout(timeoutId);

        let data = null;
        try {
          data = await resp.json();
        } catch (_) {
          // Non-JSON responses are treated as null data
        }

        if (!resp.ok) {
          const err = new Error(
            (data && (data.error || data.message)) || `Request failed: ${resp.status}`
          );
          err.status = resp.status;
          err.payload = data;
          lastError = err;
          if (attempt < cfg.retries && isRetriable(err, resp.status)) {
            const retryAfter = parseInt(resp.headers.get('retry-after') || '0', 10);
            const backoff = retryAfter > 0 ? retryAfter * 1000 : cfg.retryDelayBase * (attempt + 1);
            await sleep(backoff);
            continue;
          }
          throw err;
        }

        // Successful
        return data;
      } catch (e) {
        clearTimeout(timeoutId);
        lastError = e;
        if (attempt < cfg.retries && isRetriable(e)) {
          const backoff = cfg.retryDelayBase * (attempt + 1);
          await sleep(backoff);
          continue;
        }
        throw e;
      }
    }

    // Should not reach here, but throw last error if it does
    throw lastError || new Error('Unknown request error');
  }

  function withJSON(method, url, body, options = {}) {
    return request(url, {
      method,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      body: body != null ? JSON.stringify(body) : undefined,
      ...options,
    });
  }

  const apiClient = {
    request,
    get(url, options = {}) {
      return request(url, { method: 'GET', ...options });
    },
    postJSON(url, body, options = {}) {
      return withJSON('POST', url, body, options);
    },
    putJSON(url, body, options = {}) {
      return withJSON('PUT', url, body, options);
    },
    deleteJSON(url, body, options = {}) {
      return withJSON('DELETE', url, body, options);
    },
  };

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = apiClient;
  } else {
    global.ApiClient = apiClient;
  }
})(typeof window !== 'undefined' ? window : globalThis);
