// My Day: keep everything the screen shows in one object (state),
// and draw the page from it with render(state).
import { render, renderMessage } from './render.js';
import { fetchActivities, fetchTodos } from './api.js';

// Everything the screen shows comes from this one object.
export const state = {
  timeframe: 'weekly',
  activities: [],
  tasks: [],
};

// Daily, Weekly or Monthly was clicked: change the state, then draw again.
function handleTimeframeClick(event) {
  const button = event.target.closest('[data-timeframe]');
  if (!button) return;
  state.timeframe = button.dataset.timeframe;
  render(state);
  localStorage.setItem('prefs', { timeframe: state.timeframe });
}

// The timeframe picked last time, or weekly the first time.
function loadSavedTimeframe() {
  try {
    return JSON.parse(localStorage.getItem('prefs')).timeframe;
  } catch {
    return 'weekly';
  }
}

// Load today's tasks from DummyJSON.
async function loadTasks() {
  state.tasks = await fetchTodos();
  render(state);
}

// Draw the empty page, load data.json, then draw the cards.
async function start() {
  state.timeframe = loadSavedTimeframe();
  render(state);
  loadTasks();
  try {
    state.activities = await fetchActivities();
    render(state);
  } catch (error) {
    renderMessage(`Couldn't load data.json (${error.message}). Is Live Server running?`);
  }
}

document.querySelector('.profile__timeframes').addEventListener('click', handleTimeframeClick);
start();
