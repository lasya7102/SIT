// Usage: npm run test:gemini
// Sends ONE tiny real request ("Reply with the single word OK") to Gemini and says what worked or what is wrong.
// Run this BEFORE generating a roadmap in the app. It saves nothing and never prints the API key.
const env = require('../src/config/env');
const { ping } = require('../src/services/geminiClient');

const ADVICE = {
  AI_NOT_CONFIGURED: 'GEMINI_API_KEY is empty. Create a key in Google AI Studio, put it in backend/.env and run this again.',
  AI_INVALID_KEY: 'Google rejected the key (an invalid key is reported as HTTP 400 API_KEY_INVALID, a blocked or restricted key as 403). Create a new key and check its restrictions.',
  AI_UNSUPPORTED_MODEL: `Google does not know the model "${env.gemini.model}". Pick a current model from https://ai.google.dev/gemini-api/docs/models and set GEMINI_MODEL.`,
  AI_QUOTA_EXCEEDED: 'The free-tier or billing quota is used up. Wait, or check the limits of your project in Google AI Studio.',
  AI_BILLING_REQUIRED: 'The free tier is not available for your region: enable billing in Google AI Studio.',
  AI_NETWORK_ERROR: 'This computer could not reach generativelanguage.googleapis.com. Check internet, VPN, proxy or firewall.',
  AI_TIMEOUT: `No answer within ${env.gemini.timeoutMs} ms. Try again or raise GEMINI_TIMEOUT_MS.`,
  AI_UNAVAILABLE: 'Google is having temporary trouble (5xx). Try again in a few minutes.',
  AI_BAD_REQUEST: 'Google rejected the request itself (HTTP 400). Check GEMINI_MODEL and GEMINI_THINKING_LEVEL.',
  AI_INVALID_RESPONSE: 'Google answered, but with something unusable (see the hint).',
};

(async () => {
  console.log(`Model: ${env.gemini.model}   Thinking level: ${env.gemini.thinkingLevel || '(model default)'}   Key set: ${env.gemini.apiKey ? 'yes' : 'NO'}`);
  const result = await ping();
  if (result.ok) return console.log(`\nOK in ${result.latencyMs} ms. Gemini replied: "${result.reply}"\nThe connection works: you can now generate a roadmap in the app.`);
  console.log(`\nFAILED: ${result.code}\nDetail: ${result.hint}\nWhat to do: ${ADVICE[result.code] || 'See docs/17_DEBUGGING_GUIDE.md'}`);
  process.exitCode = 1;
})();
