const request = require('supertest');
const createApp = require('../src/app');
const createFakeUserRepository = require('./fakeUserRepository');
const { createAuthService, LOGIN_ERROR } = require('../src/services/authService');

function buildApp() {
  const userRepository = createFakeUserRepository();
  const authService = createAuthService(userRepository, { saltRounds: 4 });
  return createApp({ query: async () => {} }, { userRepository, authService });
}

const credentials = { email: 'a@example.com', password: 'secret123' };

test('register logs the user in', async () => {
  const agent = request.agent(buildApp());
  const register = await agent.post('/api/register').send(credentials);
  expect(register.status).toBe(201);

  const me = await agent.get('/api/me');
  expect(me.status).toBe(200);
  expect(me.body.user.email).toBe('a@example.com');
});

test('register shows a message for a short password', async () => {
  const response = await request(buildApp())
    .post('/api/register')
    .send({ email: 'a@example.com', password: 'short' });
  expect(response.status).toBe(400);
  expect(response.body.error).toMatch(/at least 8/);
});

test('wrong credentials give the same error whichever field is wrong', async () => {
  const app = buildApp();
  await request(app).post('/api/register').send(credentials);

  const wrongPassword = await request(app).post('/api/login').send({ ...credentials, password: 'nope-nope' });
  const wrongEmail = await request(app).post('/api/login').send({ ...credentials, email: 'x@example.com' });

  expect(wrongPassword.status).toBe(401);
  expect(wrongEmail.status).toBe(401);
  expect(wrongPassword.body.error).toBe(LOGIN_ERROR);
  expect(wrongEmail.body.error).toBe(LOGIN_ERROR);
});

test('private pages are blocked when logged out', async () => {
  const app = buildApp();
  const page = await request(app).get('/dashboard');
  expect(page.status).toBe(302);
  expect(page.headers.location).toBe('/');

  const api = await request(app).get('/api/me');
  expect(api.status).toBe(401);
});

test('logging out blocks private pages until the next login', async () => {
  const agent = request.agent(buildApp());
  await agent.post('/api/register').send(credentials);
  expect((await agent.get('/dashboard')).status).toBe(200);

  await agent.post('/api/logout');
  expect((await agent.get('/dashboard')).status).toBe(302);
  expect((await agent.get('/api/me')).status).toBe(401);

  await agent.post('/api/login').send(credentials);
  expect((await agent.get('/dashboard')).status).toBe(200);
});
