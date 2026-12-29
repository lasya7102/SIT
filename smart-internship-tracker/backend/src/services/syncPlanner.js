// The decision-making part of synchronization, as ONE pure function (no database, no network).
// Given what is stored and what the API just returned, it says exactly what to insert / update / change.
// Keeping this separate makes the freshness rules easy to read and easy to test.
//
// Listing status rules (see docs/06_INTERNSHIP_SYNC_FLOW.md):
//   seen + source says closed            -> INACTIVE   (source-confirmed removal)
//   seen + deadline already passed       -> EXPIRED
//   seen otherwise                       -> ACTIVE     (STALE / EXPIRED listings come back; INACTIVE stays INACTIVE)
//   not seen, deadline passed            -> EXPIRED    (always, even if the API failed - it is just a date check)
//   not seen for staleAfterDays          -> STALE      (only when the "missing" information is trustworthy)
// Nothing is ever deleted.

const DAY_MS = 24 * 60 * 60 * 1000;

function planSync({ existing, incoming, now, staleAfterDays, trustMissing }) {
  const existingByKey = new Map(existing.map((doc) => [doc.sourceKey, doc]));
  const plan = { inserts: [], updates: [], touches: [], statusChanges: [], stats: { inserted: 0, updated: 0, unchanged: 0, markedStale: 0, markedExpired: 0, markedInactive: 0, reactivated: 0 } };

  // 1) de-duplicate the incoming batch: same sourceKey, or same fingerprint (same posting under another id)
  const seenKeys = new Set();
  const seenPrints = new Set();
  const unique = [];
  for (const item of incoming) {
    if (seenKeys.has(item.sourceKey) || seenPrints.has(item.fingerprint)) continue;
    seenKeys.add(item.sourceKey);
    seenPrints.add(item.fingerprint);
    unique.push(item);
  }

  const deadlinePassed = (d) => d && new Date(d).getTime() < now.getTime();

  // 2) process listings the source returned
  for (const item of unique) {
    const current = existingByKey.get(item.sourceKey);
    const { sourceClosed, ...fields } = item;

    if (!current) {
      let status = 'ACTIVE';
      let reason = 'New listing';
      if (sourceClosed) { status = 'INACTIVE'; reason = 'Source reported listing closed'; }
      else if (deadlinePassed(item.deadline)) { status = 'EXPIRED'; reason = 'Deadline already passed'; }
      plan.inserts.push({ ...fields, status, statusReason: reason, statusChangedAt: now, firstSeenAt: now, lastSeenAt: now, lastSyncedAt: now, lastVerifiedAt: status === 'ACTIVE' ? now : null, missedSyncCount: 0 });
      plan.stats.inserted++;
      continue;
    }

    // existing listing: decide the new status
    let nextStatus = current.status;
    let reason = '';
    if (sourceClosed) { nextStatus = 'INACTIVE'; reason = 'Source reported listing closed'; }
    else if (current.status === 'INACTIVE') { nextStatus = 'INACTIVE'; } // terminal: only an admin reactivates it
    else if (deadlinePassed(item.deadline)) { nextStatus = 'EXPIRED'; reason = 'Deadline passed'; }
    else { nextStatus = 'ACTIVE'; reason = current.status === 'ACTIVE' ? '' : 'Returned by source again'; }

    const changedContent = current.contentHash !== item.contentHash;
    const statusChanged = nextStatus !== current.status;
    const set = { lastSeenAt: now, lastSyncedAt: now, missedSyncCount: 0 };
    if (nextStatus === 'ACTIVE') set.lastVerifiedAt = now;
    if (statusChanged) { set.status = nextStatus; set.statusReason = reason; set.statusChangedAt = now; }
    if (changedContent) Object.assign(set, fields);

    plan.updates.push({ _id: current._id, set });
    if (changedContent) plan.stats.updated++; else plan.stats.unchanged++;
    if (statusChanged) {
      if (nextStatus === 'INACTIVE') plan.stats.markedInactive++;
      else if (nextStatus === 'EXPIRED') plan.stats.markedExpired++;
      else if (nextStatus === 'ACTIVE') plan.stats.reactivated++;
    }
  }

  // 3) listings we already store but the source did not return this time
  for (const current of existing) {
    if (seenKeys.has(current.sourceKey)) continue;
    if (current.status !== 'ACTIVE' && current.status !== 'STALE') continue; // EXPIRED / INACTIVE stay as they are

    if (deadlinePassed(current.deadline)) {
      plan.statusChanges.push({ _id: current._id, set: { status: 'EXPIRED', statusReason: 'Deadline passed', statusChangedAt: now, lastSyncedAt: now } });
      plan.stats.markedExpired++;
      continue;
    }

    if (!trustMissing) continue; // API failed / partial / empty: absence tells us nothing

    const missed = (current.missedSyncCount || 0) + 1;
    const set = { missedSyncCount: missed, lastSyncedAt: now };
    const daysSinceSeen = (now.getTime() - new Date(current.lastSeenAt).getTime()) / DAY_MS;
    if (current.status === 'ACTIVE' && daysSinceSeen >= staleAfterDays) {
      Object.assign(set, { status: 'STALE', statusReason: `Not returned by the source for ${Math.floor(daysSinceSeen)} days`, statusChangedAt: now });
      plan.stats.markedStale++;
    }
    plan.touches.push({ _id: current._id, set });
  }

  return plan;
}

module.exports = { planSync };
