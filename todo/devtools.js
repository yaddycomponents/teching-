// A small DevTools docked under the todo app, for teaching. It only shows with
// ?teach=1 (the studio's "teach" button). The app never imports this file.
//
//   Network      every request to the pretend server: method, status, time, body
//   DOM tree     the page's elements as a tree, redrawn after every change
//   Measure      getBoundingClientRect() of whatever you point at
//   Text         one title written with textContent and with innerHTML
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
    ['dom', 'DOM tree', buildDomTree],
    ['measure', 'Measure', buildMeasure],
    ['text', 'Text', buildText],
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
  show('dom');
}

function show(id) {
  for (const key of Object.keys(panels)) {
    panels[key].hidden = key !== id;
    tabs[key].setAttribute('aria-selected', String(key === id));
  }
  showHighlight(null);
  if (id === 'dom') drawTree();
  if (id === 'measure') measure(measured?.isConnected ? measured : document.querySelector('#todo-list .todo'));
  if (id === 'text') readText();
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

// ── DOM tree ─────────────────────────────────────────────

// The page's DOM drawn as a tree, like the walkthrough at the start. It redraws
// after every change JavaScript makes: new nodes pop in, changed ones pulse,
// removed ones fade out, hidden ones go dashed (they're still in the DOM).
const SVG = 'http://www.w3.org/2000/svg';
const SLOT = 132; // width of one leaf
const LEVEL = 70; // height of one level
const fromHtml = new WeakSet(); // elements that were already in todo.html
const ids = new WeakMap(); // element → a number that stays the same between draws
const opened = new Set(); // ids of the nodes that show their children
let nextNodeId = 1;
let treeRoot;
let treeBox;
let treeEdges;
let treeNodes;
let lastChange;
let shown = new Map(); // id → { x, y, label } from the last draw
let changed = new Set(); // ids touched by the last batch of changes
let removed = new Set(); // ids taken out by the last batch

function buildDomTree(panel) {
  const updates = el('div', 'dt__toolbar');
  updateResult = el('span', 'tree__result');
  updates.append(
    el('span', 'dt__hint', 'Tick the first todo by:'),
    updateButton('changing one element', changeOne),
    updateButton('rebuilding the list', rebuildList),
    updateButton('reloading the page', reloadPage),
    updateResult,
  );

  const toolbar = el('div', 'dt__toolbar');
  lastChange = el('code', 'tree__last', 'Waiting for JavaScript to change the page…');
  toolbar.append(
    el('span', 'dt__hint', 'Hide the first todo:'),
    hideButton('visibility', 'hidden'),
    hideButton('display', 'none'),
    el('span', 'dt__sep'),
    lastChange,
    legend(),
  );

  treeBox = el('div', 'tree');
  treeEdges = document.createElementNS(SVG, 'svg');
  treeEdges.classList.add('tree__edges');
  treeNodes = el('div', 'tree__nodes');
  treeBox.append(treeEdges, treeNodes);
  panel.append(updates, toolbar, treeBox);

  // Everything on the page now came from the HTML. Anything later, JavaScript made.
  treeRoot = document.querySelector('.todo-app');
  fromHtml.add(treeRoot);
  treeRoot.querySelectorAll('*').forEach((node) => fromHtml.add(node));
  opened.add(idOf(treeRoot));
  opened.add(idOf(document.querySelector('#todo-list')));

  // Just reloaded by the button below: say what that cost, and pop every node in.
  if (sessionStorage.getItem('dt-reloaded')) {
    sessionStorage.removeItem('dt-reloaded');
    popAll = true;
    say('reload', 'The browser threw the whole page away: it fetched todo.html again, ran app.js again and asked the server for every todo. Every node in the tree is new, and anything typed in the box is gone.');
  }

  new MutationObserver(handleMutations).observe(treeRoot, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeOldValue: true,
    characterData: true,
    attributeFilter: ['class', 'style', 'disabled', 'aria-pressed', 'data-id'],
  });
  drawTree();
}

