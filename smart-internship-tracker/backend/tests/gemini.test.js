const { generateText } = require('../src/services/geminiClient');
const { validateRoadmap } = require('../src/services/roadmapValidator');

const config = { apiKey: 'SECRET-KEY-123', model: 'm1', baseUrl: 'https://gem.test', timeoutMs: 50 };
const reply = (status, body) => async () => ({ status, ok: status >= 200 && status < 300, json: async () => { if (body === undefined) throw new Error('no json'); return body; } });
const text = (t) => ({ candidates: [{ content: { parts: [{ text: t }] } }] });

const { ping, redact, classifyHttpError } = require('../src/services/geminiClient');

const quiet = () => {};
const call = (fetchFn, cfg = {}, opts = {}) => generateText('hi', { fetchFn, config: { ...config, ...cfg }, log: quiet, ...opts });
const googleError = (status, reason, message) => ({ error: { code: status, status: reason, message, details: [{ reason }] } });

describe('geminiClient', () => {
  test('sends the key in a header (not the URL) and returns the text', async () => {
    let seen;
    const out = await call(async (url, opts) => { seen = { url, opts }; return reply(200, text('{"a":1}'))(); });
    expect(out).toBe('{"a":1}');
    expect(seen.url).toBe('https://gem.test/v1beta/models/m1:generateContent');
    expect(seen.url).not.toContain('SECRET');
    expect(seen.opts.headers['x-goog-api-key']).toBe('SECRET-KEY-123');
    expect(JSON.parse(seen.opts.body).generationConfig.responseMimeType).toBe('application/json');
  });

  test('joins multiple parts and ignores "thought" parts', async () => {
    expect(await call(reply(200, { candidates: [{ content: { parts: [{ text: 'a' }, { text: 'b' }] } }] }))).toBe('ab');
    expect(await call(reply(200, { candidates: [{ content: { parts: [{ text: 'secret thinking', thought: true }, { text: 'ok' }] } }] }))).toBe('ok');
  });

  test('missing key -> AI_NOT_CONFIGURED, friendly message, no request is made', async () => {
    const fetchFn = jest.fn();
    const err = await call(fetchFn, { apiKey: '' }).catch((e) => e);
    expect(err).toMatchObject({ statusCode: 503, code: 'AI_NOT_CONFIGURED' });
    expect(err.message).not.toMatch(/GEMINI_API_KEY/);
    expect(err.technical).toMatch(/GEMINI_API_KEY/); // setup detail stays in logs / admin test only
    expect(fetchFn).not.toHaveBeenCalled();
  });

  test.each([
    ['invalid key arrives as HTTP 400 API_KEY_INVALID', 400, googleError(400, 'INVALID_ARGUMENT', 'API key not valid. Please pass a valid API key.'), 502, 'AI_INVALID_KEY'],
    ['401', 401, {}, 502, 'AI_INVALID_KEY'],
    ['403 permission denied', 403, googleError(403, 'PERMISSION_DENIED', 'denied'), 502, 'AI_INVALID_KEY'],
    ['unsupported model 404', 404, googleError(404, 'NOT_FOUND', 'model not found'), 502, 'AI_UNSUPPORTED_MODEL'],
    ['quota 429', 429, googleError(429, 'RESOURCE_EXHAUSTED', 'quota'), 429, 'AI_QUOTA_EXCEEDED'],
    ['billing precondition', 400, googleError(400, 'FAILED_PRECONDITION', 'free tier not available'), 502, 'AI_BILLING_REQUIRED'],
    ['other 400', 400, googleError(400, 'INVALID_ARGUMENT', 'bad field'), 502, 'AI_BAD_REQUEST'],
    ['500', 500, {}, 502, 'AI_UNAVAILABLE'],
    ['503', 503, {}, 502, 'AI_UNAVAILABLE'],
  ])('%s', async (_n, http, body, status, code) => {
    const err = await call(reply(http, body)).catch((e) => e);
    expect(err).toMatchObject({ statusCode: status, code });
  });

  test('invalid-key body with HTTP 400 is classified by its reason, not only its status', () => {
    expect(classifyHttpError(400, { error: { details: [{ reason: 'API_KEY_INVALID' }] } }).code).toBe('AI_INVALID_KEY');
  });

  test('network failure and timeout are different codes', async () => {
    await expect(call(async () => { throw new TypeError('fetch failed'); })).rejects.toMatchObject({ statusCode: 502, code: 'AI_NETWORK_ERROR' });
    const slow = (url, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))));
    await expect(call(slow)).rejects.toMatchObject({ statusCode: 504, code: 'AI_TIMEOUT' });
  });

  test('blocked, empty, non-JSON and truncated answers are AI_INVALID_RESPONSE', async () => {
    const bad = (body) => call(reply(200, body)).catch((e) => e);
    for (const body of [{ promptFeedback: { blockReason: 'SAFETY' } }, { candidates: [] }, text('   '), undefined,
      { candidates: [{ finishReason: 'MAX_TOKENS', content: { parts: [{ text: '{"a":' }] } }] }]) {
      expect(await bad(body)).toMatchObject({ code: 'AI_INVALID_RESPONSE', statusCode: 502 });
    }
  });

  test('transient trouble (503, network) is retried; success on the second try', async () => {
    const fetchFn = jest.fn().mockResolvedValueOnce(await reply(503, {})()).mockResolvedValueOnce(await reply(200, text('{"ok":1}'))());
    expect(await call(fetchFn, { retries: 1, retryDelayMs: 0 })).toBe('{"ok":1}');
    expect(fetchFn).toHaveBeenCalledTimes(2);
    const net = jest.fn().mockRejectedValueOnce(new TypeError('fetch failed')).mockResolvedValueOnce(await reply(200, text('x'))());
    expect(await call(net, { retries: 1, retryDelayMs: 0 })).toBe('x');
  });

  test('retries stop at the limit', async () => {
    const fetchFn = jest.fn(reply(503, {}));
    await expect(call(fetchFn, { retries: 2, retryDelayMs: 0 })).rejects.toMatchObject({ code: 'AI_UNAVAILABLE' });
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  test.each([
    [400, googleError(400, 'INVALID_ARGUMENT', 'API key not valid')], [403, {}], [404, {}], [429, {}],
  ])('HTTP %i is never retried', async (http, body) => {
    const fetchFn = jest.fn(reply(http, body));
    await call(fetchFn, { retries: 3, retryDelayMs: 0 }).catch(() => {});
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  test('a timeout is not retried', async () => {
    const slow = jest.fn((url, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))));
    await call(slow, { retries: 3, retryDelayMs: 0 }).catch(() => {});
    expect(slow).toHaveBeenCalledTimes(1);
  });

  test('thinkingLevel is sent only for Gemini 3+ models', async () => {
    const bodyFor = async (model) => { let b; await call(async (u, o) => { b = JSON.parse(o.body); return reply(200, text('{}'))(); }, { model, thinkingLevel: 'low' }); return b.generationConfig; };
    expect((await bodyFor('gemini-3.8-flash')).thinkingConfig).toEqual({ thinkingLevel: 'low' });
    expect((await bodyFor('gemini-2.5-flash')).thinkingConfig).toBeUndefined();
  });

  test('the key never appears in any error message, technical detail or log line', async () => {
    const logs = [];
    const leaky = googleError(400, 'INVALID_ARGUMENT', 'bad key SECRET-KEY-123 and AIzaSyA1234567890abcdefghijklmnopqrstu');
    for (const [status, body] of [[400, leaky], [401, {}], [404, {}], [429, {}], [500, leaky]]) {
      const err = await call(reply(status, body), {}, { log: (l) => logs.push(l) }).catch((e) => e);
      expect(err.message).not.toContain('SECRET');
      expect(err.technical || '').not.toContain('SECRET');
      expect(err.technical || '').not.toMatch(/AIza[0-9A-Za-z_-]{20,}/);
    }
    expect(logs.join('\n')).not.toContain('SECRET');
    expect(logs.join('\n')).toMatch(/\[gemini\]/);
  });

  test('redact strips the configured key and Google-style keys', () => {
    expect(redact('x SECRET-KEY-123 y AIzaSyA1234567890abcdefghijklmnopqrstu z', 'SECRET-KEY-123')).not.toMatch(/SECRET|AIza/);
  });
});

