// Panel: the path a click travelled, down (capture) and back up (bubble).
import { el } from './ui.js';

export const eventPath = {
  id: 'events',
  title: 'event_path',
  caption: 'a click travels down from window to the element you clicked, then bubbles back up. The grid catches it on the way up.',
  mount,
};

let view;
let capturedAt = 0;

// Listen to every click twice on document: once going down, once coming back up.
function mount(body) {
  view = el('div', 'path');
  view.append(el('p', 'teach-muted', 'Click anywhere on a card: its title, the hours, the ✕…'));
  body.append(view);

  document.addEventListener('click', handleCapture, { capture: true });
  document.addEventListener('click', handleBubble);
}

// Going down: note when document saw it first.
function handleCapture(event) {
  if (isGridClick(event)) capturedAt = performance.now();
}

// Coming back up: the trip is over, so draw it.
function handleBubble(event) {
  if (isGridClick(event)) draw(event);
}

// Only clicks inside the activity grid are part of this lesson.
function isGridClick(event) {
  return event.target instanceof Element && event.target.closest('#activity-grid') !== null;
}

// Two columns: capture (window → target) and bubble (target → window).
function draw(event) {
  const path = event.composedPath();
  const grid = document.querySelector('#activity-grid');
  const down = [...path].reverse();
  const up = path;
  const tripTime = performance.now() - capturedAt;

  const capture = column('↓ capture', 'window to target', down, grid, 0, 'down');
  const bubble = column('↑ bubble', 'target back to window', up, grid, down.length, 'up');
  const columns = el('div', 'path__columns');
  columns.append(capture, bubble);

  const card = event.target.closest('[data-id]');
  const facts = el('div', 'path__facts');
  facts.append(
    fact('event.target', describe(event.target)),
    fact("closest('[data-id]')", card ? describe(card) : 'null (not inside a card)'),
    fact('listeners on the grid', '1, for every card'),
    fact('round trip', `${tripTime.toFixed(2)} ms`),
  );
  view.replaceChildren(facts, columns);
}

// One column of steps, each delayed so the trip plays out in order.
function column(title, subtitle, nodes, grid, delayOffset, direction) {
  const box = el('div', `path__col path__col--${direction}`);
  box.append(el('h3', 'path__title', title), el('p', 'teach-muted', subtitle));
  const list = el('ol', 'path__list');
  nodes.forEach((node, index) => {
    const step = el('li', 'path__step', describe(node));
    step.style.animationDelay = `${(delayOffset + index) * 70}ms`;
    if (node === grid && direction === 'up') {
      step.classList.add('is-listener');
      step.append(el('span', 'path__tag', '★ grid listener runs here'));
    }
    if (node === document) {
      step.append(el('span', 'path__tag path__tag--muted', direction === 'down' ? 'capture listener' : 'bubble listener'));
    }
    if (index === (direction === 'down' ? nodes.length - 1 : 0)) step.classList.add('is-target');
    list.append(step);
  });
  box.append(list);
  return box;
}

// A "name: value" line.
function fact(name, value) {
  const line = el('p', 'path__fact');
  line.append(el('span', 'teach-muted', name), el('code', '', value));
  return line;
}

// Describe a node like a CSS selector: button.card__delete[data-action=delete].
function describe(node) {
  if (node === window) return 'window';
  if (node === document) return 'document';
  let text = node.tagName.toLowerCase();
  if (node.id) text += `#${node.id}`;
  const classes = [...node.classList].filter((name) => name !== 'is-entering').slice(0, 2);
  if (classes.length) text += `.${classes.join('.')}`;
  if (node.dataset.id) text += `[data-id="${node.dataset.id}"]`;
  if (node.dataset.action) text += `[data-action="${node.dataset.action}"]`;
  return text;
}
