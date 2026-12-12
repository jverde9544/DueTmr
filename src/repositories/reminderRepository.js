// REPOSITORY PATTERN (reminders, DUET-8)
// The SQL behind deadline reminder emails. Unlike the other repositories,
// this one works across all users, because the reminder job runs for
// everyone at once and is not tied to a logged-in student.

function createReminderRepository(db) {
  return {
    // Open assignments due in (from, to] that have not had a reminder, for
    // students who have reminders turned on. Completed work is never listed.
    async listDue(from, to) {
      const result = await db.query(
        `SELECT a.id,
                a.title,
                a.due_at       AS "dueAt",
                c.name         AS "courseName",
                u.id           AS "userId",
                u.email,
                u.time_zone    AS "timeZone"
         FROM assignments a
         JOIN courses c ON c.id = a.course_id
         JOIN users u   ON u.id = c.user_id
         WHERE a.completed_at IS NULL
           AND a.reminder_sent_at IS NULL
           AND u.reminders_on
           AND a.due_at > $1 AND a.due_at <= $2
         ORDER BY u.id, a.due_at, a.id`,
        [from, to]
      );
      return result.rows;
    },

    // Marks reminders as sent BEFORE the email goes out, and returns only the
    // ids this call actually claimed. If two reminder jobs ever run at the
    // same time, each assignment is claimed by only one of them, so nobody
    // gets the same reminder twice.
    async claim(ids) {
      if (ids.length === 0) return [];
      const result = await db.query(
        `UPDATE assignments SET reminder_sent_at = NOW()
         WHERE id = ANY($1::int[]) AND reminder_sent_at IS NULL
         RETURNING id`,
        [ids]
      );
      return result.rows.map((row) => row.id);
    },

    // Gives claimed reminders back if the email could not be sent, so the
    // next run tries again.
    async release(ids) {
      if (ids.length === 0) return;
      await db.query('UPDATE assignments SET reminder_sent_at = NULL WHERE id = ANY($1::int[])', [ids]);
    },
  };
}

module.exports = createReminderRepository;
