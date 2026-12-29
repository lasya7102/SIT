const { scoreInternship, rankInternships, matchDistribution, cleanSkills, IMPLICATIONS } = require('../src/services/recommendationEngine');

const job = (skills, extra = {}) => ({ title: 'Intern', company: 'Co', skills, ...extra });

describe('scoreInternship: the formula', () => {
  test('the example from the project brief: 2 of 5 = 40%, gap 60%', () => {
    const r = scoreInternship(['Java', 'SQL', 'React', 'Node.js'], job(['Java', 'Spring Boot', 'SQL', 'Docker', 'REST API']));
    expect(r).toMatchObject({ hasRequirements: true, percent: 40, gapPercent: 60, requiredCount: 5 });
    expect(r.matched).toEqual(['Java', 'SQL']);
    expect(r.missing).toEqual(['Spring Boot', 'Docker', 'REST API']);
  });
  test('all matched = 100% / 0% gap; none matched = 0% / 100% gap', () => {
    expect(scoreInternship(['Java', 'SQL'], job(['Java', 'SQL']))).toMatchObject({ percent: 100, gapPercent: 0, missing: [] });
    expect(scoreInternship(['Python'], job(['Java', 'SQL']))).toMatchObject({ percent: 0, gapPercent: 100, matched: [] });
  });
  test('rounds to whole numbers and gap is always 100 - match', () => {
    expect(scoreInternship(['Java'], job(['Java', 'SQL', 'Git'])).percent).toBe(33);
    expect(scoreInternship(['Java', 'SQL'], job(['Java', 'SQL', 'Git'])).percent).toBe(67);
    expect(scoreInternship(['Java', 'SQL'], job(['Java', 'SQL', 'Git'])).gapPercent).toBe(33);
  });
  test('a student with no skills gets 0% and everything missing', () => {
    expect(scoreInternship([], job(['Java']))).toMatchObject({ percent: 0, missing: ['Java'] });
    expect(scoreInternship(undefined, job(['Java']))).toMatchObject({ percent: 0 });
  });
  test('an internship with no known required skills has NO percentage (not 0, not 100)', () => {
    const r = scoreInternship(['Java'], job([]));
    expect(r).toMatchObject({ hasRequirements: false, percent: null, gapPercent: null, matched: [], missing: [] });
    expect(scoreInternship(['Java'], { title: 'x' }).hasRequirements).toBe(false);
  });
});

describe('scoreInternship: skill name handling', () => {
  test('spelling variations are treated as the same skill', () => {
    const r = scoreInternship(['reactjs', 'node js', 'POSTGRES', ' java '], job(['React', 'Node.js', 'PostgreSQL', 'Java']));
    expect(r.percent).toBe(100);
  });
  test('Java is NOT JavaScript, in either direction', () => {
    expect(scoreInternship(['JavaScript'], job(['Java'])).percent).toBe(0);
    expect(scoreInternship(['Java'], job(['JavaScript'])).percent).toBe(0);
    expect(scoreInternship(['Java', 'JavaScript'], job(['Java', 'JavaScript'])).percent).toBe(100);
  });
  test('C is not C++ or C#', () => {
    expect(scoreInternship(['C++', 'C#'], job(['C'])).percent).toBe(0);
  });
  test('duplicates on either side are counted once', () => {
    expect(scoreInternship(['Java', 'java', 'JAVA'], job(['Java', 'java', 'Java', 'SQL'])).percent).toBe(50);
    expect(cleanSkills(['React', 'reactjs', '', '  '])).toEqual(['React']);
  });
  test('unknown skills the student has do not matter; unknown skills required can only be missing', () => {
    expect(scoreInternship(['Haskell', 'Java'], job(['Java'])).percent).toBe(100);
    expect(scoreInternship(['Java'], job(['Java', 'Haskell'])).missing).toEqual(['Haskell']);
  });
});

