// WEEKLY STUDY PLAN (DUET-6) and the shortfalls behind overload warnings (DUET-7).
//
// buildPlan() is a pure function: it gets everything it needs as arguments
// and returns a new object. It never touches the database or the clock, which
// makes it easy to unit test with exact dates.
//
// How it works
// 1. Make a list of calendar days in the student's time zone, starting today.
//    Each day's capacity is the hours the student said they can study on that
//    weekday. The list runs at least 7 days, and further if something is due
//    later, so work due next month can still be checked for fit.
// 2. Walk the days in order. On each day, give the free hours to the open
//    assignments with the EARLIEST due date first (earliest-deadline-first),
//    skipping any assignment whose due date has already passed that day.
// 3. Whatever could not be placed before its due date is a shortfall.
//
// Why earliest-deadline-first? With fixed hours per day and a deadline per
// job, filling each day with the work that is due soonest is a classic result
// in scheduling: if ANY schedule fits all the work before its deadlines, this
// one does. So a shortfall here means the work genuinely does not fit, not
// that the planner was clumsy. (The ranking from DUET-5 still decides the
// order the student sees on the dashboard and within each day.)
//
// Hours are handled as whole quarter hours (integers) so that adding many
// 0.25 h pieces never produces floating-point leftovers like 0.30000000004.

const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const PLAN_DAYS = 7;
const MAX_HORIZON_DAYS = 366;
const QUARTERS_PER_HOUR = 4;

const toQuarters = (hours) => Math.round(hours * QUARTERS_PER_HOUR);
const toHours = (quarters) => quarters / QUARTERS_PER_HOUR;

// "2026-12-11" for the calendar day that `date` falls on in `timeZone`.
// en-CA formats dates as YYYY-MM-DD.
function localDate(date, timeZone) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(date));
}

// Adds whole days to a "YYYY-MM-DD" string. Done in UTC on purpose: a
// calendar date has no time of day, so daylight saving time cannot shift it.
function addDays(isoDate, count) {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + count);
  return date.toISOString().slice(0, 10);
}

function weekdayKey(isoDate) {
  return DAY_KEYS[new Date(`${isoDate}T00:00:00Z`).getUTCDay()];
}

function daysBetween(fromIso, toIso) {
  return Math.round((new Date(`${toIso}T00:00:00Z`) - new Date(`${fromIso}T00:00:00Z`)) / 86400000);
}

/**
 * @param {object}   input
 * @param {object[]} input.assignments  Open assignments, in the order the
 *   student sees them (ranked). Each needs id, title, dueAt, remainingHours,
 *   courseName and courseColor.
 * @param {object}   input.studyHours   Hours per weekday: { mon: 2, ... }.
 * @param {Date}     input.now
 * @param {string}   input.timeZone     IANA name, e.g. "America/New_York".
 * @returns {{ days: object[], shortfalls: object[] }}
 *   days: the next 7 days, each { date, weekday, availableHours,
 *     plannedHours, items: [{ assignmentId, title, courseName, courseColor, hours }] }
 *   shortfalls: open work that cannot all fit before its due date, each
 *     { assignmentId, title, dueAt, remainingHours, shortHours, overdue }
 */
function buildPlan({ assignments, studyHours, now, timeZone }) {
  const today = localDate(now, timeZone);

  // Work that still needs hours, with the last calendar day it may use.
  const jobs = assignments
    .map((assignment, order) => ({
      assignment,
      order, // position in the ranked list, used to sort items within a day
      // Overdue work gets no day at all ('' sorts before every date), even
      // if it was due earlier today.
      lastDay: assignment.overdue ? '' : localDate(assignment.dueAt, timeZone),
      left: toQuarters(assignment.remainingHours),
    }))
    .filter((job) => job.left > 0);

  const latestDue = jobs.reduce((latest, job) => (job.lastDay > latest ? job.lastDay : latest), today);
  const horizon = Math.min(MAX_HORIZON_DAYS, Math.max(PLAN_DAYS, daysBetween(today, latestDue) + 1));

  // Earliest due date first; ties go to the higher-ranked item.
  const queue = [...jobs].sort((a, b) =>
    new Date(a.assignment.dueAt) - new Date(b.assignment.dueAt) || a.order - b.order);

  const days = [];
  for (let offset = 0; offset < horizon; offset += 1) {
    const date = addDays(today, offset);
    const weekday = weekdayKey(date);
    const capacity = toQuarters(Number(studyHours && studyHours[weekday]) || 0);
    let free = capacity;
    const items = [];

    for (const job of queue) {
      if (free === 0) break;
      // Never schedule work on a day after it is due. Work due on this day
      // may still use it (for example, a 11:59 pm deadline).
      if (job.left === 0 || job.lastDay < date) continue;
      const quarters = Math.min(free, job.left);
      job.left -= quarters;
      free -= quarters;
      items.push({ job, quarters });
    }

    if (offset < PLAN_DAYS) {
      items.sort((a, b) => a.job.order - b.job.order);
      days.push({
        date,
        weekday,
        availableHours: toHours(capacity),
        plannedHours: toHours(capacity - free),
        items: items.map(({ job, quarters }) => ({
          assignmentId: job.assignment.id,
          title: job.assignment.title,
          courseName: job.assignment.courseName,
          courseColor: job.assignment.courseColor,
          hours: toHours(quarters),
        })),
      });
    }
  }

  const shortfalls = jobs
    .filter((job) => job.left > 0)
    .sort((a, b) => a.order - b.order)
    .map((job) => ({
      assignmentId: job.assignment.id,
      title: job.assignment.title,
      dueAt: job.assignment.dueAt,
      remainingHours: job.assignment.remainingHours,
      shortHours: toHours(job.left),
      overdue: Boolean(job.assignment.overdue),
    }));

  return { days, shortfalls };
}

module.exports = { buildPlan, localDate, addDays, PLAN_DAYS };
