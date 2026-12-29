jest.mock('../src/models/User', () => require('./helpers/fakeUserModel'));
jest.mock('../src/models/Resume', () => require('./helpers/fakeResumeModel'));
jest.mock('../src/models/Notification', () => require('./helpers/fakeNotificationModel'));
jest.mock('../src/models/NotificationSettings', () => require('./helpers/fakeSettingsModel'));

const fs = require('fs');
const path = require('path');
const request = require('supertest');
const app = require('../src/app');
const FakeUser = require('./helpers/fakeUserModel');
const FakeResume = require('./helpers/fakeResumeModel');
const { makePdf } = require('./helpers/makePdf');

const UPLOAD_DIR = process.env.UPLOAD_DIR;
const javaResume = ['Asha Rao', 'Skills: C, Java, JavaScript, React.js, Node.js, MySQL', 'B.Tech Computer Science, JNTU Hyderabad University, 2023 - 2027'];
const pythonResume = ['Ravi Kumar', 'Skills: Python, Django, PostgreSQL, Docker, Git', 'Experience: built REST APIs and data pipelines for a startup'];

async function login(email = 'asha@example.com') {
  const agent = request.agent(app);
  await agent.post('/api/auth/register').send({ name: email.split('@')[0], email, password: 'Password123' });
  return agent;
}
const upload = (agent, buf, name = 'resume.pdf', type = 'application/pdf', field = 'resume') => agent.post('/api/resumes').attach(field, buf, { filename: name, contentType: type });
const filesOnDisk = () => (fs.existsSync(UPLOAD_DIR) ? fs.readdirSync(UPLOAD_DIR).flatMap((u) => fs.readdirSync(path.join(UPLOAD_DIR, u)).map((f) => path.join(u, f))) : []);

const FakeNotification = require('./helpers/fakeNotificationModel');
beforeEach(() => { FakeUser.__reset(); FakeResume.__reset(); FakeNotification.__reset(); fs.rmSync(UPLOAD_DIR, { recursive: true, force: true }); });
afterAll(() => fs.rmSync(UPLOAD_DIR, { recursive: true, force: true }));

describe('authentication', () => {
  test('every resume route needs a login', async () => {
    for (const [method, url] of [['get', '/api/resumes'], ['post', '/api/resumes'], ['put', '/api/resumes/active/skills'], ['post', '/api/resumes/active/skills/reset'], ['get', '/api/resumes/abc/file'], ['post', '/api/resumes/abc/activate'], ['delete', '/api/resumes/abc']]) {
      expect((await request(app)[method](url)).status).toBe(401);
    }
  });
});

describe('uploading a valid resume', () => {
  test('parses a real PDF: skills, groups, education; text is not exposed; file stored under a random name', async () => {
    const agent = await login();
    const res = await upload(agent, await makePdf(javaResume), '../../etc/Asha Rao CV.pdf');
    expect(res.status).toBe(201);
    const r = res.body.data.resume;
    expect(r.skills).toEqual(['C', 'Java', 'JavaScript', 'MySQL', 'Node.js', 'React']);
    expect(r.skillGroups['Programming Languages']).toEqual(['C', 'Java', 'JavaScript']);
    expect(r.skillGroups.Databases).toEqual(['MySQL']);
    expect(r.education[0]).toMatchObject({ degree: 'B.Tech', years: '2023 - 2027' });
    expect(r).toMatchObject({ isActive: true, skillCount: 6, manuallyEdited: false, originalName: 'Asha Rao CV.pdf' }); // path stripped
    expect(JSON.stringify(res.body)).not.toMatch(/"text"|storedName/);
    const files = filesOnDisk();
    expect(files).toHaveLength(1);
    expect(files[0]).toMatch(/^[0-9a-f]{24}[\\/][0-9a-f-]{36}\.pdf$/); // <userId>/<uuid>.pdf, never the client's name
    expect(res.body.data.warning).toBeNull();
  });

  test('a successful upload creates one "resume analysis completed" notification; a failed upload creates none', async () => {
    const agent = await login();
    expect((await upload(agent, Buffer.from('not a pdf'), 'x.pdf')).status).toBeGreaterThanOrEqual(400);
    expect(FakeNotification.__all()).toHaveLength(0);
    await upload(agent, await makePdf(javaResume));
    const n = FakeNotification.__all();
    expect(n).toHaveLength(1);
    expect(n[0]).toMatchObject({ type: 'RESUME_ANALYZED', link: '/profile' });
    expect(n[0].message).toContain('6 skills');
  });

  test('a resume with no recognised skills uploads with a warning', async () => {
    const agent = await login();
    const res = await upload(agent, await makePdf(['Priya Sharma', 'Experienced in teaching and community volunteering for many years']));
    expect(res.status).toBe(201);
    expect(res.body.data.resume.skillCount).toBe(0);
    expect(res.body.data.warning).toMatch(/no known technical skills/i);
  });
});

