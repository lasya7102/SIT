const env = require('./config/env');
const connectDB = require('./config/db');
const app = require('./app');
const { startSyncJob } = require('./jobs/syncJob');
const { startReminderJob } = require('./jobs/reminderJob');

// Says only whether each key is present, never the key itself.
function logIntegrations() {
  console.log(`IndianAPI key: ${env.indianApi.apiKey ? 'set' : 'MISSING (internship sync cannot run)'}`);
  console.log(`Gemini key: ${env.gemini.apiKey ? `set (model ${env.gemini.model})` : 'MISSING (AI roadmaps disabled)'}`);
}

async function start() {
  logIntegrations();
  await connectDB();
  app.listen(env.port, () => console.log(`API listening on http://localhost:${env.port}`));
  await startSyncJob();
  startReminderJob();
}

start().catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
