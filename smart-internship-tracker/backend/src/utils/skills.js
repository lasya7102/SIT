// Skill dictionary + text matcher.
// Used now to pull skills out of internship descriptions, and in Phase 3 for resumes,
// so a skill is spelled the same way on both sides (this is what makes matching reliable).
//
// Each entry: canonical name -> { category, aliases }. The canonical name is what we store.
const SKILLS = {
  // Programming languages
  Java: { category: 'Programming Languages', aliases: ['java'] },
  JavaScript: { category: 'Programming Languages', aliases: ['javascript', 'java script', 'js', 'es6', 'ecmascript'] },
  TypeScript: { category: 'Programming Languages', aliases: ['typescript', 'ts'] },
  Python: { category: 'Programming Languages', aliases: ['python', 'python3'] },
  'C++': { category: 'Programming Languages', aliases: ['c++', 'cpp'] },
  C: { category: 'Programming Languages', aliases: ['c programming', 'c language'] },
  'C#': { category: 'Programming Languages', aliases: ['c#', 'csharp', 'c sharp'] },
  Go: { category: 'Programming Languages', aliases: ['golang'] },
  Kotlin: { category: 'Programming Languages', aliases: ['kotlin'] },
  Swift: { category: 'Programming Languages', aliases: ['swift'] },
  PHP: { category: 'Programming Languages', aliases: ['php'] },
  Ruby: { category: 'Programming Languages', aliases: ['ruby'] },
  Rust: { category: 'Programming Languages', aliases: ['rust'] },
  Dart: { category: 'Programming Languages', aliases: ['dart'] },
  R: { category: 'Programming Languages', aliases: ['r programming', 'r language'] },

  // Frontend
  HTML: { category: 'Frontend', aliases: ['html', 'html5'] },
  CSS: { category: 'Frontend', aliases: ['css', 'css3'] },
  React: { category: 'Frontend', aliases: ['react', 'react.js', 'reactjs', 'react js'] },
  'Next.js': { category: 'Frontend', aliases: ['next.js', 'nextjs', 'next js'] },
  Angular: { category: 'Frontend', aliases: ['angular', 'angularjs', 'angular.js'] },
  'Vue.js': { category: 'Frontend', aliases: ['vue', 'vue.js', 'vuejs'] },
  'Tailwind CSS': { category: 'Frontend', aliases: ['tailwind', 'tailwindcss', 'tailwind css'] },
  Bootstrap: { category: 'Frontend', aliases: ['bootstrap'] },
  Redux: { category: 'Frontend', aliases: ['redux'] },
  Flutter: { category: 'Frontend', aliases: ['flutter'] },
  'React Native': { category: 'Frontend', aliases: ['react native'] },

  // Backend
  'Node.js': { category: 'Backend', aliases: ['node.js', 'nodejs', 'node js', 'node'] },
  'Express.js': { category: 'Backend', aliases: ['express', 'express.js', 'expressjs'] },
  'Spring Boot': { category: 'Backend', aliases: ['spring boot', 'springboot', 'spring'] },
  Django: { category: 'Backend', aliases: ['django'] },
  Flask: { category: 'Backend', aliases: ['flask'] },
  FastAPI: { category: 'Backend', aliases: ['fastapi', 'fast api'] },
  'REST API': { category: 'Backend', aliases: ['rest api', 'rest apis', 'restful', 'restful api', 'restful apis', 'rest'] },
  GraphQL: { category: 'Backend', aliases: ['graphql'] },
  Microservices: { category: 'Backend', aliases: ['microservices', 'microservice'] },
  '.NET': { category: 'Backend', aliases: ['.net', 'dotnet', 'asp.net'] },
  Laravel: { category: 'Backend', aliases: ['laravel'] },

  // Databases
  MongoDB: { category: 'Databases', aliases: ['mongodb', 'mongo db', 'mongo'] },
  MySQL: { category: 'Databases', aliases: ['mysql'] },
  PostgreSQL: { category: 'Databases', aliases: ['postgresql', 'postgres', 'postgre sql'] },
  SQL: { category: 'Databases', aliases: ['sql'] },
  Redis: { category: 'Databases', aliases: ['redis'] },
  Firebase: { category: 'Databases', aliases: ['firebase'] },
  SQLite: { category: 'Databases', aliases: ['sqlite'] },
  Oracle: { category: 'Databases', aliases: ['oracle'] },

  // Tools
  Git: { category: 'Tools', aliases: ['git', 'github', 'gitlab'] },
  Docker: { category: 'Tools', aliases: ['docker'] },
  Kubernetes: { category: 'Tools', aliases: ['kubernetes', 'k8s'] },
  AWS: { category: 'Tools', aliases: ['aws', 'amazon web services'] },
  Azure: { category: 'Tools', aliases: ['azure'] },
  'Google Cloud': { category: 'Tools', aliases: ['gcp', 'google cloud'] },
  Linux: { category: 'Tools', aliases: ['linux', 'unix'] },
  Postman: { category: 'Tools', aliases: ['postman'] },
  Jenkins: { category: 'Tools', aliases: ['jenkins'] },
  'CI/CD': { category: 'Tools', aliases: ['ci/cd', 'cicd', 'ci cd'] },
  Figma: { category: 'Tools', aliases: ['figma'] },
  'Machine Learning': { category: 'Tools', aliases: ['machine learning', 'ml'] },
  'Data Structures': { category: 'Tools', aliases: ['data structures', 'dsa'] },
  Algorithms: { category: 'Tools', aliases: ['algorithms'] },
  'Data Analysis': { category: 'Tools', aliases: ['data analysis', 'data analytics'] },
};

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');

