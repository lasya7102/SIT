const { matchSkills, normalizeSkill } = require('../src/utils/skills');

describe('skill matching', () => {
  test('Java is not confused with JavaScript (either direction)', () => {
    expect(matchSkills('Strong JavaScript knowledge')).toEqual(['JavaScript']);
    expect(matchSkills('Core Java and OOP')).toEqual(['Java']);
    expect(matchSkills('Java, JavaScript')).toEqual(['Java', 'JavaScript']);
  });
  test('normalizes common spellings to one canonical name', () => {
    expect(matchSkills('reactjs, node js, Mongo DB, postgres, RESTful APIs')).toEqual(['MongoDB', 'Node.js', 'PostgreSQL', 'REST API', 'React']);
  });
  test('C++ and C# are not read as C', () => {
    const s = matchSkills('C++ and C# experience');
    expect(s).toContain('C++');
    expect(s).toContain('C#');
    expect(s).not.toContain('C');
  });
  test('plain English words are not treated as skills', () => {
    expect(matchSkills('go to the node and spring into rest')).toEqual([]);
  });
  test('SQL is not matched inside MySQL/NoSQL words', () => {
    expect(matchSkills('MySQL')).toEqual(['MySQL']);
    expect(matchSkills('NoSQL')).toEqual([]);
  });
  test('normalizeSkill handles user typed skills and keeps unknown ones', () => {
    expect(normalizeSkill('reactjs')).toBe('React');
    expect(normalizeSkill('Node JS')).toBe('Node.js');
    expect(normalizeSkill('Haskell')).toBe('Haskell');
    expect(normalizeSkill('  ')).toBe('');
  });
});
