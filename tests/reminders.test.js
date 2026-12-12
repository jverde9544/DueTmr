// Email reminders (DUET-8): service, mailer adapters and the protected route.
const request = require('supertest');
const createApp = require('../src/app');
const createFakeReminderRepository = require('./fakeReminderRepository');
const { createReminderService, buildEmail } = require('../src/services/reminderService');
const { createMailer, createConsoleMailer, createBrevoMailer } = require('../src/notifications/mailers');

const NOW = new Date('2026-12-11T12:00:00.000Z');
const HOUR = 60 * 60 * 1000;
const inHours = (h) => new Date(NOW.getTime() + h * HOUR).toISOString();

function row(id, dueInHours, extra = {}) {
  return {
    id, title: `Assignment ${id}`, dueAt: inHours(dueInHours), courseName: 'Biology',
    userId: 1, email: 'alice@example.com', timeZone: 'America/New_York',
    completed: false, remindersOn: true, reminderSentAt: null, ...extra,
  };
}

function recordingMailer() {
  const sent = [];
  return { sent, async send(email) { sent.push(email); } };
}

function setUp(rows, mailer = recordingMailer()) {
  const repository = createFakeReminderRepository(rows);
  const logger = { error: jest.fn() };
  const service = createReminderService(repository, mailer, {
    now: () => NOW, appUrl: 'https://duetmr.example.com/', logger,
  });
  return { repository, service, mailer, logger };
}

describe('which work gets a reminder', () => {
  test('open work due within 48 hours triggers a reminder', async () => {
    const { service, mailer } = setUp([row(1, 47)]);
    const summary = await service.sendDueReminders();
    expect(summary).toEqual({ checked: 1, emailsSent: 1, assignmentsReminded: 1, failures: 0 });
    expect(mailer.sent[0].to).toBe('alice@example.com');
  });

  test('the 48-hour edge is included; later work and past deadlines are not', async () => {
    const { service, mailer } = setUp([row(1, 48), row(2, 48.1), row(3, -1)]);
    await service.sendDueReminders();
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0].text).toContain('Assignment 1');
    expect(mailer.sent[0].text).not.toContain('Assignment 2');
    expect(mailer.sent[0].text).not.toContain('Assignment 3');
  });

  test('completed assignments never trigger reminders', async () => {
    const { service, mailer } = setUp([row(1, 10, { completed: true })]);
    expect((await service.sendDueReminders()).emailsSent).toBe(0);
    expect(mailer.sent).toEqual([]);
  });

  test('students who turned reminders off get nothing', async () => {
    const { service, mailer } = setUp([row(1, 10, { remindersOn: false })]);
    await service.sendDueReminders();
    expect(mailer.sent).toEqual([]);
  });

  test('each assignment is reminded about only once', async () => {
    const { service, mailer } = setUp([row(1, 10)]);
    await service.sendDueReminders();
    await service.sendDueReminders();
    expect(mailer.sent).toHaveLength(1);
  });
});

describe('grouping and content', () => {
  test('one email per student, listing all of their due work', async () => {
    const { service, mailer } = setUp([
      row(1, 5), row(2, 30),
      row(3, 12, { userId: 2, email: 'bob@example.com', timeZone: 'UTC' }),
    ]);
    const summary = await service.sendDueReminders();
    expect(summary).toMatchObject({ emailsSent: 2, assignmentsReminded: 3 });
    expect(mailer.sent.map((m) => m.to)).toEqual(['alice@example.com', 'bob@example.com']);
    expect(mailer.sent[0].subject).toBe('DueTmr: 2 assignments due in the next 48 hours');
    expect(mailer.sent[1].subject).toBe('DueTmr: "Assignment 3" is due soon');
  });

  test('due times are shown in the student\'s time zone, with links to the app', () => {
    const { text } = buildEmail([row(1, 5)], 'https://duetmr.example.com');
    expect(text).toContain('- Assignment 1 (Biology), due Fri, Dec 11, 12:00 PM EST');
    expect(text).toContain('https://duetmr.example.com/dashboard');
    expect(text).toContain('https://duetmr.example.com/setup');
  });

  test('a trailing slash on the app URL does not double up', async () => {
    const { service, mailer } = setUp([row(1, 5)]);
    await service.sendDueReminders();
    expect(mailer.sent[0].text).toContain('https://duetmr.example.com/dashboard');
    expect(mailer.sent[0].text).not.toContain('com//dashboard');
  });
});