describe('implied skills (documented, explicit and small)', () => {
  test('MySQL counts for SQL, and the response says why', () => {
    const r = scoreInternship(['MySQL'], job(['SQL']));
    expect(r.percent).toBe(100);
    expect(r.matchedVia).toEqual({ SQL: 'MySQL' });
  });
  test('Next.js counts for React, TypeScript for JavaScript', () => {
    expect(scoreInternship(['Next.js'], job(['React'])).percent).toBe(100);
    expect(scoreInternship(['TypeScript'], job(['JavaScript'])).percent).toBe(100);
  });
  test('it is one-directional: SQL does not give MySQL, JavaScript does not give TypeScript', () => {
    expect(scoreInternship(['SQL'], job(['MySQL'])).percent).toBe(0);
    expect(scoreInternship(['JavaScript'], job(['TypeScript'])).percent).toBe(0);
  });
  test('Java does not imply anything (and nothing implies Java)', () => {
    expect(Object.values(IMPLICATIONS).flat()).not.toContain('Java');
    expect(IMPLICATIONS.Java).toBeUndefined();
  });
  test('an exact match is not reported as "via"', () => {
    expect(scoreInternship(['SQL', 'MySQL'], job(['SQL'])).matchedVia).toEqual({});
  });
});

describe('rankInternships', () => {
  const A = job(['Java', 'SQL'], { company: 'A', postedAt: '2026-12-01' }); // 100%
  const B = job(['Java', 'SQL', 'Git', 'Docker'], { company: 'B', postedAt: '2026-12-05' }); // 50%
  const C = job([], { company: 'C', postedAt: '2026-12-10' }); // unknown
  const D = job(['Rust'], { company: 'D', postedAt: '2026-12-03' }); // 0%
  const student = ['Java', 'SQL'];

  test('best match first; unknown fit last; input untouched', () => {
    const input = [C, D, B, A];
    const out = rankInternships(student, input);
    expect(out.map((i) => i.company)).toEqual(['A', 'B', 'D', 'C']);
    expect(input.map((i) => i.company)).toEqual(['C', 'D', 'B', 'A']);
    expect(input[0].match).toBeUndefined();
  });
  test('ties: more matched skills first, then newer posting, then company name', () => {
    const t1 = job(['Java', 'SQL', 'Git', 'Docker'], { company: 'Z', postedAt: '2026-12-01' }); // 50% (2 matched)
    const t2 = job(['Java'], { company: 'Y', postedAt: '2026-12-01' }); // 100% (1) ... different percent, so first
    const t3 = job(['Java', 'Rust'], { company: 'X', postedAt: '2026-12-09' }); // 50% (1 matched)
    const t4 = job(['Java', 'Rust'], { company: 'W', postedAt: '2026-12-02' }); // 50% (1 matched), older
    const t5 = job(['Java', 'Rust'], { company: 'V', postedAt: '2026-12-02' }); // same date as t4
    expect(rankInternships(student, [t5, t4, t3, t2, t1]).map((i) => i.company)).toEqual(['Y', 'Z', 'X', 'V', 'W']);
  });
  test('other sorts keep match as the tie-breaker', () => {
    expect(rankInternships(student, [A, B, C, D], 'recent').map((i) => i.company)).toEqual(['C', 'B', 'D', 'A']);
    expect(rankInternships(student, [B, A, D, C], 'company').map((i) => i.company)).toEqual(['A', 'B', 'C', 'D']);
    const p1 = job(['Java'], { company: 'P1', stipendMin: 5000, stipendMax: 8000 });
    const p2 = job(['Java'], { company: 'P2', stipendMin: 10000, stipendMax: 20000 });
    expect(rankInternships(student, [p1, p2], 'stipendHigh').map((i) => i.company)).toEqual(['P2', 'P1']);
    expect(rankInternships(student, [p2, p1], 'stipendLow').map((i) => i.company)).toEqual(['P1', 'P2']);
    expect(rankInternships(student, [p1, p2], 'nonsense').length).toBe(2); // unknown sort falls back to match
  });
  test('recalculation: changing the skills changes the ranking', () => {
    const jobs = [job(['Python'], { company: 'Py' }), job(['Java'], { company: 'Jv' })];
    expect(rankInternships(['Java'], jobs)[0].company).toBe('Jv');
    expect(rankInternships(['Python'], jobs)[0].company).toBe('Py');
  });
});

describe('matchDistribution', () => {
  test('puts every internship in exactly one band', () => {
    const ranked = rankInternships(['Java'], [job(['Java']), job(['Java', 'A']), job(['Java', 'A', 'B', 'C']), job(['Java', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', 'a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n', 'o', 'p', 'q', 'r', 's', 't', 'u', 'v', 'w', 'x', 'y', 'z']), job(['Rust']), job([])]);
    expect(matchDistribution(ranked)).toEqual({ '75-100': 1, '50-74': 1, '25-49': 1, '1-24': 1, '0': 1, unknown: 1 });
  });
});
