const createFakeCourseRepository = require('./fakeCourseRepository');
const { createCourseService } = require('../src/services/courseService');

let service;
beforeEach(() => {
  service = createCourseService(createFakeCourseRepository());
});

describe('create', () => {
  test('creates a course with a trimmed name and the default color', async () => {
    const course = await service.create(1, { name: '  Biology 101 ' });
    expect(course).toMatchObject({ name: 'Biology 101', color: '#2457d6' });
  });

  test('keeps a valid color, lowercased', async () => {
    const course = await service.create(1, { name: 'Math', color: '#FF0000' });
    expect(course.color).toBe('#ff0000');
  });

  test.each([undefined, '', '   ', 42])('rejects the missing name %p', async (name) => {
    await expect(service.create(1, { name })).rejects.toMatchObject({
      status: 400,
      message: 'Course name is required.',
    });
  });

  test('rejects a name over 60 characters', async () => {
    await expect(service.create(1, { name: 'x'.repeat(61) })).rejects.toMatchObject({ status: 400 });
  });

  test('rejects an invalid color', async () => {
    await expect(service.create(1, { name: 'Math', color: 'red' })).rejects.toMatchObject({
      status: 400,
      message: 'Pick a valid color.',
    });
  });

  test('rejects a duplicate name, ignoring case', async () => {
    await service.create(1, { name: 'Math' });
    await expect(service.create(1, { name: 'MATH' })).rejects.toMatchObject({ status: 409 });
  });

  test('two students can use the same course name', async () => {
    await service.create(1, { name: 'Math' });
    await expect(service.create(2, { name: 'Math' })).resolves.toBeDefined();
  });
});

describe('update and remove', () => {
  test('edits a course', async () => {
    const { id } = await service.create(1, { name: 'Math' });
    const updated = await service.update(1, id, { name: 'Calculus' });
    expect(updated.name).toBe('Calculus');
    expect(await service.list(1)).toHaveLength(1);
  });

  test('renaming to another of your course names is rejected', async () => {
    await service.create(1, { name: 'Math' });
    const { id } = await service.create(1, { name: 'Art' });
    await expect(service.update(1, id, { name: 'math' })).rejects.toMatchObject({ status: 409 });
  });

  test('deletes a course', async () => {
    const { id } = await service.create(1, { name: 'Math' });
    await service.remove(1, id);
    expect(await service.list(1)).toEqual([]);
  });

  test('a student cannot edit or delete another student\'s course', async () => {
    const { id } = await service.create(1, { name: 'Math' });
    await expect(service.update(2, id, { name: 'Hacked' })).rejects.toMatchObject({ status: 404 });
    await expect(service.remove(2, id)).rejects.toMatchObject({ status: 404 });
    expect((await service.list(1))[0].name).toBe('Math');
  });

  test.each(['abc', '0', '-1', '1.5', '99999999999'])('treats the id "%s" as not found', async (id) => {
    await expect(service.remove(1, id)).rejects.toMatchObject({ status: 404 });
  });
});
