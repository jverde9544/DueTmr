const createFakeUserRepository = require('./fakeUserRepository');
const { createAuthService, LOGIN_ERROR } = require('../src/services/authService');

let repository;
let service;

beforeEach(() => {
  repository = createFakeUserRepository();
  service = createAuthService(repository, { saltRounds: 4 }); // low cost = fast tests
});

describe('register', () => {
  test('creates an account and stores a hash, not the password', async () => {
    const user = await service.register('Student@Example.com', 'secret123');
    expect(user.email).toBe('student@example.com');
    expect(repository.users[0].password_hash).not.toBe('secret123');
    expect(repository.users[0].password_hash).toMatch(/^\$2[aby]\$/);
  });

  test.each(['', 'not-an-email', 'a@b', 'two words@example.com'])(
    'rejects the invalid email "%s"',
    async (email) => {
      await expect(service.register(email, 'secret123')).rejects.toMatchObject({ status: 400 });
    }
  );

  test('rejects a password shorter than 8 characters', async () => {
    await expect(service.register('a@example.com', '1234567')).rejects.toMatchObject({
      status: 400,
      message: 'Password must be at least 8 characters.',
    });
  });

  test('accepts a password of exactly 8 characters', async () => {
    await expect(service.register('a@example.com', '12345678')).resolves.toBeDefined();
  });

  test('rejects a missing password', async () => {
    await expect(service.register('a@example.com', undefined)).rejects.toMatchObject({ status: 400 });
  });

  test('rejects a duplicate email, ignoring case', async () => {
    await service.register('a@example.com', 'secret123');
    await expect(service.register('A@Example.com', 'secret123')).rejects.toMatchObject({ status: 409 });
  });
});

describe('login', () => {
  beforeEach(() => service.register('a@example.com', 'secret123'));

  test('succeeds with the right email and password', async () => {
    const user = await service.login(' A@example.com ', 'secret123');
    expect(user.email).toBe('a@example.com');
  });

  test('wrong password and unknown email give the same error', async () => {
    const wrongPassword = await service.login('a@example.com', 'wrong-password').catch((e) => e);
    const unknownEmail = await service.login('nobody@example.com', 'secret123').catch((e) => e);

    expect(wrongPassword.status).toBe(401);
    expect(unknownEmail.status).toBe(401);
    expect(wrongPassword.message).toBe(LOGIN_ERROR);
    expect(unknownEmail.message).toBe(LOGIN_ERROR);
  });

  test('missing fields are rejected with the same error', async () => {
    await expect(service.login(undefined, undefined)).rejects.toMatchObject({ message: LOGIN_ERROR });
  });
});
