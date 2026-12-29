// A small generic in-memory collection that behaves like the bits of a Mongoose model the notification code uses.
// Supports: equality, null, {$in}, {$gt,$gte,$lt,$lte} filters; find().sort().skip().limit().lean(); countDocuments;
// create / insertMany (with unique keys -> E11000); findOne; findOneAndUpdate (+upsert); updateOne; updateMany; deleteOne; deleteMany.
function makeFakeModel({ unique = [], defaults = () => ({}) } = {}) {
  let store = [];
  let counter = 0;
  const makeId = () => (0xd00000 + ++counter).toString(16).padStart(24, '0');
  const eq = (a, b) => (b === null ? a === null || a === undefined : String(a) === String(b));
  const opMatch = (value, cond) => {
    if (cond && typeof cond === 'object' && !(cond instanceof Date) && !Array.isArray(cond) && Object.keys(cond).some((k) => k.startsWith('$'))) {
      const t = (x) => new Date(x).getTime();
      return Object.entries(cond).every(([op, v]) => {
        if (op === '$in') return v.some((x) => eq(value, x));
        if (op === '$exists') return (value !== undefined) === v;
        if (op === '$ne') return !eq(value, v);
        if (op === '$gt') return value != null && t(value) > t(v);
        if (op === '$gte') return value != null && t(value) >= t(v);
        if (op === '$lt') return value != null && t(value) < t(v);
        if (op === '$lte') return value != null && t(value) <= t(v);
        throw new Error(`fake does not support ${op}`);
      });
    }
    return eq(value, cond);
  };
  const get = (doc, path) => path.split('.').reduce((o, k) => (o == null ? undefined : o[k]), doc); // supports 'meta.applicationId'
  const matches = (doc, f = {}) => Object.entries(f).every(([k, v]) => (k === '$or' ? v.some((sub) => matches(doc, sub)) : opMatch(get(doc, k), v)));
  const dupOf = (data) => unique.length && store.some((d) => unique.every((k) => String(d[k]) === String(data[k])));
  const dupError = () => Object.assign(new Error('E11000 duplicate key'), { code: 11000 });

  class Doc {
    constructor(data) { Object.assign(this, defaults(), data); this._id = makeId(); this.createdAt = new Date(Date.now() + counter); }
    async save() { return this; }
    toObject() { return JSON.parse(JSON.stringify(this), (k, v) => (/At$|Date$/.test(k) && v ? new Date(v) : v)); }
  }
  const query = (getter) => {
    let rows; let skipN = 0; let limitN = Infinity; let sortSpec = null;
    const q = {
      sort: (s) => { sortSpec = s; return q; }, skip: (n) => { skipN = n; return q; }, limit: (n) => { limitN = n; return q; },
      select: () => q, lean: () => q,
      then: (res, rej) => Promise.resolve().then(() => {
        rows = getter();
        if (sortSpec) { const [[k, dir]] = Object.entries(sortSpec); rows = [...rows].sort((a, b) => (new Date(a[k]) - new Date(b[k]) || (a[k] > b[k] ? 1 : -1)) * dir); }
        return rows.slice(skipN, skipN + limitN);
      }).then(res, rej),
    };
    return q;
  };

  return {
    async create(data) { if (dupOf(data)) throw dupError(); const d = new Doc(data); store.push(d); return d; },
    async insertMany(docs) {
      const inserted = []; const writeErrors = [];
      docs.forEach((data) => { if (dupOf(data)) writeErrors.push({ code: 11000 }); else { const d = new Doc(data); store.push(d); inserted.push(d); } });
      if (writeErrors.length) throw Object.assign(new Error('E11000 bulk'), { writeErrors, insertedDocs: inserted });
      return inserted;
    },
    find: (f) => query(() => store.filter((d) => matches(d, f))),
    // findOne(...) can be awaited directly, or chained with .sort() / .lean() first
    findOne(f) {
      const result = () => store.find((d) => matches(d, f)) || null;
      const q = { sort: () => q, lean: () => q, select: () => q, then: (res, rej) => Promise.resolve().then(result).then(res, rej) };
      return q;
    },
    async countDocuments(f) { return store.filter((d) => matches(d, f)).length; },
    async findOneAndUpdate(f, { $set }, opts = {}) {
      let d = store.find((x) => matches(x, f));
      if (!d && opts.upsert) { d = new Doc(Object.fromEntries(Object.entries(f).filter(([, v]) => typeof v !== 'object' || v === null))); store.push(d); }
      if (d) Object.assign(d, $set);
      return d || null;
    },
    async updateOne(f, { $set }) { const d = store.find((x) => matches(x, f)); if (d) Object.assign(d, $set); return { modifiedCount: d ? 1 : 0 }; },
    async updateMany(f, { $set }) { const hit = store.filter((x) => matches(x, f)); hit.forEach((d) => Object.assign(d, $set)); return { modifiedCount: hit.length }; },
    async deleteOne(f) { const i = store.findIndex((d) => matches(d, f)); if (i >= 0) store.splice(i, 1); return { deletedCount: i >= 0 ? 1 : 0 }; },
    async deleteMany(f) { const before = store.length; store = store.filter((d) => !matches(d, f)); return { deletedCount: before - store.length }; },
    __reset() { store = []; counter = 0; },
    __all: () => store,
    __add(data) { const d = new Doc(data); store.push(d); return d; },
  };
}
module.exports = { makeFakeModel };
