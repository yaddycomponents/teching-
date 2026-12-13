// My Day: keep everything the screen shows in one object (state),
// and draw the page from it with render(state).
import { render, renderMessage } from './render.js';
import { fetchActivities } from './api.js';

// Everything the screen shows comes from this one object.
export const state = {
  timeframe: 'weekly',
  activities: [],
};

// Daily, Weekly or Monthly was clicked: change the state, then draw again.
function handleTimeframeClick(event) {
  const button = event.target.closest('[data-timeframe]');
  if (!button) return;
  state.timeframe = button.dataset.timeframe;
  render(state);
}

// Draw the empty page, load data.json, then draw the cards.
async function start() {
  render(state);
  try {
    state.activities = await fetchActivities();
    render(state);
  } catch (error) {
    renderMessage(`Couldn't load data.json (${error.message}). Is Live Server running?`);
  }
}

document.querySelector('.profile__timeframes').addEventListener('click', handleTimeframeClick);
start();
