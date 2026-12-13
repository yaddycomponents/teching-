// Turns state into DOM. No fetch() here: it only reads state and changes the page.

const grid = document.querySelector('#activity-grid');
const cardTemplate = document.querySelector('#activity-card');
const buttons = document.querySelectorAll('[data-timeframe]');
const taskList = document.querySelector('#task-list');
const taskTemplate = document.querySelector('#task-row');

const LAST = {
  daily: 'Yesterday',
  weekly: 'Last Week',
  monthly: 'Last Month',
};

// Draw the page from state: UI = render(state).
export function render(state) {
  // 1. Mark the button for the chosen timeframe.
  for (const button of buttons) {
    const isActive = button.dataset.timeframe === state.timeframe;
    button.classList.toggle('is-active', isActive);
    button.setAttribute('aria-pressed', String(isActive));
  }

  // 2. Make one card per activity, then put them all in the grid at once.
  const cards = state.activities.map((activity) => createCard(activity, state.timeframe));
  grid.replaceChildren(...cards);

  // 3. One row per task.
  renderTasks(state.tasks);
}

// Copy the <template> from index.html and fill it in for one activity.
function createCard(activity, timeframe) {
  const card = cardTemplate.content.firstElementChild.cloneNode(true);
  const { current, previous } = activity.timeframes[timeframe];

  card.classList.add(toClassName(activity.title));
  card.querySelector('.card__title').textContent = `${activity.titel}`;
  card.querySelector('.card__current').textContent = formatHours(current);
  card.querySelector('.card__previous').textContent = `${LAST[timeframe]} - ${formatHours(previous)}`;
  return card;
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
export function renderMessage(text) {
  const message = document.createElement('p');
  message.className = 'grid__message';
  message.textContent = text;
  grid.replaceChildren(message);
}

// 1 → "1hr", anything else → "32hrs".
function formatHours(hours) {
  return hours === 1 ? '1hr' : `${hours}hrs`;
}

// "Self Care" → "self-care", the card's colour class in css/cards.css.
function toClassName(title) {
  return title.toLowerCase().replace(/\s+/g, '-');
}
