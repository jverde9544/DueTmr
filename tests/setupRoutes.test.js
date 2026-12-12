const request = require('supertest');
const createApp = require('../src/app');
const createFakeUserRepository = require('./fakeUserRepository');
const createFakeCourseRepository = require('./fakeCourseRepository');
const { createAuthService } = require('../src/services/authService');

function buildApp() {
  const userRepository = createFakeUserRepository();
  const authService = createAuthService(userRepository, { saltRounds: 4 });
  const courseRepository = createFakeCourseRepository();
  return createApp({ query: async () => {} }, { userRepository, authService, courseRepository });
}

async function loggedInAgent(app, email = 'a@example.com') {
  const agent = request.agent(app);
  await agent.post('/api/register').send({ email, password: 'secret123' });
  return agent;
}

const hours = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 0 };

test('course and settings routes require login', async () => {
  const app = buildApp();
  expect((await request(app).get('/api/courses')).status).toBe(401);
  expect((await request(app).post('/api/courses').send({ name: 'Math' })).status).toBe(401);
  expect((await request(app).get('/api/settings/hours')).status).toBe(401);
  expect((await request(app).put('/api/settings/hours').send({ hours })).status).toBe(401);
});

test('the setup page is private', async () => {
  const app = buildApp();
  const loggedOut = await request(app).get('/setup');
  expect(loggedOut.status).toBe(302);
  expect(loggedOut.headers.location).toBe('/');

  const agent = await loggedInAgent(app);
  expect((await agent.get('/setup')).status).toBe(200);
});

test('a new user starts with no courses', async () => {
  const agent = await loggedInAgent(buildApp());
  const response = await agent.get('/api/courses');
  expect(response.body.courses).toEqual([]);
});

test('add, edit and delete a course', async () => {
  const agent = await loggedInAgent(buildApp());

  const created = await agent.post('/api/courses').send({ name: 'Biology' });
  expect(created.status).toBe(201);
  const id = created.body.course.id;

  const edited = await agent.put(`/api/courses/${id}`).send({ name: 'Biology II', color: '#00aa00' });
  expect(edited.body.course).toMatchObject({ name: 'Biology II', color: '#00aa00' });

  await agent.delete(`/api/courses/${id}`);
  expect((await agent.get('/api/courses')).body.courses).toEqual([]);
});

test('an empty course name shows a message', async () => {
  const agent = await loggedInAgent(buildApp());
  const response = await agent.post('/api/courses').send({ name: '  ' });
  expect(response.status).toBe(400);
  expect(response.body.error).toBe('Course name is required.');
});

test('students only see and change their own courses', async () => {
  const app = buildApp();
  const alice = await loggedInAgent(app, 'alice@example.com');
  const bob = await loggedInAgent(app, 'bob@example.com');

  const { body } = await alice.post('/api/courses').send({ name: 'Private course' });
  const id = body.course.id;

  expect((await bob.get('/api/courses')).body.courses).toEqual([]);
  expect((await bob.put(`/api/courses/${id}`).send({ name: 'Mine now' })).status).toBe(404);
  expect((await bob.delete(`/api/courses/${id}`)).status).toBe(404);
  expect((await alice.get('/api/courses')).body.courses[0].name).toBe('Private course');
});

test('study hours can be saved and read back', async () => {
  const agent = await loggedInAgent(buildApp());
  const saved = await agent.put('/api/settings/hours').send({ hours });
  expect(saved.status).toBe(200);
  expect((await agent.get('/api/settings/hours')).body.hours).toEqual(hours);
});

test('hours outside 0 to 12 are rejected and not saved', async () => {
  const agent = await loggedInAgent(buildApp());
  await agent.put('/api/settings/hours').send({ hours });

  const response = await agent.put('/api/settings/hours').send({ hours: { ...hours, mon: 13 } });
  expect(response.status).toBe(400);
  expect((await agent.get('/api/settings/hours')).body.hours.mon).toBe(1);
});
