// Panel: what the browser has stored for this site, exactly as stored.
import { bus } from '../bus.js';
import { el } from './ui.js';

export const storageView = {
  id: 'storage',
  title: 'storage',
  caption: 'localStorage, sessionStorage and cookies, side by side. Storage only holds strings: the raw value is the truth.',
  mount,
  onShow: draw,
};

let columns;

// Build the three columns and the try-it buttons; redraw on every storage change.
function mount(body) {
  columns = el('div', 'store');
  body.append(buildTryIt(), columns);
  draw();

  bus.addEventListener('storage:change', draw);
  window.addEventListener('storage', draw); // changes made in another tab
}

// Two buttons that store the same object two ways, so "[object Object]" can be seen.
function buildTryIt() {
  const row = el('div', 'dom__controls');
  row.append(el('span', 'teach-muted', 'try it:'));
  row.append(
    tryButton("setItem('demo', { n: 1 })", () => localStorage.setItem('demo', { n: 1 })),
    tryButton("setItem('demo', JSON.stringify({ n: 1 }))", () => localStorage.setItem('demo', JSON.stringify({ n: 1 }))),
    tryButton("removeItem('demo')", () => localStorage.removeItem('demo')),
  );
  return row;
}

// A button that runs one storage call, then redraws.
function tryButton(code, run) {
  const button = el('button', 'teach-btn');
  button.type = 'button';
  button.append(el('code', '', code));
  button.addEventListener('click', () => {
    run();
    draw();
  });
  return button;
}

// Redraw all three columns from what the browser has right now.
function draw() {
  columns.replaceChildren(
    storageColumn('localStorage', 'kept until cleared', localStorage),
    storageColumn('sessionStorage', 'this tab only, survives refresh', sessionStorage),
    cookieColumn(),
  );
}

// One column listing every key and its raw string value.
function storageColumn(name, note, storage) {
  const keys = Object.keys(storage).sort();
  const items = keys.map((key) => entry(key, storage.getItem(key)));
  return box(name, note, items);
}

// document.cookie is one long string; split it into name=value pairs.
function cookieColumn() {
  const pairs = document.cookie ? document.cookie.split('; ') : [];
  const items = pairs.map((pair) => {
    const [key, ...rest] = pair.split('=');
    return entry(key, rest.join('='));
  });
  return box('document.cookie', 'sent with every request to this site', items);
}

// A titled column, with "(empty)" when there's nothing in it.
function box(title, note, items) {
  const column = el('div', 'store__col');
  column.append(el('h3', 'store__title', title), el('p', 'teach-muted store__note', note));
  column.append(...(items.length ? items : [el('p', 'store__empty', '(empty)')]));
  return column;
}

// key → "raw string", flagged red when it's the classic mistake.
function entry(key, value) {
  const row = el('div', 'store__entry');
  const raw = el('code', 'store__value', `"${value}"`); // exactly the string that's stored
  if (value === '[object Object]') {
    row.classList.add('is-bad');
    row.append(el('span', 'store__key', key), raw, el('span', 'store__warn', '✗ an object was saved without JSON.stringify'));
  } else {
    row.append(el('span', 'store__key', key), raw);
  }
  return row;
}
