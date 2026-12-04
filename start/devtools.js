// A pretend DevTools docked under the page: Elements (+ Styles), Console, Network,
// Performance and Layers. Each step of the walkthrough drives it, so interns see
// the same thing they'll later find in the real DevTools.

const TABS = ['elements', 'console', 'network', 'performance', 'layers'];

// What the Elements panel shows once the page is complete. `at` is the line of
// hello.html that creates it; the button has none, because JavaScript adds it.
const ELEMENTS = [
  { key: 'doctype', code: '<!doctype html>', depth: 0, at: 0 },
  { key: 'html', code: '<html>', depth: 0, at: 1 },
  { key: 'head', code: '<head>', depth: 1, at: 2 },
  { key: 'link', code: '<link rel="stylesheet" href="hello.css">', depth: 2, at: 3 },
  { key: 'script', code: '<script type="module" src="hello.js"></script>', depth: 2, at: 4 },
  { key: 'head-end', code: '</head>', depth: 1, at: 5 },
  { key: 'body', code: '<body>', depth: 1, at: 6 },
  { key: 'h1', code: '<h1>Hello, World</h1>', depth: 2, at: 7 },
  { key: 'sub', code: '<p class="sub">day 1 · how the web works</p>', depth: 2, at: 8 },
  { key: 'hidden', code: '<p class="hidden">a secret note</p>', depth: 2, at: 9 },
  { key: 'button', code: '<button>Enter</button>', depth: 2, at: null },
  { key: 'body-end', code: '</body>', depth: 1, at: 10 },
  { key: 'html-end', code: '</html>', depth: 0, at: 11 },
];

// The four requests and where they sit on the waterfall (ms). Three waves:
// the HTML; what the HTML names; what the JavaScript imports.
const REQUESTS = [
  { name: 'hello.html', type: 'document', initiator: 'Other', size: '412 B', start: 0, end: 38 },
  { name: 'hello.css', type: 'stylesheet', initiator: 'hello.html:4', size: '186 B', start: 44, end: 64 },
  { name: 'hello.js', type: 'script', initiator: 'hello.html:5', size: '214 B', start: 44, end: 70 },
  { name: 'label.js', type: 'script', initiator: 'hello.js:2', size: '64 B', start: 76, end: 92 },
];
const WATERFALL_MS = 110;
const DCL_MS = 96;
const LOAD_MS = 101;

// The main-thread work, in order, as the Performance panel would show it.
const TASKS = [
  { key: 'parse', label: 'Parse HTML', ms: '3.1 ms' },
  { key: 'css', label: 'Parse Stylesheet', ms: '0.4 ms' },
  { key: 'script', label: 'Evaluate Script', ms: '1.2 ms' },
  { key: 'style', label: 'Recalculate Style', ms: '0.6 ms' },
  { key: 'layout', label: 'Layout', ms: '0.9 ms' },
  { key: 'paint', label: 'Paint', ms: '0.7 ms' },
  { key: 'composite', label: 'Composite Layers', ms: '0.2 ms' },
];

// Build the panel inside `root` and return the controls the steps use.
// Scroll only the DevTools panel so a row is visible. scrollIntoView would
// also scroll the page around it, and the deck must not move.
function keepInView(row) {
  const panel = row.closest('.dt__panel');
  if (!panel || panel.hidden) return;
  let scroller = row.parentElement;
  while (scroller !== panel && scroller.scrollHeight <= scroller.clientHeight) scroller = scroller.parentElement;
  const box = scroller.getBoundingClientRect();
  const r = row.getBoundingClientRect();
  if (r.bottom > box.bottom) scroller.scrollTop += r.bottom - box.bottom + 6;
  else if (r.top < box.top) scroller.scrollTop -= box.top - r.top + 6;
}

