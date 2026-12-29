// Schedules the internship synchronization with node-cron.
const cron = require('node-cron');
const env = require('../config/env');
const Internship = require('../models/Internship');
const { runSync } = require('../services/syncService');

async function safeRun(trigger) {
  try {
    const { run } = await runSync({ trigger });
    console.log(`[sync:${trigger}] ${run.status} fetched=${run.fetchedCount} kept=${run.keptCount} inserted=${run.inserted} updated=${run.updated} stale=${run.markedStale} expired=${run.markedExpired}`);
  } catch (err) {
    // A 409 just means another run is in progress; anything else is logged. Never crash the server.
    console.error(`[sync:${trigger}] ${err.message}`);
  }
}

async function startSyncJob() {
  if (!env.sync.enabled) return console.log('Internship sync is disabled (SYNC_ENABLED=false)');
  if (!env.indianApi.apiKey) return console.warn('INDIANAPI_KEY is not set: scheduled sync not started. Add it to backend/.env');
  if (!cron.validate(env.sync.cron)) return console.error(`Invalid SYNC_CRON "${env.sync.cron}": scheduled sync not started`);

  // noOverlap stops node-cron itself from starting a run while the previous one is active;
  // the database lock in syncLock.js also protects against manual runs and multiple servers.
  cron.schedule(env.sync.cron, () => safeRun('cron'), { noOverlap: true });
  console.log(`Internship sync scheduled: ${env.sync.cron}`);

  if (env.sync.runOnStartIfEmpty && (await Internship.estimatedDocumentCount()) === 0) {
    console.log('No internships stored yet: running first sync in the background');
    safeRun('startup'); // not awaited, so the server starts immediately
  }
}

module.exports = { startSyncJob };
