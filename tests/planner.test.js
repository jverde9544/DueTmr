// Unit tests for the weekly study plan (DUET-6) and its shortfalls (DUET-7).
// NOW is Friday 11 December 2026, 12:00 UTC (7:00 am in New York).
const { buildPlan, localDate, addDays } = require('../src/planning/planner');

const NOW = new Date('2026-12-11T12:00:00.000Z');
const WEEKDAYS_2H = { mon: 2, tue: 2, wed: 2, thu: 2, fri: 2, sat: 0, sun: 0 };
const EVERY_DAY = (h) => ({ mon: h, tue: h, wed: h, thu: h, fri: h, sat: h, sun: h });

let nextId = 1;
function work(title, dueAt, remainingHours, extra = {}) {
  return {
    id: nextId++, title, dueAt, remainingHours, courseName: 'Biology', courseColor: '#00aa00',
    overdue: new Date(dueAt) < NOW, ...extra,
  };
}

function plan(assignments, studyHours = WEEKDAYS_2H, timeZone = 'UTC', now = NOW) {
  return buildPlan({ assignments, studyHours, now, timeZone });
}

const hoursOn = (result, date) => {
  const day = result.days.find((d) => d.date === date);
  return day.items.map((i) => [i.title, i.hours]);
};

beforeEach(() => { nextId = 1; });

describe('the seven days', () => {
  test('starts today and lists seven days with each weekday\'s hours', () => {
    const { days } = plan([]);
    expect(days.map((d) => [d.date, d.weekday, d.availableHours])).toEqual([
      ['2026-12-11', 'fri', 2], ['2026-12-12', 'sat', 0], ['2026-12-13', 'sun', 0],
      ['2026-12-14', 'mon', 2], ['2026-12-15', 'tue', 2], ['2026-12-16', 'wed', 2],
      ['2026-12-17', 'thu', 2],
    ]);
    for (const day of days) expect(day).toMatchObject({ plannedHours: 0, items: [] });
  });

  test('"today" follows the student\'s time zone', () => {
    // 03:00 UTC on Saturday is still Friday evening in New York.
    const lateFriday = new Date('2026-12-12T03:00:00.000Z');
    expect(plan([], WEEKDAYS_2H, 'America/New_York', lateFriday).days[0].date).toBe('2026-12-11');
    expect(plan([], WEEKDAYS_2H, 'UTC', lateFriday).days[0].date).toBe('2026-12-12');
  });

  test('missing study hours count as zero', () => {
    const { days, shortfalls } = plan([work('Essay', '2026-12-17T23:00:00.000Z', 3)], null);
    expect(days.every((d) => d.availableHours === 0)).toBe(true);
    expect(shortfalls[0].shortHours).toBe(3);
  });
});