export function createDevtools(root) {
  const tabs = el('div', 'dt__tabs');
  const panels = {};
  for (const name of TABS) {
    const tab = el('button', 'dt__tab', name[0].toUpperCase() + name.slice(1));
    tab.type = 'button';
    tab.dataset.tab = name;
    tab.addEventListener('click', () => show(name, false));
    tabs.append(tab);
    panels[name] = el('div', `dt__panel dt__panel--${name}`);
  }
  tabs.append(el('span', 'dt__spacer'), el('span', 'dt__dock', '⋮  ✕'));
  root.append(tabs, ...Object.values(panels));

  const elements = createElements(panels.elements);
  const network = createNetwork(panels.network);
  const perf = createPerformance(panels.performance);
  const layers = createLayers(panels.layers);
  panels.console.append(el('p', 'dt__empty', 'No messages. (A console.log() in hello.js would show up here.)'));

  // Switch tabs. A switch made by the walkthrough flashes, so eyes follow it.
  function show(name, flash = true) {
    for (const tab of tabs.querySelectorAll('.dt__tab')) {
      const on = tab.dataset.tab === name;
      tab.classList.toggle('is-active', on);
      if (on && flash) restartClass(tab, 'is-flash');
    }
    for (const [key, panel] of Object.entries(panels)) panel.hidden = key !== name;
  }

  // Back to an empty DevTools, as if the page were never loaded.
  function reset() {
    elements.reset();
    network.reset();
    perf.reset();
    layers.reset();
    show('network', false);
  }

  reset();
  return { show, reset, elements, network, perf, layers };
}

// ── Elements (+ Styles) ─────────────────────────────────

// The DOM as DevTools prints it, plus a Styles pane for the selected element.
function createElements(panel) {
  const tree = el('div', 'dt__dom');
  const styles = el('div', 'dt__styles');
  panel.append(tree, styles);
  const rows = new Map();
  for (const item of ELEMENTS) {
    const row = el('div', 'dt__node');
    row.style.paddingLeft = `${12 + item.depth * 16}px`;
    row.innerHTML = colourCode(item.code, 'html');
    row.hidden = true;
    tree.append(row);
    rows.set(item.key, row);
  }

  return {
    // Hide everything: the page hasn't been parsed yet.
    reset() {
      for (const key of [...rows.keys()]) {
        if (!ELEMENTS.some((item) => item.key === key)) {
          rows.get(key).remove();
          rows.delete(key);
        }
      }
      rows.forEach((row) => {
        row.hidden = true;
        row.className = 'dt__node';
      });
      styles.hidden = true;
    },
    // Show every element made by HTML lines up to `line`.
    reveal(line) {
      for (const item of ELEMENTS) {
        if (item.at !== null && item.at <= line) rows.get(item.key).hidden = false;
      }
      const last = [...rows.values()].filter((row) => !row.hidden).pop();
      if (last) keepInView(last);
    },
    // The button JavaScript made: it appears with an orange flash.
    addButton(flash = true) {
      const row = rows.get('button');
      row.hidden = false;
      if (flash) restartClass(row, 'is-new');
      keepInView(row);
    },
    // A new element JavaScript appended to <body>, just before </body>.
    addNode(key, code) {
      const row = el('div', 'dt__node');
      row.style.paddingLeft = `${12 + 2 * 16}px`;
      row.innerHTML = colourCode(code, 'html');
      rows.get('body-end').before(row);
      rows.set(key, row);
      restartClass(row, 'is-new');
      this.select(key);
    },
    // Dim or undim one element (display: none switched on or off).
    setDim(key, on) {
      rows.get(key)?.classList.toggle('is-dim', on);
    },
    // Select one element, like clicking it in DevTools.
    select(key) {
      rows.forEach((row, k) => row.classList.toggle('is-selected', k === key));
      if (rows.has(key)) keepInView(rows.get(key));
    },
    // Fade elements that are in the DOM but won't be drawn.
    dim(keys) {
      keys.forEach((key) => rows.get(key)?.classList.add('is-dim'));
    },
    // Fill the Styles pane: one block per matching rule.
    styles(rules) {
      styles.hidden = !rules;
      if (!rules) return;
      styles.replaceChildren(el('p', 'dt__pane-title', 'Styles'));
      for (const rule of rules) {
        const block = el('div', `dt__rule${rule.inherited ? ' is-inherited' : ''}`);
        const head = el('div', 'dt__rule-head');
        head.append(el('span', 'dt__selector', `${rule.selector} {`), el('span', 'dt__source', rule.source));
        block.append(head);
        if (rule.inherited) block.prepend(el('p', 'dt__inherited', `Inherited from ${rule.selector}`));
        for (const [prop, value, struck] of rule.props) {
          const line = el('div', `dt__decl${struck ? ' is-struck' : ''}`);
          line.innerHTML = `<span class="tok-attr">${prop}</span>: <span class="tok-str">${value}</span>;`;
          block.append(line);
        }
        block.append(el('div', 'dt__selector', '}'));
        styles.append(block);
      }
    },
  };
}