describe('gemini ping (admin connectivity test)', () => {
  test('ok: minimal request, no key in the result', async () => {
    const out = await ping({ fetchFn: reply(200, text('OK')), config });
    expect(out).toMatchObject({ configured: true, model: 'm1', ok: true, reply: 'OK' });
    expect(JSON.stringify(out)).not.toContain('SECRET');
  });
  test('failure: code and redacted hint, no throw', async () => {
    const out = await ping({ fetchFn: reply(404, googleError(404, 'NOT_FOUND', 'x')), config });
    expect(out).toMatchObject({ ok: false, code: 'AI_UNSUPPORTED_MODEL' });
    expect(JSON.stringify(out)).not.toContain('SECRET');
  });
  test('not configured', async () => {
    expect(await ping({ fetchFn: jest.fn(), config: { ...config, apiKey: '' } })).toMatchObject({ configured: false, ok: false, code: 'AI_NOT_CONFIGURED' });
  });
});

const good = (skill, extra = {}) => ({ skill, why: 'Because', topics: ['t1'], exercises: ['e1'], project: 'Build x', weeks: 2, resources: [{ title: 'Official docs', type: 'docs' }], ...extra });
const wrap = (...skills) => JSON.stringify({ summary: 'Plan', skills });

describe('validateRoadmap', () => {
  test('accepts a complete answer and keeps the model order', () => {
    const r = validateRoadmap(wrap(good('Docker'), good('SQL')), ['SQL', 'Docker']);
    expect(r.ok).toBe(true);
    expect(r.items.map((i) => i.skill)).toEqual(['Docker', 'SQL']);
    expect(r.summary).toBe('Plan');
  });

  test('accepts markdown fences, fixes skill-name case, clamps weeks, rounds', () => {
    const r = validateRoadmap('```json\n' + wrap(good('docker', { weeks: 99 })) + '\n```', ['Docker']);
    expect(r.ok).toBe(true);
    expect(r.items[0]).toMatchObject({ skill: 'Docker', weeks: 12 });
    expect(validateRoadmap(wrap(good('Docker', { weeks: 2.6 })), ['Docker']).items[0].weeks).toBe(3);
  });

  test.each([
    ['not JSON', 'sure! here is your plan'],
    ['no skills array', '{"summary":"x"}'],
    ['JSON array', '[1,2]'],
  ])('rejects %s', (name, t) => expect(validateRoadmap(t, ['Docker']).ok).toBe(false));

  test('rejects when a requested skill is missing', () => {
    const r = validateRoadmap(wrap(good('Docker')), ['Docker', 'SQL']);
    expect(r).toMatchObject({ ok: false });
    expect(r.reason).toContain('SQL');
  });

  test.each([
    ['no why', { why: '' }], ['no topics', { topics: [] }], ['no exercises', { exercises: 'x' }],
    ['no project', { project: ' ' }], ['weeks not a number', { weeks: 'soon' }], ['weeks zero', { weeks: 0 }],
  ])('rejects an incomplete entry: %s', (name, patch) => {
    expect(validateRoadmap(wrap(good('Docker', patch)), ['Docker']).ok).toBe(false);
  });

  test('drops skills we did not ask for and duplicates', () => {
    const r = validateRoadmap(wrap(good('Docker'), good('Kubernetes'), good('Docker', { why: 'again' })), ['Docker']);
    expect(r.items).toHaveLength(1);
    expect(r.items[0].why).toBe('Because');
  });

  test('never keeps URLs from the model, trims and caps text and lists', () => {
    const r = validateRoadmap(wrap(good('Docker', {
      resources: [{ title: 'Docs', type: 'docs' }, { title: 'See https://evil.example/x', type: 'course' }, 'Docker book'],
      topics: Array.from({ length: 20 }, (_, i) => `topic ${i}`),
      why: 'w'.repeat(1000),
    })), ['Docker']);
    expect(r.items[0].resources.map((x) => x.title)).toEqual(['Docs', 'Docker book']);
    expect(r.items[0].topics).toHaveLength(8);
    expect(r.items[0].why).toHaveLength(400);
  });

  test('text is kept as plain data (markup is not interpreted here; React escapes it on screen)', () => {
    const r = validateRoadmap(wrap(good('Docker', { why: '<img src=x onerror=alert(1)>' })), ['Docker']);
    expect(r.items[0].why).toBe('<img src=x onerror=alert(1)>');
  });
});
