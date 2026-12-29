// In-memory stand-in for the Internship model for HTTP-level tests of the recommendation endpoints.
// find() IGNORES the filter on purpose and returns everything stored: how filters are built is tested
// in internshipQuery.test.js, and how they behave in MongoDB is for the real-database tests.
let store = [];
let counter = 0;
const makeId = () => (0xa00000 + ++counter).toString(16).padStart(24, '0');
const chain = (value) => { const p = Promise.resolve(value); ['select', 'limit', 'sort', 'skip'].forEach((m) => { p[m] = () => p; }); p.lean = () => p; return p; };

module.exports = {
  __add(data) { const doc = { _id: makeId(), status: 'ACTIVE', source: 'indianapi', ...data }; store.push(doc); return doc; },
  __reset() { store = []; counter = 0; },
  find: () => chain(store.map((d) => ({ ...d }))),
  countDocuments: async () => store.length,
  findById: (id) => chain(store.find((d) => d._id === String(id)) || null),
};
