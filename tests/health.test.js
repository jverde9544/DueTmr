const request = require('supertest');
const createApp = require('../src/app');

test('reports ok when the database responds', async () => {
  const db = { query: async () => {} };
  const response = await request(createApp(db)).get('/health');
  expect(response.status).toBe(200);
  expect(response.body.database).toBe('connected');
});

test('reports 503 when the database is down', async () => {
  jest.spyOn(console, 'error').mockImplementation(() => {});
  const db = { query: async () => { throw new Error('down'); } };
  const response = await request(createApp(db)).get('/health');
  expect(response.status).toBe(503);
});