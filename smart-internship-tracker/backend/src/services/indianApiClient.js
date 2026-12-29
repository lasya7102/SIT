// Talks to IndianAPI over HTTP. Nothing else in the app knows about URLs or headers.
// Uses Node's built-in fetch, so no extra dependency is needed.
const env = require('../config/env');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class IndianApiError extends Error {
  constructor(message, { status, retryable, retryAfterMs } = {}) {
    super(message);
    this.name = 'IndianApiError';
    this.status = status;
    this.retryable = Boolean(retryable);
    this.retryAfterMs = retryAfterMs; // from the Retry-After header of a 429, when the API sends one
  }
}

const MAX_WAIT_MS = 15000; // never sleep longer than this because of a Retry-After header

function parseRetryAfter(value) {
  const seconds = Number(value);
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds * 1000, MAX_WAIT_MS) : undefined;
}

// One HTTP request. Returns the parsed JSON body.
async function requestOnce(path, params) {
  const { baseUrl, apiKey, timeoutMs } = env.indianApi;
  if (!apiKey) throw new IndianApiError('INDIANAPI_KEY is not set in backend/.env', { retryable: false });

  const url = new URL(path, baseUrl);
  Object.entries(params).forEach(([k, v]) => v !== undefined && v !== '' && url.searchParams.set(k, String(v)));

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { headers: { 'X-Api-Key': apiKey, Accept: 'application/json' }, signal: controller.signal });
    if (res.status === 401) throw new IndianApiError('IndianAPI rejected the API key (401)', { status: 401, retryable: false });
    if (res.status === 422) throw new IndianApiError('IndianAPI rejected the request parameters (422)', { status: 422, retryable: false });
    // 429 is temporary: one bounded wait is worth it (the sync also pauses between terms), but never a tight loop.
    if (res.status === 429) throw new IndianApiError('IndianAPI rate limit reached (429)', { status: 429, retryable: true, retryAfterMs: parseRetryAfter(res.headers?.get?.('retry-after')) });
    if (!res.ok) throw new IndianApiError(`IndianAPI responded with HTTP ${res.status}`, { status: res.status, retryable: res.status >= 500 });
    try {
      return await res.json();
    } catch {
      throw new IndianApiError('IndianAPI returned a response that is not valid JSON', { status: res.status, retryable: false });
    }
  } catch (err) {
    if (err instanceof IndianApiError) throw err;
    // network failure or timeout: worth retrying
    throw new IndianApiError(err.name === 'AbortError' ? 'IndianAPI request timed out' : `Network error: ${err.message}`, { retryable: true });
  } finally {
    clearTimeout(timer);
  }
}

// The documentation shows a plain array. We also accept { jobs | data | results: [...] } in case that changes.
function extractList(body) {
  if (Array.isArray(body)) return body;
  if (body && typeof body === 'object') {
    for (const key of ['jobs', 'data', 'results']) if (Array.isArray(body[key])) return body[key];
  }
  throw new IndianApiError('IndianAPI response was not a list of jobs', { retryable: false });
}

// Fetch jobs for one search term, retrying temporary failures (network / 5xx) with a growing delay.
async function fetchJobs({ title, limit = env.indianApi.limit, retries = 2, retryDelayMs = 1000 } = {}) {
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const body = await requestOnce('/jobs', { limit, title });
      return extractList(body);
    } catch (err) {
      lastError = err;
      if (!err.retryable || attempt === retries) break;
      await sleep(Math.min(Math.max(retryDelayMs * 2 ** attempt, err.retryAfterMs || 0), MAX_WAIT_MS));
    }
  }
  throw lastError;
}

module.exports = { requestOnce, fetchJobs, IndianApiError, extractList };
