// SERVICE LAYER (dashboard): puts together what the dashboard shows.
// - ranks open work with the student's chosen strategy (DUET-5)
// - builds a seven-day study plan from their weekly hours (DUET-6)
// - warns about work that will not fit before its due date (DUET-7)
const { rankAssignments, getStrategy } = require('../planning/rankingStrategies');
const { buildPlan } = require('../planning/planner');

function createDashboardService(assignmentService, userRepository, { now = () => new Date() } = {}) {
  return {
    async get(userId) {
      const [{ open, completed }, preferences, studyHours] = await Promise.all([
        assignmentService.dashboard(userId),
        userRepository.getPreferences(userId),
        userRepository.getStudyHours(userId),
      ]);
      const at = now();
      const strategy = getStrategy(preferences && preferences.rankingMethod);
      const timeZone = (preferences && preferences.timeZone) || 'UTC';
      const ranked = rankAssignments(open, strategy, at);

      // The plan is rebuilt on every request from the live remaining hours,
      // so it updates as soon as progress is logged.
      const { days, shortfalls } = buildPlan({ assignments: ranked, studyHours, now: at, timeZone });

      // Each open item also carries its own shortHours (0 when it fits), so
      // the page can flag it in the list as well as in the warning banner.
      const shortById = new Map(shortfalls.map((s) => [s.assignmentId, s.shortHours]));
      const flagged = ranked.map((a) => ({ ...a, shortHours: shortById.get(a.id) || 0 }));

      return {
        rankingMethod: strategy.key,
        timeZone,
        open: flagged,
        completed,
        plan: days,
        warnings: shortfalls,
      };
    },
  };
}

module.exports = { createDashboardService };
