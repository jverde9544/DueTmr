// Dashboard: open work by due date, logging hours, completing and reopening.
const openList = document.getElementById('open-list');
const doneList = document.getElementById('done-list');
const openEmpty = document.getElementById('open-empty');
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
  const title = document.createElement('span');
  title.className = 'title';
  title.textContent = assignment.title;
  top.append(title);
  if (assignment.overdue) {
    const tag = document.createElement('span');
    tag.className = 'tag late';
    tag.textContent = 'Overdue';
    top.append(tag);
  }
  top.append(courseBadge(assignment));

  const meta = document.createElement('p');
  meta.className = 'meta';
  meta.textContent =
    `Due ${formatDate(assignment.dueAt)} · ${assignment.remainingHours} h left of ${assignment.estHours} h`;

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

  item.append(top, meta, progress, log, errorBox);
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

function render({ open, completed }) {
  openList.replaceChildren(...open.map(openItem));
  doneList.replaceChildren(...completed.map(doneItem));
  openEmpty.hidden = open.length > 0;
  doneEmpty.hidden = completed.length > 0;
}

async function load() {
  const { ok, data } = await api('/api/dashboard');
  if (ok) render(data);
}

async function start() {
  const [me, courses] = await Promise.all([api('/api/me'), api('/api/courses')]);
  if (!me.ok) return;
  document.getElementById('welcome').textContent = 'Logged in as ' + me.data.user.email;

  // New students are guided to add their first course.
  if ((courses.data.courses || []).length === 0) {
    window.location.href = '/setup';
    return;
  }
  await load();
}

document.getElementById('logout').addEventListener('click', async () => {
  await fetch('/api/logout', { method: 'POST' });
  window.location.href = '/';
});

start();
