// Unit tests for the ranking strategies (DUET-5).
const {
  rankAssignments, getStrategy, isRankingMethod, listRankingMethods, DEFAULT_STRATEGY, strategies,
} = require('../src/planning/rankingStrategies');

const NOW = new Date('2026-12-11T12:00:00.000Z');
const HOUR = 60 * 60 * 1000;
const inHours = (h) => new Date(NOW.getTime() + h * HOUR).toISOString();

let nextId = 1;
function item(title, { dueIn = 48, remaining = 2, weight = null, overdue } = {}) {
  return {
    id: nextId++, title, dueAt: inHours(dueIn), estHours: remaining, remainingHours: remaining,
    weight, overdue: overdue === undefined ? dueIn < 0 : overdue,
  };
}
const titles = (list) => list.map((a) => a.title);

beforeEach(() => { nextId = 1; });

describe('Deadline first', () => {
  const strategy = strategies.deadlineFirst;

  test('orders by due date, soonest first', () => {
    const list = [item('Later', { dueIn: 100 }), item('Soon', { dueIn: 5 }), item('Middle', { dueIn: 50 })];
    expect(titles(rankAssignments(list, strategy, NOW))).toEqual(['Soon', 'Middle', 'Later']);
  });

  test('ignores hours and weight', () => {
    const list = [item('Huge', { dueIn: 30, remaining: 40, weight: 90 }), item('Tiny', { dueIn: 10, remaining: 1 })];
    expect(titles(rankAssignments(list, strategy, NOW))).toEqual(['Tiny', 'Huge']);
  });

  test('gives a reason with the time left', () => {
    const [first] = rankAssignments([item('Essay', { dueIn: 72 })], strategy, NOW);
    expect(first.rankReason).toBe('Due in 3 days.');
  });

  test('uses hours for work due within a day', () => {
    const [first] = rankAssignments([item('Quiz', { dueIn: 5 })], strategy, NOW);
    expect(first.rankReason).toBe('Due in 5 hours.');
  });
});

describe('Balanced', () => {
  const strategy = strategies.balanced;

  test('a big job due soon beats a small job due sooner', () => {
    const list = [
      item('Small, tomorrow', { dueIn: 24, remaining: 0.5 }),
      item('Big, in two days', { dueIn: 48, remaining: 10 }),
    ];
    expect(titles(rankAssignments(list, strategy, NOW))).toEqual(['Big, in two days', 'Small, tomorrow']);
  });

  test('grade weight breaks a tie in workload', () => {
    const list = [
      item('Low weight', { dueIn: 48, remaining: 4, weight: 5 }),
      item('High weight', { dueIn: 48, remaining: 4, weight: 40 }),
    ];
    expect(titles(rankAssignments(list, strategy, NOW))).toEqual(['High weight', 'Low weight']);
  });

  test('a blank weight is treated as a typical 10%', () => {
    const list = [
      item('Blank', { dueIn: 48, remaining: 4, weight: null }),
      item('Five percent', { dueIn: 48, remaining: 4, weight: 5 }),
      item('Twenty percent', { dueIn: 48, remaining: 4, weight: 20 }),
    ];
    expect(titles(rankAssignments(list, strategy, NOW))).toEqual(['Twenty percent', 'Blank', 'Five percent']);
  });

  test('the reason explains hours per day and weight', () => {
    const [first] = rankAssignments([item('Project', { dueIn: 48, remaining: 6, weight: 25 })], strategy, NOW);
    expect(first.rankReason).toBe('Needs about 3 h a day until due in 2 days, worth 25% of the grade.');
  });

  test('the reason leaves out the weight when it is blank', () => {
    const [first] = rankAssignments([item('Reading', { dueIn: 48, remaining: 2 })], strategy, NOW);
    expect(first.rankReason).toBe('Needs about 1 h a day until due in 2 days.');
  });

  test('work due in minutes does not divide by zero', () => {
    const [first] = rankAssignments([item('Now', { dueIn: 0.01, remaining: 1 })], strategy, NOW);
    expect(Number.isFinite(first.rank)).toBe(true);
    expect(first.rankReason).toMatch(/Needs about 4 h a day/);
  });

  test('finished hours with the item still open say so', () => {
    const [first] = rankAssignments([item('Done hours', { dueIn: 48, remaining: 0 })], strategy, NOW);
    expect(first.rankReason).toBe('No hours left; due in 2 days.');
  });
});

describe.each([['deadline'], ['balanced']])('both methods (%s)', (key) => {
  const strategy = getStrategy(key);

  test('overdue work comes first and says so', () => {
    const list = [item('Fine', { dueIn: 5, remaining: 20, weight: 100 }), item('Late', { dueIn: -48, remaining: 1 })];
    const ranked = rankAssignments(list, strategy, NOW);
    expect(titles(ranked)).toEqual(['Late', 'Fine']);
    expect(ranked[0].rankReason).toBe('Overdue: was due 2 days ago.');
  });

  test('numbers ranks from 1 and gives every item a reason', () => {
    const ranked = rankAssignments([item('A'), item('B', { dueIn: 10 }), item('C', { dueIn: 90 })], strategy, NOW);
    expect(ranked.map((a) => a.rank)).toEqual([1, 2, 3]);
    for (const a of ranked) expect(a.rankReason).toEqual(expect.any(String));
  });

  test('equal items keep a stable order by id', () => {
    const ranked = rankAssignments([item('First'), item('Second')], strategy, NOW);
    expect(titles(ranked)).toEqual(['First', 'Second']);
  });

  test('does not change the list it was given', () => {
    const list = [item('B', { dueIn: 90 }), item('A', { dueIn: 5 })];
    const copy = JSON.parse(JSON.stringify(list));
    rankAssignments(list, strategy, NOW);
    expect(list).toEqual(copy);
  });

  test('an empty list ranks to an empty list', () => {
    expect(rankAssignments([], strategy, NOW)).toEqual([]);
  });
});

describe('strategy registry', () => {
  test('lists both methods with a label and description', () => {
    expect(listRankingMethods()).toEqual([
      { key: 'deadline', label: 'Deadline first', describe: expect.any(String) },
      { key: 'balanced', label: 'Balanced', describe: expect.any(String) },
    ]);
  });

  test('an unknown key falls back to the default', () => {
    expect(getStrategy('nonsense').key).toBe(DEFAULT_STRATEGY);
    expect(getStrategy(undefined).key).toBe(DEFAULT_STRATEGY);
  });

  test('only real methods are accepted', () => {
    expect(isRankingMethod('balanced')).toBe(true);
    expect(isRankingMethod('toString')).toBe(false);
    expect(isRankingMethod('')).toBe(false);
  });
});
