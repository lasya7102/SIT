// Usage:
//   npm run job:events                                          run the event-notification check for the real "now"
//   npm run job:events -- --now "2026-12-30T09:00:00+05:30"    pretend it is that moment (nothing about the system clock changes)
//   npm run job:events -- --now "2026-12-30T09:00" --dry-run   only print what WOULD be created / removed
//
// How the simulation works: the job takes `now` as a plain argument, so we simply pass another value. The computer's
// clock is never touched. A time without a zone (like 2026-12-30T09:00) is read as India time.
// Safety: it refuses to run when NODE_ENV=production, because it changes notifications in the database it is pointed at.
// Use a development database (MONGO_URI in backend/.env).
const env = require('../src/config/env');
const connectDB = require('../src/config/db');
const mongoose = require('mongoose');
const { parseIstInput, istDayKey, formatIstDate, formatIstTime } = require('../src/utils/istTime');
const { scanEvents, planEvents } = require('../src/services/eventNotificationService');

const arg = (name) => { const i = process.argv.indexOf(`--${name}`); return i === -1 ? undefined : process.argv[i + 1]; };
const flag = (name) => process.argv.includes(`--${name}`);

(async () => {
  if (process.env.NODE_ENV === 'production') {
    console.error('Refusing to run: NODE_ENV=production. This script is for development databases only.');
    process.exit(1);
  }
  const now = arg('now') ? parseIstInput(arg('now')) : new Date();
  if (!now) { console.error('Could not read --now. Example: --now "2026-12-30T09:00:00+05:30"'); process.exit(1); }
  console.log(`Simulated now: ${formatIstDate(now)}, ${formatIstTime(now)} IST (IST day ${istDayKey(now)})${arg('now') ? '' : '  [real time]'}`);

  await connectDB();
  if (flag('dry-run')) {
    const Application = require('../src/models/Application');
    const Internship = require('../src/models/Internship');
    const apps = await Application.find({}).lean();
    const listings = new Map((await Internship.find({ _id: { $in: apps.map((a) => a.internship) } }).select('title company').lean()).map((l) => [String(l._id), l]));
    let n = 0;
    for (const a of apps) for (const p of planEvents(a, listings.get(String(a.internship)), now)) { n += 1; console.log(` would exist: [${p.period}] ${p.message}  (${p.detail})  key=${p.key}`); }
    console.log(`${n} notification(s) would exist. Nothing was changed (dry run).`);
  } else {
    const result = await scanEvents(now);
    console.log('Done:', result);
  }
  await mongoose.disconnect();
})().catch((e) => { console.error('Failed:', e.message); process.exit(1); });
