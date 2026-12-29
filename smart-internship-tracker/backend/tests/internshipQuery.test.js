const { buildFilter } = require('../src/services/internshipQueryService');

describe('internship filter builder', () => {
  test('default shows ACTIVE only; includeStale adds STALE', () => {
    expect(buildFilter({}).$and[0]).toEqual({ status: { $in: ['ACTIVE'] } });
    expect(buildFilter({ includeStale: 'true' }).$and[0]).toEqual({ status: { $in: ['ACTIVE', 'STALE'] } });
  });
  test('search text is regex-escaped (no regex injection)', () => {
    const f = buildFilter({ search: 'c++(' });
    const regex = f.$and[1].$or[0].title;
    expect(regex.test('C++( developer')).toBe(true);
    expect(() => buildFilter({ search: '(((' })).not.toThrow();
  });
  test('skills are normalized and all must match', () => {
    const f = buildFilter({ skills: 'reactjs, node js' });
    expect(f.$and).toContainEqual({ skills: { $all: ['React', 'Node.js'] } });
  });
  test('stipend range, paid, work mode, duration, posted date', () => {
    const f = buildFilter({ minStipend: '5000', maxStipend: '20000', paid: 'true', workMode: 'REMOTE', maxDuration: '6', postedWithin: '7' });
    expect(f.$and).toContainEqual({ stipendMax: { $gte: 5000 } });
    expect(f.$and).toContainEqual({ stipendMin: { $lte: 20000 } });
    expect(f.$and).toContainEqual({ isPaid: true });
    expect(f.$and).toContainEqual({ workMode: 'REMOTE' });
    expect(f.$and).toContainEqual({ durationMonths: { $lte: 6 } });
    expect(f.$and.some((c) => c.postedAt && c.postedAt.$gte instanceof Date)).toBe(true);
  });
  test('invalid work mode and junk numbers are ignored', () => {
    const f = buildFilter({ workMode: 'MARS', minStipend: 'abc' });
    expect(f.$and).toHaveLength(1);
  });
  test('sorting by stipend / deadline hides listings where that value is unknown', () => {
    expect(buildFilter({ sort: 'stipendHigh' }).$and).toContainEqual({ stipendMax: { $ne: null } });
    expect(buildFilter({ sort: 'deadline' }).$and).toContainEqual({ deadline: { $ne: null } });
  });
});
