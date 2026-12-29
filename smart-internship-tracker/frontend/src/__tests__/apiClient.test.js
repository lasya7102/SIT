import { describe, it, expect } from 'vitest';
import client from '../api/client';

// Run the response-error interceptor directly with fake axios errors.
const fail = (error) => client.interceptors.response.handlers.find(Boolean).rejected(error).catch((e) => e);

describe('API client error wrapper', () => {
  it('uses the backend message and code when the server sent one', async () => {
    const err = await fail({ response: { status: 502, data: { message: 'AI roadmap generation is temporarily unavailable. Please try again later.', code: 'AI_UNAVAILABLE' } }, config: { url: '/skills/roadmap' } });
    expect(err.message).toBe('AI roadmap generation is temporarily unavailable. Please try again later.');
    expect(err).toMatchObject({ status: 502, code: 'AI_UNAVAILABLE' });
  });
  it('never leaks axios technical text', async () => {
    const err = await fail({ message: 'Request failed with status code 500', response: { status: 500, data: '<html>stack trace</html>' }, config: { url: '/x' } });
    expect(err.message).toBe('Something went wrong. Please try again.');
    const offline = await fail({ message: 'Network Error', request: {}, config: { url: '/x' } });
    expect(offline.message).toBe('Cannot reach the server. Please check your connection and try again.');
  });
});