// "visibility: hidden" or "display: none" on the first todo. Press again to show it.
// Watch the page (gap or no gap) and the tree (the <li> stays either way).
const hideButtons = [];
function hideButton(property, value) {
  const button = el('button', 'dt__try', `${property}: ${value}`);
  button.type = 'button';
  button.setAttribute('aria-pressed', 'false');
  button.addEventListener('click', () => {
    const li = document.querySelector('#todo-list .todo');
    if (!li) return;
    const on = li.style[property] !== value;
    li.style.visibility = '';
    li.style.display = '';
    if (on) li.style[property] = value;
  });
  hideButtons.push({ button, property, value });
  return button;
}

// Light up the button whose style the first todo has now.
function updateHideButtons() {
  const li = document.querySelector('#todo-list .todo');
  for (const { button, property, value } of hideButtons) {
    button.setAttribute('aria-pressed', String(li?.style[property] === value));
    button.disabled = !li;
  }
}

// ── Three ways to show one change ──
// Ticking a todo changes one thing. How much of the page should change with it?
let updateResult;
let popAll = false;

function updateButton(label, onClick) {
  const button = el('button', 'dt__try', label);
  button.type = 'button';
  button.addEventListener('click', onClick);
  return button;
}

function say(kind, text) {
  updateResult.className = `tree__result is-${kind}`;
  updateResult.textContent = text;
}

function firstTodo() {
  return document.querySelector('#todo-list .todo');
}

// What app.js does, and what React does for you: change only that <li>.
function changeOne() {
  const li = firstTodo();
  if (!li) return;
  li.querySelector('.todo__check').click();
  const others = document.querySelectorAll('#todo-list .todo').length - 1;
  say('one', `1 <li> changed (a class and a checkbox). The other ${others} are the same elements as before. app.js does this by hand; React works out the same small change for you.`);
}

// What a page that redraws everything does: throw the <li>s away, make them again.
function rebuildList() {
  const li = firstTodo();
  if (!li) return;
  afterTick(li, () => {
    const list = document.querySelector('#todo-list');
    const items = [...list.children];
    list.replaceChildren(...items.map((item) => {
      const copy = item.cloneNode(true);
      // cloneNode copies attributes, not what the user did: put the tick back.
      copy.querySelector('.todo__check').checked = item.querySelector('.todo__check').checked;
      return copy;
    }));
    say('all', `${items.length} <li>s thrown away and made again, for one tick. Same picture, but the browser redid all of it, and focus or anything typed inside would be lost.`);
  });
}

// Tick the todo, then run fn once app.js has shown the server's answer.
function afterTick(li, fn) {
  const watch = new MutationObserver(() => {
    watch.disconnect();
    fn();
  });
  watch.observe(li, { attributes: true, attributeFilter: ['class'] });
  li.querySelector('.todo__check').click();
}

// The biggest hammer: reload, and everything starts again from nothing.
function reloadPage() {
  const reload = () => {
    sessionStorage.setItem('dt-reloaded', '1');
    location.reload();
  };
  const li = firstTodo();
  if (li) afterTick(li, reload);
  else reload();
}

function legend() {
  const box = el('span', 'tree__legend');
  box.append(
    el('span', 'tnode tnode--key', 'from the HTML'),
    el('span', 'tnode tnode--key tnode--js', 'made by JavaScript'),
    el('span', 'tnode tnode--key is-hidden', 'hidden'),
  );
  return box;
}

function idOf(node) {
  if (!ids.has(node)) ids.set(node, nextNodeId++);
  return ids.get(node);
}

