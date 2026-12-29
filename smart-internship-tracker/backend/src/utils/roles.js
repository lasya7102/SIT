// Target roles a student can analyse. A listing belongs to a role when its TITLE matches one of the patterns.
// Deliberately simple and visible: it is a keyword rule, not machine learning. `\bjava\b` does not match "JavaScript".
const ROLES = [
  { key: 'BACKEND', label: 'Backend Developer', pattern: /back[\s-]?end|server[\s-]?side/i },
  { key: 'FRONTEND', label: 'Frontend Developer', pattern: /front[\s-]?end|\bui\b|\bux\b|react|angular|\bvue\b/i },
  { key: 'FULLSTACK', label: 'Full Stack Developer', pattern: /full[\s-]?stack|\bmern\b|\bmean\b/i },
  { key: 'JAVA', label: 'Java Developer', pattern: /\bjava\b|spring/i },
  { key: 'SOFTWARE', label: 'Software Engineer', pattern: /software|\bsde\b|\bsoftware\b|engineer|developer|programmer/i },
  { key: 'PYTHON', label: 'Python Developer', pattern: /python|django|flask/i },
  { key: 'DATA', label: 'Data Analyst', pattern: /data\s+(analy|scien|engineer)|analytics|\bbi\b|machine learning|\bml\b|\bai\b/i },
  { key: 'DEVOPS', label: 'DevOps / Cloud Engineer', pattern: /devops|cloud|\bsre\b|infrastructure/i },
];

const ANY = { key: 'ANY', label: 'All internships', pattern: null };
const byKey = new Map([ANY, ...ROLES].map((r) => [r.key, r]));

const getRole = (key) => byKey.get(String(key || 'ANY').toUpperCase()) || null; // null = unknown role
const titleMatchesRole = (title, role) => (role.pattern ? role.pattern.test(String(title || '')) : true);
const publicRoles = () => [ANY, ...ROLES].map(({ key, label }) => ({ key, label }));

module.exports = { ROLES, ANY, getRole, titleMatchesRole, publicRoles };
