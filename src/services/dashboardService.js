// SERVICE LAYER (dashboard): puts together what the dashboard shows.
// It ranks open work with the student's chosen strategy (DUET-5).
const { rankAssignments, getStrategy } = require('../planning/rankingStrategies');

function createDashboardService(assignmentService, userRepository, { now = () => new Date() } = {}) {
  return {
    async get(userId) {
      const [{ open, completed }, preferences] = await Promise.all([
        assignmentService.dashboard(userId),
        userRepository.getPreferences(userId),
      ]);
      const strategy = getStrategy(preferences && preferences.rankingMethod);
      return {
        rankingMethod: strategy.key,
        open: rankAssignments(open, strategy, now()),
        completed,
      };
    },
  };
}

module.exports = { createDashboardService };
