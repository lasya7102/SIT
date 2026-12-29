process.env.INDIANAPI_KEY = 'test-key';
jest.resetModules();
const { fetchJobs, extractList } = require('../src/services/indianApiClient');

const respond = (status, body) => ({ ok: status >= 200 && status < 300, status, json: async () => { if (body === undefined) throw new Error('bad json'); return body; } });
afterEach(() => { global.fetch = undefined; });

describe('IndianAPI client', () => {
  test('sends the key header, limit and title, returns the list', async () => {
    global.fetch = jest.fn().mockResolvedValue(respond(200, [{ id: 1 }]));
    const list = await fetchJobs({ title: 'intern', limit: 5 });
    expect(list).toEqual([{ id: 1 }]);
    const [url, opts] = global.fetch.mock.calls[0];
    expect(String(url)).toBe('https://jobs.indianapi.in/jobs?limit=5&title=intern');
    expect(opts.headers['X-Api-Key']).toBe('test-key');
  });
  test('retries temporary failures (500) then succeeds', async () => {
    global.fetch = jest.fn().mockResolvedValueOnce(respond(500, {})).mockResolvedValueOnce(respond(200, []));
    await expect(fetchJobs({ title: 'intern', retryDelayMs: 1 })).resolves.toEqual([]);
    expect(global.fetch).toHaveBeenCalledTimes(2);
  });
  test('gives up after the retries and reports the error', async () => {
    global.fetch = jest.fn().mockResolvedValue(respond(503, {}));
    await expect(fetchJobs({ title: 'intern', retries: 2, retryDelayMs: 1 })).rejects.toThrow(/503/);
    expect(global.fetch).toHaveBeenCalledTimes(3);
  });
  test('does not retry a bad key (401) or bad parameters (422)', async () => {
    for (const status of [401, 422]) {
      global.fetch = jest.fn().mockResolvedValue(respond(status, {}));
      await expect(fetchJobs({ title: 'x', retryDelayMs: 1 })).rejects.toThrow(new RegExp(String(status)));
      expect(global.fetch).toHaveBeenCalledTimes(1);
    }
  });
  test('429 is retried a bounded number of times, then reported', async () => {
    global.fetch = jest.fn().mockResolvedValue(respond(429, {}));
    await expect(fetchJobs({ title: 'x', retries: 1, retryDelayMs: 1 })).rejects.toThrow(/429/);
    expect(global.fetch).toHaveBeenCalledTimes(2);
    global.fetch = jest.fn().mockResolvedValueOnce(respond(429, {})).mockResolvedValueOnce(respond(200, [{ id: 1 }]));
    await expect(fetchJobs({ title: 'x', retryDelayMs: 1 })).resolves.toHaveLength(1);
  });
  test('network errors are retried', async () => {
    global.fetch = jest.fn().mockRejectedValueOnce(new Error('ECONNRESET')).mockResolvedValueOnce(respond(200, []));
    await expect(fetchJobs({ title: 'x', retryDelayMs: 1 })).resolves.toEqual([]);
  });
  test('a response that is not a list is rejected', async () => {
    global.fetch = jest.fn().mockResolvedValue(respond(200, { message: 'hello' }));
    await expect(fetchJobs({ title: 'x' })).rejects.toThrow(/not a list/);
  });
  test('invalid JSON is rejected', async () => {
    global.fetch = jest.fn().mockResolvedValue(respond(200, undefined));
    await expect(fetchJobs({ title: 'x' })).rejects.toThrow(/not valid JSON/);
  });
  test('extractList tolerates { jobs: [...] }', () => {
    expect(extractList({ jobs: [1, 2] })).toEqual([1, 2]);
  });
  test('an empty list is a valid answer', async () => {
    global.fetch = jest.fn().mockResolvedValue(respond(200, []));
    await expect(fetchJobs({ title: 'x' })).resolves.toEqual([]);
  });
  test('a timeout is reported and retried like a network error', async () => {
    global.fetch = jest.fn((url, { signal }) => new Promise((_, reject) => signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))));
    const env = require('../src/config/env');
    const old = env.indianApi.timeoutMs; env.indianApi.timeoutMs = 20;
    try {
      await expect(fetchJobs({ title: 'x', retries: 1, retryDelayMs: 1 })).rejects.toThrow(/timed out/);
      expect(global.fetch).toHaveBeenCalledTimes(2);
    } finally { env.indianApi.timeoutMs = old; }
  });
  test('Retry-After on a 429 is honoured but capped', async () => {
    const withHeader = { ...respond(429, {}), headers: { get: (h) => (h === 'retry-after' ? '1000' : null) } };
    global.fetch = jest.fn().mockResolvedValue(withHeader);
    const { requestOnce } = require('../src/services/indianApiClient');
    const err = await requestOnce('/jobs', {}).catch((e) => e);
    expect(err.retryAfterMs).toBe(15000); // 1000 s is capped
  });
  test('the key is sent only in the X-Api-Key header, never in the URL, and /jobs is the path', async () => {
    global.fetch = jest.fn().mockResolvedValue(respond(200, []));
    await fetchJobs({ title: 'intern', limit: 7 });
    const [url, opts] = global.fetch.mock.calls[0];
    expect(String(url)).toMatch(/\/jobs\?/);
    expect(String(url)).not.toContain('test-key');
    expect(opts.headers['X-Api-Key']).toBe('test-key');
  });
});
