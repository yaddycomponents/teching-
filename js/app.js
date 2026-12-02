import { getState, setState } from './state.js';
import { render, renderGridMessage } from './render.js';
import { fetchActivities, fetchTodos } from './api.js';

// Change the state, then redraw everything from it.
function update(changes, reason) {
  setState(changes, reason);
  render(getState());
}

// Switch the timeframe when Daily, Weekly or Monthly is clicked.
function handleTimeframeClick(event) {
  const button = event.target.closest('[data-timeframe]');
  if (!button) return;
  const timeframe = button.dataset.timeframe;
  update({ timeframe }, `clicked ${button.textContent}`);
  localStorage.setItem('prefs', { timeframe });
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
  const tasks = await fetchTodos();
  update({ tasks }, 'tasks loaded');
}

// Load the activities, give each one an id, and draw the first screen.
async function start() {
  setState({ timeframe: loadSavedTimeframe() }, 'saved timeframe');
  render(getState());
  loadTasks();
  try {
    const data = await fetchActivities();
    const activities = data.map((activity, index) => ({ id: index + 1, ...activity }));
    update({ activities }, 'data.json loaded');
  } catch (error) {
    renderGridMessage(`Couldn't load data.json (${error.message}). Is Live Server running?`);
  }
}

document.querySelector('.profile__timeframes').addEventListener('click', handleTimeframeClick);
start();