// JavaScript changed the page: note what, then draw the tree again.
function handleMutations(records) {
  const cause = performance.now() - lastResponse.at < 40 ? `after ${lastResponse.method} ${lastResponse.url} · ${lastResponse.status || 'failed'}` : '';
  const lines = records.flatMap(describeRecord).filter(Boolean);
  if (lines.length) {
    // Name the element that came or went, if any; it's the change that matters most.
    const main = lines.find((line) => ['add', 'remove', 'swap'].includes(line.kind)) ?? lines.at(-1);
    const more = lines.length > 1 ? `  (+${lines.length - 1} more)` : '';
    lastChange.textContent = `${main.code}${more}${cause ? `   ${cause}` : ''}`;
  }
  changed = new Set();
  removed = new Set();
  for (const record of records) {
    const target = record.type === 'characterData' ? record.target.parentElement : record.target;
    if (record.type !== 'childList' || [...record.addedNodes, ...record.removedNodes].every((n) => n.nodeType === Node.TEXT_NODE)) {
      changed.add(idOf(target));
    }
    record.removedNodes.forEach((node) => node.nodeType === Node.ELEMENT_NODE && removed.add(idOf(node)));
  }
  drawTree();
}

// Turn the real DOM into { element, label, children } for drawing.
function toTree(element, depth) {
  const id = idOf(element);
  const kids = element.tagName === 'svg' ? [] : [...element.children];
  const isOpen = opened.has(id);
  return {
    id,
    element,
    depth,
    label: shortName(element),
    caption: element.matches('li, .todo__title, h1, #counter') ? element.textContent.trim() : '',
    more: isOpen ? 0 : kids.length,
    children: isOpen ? kids.map((kid) => toTree(kid, depth + 1)) : [],
  };
}

// Place the leaves side by side, then each parent over the middle of its children.
function layout(root) {
  let leaves = 0;
  let depth = 0;
  const place = (node) => {
    node.y = 30 + node.depth * LEVEL;
    depth = Math.max(depth, node.depth);
    if (node.children.length) {
      node.children.forEach(place);
      node.x = (node.children[0].x + node.children.at(-1).x) / 2;
    } else {
      node.x = SLOT / 2 + leaves++ * SLOT;
    }
  };
  place(root);
  return { width: leaves * SLOT, height: 30 + depth * LEVEL + 50 };
}

function drawTree() {
  if (!treeBox) return;
  const root = toTree(treeRoot, 0);
  const size = layout(root);
  const shift = Math.max(0, (treeBox.clientWidth - size.width) / 2);
  const pills = [];
  const edges = [];
  const next = new Map();

  const walk = (node, parent) => {
    node.x += shift;
    next.set(node.id, { x: node.x, y: node.y, label: node.label });
    pills.push(nodePill(node, !shown.has(node.id)));
    if (parent) edges.push(edgePath(parent, node));
    node.children.forEach((child) => walk(child, node));
  };
  walk(root, null);

  // What was just removed fades out where it stood.
  for (const id of removed) {
    const old = shown.get(id);
    if (!old || next.has(id)) continue;
    const ghost = el('span', 'tnode tnode--js is-removed', old.label);
    Object.assign(ghost.style, { left: `${old.x}px`, top: `${old.y}px` });
    pills.push(ghost);
  }
  removed = new Set();

  const width = Math.max(size.width + shift * 2, treeBox.clientWidth);
  treeEdges.setAttribute('width', width);
  treeEdges.setAttribute('height', size.height);
  Object.assign(treeNodes.style, { width: `${width}px`, height: `${size.height}px` });
  treeEdges.replaceChildren(...edges);
  treeNodes.replaceChildren(...pills);
  shown = next;
  changed = new Set();
  updateHideButtons();
  // After a reload, keep popping nodes in until the todos have arrived.
  if (popAll && document.querySelector('#todo-list .todo')) popAll = false;
}

