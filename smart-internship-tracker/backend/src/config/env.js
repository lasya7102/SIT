// Loads environment variables once and exposes them as a plain object.
// Load backend/.env by absolute path, so it is found even when the server is started from another folder.
require('dotenv').config({ path: require('path').join(__dirname, '..', '..', '.env') });

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/smart-internship-tracker',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  cookieMaxAgeDays: Number(process.env.COOKIE_MAX_AGE_DAYS) || 7,
  // Number of reverse proxies in front of the app (Render/Railway/Nginx = 1). Needed so rate limiting sees the real client IP.
  trustProxy: Number(process.env.TRUST_PROXY) || 0,
  clientUrl: process.env.CLIENT_URL || 'http://localhost:5173',

  // Production option: Express also serves the built React app (one origin: no CORS or cross-site cookie trouble).
  serveClient: (process.env.SERVE_CLIENT || 'false') === 'true',
  clientDist: process.env.CLIENT_DIST || require('path').join(__dirname, '..', '..', '..', 'frontend', 'dist'),

  // ---- Rate limits (per IP, per 15 minutes) ----
  rateLimit: {
    apiMax: Number(process.env.RATE_LIMIT_API_MAX) || 600,
    authMax: Number(process.env.RATE_LIMIT_AUTH_MAX) || 20, // login, register, change-password
  },

  // ---- Resume uploads ----
  resume: {
    uploadDir: process.env.UPLOAD_DIR || require('path').join(__dirname, '..', '..', 'uploads'),
    maxSizeMb: Number(process.env.MAX_RESUME_MB) || 5,
    maxHistory: Number(process.env.MAX_RESUME_HISTORY) || 5, // inactive (previous) resumes kept per student
  },

  // ---- IndianAPI (internship source) ----
  indianApi: {
    baseUrl: process.env.INDIANAPI_BASE_URL || 'https://jobs.indianapi.in',
    apiKey: process.env.INDIANAPI_KEY || '',
    limit: Number(process.env.INDIANAPI_LIMIT) || 100, // sent as the `limit` query parameter
    timeoutMs: Number(process.env.INDIANAPI_TIMEOUT_MS) || 20000,
  },

  // ---- Gemini (learning roadmaps ONLY: never percentages, never resume parsing) ----
  gemini: {
    apiKey: process.env.GEMINI_API_KEY || '',
    model: process.env.GEMINI_MODEL || 'gemini-3.8-flash', // change if Google retires it; see docs/11_GEMINI_INTEGRATION.md
    baseUrl: process.env.GEMINI_BASE_URL || 'https://generativelanguage.googleapis.com',
    timeoutMs: Number(process.env.GEMINI_TIMEOUT_MS) || 45000,
    // Gemini 3 models "think" before answering and thinking tokens count against maxOutputTokens, so a long
    // thought can cut the JSON answer off. 'low' keeps room for the roadmap. Ignored for models before Gemini 3.
    thinkingLevel: process.env.GEMINI_THINKING_LEVEL || 'low',
    retries: process.env.GEMINI_RETRIES === undefined ? 1 : Number(process.env.GEMINI_RETRIES), // extra tries for 500/503/network only
    retryDelayMs: Number(process.env.GEMINI_RETRY_DELAY_MS) || 1500,
    maxRoadmapsPerHour: Number(process.env.ROADMAP_MAX_PER_HOUR) || 10, // per student, protects your API quota
  },

  // ---- Notifications (Phase 7) ----
  alerts: {
    // A new internship notifies a student when their match % reaches this (students can raise/lower it for themselves)
    matchThreshold: Number(process.env.ALERT_MATCH_THRESHOLD) || 60,
    // ...and it is labelled "High match" from this level
    highMatchThreshold: Number(process.env.ALERT_HIGH_MATCH_THRESHOLD) || 80,
    // After the first big sync every internship is "new": cap the alerts one student gets per sync (best matches win)
    maxPerRun: Number(process.env.ALERT_MAX_PER_RUN) || 10,
  },
  reminders: {
    enabled: (process.env.REMINDERS_ENABLED || 'true') === 'true',
    cron: process.env.REMINDER_CRON || '*/5 * * * *', // how often due reminders and upcoming dates are checked
    deadlineAlertHours: Number(process.env.DEADLINE_ALERT_HOURS) || 48, // saved internship deadline heads-up
  },

  // ---- Synchronization + freshness rules (all configurable) ----
  sync: {
    enabled: (process.env.SYNC_ENABLED || 'true') === 'true',
    cron: process.env.SYNC_CRON || '0 */12 * * *', // every 12 hours
    runOnStartIfEmpty: (process.env.SYNC_RUN_ON_START_IF_EMPTY || 'true') === 'true',
    // One API request is made per search term. Fewer terms = fewer API credits used.
    searchTerms: (process.env.SYNC_SEARCH_TERMS || 'intern').split(',').map((t) => t.trim()).filter(Boolean),
    // A listing not returned by the source for this many days becomes STALE (it is NOT deleted).
    staleAfterDays: Number(process.env.SYNC_STALE_AFTER_DAYS) || 7,
    // A crashed run releases its lock automatically after this long.
    lockTimeoutMinutes: Number(process.env.SYNC_LOCK_TIMEOUT_MINUTES) || 30,
    // Safety: if a "successful" fetch returns 0 internships, do not treat everything as missing.
    trustEmptyResults: (process.env.SYNC_TRUST_EMPTY_RESULTS || 'false') === 'true',
  },
};

env.isProduction = env.nodeEnv === 'production';
env.isTest = env.nodeEnv === 'test';

// Fail fast: running without a JWT secret would be a security hole.
if (!env.isTest && env.jwtSecret.length < 32) {
  throw new Error('JWT_SECRET must be set in .env and be at least 32 characters long');
}

module.exports = env;
