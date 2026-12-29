// The only file that talks to Gemini. Sends one prompt, returns the model's text.
//
// Safety rules:
//  - the API key travels in a header (never in the URL) and is stripped from anything we log;
//  - what students see is a short friendly message; the technical reason goes to the server log and to the
//    admin-only connection test, never to the browser of a normal student.
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

// One entry per failure we tell apart. `status` is OUR HTTP status, `student` is the text a student may read.
const FAILURES = {
  AI_NOT_CONFIGURED: { status: 503, student: 'AI roadmap generation is not available right now. Please try again later.' },
  AI_INVALID_KEY: { status: 502, student: 'AI roadmap generation is temporarily unavailable. Please try again later.' },
  AI_UNSUPPORTED_MODEL: { status: 502, student: 'AI roadmap generation is temporarily unavailable. Please try again later.' },
  AI_BILLING_REQUIRED: { status: 502, student: 'AI roadmap generation is temporarily unavailable. Please try again later.' },
  AI_BAD_REQUEST: { status: 502, student: 'AI roadmap generation is temporarily unavailable. Please try again later.' },
  AI_QUOTA_EXCEEDED: { status: 429, student: 'AI roadmap generation has reached its usage limit for now. Please try again later.' },
  AI_NETWORK_ERROR: { status: 502, student: 'Could not reach the AI service. Please check your connection and try again.' },
  AI_TIMEOUT: { status: 504, student: 'The AI service took too long to answer. Please try again.' },
  AI_UNAVAILABLE: { status: 502, student: 'AI roadmap generation is temporarily unavailable. Please try again later.' },
  AI_INVALID_RESPONSE: { status: 502, student: 'The AI service returned an answer we could not read. Please try again.' },
  AI_INVALID_ROADMAP: { status: 502, student: 'The AI returned a roadmap we could not use. Please try again.' },
};

