// End-to-end integration test: real HTTP requests through the real app,
// real services and real repositories, against real PostgreSQL. Only the
// email provider is replaced, so nothing is actually sent.
const request = require('supertest');
const createApp = require('../../src/app');
const { createTestDatabase, describeWithDatabase } = require('./testDatabase');

describeWithDatabase('the whole app against PostgreSQL', () => {
  const database = createTestDatabase('app');
  let app;
  let sent;

  beforeAll(async () => {
    await database.setUp();
    sent = [];
    app = createApp(database.pool, {
      mailer: { async send(email) { sent.push(email); } },
      cronSecret: 'integration-secret',
      appUrl: 'https://duetmr.example.com',
    });
  });

  beforeEach(async () => {
    await database.clear();
    sent.length = 0;
  });

  afterAll(() => database.tearDown());

  const hoursFromNow = (h) => new Date(Date.now() + h * 3600 * 1000).toISOString();

  async function student(email) {
    const agent = request.agent(app);
    const registered = await agent.post('/api/register').send({ email, password: 'secret123' });
    expect(registered.status).toBe(201);
    return agent;
  }

  test('health check reports the database as connected', async () => {
    const response = await request(app).get('/health');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ status: 'ok', database: 'connected' });
  });

  test('a student goes from sign-up to a ranked, planned and reminded workload', async () => {
    const agent = await student('alice@example.com');

    // Setup: a course, study hours every day, ranking and time zone.
    const course = (await agent.post('/api/courses').send({ name: 'Biology', color: '#00aa00' })).body.course;
    const hours = { mon: 2, tue: 2, wed: 2, thu: 2, fri: 2, sat: 2, sun: 2 };
    expect((await agent.put('/api/settings/hours').send({ hours })).status).toBe(200);
    expect((await agent.put('/api/settings/preferences')
      .send({ rankingMethod: 'balanced', timeZone: 'America/New_York' })).status).toBe(200);

    // Assignments: a quick one due soon, and a big one that cannot fit.
    const quiz = (await agent.post('/api/assignments').send({
      title: 'Quiz prep', courseId: course.id, dueAt: hoursFromNow(30), estHours: 1,
    })).body.assignment;
    const project = (await agent.post('/api/assignments').send({
      title: 'Project', courseId: course.id, dueAt: hoursFromNow(80), estHours: 40, weight: 30,
    })).body.assignment;

    // Ranked with reasons, planned within daily limits, overload flagged.
    let dashboard = (await agent.get('/api/dashboard')).body;
    expect(dashboard.rankingMethod).toBe('balanced');
    expect(dashboard.open.map((a) => a.title)).toEqual(['Project', 'Quiz prep']);
    expect(dashboard.open[0].rankReason).toMatch(/worth 30% of the grade/);
    expect(dashboard.plan).toHaveLength(7);
    for (const day of dashboard.plan) expect(day.plannedHours).toBeLessThanOrEqual(2);
    expect(dashboard.warnings).toEqual([expect.objectContaining({ assignmentId: project.id })]);
    expect(dashboard.warnings[0].shortHours).toBeGreaterThan(0);

    // Shrinking the project with logged hours clears the warning.
    await agent.post(`/api/assignments/${project.id}/progress`).send({ hours: 24 });
    await agent.post(`/api/assignments/${project.id}/progress`).send({ hours: 14 });
    dashboard = (await agent.get('/api/dashboard')).body;
    expect(dashboard.warnings).toEqual([]);

    // The reminder job emails the quiz (due within 48 h) once, not the project.
    const run = () => request(app).post('/internal/reminders').set('Authorization', 'Bearer integration-secret');
    expect((await run()).body).toMatchObject({ emailsSent: 1, assignmentsReminded: 1 });
    expect(sent[0]).toMatchObject({ to: 'alice@example.com', subject: 'DueTmr: "Quiz prep" is due soon' });
    expect((await run()).body).toMatchObject({ emailsSent: 0 });

    // Completing the quiz moves it to the completed list.
    await agent.post(`/api/assignments/${quiz.id}/complete`);
    dashboard = (await agent.get('/api/dashboard')).body;
    expect(dashboard.completed.map((a) => a.title)).toEqual(['Quiz prep']);
    expect(dashboard.open.map((a) => a.title)).toEqual(['Project']);
  });

  test('students stay isolated from each other end to end', async () => {
    const alice = await student('alice@example.com');
    const bob = await student('bob@example.com');
    const course = (await alice.post('/api/courses').send({ name: 'Biology' })).body.course;
    const assignment = (await alice.post('/api/assignments').send({
      title: 'Essay', courseId: course.id, dueAt: hoursFromNow(30), estHours: 2,
    })).body.assignment;

    expect((await bob.get('/api/courses')).body.courses).toEqual([]);
    expect((await bob.get('/api/dashboard')).body.open).toEqual([]);
    expect((await bob.put(`/api/assignments/${assignment.id}`).send({
      title: 'Mine now', courseId: course.id, dueAt: hoursFromNow(30), estHours: 2,
    })).status).toBe(404);
    expect((await bob.delete(`/api/courses/${course.id}`)).status).toBe(404);
    expect((await alice.get('/api/dashboard')).body.open[0].title).toBe('Essay');
  });

  test('turning reminders off stops emails', async () => {
    const agent = await student('alice@example.com');
    const course = (await agent.post('/api/courses').send({ name: 'Biology' })).body.course;
    await agent.post('/api/assignments').send({ title: 'Essay', courseId: course.id, dueAt: hoursFromNow(10), estHours: 2 });
    await agent.put('/api/settings/preferences').send({ remindersOn: false });

    const response = await request(app).post('/internal/reminders').set('Authorization', 'Bearer integration-secret');
    expect(response.body).toMatchObject({ checked: 0, emailsSent: 0 });
    expect(sent).toEqual([]);
  });

  test('an existing email cannot register twice, and logout ends access', async () => {
    const agent = await student('alice@example.com');
    expect((await request(app).post('/api/register').send({ email: 'ALICE@example.com', password: 'secret123' })).status).toBe(409);
    await agent.post('/api/logout');
    expect((await agent.get('/api/dashboard')).status).toBe(401);
    expect((await agent.post('/api/login').send({ email: 'alice@example.com', password: 'secret123' })).status).toBe(200);
  });
});
