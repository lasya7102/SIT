const { planSync } = require('../src/services/syncPlanner');

const NOW = new Date('2026-12-16T00:00:00Z');
const daysAgo = (n) => new Date(NOW.getTime() - n * 86400000);
const incomingItem = (key, extra = {}) => ({ sourceKey: key, fingerprint: `fp-${key}`, contentHash: 'h1', title: key, company: 'C', deadline: null, sourceClosed: false, ...extra });
const stored = (key, extra = {}) => ({ _id: `id-${key}`, sourceKey: key, status: 'ACTIVE', contentHash: 'h1', lastSeenAt: daysAgo(1), deadline: null, missedSyncCount: 0, ...extra });
const plan = (args) => planSync({ existing: [], incoming: [], now: NOW, staleAfterDays: 7, trustMissing: true, ...args });

describe('insert / update / duplicate detection', () => {
  test('new listings are inserted as ACTIVE', () => {
    const p = plan({ incoming: [incomingItem('a')] });
    expect(p.inserts).toHaveLength(1);
    expect(p.inserts[0]).toMatchObject({ sourceKey: 'a', status: 'ACTIVE', firstSeenAt: NOW });
    expect(p.inserts[0].sourceClosed).toBeUndefined();
    expect(p.stats.inserted).toBe(1);
  });
  test('duplicates inside one batch (same key OR same fingerprint) are inserted once', () => {
    const p = plan({ incoming: [incomingItem('a'), incomingItem('a'), incomingItem('b', { fingerprint: 'fp-a' })] });
    expect(p.inserts.map((i) => i.sourceKey)).toEqual(['a']);
  });
  test('an already stored listing is never inserted again', () => {
    const p = plan({ existing: [stored('a')], incoming: [incomingItem('a')] });
    expect(p.inserts).toHaveLength(0);
    expect(p.stats.unchanged).toBe(1);
  });
  test('changed content updates the stored record', () => {
    const p = plan({ existing: [stored('a')], incoming: [incomingItem('a', { contentHash: 'h2', title: 'New title' })] });
    expect(p.stats.updated).toBe(1);
    expect(p.updates[0].set).toMatchObject({ title: 'New title', contentHash: 'h2', lastSeenAt: NOW });
  });
  test('unchanged content only refreshes timestamps', () => {
    const p = plan({ existing: [stored('a')], incoming: [incomingItem('a')] });
    expect(p.updates[0].set.title).toBeUndefined();
    expect(p.updates[0].set).toMatchObject({ lastSeenAt: NOW, lastVerifiedAt: NOW, missedSyncCount: 0 });
  });
});

describe('expiry', () => {
  test('past deadline on a returned listing -> EXPIRED', () => {
    const p = plan({ existing: [stored('a')], incoming: [incomingItem('a', { deadline: daysAgo(1) })] });
    expect(p.updates[0].set.status).toBe('EXPIRED');
    expect(p.stats.markedExpired).toBe(1);
  });
  test('new listing that already passed its deadline is stored as EXPIRED', () => {
    expect(plan({ incoming: [incomingItem('a', { deadline: daysAgo(2) })] }).inserts[0].status).toBe('EXPIRED');
  });
  test('stored listing with a past deadline expires even if the API failed (trustMissing=false)', () => {
    const p = plan({ existing: [stored('a', { deadline: daysAgo(1) })], trustMissing: false });
    expect(p.statusChanges[0].set.status).toBe('EXPIRED');
  });
  test('future deadline does not expire', () => {
    const p = plan({ existing: [stored('a', { deadline: new Date(NOW.getTime() + 86400000) })], incoming: [incomingItem('a', { deadline: new Date(NOW.getTime() + 86400000) })] });
    expect(p.updates[0].set.status).toBeUndefined();
  });
  test('listing age alone never expires it (an old posting that is still returned stays ACTIVE)', () => {
    const p = plan({ existing: [stored('a', { lastSeenAt: daysAgo(300) })], incoming: [incomingItem('a', { postedAt: daysAgo(400) })] });
    expect(p.updates[0].set.status).toBeUndefined();
  });
});

describe('stale / missing listings', () => {
  test('missing for fewer than staleAfterDays: counted but stays ACTIVE', () => {
    const p = plan({ existing: [stored('a', { lastSeenAt: daysAgo(3) })] });
    expect(p.touches[0].set).toMatchObject({ missedSyncCount: 1 });
    expect(p.touches[0].set.status).toBeUndefined();
  });
  test('missing for staleAfterDays or more -> STALE, never deleted or INACTIVE', () => {
    const p = plan({ existing: [stored('a', { lastSeenAt: daysAgo(8) })] });
    expect(p.touches[0].set.status).toBe('STALE');
    expect(p.stats.markedStale).toBe(1);
  });
  test('staleAfterDays is configurable', () => {
    expect(plan({ existing: [stored('a', { lastSeenAt: daysAgo(3) })], staleAfterDays: 2 }).touches[0].set.status).toBe('STALE');
  });
  test('API failure / untrusted result: nothing is marked missing', () => {
    const p = plan({ existing: [stored('a', { lastSeenAt: daysAgo(30) })], trustMissing: false });
    expect(p.touches).toHaveLength(0);
    expect(p.statusChanges).toHaveLength(0);
  });
  test('a STALE listing that returns becomes ACTIVE again', () => {
    const p = plan({ existing: [stored('a', { status: 'STALE', missedSyncCount: 4 })], incoming: [incomingItem('a')] });
    expect(p.updates[0].set).toMatchObject({ status: 'ACTIVE', missedSyncCount: 0 });
    expect(p.stats.reactivated).toBe(1);
  });
  test('EXPIRED and INACTIVE listings that are missing are left alone', () => {
    const p = plan({ existing: [stored('a', { status: 'EXPIRED' }), stored('b', { status: 'INACTIVE' })] });
    expect(p.touches).toHaveLength(0);
    expect(p.statusChanges).toHaveLength(0);
  });
});

describe('inactive (source-confirmed removal)', () => {
  test('source says closed -> INACTIVE', () => {
    const p = plan({ existing: [stored('a')], incoming: [incomingItem('a', { sourceClosed: true })] });
    expect(p.updates[0].set.status).toBe('INACTIVE');
    expect(p.stats.markedInactive).toBe(1);
  });
  test('INACTIVE is not reactivated just because the source lists it again', () => {
    const p = plan({ existing: [stored('a', { status: 'INACTIVE' })], incoming: [incomingItem('a')] });
    expect(p.updates[0].set.status).toBeUndefined();
  });
  test('an EXPIRED listing whose deadline was extended comes back ACTIVE', () => {
    const p = plan({ existing: [stored('a', { status: 'EXPIRED' })], incoming: [incomingItem('a', { deadline: new Date(NOW.getTime() + 5 * 86400000) })] });
    expect(p.updates[0].set.status).toBe('ACTIVE');
  });
});
