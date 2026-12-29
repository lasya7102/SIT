const { matchSkillLists, groupByCategory } = require('../src/utils/skills');
const { extractSkills, extractEducation, cleanText } = require('../src/services/resumeParser');

describe('list-context skills (C, Go, R)', () => {
  test('single letters count only inside a skills list', () => {
    expect(matchSkillLists('Languages: C, C++, Java').sort()).toEqual(['C']);
    expect(matchSkillLists('Go | Python | R | SQL').sort()).toEqual(['Go', 'R']);
    expect(matchSkillLists('Plan A, plan B, option C')).toEqual([]); // "option C" is not a standalone list item
    expect(matchSkillLists('I like to go to the park and read')).toEqual([]);
    expect(matchSkillLists('Grade: C')).toEqual([]);
  });
});

describe('resume skill extraction', () => {
  const text = 'Skills: C, C++, Java, JavaScript | Python\nReact.js, Node.js, Express, MongoDB, MySQL, Git, Docker';
  test('finds and canonicalizes skills; Java and JavaScript stay separate', () => {
    expect(extractSkills(text)).toEqual(['C', 'C++', 'Docker', 'Express.js', 'Git', 'Java', 'JavaScript', 'MongoDB', 'MySQL', 'Node.js', 'Python', 'React']);
    expect(extractSkills('Worked with JavaScript only')).toEqual(['JavaScript']);
  });
  test('groups skills into the five dashboard categories', () => {
    const g = groupByCategory(['Java', 'React', 'Node.js', 'MySQL', 'Docker', 'SomethingUnknown']);
    expect(g['Programming Languages']).toEqual(['Java']);
    expect(g.Frontend).toEqual(['React']);
    expect(g.Backend).toEqual(['Node.js']);
    expect(g.Databases).toEqual(['MySQL']);
    expect(g.Tools).toEqual(['Docker', 'SomethingUnknown']); // unknown skills go to Tools
  });
});

describe('education extraction', () => {
  test('degree, institution and years', () => {
    const e = extractEducation('EDUCATION\nB.Tech in Computer Science, Jawaharlal Nehru Technological University\n2023 - 2027\nCGPA 8.4');
    expect(e[0]).toMatchObject({ degree: 'B.Tech', institution: 'Jawaharlal Nehru Technological University', years: '2023 - 2027' });
  });
  test('institution on the next line, several degrees, no match -> empty', () => {
    const e = extractEducation('Bachelor of Technology\nIndian Institute of Technology Madras\n2019-2023\nM.Tech Data Science 2024');
    expect(e.map((x) => x.degree)).toEqual(['B.Tech', 'M.Tech']);
    expect(e[0].institution).toBe('Indian Institute of Technology Madras');
    expect(extractEducation('I enjoy chess and cooking')).toEqual([]);
  });
  test('long paragraphs are ignored', () => {
    expect(extractEducation(`I hold a bachelor ${'x '.repeat(200)}`)).toEqual([]);
  });
});

describe('cleanText', () => {
  test('removes parser page markers and collapses blank space', () => {
    expect(cleanText('Hello\n\n\n\n-- 1 of 2 --\n\nWorld')).toBe('Hello\n\nWorld');
  });
});
