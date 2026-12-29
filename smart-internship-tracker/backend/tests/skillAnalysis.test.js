const { countDemand, analyzeGap } = require('../src/services/skillAnalysis');
const { getRole, titleMatchesRole } = require('../src/utils/roles');

const jobs = [
  { skills: ['Java', 'SQL', 'Docker'] },
  { skills: ['Java', 'Spring Boot', 'SQL'] },
  { skills: ['java', 'REST API'] }, // lower case must be normalised to the same skill
  { skills: ['React'] },
  { skills: [] }, // no detected skills: not counted either way
];

describe('countDemand', () => {
  test('counts internships per skill (real counts, normalised, sorted)', () => {
    const d = countDemand(jobs);
    expect(d.totalInternships).toBe(5);
    expect(d.withSkills).toBe(4);
    expect(d.skills.slice(0, 2)).toEqual([{ skill: 'Java', count: 3, percent: 75 }, { skill: 'SQL', count: 2, percent: 50 }]);
    expect(d.skills.find((s) => s.skill === 'React')).toEqual({ skill: 'React', count: 1, percent: 25 });
  });

  test('a skill listed twice in one internship counts once', () => {
    expect(countDemand([{ skills: ['Java', 'Java', 'java'] }]).skills).toEqual([{ skill: 'Java', count: 1, percent: 100 }]);
  });

  test('no data -> empty, never invented numbers', () => {
    expect(countDemand([])).toEqual({ totalInternships: 0, withSkills: 0, lowSample: true, skills: [] });
    expect(countDemand([{ skills: [] }]).skills).toEqual([]);
  });

  test('lowSample flag turns off at 5 internships with skills', () => {
    expect(countDemand(Array(4).fill({ skills: ['Java'] })).lowSample).toBe(true);
    expect(countDemand(Array(5).fill({ skills: ['Java'] })).lowSample).toBe(false);
  });
});

describe('analyzeGap', () => {
  test('existing, missing, coverage and priority from real demand', () => {
    const g = analyzeGap(['Java', 'React'], jobs);
    expect(g.existing.map((s) => s.skill)).toEqual(['Java', 'React']);
    expect(g.missing.map((s) => s.skill)).toEqual(['SQL', 'Docker', 'REST API', 'Spring Boot']); // by demand, then name
    expect(g.coverage).toBe(33); // 2 of 6 demanded skills
    expect(g.priority).toEqual(['SQL', 'Docker', 'REST API', 'Spring Boot']);
  });

  test('priority is capped, most demanded first', () => {
    const g = analyzeGap([], [{ skills: ['Java', 'SQL', 'Docker', 'React', 'Node.js', 'Git', 'AWS'] }], { priorityCount: 3 });
    expect(g.priority).toHaveLength(3);
    expect(g.missing.length).toBeGreaterThan(3); // more are missing than flagged
  });

  test('uses the same implication rule as recommendations (MySQL counts as SQL), and says why', () => {
    const g = analyzeGap(['MySQL'], [{ skills: ['SQL'] }]);
    expect(g.existing[0]).toMatchObject({ skill: 'SQL', have: true, via: 'MySQL' });
    expect(g.coverage).toBe(100);
  });

  test('Java never counts as JavaScript', () => {
    const g = analyzeGap(['JavaScript'], [{ skills: ['Java'] }]);
    expect(g.missing.map((s) => s.skill)).toEqual(['Java']);
  });

  test('only the top N demanded skills are compared', () => {
    const g = analyzeGap([], [{ skills: ['Java', 'SQL', 'Docker'] }], { top: 2 });
    expect(g.considered).toHaveLength(2);
  });

  test('coverage is rounded to the nearest whole percent (2 of 3 = 67)', () => {
    expect(analyzeGap(['Java', 'SQL'], [{ skills: ['Java', 'SQL', 'Docker'] }]).coverage).toBe(67);
  });

  test('no demand data -> coverage null (not 0 or 100)', () => {
    expect(analyzeGap(['Java'], []).coverage).toBeNull();
  });
});

describe('roles', () => {
  const m = (title, key) => titleMatchesRole(title, getRole(key));
  test('keyword rules on the title', () => {
    expect(m('Backend Developer Intern', 'BACKEND')).toBe(true);
    expect(m('Back-end Engineer', 'BACKEND')).toBe(true);
    expect(m('Frontend Intern', 'BACKEND')).toBe(false);
    expect(m('Full Stack Intern', 'FULLSTACK')).toBe(true);
    expect(m('Java Developer Intern', 'JAVA')).toBe(true);
    expect(m('JavaScript Developer Intern', 'JAVA')).toBe(false); // Java is not JavaScript
    expect(m('Marketing Intern', 'SOFTWARE')).toBe(false);
    expect(m('Anything at all', 'ANY')).toBe(true);
  });
  test('unknown role -> null', () => {
    expect(getRole('WIZARD')).toBeNull();
    expect(getRole(undefined).key).toBe('ANY');
    expect(getRole('backend').key).toBe('BACKEND');
  });
});
