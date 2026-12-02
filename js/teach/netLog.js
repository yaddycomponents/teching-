// Panel: every request the app made through request(), live.
import { bus } from '../bus.js';
import { el, ms, bytes } from './ui.js';

export const netLog = {
  id: 'network',
  title: 'network',
  caption: 'every request the app sends through request(). Watch a row go loading → success or error.',
  mount,
};

let table;
let totals;
const rows = new Map(); // request id → its row element
const entries = []; // finished requests, for the totals

// Build the table and listen for request:start, request:end and request:skip.
function mount(body) {
  totals = el('p', 'net__totals', 'idle · no requests yet');
  table = el('ol', 'net__table');
  const clear = el('button', 'teach-btn', 'clear');
  clear.type = 'button';
  clear.addEventListener('click', clearLog);

  const head = el('div', 'net__head');
  head.append(totals, clear);
  body.append(head, header(), table);

  bus.addEventListener('request:start', ({ detail }) => addRow(detail, 'loading'));
  bus.addEventListener('request:end', ({ detail }) => finishRow(detail));
  bus.addEventListener('request:skip', ({ detail }) => addRow(detail, 'skipped'));
}

// The column titles.
function header() {
  const row = el('div', 'net__row net__row--header');
  for (const title of ['method', 'url', 'state', 'status', 'time', 'size']) row.append(el('span', '', title));
  return row;
}

// Add a row for a request that just started (or was skipped).
function addRow({ id, method, url, reason }, state) {
  const row = el('li', `net__row is-${state}`);
  row.append(
    el('span', `net__method net__method--${method.toLowerCase()}`, method),
    urlCell(url),
    el('span', 'net__state', state === 'skipped' ? 'no request – local only' : 'loading'),
    el('span', 'net__status', state === 'skipped' ? '—' : '…'),
    el('span', 'net__time', state === 'skipped' ? '0 ms' : '…'),
    el('span', 'net__size', state === 'skipped' ? reason : '…'),
  );
  rows.set(id, row);
  table.prepend(row);
  drawTotals();
}

// Fill in status, time and size, and move the badge to success or error.
function finishRow({ id, ok, status, duration, size, error }) {
  const row = rows.get(id);
  if (!row) return;
  const state = ok ? 'success' : 'error';
  row.className = `net__row is-${state}`;
  row.querySelector('.net__state').textContent = state;
  row.querySelector('.net__status').textContent = status === 0 ? `✗ ${error}` : String(status);
  row.querySelector('.net__time').textContent = ms(duration);
  row.querySelector('.net__size').textContent = bytes(size);
  entries.push({ duration, size });
  drawTotals();
}

// The URL without its scheme, with the host dimmed so the path stands out.
function urlCell(url) {
  const { host, pathname, search } = new URL(url, location.href);
  const cell = el('span', 'net__url');
  cell.title = url;
  cell.append(el('span', 'net__host', host === location.host ? '' : host), `${pathname}${search}`);
  return cell;
}

// "7 requests · 12.4 KB · 3.2 s", like the bottom of DevTools' Network tab.
function drawTotals() {
  const pending = [...rows.values()].filter((row) => row.classList.contains('is-loading')).length;
  const size = entries.reduce((sum, entry) => sum + entry.size, 0);
  const time = entries.reduce((sum, entry) => sum + entry.duration, 0);
  totals.textContent = `${rows.size} requests · ${pending} in flight · ${bytes(size)} · ${ms(time)} total`;
}

// Empty the table.
function clearLog() {
  rows.clear();
  entries.length = 0;
  table.replaceChildren();
  totals.textContent = 'idle · no requests yet';
}
