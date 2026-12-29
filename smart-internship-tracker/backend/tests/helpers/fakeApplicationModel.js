// In-memory stand-in for the Mongoose Application model. It DOES enforce the unique (user, internship) pair
// like the real index does (throws code 11000), so the duplicate-prevention and race paths are exercised.
let store = [];
let counter = 0;
const makeId = () => (0xb00000 + ++counter).toString(16).padStart(24, '0');
const t = (x) => new Date(x).getTime();
const opMatch = (value, cond) => {
  if (cond && typeof cond === 'object' && !(cond instanceof Date) && Object.keys(cond).some((k) => k.startsWith('$'))) {
    return Object.entries(cond).every(([op, v]) => {
      if (op === '$gt') return value != null && t(value) > t(v);
      if (op === '$gte') return value != null && t(value) >= t(v);
      if (op === '$lt') return value != null && t(value) < t(v);
      if (op === '$lte') return value != null && t(value) <= t(v);
      throw new Error(`fake does not support ${op}`);
    });
  }
  return String(value) === String(cond);
};
const matches = (doc, filter) => Object.entries(filter).every(([k, v]) => (k === '$or' ? v.some((sub) => matches(doc, sub)) : opMatch(doc[k], v)));

class FakeApplicationDoc {
  constructor(data) {
    Object.assign(this, { assessmentDate: null, assignmentDate: null, interviewDate: null, appliedAt: null, notes: '', history: [] }, data);
    this._id = makeId();
  }
  async save() { return this; }
  toObject() { return JSON.parse(JSON.stringify(this), (k, v) => (['statusChangedAt', 'appliedAt', 'assessmentDate', 'assignmentDate', 'interviewDate', 'at'].includes(k) && v ? new Date(v) : v)); }
}

const query = (arr) => { const p = Promise.resolve(arr); p.limit = () => p; return p; };

module.exports = {
  async create(data) {
    if (store.some((d) => String(d.user) === String(data.user) && String(d.internship) === String(data.internship))) {
      const err = new Error('E11000 duplicate key'); err.code = 11000; throw err;
    }
    await new Promise((r) => setImmediate(r)); // lets two concurrent requests both pass their findOne first
    if (store.some((d) => String(d.user) === String(data.user) && String(d.internship) === String(data.internship))) {
      const err = new Error('E11000 duplicate key'); err.code = 11000; throw err;
    }
    const d = new FakeApplicationDoc(data); store.push(d); return d;
  },
  find: (f) => query(store.filter((d) => matches(d, f))),
  findOne: async (f) => store.find((d) => matches(d, f)) || null,
  async deleteOne(f) { const i = store.findIndex((d) => matches(d, f)); if (i >= 0) store.splice(i, 1); },
  __reset() { store = []; counter = 0; },
  __all: () => store,
};
