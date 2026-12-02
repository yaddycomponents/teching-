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
