// SERVICE LAYER (reminders, DUET-8)
//
// Sends one email per student listing their open work due within the next
// 48 hours. Each assignment is reminded about once: the repository records
// when its reminder was sent, and only clears that when the due date changes.
//
// The job is started by POST /internal/reminders, which a scheduled GitHub
// Actions workflow calls every hour (see .github/workflows/scheduled.yml).
// A timer inside the server would not work on the free hosting plan, because
// the server sleeps when nobody is using it.

const defaultLogger = require('../logger');

const REMINDER_WINDOW_HOURS = 48;
const HOUR = 60 * 60 * 1000;

function formatDue(dueAt, timeZone) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone, weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
    timeZoneName: 'short',
  }).format(new Date(dueAt));
}

function buildEmail(assignments, appUrl) {
  const count = assignments.length;
  const subject = count === 1
    ? `DueTmr: "${assignments[0].title}" is due soon`
    : `DueTmr: ${count} assignments due in the next 48 hours`;
  const lines = assignments.map((a) => `- ${a.title} (${a.courseName}), due ${formatDue(a.dueAt, a.timeZone)}`);
  const text = [
    'Hi,',
    '',
    `This is a reminder that the following ${count === 1 ? 'assignment is' : 'assignments are'} due within 48 hours:`,
    '',
    ...lines,
    '',
    `See your plan: ${appUrl}/dashboard`,
    '',
    `You can turn these reminders off at any time on the setup page: ${appUrl}/setup`,
  ].join('\n');
  return { subject, text };
}

// Groups rows by student so each student gets one email.
function groupByUser(rows) {
  const byUser = new Map();
  for (const row of rows) {
    if (!byUser.has(row.userId)) byUser.set(row.userId, { email: row.email, assignments: [] });
    byUser.get(row.userId).assignments.push(row);
  }
  return [...byUser.values()];
}

function createReminderService(reminderRepository, mailer, {
  now = () => new Date(),
  appUrl,
  logger = defaultLogger,
} = {}) {
  appUrl = (appUrl || 'http://localhost:3000').replace(/\/$/, '');
  return {
    // Returns a summary for the logs and the workflow:
    // { checked, emailsSent, assignmentsReminded, failures }
    async sendDueReminders() {
      const from = now();
      const to = new Date(from.getTime() + REMINDER_WINDOW_HOURS * HOUR);
      const rows = await reminderRepository.listDue(from.toISOString(), to.toISOString());
      const summary = { checked: rows.length, emailsSent: 0, assignmentsReminded: 0, failures: 0 };

      // Students are handled one at a time, so one failed email does not stop
      // the others.
      for (const student of groupByUser(rows)) {
        const claimed = new Set(await reminderRepository.claim(student.assignments.map((a) => a.id)));
        const toSend = student.assignments.filter((a) => claimed.has(a.id));
        if (toSend.length === 0) continue;

        try {
          await mailer.send({ to: student.email, ...buildEmail(toSend, appUrl) });
          summary.emailsSent += 1;
          summary.assignmentsReminded += toSend.length;
        } catch (error) {
          summary.failures += 1;
          logger.error('Reminder email failed', { error: error.message });
          await reminderRepository.release(toSend.map((a) => a.id));
        }
      }
      return summary;
    },
  };
}

module.exports = { createReminderService, buildEmail, REMINDER_WINDOW_HOURS };
