const { normalizeIndianApiItem, parseStipend, parseDuration, detectWorkMode, safeUrl, isInternship } = require('../src/services/internshipNormalizer');

const base = { id: 7, title: 'Backend Intern', company: 'Acme', location: 'Hyderabad', job_type: 'Internship', posted_date: '2026-12-01T10:00:00Z' };

describe('internship normalizer', () => {
  test('keeps internships and skips ordinary jobs', () => {
    expect(isInternship({ title: 'Software Engineer', job_type: 'Full Time' })).toBe(false);
    expect(isInternship({ title: 'Software Engineering Intern' })).toBe(true);
    expect(isInternship({ title: 'Analyst', job_type: 'Internship' })).toBe(true);
    expect(isInternship({ title: 'International Sales Manager' })).toBe(false); // "intern" inside another word
    expect(normalizeIndianApiItem({ id: 1, title: 'Senior Dev', company: 'X' })).toBeNull();
  });
  test('skips items without a title or company, and non-objects', () => {
    expect(normalizeIndianApiItem({ ...base, company: '' })).toBeNull();
    expect(normalizeIndianApiItem(null)).toBeNull();
    expect(normalizeIndianApiItem('text')).toBeNull();
  });
  test('uses the source id as the identity when present', () => {
    const item = normalizeIndianApiItem(base);
    expect(item.externalId).toBe('7');
    expect(item.sourceKey).toBe('indianapi:7');
  });
  test('falls back to a fingerprint identity when there is no id, and it is stable', () => {
    const a = normalizeIndianApiItem({ ...base, id: undefined });
    const b = normalizeIndianApiItem({ ...base, id: undefined, company: ' ACME ', title: 'backend  intern' });
    expect(a.externalId).toBeNull();
    expect(a.sourceKey).toMatch(/^indianapi:fp:/);
    expect(a.sourceKey).toBe(b.sourceKey);
  });
  test('content hash changes only when the listing changes', () => {
    const a = normalizeIndianApiItem({ ...base, job_description: 'one' });
    const same = normalizeIndianApiItem({ ...base, job_description: 'one' });
    const changed = normalizeIndianApiItem({ ...base, job_description: 'two' });
    expect(a.contentHash).toBe(same.contentHash);
    expect(a.contentHash).not.toBe(changed.contentHash);
  });
  test('extracts skills from requirement text', () => {
    const item = normalizeIndianApiItem({ ...base, education_and_skills: 'Java, Spring Boot, SQL, Docker, REST API' });
    expect(item.skills).toEqual(['Docker', 'Java', 'REST API', 'SQL', 'Spring Boot']);
  });
  test('unsafe apply links are dropped, http(s) kept', () => {
    expect(safeUrl('javascript:alert(1)')).toBe('');
    expect(safeUrl('data:text/html,hi')).toBe('');
    expect(safeUrl('not a url')).toBe('');
    expect(safeUrl('https://example.com/apply')).toBe('https://example.com/apply');
  });
  test('invalid dates become null instead of crashing', () => {
    expect(normalizeIndianApiItem({ ...base, posted_date: 'garbage' }).postedAt).toBeNull();
  });
  test('deadline is read only if the source provides one', () => {
    expect(normalizeIndianApiItem(base).deadline).toBeNull();
    expect(normalizeIndianApiItem({ ...base, last_date: '2026-12-31' }).deadline).toBeInstanceOf(Date);
  });
  test('source closed flags are detected', () => {
    expect(normalizeIndianApiItem({ ...base, status: 'Closed' }).sourceClosed).toBe(true);
    expect(normalizeIndianApiItem({ ...base, is_active: false }).sourceClosed).toBe(true);
    expect(normalizeIndianApiItem(base).sourceClosed).toBe(false);
  });
});

describe('stipend / duration / work mode parsing', () => {
  test.each([
    ['Stipend Rs. 10,000 - 15,000 per month', { stipendMin: 10000, stipendMax: 15000, isPaid: true }],
    ['₹8k-₹12k /month', { stipendMin: 8000, stipendMax: 12000, isPaid: true }],
    ['INR 20000 monthly', { stipendMin: 20000, stipendMax: 20000, isPaid: true }],
    ['This is an unpaid internship', { stipendMin: 0, stipendMax: 0, isPaid: false }],
    ['Rs 3 LPA after conversion', { stipendMin: null, stipendMax: null, isPaid: null }],
    ['Rs 120000 per year', { stipendMin: null, stipendMax: null, isPaid: null }],
    ['Stipend Rs. 15,000 per month; PPO CTC Rs 600000', { stipendMin: 15000, stipendMax: 15000, isPaid: true }],
    ['CTC: Rs 600000 on conversion', { stipendMin: null, stipendMax: null, isPaid: null }],
    ['Package of ₹ 1200000 for full time', { stipendMin: null, stipendMax: null, isPaid: null }],
    ['Rs 500000', { stipendMin: null, stipendMax: null, isPaid: null }], // no unit and implausibly large for a month
    ['Great learning opportunity', { stipendMin: null, stipendMax: null, isPaid: null }],
  ])('%s', (text, expected) => expect(parseStipend(text)).toEqual(expected));

  test('duration', () => {
    expect(parseDuration('a 3 months internship')).toBe(3);
    expect(parseDuration('2-6 months')).toBe(2);
    expect(parseDuration('no duration here')).toBeNull();
    expect(parseDuration('99 months')).toBeNull();
  });
  test('work mode', () => {
    expect(detectWorkMode('Work from home')).toBe('REMOTE');
    expect(detectWorkMode('Hybrid model')).toBe('HYBRID');
    expect(detectWorkMode('On-site in Pune')).toBe('ONSITE');
    expect(detectWorkMode('Pune')).toBe('UNKNOWN');
  });

  test('keeps title and job_title as two fields and maps every documented field', () => {
    const item = normalizeIndianApiItem({ id: 'a1', title: 'Backend Intern', job_title: 'Software Intern', company: 'Acme', about_company: 'About', job_description: 'Desc', job_type: 'Internship', location: 'Pune', experience: '0 years', role_and_responsibility: 'Resp', education_and_skills: 'Java', apply_link: 'https://x.test/apply', posted_date: '2026-12-01T10:00:00Z' });
    expect(item).toMatchObject({ externalId: 'a1', title: 'Backend Intern', jobTitle: 'Software Intern', aboutCompany: 'About', description: 'Desc', jobType: 'Internship', responsibilities: 'Resp', educationAndSkills: 'Java', applyLink: 'https://x.test/apply' });
    expect(item.postedAt.toISOString()).toBe('2026-12-01T10:00:00.000Z');
  });
  test('falls back to job_title when title is missing', () => {
    expect(normalizeIndianApiItem({ id: 1, job_title: 'Data Intern', company: 'Acme' })).toMatchObject({ title: 'Data Intern' });
  });
  test('never invents stipend, duration or deadline', () => {
    const item = normalizeIndianApiItem({ id: 2, title: 'Intern', company: 'Acme' });
    expect(item).toMatchObject({ stipendMin: null, stipendMax: null, isPaid: null, durationMonths: null, deadline: null });
  });
  test('a full-time job whose description mentions interns is not an internship', () => {
    expect(isInternship({ title: 'Engineer', job_type: 'Full Time', job_description: 'You will mentor interns' })).toBe(false);
    expect(isInternship({ title: 'Engineer', experience: 'Internship' })).toBe(true);
  });
  test('unsafe apply links are dropped', () => {
    expect(normalizeIndianApiItem({ id: 3, title: 'Intern', company: 'A', apply_link: 'javascript:alert(1)' }).applyLink).toBe('');
  });
});
