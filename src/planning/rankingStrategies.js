// STRATEGY PATTERN (DUET-5: priority ranking)
//
// Each ranking method is a small object with the same shape:
//   { key, label, describe, compare(a, b, now), reason(assignment, now) }
//
// The dashboard only ever calls rankAssignments(list, strategy, now). It does
// not know how any method works, so a new method can be added here (and to
// STRATEGIES below) without changing the dashboard, the routes or the page.
//
// Every assignment passed in already has remainingHours and overdue (added by
// the assignment service), plus dueAt and an optional weight (0 to 100).

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

// Below this many days left, "hours per day" would explode towards infinity
// for work that is due in a few minutes, so we treat it as a quarter day.
const MIN_DAYS_LEFT = 0.25;

// Grade weight used by the Balanced method when the student left it blank.
// 10% is a typical homework weight, so blank items are neither ignored nor
// pushed to the top.
const DEFAULT_WEIGHT = 10;

function hoursUntil(assignment, now) {
  return (new Date(assignment.dueAt) - now) / HOUR;
}

// "in 3 hours", "in 2 days", "3 days ago". Used in the reasons below.
function relativeTime(assignment, now) {
  const hours = hoursUntil(assignment, now);
  const abs = Math.abs(hours);
  const amount = abs < 24 ? Math.max(1, Math.round(abs)) : Math.round(abs / 24);
  const unit = abs < 24 ? 'hour' : 'day';
  const text = `${amount} ${unit}${amount === 1 ? '' : 's'}`;
  return hours >= 0 ? `in ${text}` : `${text} ago`;
}

function formatHours(value) {
  return `${Math.round(value * 10) / 10} h`;
}

// Ties are broken the same way in every strategy (due date, then oldest id),
// so the order is stable and predictable.
const byDueThenId = (a, b) => new Date(a.dueAt) - new Date(b.dueAt) || a.id - b.id;

// Overdue work always comes first, whatever the method, because it is
// already late and the student needs to see it.
function overdueFirst(a, b) {
  return Number(b.overdue) - Number(a.overdue);
}

const deadlineFirst = {
  key: 'deadline',
  label: 'Deadline first',
  describe: 'Soonest due date first.',

  compare(a, b) {
    return overdueFirst(a, b) || byDueThenId(a, b);
  },

  reason(assignment, now) {
    if (assignment.overdue) return `Overdue: was due ${relativeTime(assignment, now)}.`;
    return `Due ${relativeTime(assignment, now)}.`;
  },
};

// Balanced: how many hours a day this needs from now until it is due,
// multiplied by how much it is worth. Big, heavily weighted work that is due
// soon rises to the top; small or low-weight work sinks.
function dailyLoad(assignment, now) {
  const daysLeft = Math.max(MIN_DAYS_LEFT, (new Date(assignment.dueAt) - now) / DAY);
  return assignment.remainingHours / daysLeft;
}

function weightOf(assignment) {
  return assignment.weight === null || assignment.weight === undefined ? DEFAULT_WEIGHT : assignment.weight;
}

function balancedScore(assignment, now) {
  // A 100% assignment counts three times as much as a 0% one.
  const weightFactor = 1 + (2 * weightOf(assignment)) / 100;
  return dailyLoad(assignment, now) * weightFactor;
}

const balanced = {
  key: 'balanced',
  label: 'Balanced',
  describe: 'Weighs due date, hours left and grade weight.',

  compare(a, b, now) {
    return overdueFirst(a, b) || balancedScore(b, now) - balancedScore(a, now) || byDueThenId(a, b);
  },

  reason(assignment, now) {
    if (assignment.overdue) return `Overdue: was due ${relativeTime(assignment, now)}.`;
    if (assignment.remainingHours === 0) return `No hours left; due ${relativeTime(assignment, now)}.`;
    const parts = [`Needs about ${formatHours(dailyLoad(assignment, now))} a day until due ${relativeTime(assignment, now)}`];
    if (assignment.weight !== null && assignment.weight !== undefined) {
      parts.push(`worth ${assignment.weight}% of the grade`);
    }
    return `${parts.join(', ')}.`;
  },
};

const STRATEGIES = { [deadlineFirst.key]: deadlineFirst, [balanced.key]: balanced };
const DEFAULT_STRATEGY = deadlineFirst.key;

// Looks up a strategy by key. Unknown keys fall back to the default so an old
// or bad value saved in the database never breaks the dashboard.
function getStrategy(key) {
  return STRATEGIES[key] || STRATEGIES[DEFAULT_STRATEGY];
}

function isRankingMethod(key) {
  return Object.prototype.hasOwnProperty.call(STRATEGIES, key);
}

// The list the settings page shows: [{ key, label, describe }].
function listRankingMethods() {
  return Object.values(STRATEGIES).map(({ key, label, describe }) => ({ key, label, describe }));
}

// Returns a new array, best first, with rank (1, 2, ...) and rankReason added.
// The input array is not changed.
function rankAssignments(assignments, strategy, now) {
  return [...assignments]
    .sort((a, b) => strategy.compare(a, b, now))
    .map((assignment, index) => ({
      ...assignment,
      rank: index + 1,
      rankReason: strategy.reason(assignment, now),
    }));
}

module.exports = {
  rankAssignments,
  getStrategy,
  isRankingMethod,
  listRankingMethods,
  DEFAULT_STRATEGY,
  strategies: { deadlineFirst, balanced },
};
