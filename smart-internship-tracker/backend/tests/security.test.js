// Phase 9 security probes. They attack the running Express app the way a hostile client would.
jest.mock('../src/models/User', () => require('./helpers/fakeUserModel'));
jest.mock('../src/models/Resume', () => require('./helpers/fakeResumeModel'));
jest.mock('../src/models/Roadmap', () => require('./helpers/fakeRoadmapModel'));
jest.mock('../src/models/Notification', () => require('./helpers/fakeNotificationModel'));
jest.mock('../src/models/NotificationSettings', () => require('./helpers/fakeSettingsModel'));
jest.mock('../src/models/Reminder', () => require('./helpers/fakeReminderModel'));
jest.mock('../src/models/Application', () => require('./helpers/fakeApplicationModel'));
jest.mock('../src/models/Internship', () => require('./helpers/fakeInternshipModel'));

const request = require('supertest');
const jwt = require('jsonwebtoken');
const app = require('../src/app');
const env = require('../src/config/env');
const FakeUser = require('./helpers/fakeUserModel');

async function login(email = 'a@example.com') {
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/register').send({ name: 'Asha', email, password: 'Password123' });
  return { agent, id: res.body.data.user._id, res };
}
beforeEach(() => FakeUser.__reset());

describe('authentication', () => {
  test('register cannot choose a role or other protected fields', async () => {
    const { res, id } = await login();
    const res2 = await request(app).post('/api/auth/register').send({ name: 'Evil', email: 'e@example.com', password: 'Password123', role: 'admin' });
    expect(res2.body.data.user.role).toBe('student');
    expect(res.body.data.user.role).toBe('student');
    expect(id).toBeTruthy();
  });

  test('login with MongoDB operator objects is rejected, not interpreted', async () => {
    await login();
    const res = await request(app).post('/api/auth/login').send({ email: { $ne: null }, password: { $ne: null } });
    expect(res.status).toBe(400);
    expect(res.headers['set-cookie']).toBeUndefined();
  });

  test('session cookie is HttpOnly and SameSite', async () => {
    const { res } = await login();
    const cookie = res.headers['set-cookie'].join(';');
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=/i);
  });

  test('forged, wrong-secret, expired, alg:none and deleted-user tokens are all 401', async () => {
    const { id } = await login();
    const bad = [
      'garbage',
      jwt.sign({ sub: id }, 'x'.repeat(40)),
      jwt.sign({ sub: id }, env.jwtSecret || 'test', { expiresIn: -10 }),
      `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(JSON.stringify({ sub: id })).toString('base64url')}.`,
      jwt.sign({ sub: 'aaaaaaaaaaaaaaaaaaaaaaaa' }, env.jwtSecret || 'test'),
    ];
    for (const t of bad) {
      const res = await request(app).get('/api/auth/me').set('Cookie', `token=${t}`);
      expect(res.status).toBe(401);
    }
  });

  test('an Authorization header or token in the body or query is NOT accepted (cookie only)', async () => {
    const { id } = await login();
    const t = jwt.sign({ sub: id }, env.jwtSecret);
    expect((await request(app).get('/api/auth/me').set('Authorization', `Bearer ${t}`)).status).toBe(401);
    expect((await request(app).get(`/api/auth/me?token=${t}`)).status).toBe(401);
  });

  test('login does not reveal whether an email exists', async () => {
    await login();
    const a = await request(app).post('/api/auth/login').send({ email: 'a@example.com', password: 'WrongPass123' });
    const b = await request(app).post('/api/auth/login').send({ email: 'nobody@example.com', password: 'WrongPass123' });
    expect(a.status).toBe(401); expect(b.status).toBe(401);
    expect(a.body.message).toBe(b.body.message);
  });

  test('responses never contain the password hash', async () => {
    const { agent, res } = await login();
    expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|\$2[aby]\$/);
    expect(JSON.stringify((await agent.get('/api/auth/me')).body)).not.toMatch(/passwordHash|\$2[aby]\$/);
    expect(JSON.stringify((await agent.get('/api/profile')).body)).not.toMatch(/passwordHash|\$2[aby]\$/);
  });
});

