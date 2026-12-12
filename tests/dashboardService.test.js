const createFakeCourseRepository = require('./fakeCourseRepository');
const createFakeAssignmentRepository = require('./fakeAssignmentRepository');
const { createAssignmentService } = require('../src/services/assignmentService');

const NOW = new Date('2026-12-11T12:00:00.000Z');

let service;
let courseId;

const make = (title, dueAt, estHours = 4) => service.create(1, { title, courseId, dueAt, estHours });

beforeEach(async () => {
  const courseRepository = createFakeCourseRepository();
  courseId = (await courseRepository.create(1, 'Biology', '#00aa00')).id;
  await courseRepository.create(2, 'History', '#aa0000');
  service = createAssignmentService(createFakeAssignmentRepository(courseRepository), { now: () => NOW });
});

describe('dashboard lists', () => {
  test('open work is listed by due date, soonest first', async () => {
    await make('Later', '2026-12-30T00:00:00.000Z');
    await make('Soonest', '2026-12-12T00:00:00.000Z');
    await make('Middle', '2026-12-20T00:00:00.000Z');
    const { open } = await service.dashboard(1);
    expect(open.map((a) => a.title)).toEqual(['Soonest', 'Middle', 'Later']);
  });

  test('overdue work is highlighted and comes first', async () => {
    await make('Upcoming', '2026-12-15T00:00:00.000Z');
    await make('Late', '2026-12-01T00:00:00.000Z');
    const { open } = await service.dashboard(1);
    expect(open.map((a) => [a.title, a.overdue])).toEqual([['Late', true], ['Upcoming', false]]);
  });

  test('something due right now or later today is not overdue yet', async () => {
    await make('Tonight', '2026-12-11T23:59:00.000Z');
    expect((await service.dashboard(1)).open[0].overdue).toBe(false);
  });

  test('a student only sees their own work', async () => {
    await make('Mine', '2026-12-15T00:00:00.000Z');
    const other = await service.dashboard(2);
    expect(other).toEqual({ open: [], completed: [] });
  });
});

describe('logging hours', () => {
  test('reduces the remaining estimate', async () => {
    const { id } = await make('Essay', '2026-12-20T00:00:00.000Z', 4);
    const updated = await service.logProgress(1, id, 1.5);
    expect(updated).toMatchObject({ doneHours: 1.5, remainingHours: 2.5, estHours: 4 });
  });

  test('hours add up across several entries', async () => {
    const { id } = await make('Essay', '2026-12-20T00:00:00.000Z', 4);
    await service.logProgress(1, id, 1);
    const updated = await service.logProgress(1, id, 0.5);
    expect(updated.remainingHours).toBe(2.5);
  });

  test('remaining never goes below zero', async () => {
    const { id } = await make('Essay', '2026-12-20T00:00:00.000Z', 2);
    const updated = await service.logProgress(1, id, 3);
    expect(updated.remainingHours).toBe(0);
  });

  test.each([0, -1, 25, 0.1, '2', null, undefined, NaN])('rejects the hours %p', async (hours) => {
    const { id } = await make('Essay', '2026-12-20T00:00:00.000Z');
    const error = await service.logProgress(1, id, hours).catch((e) => e);
    expect(error.status).toBe(400);
    expect(error.fields.hours).toMatch(/0\.25 to 24/);
    expect((await service.dashboard(1)).open[0].doneHours).toBe(0);
  });

  test('cannot log hours on a completed assignment', async () => {
    const { id } = await make('Essay', '2026-12-20T00:00:00.000Z');
    await service.complete(1, id);
    await expect(service.logProgress(1, id, 1)).rejects.toMatchObject({ status: 409 });
  });

  test('cannot log hours on another student\'s assignment', async () => {
    const { id } = await make('Essay', '2026-12-20T00:00:00.000Z');
    await expect(service.logProgress(2, id, 1)).rejects.toMatchObject({ status: 404 });
    expect((await service.dashboard(1)).open[0].doneHours).toBe(0);
  });

  test.each(['abc', '0', '-1'])('treats the id "%s" as not found', async (id) => {
    await expect(service.logProgress(1, id, 1)).rejects.toMatchObject({ status: 404 });
  });
});

describe('complete and reopen', () => {
  test('a completed assignment moves to the completed list', async () => {
    const { id } = await make('Essay', '2026-12-20T00:00:00.000Z');
    await make('Other', '2026-12-25T00:00:00.000Z');
    await service.complete(1, id);

    const { open, completed } = await service.dashboard(1);
    expect(open.map((a) => a.title)).toEqual(['Other']);
    expect(completed.map((a) => a.title)).toEqual(['Essay']);
    expect(completed[0].completedAt).toBeTruthy();
  });

  test('a completed assignment is never overdue', async () => {
    const { id } = await make('Late', '2026-12-01T00:00:00.000Z');
    await service.complete(1, id);
    expect((await service.dashboard(1)).completed[0].overdue).toBe(false);
  });

  test('reopening moves it back and keeps the hours already logged', async () => {
    const { id } = await make('Essay', '2026-12-20T00:00:00.000Z', 4);
    await service.logProgress(1, id, 1);
    await service.complete(1, id);
    await service.reopen(1, id);

    const { open, completed } = await service.dashboard(1);
    expect(completed).toEqual([]);
    expect(open[0]).toMatchObject({ title: 'Essay', doneHours: 1, remainingHours: 3, completedAt: null });
  });

  test('completing twice keeps the first completion time', async () => {
    const { id } = await make('Essay', '2026-12-20T00:00:00.000Z');
    const first = await service.complete(1, id);
    const second = await service.complete(1, id);
    expect(second.completedAt).toBe(first.completedAt);
  });

  test('cannot complete or reopen another student\'s assignment', async () => {
    const { id } = await make('Essay', '2026-12-20T00:00:00.000Z');
    await expect(service.complete(2, id)).rejects.toMatchObject({ status: 404 });
    await expect(service.reopen(2, id)).rejects.toMatchObject({ status: 404 });
  });
});
