// A small DevTools docked under the todo app, for teaching. It only shows with
// ?teach=1 (the studio's "teach" button). The app never imports this file.
//
//   Network      every request to the pretend server: method, status, time, body
//   DOM changes  every write JavaScript made to the page (a MutationObserver)
//   Hide         change how .todo.is-hidden hides: display, visibility or opacity
import { network, history, setSpeed, resetDatabase } from './api.js';

const TEACH = new URLSearchParams(location.search).get('teach') !== '0';

// ── tiny DOM helper ──────────────────────────────────────

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// ── the dock ─────────────────────────────────────────────

const dock = el('section', 'dt');
const panels = {};
const tabs = {};
const highlight = el('div', 'dt-highlight');
highlight.hidden = true;

function buildDock() {
  const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'todo/devtools.css' });
  document.head.append(link);
  dock.setAttribute('aria-label', 'DevTools');

  const bar = el('div', 'dt__tabs');
  bar.setAttribute('role', 'tablist');
  for (const [id, title, build] of [
    ['network', 'Network', buildNetwork],
    ['dom', 'DOM changes', buildDomChanges],
    ['hide', 'Hide', buildHide],
  ]) {
    const tab = el('button', 'dt__tab', title);
    tab.type = 'button';
    tab.setAttribute('role', 'tab');
    tab.addEventListener('click', () => show(id));
    bar.append(tab);
    tabs[id] = tab;
    panels[id] = el('div', 'dt__panel');
    panels[id].setAttribute('role', 'tabpanel');
    build(panels[id]);
  }
  dock.append(bar, ...Object.values(panels));
  document.body.append(dock, highlight);
  document.documentElement.classList.add('has-devtools');
  show('network');
}

function show(id) {
  for (const key of Object.keys(panels)) {
    panels[key].hidden = key !== id;
    tabs[key].setAttribute('aria-selected', String(key === id));
  }
}

// A count on a tab, like the red badge DevTools shows.
function badge(id, count) {
  tabs[id].dataset.count = count || '';
}

// ── Network ──────────────────────────────────────────────

const requests = new Map(); // id → { detail, row, response }
let selectedId = null;
let netRows;
let netDetail;
let netSummary;
let lastResponse = { at: -Infinity };

function buildNetwork(panel) {
  const toolbar = el('div', 'dt__toolbar');
  const clear = toolButton('Clear', clearNetwork);
  const speed = el('select', 'dt__select');
  speed.setAttribute('aria-label', 'Throttling');
  for (const [value, label] of [['fast', 'No throttling'], ['slow', 'Slow 3G'], ['offline', 'Offline']]) {
    speed.append(Object.assign(el('option', '', label), { value }));
  }
  speed.addEventListener('change', () => {
    setSpeed(speed.value);
    toolbar.classList.toggle('is-offline', speed.value === 'offline');
  });
  const reset = toolButton('Reset data', () => {
    resetDatabase();
    location.reload();
  });
  netSummary = el('span', 'dt__summary');
  toolbar.append(clear, el('span', 'dt__sep'), speed, reset, netSummary);

  const table = el('div', 'net');
  const head = el('div', 'net__row net__row--head');
  for (const title of ['Name', 'Method', 'Status', 'Time', 'Waterfall']) head.append(el('span', '', title));
  netRows = el('div', 'net__rows');
  table.append(head, netRows);

  netDetail = el('div', 'net__detail');
  netDetail.append(el('p', 'dt__empty', 'Click a request to see what was sent and what came back.'));

  const split = el('div', 'dt__split');
  split.append(table, netDetail);
  panel.append(toolbar, split);
  updateSummary();

  // The app's first GET went out before this dock existed: replay it.
  for (const { type, detail } of history) (type === 'request' ? addRequest : finishRequest)(detail);
  network.addEventListener('request', ({ detail }) => addRequest(detail));
  network.addEventListener('response', ({ detail }) => finishRequest(detail));
}

function addRequest(detail) {
  const row = el('button', 'net__row is-pending');
  row.type = 'button';
  const bar = el('span', 'net__bar');
  const wrap = el('span', 'net__waterfall');
  wrap.append(bar);
  row.append(
    el('span', 'net__name', detail.url),
    el('span', `net__method net__method--${detail.method.toLowerCase()}`, detail.method),
    el('span', 'net__status', '(pending)'),
    el('span', 'net__time', '…'),
    wrap,
  );
  row.addEventListener('click', () => selectRequest(detail.id));
  netRows.append(row);
  netRows.scrollTop = netRows.scrollHeight;
  requests.set(detail.id, { detail, row, response: null });
  updateSummary();
  if (selectedId === null || requests.get(selectedId)?.response) selectRequest(detail.id);
}

function finishRequest(response) {
  const entry = requests.get(response.id);
  lastResponse = { ...response, at: performance.now() };
  if (!entry) return;
  entry.response = response;
  const failed = response.status === 0 || response.status >= 400;
  entry.row.classList.remove('is-pending');
  entry.row.classList.toggle('is-failed', failed);
  entry.row.querySelector('.net__status').textContent = response.status === 0 ? '(failed)' : response.status;
  entry.row.querySelector('.net__time').textContent = `${response.time} ms`;
  entry.row.querySelector('.net__bar').style.width = `${Math.min(100, (response.time / 2400) * 100)}%`;
  updateSummary();
  if (selectedId === response.id) selectRequest(response.id);
}

