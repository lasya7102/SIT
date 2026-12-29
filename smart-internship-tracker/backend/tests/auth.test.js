jest.mock('../src/models/User', () => require('./helpers/fakeUserModel'));

const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const FakeUser = require('./helpers/fakeUserModel');

const validUser = { name: 'Asha Rao', email: 'asha@example.com', password: 'Password123' };

beforeEach(() => FakeUser.__reset());

describe('POST /api/auth/register', () => {
  test('creates a user, sets an HTTP-only cookie and never returns the password hash', async () => {
    const res = await request(app).post('/api/auth/register').send(validUser);
    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data.user.email).toBe('asha@example.com');
    expect(res.body.data.user.passwordHash).toBeUndefined();
    const cookie = res.headers['set-cookie'][0];
    expect(cookie).toMatch(/^token=/);
    expect(cookie).toMatch(/HttpOnly/i);
  });

  test('stores a bcrypt hash, not the plain password', async () => {
    await request(app).post('/api/auth/register').send(validUser);
    const stored = FakeUser.__all()[0];
    expect(stored.passwordHash).not.toBe(validUser.password);
    expect(stored.passwordHash).toMatch(/^\$2[aby]\$12\$/);
  });

  test('rejects a duplicate email with 409', async () => {
    await request(app).post('/api/auth/register').send(validUser);
    const res = await request(app).post('/api/auth/register').send(validUser);
    expect(res.status).toBe(409);
  });

  test.each([
    ['invalid email', { ...validUser, email: 'not-an-email' }],
    ['short password', { ...validUser, password: 'Ab1' }],
    ['password without a number', { ...validUser, password: 'onlyletters' }],
    ['missing name', { ...validUser, name: '' }],
  ])('rejects %s with 400', async (_label, payload) => {
    const res = await request(app).post('/api/auth/register').send(payload);
    expect(res.status).toBe(400);
    expect(res.body.success).toBe(false);
  });
});

describe('POST /api/auth/login', () => {
  beforeEach(async () => {
    await request(app).post('/api/auth/register').send(validUser);
  });

  test('logs in with correct credentials', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: validUser.email, password: validUser.password });
    expect(res.status).toBe(200);
    expect(res.headers['set-cookie'][0]).toMatch(/^token=/);
  });

  test('wrong password and unknown email give the same 401 message', async () => {
    const wrongPw = await request(app).post('/api/auth/login').send({ email: validUser.email, password: 'WrongPass999' });
    const noUser = await request(app).post('/api/auth/login').send({ email: 'nobody@example.com', password: 'Password123' });
    expect(wrongPw.status).toBe(401);
    expect(noUser.status).toBe(401);
    expect(wrongPw.body.message).toBe(noUser.body.message);
  });
});

describe('protected routes and logout', () => {
  test('GET /api/auth/me without a cookie returns 401', async () => {
    const res = await request(app).get('/api/auth/me');
    expect(res.status).toBe(401);
  });

  test('GET /api/auth/me with a tampered token returns 401', async () => {
    const forged = jwt.sign({ sub: '1' }, 'some-other-secret');
    const res = await request(app).get('/api/auth/me').set('Cookie', `token=${forged}`);
    expect(res.status).toBe(401);
  });

  test('GET /api/auth/me with an expired token returns 401', async () => {
    const expired = jwt.sign({ sub: '1' }, process.env.JWT_SECRET, { expiresIn: -10 });
    const res = await request(app).get('/api/auth/me').set('Cookie', `token=${expired}`);
    expect(res.status).toBe(401);
  });

  test('a valid session can read /me, and logout ends it', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(validUser);

    const me = await agent.get('/api/auth/me');
    expect(me.status).toBe(200);
    expect(me.body.data.user.email).toBe(validUser.email);

    const out = await agent.post('/api/auth/logout');
    expect(out.status).toBe(200);

    const after = await agent.get('/api/auth/me');
    expect(after.status).toBe(401);
  });

  test('profile routes are protected', async () => {
    expect((await request(app).get('/api/profile')).status).toBe(401);
    expect((await request(app).put('/api/profile').send({ name: 'x' })).status).toBe(401);
  });
});

