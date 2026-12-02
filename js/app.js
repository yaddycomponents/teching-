import { getState, setState } from './state.js';
import { render, focusHours } from './render.js';
import { fetchActivities, fetchTodos, addTodo, updateTodo, deleteTodo, fetchWeather, logIn, fetchMe } from './api.js';
import { saveJSON, loadJSON, removeItem } from './storage.js';

const timeframeGroup = document.querySelector('.profile__timeframes');
const grid = document.querySelector('#activity-grid');
const addForm = document.querySelector('#add-form');
const taskList = document.querySelector('#task-list');
const taskForm = document.querySelector('#task-form');
const tasksPanel = document.querySelector('.panel--tasks');
const weatherPanel = document.querySelector('.panel--weather');
const loginForm = document.querySelector('#login-form');
const logoutButton = document.querySelector('#logout');

// The login token lives in this variable and nowhere else.
// - Not in state: the State panel would print it on the projector.
// - Not in localStorage: any script on the page (including injected XSS) can read
//   localStorage, and it stays there after the tab closes.
// The cost: a refresh logs you out. Real apps keep the token in an httpOnly cookie,
// which JavaScript can't read at all.
let accessToken = null;

const TIMEFRAMES = ['daily', 'weekly', 'monthly'];
const PREFS_KEY = 'prefs'; // localStorage: { timeframe }
const DRAFT_KEY = 'task-draft'; // sessionStorage: the unfinished "add a task" text

// Change the state, then redraw everything from it. The only way the screen changes.
function update(changes, reason) {
  setState(changes, reason);
  render(getState());
}

/* ---------- Timeframe ---------- */

// Switch the timeframe when Daily, Weekly or Monthly is clicked.
function handleTimeframeClick(event) {
  const button = event.target.closest('[data-timeframe]');
  if (!button) return;
  update({ timeframe: button.dataset.timeframe }, `clicked ${button.textContent}`);
  saveTimeframe();
}

// Remember the current timeframe in localStorage, so it survives a refresh.
function saveTimeframe() {
  saveJSON(localStorage, PREFS_KEY, { timeframe: getState().timeframe });
}

// The timeframe saved last time, or weekly if there isn't a valid one.
function loadSavedTimeframe() {
  const prefs = loadJSON(localStorage, PREFS_KEY, {});
  return TIMEFRAMES.includes(prefs.timeframe) ? prefs.timeframe : 'weekly';
}

/* ---------- Add activity ---------- */

// Validate the form; add the activity if it's fine, show the errors if not.
function handleAddSubmit(event) {
  event.preventDefault();
  const fields = readAddForm();
  const formErrors = validateActivity(fields);

  if (Object.keys(formErrors).length > 0) {
    update({ formErrors }, 'add rejected');
    return;
  }

  const activity = createActivity(fields);
  // Switch to the timeframe the hours were entered for, so the new card shows them.
  update(
    { activities: [...getState().activities, activity], timeframe: fields.timeframe, formErrors: {} },
    `added ${activity.title}`,
  );
  saveTimeframe();
  addForm.reset();
}

// Read the three form fields into a plain object.
function readAddForm() {
  const data = new FormData(addForm);
  return {
    title: data.get('title').trim(),
    hours: data.get('hours').trim(),
    timeframe: data.get('timeframe'),
  };
}

// Return an object of error messages by field name; empty means valid.
function validateActivity({ title, hours }) {
  const errors = {};
  const number = Number(hours);
  if (title === '') {
    errors.title = "title can't be empty";
  }
  if (hours === '' || !Number.isInteger(number) || number < 0 || number > 24) {
    errors.hours = 'whole hours, 0 to 24';
  }
  return errors;
}

// Build a new activity in the same shape as the ones in data.json.
function createActivity({ title, hours, timeframe }) {
  const timeframes = {};
  for (const name of TIMEFRAMES) {
    timeframes[name] = { current: 0, previous: 0 };
  }
  timeframes[timeframe].current = Number(hours);
  return { id: nextId(), title, timeframes };
}

// One more than the biggest id so far.
function nextId() {
  return Math.max(0, ...getState().activities.map((activity) => activity.id)) + 1;
}

/* ---------- Delete and edit: one listener on the grid for every card ---------- */

// Event delegation: the grid catches clicks from any card, even cards added later.
function handleGridClick(event) {
  const card = event.target.closest('[data-id]');
  if (!card) return;
  const id = Number(card.dataset.id);
  const action = event.target.closest('[data-action]')?.dataset.action;

  if (action === 'delete') {
    deleteActivity(id);
  } else if (action === 'edit') {
    update({ editingId: id }, `editing hours of #${id}`);
  }
}

