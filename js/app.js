import { getState, setState } from './state.js';
import { render, focusHours } from './render.js';
import { fetchActivities } from './api.js';

const timeframeGroup = document.querySelector('.profile__timeframes');
const grid = document.querySelector('#activity-grid');
const addForm = document.querySelector('#add-form');

const TIMEFRAMES = ['daily', 'weekly', 'monthly'];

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

/* ---------- Start ---------- */

// Load the activities, give each one an id, and draw the first screen.
async function start() {
  render(getState());
  try {
    const data = await fetchActivities();
    const activities = data.map((activity, index) => ({ id: index + 1, ...activity }));
    update({ activities, status: 'ready' }, 'data.json loaded');
  } catch (error) {
    update({ status: 'error' }, `data.json failed: ${error.message}`);
  }
}

timeframeGroup.addEventListener('click', handleTimeframeClick);
addForm.addEventListener('submit', handleAddSubmit);
grid.addEventListener('click', handleGridClick);
grid.addEventListener('keydown', handleGridKeydown);
grid.addEventListener('focusout', handleGridFocusout);
start();
