import { announce } from './bus.js';

// No fetch() in this file: it only turns state into DOM.

const grid = document.querySelector('#activity-grid');
const cardTemplate = document.querySelector('#activity-card');
const timeframeButtons = document.querySelectorAll('[data-timeframe]');
const avatar = document.querySelector('.profile__avatar');
const profileName = document.querySelector('.profile__name');
const command = document.querySelector('.prompt__command');
const renderLog = document.querySelector('.render-log');
const addForm = document.querySelector('#add-form');
const tasksState = document.querySelector('.tasks__state');
const taskList = document.querySelector('#task-list');
const tasksNotice = document.querySelector('.tasks__notice');
const taskForm = document.querySelector('#task-form');
const taskTemplate = document.querySelector('#task-row');
const weatherBox = document.querySelector('.weather');
const loginForm = document.querySelector('#login-form');
const greeting = document.querySelector('.greeting');
const sessionBadge = document.querySelector('.session__badge');

const PREVIOUS_LABELS = {
  daily: 'Yesterday',
  weekly: 'Last Week',
  monthly: 'Last Month',
};

// 'batched' writes the grid once. 'naive' writes it card by card (for the DOM changes panel).
let renderMode = 'batched';

// Ids of the cards on screen after the last render, so new cards can animate in.
let shownIds = new Set();

// Draw the whole screen from state. UI = render(state).
export function render(state) {
  const startedAt = performance.now();
  renderCommand(state);
  renderProfile(state.user);
  renderTimeframeButtons(state.timeframe);
  renderGrid(state);
  renderFormErrors(state.formErrors);
  renderTasks(state);
  renderWeather(state.weather);
  renderSession(state.session);
  const duration = performance.now() - startedAt;

  renderLogLine(state.activities.length, duration);
  announce('render', { cards: state.activities.length, duration, mode: renderMode });
}

// Choose how render() writes the cards: 'batched' or 'naive'.
export function setRenderMode(mode) {
  renderMode = mode;
}

// Put keyboard focus back on a card's hours, e.g. after Enter or Escape.
export function focusHours(id) {
  grid.querySelector(`[data-id="${id}"] [data-action="edit"]`)?.focus();
}

// Spell the current state out as a terminal command, flags and all.
function renderCommand(state) {
  const firstName = state.user.name.split(' ')[0].toLowerCase();
  command.replaceChildren(
    'my-day report ',
    span('flag', '--user='),
    span('value', firstName),
    ' ',
    span('flag', '--timeframe='),
    span('value', state.timeframe),
  );
}

// Show the user's name and initials in the profile card.
function renderProfile(user) {
  profileName.textContent = user.name;
  avatar.textContent = toInitials(user.name);
}

// Highlight the button for the current timeframe.
function renderTimeframeButtons(timeframe) {
  for (const button of timeframeButtons) {
    const isActive = button.dataset.timeframe === timeframe;
    button.classList.toggle('is-active', isActive);
    button.setAttribute('aria-pressed', String(isActive));
  }
}

// Fill the grid: a message while loading, on error or when empty; otherwise the cards.
function renderGrid(state) {
  if (state.status === 'loading') {
    grid.replaceChildren(message('loading data.json…'));
    return;
  }
  if (state.status === 'error') {
    grid.replaceChildren(message("✗ couldn't load data.json. Is Live Server running?", 'is-error'));
    return;
  }
  if (state.activities.length === 0) {
    grid.replaceChildren(message('no activities left. Add one below ↓'));
    shownIds = new Set();
    return;
  }

  const cards = buildCards(state);
  if (renderMode === 'naive') {
    writeCardByCard(cards);
  } else {
    grid.replaceChildren(...cards);
  }
  const input = grid.querySelector('.card__input');
  input?.focus();
  input?.select();
}

// Build every card in memory first. Nothing is on the page yet.
function buildCards(state) {
  let newCount = 0;
  const cards = state.activities.map((activity) => {
    const card = createCard(activity, state);
    if (!shownIds.has(activity.id)) {
      card.classList.add('is-entering');
      card.style.setProperty('--i', newCount++);
    }
    return card;
  });
  shownIds = new Set(state.activities.map((activity) => activity.id));
  return cards;
}

// The slow way, on purpose: empty the grid, then write one card at a time.
function writeCardByCard(cards) {
  grid.textContent = '';
  for (const card of cards) {
    grid.append(card);
  }
}

