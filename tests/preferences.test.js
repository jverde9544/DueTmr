// Preferences: ranking method and time zone (DUET-5), unit and route tests.
const request = require('supertest');
const createApp = require('../src/app');
const createFakeUserRepository = require('./fakeUserRepository');
const createFakeCourseRepository = require('./fakeCourseRepository');
const createFakeAssignmentRepository = require('./fakeAssignmentRepository');
const { createAuthService } = require('../src/services/authService');
const { createSettingsService, isTimeZone } = require('../src/services/settingsService');

describe('settings service', () => {
  let service;
  beforeEach(async () => {
    const repository = createFakeUserRepository();
    await repository.create('a@example.com', 'hash');
    service = createSettingsService(repository);
  });

  test('new users rank by deadline in UTC and see both methods', async () => {
    const preferences = await service.getPreferences(1);
    expect(preferences).toMatchObject({ rankingMethod: 'deadline', timeZone: 'UTC' });
    expect(preferences.rankingMethods.map((m) => m.key)).toEqual(['deadline', 'balanced']);
  });

  test('changes the ranking method only', async () => {
    const saved = await service.updatePreferences(1, { rankingMethod: 'balanced' });
    expect(saved).toMatchObject({ rankingMethod: 'balanced', timeZone: 'UTC' });
  });

  test('changes the time zone only', async () => {
    const saved = await service.updatePreferences(1, { timeZone: 'America/New_York' });
    expect(saved).toMatchObject({ rankingMethod: 'deadline', timeZone: 'America/New_York' });
  });

  test.each([
    ['an unknown method', { rankingMethod: 'random' }, 'rankingMethod'],
    ['a method that is not a string', { rankingMethod: 5 }, 'rankingMethod'],
    ['an unknown time zone', { timeZone: 'Mars/Olympus' }, 'timeZone'],
    ['an empty time zone', { timeZone: '' }, 'timeZone'],
  ])('rejects %s with a field message', async (_label, body, field) => {
    await expect(service.updatePreferences(1, body)).rejects.toMatchObject({
      status: 400, fields: { [field]: expect.any(String) },
    });
  });

  test('rejects an empty update', async () => {
    await expect(service.updatePreferences(1, {})).rejects.toMatchObject({ status: 400 });
    await expect(service.updatePreferences(1, null)).rejects.toMatchObject({ status: 400 });
  });

  test('unknown accounts get 404', async () => {
    await expect(service.getPreferences(99)).rejects.toMatchObject({ status: 404 });
    await expect(service.updatePreferences(99, { rankingMethod: 'balanced' })).rejects.toMatchObject({ status: 404 });
  });

  test('recognises real time zones', () => {
    expect(isTimeZone('Europe/London')).toBe(true);
    expect(isTimeZone('UTC')).toBe(true);
    expect(isTimeZone('x'.repeat(100))).toBe(false);
    expect(isTimeZone(undefined)).toBe(false);
  });
});

describe('ranking through the API', () => {
  function buildApp() {
    const userRepository = createFakeUserRepository();
    const courseRepository = createFakeCourseRepository();
    return createApp({ query: async () => {} }, {
      userRepository,
      authService: createAuthService(userRepository, { saltRounds: 4 }),
      courseRepository,
      assignmentRepository: createFakeAssignmentRepository(courseRepository),
      now: () => new Date('2026-12-11T12:00:00.000Z'),
    });
  }

  async function setUp() {
    const agent = request.agent(buildApp());
    await agent.post('/api/register').send({ email: 'a@example.com', password: 'secret123' });
    const { body } = await agent.post('/api/courses').send({ name: 'Biology' });
    const courseId = body.course.id;
    await agent.post('/api/assignments').send({
      title: 'Quiz', courseId, dueAt: '2026-12-12T12:00:00.000Z', estHours: 0.5,
    });
    await agent.post('/api/assignments').send({
      title: 'Project', courseId, dueAt: '2026-12-14T12:00:00.000Z', estHours: 12, weight: 30,
    });
    return agent;
  }

  test('preferences require login', async () => {
    const app = buildApp();
    expect((await request(app).get('/api/settings/preferences')).status).toBe(401);
    expect((await request(app).put('/api/settings/preferences').send({ rankingMethod: 'balanced' })).status).toBe(401);
  });

  test('the list reorders when the method changes, and each item has a reason', async () => {
    const agent = await setUp();
    let dashboard = (await agent.get('/api/dashboard')).body;
    expect(dashboard.rankingMethod).toBe('deadline');
    expect(dashboard.open.map((a) => [a.rank, a.title])).toEqual([[1, 'Quiz'], [2, 'Project']]);
    expect(dashboard.open[0].rankReason).toBe('Due in 1 day.');

    const saved = await agent.put('/api/settings/preferences').send({ rankingMethod: 'balanced' });
    expect(saved.status).toBe(200);

    dashboard = (await agent.get('/api/dashboard')).body;
    expect(dashboard.rankingMethod).toBe('balanced');
    expect(dashboard.open.map((a) => a.title)).toEqual(['Project', 'Quiz']);
    expect(dashboard.open[0].rankReason).toMatch(/worth 30% of the grade/);
  });

  test('the list reorders when an assignment changes', async () => {
    const agent = await setUp();
    await agent.put('/api/settings/preferences').send({ rankingMethod: 'balanced' });
    const { body } = await agent.get('/api/dashboard');
    const project = body.open.find((a) => a.title === 'Project');

    // Logging most of the project's hours drops it below the quiz.
    await agent.post(`/api/assignments/${project.id}/progress`).send({ hours: 11.75 });
    const after = (await agent.get('/api/dashboard')).body;
    expect(after.open.map((a) => a.title)).toEqual(['Quiz', 'Project']);
  });

  test('a bad method returns 400 with a field message', async () => {
    const agent = await setUp();
    const response = await agent.put('/api/settings/preferences').send({ rankingMethod: 'coin-flip' });
    expect(response.status).toBe(400);
    expect(response.body.fields.rankingMethod).toBeDefined();
  });
});

