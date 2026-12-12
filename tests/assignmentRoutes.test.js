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
  });
}

async function loggedInAgent(app, email) {
  const agent = request.agent(app);
  await agent.post('/api/register').send({ email, password: 'secret123' });
  const course = await agent.post('/api/courses').send({ name: 'Biology' });
  return { agent, courseId: course.body.course.id };
}

const body = (courseId, extra = {}) => ({
  title: 'Lab report', courseId, dueAt: '2026-12-20T17:00:00.000Z', estHours: 3, ...extra,
});

test('assignment routes require login', async () => {
  const app = buildApp();
  expect((await request(app).get('/api/assignments')).status).toBe(401);
  expect((await request(app).post('/api/assignments').send({})).status).toBe(401);
  expect((await request(app).put('/api/assignments/1').send({})).status).toBe(401);
  expect((await request(app).delete('/api/assignments/1')).status).toBe(401);
});

test('the assignments page is private', async () => {
  const app = buildApp();
  const loggedOut = await request(app).get('/assignments');
  expect(loggedOut.status).toBe(302);
  expect(loggedOut.headers.location).toBe('/');

  const { agent } = await loggedInAgent(app, 'a@example.com');
  expect((await agent.get('/assignments')).status).toBe(200);
});

test('add, edit and delete an assignment', async () => {
  const { agent, courseId } = await loggedInAgent(buildApp(), 'a@example.com');

  const created = await agent.post('/api/assignments').send(body(courseId, { weight: 20 }));
  expect(created.status).toBe(201);
  expect(created.body.assignment).toMatchObject({ title: 'Lab report', courseName: 'Biology', weight: 20 });
  const id = created.body.assignment.id;

  const edited = await agent.put(`/api/assignments/${id}`).send(body(courseId, { title: 'Final report' }));
  expect(edited.body.assignment.title).toBe('Final report');

  await agent.delete(`/api/assignments/${id}`);
  expect((await agent.get('/api/assignments')).body.assignments).toEqual([]);
});

test('missing values return a message for each field', async () => {
  const { agent } = await loggedInAgent(buildApp(), 'a@example.com');
  const response = await agent.post('/api/assignments').send({});
  expect(response.status).toBe(400);
  expect(response.body.fields).toMatchObject({
    title: expect.any(String),
    courseId: expect.any(String),
    dueAt: expect.any(String),
    estHours: expect.any(String),
  });
  expect(response.body.fields.weight).toBeUndefined();
});

test('students only see and change their own assignments', async () => {
  const app = buildApp();
  const alice = await loggedInAgent(app, 'alice@example.com');
  const bob = await loggedInAgent(app, 'bob@example.com');

  const { body: created } = await alice.agent.post('/api/assignments').send(body(alice.courseId));
  const id = created.assignment.id;

  expect((await bob.agent.get('/api/assignments')).body.assignments).toEqual([]);
  expect((await bob.agent.put(`/api/assignments/${id}`).send(body(bob.courseId))).status).toBe(404);
  expect((await bob.agent.delete(`/api/assignments/${id}`)).status).toBe(404);
  expect((await bob.agent.post('/api/assignments').send(body(alice.courseId))).status).toBe(400);
  expect((await alice.agent.get('/api/assignments')).body.assignments).toHaveLength(1);
});
