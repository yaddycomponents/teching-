// Panel: the state object, with the keys that just changed lit up.
import { bus } from '../bus.js';
import { getState } from '../state.js';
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

  draw(getState(), []);
  bus.addEventListener('state:change', ({ detail }) => {
    const changed = detail.changedKeys.join(', ') || 'nothing (it already had that value)';
    lastAction.textContent = `Last action: ${detail.reason} → changed ${changed}`;
    flash(lastAction);
    draw(detail.state, detail.changedKeys);
    showFirstChange(body);
  });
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