describe('fitting work into the days', () => {
  test('spreads work over the days before it is due instead of cramming', () => {
    const result = plan([work('Essay', '2026-12-16T23:00:00.000Z', 5)]);
    expect(hoursOn(result, '2026-12-11')).toEqual([['Essay', 2]]);
    expect(hoursOn(result, '2026-12-14')).toEqual([['Essay', 2]]);
    expect(hoursOn(result, '2026-12-15')).toEqual([['Essay', 1]]);
    expect(result.shortfalls).toEqual([]);
  });

  test('planned hours never exceed the available hours for a day', () => {
    const result = plan([
      work('A', '2026-12-17T23:00:00.000Z', 6),
      work('B', '2026-12-17T23:00:00.000Z', 6),
      work('C', '2026-12-17T23:00:00.000Z', 6),
    ], EVERY_DAY(3));
    for (const day of result.days) {
      const total = day.items.reduce((sum, item) => sum + item.hours, 0);
      expect(total).toBe(day.plannedHours);
      expect(day.plannedHours).toBeLessThanOrEqual(day.availableHours);
    }
  });

  test('no work is scheduled after its due date', () => {
    const result = plan([work('Lab', '2026-12-14T17:00:00.000Z', 20)], EVERY_DAY(4));
    const planned = result.days.filter((d) => d.items.length > 0).map((d) => d.date);
    expect(planned).toEqual(['2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14']);
    expect(planned.every((date) => date <= '2026-12-14')).toBe(true);
    expect(result.shortfalls[0].shortHours).toBe(4);
  });

  test('a due date is judged in the student\'s time zone', () => {
    // 03:00 UTC on the 15th is the evening of the 14th in New York.
    const due = '2026-12-15T03:00:00.000Z';
    const ny = plan([work('Lab', due, 6)], EVERY_DAY(2), 'America/New_York');
    expect(ny.days.filter((d) => d.items.length).map((d) => d.date))
      .toEqual(['2026-12-11', '2026-12-12', '2026-12-13']);
    const utc = plan([work('Lab', due, 6)], EVERY_DAY(1), 'UTC');
    expect(utc.days.filter((d) => d.items.length).map((d) => d.date))
      .toEqual(['2026-12-11', '2026-12-12', '2026-12-13', '2026-12-14', '2026-12-15']);
  });

  test('the earliest deadline is planned first so everything fits', () => {
    // Ranked order puts the big project first, but the quiz is due sooner.
    // Earliest-deadline-first fits both; project-first would miss the quiz.
    const result = plan([
      work('Project', '2026-12-17T23:00:00.000Z', 8),
      work('Quiz prep', '2026-12-11T23:00:00.000Z', 2),
    ]);
    expect(hoursOn(result, '2026-12-11')).toEqual([['Quiz prep', 2]]);
    expect(result.shortfalls).toEqual([]);
  });

  test('items within a day follow the ranked order', () => {
    const result = plan([
      work('Ranked first', '2026-12-17T23:00:00.000Z', 1),
      work('Ranked second', '2026-12-16T23:00:00.000Z', 1),
    ]);
    expect(hoursOn(result, '2026-12-11')).toEqual([['Ranked first', 1], ['Ranked second', 1]]);
  });

  test('quarter hours add up exactly', () => {
    const result = plan([
      work('A', '2026-12-17T23:00:00.000Z', 0.25),
      work('B', '2026-12-17T23:00:00.000Z', 0.5),
      work('C', '2026-12-17T23:00:00.000Z', 1.25),
    ]);
    expect(result.days[0].plannedHours).toBe(2);
    expect(hoursOn(result, '2026-12-11')).toEqual([['A', 0.25], ['B', 0.5], ['C', 1.25]]);
  });

  test('work with no hours left is not planned', () => {
    const result = plan([work('Finished hours', '2026-12-16T23:00:00.000Z', 0)]);
    expect(result.days.every((d) => d.items.length === 0)).toBe(true);
    expect(result.shortfalls).toEqual([]);
  });

  test('work due after the week uses this week\'s free time too', () => {
    const result = plan([work('Thesis', '2027-01-15T23:00:00.000Z', 4)]);
    expect(hoursOn(result, '2026-12-11')).toEqual([['Thesis', 2]]);
    expect(hoursOn(result, '2026-12-14')).toEqual([['Thesis', 2]]);
  });

  test('items carry the details the page needs', () => {
    const result = plan([work('Essay', '2026-12-16T23:00:00.000Z', 1)]);
    expect(result.days[0].items[0]).toEqual({
      assignmentId: 1, title: 'Essay', courseName: 'Biology', courseColor: '#00aa00', hours: 1,
    });
  });
});

describe('shortfalls', () => {
  test('work that cannot fit before its due date is short by the missing hours', () => {
    // Due Monday evening: Fri 2 h + Mon 2 h = 4 h available, 6 h needed.
    const result = plan([work('Report', '2026-12-14T23:00:00.000Z', 6)]);
    expect(result.shortfalls).toEqual([{
      assignmentId: 1, title: 'Report', dueAt: '2026-12-14T23:00:00.000Z',
      remainingHours: 6, shortHours: 2, overdue: false,
    }]);
  });

  test('work due later can be short because earlier work used the time', () => {
    const result = plan([
      work('First due', '2026-12-14T23:00:00.000Z', 3),
      work('Second due', '2026-12-15T23:00:00.000Z', 4),
    ]);
    // Fri, Mon and Tue give 6 h for 7 h of work.
    expect(result.shortfalls.map((s) => [s.title, s.shortHours])).toEqual([['Second due', 1]]);
  });

  test('overdue work is never planned and is short by all its hours', () => {
    const result = plan([work('Late', '2026-12-10T23:00:00.000Z', 3)]);
    expect(result.days.every((d) => d.items.length === 0)).toBe(true);
    expect(result.shortfalls).toEqual([expect.objectContaining({ title: 'Late', shortHours: 3, overdue: true })]);
  });

  test('work that was due earlier today counts as overdue', () => {
    const result = plan([work('This morning', '2026-12-11T08:00:00.000Z', 1)]);
    expect(result.days[0].items).toEqual([]);
    expect(result.shortfalls[0]).toMatchObject({ shortHours: 1, overdue: true });
  });

  test('the shortfall clears once the work fits', () => {
    const heavy = [work('Report', '2026-12-14T23:00:00.000Z', 6)];
    expect(plan(heavy).shortfalls).toHaveLength(1);
    expect(plan(heavy, EVERY_DAY(2)).shortfalls).toEqual([]); // weekend hours added
    expect(plan([{ ...heavy[0], remainingHours: 4 }]).shortfalls).toEqual([]); // progress logged
  });
});

describe('date helpers', () => {
  test('addDays crosses months and daylight saving changes', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-07', 2)).toBe('2026-03-09');
  });

  test('localDate gives the calendar day in a time zone', () => {
    expect(localDate('2026-12-12T03:00:00.000Z', 'America/Los_Angeles')).toBe('2026-12-11');
    expect(localDate('2026-12-12T03:00:00.000Z', 'Asia/Tokyo')).toBe('2026-12-12');
  });
});
