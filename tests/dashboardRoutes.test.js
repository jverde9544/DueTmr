const request = require('supertest');
const createApp = require('../src/app');
const createFakeUserRepository = require('./fakeUserRepository');
const createFakeCourseRepository = require('./fakeCourseRepository');
const createFakeAssignmentRepository = require('./fakeAssignmentRepository');
const { createAuthService } = require('../src/services/authService');

function buildApp() {
  const userRepository = createFakeUserRepository();
  const authService = createAuthService(userRepository, { saltRounds: 4 });
  const courseRepository = createFakeCourseRepository();
  const assignmentRepository = createFakeAssignmentRepository(courseRepository);
  return createApp({ query: async () => {} }, {
    userRepository, authService, courseRepository, assignmentRepository,
    now: () => new Date('2026-12-11T12:00:00.000Z'),
  });
}

async function loggedInAgent(app, email) {
  const agent = request.agent(app);
  await agent.post('/api/register').send({ email, password: 'secret123' });
  const course = await agent.post('/api/courses').send({ name: 'Biology' });
  return { agent, courseId: course.body.course.id };
}

const body = (courseId, extra = {}) => ({
  title: 'Lab report', courseId, dueAt: '2026-12-20T17:00:00.000Z', estHours: 4, ...extra,
});

test('dashboard routes require login', async () => {
  const app = buildApp();
  expect((await request(app).get('/api/dashboard')).status).toBe(401);
  expect((await request(app).post('/api/assignments/1/progress').send({ hours: 1 })).status).toBe(401);
  expect((await request(app).post('/api/assignments/1/complete')).status).toBe(401);
  expect((await request(app).post('/api/assignments/1/reopen')).status).toBe(401);
});

test('log hours, complete and reopen through the API', async () => {
  const { agent, courseId } = await loggedInAgent(buildApp(), 'a@example.com');
  const { body: created } = await agent.post('/api/assignments').send(body(courseId));
  const id = created.assignment.id;

  const logged = await agent.post(`/api/assignments/${id}/progress`).send({ hours: 1.5 });
  expect(logged.body.assignment).toMatchObject({ doneHours: 1.5, remainingHours: 2.5 });

  await agent.post(`/api/assignments/${id}/complete`);
  let dashboard = (await agent.get('/api/dashboard')).body;
  expect(dashboard.open).toEqual([]);
  expect(dashboard.completed).toHaveLength(1);

  await agent.post(`/api/assignments/${id}/reopen`);
  dashboard = (await agent.get('/api/dashboard')).body;
  expect(dashboard.completed).toEqual([]);
  expect(dashboard.open[0].remainingHours).toBe(2.5);
});

test('invalid hours return a message for the hours field', async () => {
  const { agent, courseId } = await loggedInAgent(buildApp(), 'a@example.com');
  const { body: created } = await agent.post('/api/assignments').send(body(courseId));
  const response = await agent.post(`/api/assignments/${created.assignment.id}/progress`).send({ hours: 0 });
  expect(response.status).toBe(400);
  expect(response.body.fields.hours).toBeDefined();
});

test('students cannot change each other\'s progress', async () => {
  const app = buildApp();
  const alice = await loggedInAgent(app, 'alice@example.com');
  const bob = await loggedInAgent(app, 'bob@example.com');
  const { body: created } = await alice.agent.post('/api/assignments').send(body(alice.courseId));
  const id = created.assignment.id;

  expect((await bob.agent.post(`/api/assignments/${id}/progress`).send({ hours: 1 })).status).toBe(404);
  expect((await bob.agent.post(`/api/assignments/${id}/complete`)).status).toBe(404);
  expect((await bob.agent.get('/api/dashboard')).body).toMatchObject({ open: [], completed: [] });
  expect((await alice.agent.get('/api/dashboard')).body.open[0].doneHours).toBe(0);
});