// Remove one activity from state.
function deleteActivity(id) {
  const activities = getState().activities.filter((activity) => activity.id !== id);
  update({ activities, editingId: null }, `deleted #${id}`);
}

// In the hours input: Enter saves, Escape cancels.
function handleGridKeydown(event) {
  if (!event.target.matches('.card__input')) return;
  const id = getState().editingId;

  if (event.key === 'Enter') {
    saveHours(event.target.value);
    focusHours(id);
  } else if (event.key === 'Escape') {
    update({ editingId: null }, 'edit cancelled');
    focusHours(id);
  }
}

// Leaving the hours input saves it. ("blur" doesn't bubble; "focusout" does.)
function handleGridFocusout(event) {
  if (event.target.matches('.card__input')) {
    saveHours(event.target.value);
  }
}

// Store the edited hours for the current timeframe, then stop editing.
function saveHours(value) {
  const { editingId, activities, timeframe } = getState();
  // Enter saves, then the re-render removes the input, which can fire focusout too.
  // By then editingId is null, so the second save does nothing.
  if (editingId === null) return;

  const hours = Number(value);
  if (value === '' || !Number.isInteger(hours) || hours < 0) {
    update({ editingId: null }, 'edit cancelled: not a whole number');
    return;
  }
  const updated = activities.map((activity) =>
    activity.id === editingId ? withHours(activity, timeframe, hours) : activity,
  );
  update({ activities: updated, editingId: null }, `set #${editingId} to ${hours}hrs`);
}

// Return a copy of the activity with new current hours for one timeframe.
function withHours(activity, timeframe, hours) {
  const period = { ...activity.timeframes[timeframe], current: hours };
  return { ...activity, timeframes: { ...activity.timeframes, [timeframe]: period } };
}

/* ---------- Today's tasks: the UI changes only after the server answers ---------- */

// GET the tasks, showing loading first and an error if it fails.
async function loadTasks() {
  update({ tasksStatus: 'loading', tasksError: '', taskNotice: '' }, 'GET /todos');
  try {
    const tasks = await fetchTodos();
    update({ tasks, tasksStatus: 'ready' }, `loaded ${tasks.length} tasks`);
  } catch (error) {
    update({ tasksStatus: 'error', tasksError: error.message }, 'tasks failed');
  }
}

// POST a new task, then add the server's copy to the list.
async function handleTaskSubmit(event) {
  event.preventDefault();
  const input = taskForm.elements.todo;
  const text = input.value.trim();
  if (text === '' || getState().isAddingTask) return;

  update({ isAddingTask: true, taskNotice: '' }, 'POST /todos/add');
  try {
    const todo = await addTodo(text);
    const task = { ...todo, id: localTaskId(todo.id), isLocal: true };
    update({ tasks: [...getState().tasks, task], isAddingTask: false }, `added task #${task.id}`);
    input.value = '';
    removeItem(sessionStorage, DRAFT_KEY);
  } catch (error) {
    update({ isAddingTask: false, taskNotice: `couldn't add the task (${error.message})` }, 'add task failed');
  }
}

// Save the unfinished task text on every keystroke, for this tab only.
// The draft is not in state on purpose: then every keystroke would re-render the page.
function handleTaskInput(event) {
  saveJSON(sessionStorage, DRAFT_KEY, event.target.value);
}

// Put back the draft from before a refresh.
function restoreTaskDraft() {
  taskForm.elements.todo.value = loadJSON(sessionStorage, DRAFT_KEY, '');
}

// DummyJSON gives every new todo the same id (255), because nothing is really saved.
// Two added tasks would share an id, so give each one an id nobody else has.
function localTaskId(serverId) {
  const ids = getState().tasks.map((task) => task.id);
  return ids.includes(serverId) ? Math.max(...ids) + 1 : serverId;
}

// One listener for the whole list: toggle and delete buttons on every task.
function handleTaskClick(event) {
  const row = event.target.closest('[data-task-id]');
  const action = event.target.closest('[data-action]')?.dataset.action;
  if (!row || !action) return;

  const id = Number(row.dataset.taskId);
  if (getState().busyTaskIds.includes(id)) return; // still waiting for the last answer
  if (action === 'toggle') toggleTask(id);
  if (action === 'delete') removeTask(id);
}