describe('rejecting bad uploads', () => {
  test('no file / wrong field name', async () => {
    const agent = await login();
    expect((await agent.post('/api/resumes')).status).toBe(400);
    expect((await upload(agent, await makePdf(javaResume), 'a.pdf', 'application/pdf', 'file')).status).toBe(400);
  });
  test('wrong mime type or extension', async () => {
    const agent = await login();
    expect((await upload(agent, Buffer.from('hello'), 'notes.txt', 'text/plain')).status).toBe(400);
    expect((await upload(agent, await makePdf(javaResume), 'resume.docx', 'application/pdf')).status).toBe(400);
    expect((await upload(agent, await makePdf(javaResume), 'resume.pdf', 'image/png')).status).toBe(400);
  });
  test('a .pdf that is not really a PDF (no %PDF- header) is rejected and not kept', async () => {
    const agent = await login();
    const res = await upload(agent, Buffer.from('<html><script>alert(1)</script></html>'));
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/not a real PDF/i);
    expect(filesOnDisk()).toHaveLength(0);
  });
  test('corrupt PDF (right header, broken body) -> 422', async () => {
    const agent = await login();
    const res = await upload(agent, Buffer.from('%PDF-1.4\nthis is garbage and not a pdf structure'));
    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/not a valid PDF|corrupted|could not read/i);
    expect(filesOnDisk()).toHaveLength(0);
  });
  test('PDF with no text (scanned-image style) -> 422 with a helpful message', async () => {
    const agent = await login();
    const res = await upload(agent, await makePdf([]));
    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/no readable text/i);
    expect(filesOnDisk()).toHaveLength(0);
  });
  test('password-protected PDF -> 422', async () => {
    const buf = await makePdf(['Skills: Java, Python, SQL and a lot more text so it is long enough'], { password: 'secret' });
    const agent = await login();
    const res = await upload(agent, buf);
    expect(res.status).toBe(422);
    expect(res.body.message).toMatch(/password/i);
  });
  test('oversized file -> 413 and nothing left on disk', async () => {
    const agent = await login();
    const big = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(1.2 * 1024 * 1024, 65)]);
    const res = await upload(agent, big);
    expect(res.status).toBe(413);
    expect(res.body.message).toMatch(/too large/i);
    expect(filesOnDisk()).toHaveLength(0);
  });
  test('a failed upload does NOT remove the existing active resume', async () => {
    const agent = await login();
    await upload(agent, await makePdf(javaResume));
    await upload(agent, Buffer.from('%PDF-1.4\ngarbage'));
    const list = await agent.get('/api/resumes');
    expect(list.body.data.active.skills).toContain('Java');
    expect(list.body.data.history).toHaveLength(0);
    expect(filesOnDisk()).toHaveLength(1);
  });
});

describe('replacing the active resume', () => {
  test('new upload replaces the old one; old skills are NOT carried over, even manual edits; old one goes to history', async () => {
    const agent = await login();
    await upload(agent, await makePdf(javaResume), 'old.pdf');
    await agent.put('/api/resumes/active/skills').send({ skills: ['Java', 'Haskell'] }); // manual edit on the old resume
    const res = await upload(agent, await makePdf(pythonResume), 'new.pdf');
    expect(res.body.data.resume.skills).toEqual(['Django', 'Docker', 'Git', 'PostgreSQL', 'Python', 'REST API']);
    expect(res.body.data.resume.skills).not.toContain('Java');
    expect(res.body.data.resume.skills).not.toContain('Haskell');

    const list = (await agent.get('/api/resumes')).body.data;
    expect(list.active.originalName).toBe('new.pdf');
    expect(list.history.map((h) => h.originalName)).toEqual(['old.pdf']);
    expect(FakeResume.__all().filter((r) => r.isActive)).toHaveLength(1); // exactly one active
  });

  test('only the newest N previous resumes are kept (files deleted too)', async () => {
    const agent = await login();
    for (let i = 0; i < 5; i++) await upload(agent, await makePdf([`Name ${i}`, `Skills: Java, Python, SQL, version ${i} of my resume text`]), `r${i}.pdf`);
    const list = (await agent.get('/api/resumes')).body.data;
    expect(list.history).toHaveLength(2); // MAX_RESUME_HISTORY=2 in tests
    expect(filesOnDisk()).toHaveLength(3); // active + 2 previous
  });

  test("another student's resume is unaffected", async () => {
    const a = await login('a@example.com');
    const b = await login('b@example.com');
    await upload(a, await makePdf(javaResume));
    await upload(b, await makePdf(pythonResume));
    expect((await a.get('/api/resumes')).body.data.active.skills).toContain('Java');
    expect((await b.get('/api/resumes')).body.data.active.skills).toContain('Python');
  });
});

