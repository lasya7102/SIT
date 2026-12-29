// Integration test against a REAL MongoDB. Skipped unless MONGO_TEST_URI is set, e.g.
//   MONGO_TEST_URI=mongodb://127.0.0.1:27017/sit-test npm test
// WARNING: it deletes all users in that database. Use a throwaway database.
const request = require('supertest');
const mongoose = require('mongoose');

const uri = process.env.MONGO_TEST_URI;
const maybe = uri ? describe : describe.skip;

maybe('auth against real MongoDB', () => {
  let app;
  let User;

  beforeAll(async () => {
    await mongoose.connect(uri);
    app = require('../../src/app');
    User = require('../../src/models/User');
    await User.init(); // make sure the unique email index exists
  });

  beforeEach(async () => {
    await User.deleteMany({});
  });

  afterAll(async () => {
    await mongoose.disconnect();
  });

  const creds = { name: 'Asha', email: 'asha@example.com', password: 'Password123' };

  test('register stores a hashed password that is hidden from queries', async () => {
    const res = await request(app).post('/api/auth/register').send(creds);
    expect(res.status).toBe(201);
    const plain = await User.findOne({ email: creds.email });
    expect(plain.passwordHash).toBeUndefined(); // select:false
    const withHash = await User.findOne({ email: creds.email }).select('+passwordHash');
    expect(withHash.passwordHash).toMatch(/^\$2/);
  });

  test('unique index blocks duplicate emails even if the service check is bypassed', async () => {
    await User.create({ name: 'A', email: 'dup@example.com', passwordHash: 'x' });
    await expect(User.create({ name: 'B', email: 'dup@example.com', passwordHash: 'y' })).rejects.toThrow(/duplicate key/);
  });

  test('profile update persists and schema validation rejects bad values', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(creds);
    const ok = await agent.put('/api/profile').send({ college: 'IIIT', cgpa: 9 });
    expect(ok.status).toBe(200);
    expect((await User.findOne({ email: creds.email })).college).toBe('IIIT');
    expect((await agent.put('/api/profile').send({ cgpa: 42 })).status).toBe(400);
  });
});
