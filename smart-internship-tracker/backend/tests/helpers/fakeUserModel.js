// A tiny in-memory stand-in for the Mongoose User model.
// It lets us test routes, validators, middleware, JWT and bcrypt WITHOUT a MongoDB server.
// It does NOT test real Mongo behaviour (indexes, schema validation); see tests/integration for that.
let store = [];
let counter = 0;

const makeId = () => (++counter).toString(16).padStart(24, '0');

class FakeDoc {
  constructor(data) {
    Object.assign(this, {
      role: 'student', phone: '', college: '', degree: '', branch: '',
      targetRoles: [], preferredLocations: [], workMode: '', minStipend: 0,
    }, data);
    this._id = makeId();
  }
  toJSON() {
    const { passwordHash, ...rest } = this;
    return { ...rest, _id: this._id };
  }
  async save() { return this; }
}

// Mongoose queries can be awaited and chained with .select(); mimic just that.
const query = (result) => {
  const p = Promise.resolve(result);
  p.select = () => p;
  return p;
};

const FakeUser = {
  async create(data) {
    const doc = new FakeDoc(data);
    store.push(doc);
    return doc;
  },
  findOne: ({ email }) => query(store.find((u) => u.email === email) || null),
  findById: (id) => query(store.find((u) => u._id === String(id)) || null),
  findByIdAndUpdate: (id, updates) => {
    const doc = store.find((u) => u._id === String(id));
    if (doc) Object.assign(doc, updates);
    return query(doc || null);
  },
  __reset() { store = []; counter = 0; },
  __all: () => store,
  WORK_MODES: ['REMOTE', 'HYBRID', 'ONSITE'],
};

module.exports = FakeUser;
