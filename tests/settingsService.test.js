const createFakeUserRepository = require('./fakeUserRepository');
const { createSettingsService } = require('../src/services/settingsService');

const validHours = { mon: 1, tue: 2.5, wed: 0, thu: 12, fri: 3, sat: 4, sun: 0 };

let service;
beforeEach(async () => {
  const repository = createFakeUserRepository();
  await repository.create('a@example.com', 'hash');
  service = createSettingsService(repository);
});

test('new users start with default hours', async () => {
  const hours = await service.getHours(1);
  expect(Object.keys(hours)).toHaveLength(7);
});

test('saves valid hours, including the limits 0 and 12', async () => {
  await expect(service.updateHours(1, validHours)).resolves.toEqual(validHours);
  expect(await service.getHours(1)).toEqual(validHours);
});

test('ignores extra fields', async () => {
  const saved = await service.updateHours(1, { ...validHours, extra: 5 });
  expect(saved).not.toHaveProperty('extra');
});

test.each([
  ['above 12', { ...validHours, mon: 13 }],
  ['below 0', { ...validHours, mon: -1 }],
  ['not a number', { ...validHours, mon: '3' }],
  ['empty', { ...validHours, mon: null }],
  ['not a half hour step', { ...validHours, mon: 1.25 }],
  ['NaN', { ...validHours, mon: NaN }],
  ['a missing day', { mon: 1 }],
])('rejects hours that are %s', async (_label, hours) => {
  await expect(service.updateHours(1, hours)).rejects.toMatchObject({ status: 400 });
});

test('rejects a missing body', async () => {
  await expect(service.updateHours(1, undefined)).rejects.toMatchObject({ status: 400 });
});