// ── Network ──────────────────────────────────────────────

// The request table with a waterfall, and the summary bar under it.
function createNetwork(panel) {
  const head = el('div', 'dt__net-row dt__net-row--head');
  for (const title of ['Name', 'Status', 'Type', 'Initiator', 'Size', 'Time', 'Waterfall']) head.append(el('span', '', title));
  const body = el('div', 'dt__net-body');
  const lines = el('div', 'dt__net-lines');
  const dcl = el('span', 'dt__marker dt__marker--dcl');
  const load = el('span', 'dt__marker dt__marker--load');
  dcl.style.left = `${(DCL_MS / WATERFALL_MS) * 100}%`;
  load.style.left = `${(LOAD_MS / WATERFALL_MS) * 100}%`;
  lines.append(dcl, load);
  const summary = el('div', 'dt__summary');
  panel.append(head, body, summary);
  const rows = new Map();

  // Recount the footer: requests, size, and the two page events.
  function drawSummary() {
    const done = [...rows.values()].filter((row) => row.done);
    const bytes = done.reduce((sum, row) => sum + parseInt(row.spec.size, 10), 0);
    const parts = [`${rows.size} requests`, `${bytes} B transferred`];
    if (dcl.classList.contains('is-on')) parts.push(`DOMContentLoaded: ${DCL_MS} ms`);
    if (load.classList.contains('is-on')) parts.push(`Load: ${LOAD_MS} ms`);
    summary.textContent = rows.size ? parts.join('  ·  ') : 'Recording network activity… Load a page to see its requests.';
  }

  return {
    // An empty table.
    reset() {
      rows.clear();
      body.replaceChildren(lines);
      dcl.classList.remove('is-on');
      load.classList.remove('is-on');
      drawSummary();
    },
    // A request starts: its row appears as (pending), its bar starts growing.
    add(name) {
      if (rows.has(name)) return;
      const spec = REQUESTS.find((r) => r.name === name);
      const row = el('div', 'dt__net-row is-pending');
      const bar = el('span', 'dt__bar');
      bar.style.left = `${(spec.start / WATERFALL_MS) * 100}%`;
      const fall = el('span', 'dt__fall');
      fall.append(bar);
      row.append(
        el('span', 'dt__name', name),
        el('span', 'dt__status', '(pending)'),
        el('span', '', spec.type),
        el('span', 'dt__initiator', spec.initiator),
        el('span', 'dt__size', '—'),
        el('span', 'dt__time', '—'),
        fall,
      );
      body.append(row);
      const entry = { row, spec, bar, done: false };
      rows.set(name, entry);
      // A frame later, so the bar grows from 0. Skip it if finish() came first.
      requestAnimationFrame(() => {
        if (!entry.done) bar.style.width = '2%';
      });
      drawSummary();
    },
    // The response is complete: status, size, time, and the bar's full length.
    finish(name) {
      const entry = rows.get(name);
      if (!entry) return;
      const { row, spec, bar } = entry;
      entry.done = true;
      row.classList.remove('is-pending');
      row.querySelector('.dt__status').textContent = '200';
      row.querySelector('.dt__size').textContent = spec.size;
      row.querySelector('.dt__time').textContent = `${spec.end - spec.start} ms`;
      bar.style.width = `${((spec.end - spec.start) / WATERFALL_MS) * 100}%`;
      drawSummary();
    },
    // Add and finish at once (for steps already passed).
    done(name) {
      this.add(name);
      this.finish(name);
    },
    // Show the blue DOMContentLoaded line and/or the red Load line.
    markers({ domContentLoaded, loaded }) {
      dcl.classList.toggle('is-on', Boolean(domContentLoaded));
      load.classList.toggle('is-on', Boolean(loaded));
      drawSummary();
    },
    // Glow one row, like hovering it.
    focus(name) {
      rows.forEach((entry, key) => entry.row.classList.toggle('is-focus', key === name));
    },
  };
}

