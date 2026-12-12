// First-time setup page: manage courses and weekly study hours.
const DAYS = [
  ['mon', 'Monday'], ['tue', 'Tuesday'], ['wed', 'Wednesday'], ['thu', 'Thursday'],
  ['fri', 'Friday'], ['sat', 'Saturday'], ['sun', 'Sunday'],
];

const courseList = document.getElementById('course-list');
const courseForm = document.getElementById('course-form');
const nameInput = document.getElementById('course-name');
const colorInput = document.getElementById('course-color');
const courseSubmit = document.getElementById('course-submit');
const courseCancel = document.getElementById('course-cancel');
const courseError = document.getElementById('course-error');
const hoursForm = document.getElementById('hours-form');
const hoursGrid = document.getElementById('hours-grid');
const hoursError = document.getElementById('hours-error');
const hoursStatus = document.getElementById('hours-status');
const continueButton = document.getElementById('continue');
const continueHint = document.getElementById('continue-hint');

let courses = [];
let editingId = null;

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

// ---------- Courses ----------
function renderCourses() {
  courseList.replaceChildren();
  for (const course of courses) {
    const item = document.createElement('li');

    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.background = course.color;

    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = course.name;

    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'secondary';
    edit.textContent = 'Edit';
    edit.setAttribute('aria-label', `Edit ${course.name}`);
    edit.addEventListener('click', () => startEditing(course));

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'danger';
    remove.textContent = 'Delete';
    remove.setAttribute('aria-label', `Delete ${course.name}`);
    remove.addEventListener('click', () => deleteCourse(course));

    item.append(swatch, name, edit, remove);
    courseList.append(item);
  }

  const hasCourse = courses.length > 0;
  continueButton.disabled = !hasCourse;
  continueHint.hidden = hasCourse;
}

function startEditing(course) {
  editingId = course.id;
  nameInput.value = course.name;
  colorInput.value = course.color;
  courseSubmit.textContent = 'Save course';
  courseCancel.hidden = false;
  courseError.textContent = '';
  nameInput.focus();
}

function stopEditing() {
  editingId = null;
  courseForm.reset();
  colorInput.value = '#2457d6';
  courseSubmit.textContent = 'Add course';
  courseCancel.hidden = true;
}

courseCancel.addEventListener('click', () => {
  stopEditing();
  courseError.textContent = '';
});

courseForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  courseError.textContent = '';
  const body = { name: nameInput.value, color: colorInput.value };
  const editing = editingId !== null;

  const { ok, data } = editing
    ? await api(`/api/courses/${editingId}`, 'PUT', body)
    : await api('/api/courses', 'POST', body);

  if (!ok) {
    courseError.textContent = data.error || 'Could not save the course.';
    return;
  }
  courses = editing
    ? courses.map((c) => (c.id === data.course.id ? data.course : c))
    : [...courses, data.course];
  stopEditing();
  renderCourses();
});

async function deleteCourse(course) {
  if (!window.confirm(`Delete "${course.name}" and all of its assignments? This cannot be undone.`)) return;
  const { ok, data } = await api(`/api/courses/${course.id}`, 'DELETE');
  if (!ok) {
    courseError.textContent = data.error || 'Could not delete the course.';
    return;
  }
  courses = courses.filter((c) => c.id !== course.id);
  if (editingId === course.id) stopEditing();
  renderCourses();
}

// ---------- Study hours ----------
function renderHours(hours) {
  hoursGrid.replaceChildren();
  const legend = document.createElement('legend');
  legend.className = 'hint';
  legend.textContent = 'Study hours per day';
  hoursGrid.append(legend);

  for (const [key, label] of DAYS) {
    const wrapper = document.createElement('div');
    const labelEl = document.createElement('label');
    labelEl.htmlFor = `hours-${key}`;
    labelEl.textContent = label;

    const input = document.createElement('input');
    input.id = `hours-${key}`;
    input.type = 'number';
    input.min = '0';
    input.max = '12';
    input.step = '0.5';
    input.required = true;
    input.value = hours[key];

    wrapper.append(labelEl, input);
    hoursGrid.append(wrapper);
  }
}

hoursForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  hoursError.textContent = '';
  hoursStatus.textContent = '';

  const hours = {};
  for (const [key] of DAYS) {
    const raw = document.getElementById(`hours-${key}`).value;
    hours[key] = raw === '' ? null : Number(raw);
  }

  const { ok, data } = await api('/api/settings/hours', 'PUT', { hours });
  if (!ok) {
    hoursError.textContent = data.error || 'Could not save your hours.';
    return;
  }
  renderHours(data.hours);
  hoursStatus.textContent = 'Hours saved.';
});

// ---------- Reminders (DUET-8) ----------
const remindersBox = document.getElementById('reminders-on');
const remindersError = document.getElementById('reminders-error');
const remindersStatus = document.getElementById('reminders-status');

remindersBox.addEventListener('change', async () => {
  remindersError.textContent = '';
  remindersStatus.textContent = '';
  const wanted = remindersBox.checked;
  const { ok, data } = await api('/api/settings/preferences', 'PUT', { remindersOn: wanted });
  if (!ok) {
    remindersBox.checked = !wanted; // put the box back the way it was
    remindersError.textContent = data.error || 'Could not save your reminder setting.';
    return;
  }
  remindersStatus.textContent = data.preferences.remindersOn ? 'Reminders are on.' : 'Reminders are off.';
});

continueButton.addEventListener('click', () => {
  window.location.href = '/dashboard';
});

// ---------- Start ----------
async function start() {
  const [coursesResult, hoursResult, preferencesResult] = await Promise.all([
    api('/api/courses'),
    api('/api/settings/hours'),
    api('/api/settings/preferences'),
  ]);
  if (preferencesResult.ok) remindersBox.checked = preferencesResult.data.preferences.remindersOn;
  courses = coursesResult.data.courses || [];
  renderCourses();
  if (hoursResult.data.hours) renderHours(hoursResult.data.hours);
}

start();