function selectRequest(id) {
  selectedId = id;
  const { detail, response } = requests.get(id);
  requests.forEach((entry, key) => entry.row.classList.toggle('is-selected', key === id));

  const status = response ? (response.status === 0 ? 'failed: no connection' : response.status) : 'waiting for the server…';
  netDetail.replaceChildren(
    section('General', [
      ['Request URL', detail.url],
      ['Request Method', detail.method],
      ['Status Code', status],
    ]),
  );
  if (detail.body !== undefined) netDetail.append(codeSection('Payload', detail.body));
  if (response) netDetail.append(codeSection('Response', response.data ?? '(no content)'));
}

function section(title, pairs) {
  const box = el('div', 'net__section');
  box.append(el('p', 'net__heading', title));
  for (const [key, value] of pairs) {
    const line = el('p', 'net__pair');
    line.append(el('span', 'net__key', `${key}:`), el('span', '', ` ${value}`));
    box.append(line);
  }
  return box;
}

function codeSection(title, value) {
  const box = el('div', 'net__section');
  box.append(el('p', 'net__heading', title), el('pre', 'net__json', typeof value === 'string' ? value : JSON.stringify(value, null, 2)));
  return box;
}

function clearNetwork() {
  requests.clear();
  selectedId = null;
  netRows.replaceChildren();
  netDetail.replaceChildren(el('p', 'dt__empty', 'Click a request to see what was sent and what came back.'));
  updateSummary();
}

function updateSummary() {
  const all = [...requests.values()];
  const bytes = all.reduce((sum, { response }) => sum + (response?.size ?? 0), 0);
  netSummary.textContent = `${all.length} request${all.length === 1 ? '' : 's'} · ${(bytes / 1000).toFixed(1)} kB`;
  badge('network', all.filter(({ response }) => !response).length);
}

// ── DOM changes ──────────────────────────────────────────

let domList;
let domCount = 0;
let domSummary;

function buildDomChanges(panel) {
  const toolbar = el('div', 'dt__toolbar');
  domSummary = el('span', 'dt__summary');
  toolbar.append(
    toolButton('Clear', () => {
      domList.replaceChildren();
      domCount = 0;
      updateDomSummary();
    }),
    el('span', 'dt__sep'),
    el('span', 'dt__hint', 'Every change JavaScript made to the page. Hover a row to find the element.'),
    domSummary,
  );
  domList = el('ol', 'dom');
  panel.append(toolbar, domList);
  updateDomSummary();

  const root = document.querySelector('.todo-app');
  new MutationObserver(handleMutations).observe(root, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeOldValue: true,
    characterData: true,
    attributeFilter: ['class', 'style', 'disabled', 'aria-pressed', 'data-id'],
  });
}

function handleMutations(records) {
  const cause = performance.now() - lastResponse.at < 40 ? `after ${lastResponse.method} ${lastResponse.url} · ${lastResponse.status || 'failed'}` : '';
  const lines = records.flatMap(describeRecord).filter(Boolean);
  if (!lines.length) return;
  const group = el('li', 'dom__group');
  if (cause) group.append(el('p', 'dom__cause', cause));
  for (const { kind, code, node } of lines) {
    const row = el('div', `dom__row dom__row--${kind}`);
    row.append(el('span', 'dom__kind', kind), el('code', 'dom__code', code));
    row.addEventListener('pointerenter', () => showHighlight(node));
    row.addEventListener('pointerleave', () => showHighlight(null));
    group.append(row);
  }
  domList.append(group);
  domList.scrollTop = domList.scrollHeight;
  domCount += lines.length;
  updateDomSummary();
}

// Turn one MutationRecord into lines a person can read, as the JS that made them.
function describeRecord(record) {
  const target = record.target;
  if (record.type === 'attributes') {
    const name = record.attributeName;
    const now = target.getAttribute(name);
    if (name === 'style') return { kind: 'style', code: `${nameOf(target)}.style = "${now ?? ''}"`, node: target };
    if (name === 'class') return { kind: 'class', code: `${nameOf(target)}.className: "${record.oldValue ?? ''}" → "${now ?? ''}"`, node: target };
    if (name === 'disabled') return { kind: 'attr', code: `${nameOf(target)}.disabled = ${now !== null}`, node: target };
    return { kind: 'attr', code: `${nameOf(target)}.setAttribute('${name}', '${now}')`, node: target };
  }
  if (record.type === 'characterData') return { kind: 'text', code: `${nameOf(target.parentElement)} text = "${target.data}"`, node: target.parentElement };

  const added = [...record.addedNodes];
  const removed = [...record.removedNodes];
  const onlyText = [...added, ...removed].every((node) => node.nodeType === Node.TEXT_NODE);
  if (onlyText) return { kind: 'text', code: `${nameOf(target)}.textContent = "${target.textContent}"`, node: target };

  const isElement = (node) => node.nodeType === Node.ELEMENT_NODE;
  if (added.length === 1 && removed.length === 1 && isElement(added[0])) {
    return { kind: 'swap', code: `${nameOf(removed[0])}.replaceWith(${nameOf(added[0])})`, node: added[0] };
  }
  return [
    ...added.filter(isElement).map((node) => ({
      kind: 'add',
      code: record.nextSibling ? `${nameOf(target)}.insertBefore(${nameOf(node)}, ${nameOf(record.nextSibling)})` : `${nameOf(target)}.append(${nameOf(node)})`,
      node,
    })),
    ...removed.filter(isElement).map((node) => ({ kind: 'remove', code: `${nameOf(node)}.remove()`, node: target })),
  ];
}

