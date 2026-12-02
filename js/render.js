import { announce } from './bus.js';

// No fetch() in this file: it only turns state into DOM.

const grid = document.querySelector('#activity-grid');
const cardTemplate = document.querySelector('#activity-card');
const timeframeButtons = document.querySelectorAll('[data-timeframe]');
const avatar = document.querySelector('.profile__avatar');
const profileName = document.querySelector('.profile__name');
const command = document.querySelector('.prompt__command');
const renderLog = document.querySelector('.render-log');
const taskList = document.querySelector('#task-list');
const taskTemplate = document.querySelector('#task-row');

const PREVIOUS_LABELS = {
  daily: 'Yesterday',
  weekly: 'Last Week',
  monthly: 'Last Month',
};

// Draw the whole screen from state. UI = render(state).
export function render(state) {
  const startedAt = performance.now();
  renderCommand(state);
  renderProfile(state.user);
  renderTimeframeButtons(state.timeframe);
  renderActivities(state.activities, state.timeframe);
  renderTasks(state.tasks);
  const duration = performance.now() - startedAt;

  renderLogLine(state.activities.length, duration);
  announce('render', { cards: state.activities.length, duration });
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

// Empty the grid, then add one card per activity.
function renderActivities(activities, timeframe) {
  const isFirstFill = grid.childElementCount === 0;
  grid.textContent = '';
  activities.forEach((activity, index) => {
    const card = createCard(activity, timeframe, index);
    card.classList.toggle('is-entering', isFirstFill);
    grid.append(card);
  });
}

// Copy the <template> and fill it in for one activity.
function createCard(activity, timeframe, index) {
  const card = cardTemplate.content.firstElementChild.cloneNode(true);
  const { current, previous } = activity.timeframes[timeframe];

  card.dataset.id = activity.id;
  card.classList.add(toSlug(activity.title));
  card.style.setProperty('--i', index);
  card.querySelector('.card__title').textContent = `${activity.titel}`;
  fillHours(card.querySelector('.card__current'), current);
  card.querySelector('.card__previous').textContent = `${PREVIOUS_LABELS[timeframe]} - ${formatHours(previous)}`;
  fillDelta(card.querySelector('.card__delta'), current - previous);
  fillBars(card, current, previous);
  return card;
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

// Write the line under the grid: how many cards render() drew and how fast.
function renderLogLine(cardCount, duration) {
  renderLog.replaceChildren(
    span('tick', '✓'),
    ` render(state) · ${cardCount} cards · ${duration.toFixed(1)} ms`,
  );
}

// Draw today's tasks, one row each.
function renderTasks(tasks) {
  const rows = tasks.map((task) => {
    const row = taskTemplate.content.firstElementChild.cloneNode(true);
    row.classList.toggle('is-done', task.completed);
    row.querySelector('.task__text').textContent = task.todo;
    return row;
  });
  taskList.replaceChildren(...rows);
}

// Show a message in place of the cards, e.g. when data.json didn't load.
export function renderGridMessage(message) {
  const paragraph = document.createElement('p');
  paragraph.className = 'grid__message';
  paragraph.textContent = message;
  grid.replaceChildren(paragraph);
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