function nodePill(node, isNew) {
  const { element } = node;
  const pill = el('button', 'tnode');
  pill.type = 'button';
  pill.classList.toggle('tnode--js', !fromHtml.has(element));
  pill.classList.toggle('is-new', isNew && (shown.size > 0 || popAll));
  pill.classList.toggle('is-changed', changed.has(node.id));
  const hiddenBy = howHidden(element);
  if (hiddenBy) {
    pill.classList.add('is-hidden');
    pill.dataset.hidden = hiddenBy;
  }
  pill.append(el('span', 'tnode__label', node.label));
  if (node.more) pill.append(el('span', 'tnode__more', `+${node.more}`));
  if (node.caption) pill.append(el('span', 'tnode__caption', node.caption));
  Object.assign(pill.style, { left: `${node.x}px`, top: `${node.y}px` });

  const canOpen = element.children.length > 0 && element.tagName !== 'svg';
  pill.title = canOpen ? `${node.label}: click to ${opened.has(node.id) ? 'close' : 'open'}` : node.label;
  pill.addEventListener('click', () => {
    if (!canOpen) return;
    opened.has(node.id) ? opened.delete(node.id) : opened.add(node.id);
    drawTree();
  });
  pill.addEventListener('pointerenter', () => showHighlight(element));
  pill.addEventListener('pointerleave', () => showHighlight(null));
  return pill;
}

// A right-angled line from the bottom of the parent to the top of the child.
function edgePath(parent, child) {
  const mid = (parent.y + child.y) / 2;
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', `M${parent.x} ${parent.y + 14} V${mid} H${child.x} V${child.y - 14}`);
  path.setAttribute('class', `tree__edge${fromHtml.has(child.element) ? '' : ' tree__edge--js'}`);
  return path;
}

// "display: none", "visibility: hidden" or "opacity: 0", if the element is hidden.
function howHidden(element) {
  const style = getComputedStyle(element);
  if (style.display === 'none') return 'display: none\nno box, no space';
  if (style.visibility === 'hidden') return 'visibility: hidden\nkeeps its space';
  if (style.opacity === '0') return 'opacity: 0\nstill clickable';
  return '';
}

