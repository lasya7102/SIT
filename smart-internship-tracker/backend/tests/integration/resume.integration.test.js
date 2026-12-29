// Needs a REAL MongoDB: MONGO_TEST_URI=mongodb://127.0.0.1:27017/sit-test npm test
// WARNING: deletes all resumes and users in that database.
const mongoose = require('mongoose');
const uri = process.env.MONGO_TEST_URI;
const maybe = uri ? describe : describe.skip;

maybe('resumes against real MongoDB', () => {
  let Resume;
  const userId = new mongoose.Types.ObjectId();
  const base = { user: userId, originalName: 'a.pdf', storedName: 'x.pdf', size: 10 };

  beforeAll(async () => { await mongoose.connect(uri); Resume = require('../../src/models/Resume'); await Resume.init(); });
  beforeEach(async () => { await Resume.deleteMany({}); });
  afterAll(async () => { await mongoose.disconnect(); });

  test('the database refuses a second ACTIVE resume for the same student, but allows many inactive ones', async () => {
    await Resume.create({ ...base, isActive: true });
    await expect(Resume.create({ ...base, storedName: 'y.pdf', isActive: true })).rejects.toThrow(/duplicate key/);
    await Resume.create({ ...base, storedName: 'z.pdf', isActive: false });
    await Resume.create({ ...base, storedName: 'w.pdf', isActive: false });
    expect(await Resume.countDocuments({ user: userId })).toBe(3);
  });

  test('another student can have their own active resume', async () => {
    await Resume.create({ ...base, isActive: true });
    await expect(Resume.create({ ...base, user: new mongoose.Types.ObjectId(), isActive: true })).resolves.toBeDefined();
  });

  test('stored text is not returned by default queries', async () => {
    await Resume.create({ ...base, isActive: true, text: 'secret resume text' });
    expect((await Resume.findOne({ user: userId })).text).toBeUndefined();
  });
});
