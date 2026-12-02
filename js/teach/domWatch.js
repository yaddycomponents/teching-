// Panel: every DOM write the last render() made inside the grid.
import { bus } from '../bus.js';
import { getState } from '../state.js';
import { render, setRenderMode } from '../render.js';
import { el, isShowing } from './ui.js';

export const domWatch = {
  id: 'dom',
  title: 'dom_changes',
  caption: 'what render() just wrote into the grid. Each write is a change the browser has to process.',
  mount,
};

const MODES = {
  batched: 'grid.replaceChildren(...cards)',
  naive: 'grid.append(card) × each card',
};

let body;
let summary;
let history;
let mode = 'batched';
let renderNumber = 0;
let lastReason = 'page loaded';
const modeButtons = {};

// Build the controls, then watch the grid with a MutationObserver.
function mount(panelBody) {
  body = panelBody;
  summary = el('div', 'dom__summary');
  history = el('ol', 'dom__history');
  body.append(buildControls(), summary, el('h3', 'tl__group', 'renders'), history);
  summary.append(el('p', 'teach-muted', 'Change something in the app to see what render() writes.'));

  const grid = document.querySelector('#activity-grid');
  new MutationObserver(handleMutations).observe(grid, {
    childList: true,
    subtree: true,
    attributes: true,
    characterData: true,
  });
  bus.addEventListener('render', () => (renderNumber += 1));
  bus.addEventListener('state:change', ({ detail }) => (lastReason = detail.reason));
}

// Two mode buttons and a "render again" button.
function buildControls() {
  const controls = el('div', 'dom__controls');
  controls.append(el('span', 'teach-muted', 'render() writes with:'));
  for (const [name, code] of Object.entries(MODES)) {
    const button = el('button', 'teach-btn');
    button.type = 'button';
    button.append(el('strong', '', name), ` ${code}`);
    button.addEventListener('click', () => chooseMode(name));
    modeButtons[name] = button;
    controls.append(button);
  }
  const again = el('button', 'teach-btn teach-btn--go', '↻ render(state) again');
  again.type = 'button';
  again.addEventListener('click', () => {
    lastReason = 'render again, same state';
    render(getState());
  });
  controls.append(again);
  chooseMode('batched');
  return controls;
}

// Switch the app's render mode and light up the matching button.
function chooseMode(name) {
  mode = name;
  setRenderMode(name);
  for (const [key, button] of Object.entries(modeButtons)) {
    button.classList.toggle('is-on', key === name);
  }
}

// One callback per render: count the writes, list them and flash what was added.
function handleMutations(records) {
  const added = records.flatMap((record) => [...record.addedNodes]);
  const removed = records.flatMap((record) => [...record.removedNodes]);
  const writes = records.length;

  drawSummary(writes, added.length, removed.length);
  drawHistoryRow(writes, added.length, removed.length);
  if (isShowing(body)) flashNodes(added);
}

// The big numbers for the latest render.
function drawSummary(writes, added, removed) {
  summary.replaceChildren(
    stat(writes, writes === 1 ? 'DOM write' : 'DOM writes', writes > 1 ? 'is-bad' : 'is-good'),
    stat(`+${added}`, 'nodes added'),
    stat(`−${removed}`, 'nodes removed'),
    el('p', 'dom__mode', `${mode}: ${MODES[mode]}`),
  );
}

// One big number with a label under it.
function stat(value, label, className = '') {
  const box = el('div', `dom__stat ${className}`);
  box.append(el('strong', '', String(value)), el('span', '', label));
  return box;
}

// Add a line to the history, newest first, keeping the last 8.
function drawHistoryRow(writes, added, removed) {
  const row = el('li', 'dom__row');
  row.append(
    el('span', 'dom__num', `#${renderNumber}`),
    el('span', `dom__writes ${writes > 1 ? 'is-bad' : 'is-good'}`, `${writes} write${writes === 1 ? '' : 's'}`),
    el('span', '', `+${added} −${removed}`),
    el('span', 'teach-muted', `${mode} · ${lastReason}`),
  );
  history.prepend(row);
  while (history.children.length > 8) history.lastChild.remove();
}

// Draw a glowing outline over each added element. In naive mode they light up one by one.
function flashNodes(nodes) {
  const elements = nodes.filter((node) => node instanceof Element);
  elements.forEach((element, index) => {
    const box = element.getBoundingClientRect();
    const flash = el('div', 'teach-flash');
    flash.style.cssText = `top:${box.top}px;left:${box.left}px;width:${box.width}px;height:${box.height}px;animation-delay:${mode === 'naive' ? index * 90 : 0}ms`;
    flash.addEventListener('animationend', () => flash.remove());
    document.body.append(flash);
  });
}