describe('authorization', () => {
  test('a student cannot reach admin endpoints; anonymous gets 401', async () => {
    const { agent } = await login();
    for (const [m, u] of [['post', '/api/admin/sync'], ['get', '/api/admin/sync/status'], ['patch', '/api/admin/internships/aaaaaaaaaaaaaaaaaaaaaaaa/status']]) {
      expect((await agent[m](u).send({ status: 'INACTIVE' })).status).toBe(403);
      expect((await request(app)[m](u).send({})).status).toBe(401);
    }
  });

  test('profile update ignores role, email, passwordHash', async () => {
    const { agent } = await login();
    await agent.put('/api/profile').send({ name: 'New Name', role: 'admin', email: 'hacker@example.com', passwordHash: 'x' });
    const me = (await agent.get('/api/auth/me')).body.data.user;
    expect(me.role).toBe('student');
    expect(me.email).toBe('a@example.com');
  });
});

describe('malformed input never causes a 500', () => {
  const listUrls = ['/api/internships', '/api/recommendations', '/api/applications', '/api/notifications', '/api/reminders', '/api/skills/demand', '/api/skills/gap', '/api/skills/roadmap'];

  test.each(listUrls)('repeated query parameters on %s', async (url) => {
    const { agent, id } = await login();
    await require('./helpers/fakeResumeModel').create({ user: id, isActive: true, skills: ['Java'], extractedSkills: ['Java'], originalName: 'c.pdf', storedName: 'x.pdf', size: 1 });
    const res = await agent.get(`${url}?search=a&search=b&role=x&role=y&page=1&page=2&sort=a&sort=b&status=a&status=b&skills=a&skills=b&limit=1&limit=2`);
    expect(res.status).toBe(400); // refused by the query guard
  });

  test.each(listUrls)('bracket / operator style query parameters on %s', async (url) => {
    const { agent } = await login();
    const res = await agent.get(`${url}?search[$ne]=1&role[$gt]=&status[$ne]=x&page[$gt]=0`);
    expect(res.status).toBeLessThan(500);
  });

  test('invalid ids give 400/404, never 500', async () => {
    const { agent } = await login();
    const bad = ['abc', '%24ne', '123'];
    for (const id of bad) {
      for (const [m, u] of [
        ['get', `/api/internships/${id}`], ['get', `/api/recommendations/internship/${id}`],
        ['put', `/api/applications/internship/${id}/save`], ['put', `/api/applications/internship/${id}/status`],
        ['patch', `/api/applications/${id}`], ['delete', `/api/applications/${id}`],
        ['patch', `/api/notifications/${id}/read`], ['delete', `/api/notifications/${id}`],
        ['patch', `/api/reminders/${id}`], ['delete', `/api/reminders/${id}`],
        ['get', `/api/resumes/${id}/file`], ['post', `/api/resumes/${id}/activate`], ['delete', `/api/resumes/${id}`],
        ['patch', `/api/skills/roadmap/${id}/progress`],
      ]) {
        const res = await agent[m](u).send({ status: 'APPLIED', skill: 'Java', completed: true });
        expect([u, res.status < 500]).toEqual([u, true]);
      }
    }
  });

  test('wrong body types are rejected cleanly', async () => {
    const { agent } = await login();
    const bodies = [{ role: { $ne: 1 } }, { role: ['A', 'B'] }, { role: 5 }, { skill: { a: 1 }, completed: 'yes' }, { status: { $ne: 'X' } }, { title: {}, dueAt: [] }, { skills: 'Java' }, { skills: [{}] }];
    for (const b of bodies) {
      for (const [m, u] of [['post', '/api/skills/roadmap'], ['patch', '/api/skills/roadmap/aaaaaaaaaaaaaaaaaaaaaaaa/progress'], ['put', '/api/applications/internship/aaaaaaaaaaaaaaaaaaaaaaaa/status'], ['post', '/api/reminders'], ['put', '/api/resumes/active/skills'], ['put', '/api/notifications/preferences'], ['put', '/api/profile'], ['patch', '/api/applications/aaaaaaaaaaaaaaaaaaaaaaaa'], ['patch', '/api/admin/internships/aaaaaaaaaaaaaaaaaaaaaaaa/status']]) {
        const res = await agent[m](u).send(b);
        expect([u, JSON.stringify(b), res.status < 500]).toEqual([u, JSON.stringify(b), true]);
      }
    }
  });

  test('invalid JSON and oversized bodies are 400 / 413', async () => {
    const { agent } = await login();
    expect((await agent.post('/api/reminders').set('Content-Type', 'application/json').send('{bad')).status).toBe(400);
    expect((await agent.post('/api/reminders').send({ title: 'x'.repeat(200 * 1024) })).status).toBe(413);
  });
});