describe('editing skills', () => {
  test('normalizes, de-duplicates, sorts and marks the resume as edited', async () => {
    const agent = await login();
    await upload(agent, await makePdf(javaResume));
    const res = await agent.put('/api/resumes/active/skills').send({ skills: ['reactjs', 'React', ' node js ', 'Haskell', '', 'haskell'] });
    expect(res.status).toBe(200);
    expect(res.body.data.resume.skills).toEqual(['Haskell', 'Node.js', 'React']);
    expect(res.body.data.resume.manuallyEdited).toBe(true);
    expect(res.body.data.resume.extractedSkills).toContain('Java'); // original extraction is preserved
    expect(res.body.data.resume.skillGroups.Tools).toEqual(['Haskell']);
  });
  test('rejects invalid input', async () => {
    const agent = await login();
    await upload(agent, await makePdf(javaResume));
    expect((await agent.put('/api/resumes/active/skills').send({ skills: 'Java' })).status).toBe(400);
    expect((await agent.put('/api/resumes/active/skills').send({ skills: [1, 2] })).status).toBe(400);
    expect((await agent.put('/api/resumes/active/skills').send({ skills: ['x'.repeat(41)] })).status).toBe(400);
    expect((await agent.put('/api/resumes/active/skills').send({ skills: Array.from({ length: 101 }, (_, i) => `Skill${i}`) })).status).toBe(400);
  });
  test('markup characters are stripped from skill names', async () => {
    const agent = await login();
    await upload(agent, await makePdf(javaResume));
    const res = await agent.put('/api/resumes/active/skills').send({ skills: ['<img src=x onerror=alert(1)>'] });
    expect(res.body.data.resume.skills[0]).not.toMatch(/[<>]/);
  });
  test('reset restores the extracted list', async () => {
    const agent = await login();
    const up = await upload(agent, await makePdf(javaResume));
    await agent.put('/api/resumes/active/skills').send({ skills: ['Only One'] });
    const res = await agent.post('/api/resumes/active/skills/reset');
    expect(res.body.data.resume.skills).toEqual(up.body.data.resume.skills);
    expect(res.body.data.resume.manuallyEdited).toBe(false);
  });
  test('editing without a resume -> 404', async () => {
    const agent = await login();
    expect((await agent.put('/api/resumes/active/skills').send({ skills: ['Java'] })).status).toBe(404);
  });
});

describe('history, download, ownership', () => {
  test('list is empty for a new student', async () => {
    const agent = await login();
    expect((await agent.get('/api/resumes')).body.data).toEqual({ active: null, history: [] });
  });

  test('activate a previous resume', async () => {
    const agent = await login();
    await upload(agent, await makePdf(javaResume), 'old.pdf');
    await upload(agent, await makePdf(pythonResume), 'new.pdf');
    const oldId = (await agent.get('/api/resumes')).body.data.history[0]._id;
    const res = await agent.post(`/api/resumes/${oldId}/activate`);
    expect(res.status).toBe(200);
    const list = (await agent.get('/api/resumes')).body.data;
    expect(list.active.originalName).toBe('old.pdf');
    expect(list.history.map((h) => h.originalName)).toEqual(['new.pdf']);
  });

  test('download: PDF bytes, inline by default, attachment with ?download=1', async () => {
    const agent = await login();
    const pdf = await makePdf(javaResume);
    const id = (await upload(agent, pdf, 'My CV.pdf')).body.data.resume._id;
    const inline = await agent.get(`/api/resumes/${id}/file`).buffer(true).parse((r, cb) => { const c = []; r.on('data', (d) => c.push(d)); r.on('end', () => cb(null, Buffer.concat(c))); });
    expect(inline.status).toBe(200);
    expect(inline.headers['content-type']).toMatch(/application\/pdf/);
    expect(inline.headers['content-disposition']).toMatch(/^inline/);
    expect(inline.headers['x-content-type-options']).toBe('nosniff');
    expect(Buffer.compare(inline.body, pdf)).toBe(0);
    const dl = await agent.get(`/api/resumes/${id}/file?download=1`);
    expect(dl.headers['content-disposition']).toMatch(/^attachment; filename="My CV.pdf"/);
  });

  test("a student cannot download, activate or delete someone else's resume (404, same as not existing)", async () => {
    const a = await login('a@example.com');
    const b = await login('b@example.com');
    const id = (await upload(a, await makePdf(javaResume))).body.data.resume._id;
    expect((await b.get(`/api/resumes/${id}/file`)).status).toBe(404);
    expect((await b.post(`/api/resumes/${id}/activate`)).status).toBe(404);
    expect((await b.delete(`/api/resumes/${id}`)).status).toBe(404);
    expect((await a.get(`/api/resumes/${id}/file`)).status).toBe(200); // still there for the owner
    expect(filesOnDisk()).toHaveLength(1);
  });

  test('delete removes the record and the file; malformed id -> 400', async () => {
    const agent = await login();
    const id = (await upload(agent, await makePdf(javaResume))).body.data.resume._id;
    expect((await agent.delete(`/api/resumes/${id}`)).status).toBe(200);
    expect(filesOnDisk()).toHaveLength(0);
    expect((await agent.get('/api/resumes')).body.data.active).toBeNull();
    expect((await agent.delete('/api/resumes/not-an-id')).status).toBe(400);
  });
});