// A short CSS-like name: li.todo[data-id="3"], ul#todo-list, span.todo__title.
function nameOf(node) {
  if (!node || node.nodeType !== Node.ELEMENT_NODE) return '#text';
  let name = node.tagName.toLowerCase();
  if (node.id) return `${name}#${node.id}`;
  const first = [...node.classList].find((c) => !c.startsWith('is-'));
  if (first) name += `.${first}`;
  if (node.dataset.id) name += `[data-id="${node.dataset.id}"]`;
  if (node.dataset.filter) name += `[data-filter="${node.dataset.filter}"]`;
  return name;
}

function updateDomSummary() {
  domSummary.textContent = `${domCount} change${domCount === 1 ? '' : 's'}`;
}

// The purple box over an element, while you hover its row.
function showHighlight(node) {
  if (!node || !node.isConnected) {
    highlight.hidden = true;
    return;
  }
  const box = node.getBoundingClientRect();
  Object.assign(highlight.style, { left: `${box.left}px`, top: `${box.top}px`, width: `${box.width}px`, height: `${box.height}px` });
  highlight.hidden = false;
}

// ── Hide: three ways to make something go away ──────────────

// app.js only adds the class .is-hidden; css/list.css says how it hides. Here you
// swap that one declaration, like editing it in DevTools → Styles.
const WAYS = [
  { id: 'display', css: 'display: none', space: false, dom: true, click: false, reader: false },
  { id: 'visibility', css: 'visibility: hidden', space: true, dom: true, click: false, reader: false },
  { id: 'opacity', css: 'opacity: 0', space: true, dom: true, click: true, reader: true },
  { id: 'remove', css: 'li.remove()  (what Delete does)', space: false, dom: false, click: false, reader: false, info: true },
];

const override = el('style');

function buildHide(panel) {
  const toolbar = el('div', 'dt__toolbar');
  toolbar.append(el('span', 'dt__hint', 'Pick a way, then press Active or Done in the app. Done todos get the class .is-hidden.'));

  const rule = el('pre', 'hide__rule');
  const table = el('table', 'hide');
  const head = el('tr');
  for (const title of ['', '.todo.is-hidden { … }', 'Keeps its space', 'Still in the DOM', 'Can be clicked', 'Screen readers']) head.append(el('th', '', title));
  table.append(el('thead'), el('tbody'));
  table.tHead.append(head);

  for (const way of WAYS) {
    const row = el('tr', `hide__row${way.info ? ' is-info' : ''}`);
    row.dataset.way = way.id;
    const pick = el('td');
    if (!way.info) {
      const radio = Object.assign(el('input'), { type: 'radio', name: 'hide-way', value: way.id, checked: way.id === 'display' });
      radio.setAttribute('aria-label', way.css);
      pick.append(radio);
      row.addEventListener('click', () => {
        radio.checked = true;
        chooseWay(way, rule);
      });
    }
    const code = el('td');
    code.append(el('code', '', way.css));
    row.append(pick, code);
    for (const key of ['space', 'dom', 'click', 'reader']) row.append(el('td', way[key] ? 'is-yes' : 'is-no', way[key] ? 'yes' : 'no'));
    table.tBodies[0].append(row);
  }
  document.head.append(override);
  panel.append(toolbar, table, rule);
  chooseWay(WAYS[0], rule, false);
}

// Swap the declaration, show the rule as it is now, and filter so you can see it.
function chooseWay(way, rule, filterToo = true) {
  override.textContent = way.id === 'display' ? '' : `.todo.is-hidden { display: flex; ${way.css}; }`;
  rule.textContent = `.todo.is-hidden {\n  ${way.css};\n}`;
  panels.hide.querySelectorAll('.hide__row').forEach((row) => row.classList.toggle('is-current', row.dataset.way === way.id));
  const pressed = document.querySelector('[data-filter][aria-pressed="true"]');
  if (filterToo && pressed?.dataset.filter === 'all') document.querySelector('[data-filter="active"]').click();
}

// ── shared ───────────────────────────────────────────────

function toolButton(label, onClick) {
  const button = el('button', 'dt__tool', label);
  button.type = 'button';
  button.addEventListener('click', onClick);
  return button;
}

if (TEACH) buildDock();