// Copy the <template> and fill it in for one activity.
function createCard(activity, state) {
  const card = cardTemplate.content.firstElementChild.cloneNode(true);
  const { current, previous } = activity.timeframes[state.timeframe];

  card.dataset.id = activity.id;
  card.classList.add(toSlug(activity.title));
  card.querySelector('.card__title').textContent = activity.title;
  card.querySelector('.card__delete').setAttribute('aria-label', `Delete ${activity.title}`);
  card.querySelector('.card__previous').textContent = `${PREVIOUS_LABELS[state.timeframe]} - ${formatHours(previous)}`;
  fillDelta(card.querySelector('.card__delta'), current - previous);
  fillBars(card, current, previous);

  const hours = card.querySelector('.card__current');
  if (activity.id === state.editingId) {
    hours.replaceWith(createHoursInput(activity.title, current));
  } else {
    fillHours(hours, current);
    hours.setAttribute('aria-label', `${formatHours(current)}. Edit hours for ${activity.title}`);
  }
  return card;
}

// A labelled number input that takes the place of the hours while editing.
function createHoursInput(title, hours) {
  const label = document.createElement('label');
  label.className = 'card__edit';
  const input = document.createElement('input');
  input.className = 'card__input';
  input.type = 'number';
  input.min = '0';
  input.step = '1';
  input.value = hours;
  label.append(span('visually-hidden', `Hours for ${title}`), input, span('card__hint', '↵ save · esc cancel'));
  return label;
}

// Write "32hrs" as two spans, so the number and the unit can be styled apart.
function fillHours(element, hours) {
  const [, number, unit] = formatHours(hours).match(/(\d+)(\D+)/);
  element.replaceChildren(span('card__num', number), span('card__unit', unit));
}

// Show the change since last period as a chip: ▲ 2hrs, ▼ 4hrs or = same.
function fillDelta(chip, change) {
  if (change === 0) {
    chip.textContent = '= same';
    return;
  }
  chip.textContent = `${change > 0 ? '▲' : '▼'} ${formatHours(Math.abs(change))}`;
  chip.classList.add(change > 0 ? 'is-up' : 'is-down');
}

// Size the two bars so the bigger of the two periods fills the width.
function fillBars(card, current, previous) {
  const biggest = Math.max(current, previous, 1);
  card.style.setProperty('--now', `${(current / biggest) * 100}%`);
  card.style.setProperty('--before', `${(previous / biggest) * 100}%`);
}

// Show each form error under its field, and mark the field as invalid.
function renderFormErrors(formErrors) {
  for (const name of ['title', 'hours']) {
    const error = formErrors[name] ?? '';
    document.querySelector(`#add-${name}-error`).textContent = error ? `✗ ${error}` : '';
    addForm.elements[name].toggleAttribute('aria-invalid', Boolean(error));
  }
}

/* ---------- Today's tasks ---------- */

// Draw the tasks panel: loading, error or empty message, or the list.
function renderTasks(state) {
  const focused = rememberTaskFocus();
  tasksState.replaceChildren();
  taskList.replaceChildren();

  if (state.tasksStatus === 'loading') {
    tasksState.append(loadingRows(), message('GET /todos?limit=5&delay=1500 … waiting for the server'));
  } else if (state.tasksStatus === 'error') {
    tasksState.append(message(`✗ ${state.tasksError}`, 'is-error'), retryButton('retry-tasks', '↻ retry'));
  } else if (state.tasks.length === 0) {
    tasksState.append(message('No tasks for today'), retryButton('retry-tasks', '↻ reload from server'));
  } else {
    taskList.replaceChildren(...state.tasks.map((task) => createTaskRow(task, state.busyTaskIds.includes(task.id))));
  }

  tasksNotice.textContent = state.taskNotice ? `✗ ${state.taskNotice}` : '';
  const addButton = taskForm.querySelector('button');
  addButton.disabled = state.isAddingTask;
  addButton.textContent = state.isAddingTask ? 'adding…' : '▶ add';
  restoreTaskFocus(focused);
}

// Copy the task <template> and fill it in for one todo.
function createTaskRow(task, isBusy) {
  const row = taskTemplate.content.firstElementChild.cloneNode(true);
  row.dataset.taskId = task.id;
  row.classList.toggle('is-done', task.completed);
  row.classList.toggle('is-busy', isBusy);
  row.setAttribute('aria-busy', String(isBusy));
  row.querySelector('.task__text').textContent = task.todo;
  row.querySelector('.task__local').hidden = !task.isLocal;

  const check = row.querySelector('.task__check');
  check.setAttribute('aria-pressed', String(task.completed));
  check.setAttribute('aria-label', `Done: ${task.todo}`);
  row.querySelector('.task__delete').setAttribute('aria-label', `Delete task: ${task.todo}`);
  return row;
}