describe('weekly plan through the API', () => {
  test('the dashboard includes a seven-day plan that updates after progress', async () => {
    const userRepository = createFakeUserRepository();
    const courseRepository = createFakeCourseRepository();
    const app = createApp({ query: async () => {} }, {
      userRepository,
      authService: createAuthService(userRepository, { saltRounds: 4 }),
      courseRepository,
      assignmentRepository: createFakeAssignmentRepository(courseRepository),
      now: () => new Date('2026-12-11T12:00:00.000Z'),
    });
    const agent = request.agent(app);
    await agent.post('/api/register').send({ email: 'a@example.com', password: 'secret123' });
    const courseId = (await agent.post('/api/courses').send({ name: 'Biology' })).body.course.id;
    const { body } = await agent.post('/api/assignments').send({
      title: 'Essay', courseId, dueAt: '2026-12-16T23:00:00.000Z', estHours: 5,
    });

    let { plan } = (await agent.get('/api/dashboard')).body;
    expect(plan).toHaveLength(7);
    expect(plan[0]).toMatchObject({ date: '2026-12-11', plannedHours: 2 });
    expect(plan.reduce((sum, day) => sum + day.plannedHours, 0)).toBe(5);

    await agent.post(`/api/assignments/${body.assignment.id}/progress`).send({ hours: 4 });
    ({ plan } = (await agent.get('/api/dashboard')).body);
    expect(plan.reduce((sum, day) => sum + day.plannedHours, 0)).toBe(1);
  });
});

describe('overload warnings through the API', () => {
  test('work that will not fit is flagged with the hours short, and clears once it fits', async () => {
    const userRepository = createFakeUserRepository();
    const courseRepository = createFakeCourseRepository();
    const app = createApp({ query: async () => {} }, {
      userRepository,
      authService: createAuthService(userRepository, { saltRounds: 4 }),
      courseRepository,
      assignmentRepository: createFakeAssignmentRepository(courseRepository),
      now: () => new Date('2026-12-11T12:00:00.000Z'), // a Friday
    });
    const agent = request.agent(app);
    await agent.post('/api/register').send({ email: 'a@example.com', password: 'secret123' });
    const courseId = (await agent.post('/api/courses').send({ name: 'Biology' })).body.course.id;
    // Default hours: 2 h on weekdays, none at the weekend. Due Monday night:
    // only Friday and Monday are free, 4 h for 6 h of work.
    const { body } = await agent.post('/api/assignments').send({
      title: 'Report', courseId, dueAt: '2026-12-14T23:00:00.000Z', estHours: 6,
    });
    const id = body.assignment.id;

    let dashboard = (await agent.get('/api/dashboard')).body;
    expect(dashboard.warnings).toEqual([expect.objectContaining({ assignmentId: id, shortHours: 2, overdue: false })]);
    expect(dashboard.open[0].shortHours).toBe(2);

    await agent.post(`/api/assignments/${id}/progress`).send({ hours: 2 });
    dashboard = (await agent.get('/api/dashboard')).body;
    expect(dashboard.warnings).toEqual([]);
    expect(dashboard.open[0].shortHours).toBe(0);
  });

  test('more study hours also clear the warning', async () => {
    const userRepository = createFakeUserRepository();
    const courseRepository = createFakeCourseRepository();
    const app = createApp({ query: async () => {} }, {
      userRepository,
      authService: createAuthService(userRepository, { saltRounds: 4 }),
      courseRepository,
      assignmentRepository: createFakeAssignmentRepository(courseRepository),
      now: () => new Date('2026-12-11T12:00:00.000Z'),
    });
    const agent = request.agent(app);
    await agent.post('/api/register').send({ email: 'a@example.com', password: 'secret123' });
    const courseId = (await agent.post('/api/courses').send({ name: 'Biology' })).body.course.id;
    await agent.post('/api/assignments').send({
      title: 'Report', courseId, dueAt: '2026-12-14T23:00:00.000Z', estHours: 6,
    });
    expect((await agent.get('/api/dashboard')).body.warnings).toHaveLength(1);

    await agent.put('/api/settings/hours').send({ hours: { mon: 2, tue: 2, wed: 2, thu: 2, fri: 2, sat: 1, sun: 1 } });
    expect((await agent.get('/api/dashboard')).body.warnings).toEqual([]);
  });
});

describe('reminder preference', () => {
  test('reminders start on and can be turned off and on', async () => {
    const repository = createFakeUserRepository();
    await repository.create('a@example.com', 'hash');
    const service = createSettingsService(repository);
    expect((await service.getPreferences(1)).remindersOn).toBe(true);
    expect((await service.updatePreferences(1, { remindersOn: false })).remindersOn).toBe(false);
    expect((await service.updatePreferences(1, { remindersOn: true })).remindersOn).toBe(true);
  });

  test('only true or false is accepted', async () => {
    const repository = createFakeUserRepository();
    await repository.create('a@example.com', 'hash');
    const service = createSettingsService(repository);
    await expect(service.updatePreferences(1, { remindersOn: 'no' })).rejects.toMatchObject({
      status: 400, fields: { remindersOn: expect.any(String) },
    });
  });
});
