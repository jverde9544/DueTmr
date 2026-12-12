// Assignments page: add, edit and delete assignments.
const FIELDS = ['title', 'courseId', 'dueAt', 'estHours', 'weight'];

const form = document.getElementById('assignment-form');
const formTitle = document.getElementById('form-title');
const formError = document.getElementById('form-error');
const submit = document.getElementById('submit');
const cancel = document.getElementById('cancel');
const courseSelect = document.getElementById('courseId');
const list = document.getElementById('assignment-list');
const emptyMessage = document.getElementById('empty');
const noCourses = document.getElementById('no-courses');

let assignments = [];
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

// ---------- Error messages beside each field ----------
function clearErrors() {
  formError.textContent = '';
  for (const name of FIELDS) {
    document.getElementById(`${name}-error`).textContent = '';
    document.getElementById(name).removeAttribute('aria-invalid');
  }
}

function showErrors(data) {
  const fields = data.fields || {};
  let first = null;
  for (const name of FIELDS) {
    if (!fields[name]) continue;
    document.getElementById(`${name}-error`).textContent = fields[name];
    document.getElementById(name).setAttribute('aria-invalid', 'true');
    first = first || document.getElementById(name);
  }
  if (first) first.focus();
  else formError.textContent = data.error || 'Something went wrong.';
}

// ---------- Date helpers ----------
// <input type="datetime-local"> works in the visitor's own time zone.
function toInputValue(iso) {
  const d = new Date(iso);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function formatDue(iso) {
  return new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

function numberOrNull(raw) {
  return raw === '' ? null : Number(raw);
}

// ---------- Form ----------
function renderCourseOptions(courses) {
  courseSelect.replaceChildren();
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = 'Choose a course';
  courseSelect.append(placeholder);
  for (const course of courses) {
    const option = document.createElement('option');
    option.value = String(course.id);
    option.textContent = course.name;
    courseSelect.append(option);
  }
  noCourses.hidden = courses.length > 0;
}

function startEditing(assignment) {
  editingId = assignment.id;
  clearErrors();
  form.title.value = assignment.title;
  courseSelect.value = String(assignment.courseId);
  form.dueAt.value = toInputValue(assignment.dueAt);
  form.estHours.value = assignment.estHours;
  form.weight.value = assignment.weight === null ? '' : assignment.weight;
  formTitle.textContent = 'Edit assignment';
  submit.textContent = 'Save assignment';
  cancel.hidden = false;
  form.title.focus();
  form.scrollIntoView({ behavior: 'smooth' });
}

function stopEditing() {
  editingId = null;
  form.reset();
  clearErrors();
  formTitle.textContent = 'Add an assignment';
  submit.textContent = 'Add assignment';
  cancel.hidden = true;
}

cancel.addEventListener('click', stopEditing);

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  clearErrors();

  const due = form.dueAt.value;
  const body = {
    title: form.title.value,
    courseId: courseSelect.value,
    dueAt: due ? new Date(due).toISOString() : null,
    estHours: numberOrNull(form.estHours.value),
    weight: numberOrNull(form.weight.value),
  };

  const editing = editingId !== null;
  const { ok, data } = editing
    ? await api(`/api/assignments/${editingId}`, 'PUT', body)
    : await api('/api/assignments', 'POST', body);

  if (!ok) {
    showErrors(data);
    return;
  }

  assignments = editing
    ? assignments.map((a) => (a.id === data.assignment.id ? data.assignment : a))
    : [...assignments, data.assignment];
  assignments.sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt) || a.id - b.id);
  stopEditing();
  renderList();
});

// ---------- List ----------
async function deleteAssignment(assignment) {
  if (!window.confirm(`Delete "${assignment.title}"? This cannot be undone.`)) return;
  const { ok, data } = await api(`/api/assignments/${assignment.id}`, 'DELETE');
  if (!ok) {
    formError.textContent = data.error || 'Could not delete the assignment.';
    return;
  }
  assignments = assignments.filter((a) => a.id !== assignment.id);
  if (editingId === assignment.id) stopEditing();
  renderList();
}

function renderList() {
  list.replaceChildren();
  emptyMessage.hidden = assignments.length > 0;

  for (const assignment of assignments) {
    const item = document.createElement('li');

    const top = document.createElement('div');
    top.className = 'top';
    const title = document.createElement('span');
    title.className = 'title';
    title.textContent = assignment.title;

    const badge = document.createElement('span');
    badge.className = 'badge';
    const swatch = document.createElement('span');
    swatch.className = 'swatch';
    swatch.style.background = assignment.courseColor;
    const courseName = document.createElement('span');
    courseName.textContent = assignment.courseName;
    badge.append(swatch, courseName);
    top.append(title, badge);

    const meta = document.createElement('p');
    meta.className = 'meta';
    const parts = [`Due ${formatDue(assignment.dueAt)}`, `${assignment.estHours} h estimated`];
    if (assignment.weight !== null) parts.push(`${assignment.weight}% of grade`);
    if (assignment.completedAt) parts.push('Completed');
    meta.textContent = parts.join(' · ');

    const actions = document.createElement('div');
    actions.className = 'actions';
    const edit = document.createElement('button');
    edit.type = 'button';
    edit.className = 'secondary';
    edit.textContent = 'Edit';
    edit.setAttribute('aria-label', `Edit ${assignment.title}`);
    edit.addEventListener('click', () => startEditing(assignment));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'danger';
    remove.textContent = 'Delete';
    remove.setAttribute('aria-label', `Delete ${assignment.title}`);
    remove.addEventListener('click', () => deleteAssignment(assignment));
    actions.append(edit, remove);

    item.append(top, meta, actions);
    list.append(item);
  }
}

// ---------- Start ----------
async function start() {
  const [coursesResult, assignmentsResult] = await Promise.all([
    api('/api/courses'),
    api('/api/assignments'),
  ]);
  renderCourseOptions(coursesResult.data.courses || []);
  assignments = assignmentsResult.data.assignments || [];
  renderList();
}

start();