// Three shimmering placeholder rows while the tasks load.
function loadingRows() {
  const rows = document.createElement('div');
  rows.className = 'skeleton';
  rows.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 3; i++) rows.append(span('skeleton__row', ''));
  return rows;
}

// Which task button had focus before the list was rebuilt?
function rememberTaskFocus() {
  const active = document.activeElement;
  const row = active?.closest?.('[data-task-id]');
  return row ? { id: row.dataset.taskId, action: active.dataset.action } : null;
}

// Put focus back on the same button in the rebuilt list, if it's still there.
function restoreTaskFocus(focused) {
  if (!focused) return;
  taskList.querySelector(`[data-task-id="${focused.id}"] [data-action="${focused.action}"]`)?.focus();
}

/* ---------- Weather ---------- */

// Draw Chennai's weather: loading, error, or temperature and label.
function renderWeather(weather) {
  const refresh = weatherBox.closest('.panel').querySelector('[data-action="refresh-weather"]');
  refresh.disabled = weather.status === 'loading';

  if (weather.status === 'loading' && weather.temperature === null) {
    weatherBox.replaceChildren(message('GET api.open-meteo.com …'));
    return;
  }
  if (weather.status === 'error' && weather.temperature === null) {
    weatherBox.replaceChildren(message(`✗ ${weather.error}`, 'is-error'), retryButton('refresh-weather', '↻ retry'));
    return;
  }

  const reading = document.createElement('div');
  reading.className = `weather__reading ${weather.status === 'loading' ? 'is-stale' : ''}`.trim();
  reading.append(
    span('weather__temp', `${Math.round(weather.temperature)}`),
    span('weather__unit', '°C'),
    span('weather__label', weather.label),
  );
  const time = span('weather__time', weather.status === 'error' ? `✗ refresh failed · showing ${toClock(weather.time)} UTC` : `updated ${toClock(weather.time)} UTC`);
  weatherBox.replaceChildren(reading, time);
}

// "2026-12-02T05:15" → "05:15".
function toClock(isoTime) {
  return isoTime.slice(11, 16);
}

/* ---------- Session ---------- */

// Show the login form, or the greeting once logged in.
function renderSession(session) {
  const isIn = session.status === 'in';
  loginForm.hidden = isIn;
  greeting.hidden = !isIn;
  sessionBadge.textContent = isIn ? '● signed in' : '○ signed out';
  sessionBadge.classList.toggle('is-in', isIn);

  const submit = loginForm.querySelector('button');
  submit.disabled = session.status === 'loading';
  submit.textContent = session.status === 'loading' ? 'logging in…' : '▶ log in';
  loginForm.querySelector('.login__error').textContent = session.error ? `✗ ${session.error}` : '';

  if (isIn) {
    greeting.querySelector('.greeting__hello').textContent = `hi, ${session.firstName} 👋`;
    greeting.querySelector('.greeting__avatar').src = session.image;
  }
}

// A small soft button that the app's click listeners recognise by data-action.
function retryButton(action, text) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'btn-soft';
  button.dataset.action = action;
  button.textContent = text;
  return button;
}

// Write the line under the grid: how many cards render() drew and how fast.
function renderLogLine(cardCount, duration) {
  renderLog.replaceChildren(
    span('tick', '✓'),
    ` render(state) · ${cardCount} cards · ${duration.toFixed(1)} ms`,
  );
}

// A one-line message that fills the grid's width.
function message(text, className = '') {
  return span(`grid__message ${className}`.trim(), text);
}

// 1 → "1hr", anything else → "32hrs".
export function formatHours(hours) {
  return hours === 1 ? '1hr' : `${hours}hrs`;
}

// A <span> with a class and some text.
function span(className, text) {
  const node = document.createElement('span');
  node.className = className;
  node.textContent = text;
  return node;
}

// "Self Care" → "self-care", used as the card's colour class.
function toSlug(title) {
  return title.trim().toLowerCase().replace(/\s+/g, '-');
}

// "Jeremy Robson" → "JR".
function toInitials(name) {
  return name
    .split(' ')
    .map((word) => word[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}
