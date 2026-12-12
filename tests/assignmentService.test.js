const createFakeCourseRepository = require('./fakeCourseRepository');
const createFakeAssignmentRepository = require('./fakeAssignmentRepository');
const { createAssignmentService } = require('../src/services/assignmentService');

let service;
let biology; // a course owned by user 1

const valid = () => ({
  title: 'Lab report',
  courseId: biology.id,
  dueAt: '2026-12-20T17:00:00.000Z',
  estHours: 3,
});

// Runs a create that should fail and returns the per-field messages.
async function fieldErrors(overrides) {
  const error = await service.create(1, { ...valid(), ...overrides }).catch((e) => e);
  expect(error.status).toBe(400);
  return error.fields;
}

beforeEach(async () => {
  const courseRepository = createFakeCourseRepository();
  biology = await courseRepository.create(1, 'Biology', '#00aa00');
  await courseRepository.create(2, 'History', '#aa0000'); // belongs to user 2
  service = createAssignmentService(createFakeAssignmentRepository(courseRepository));
});

describe('create: success', () => {
  test('creates an assignment with the required fields; weight is optional', async () => {
    const created = await service.create(1, valid());
    expect(created).toMatchObject({ title: 'Lab report', estHours: 3, courseName: 'Biology', weight: null });
  });

  test('trims the title and saves a grade weight', async () => {
    const created = await service.create(1, { ...valid(), title: '  Essay  ', weight: 15.5 });
    expect(created).toMatchObject({ title: 'Essay', weight: 15.5 });
  });

  test('accepts the course id as text, like a form sends it', async () => {
    await expect(service.create(1, { ...valid(), courseId: String(biology.id) })).resolves.toBeDefined();
  });

  test.each([null, undefined, ''])('treats an empty weight (%p) as not set', async (weight) => {
    expect((await service.create(1, { ...valid(), weight })).weight).toBeNull();
  });

  test('accepts the limits: weight 0 and 100, hours 0.25 and 200', async () => {
    await expect(service.create(1, { ...valid(), weight: 0, estHours: 0.25 })).resolves.toBeDefined();
    await expect(service.create(1, { ...valid(), weight: 100, estHours: 200 })).resolves.toBeDefined();
  });

  test('accepts a due date in the past', async () => {
    await expect(service.create(1, { ...valid(), dueAt: '2020-01-01T00:00:00.000Z' })).resolves.toBeDefined();
  });
});

describe('create: messages beside each field', () => {
  test('a missing title', async () => {
    expect((await fieldErrors({ title: '   ' })).title).toBe('Title is required.');
  });

  test('a title over 100 characters', async () => {
    expect((await fieldErrors({ title: 'x'.repeat(101) })).title).toMatch(/100/);
  });

  test.each([undefined, '', 'abc', 0, -4, 1.5])('an invalid course %p', async (courseId) => {
    expect((await fieldErrors({ courseId })).courseId).toBeDefined();
  });

  test('a missing due date', async () => {
    expect((await fieldErrors({ dueAt: null })).dueAt).toBe('Due date is required.');
  });

  test.each(['not a date', '1999-01-01', '2101-01-01'])('an invalid due date %p', async (dueAt) => {
    expect((await fieldErrors({ dueAt })).dueAt).toMatch(/valid due date/);
  });

  test('missing estimated hours', async () => {
    expect((await fieldErrors({ estHours: null })).estHours).toMatch(/required/);
  });

  test.each([0, -1, 201, 1.1, '3', NaN])('invalid estimated hours %p', async (estHours) => {
    expect((await fieldErrors({ estHours })).estHours).toMatch(/0\.25 to 200/);
  });

  test.each([-1, 101, '10', NaN])('invalid grade weight %p', async (weight) => {
    expect((await fieldErrors({ weight })).weight).toMatch(/0 to 100/);
  });

  test('every problem is reported at once', async () => {
    const error = await service.create(1, {}).catch((e) => e);
    expect(Object.keys(error.fields).sort()).toEqual(['courseId', 'dueAt', 'estHours', 'title']);
  });

  test('a missing body is reported, not a crash', async () => {
    await expect(service.create(1, undefined)).rejects.toMatchObject({ status: 400 });
  });
});

describe('ownership', () => {
  test('cannot add an assignment to another student\'s course', async () => {
    const error = await service.create(2, valid()).catch((e) => e);
    expect(error.status).toBe(400);
    expect(error.fields.courseId).toBeDefined();
  });

  test('cannot see, edit or delete another student\'s assignment', async () => {
    const { id } = await service.create(1, valid());
    expect(await service.list(2)).toEqual([]);
    await expect(service.update(2, id, valid())).rejects.toMatchObject({ status: 404 });
    await expect(service.remove(2, id)).rejects.toMatchObject({ status: 404 });
    expect(await service.list(1)).toHaveLength(1);
  });

  test('cannot move an assignment into another student\'s course', async () => {
    const { id } = await service.create(1, valid());
    const error = await service.update(1, id, { ...valid(), courseId: 2 }).catch((e) => e);
    expect(error.fields.courseId).toBeDefined();
  });
});

describe('edit, delete and list', () => {
  test('edits an assignment', async () => {
    const { id } = await service.create(1, valid());
    const updated = await service.update(1, id, { ...valid(), title: 'Final report', estHours: 5 });
    expect(updated).toMatchObject({ title: 'Final report', estHours: 5 });
  });

  test('edit still validates', async () => {
    const { id } = await service.create(1, valid());
    await expect(service.update(1, id, { ...valid(), title: '' })).rejects.toMatchObject({ status: 400 });
  });

  test('deletes an assignment', async () => {
    const { id } = await service.create(1, valid());
    await service.remove(1, id);
    expect(await service.list(1)).toEqual([]);
  });

  test.each(['abc', '0', '-1', '99999999999'])('treats the id "%s" as not found', async (id) => {
    await expect(service.remove(1, id)).rejects.toMatchObject({ status: 404 });
    await expect(service.update(1, id, valid())).rejects.toMatchObject({ status: 404 });
  });

  test('lists the soonest due first', async () => {
    await service.create(1, { ...valid(), title: 'Later', dueAt: '2026-12-30T00:00:00.000Z' });
    await service.create(1, { ...valid(), title: 'Sooner', dueAt: '2026-12-15T00:00:00.000Z' });
    expect((await service.list(1)).map((a) => a.title)).toEqual(['Sooner', 'Later']);
  });
});
