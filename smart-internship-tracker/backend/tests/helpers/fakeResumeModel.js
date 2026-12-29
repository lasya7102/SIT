// In-memory stand-in for the Mongoose Resume model (same idea as fakeUserModel).
// Supports exactly what resumeService uses: create, find, findOne, updateMany, deleteOne, doc.save().
// It cannot test Mongo-specific behaviour (the partial unique index) - see tests/integration.
let store = [];
let counter = 0;
const makeId = () => (0x900000 + ++counter).toString(16).padStart(24, '0');

const matches = (doc, filter) => Object.entries(filter).every(([k, v]) => String(doc[k]) === String(v));

class FakeResumeDoc {
  constructor(data) {
    Object.assign(this, { isActive: false, extractedSkills: [], skills: [], manuallyEdited: false, education: [], textLength: 0 }, data);
    this._id = makeId();
    this.createdAt = new Date(Date.now() + counter); // strictly increasing so sort order is deterministic
  }
  async save() { return this; }
}

const query = (arr) => {
  const p = Promise.resolve(arr);
  p.sort = (spec) => { const [[k, dir]] = Object.entries(spec); return query([...arr].sort((a, b) => (a[k] > b[k] ? dir : -dir))); };
  return p;
};

module.exports = {
  async create(data) { const d = new FakeResumeDoc(data); store.push(d); return d; },
  find: (f) => query(store.filter((d) => matches(d, f))),
  findOne: async (f) => store.find((d) => matches(d, f)) || null,
  async updateMany(f, { $set }) { store.filter((d) => matches(d, f)).forEach((d) => Object.assign(d, $set)); },
  async deleteOne(f) { const i = store.findIndex((d) => matches(d, f)); if (i >= 0) store.splice(i, 1); },
  __reset() { store = []; counter = 0; },
  __all: () => store,
};