// PUT done/not done. The checkbox only changes once the server says so.
async function toggleTask(id) {
  const task = findTask(id);
  markBusy(id, `PUT /todos/${id}`);
  try {
    const saved = await updateTodo(task, !task.completed);
    const tasks = getState().tasks.map((item) => (item.id === id ? { ...item, completed: saved.completed } : item));
    update({ tasks, busyTaskIds: withoutId(id), taskNotice: '' }, `task #${id} ${saved.completed ? 'done' : 'not done'}`);
  } catch (error) {
    update({ busyTaskIds: withoutId(id), taskNotice: `couldn't update task #${id} (${error.message})` }, 'toggle failed');
  }
}

// DELETE a task. It leaves the list only once the server confirms.
async function removeTask(id) {
  const task = findTask(id);
  markBusy(id, `DELETE /todos/${id}`);
  try {
    await deleteTodo(task);
    const tasks = getState().tasks.filter((item) => item.id !== id);
    update({ tasks, busyTaskIds: withoutId(id), taskNotice: '' }, `deleted task #${id}`);
  } catch (error) {
    update({ busyTaskIds: withoutId(id), taskNotice: `couldn't delete task #${id} (${error.message})` }, 'delete failed');
  }
}

// Mark a task as waiting for the server, so its buttons ignore clicks until it answers.
function markBusy(id, reason) {
  update({ busyTaskIds: [...getState().busyTaskIds, id] }, reason);
}

// The busy list without one id.
function withoutId(id) {
  return getState().busyTaskIds.filter((busyId) => busyId !== id);
}

// Find a task in state by id.
function findTask(id) {
  return getState().tasks.find((task) => task.id === id);
}

// The retry / reload buttons inside the tasks panel.
function handleTasksPanelClick(event) {
  if (event.target.closest('[data-action="retry-tasks"]')) loadTasks();
}

/* ---------- Weather: on load and on refresh only ---------- */

// GET Chennai's weather and keep the last good reading if it fails.
async function loadWeather() {
  const weather = getState().weather;
  update({ weather: { ...weather, status: 'loading', error: '' } }, 'GET weather');
  try {
    const reading = await fetchWeather();
    update({ weather: { ...reading, status: 'ready', error: '' } }, `weather: ${reading.label}`);
  } catch (error) {
    update({ weather: { ...getState().weather, status: 'error', error: error.message } }, 'weather failed');
  }
}

// The refresh and retry buttons in the weather panel.
function handleWeatherClick(event) {
  if (event.target.closest('[data-action="refresh-weather"]')) loadWeather();
}

/* ---------- Mock login ---------- */

// POST the username and password, keep the token in memory, then use it to ask who we are.
async function handleLoginSubmit(event) {
  event.preventDefault();
  const { username, password } = loginForm.elements;
  update({ session: { ...getState().session, status: 'loading', error: '' } }, 'POST /auth/login');
  try {
    const login = await logIn(username.value.trim(), password.value);
    accessToken = login.accessToken;
    const me = await fetchMe(accessToken);
    update({ session: { status: 'in', firstName: me.firstName, image: me.image, error: '' } }, `logged in as ${me.firstName}`);
  } catch (error) {
    accessToken = null;
    const message = error.message.endsWith('400') ? 'wrong username or password' : error.message;
    update({ session: { status: 'out', firstName: '', image: '', error: message } }, 'login failed');
  }
}

// Forget the token and show the login form again.
function handleLogout() {
  accessToken = null;
  update({ session: { status: 'out', firstName: '', image: '', error: '' } }, 'logged out');
}

/* ---------- Start ---------- */

// Load the activities, give each one an id, and draw the first screen.
async function loadActivities() {
  try {
    const data = await fetchActivities();
    const activities = data.map((activity, index) => ({ id: index + 1, ...activity }));
    update({ activities, status: 'ready' }, 'data.json loaded');
  } catch (error) {
    update({ status: 'error' }, `data.json failed: ${error.message}`);
  }
}

// Draw the first screen, then start all three loads at once.
function start() {
  setState({ timeframe: loadSavedTimeframe() }, 'timeframe from localStorage');
  restoreTaskDraft();
  render(getState());
  loadActivities();
  loadTasks();
  loadWeather();
}

timeframeGroup.addEventListener('click', handleTimeframeClick);
addForm.addEventListener('submit', handleAddSubmit);
grid.addEventListener('click', handleGridClick);
grid.addEventListener('keydown', handleGridKeydown);
grid.addEventListener('focusout', handleGridFocusout);
taskForm.addEventListener('submit', handleTaskSubmit);
taskForm.elements.todo.addEventListener('input', handleTaskInput);
taskList.addEventListener('click', handleTaskClick);
tasksPanel.addEventListener('click', handleTasksPanelClick);
weatherPanel.addEventListener('click', handleWeatherClick);
loginForm.addEventListener('submit', handleLoginSubmit);
logoutButton.addEventListener('click', handleLogout);
start();