describe('PUT /api/auth/change-password', () => {
  test('rejects a wrong current password', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(validUser);
    const res = await agent.put('/api/auth/change-password').send({ currentPassword: 'Nope12345', newPassword: 'NewPassword1' });
    expect(res.status).toBe(400);
  });

  test('rejects a weak new password', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(validUser);
    const res = await agent.put('/api/auth/change-password').send({ currentPassword: validUser.password, newPassword: 'short' });
    expect(res.status).toBe(400);
  });

  test('changes the password: new one works, old one no longer does', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(validUser);
    const res = await agent.put('/api/auth/change-password').send({ currentPassword: validUser.password, newPassword: 'NewPassword1' });
    expect(res.status).toBe(200);

    const newLogin = await request(app).post('/api/auth/login').send({ email: validUser.email, password: 'NewPassword1' });
    const oldLogin = await request(app).post('/api/auth/login').send({ email: validUser.email, password: validUser.password });
    expect(newLogin.status).toBe(200);
    expect(oldLogin.status).toBe(401);
  });
});

describe('profile', () => {
  test('updates allowed fields', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(validUser);
    const res = await agent.put('/api/profile').send({
      college: 'JNTU Hyderabad', branch: 'CSE', graduationYear: 2027, cgpa: 8.4,
      targetRoles: ['Backend Developer'], preferredLocations: ['Hyderabad'], workMode: 'REMOTE', minStipend: 10000,
    });
    expect(res.status).toBe(200);
    expect(res.body.data.user.college).toBe('JNTU Hyderabad');
    expect(res.body.data.user.cgpa).toBe(8.4);
    expect(res.body.data.user.targetRoles).toEqual(['Backend Developer']);
  });

  test('ignores attempts to change email, role or passwordHash', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(validUser);
    await agent.put('/api/profile').send({ email: 'hacker@example.com', role: 'admin', passwordHash: 'x', name: 'New Name' });
    const stored = FakeUser.__all()[0];
    expect(stored.email).toBe(validUser.email);
    expect(stored.role).toBe('student');
    expect(stored.passwordHash).not.toBe('x');
    expect(stored.name).toBe('New Name');
  });

  test('a user cannot modify another user by sending their id (id comes from the token)', async () => {
    const a = request.agent(app);
    const b = request.agent(app);
    await a.post('/api/auth/register').send(validUser);
    await b.post('/api/auth/register').send({ name: 'Bob', email: 'bob@example.com', password: 'Password123' });
    const [userA, userB] = FakeUser.__all();

    await a.put('/api/profile').send({ _id: userB._id, userId: userB._id, name: 'Changed By A' });

    expect(userA.name).toBe('Changed By A');
    expect(userB.name).toBe('Bob');
  });

  test.each([
    ['cgpa above 10', { cgpa: 11 }],
    ['invalid work mode', { workMode: 'ON_MARS' }],
    ['negative stipend', { minStipend: -5 }],
    ['graduation year out of range', { graduationYear: 1900 }],
    ['target roles not a list', { targetRoles: 'Backend' }],
  ])('rejects %s with 400', async (_label, payload) => {
    const agent = request.agent(app);
    await agent.post('/api/auth/register').send(validUser);
    const res = await agent.put('/api/profile').send(payload);
    expect(res.status).toBe(400);
  });
});

describe('misc', () => {
  test('health endpoint works and unknown routes return a JSON 404', async () => {
    expect((await request(app).get('/api/health')).status).toBe(200);
    const res = await request(app).get('/api/does-not-exist');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  test('malformed JSON returns 400, not a crash', async () => {
    const res = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{bad json');
    expect(res.status).toBe(400);
  });
});
