// Integration tests for the repositories: the real SQL against real PostgreSQL.
// The unit tests use fakes that imitate these; these tests check the real thing.
const { createTestDatabase, describeWithDatabase } = require('./testDatabase');
const createUserRepository = require('../../src/repositories/userRepository');
const createCourseRepository = require('../../src/repositories/courseRepository');
const createAssignmentRepository = require('../../src/repositories/assignmentRepository');
const createReminderRepository = require('../../src/repositories/reminderRepository');
const { DUPLICATE_COURSE } = require('../../src/errors');

describeWithDatabase('repositories against PostgreSQL', () => {
  const database = createTestDatabase('repos');
  let users;
  let courses;
  let assignments;
  let reminders;
  let alice;
  let bob;

  beforeAll(async () => {
    await database.setUp();
    users = createUserRepository(database.pool);
    courses = createCourseRepository(database.pool);
    assignments = createAssignmentRepository(database.pool);
    reminders = createReminderRepository(database.pool);
  });

  beforeEach(async () => {
    await database.clear();
    alice = await users.create('alice@example.com', 'hash-a');
    bob = await users.create('bob@example.com', 'hash-b');
  });

  afterAll(() => database.tearDown());

  const hoursFromNow = (h) => new Date(Date.now() + h * 3600 * 1000).toISOString();
  const newAssignment = (courseId, extra = {}) => ({
    courseId, title: 'Lab report', dueAt: hoursFromNow(24), estHours: 4, weight: null, ...extra,
  });

  describe('users', () => {
    test('a duplicate email returns null instead of throwing', async () => {
      expect(await users.create('alice@example.com', 'x')).toBeNull();
    });

    test('finds users by email and id without leaking the hash by id', async () => {
      expect(await users.findByEmail('alice@example.com')).toMatchObject({ id: alice.id, password_hash: 'hash-a' });
      expect(await users.findById(alice.id)).toEqual({ id: alice.id, email: 'alice@example.com' });
      expect(await users.findByEmail('nobody@example.com')).toBeNull();
    });

    test('study hours have defaults and can be saved', async () => {
      expect(await users.getStudyHours(alice.id)).toMatchObject({ mon: 2, sat: 0 });
      const hours = { mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6, sun: 0.5 };
      expect(await users.updateStudyHours(alice.id, hours)).toEqual(hours);
    });

    test('preferences have defaults, and a partial update keeps the rest', async () => {
      expect(await users.getPreferences(alice.id)).toEqual({ rankingMethod: 'deadline', timeZone: 'UTC', remindersOn: true });
      await users.updatePreferences(alice.id, { remindersOn: false });
      expect(await users.updatePreferences(alice.id, { rankingMethod: 'balanced' }))
        .toEqual({ rankingMethod: 'balanced', timeZone: 'UTC', remindersOn: false });
      expect(await users.getPreferences(bob.id)).toMatchObject({ rankingMethod: 'deadline', remindersOn: true });
    });
  });

  describe('courses', () => {
    test('names are unique per student, ignoring case', async () => {
      await courses.create(alice.id, 'Biology', '#000000');
      await expect(courses.create(alice.id, 'BIOLOGY', '#000000')).rejects.toMatchObject({ code: DUPLICATE_COURSE });
      await expect(courses.create(bob.id, 'Biology', '#000000')).resolves.toMatchObject({ name: 'Biology' });
    });

    test('a student cannot change or delete another student\'s course', async () => {
      const course = await courses.create(alice.id, 'Biology', '#000000');
      expect(await courses.update(bob.id, course.id, 'Hacked', '#ffffff')).toBeNull();
      expect(await courses.remove(bob.id, course.id)).toBe(false);
      expect(await courses.listByUser(alice.id)).toEqual([{ id: course.id, name: 'Biology', color: '#000000' }]);
    });

    test('deleting a course deletes its assignments', async () => {
      const course = await courses.create(alice.id, 'Biology', '#000000');
      await assignments.create(alice.id, newAssignment(course.id));
      await courses.remove(alice.id, course.id);
      expect(await assignments.listByUser(alice.id)).toEqual([]);
    });
  });

  describe('assignments', () => {
    let course;
    beforeEach(async () => { course = await courses.create(alice.id, 'Biology', '#00aa00'); });

    test('create returns the full view with course details', async () => {
      const created = await assignments.create(alice.id, newAssignment(course.id, { weight: 20 }));
      expect(created).toMatchObject({
        courseId: course.id, courseName: 'Biology', courseColor: '#00aa00',
        title: 'Lab report', estHours: 4, doneHours: 0, weight: 20, completedAt: null,
      });
    });

    test('cannot be created in, moved to or read from another student\'s course', async () => {
      const bobCourse = await courses.create(bob.id, 'History', '#000000');
      expect(await assignments.create(alice.id, newAssignment(bobCourse.id))).toBeNull();
      const mine = await assignments.create(alice.id, newAssignment(course.id));
      expect(await assignments.update(alice.id, mine.id, newAssignment(bobCourse.id))).toBeNull();
      expect(await assignments.findById(bob.id, mine.id)).toBeNull();
      expect(await assignments.update(bob.id, mine.id, newAssignment(bobCourse.id))).toBeNull();
      expect(await assignments.remove(bob.id, mine.id)).toBe(false);
    });

    test('progress adds up and is refused once complete', async () => {
      const a = await assignments.create(alice.id, newAssignment(course.id));
      await assignments.addProgress(alice.id, a.id, 1.5);
      expect((await assignments.addProgress(alice.id, a.id, 1)).doneHours).toBe(2.5);
      await assignments.setCompleted(alice.id, a.id, true);
      expect(await assignments.addProgress(alice.id, a.id, 1)).toBeNull();
    });

    test('completing twice keeps the first time; reopening clears it', async () => {
      const a = await assignments.create(alice.id, newAssignment(course.id));
      const first = (await assignments.setCompleted(alice.id, a.id, true)).completedAt;
      const second = (await assignments.setCompleted(alice.id, a.id, true)).completedAt;
      expect(second).toEqual(first);
      expect((await assignments.setCompleted(alice.id, a.id, false)).completedAt).toBeNull();
    });

    test('lists by due date', async () => {
      await assignments.create(alice.id, newAssignment(course.id, { title: 'Later', dueAt: hoursFromNow(72) }));
      await assignments.create(alice.id, newAssignment(course.id, { title: 'Sooner', dueAt: hoursFromNow(5) }));
      expect((await assignments.listByUser(alice.id)).map((a) => a.title)).toEqual(['Sooner', 'Later']);
    });

    test('the database rejects impossible values even if validation were skipped', async () => {
      await expect(assignments.create(alice.id, newAssignment(course.id, { estHours: 0 }))).rejects.toThrow();
      await expect(assignments.create(alice.id, newAssignment(course.id, { weight: 150 }))).rejects.toThrow();
    });
  });

  describe('reminders', () => {
    let course;
    const window = () => [new Date().toISOString(), hoursFromNow(48)];

    beforeEach(async () => {
      course = await courses.create(alice.id, 'Biology', '#00aa00');
      await users.updatePreferences(alice.id, { timeZone: 'America/New_York' });
    });

    test('lists open work due within the window with the student\'s details', async () => {
      const due = await assignments.create(alice.id, newAssignment(course.id, { title: 'Soon', dueAt: hoursFromNow(10) }));
      await assignments.create(alice.id, newAssignment(course.id, { title: 'Too late', dueAt: hoursFromNow(60) }));
      await assignments.create(alice.id, newAssignment(course.id, { title: 'Past', dueAt: hoursFromNow(-2) }));
      const done = await assignments.create(alice.id, newAssignment(course.id, { title: 'Done', dueAt: hoursFromNow(5) }));
      await assignments.setCompleted(alice.id, done.id, true);

      expect(await reminders.listDue(...window())).toEqual([{
        id: due.id, title: 'Soon', dueAt: expect.any(Date), courseName: 'Biology',
        userId: alice.id, email: 'alice@example.com', timeZone: 'America/New_York',
      }]);
    });

    test('students who turned reminders off are left out', async () => {
      await assignments.create(alice.id, newAssignment(course.id, { dueAt: hoursFromNow(10) }));
      await users.updatePreferences(alice.id, { remindersOn: false });
      expect(await reminders.listDue(...window())).toEqual([]);
    });

    test('a reminder can be claimed once, and a released one comes back', async () => {
      const a = await assignments.create(alice.id, newAssignment(course.id, { dueAt: hoursFromNow(10) }));
      expect(await reminders.claim([a.id])).toEqual([a.id]);
      expect(await reminders.claim([a.id])).toEqual([]);
      expect(await reminders.listDue(...window())).toEqual([]);
      await reminders.release([a.id]);
      expect(await reminders.listDue(...window())).toHaveLength(1);
      expect(await reminders.claim([])).toEqual([]);
    });

    test('moving the due date resets the reminder; other edits do not', async () => {
      const a = await assignments.create(alice.id, newAssignment(course.id, { dueAt: hoursFromNow(10) }));
      await reminders.claim([a.id]);

      await assignments.update(alice.id, a.id, newAssignment(course.id, { title: 'Renamed', dueAt: a.dueAt.toISOString() }));
      expect(await reminders.listDue(...window())).toEqual([]);

      await assignments.update(alice.id, a.id, newAssignment(course.id, { dueAt: hoursFromNow(20) }));
      expect(await reminders.listDue(...window())).toHaveLength(1);
    });
  });
});
