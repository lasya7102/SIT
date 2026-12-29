// Usage: npm run probe:api
// Makes TWO real requests (uses a little API credit) and prints what IndianAPI actually returns, WITHOUT saving anything:
//   1. GET /jobs?limit=N            (only the parameter the documentation confirms)
//   2. GET /jobs?limit=N&title=...  (the `title` filter, which the documentation lists as "to be confirmed")
// It then reports whether the title filter is honoured. Until you have seen that line say "HONOURED", do not rely on it.
const env = require('../src/config/env');
const { fetchJobs } = require('../src/services/indianApiClient');
const { normalizeIndianApiItem } = require('../src/services/internshipNormalizer');

const LIMIT = 20;
const short = (obj) => {
  const copy = { ...obj };
  for (const k of Object.keys(copy)) if (typeof copy[k] === 'string' && copy[k].length > 120) copy[k] = `${copy[k].slice(0, 120)}…`;
  return copy;
};
const internCount = (list) => list.filter((j) => normalizeIndianApiItem(j)).length;

(async () => {
  const term = env.sync.searchTerms[0] || 'intern';
  console.log(`Base URL: ${env.indianApi.baseUrl}   API key: ${env.indianApi.apiKey ? 'set' : 'MISSING'}\n`);

  console.log(`[1/2] GET /jobs?limit=${LIMIT}`);
  const plain = await fetchJobs({ limit: LIMIT, retries: 0 });
  console.log(`      items: ${plain.length}, look like internships: ${internCount(plain)}`);

  console.log(`[2/2] GET /jobs?limit=${LIMIT}&title=${term}`);
  const filtered = await fetchJobs({ title: term, limit: LIMIT, retries: 0 });
  console.log(`      items: ${filtered.length}, look like internships: ${internCount(filtered)}`);

  const ids = (l) => l.map((j) => j.id).join(',');
  let verdict;
  if (!filtered.length) verdict = 'UNKNOWN: the filtered request returned nothing (the filter may work and there may be no matches, or it may be broken)';
  else if (ids(plain) === ids(filtered)) verdict = 'NOT HONOURED (same jobs with and without it). Rely on our own internship filter, not on the API.';
  else if (internCount(filtered) / filtered.length > internCount(plain) / Math.max(plain.length, 1)) verdict = 'HONOURED (the filtered list has a higher share of internships)';
  else verdict = 'INCONCLUSIVE (the lists differ but the share of internships did not improve)';
  console.log(`\nTitle filter: ${verdict}`);

  const sampleList = filtered.length ? filtered : plain;
  if (sampleList[0]) {
    console.log('\nFields of the first raw item:', Object.keys(sampleList[0]).join(', '));
    console.log('\nFirst raw item (long text shortened):\n', JSON.stringify(short(sampleList[0]), null, 2));
    const kept = sampleList.map(normalizeIndianApiItem).filter(Boolean);
    if (kept[0]) console.log('\nFirst normalized internship:\n', JSON.stringify({ ...kept[0], description: '…', contentHash: '…' }, null, 2));
  }
})().catch((e) => { console.error('Probe failed:', e.message); process.exit(1); });