// li, ul#todo-list, span.todo__title: the name you'd see in Elements.
function shortName(node) {
  const tag = node.tagName.toLowerCase();
  if (node.id) return `${tag}#${node.id}`;
  const first = [...node.classList].find((c) => !c.startsWith('is-'));
  return first ? `${tag}.${first}` : tag;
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

// ── Measure: getBoundingClientRect() ─────────────────────

// Point at anything in the app and see where the browser drew it. The numbers
// are pixels from the top-left corner of the window, not of the page.
let measureOut;
let measured = null;

function buildMeasure(panel) {
  const toolbar = el('div', 'dt__toolbar');
  toolbar.append(
    el('span', 'dt__hint', 'Point at anything in the app, or measure:'),
    toolButton('first todo', () => measure(document.querySelector('#todo-list .todo'))),
    toolButton('Add button', () => measure(document.querySelector('#new-todo button'))),
    toolButton('counter', () => measure(document.querySelector('#counter'))),
  );
  measureOut = el('div', 'measure');
  panel.append(toolbar, measureOut);

  const app = document.querySelector('.todo-app');
  app.addEventListener('pointerover', (event) => {
    if (!panels.measure.hidden) measure(event.target);
  });
  // Scroll and watch top and y change: the window moved, the element didn't.
  addEventListener('scroll', () => {
    if (!panels.measure.hidden && measured) measure(measured);
  }, { passive: true });
}

function measure(node) {
  if (!node) return;
  measured = node;
  const box = node.getBoundingClientRect();
  const r = Math.round;
  showHighlight(node);

  const numbers = el('dl', 'measure__numbers');
  for (const [key, value, hint] of [
    ['x', box.x, 'from the left edge'],
    ['y', box.y, 'from the top edge'],
    ['width', box.width, ''],
    ['height', box.height, ''],
    ['top', box.top, '= y'],
    ['left', box.left, '= x'],
    ['bottom', box.bottom, '= top + height'],
    ['right', box.right, '= left + width'],
  ]) {
    const row = el('div');
    row.append(el('dt', '', key), el('dd', '', String(r(value))), el('span', 'measure__hint', hint));
    numbers.append(row);
  }

  let note = 'Scroll the page: top and y change, because they are measured from the window.';
  if (box.width === 0 && box.height === 0) note = 'All zeros: with display: none the element has no box, so there is nothing to measure.';
  else if (getComputedStyle(node).visibility === 'hidden') note = 'It still has a size: visibility: hidden keeps the box, it just isn\'t painted.';

  const left = el('div');
  left.append(
    el('code', 'measure__call', `document.querySelector('${shortName(node)}').getBoundingClientRect()`),
    numbers,
    el('p', 'measure__note', note),
  );
  measureOut.replaceChildren(left, windowMap(box));
}

// The window, shrunk, with the element's box drawn where it is.
function windowMap(box) {
  const scale = 200 / innerWidth;
  const map = el('div', 'measure__map');
  map.style.width = `${innerWidth * scale}px`;
  map.style.height = `${innerHeight * scale}px`;
  const shape = el('div', 'measure__box');
  Object.assign(shape.style, {
    left: `${box.left * scale}px`,
    top: `${box.top * scale}px`,
    width: `${Math.max(box.width * scale, 1)}px`,
    height: `${Math.max(box.height * scale, 1)}px`,
  });
  const x = el('span', 'measure__x', `x ${Math.round(box.x)}`);
  x.style.top = `${box.top * scale}px`;
  x.style.width = `${Math.max(box.left * scale, 0)}px`;
  const y = el('span', 'measure__y', `y ${Math.round(box.y)}`);
  y.style.left = `${box.left * scale}px`;
  y.style.height = `${Math.max(box.top * scale, 0)}px`;
  map.append(el('span', 'measure__label', 'window'), x, y, shape);
  return map;
}

// ── Text: textContent vs innerHTML ───────────────────────

// The same string written two ways. textContent shows it as text; innerHTML
// reads it as HTML, tags and all, and that includes tags that run code.
const SAMPLES = [
  'Buy <b>milk</b>',
  '5 < 6 & 7 > 3',
  '<img src="nope" onerror="this.closest(\'.text__out\').classList.add(\'is-ran\')">Nice photo',
];
let textInput;
let textOuts;
let textRead;

function buildText(panel) {
  const toolbar = el('div', 'dt__toolbar');
  textInput = Object.assign(el('input', 'text__input'), { value: SAMPLES[0], spellcheck: false });
  textInput.setAttribute('aria-label', 'A todo title');
  textInput.addEventListener('input', writeText);
  toolbar.append(el('span', 'dt__hint', 'A todo title:'), textInput);
  SAMPLES.forEach((sample, i) => toolbar.append(toolButton(['bold', '< and &', 'sneaky'][i], () => {
    textInput.value = sample;
    writeText();
  })));

  const columns = el('div', 'text');
  textOuts = {};
  for (const way of ['textContent', 'innerHTML']) {
    const column = el('section', 'text__col');
    const out = el('div', 'text__out');
    column.append(
      el('code', 'text__call', `title.${way} = value`),
      out,
      el('p', 'text__note', way === 'textContent'
        ? 'Shown exactly as typed. app.js writes titles this way.'
        : 'Read as HTML: tags become elements.'),
    );
    textOuts[way] = out;
    columns.append(column);
  }
  textRead = el('div', 'text__read');
  panel.append(toolbar, columns, textRead);
  writeText();
}

function writeText() {
  textOuts.textContent.textContent = textInput.value;
  textOuts.innerHTML.classList.remove('is-ran');
  textOuts.innerHTML.innerHTML = textInput.value;
  readText();
}

// Reading goes both ways too: the first todo, read each way.
function readText() {
  const li = document.querySelector('#todo-list .todo');
  textRead.replaceChildren(el('p', 'text__heading', 'Reading the first todo back:'));
  if (!li) return;
  for (const [call, value] of [
    ['li.textContent.trim()', li.textContent.trim().replace(/\s+/g, ' ')],
    ['li.innerHTML', li.innerHTML.trim().replace(/\s+/g, ' ')],
  ]) {
    const row = el('div', 'text__row');
    row.append(el('code', 'text__call', call), el('code', 'text__value', value));
    textRead.append(row);
  }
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
  drawTree();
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
