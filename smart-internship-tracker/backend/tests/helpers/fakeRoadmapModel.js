// In-memory stand-in for the Roadmap model: findOne, findOneAndUpdate(upsert), findOne().sort().lean(), doc.save().
let store = [];
let counter = 0;
const makeId = () => (0xc00000 + ++counter).toString(16).padStart(24, '0');
const matches = (doc, f) => Object.entries(f).every(([k, v]) => String(doc[k]) === String(v));

class FakeRoadmapDoc {
  constructor(data) { Object.assign(this, { completedSkills: [], items: [] }, data); this._id = makeId(); }
  async save() { return this; }
  toObject() { return JSON.parse(JSON.stringify(this), (k, v) => (k === 'generatedAt' && v ? new Date(v) : v)); }
}
const thenable = (getter) => {
  const p = { sort: () => p, lean: () => p, then: (res, rej) => Promise.resolve(getter()).then(res, rej) };
  return p;
};

module.exports = {
  findOne: (f) => thenable(() => store.filter((d) => matches(d, f)).sort((a, b) => new Date(b.generatedAt) - new Date(a.generatedAt))[0] || null),
  async findOneAndUpdate(f, { $set }) {
    let d = store.find((x) => matches(x, f));
    if (!d) { d = new FakeRoadmapDoc(f); store.push(d); }
    Object.assign(d, $set);
    return d;
  },
  __reset() { store = []; counter = 0; },
  __all: () => store,
};