// alias -> canonical lookup, plus a single compiled regex per alias.
// The boundary rule is what keeps "java" from matching inside "javascript":
// an alias only counts if the characters around it are not letters, digits, + or #.
const MATCHERS = [];
for (const [canonical, { aliases }] of Object.entries(SKILLS)) {
  for (const alias of aliases) {
    MATCHERS.push({ canonical, regex: new RegExp(`(?<![a-z0-9+#])${escapeRegex(alias)}(?![a-z0-9+#])`, 'i') });
  }
}

// Words that are also normal English: only count them when written with a clear tech hint.
// (e.g. "node", "spring", "rest", "swift", "ruby", "go" are too ambiguous on their own for some texts.)
const AMBIGUOUS = new Set(['node', 'spring', 'rest', 'swift', 'ruby', 'rust', 'oracle', 'ml', 'ts', 'js']);

function matchSkills(text) {
  const found = new Set();
  if (!text) return [];
  const haystack = String(text);
  for (const { canonical, regex } of MATCHERS) {
    const m = haystack.match(regex);
    if (!m) continue;
    // Ambiguous plain-English aliases must appear in lowercase-insensitive form but be capitalised
    // or written as a standalone token in a comma/slash/bullet list; keep it simple: require
    // the exact matched text to be capitalised or all caps for the ambiguous ones.
    if (AMBIGUOUS.has(m[0].toLowerCase())) {
      const original = m[0];
      const looksLikeTech = original === original.toUpperCase() || original[0] === original[0].toUpperCase();
      if (!looksLikeTech) continue;
    }
    found.add(canonical);
  }
  return [...found].sort();
}

// Normalise ONE user-typed skill ("reactjs", "Node JS") to its canonical name; unknown skills are kept as typed.
function normalizeSkill(input) {
  const raw = String(input || '').trim();
  if (!raw) return '';
  const lower = raw.toLowerCase();
  for (const [canonical, { aliases }] of Object.entries(SKILLS)) {
    if (canonical.toLowerCase() === lower || aliases.includes(lower)) return canonical;
  }
  return raw;
}

// Resumes list skills like "C, C++, Java" or "Go | Python | R". Single letters / tiny words are too ambiguous
// in running text, so they only count when they stand alone as an item of such a list.
const LIST_ONLY = { c: 'C', go: 'Go', r: 'R' };
function matchSkillLists(text) {
  const found = new Set();
  for (const line of String(text || '').split('\n')) {
    if ((line.match(/[,|•·;]/g) || []).length < 2) continue; // not list-like
    for (const token of line.split(/[,|•·;:]/)) {
      const t = token.trim().toLowerCase().replace(/^[-*]\s*/, '');
      if (LIST_ONLY[t]) found.add(LIST_ONLY[t]);
    }
  }
  return [...found];
}

const categoryOf = (skill) => SKILLS[skill]?.category || 'Tools';

const CATEGORIES = ['Programming Languages', 'Frontend', 'Backend', 'Databases', 'Tools'];

// { 'Programming Languages': ['Java', ...], Frontend: [...], ... } (every category is present, maybe empty)
function groupByCategory(skills) {
  const groups = Object.fromEntries(CATEGORIES.map((c) => [c, []]));
  for (const skill of skills) groups[categoryOf(skill)].push(skill);
  return groups;
}

module.exports = { SKILLS, CATEGORIES, matchSkills, matchSkillLists, normalizeSkill, categoryOf, groupByCategory };
