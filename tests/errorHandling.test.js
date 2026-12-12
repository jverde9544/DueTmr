// Error handling and logging (DUET-10): friendly messages for people, full
// details (never shown to them) in the logs.
const request = require('supertest');
const express = require('express');
const createApp = require('../src/app');
const logger = require('../src/logger');
const handle = require('../src/routes/handle');
const requestId = require('../src/middleware/requestId');
const { notFound, errorHandler } = require('../src/middleware/errorHandlers');

let lines;
beforeEach(() => {
  lines = [];
  logger.setOutput((line) => lines.push(JSON.parse(line)));
});
afterAll(() => logger.setOutput((line, level) => (level === 'error' ? console.error(line) : console.log(line))));

const app = createApp({ query: async () => {} });

describe('bad requests', () => {
  test('a body that is not valid JSON gets a clear 400, not a stack trace', async () => {
    const response = await request(app).post('/api/login').set('Content-Type', 'application/json').send('{bad');
    expect(response.status).toBe(400);
    expect(response.body).toEqual({ error: 'The request body is not valid JSON.', requestId: expect.any(String) });
    expect(response.text).not.toMatch(/SyntaxError|at JSON\.parse/);
    expect(lines[0]).toMatchObject({ level: 'warn', message: 'Bad request', path: '/api/login' });
  });

  test('an oversized body is refused', async () => {
    const response = await request(app).post('/api/login').send({ email: 'a@example.com', password: 'x'.repeat(30000) });
    expect(response.status).toBe(413);
    expect(response.body.error).toBe('The request could not be processed.');
  });
});

describe('unknown addresses', () => {
  test('unknown API routes return JSON 404', async () => {
    const response = await request(app).get('/api/nothing-here');
    expect(response.status).toBe(404);
    expect(response.body).toEqual({ error: 'Not found.' });
  });

  test('unknown pages return the friendly 404 page', async () => {
    const response = await request(app).get('/no-such-page').set('Accept', 'text/html');
    expect(response.status).toBe(404);
    expect(response.text).toContain('Page not found');
  });
});

describe('server errors', () => {
  function brokenApp(path) {
    const broken = express();
    broken.use(requestId);
    broken.get('/api/broken', handle(async () => { throw new Error('database exploded'); }));
    broken.get('/page', () => { throw new Error('template exploded'); });
    broken.use(notFound);
    broken.use(errorHandler);
    return request(broken).get(path);
  }

  test('a failing API call gets a friendly message and a request id; details are logged', async () => {
    const response = await brokenApp('/api/broken');
    expect(response.status).toBe(500);
    expect(response.body).toEqual({ error: 'Something went wrong. Please try again.', requestId: response.headers['x-request-id'] });
    expect(response.text).not.toContain('database exploded');
    expect(lines[0]).toMatchObject({
      level: 'error', message: 'Unexpected error', requestId: response.headers['x-request-id'],
      method: 'GET', path: '/api/broken', error: { message: 'database exploded' },
    });
    expect(lines[0].error.stack).toContain('database exploded');
  });

  test('a failing page shows the friendly error page', async () => {
    const response = await brokenApp('/page').set('Accept', 'text/html');
    expect(response.status).toBe(500);
    expect(response.text).toContain('Something went wrong');
    expect(response.text).not.toContain('template exploded');
    expect(lines[0]).toMatchObject({ level: 'error', path: '/page' });
  });

  test('every response carries a unique request id', async () => {
    const a = await request(app).get('/api/nothing');
    const b = await request(app).get('/api/nothing');
    expect(a.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/);
    expect(a.headers['x-request-id']).not.toBe(b.headers['x-request-id']);
  });
});

describe('logger', () => {
  test('writes one JSON line with time, level, message and details', () => {
    logger.info('Hello', { user: 3 });
    expect(lines[0]).toEqual({ time: expect.any(String), level: 'info', message: 'Hello', user: 3 });
  });

  test('turns Error objects into readable fields', () => {
    logger.error('Oops', { error: new TypeError('bad thing') });
    expect(lines[0].error).toMatchObject({ name: 'TypeError', message: 'bad thing' });
  });
});

describe('health check', () => {
  test('reports the deployed commit and uptime', async () => {
    process.env.RENDER_GIT_COMMIT = 'abcdef1234567890';
    const response = await request(app).get('/health');
    delete process.env.RENDER_GIT_COMMIT;
    expect(response.body).toMatchObject({ status: 'ok', commit: 'abcdef1', uptimeSeconds: expect.any(Number) });
  });
});
