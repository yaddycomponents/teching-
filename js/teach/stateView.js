// Panel: the state object, with the keys that just changed lit up.
// The app doesn't tell us anything: we read its exported `state`, and look again
// whenever render() changes the page.
import { state } from '../app.js';
import { el } from './ui.js';

export const stateView = {
  id: 'state',
  title: 'state',
  caption: 'the one object the screen is drawn from. Change it, call render(), and the page follows.',
  mount,
};

let lastAction;
let json;

// Show the current state now, then again after every change.
function mount(body) {
  const formula = el('p', 'state__formula', 'UI = render(state)');
  lastAction = el('p', 'state__action', 'Last action: (page loaded)');
  json = el('pre', 'state__json');
  body.append(formula, lastAction, json);

  let before = snapshot();
  let reason = 'data.json loaded';
  draw(state, []);

  // Remember what was clicked, so we can say why the state changed.
  document.addEventListener('click', (event) => {
    const button = event.target.closest('main button');
    if (button) reason = `clicked ${button.textContent.trim()}`;
  }, true);

  // render() wrote to the page: compare the state with last time.
  const look = () => {
    const now = snapshot();
    const changedKeys = Object.keys(now).filter((key) => now[key] !== before[key]);
    before = now;
    const changed = changedKeys.join(', ') || 'nothing (it already had that value)';
    lastAction.textContent = `Last action: ${reason} → changed ${changed}`;
    flash(lastAction);
    draw(state, changedKeys);
    showFirstChange(body);
    reason = 'page update';
  };
  const main = document.querySelector('main');
  new MutationObserver(look).observe(main, { childList: true, subtree: true, attributeFilter: ['aria-pressed'] });
}

// Each key of the state as text, to spot which ones changed.
function snapshot() {
  return Object.fromEntries(Object.entries(state).map(([key, value]) => [key, JSON.stringify(value)]));
}

// Print each top-level key on its own line, highlighting the changed ones.
function draw(state, changedKeys) {
  const lines = Object.entries(state).map(([key, value]) => {
    const line = el('span', changedKeys.includes(key) ? 'state__key is-changed' : 'state__key');
    line.textContent = `  "${key}": ${format(value)},`;
    return line;
  });
  json.replaceChildren(el('span', 'state__key', '{'), ...lines, el('span', 'state__key', '}'));
}

// Restart an element's highlight animation, even if it is still running.
function flash(element) {
  element.classList.remove('is-changed');
  void element.offsetWidth;
  element.classList.add('is-changed');
}

// Scroll the panel so the first changed key is in view (the list can be long).
function showFirstChange(panel) {
  const line = json.querySelector('.is-changed');
  if (!line || panel.hidden) return;
  const box = panel.getBoundingClientRect();
  const row = line.getBoundingClientRect();
  if (row.top < box.top || row.bottom > box.bottom) {
    panel.scrollBy({ top: row.top - box.top - 60, behavior: 'smooth' });
  }
}

// Pretty-print a value, keeping each item of a list on one line so it fits the screen.
function format(value) {
  if (Array.isArray(value) && value.length > 0) {
    const items = value.map((item) => `    ${JSON.stringify(item)}`);
    return `[\n${items.join(',\n')}\n  ]`;
  }
  return JSON.stringify(value);
}