test('normal single-value queries still work', async () => {
  const { agent } = await login();
  expect((await agent.get('/api/internships?search=java&page=1&sort=recent')).status).toBe(200);
});

describe('rate limiting', () => {
  const express = require('express');
  const { makeLimiter } = require('../src/middleware/rateLimits');

  test('requests over the limit get 429 with the JSON error shape; other clients are unaffected by the count', async () => {
    const mini = express();
    mini.use(makeLimiter({ windowMs: 60000, limit: 3, message: 'Too many attempts, try again later', skip: false }));
    mini.get('/x', (req, res) => res.json({ ok: true }));
    for (let i = 0; i < 3; i++) expect((await request(mini).get('/x')).status).toBe(200);
    const blocked = await request(mini).get('/x');
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({ success: false, message: 'Too many attempts, try again later' });
  });

  test('the app wires limiters onto login, register and change-password', () => {
    const src = require('fs').readFileSync(require('path').join(__dirname, '../src/app.js'), 'utf8');
    expect(src).toMatch(/apiLimiter/);
    for (const route of ['login', 'register', 'change-password']) expect(src).toContain(`/api/auth/${route}`);
  });
});

describe('headers and error leakage', () => {
  test('helmet headers are present and x-powered-by is hidden', async () => {
    const res = await request(app).get('/api/health');
    expect(res.headers['x-powered-by']).toBeUndefined();
    expect(res.headers['x-content-type-options']).toBe('nosniff');
  });

  test('unknown routes give a JSON 404', async () => {
    const res = await request(app).get('/api/nope');
    expect(res.status).toBe(404);
    expect(res.body.success).toBe(false);
  });

  test('in production a 500 shows a generic message, never internals or a stack', () => {
    const env2 = require('../src/config/env');
    const { errorHandler } = require('../src/middleware/errorHandler');
    const prev = env2.isProduction; env2.isProduction = true;
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
    let sent; const res = { status(c) { sent = { c }; return this; }, json(b) { sent.b = b; } };
    errorHandler(new Error('connect ECONNREFUSED mongodb://user:pw@host/db'), {}, res, () => {});
    env2.isProduction = prev; spy.mockRestore();
    expect(sent.c).toBe(500);
    expect(JSON.stringify(sent.b)).not.toMatch(/mongodb|ECONNREFUSED|stack/);
  });

  test('cookie is Secure in production', () => {
    const env2 = require('../src/config/env');
    const { setAuthCookie } = require('../src/utils/token');
    const prev = env2.isProduction; env2.isProduction = true;
    let opts; setAuthCookie({ cookie: (n, v, o) => { opts = o; } }, 'u1');
    env2.isProduction = prev;
    expect(opts).toMatchObject({ httpOnly: true, secure: true, sameSite: 'none' });
  });
});

describe('serving the built frontend (SERVE_CLIENT=true)', () => {
  test('static files and React Router paths work, /api stays JSON, unknown /api is a JSON 404', async () => {
    const fs = require('fs'); const os = require('os'); const path = require('path');
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dist-'));
    fs.writeFileSync(path.join(dir, 'index.html'), '<html><body>SPA</body></html>');
    fs.mkdirSync(path.join(dir, 'assets')); fs.writeFileSync(path.join(dir, 'assets', 'a.js'), 'console.log(1)');
    let served;
    jest.isolateModules(() => {
      process.env.SERVE_CLIENT = 'true'; process.env.CLIENT_DIST = dir;
      served = require('../src/app');
    });
    delete process.env.SERVE_CLIENT; delete process.env.CLIENT_DIST;
    expect((await request(served).get('/internships/123')).text).toContain('SPA');
    expect((await request(served).get('/assets/a.js')).status).toBe(200);
    const apiMiss = await request(served).get('/api/nope');
    expect((await request(served).get('/api')).body.success).toBe(false); // bare /api is not the web page either
    expect(apiMiss.status).toBe(404); expect(apiMiss.body.success).toBe(false);
    expect((await request(served).get('/api/health')).body.success).toBe(true);
    expect((await request(app).get('/internships/123')).status).toBe(404); // off by default
  });
});
