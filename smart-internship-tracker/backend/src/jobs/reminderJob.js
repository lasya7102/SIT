// Every few minutes: notify for due reminders, saved-listing deadlines, and today/tomorrow assessments, assignments and interviews.
const cron = require('node-cron');
const env = require('../config/env');
const { processDue, scanUpcomingEvents } = require('../services/reminderService');
const { scanEvents } = require('../services/eventNotificationService');

async function tick(label) {
  try {
    const due = await processDue();
    const events = await scanUpcomingEvents(); // saved-listing deadline alerts
    const days = await scanEvents(); // assessment / assignment / interview today + tomorrow (IST)
    if (due.processed || events.sent || days.created || days.removed || days.updated) console.log(`[reminders:${label}] due=${due.processed} deadline-alerts=${events.sent} events: created=${days.created} updated=${days.updated} removed=${days.removed}`);
  } catch (err) {
    console.error(`[reminders:${label}] ${err.message}`); // never crash the server
  }
}

function startReminderJob() {
  if (!env.reminders.enabled) return console.log('Reminder checks are disabled (REMINDERS_ENABLED=false)');
  if (!cron.validate(env.reminders.cron)) return console.error(`Invalid REMINDER_CRON "${env.reminders.cron}": reminder checks not started`);
  cron.schedule(env.reminders.cron, () => tick('cron'), { noOverlap: true });
  console.log(`Reminder checks scheduled: ${env.reminders.cron}`);
  tick('startup'); // catch anything that became due while the server was off (not awaited)
}

module.exports = { startReminderJob };