class GeminiError extends ApiError {
  // `technical` is for logs and for admins: what really happened, without any secret
  constructor(code, technical) {
    super(FAILURES[code].status, FAILURES[code].student, undefined, code);
    this.name = 'GeminiError';
    this.technical = redact(technical, env.gemini.apiKey); // never keep a key-shaped string, even in memory
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function isConfigured() {
  return Boolean(env.gemini.apiKey);
}

// Remove the key (and anything key-shaped) from text before it is logged or shown to an admin.
function redact(text, apiKey) {
  let out = String(text ?? '');
  if (apiKey) out = out.split(apiKey).join('[redacted]');
  return out.replace(/AIza[0-9A-Za-z_-]{20,}/g, '[redacted]');
}

// Google's error body looks like { error: { code, message, status, details: [{ reason }] } } (see the "API errors" doc page).
// An INVALID API KEY is reported as HTTP 400 (status INVALID_ARGUMENT, reason API_KEY_INVALID), not 401, so the
// HTTP status alone cannot tell a bad key from a malformed request: we have to read the body.
function classifyHttpError(httpStatus, body) {
  const err = body?.error || {};
  const googleStatus = String(err.status || '');
  const reasons = (Array.isArray(err.details) ? err.details : []).map((d) => String(d?.reason || ''));
  const message = String(err.message || '');
  const technical = `HTTP ${httpStatus}${googleStatus ? ` ${googleStatus}` : ''}${message ? `: ${message}` : ''}`;

  if (reasons.includes('API_KEY_INVALID') || /api key not valid|api key expired|invalid api key/i.test(message)) return new GeminiError('AI_INVALID_KEY', technical);
  if (httpStatus === 401) return new GeminiError('AI_INVALID_KEY', technical);
  if (httpStatus === 403) return new GeminiError('AI_INVALID_KEY', `${technical} (permission denied: key restricted, leaked/blocked, or API not enabled for its project)`);
  if (httpStatus === 404 || googleStatus === 'NOT_FOUND') return new GeminiError('AI_UNSUPPORTED_MODEL', `${technical} (model "${env.gemini.model}" is unknown or not available for generateContent)`);
  if (httpStatus === 429 || googleStatus === 'RESOURCE_EXHAUSTED') return new GeminiError('AI_QUOTA_EXCEEDED', technical);
  if (httpStatus === 400 && googleStatus === 'FAILED_PRECONDITION') return new GeminiError('AI_BILLING_REQUIRED', `${technical} (free tier not available in this region: enable billing in Google AI Studio)`);
  if (httpStatus === 400) return new GeminiError('AI_BAD_REQUEST', technical);
  if (httpStatus >= 500) return new GeminiError('AI_UNAVAILABLE', technical); // 500, 503, 504
  return new GeminiError('AI_UNAVAILABLE', technical);
}

// Thinking is limited for Gemini 3 and later; older models reject the field, so it is only sent when it is understood.
function thinkingConfigFor(config) {
  if (!config.thinkingLevel || !/^gemini-(\d+)/.test(config.model)) return undefined;
  const major = Number(config.model.match(/^gemini-(\d+)/)[1]);
  return major >= 3 ? { thinkingLevel: config.thinkingLevel } : undefined;
}

// One HTTP attempt. Throws GeminiError for every failure.
async function attemptOnce(prompt, { fetchFn, config, json, maxOutputTokens }) {
  const url = `${config.baseUrl}/v1beta/models/${encodeURIComponent(config.model)}:generateContent`;
  const generationConfig = { temperature: 0.4, maxOutputTokens };
  if (json) generationConfig.responseMimeType = 'application/json';
  const thinking = thinkingConfigFor(config);
  if (thinking) generationConfig.thinkingConfig = thinking;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs);
  let res;
  try {
    res = await fetchFn(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-goog-api-key': config.apiKey },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig }),
      signal: controller.signal,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw new GeminiError('AI_TIMEOUT', `No answer within ${config.timeoutMs} ms`);
    throw new GeminiError('AI_NETWORK_ERROR', `Request failed before any response: ${redact(err.cause?.code || err.message, config.apiKey)}`);
  } finally {
    clearTimeout(timer);
  }

  if (!res.ok) {
    let errorBody = null;
    try { errorBody = await res.json(); } catch { /* not JSON: classify by status alone */ }
    const failure = classifyHttpError(res.status, errorBody);
    failure.technical = redact(failure.technical, config.apiKey); // the key actually in use may differ from env (tests, admin tools)
    throw failure;
  }

  let body;
  try {
    body = await res.json();
  } catch {
    throw new GeminiError('AI_INVALID_RESPONSE', 'HTTP 200 but the body is not JSON');
  }
  if (body?.promptFeedback?.blockReason) throw new GeminiError('AI_INVALID_RESPONSE', `Prompt blocked: ${body.promptFeedback.blockReason}`);
  const candidate = body?.candidates?.[0];
  const parts = candidate?.content?.parts;
  const text = Array.isArray(parts) ? parts.filter((p) => !p?.thought).map((p) => p?.text || '').join('') : '';
  // MAX_TOKENS = the answer (or the thinking before it) used up the allowance, so the JSON is cut off.
  if (candidate?.finishReason === 'MAX_TOKENS') throw new GeminiError('AI_INVALID_RESPONSE', 'Answer was cut off (finishReason MAX_TOKENS): raise the limit or lower GEMINI_THINKING_LEVEL');
  if (!text.trim()) throw new GeminiError('AI_INVALID_RESPONSE', `Empty answer${candidate?.finishReason ? ` (finishReason ${candidate.finishReason})` : ''}`);
  return text;
}

// Returns the raw text the model produced.
// Retries only temporary trouble (HTTP 500/503/504 and network failures) with a growing pause. It never retries a bad
// key, an unknown model, a bad request or an exhausted quota (repeating them cannot succeed), nor a timeout.
async function generateText(prompt, { fetchFn = fetch, config = env.gemini, json = true, maxOutputTokens = 8192, log = console.error } = {}) {
  if (!config.apiKey) {
    const err = new GeminiError('AI_NOT_CONFIGURED', 'GEMINI_API_KEY is empty: add it to backend/.env and restart');
    log(`[gemini] ${err.code}: ${err.technical}`);
    throw err;
  }
  const retries = Math.max(0, config.retries ?? 0);
  let lastError;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    try {
      return await attemptOnce(prompt, { fetchFn, config, json, maxOutputTokens });
    } catch (err) {
      lastError = err;
      const transient = err.code === 'AI_UNAVAILABLE' || err.code === 'AI_NETWORK_ERROR';
      if (!transient || attempt === retries) break;
      await sleep((config.retryDelayMs ?? 0) * 2 ** attempt);
    }
  }
  log(`[gemini] ${lastError.code}: ${redact(lastError.technical, config.apiKey)}`);
  throw lastError;
}

// Smallest possible real request: proves key + model + network work before spending tokens on a roadmap.
async function ping({ fetchFn = fetch, config = env.gemini } = {}) {
  const startedAt = Date.now();
  const base = { configured: Boolean(config.apiKey), model: config.model };
  try {
    const text = await generateText('Reply with the single word OK.', { fetchFn, config: { ...config, retries: 0 }, json: false, maxOutputTokens: 64, log: () => {} });
    return { ...base, ok: true, latencyMs: Date.now() - startedAt, reply: text.trim().slice(0, 40) };
  } catch (err) {
    if (!(err instanceof GeminiError)) throw err;
    return { ...base, ok: false, code: err.code, hint: redact(err.technical, config.apiKey), latencyMs: Date.now() - startedAt };
  }
}

module.exports = { generateText, ping, isConfigured, classifyHttpError, redact, GeminiError, FAILURES };
