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
    lastAction.textContent = `Last action: ${detail.reason} → changed ${detail.changedKeys.join(', ') || 'nothing'}`;
    draw(detail.state, detail.changedKeys);
  });
}

// Print each top-level key on its own block, highlighting the changed ones.
function draw(state, changedKeys) {
  const lines = Object.entries(state).map(([key, value]) => {
    const line = el('span', changedKeys.includes(key) ? 'state__key is-changed' : 'state__key');
    line.textContent = `  "${key}": ${format(value)},\n`;
    return line;
  });
  json.replaceChildren('{\n', ...lines, '}');
}

// Pretty-print a value, keeping each item of a list on one line so it fits the screen.
function format(value) {
  if (Array.isArray(value) && value.length > 0) {
    const items = value.map((item) => `    ${JSON.stringify(item)}`);
    return `[\n${items.join(',\n')}\n  ]`;
  }
  return JSON.stringify(value);
}
