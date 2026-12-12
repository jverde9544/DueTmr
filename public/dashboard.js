// Dashboard: ranked open work, logging hours, completing and reopening.
const rankingSelect = document.getElementById('ranking-method');
const rankingHelp = document.getElementById('ranking-help');
const rankingError = document.getElementById('ranking-error');
const openList = document.getElementById('open-list');
const doneList = document.getElementById('done-list');
const openEmpty = document.getElementById('open-empty');
const planList = document.getElementById('plan');
const warningsBox = document.getElementById('warnings');
const warningList = document.getElementById('warning-list');
const doneEmpty = document.getElementById('done-empty');

// Calls the API. Sends the visitor to the login page if the session ended.
async function api(path, method = 'GET', body) {
  const response = await fetch(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (response.status === 401) {
    window.location.href = '/';
    return { ok: false, data: {} };
  }
  return { ok: response.ok, data: await response.json() };
}

function formatDate(iso) {
  return new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

function makeButton(text, className, label, onClick) {
  const button = document.createElement('button');
  button.type = 'button';
  if (className) button.className = className;
  button.textContent = text;
  button.setAttribute('aria-label', label);
  button.addEventListener('click', onClick);
  return button;
}

function courseBadge(assignment) {
  const badge = document.createElement('span');
  badge.className = 'badge';
  const swatch = document.createElement('span');
  swatch.className = 'swatch';
  swatch.style.background = assignment.courseColor;
  const name = document.createElement('span');
  name.textContent = assignment.courseName;
  badge.append(swatch, name);
  return badge;
}

// Runs an action, then shows the new state (or the error inside the item).
async function perform(errorBox, request) {
  errorBox.textContent = '';
  const { ok, data } = await request();
  if (!ok) {
    errorBox.textContent = (data.fields && data.fields.hours) || data.error || 'Something went wrong.';
    return;
  }
  await load();
}

function openItem(assignment) {
  const item = document.createElement('li');
  if (assignment.overdue) item.className = 'overdue';

  const top = document.createElement('div');
  top.className = 'top';
  const rank = document.createElement('span');
  rank.className = 'rank';
  rank.textContent = `#${assignment.rank}`;
  rank.setAttribute('aria-label', `Priority ${assignment.rank}`);
  const title = document.createElement('span');
  title.className = 'title';
  title.textContent = assignment.title;
  top.append(rank, title);
  if (assignment.overdue) {
    const tag = document.createElement('span');
    tag.className = 'tag late';
    tag.textContent = 'Overdue';
    top.append(tag);
  } else if (assignment.shortHours > 0) {
    const tag = document.createElement('span');
    tag.className = 'tag short';
    tag.textContent = `${assignment.shortHours} h short`;
    top.append(tag);
  }
  top.append(courseBadge(assignment));

  const meta = document.createElement('p');
  meta.className = 'meta';
  meta.textContent =
    `Due ${formatDate(assignment.dueAt)} · ${assignment.remainingHours} h left of ${assignment.estHours} h`;

  // Why this item is ranked where it is (DUET-5).
  const reason = document.createElement('p');
  reason.className = 'reason';
  reason.textContent = assignment.rankReason;

  const progress = document.createElement('progress');
  progress.max = assignment.estHours;
  progress.value = Math.min(assignment.doneHours, assignment.estHours);
  progress.setAttribute('aria-label', `Progress on ${assignment.title}`);

  const errorBox = document.createElement('p');
  errorBox.className = 'item-error';
  errorBox.setAttribute('role', 'alert');

  const log = document.createElement('form');
  log.className = 'log';
  log.noValidate = true;
  const hours = document.createElement('input');
  hours.type = 'number';
  hours.min = '0.25';
  hours.max = '24';
  hours.step = '0.25';
  hours.inputMode = 'decimal';
  hours.placeholder = 'Hours';
  hours.setAttribute('aria-label', `Hours worked on ${assignment.title}`);
  const logButton = document.createElement('button');
  logButton.type = 'submit';
  logButton.textContent = 'Log hours';
  log.append(hours, logButton);
  log.addEventListener('submit', (event) => {
    event.preventDefault();
    const value = hours.value === '' ? null : Number(hours.value);
    perform(errorBox, () => api(`/api/assignments/${assignment.id}/progress`, 'POST', { hours: value }));
  });

  const complete = makeButton('Mark complete', 'secondary', `Mark ${assignment.title} complete`, () =>
    perform(errorBox, () => api(`/api/assignments/${assignment.id}/complete`, 'POST')));
  log.append(complete);

  item.append(top, meta, reason, progress, log, errorBox);
  return item;
}

function doneItem(assignment) {
  const item = document.createElement('li');

  const top = document.createElement('div');
  top.className = 'top';
  const title = document.createElement('span');
  title.className = 'title done-title';
  title.textContent = assignment.title;
  top.append(title, courseBadge(assignment));

  const meta = document.createElement('p');
  meta.className = 'meta';
  meta.textContent =
    `Completed ${formatDate(assignment.completedAt)} · ${assignment.doneHours} h logged`;

  const errorBox = document.createElement('p');
  errorBox.className = 'item-error';
  errorBox.setAttribute('role', 'alert');

  const actions = document.createElement('div');
  actions.className = 'actions';
  actions.append(makeButton('Reopen', 'secondary', `Reopen ${assignment.title}`, () =>
    perform(errorBox, () => api(`/api/assignments/${assignment.id}/reopen`, 'POST'))));

  item.append(top, meta, actions, errorBox);
  return item;
}

// ---------- Weekly plan (DUET-6) ----------
function formatHours(hours) {
  return `${hours} h`;
}

// "2026-12-11" is a calendar date, so build it at local midnight; parsing it
// as UTC could show the previous day in the Americas.
function dayLabel(isoDate, index) {
  const [year, month, day] = isoDate.split('-').map(Number);
  const text = new Date(year, month - 1, day).toLocaleDateString([], {
    weekday: 'short', month: 'short', day: 'numeric',
  });
  if (index === 0) return `Today · ${text}`;
  if (index === 1) return `Tomorrow · ${text}`;
  return text;
}

function planDay(day, index) {
  const item = document.createElement('li');

  const header = document.createElement('div');
  header.className = 'day-header';
  const name = document.createElement('span');
  name.className = 'day-name';
  name.textContent = dayLabel(day.date, index);
  const load = document.createElement('span');
  load.className = 'day-load';
  load.textContent = day.availableHours === 0
    ? 'No study hours'
    : `${formatHours(day.plannedHours)} of ${formatHours(day.availableHours)} planned`;
  header.append(name, load);
  item.append(header);

  if (day.items.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = day.availableHours === 0 ? 'Day off.' : 'Nothing planned.';
    item.append(empty);
    return item;
  }

  const tasks = document.createElement('ul');
  for (const task of day.items) {
    const row = document.createElement('li');
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.background = task.courseColor;
    const title = document.createElement('span');
    title.className = 'task-title';
    title.textContent = `${task.title} (${task.courseName})`;
    const hours = document.createElement('span');
    hours.className = 'task-hours';
    hours.textContent = formatHours(task.hours);
    row.append(swatch, title, hours);
    tasks.append(row);
  }
  item.append(tasks);
  return item;
}

// ---------- Overload warnings (DUET-7) ----------
function warningItem(warning) {
  const item = document.createElement('li');
  const title = document.createElement('strong');
  title.textContent = warning.title;
  const text = document.createElement('span');
  text.textContent = warning.overdue
    ? ` is overdue with ${warning.shortHours} h of work left.`
    : ` needs ${warning.shortHours} h more than you have before it is due ${formatDate(warning.dueAt)}.`;
  item.append(title, text);
  return item;
}

// The banner disappears on its own once the plan fits again.
function renderWarnings(warnings) {
  warningList.replaceChildren(...warnings.map(warningItem));
  warningsBox.hidden = warnings.length === 0;
}

function render({ open, completed, plan, warnings }) {
  renderWarnings(warnings);
  planList.replaceChildren(...plan.map(planDay));
  openList.replaceChildren(...open.map(openItem));
  doneList.replaceChildren(...completed.map(doneItem));
  openEmpty.hidden = open.length > 0;
  doneEmpty.hidden = completed.length > 0;
}

async function load() {
  const { ok, data } = await api('/api/dashboard');
  if (ok) render(data);
}

// ---------- Ranking method (DUET-5) ----------
let rankingMethods = [];

function showRankingHelp() {
  const method = rankingMethods.find((m) => m.key === rankingSelect.value);
  rankingHelp.textContent = method ? method.describe : '';
}

function renderRankingMethods(preferences) {
  rankingMethods = preferences.rankingMethods || [];
  rankingSelect.replaceChildren(...rankingMethods.map((method) => {
    const option = document.createElement('option');
    option.value = method.key;
    option.textContent = method.label;
    return option;
  }));
  rankingSelect.value = preferences.rankingMethod;
  showRankingHelp();
}

rankingSelect.addEventListener('change', async () => {
  rankingError.textContent = '';
  const { ok, data } = await api('/api/settings/preferences', 'PUT', { rankingMethod: rankingSelect.value });
  if (!ok) {
    rankingError.textContent = data.error || 'Could not change the ranking method.';
    return;
  }
  showRankingHelp();
  await load(); // the list reorders with the new method
});

// Saves the browser's time zone so due dates land on the right calendar day.
async function syncTimeZone(preferences) {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (timeZone && timeZone !== preferences.timeZone) {
    await api('/api/settings/preferences', 'PUT', { timeZone });
  }
}

async function start() {
  const [me, courses, preferences] = await Promise.all([
    api('/api/me'), api('/api/courses'), api('/api/settings/preferences'),
  ]);
  if (!me.ok) return;
  document.getElementById('welcome').textContent = 'Logged in as ' + me.data.user.email;

  // New students are guided to add their first course.
  if ((courses.data.courses || []).length === 0) {
    window.location.href = '/setup';
    return;
  }
  if (preferences.ok) {
    renderRankingMethods(preferences.data.preferences);
    await syncTimeZone(preferences.data.preferences);
  }
  await load();
}

document.getElementById('logout').addEventListener('click', async () => {
  await fetch('/api/logout', { method: 'POST' });
  window.location.href = '/';
});

start();