describe('when sending fails', () => {
  test('the reminder is released for the next run and other students still get theirs', async () => {
    const sent = [];
    const mailer = {
      async send(email) {
        if (email.to === 'alice@example.com') throw new Error('provider down');
        sent.push(email);
      },
    };
    const { service, repository, logger } = setUp([
      row(1, 5), row(2, 6, { userId: 2, email: 'bob@example.com' }),
    ], mailer);

    const summary = await service.sendDueReminders();
    expect(summary).toMatchObject({ emailsSent: 1, failures: 1 });
    expect(sent.map((m) => m.to)).toEqual(['bob@example.com']);
    expect(repository.rows[0].reminderSentAt).toBeNull(); // Alice will be retried
    expect(repository.rows[1].reminderSentAt).not.toBeNull();
    expect(logger.error).toHaveBeenCalledWith('Reminder email failed', { error: 'provider down' });
  });

  test('work already claimed by another run is skipped', async () => {
    const { service, repository, mailer } = setUp([row(1, 5)]);
    repository.claim = async () => []; // another job got there first
    expect((await service.sendDueReminders()).emailsSent).toBe(0);
    expect(mailer.sent).toEqual([]);
  });
});

describe('mailer adapters', () => {
  test('without an API key the console mailer is used', () => {
    expect(createMailer({}).name).toBe('console');
  });

  test('with a Brevo key the Brevo mailer is used, and a sender is required', () => {
    expect(createMailer({ BREVO_API_KEY: 'k', MAIL_FROM: 'me@example.com' }).name).toBe('brevo');
    expect(() => createMailer({ BREVO_API_KEY: 'k' })).toThrow(/MAIL_FROM/);
  });

  test('the console mailer logs instead of sending', async () => {
    const log = jest.fn();
    await createConsoleMailer(log).send({ to: 'a@example.com', subject: 'Hi', text: 'Body' });
    expect(log).toHaveBeenCalledWith(expect.stringContaining('to=a@example.com subject="Hi"'));
  });

  test('the Brevo mailer sends the provider\'s request format', async () => {
    const fetchImpl = jest.fn().mockResolvedValue({ ok: true });
    const mailer = createBrevoMailer({ apiKey: 'secret-key', from: 'me@example.com', fetchImpl });
    await mailer.send({ to: 'a@example.com', subject: 'Hi', text: 'Body' });

    const [url, options] = fetchImpl.mock.calls[0];
    expect(url).toBe('https://api.brevo.com/v3/smtp/email');
    expect(options.headers['api-key']).toBe('secret-key');
    expect(JSON.parse(options.body)).toEqual({
      sender: { name: 'DueTmr', email: 'me@example.com' },
      to: [{ email: 'a@example.com' }],
      subject: 'Hi',
      textContent: 'Body',
    });
  });

  test('a Brevo error is reported without the API key', async () => {
    const fetchImpl = jest.fn().mockResolvedValue({ ok: false, status: 400, text: async () => 'sender not verified' });
    const mailer = createBrevoMailer({ apiKey: 'secret-key', from: 'me@example.com', fetchImpl });
    const error = await mailer.send({ to: 'a@example.com', subject: 'Hi', text: 'Body' }).catch((e) => e);
    expect(error.message).toBe('Brevo rejected the email (HTTP 400): sender not verified');
    expect(error.message).not.toContain('secret-key');
  });
});

describe('POST /internal/reminders', () => {
  function buildApp(cronSecret) {
    const mailer = recordingMailer();
    const app = createApp({ query: async () => {} }, {
      reminderRepository: createFakeReminderRepository([row(1, 5)]),
      mailer, cronSecret, now: () => NOW,
    });
    return { app, mailer };
  }

  test('runs the job with the right secret', async () => {
    const { app, mailer } = buildApp('s3cret-value');
    const response = await request(app).post('/internal/reminders').set('Authorization', 'Bearer s3cret-value');
    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ emailsSent: 1, assignmentsReminded: 1 });
    expect(mailer.sent).toHaveLength(1);
  });

  test.each([
    ['no header', undefined],
    ['a wrong secret', 'Bearer wrong'],
    ['the secret without "Bearer"', 's3cret-value'],
    ['an empty token', 'Bearer '],
  ])('refuses %s', async (_label, header) => {
    const { app, mailer } = buildApp('s3cret-value');
    let call = request(app).post('/internal/reminders');
    if (header !== undefined) call = call.set('Authorization', header);
    expect((await call).status).toBe(401);
    expect(mailer.sent).toEqual([]);
  });

  test('is switched off when no secret is configured', async () => {
    const { app } = buildApp(undefined);
    const response = await request(app).post('/internal/reminders').set('Authorization', 'Bearer anything');
    expect(response.status).toBe(503);
  });
});