// ── Performance ─────────────────────────────────────────

// The main thread as one row of tasks; each step lights the task it explains.
function createPerformance(panel) {
  panel.append(el('p', 'dt__track-label', 'Main — the one thread that parses, runs JS, and draws'));
  const track = el('div', 'dt__track');
  const blocks = new Map();
  for (const task of TASKS) {
    const block = el('div', `dt__task dt__task--${task.key}`);
    block.append(el('span', 'dt__task-label', task.label), el('span', 'dt__task-ms', task.ms));
    track.append(block);
    blocks.set(task.key, block);
  }
  panel.append(track, el('p', 'dt__hint', 'Real DevTools: Performance → ⏺ record → reload. Same tasks, same order.'));

  return {
    // Nothing recorded yet.
    reset() {
      blocks.forEach((block) => (block.className = block.className.replace(/ is-\w+/g, '')));
    },
    // Show tasks up to and including `key`; the last one is the one being explained.
    upTo(key, highlight = true) {
      let reached = false;
      for (const task of TASKS) {
        const block = blocks.get(task.key);
        block.classList.toggle('is-on', !reached);
        block.classList.toggle('is-current', highlight && task.key === key);
        if (task.key === key) reached = true;
      }
    },
  };
}

// ── Layers ───────────────────────────────────────────────

// The page's compositing layers, as the Layers panel lists them.
function createLayers(panel) {
  const list = el('ul', 'dt__layers');
  const items = [
    ['#document', '1000 × 560 · background, text', false],
    ['button', 'own layer · will-change: transform', true],
  ];
  for (const [name, why, own] of items) {
    const li = el('li', own ? 'is-own' : '');
    li.append(el('span', 'dt__layer-name', name), el('span', 'dt__layer-why', why));
    list.append(li);
  }
  panel.append(list, el('p', 'dt__hint', 'Real DevTools: ⋮ → More tools → Layers. Rotate the 3D view to see the stack.'));
  return {
    // Nothing composited yet.
    reset() {
      list.classList.remove('is-on');
    },
    // The layers exist now.
    on() {
      list.classList.add('is-on');
    },
  };
}

// ── helpers ──────────────────────────────────────────────

// Make an element with a class and optional text.
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Remove and re-add a class so its animation plays again.
function restartClass(node, name) {
  node.classList.remove(name);
  void node.offsetWidth;
  node.classList.add(name);
}

// Light syntax colours for the tiny files (HTML, CSS, JS).
export function colourCode(line, lang) {
  const safe = line.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  if (lang === 'html') {
    // one pass, so a later rule can't match the spans an earlier one added
    return safe.replace(/(&lt;\/?[\w!]+)|(\/?&gt;)|([\w-]+)=("[^"]*")/g, (all, open, close, attr, value) => {
      if (open || close) return `<span class="tok-tag">${all}</span>`;
      return `<span class="tok-attr">${attr}</span>=<span class="tok-str">${value}</span>`;
    });
  }
  if (lang === 'css') return safe.replace(/^([^{]+)/, '<span class="tok-tag">$1</span>').replace(/([\w-]+):/g, '<span class="tok-attr">$1</span>:');
  if (lang === 'js') {
    if (safe.trim().startsWith('//')) return `<span class="tok-com">${safe}</span>`;
    return safe.replace(/\b(const|import|from)\b/g, '<span class="tok-key">$1</span>').replace(/('[^']*')/g, '<span class="tok-str">$1</span>');
  }
  return safe;
}
