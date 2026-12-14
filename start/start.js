// How a browser draws a page: first the real hello.html and what it looks like,
// then ten steps from typing an address to pixels, then
// "Hello, World" and an Enter button that leads into the studio.
// Every scene builds itself on a 1000×560 stage that scales to fit the window.
// The look is a real Chrome window with DevTools docked, on Untitled UI tokens.
// Orange marks what JavaScript made.

import { createDevtools, colourCode } from './devtools.js';

const $ = (id) => document.getElementById(id);
const app = $('app');
const stage = $('stage');
const SVG_NS = 'http://www.w3.org/2000/svg';
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

let current = 0;
let playing = true;
let token = 0; // bumps on every scene change, so an old scene's timers stop
let timers = [];
const devtools = createDevtools($('devtools'));
const PAGE_URL = '127.0.0.1:5500/hello.html';

// ── the little page we "load" ────────────────────────────

const HTML_SRC = [
  '<!doctype html>',
  '<html>',
  '  <head>',
  '    <link rel="stylesheet" href="hello.css">',
  '    <script type="module" src="hello.js"></script>',
  '  </head>',
  '  <body>',
  '    <h1>Hello, World</h1>',
  '    <p class="sub">day 1 · how the web works</p>',
  '    <p class="hidden">a secret note</p>',
  '  </body>',
  '</html>',
];

const CSS_SRC = [
  'body    { background: #f4f3ff; }',
  'h1      { color: #6941c6; font-size: 44px; }',
  '.sub    { color: grey; }',
  '.hidden { display: none; }',
  'button  { border: 2px solid #6941c6; }',
];

const JS_SRC = [
  '// type="module": waits for parsing, like defer',
  "import { label } from './label.js';",
  "const button = document.createElement('button');",
  'button.textContent = label;',
  'document.body.append(button);',
];

// The DOM tree: where each node sits on the stage, and its parent.
const DOM = [
  { id: 'doc', label: 'document', x: 700, y: 40 },
  { id: 'html', label: 'html', x: 700, y: 105, parent: 'doc', line: 1 },
  { id: 'head', label: 'head', x: 540, y: 175, parent: 'html', line: 2 },
  { id: 'link', label: 'link', x: 480, y: 255, parent: 'head', line: 3 },
  { id: 'script', label: 'script', x: 600, y: 255, parent: 'head', line: 4 },
  { id: 'body', label: 'body', x: 790, y: 175, parent: 'html', line: 6 },
  { id: 'h1', label: 'h1', x: 680, y: 255, parent: 'body', line: 7 },
  { id: 'text', label: '"Hello, World"', x: 680, y: 330, parent: 'h1', line: 7, kind: 'text' },
  { id: 'sub', label: 'p.sub', x: 775, y: 255, parent: 'body', line: 8 },
  { id: 'hidden', label: 'p.hidden', x: 870, y: 255, parent: 'body', line: 9 },
];
const BUTTON_NODE = { id: 'button', label: 'button', x: 955, y: 330, parent: 'body', kind: 'js', via: 995 };

// ── scenes ───────────────────────────────────────────────

const SCENES = [
  {
    id: 'intro',
    title: 'how a browser draws a page',
    text: '',
    run: sceneIntro,
  },
  {
    id: 'hello',
    title: 'this is our page',
    text: '',
    run: sceneHello,
  },
  {
    id: 'address',
    after: () => {
      setUrl(PAGE_URL);
      setLoading(true);
      devtools.network.add('hello.html');
    },
    hood: ['new URL(location)', 'DNS lookup', 'DevTools → Network'],
    rail: 'address',
    title: 'you type an address',
    text: 'A URL says three things: <b>which computer</b>, <b>which door</b> on it, and <b>which file</b>. Ours is <code>127.0.0.1</code>: this laptop. (For a name like <code>google.com</code>, DNS looks up the number first.)',
    run: sceneAddress,
  },
  {
    id: 'request',
    after: () => devtools.network.finish('hello.html'),
    hood: ['GET /hello.html', '200 OK', 'Network → Headers', 'fetch()'],
    rail: 'request',
    title: 'ask and answer',
    text: 'The browser sends one line of text to the server: <code>GET /hello.html</code>. The server answers <code>200 OK</code> with the HTML. That’s the whole conversation: <b>one question, one answer</b>.',
    run: sceneRequest,
  },
  {
    id: 'parse',
    after: () => {
      devtools.elements.reveal(HTML_SRC.length);
      devtools.network.done('hello.css');
      devtools.network.done('hello.js');
      devtools.perf.upTo('parse', false);
    },
    hood: ['document', 'document.body.children', 'DOMContentLoaded'],
    rail: 'parse html',
    title: 'HTML → DOM',
    text: 'The parser reads the HTML top to bottom and builds the <b>DOM</b> (DevTools: <b>Elements</b>). When it meets <code>&lt;link&gt;</code> and <code>&lt;script&gt;</code>, it starts downloading them straight away, side by side: the <b>second wave</b> in Network.',
    run: sceneParse,
  },
  {
    id: 'cssom',
    after: () => devtools.perf.upTo('css', false),
    hood: ['document.styleSheets', 'getComputedStyle(el)', 'Elements → Styles'],
    rail: 'cssom',
    title: 'CSS → CSSOM',
    text: 'The CSS becomes the <b>CSSOM</b>. It overlaps with the DOM: the parser kept building the DOM while hello.css downloaded. Nothing is drawn until <b>both</b> are ready. <b>Try it:</b> click something on the little page to hide it.',
    run: sceneCssom,
  },
  {
    id: 'js',
    after: () => {
      devtools.network.done('label.js');
      devtools.network.markers({ domContentLoaded: true, loaded: true });
      devtools.elements.addButton(false);
      devtools.perf.upTo('script', false);
      setLoading(false);
    },
    hood: ['<script type="module">', 'import … from', 'Network → Initiator', 'document.createElement()'],
    rail: 'javascript',
    title: 'JavaScript runs',
    text: 'A <code>type="module"</code> script waits for parsing, like <code>defer</code>. Its <code>import</code> fetches <code>label.js</code>: a <b>third wave</b> of downloads. Then it runs and adds a button to the DOM. <b>Try it:</b> click to add more.',
    run: sceneJs,
  },
  {
    id: 'render',
    after: () => devtools.perf.upTo('style', false),
    hood: ['display: none', 'visibility: hidden', 'Elements → Computed'],
    rail: 'render tree',
    title: 'DOM + CSSOM = render tree',
    text: 'Only what will be drawn. <code>&lt;head&gt;</code> and everything in it is left out, and so is anything with <code>display: none</code>. It’s still in the DOM, it just isn’t drawn.',
    run: sceneRenderTree,
  },
  {
    id: 'box',
    after: () => devtools.elements.select('button'),
    hood: ['padding', 'border', 'margin', 'box-sizing', 'Elements → Computed'],
    rail: 'box model',
    title: 'every element is a box',
    text: 'Before anything can be placed, the browser needs each element’s size. Every element is a box in four layers, like a framed photo on a wall: the <b>photo</b> is the content, the <b>mat</b> is padding, the <b>frame</b> is the border, and the <b>bare wall</b> before the next frame is margin. <b>Try it:</b> drag the sliders.',
    run: sceneBox,
  },
  {
    id: 'layout',
    after: () => devtools.perf.upTo('layout', false),
    hood: ['getBoundingClientRect()', 'offsetWidth', 'Performance → Layout'],
    rail: 'layout',
    title: 'layout',
    text: 'Layout works out the size and position of every box. <b>Drag the width:</b> the browser has to lay everything out again. That’s a reflow, and it’s the expensive step.',
    run: sceneLayout,
  },
  {
    id: 'paint',
    after: () => devtools.perf.upTo('paint', false),
    hood: ['Rendering → Paint flashing', 'Performance → Paint'],
    rail: 'paint',
    title: 'paint',
    text: 'Paint fills in the pixels, in order: backgrounds, then text, then effects like shadows and borders. Changing only a colour means a repaint, without layout.',
    run: scenePaint,
  },
  {
    id: 'composite',
    after: () => {
      devtools.perf.upTo('composite', false);
      devtools.layers.on();
    },
    hood: ['transform', 'opacity', 'will-change', 'DevTools → Layers'],
    rail: 'composite',
    title: 'composite',
    text: 'The painted layers are stacked by the GPU into the frame you see. Animating <code>transform</code> or <code>opacity</code> only redoes this last step. That’s why those animations stay smooth.',
    run: sceneComposite,
  },
  {
    id: 'reveal',
    title: 'hello, world',
    text: '',
    run: sceneReveal,
  },
];

// ── timeline helpers ─────────────────────────────────────

// Wait inside a scene. If the scene changes meanwhile, the promise never resolves,
// so the old scene simply stops.
function wait(ms) {
  const mine = token;
  return new Promise((resolve) => {
    timers.push(setTimeout(() => mine === token && resolve(), reduceMotion ? Math.min(ms, 200) : ms));
  });
}

// True while the scene that asked is still on screen.
function alive(mine) {
  return mine === token;
}

// Make an element with a class and optional text.
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

// Make an SVG element with attributes.
function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

// Place an element at stage coordinates.
function place(node, { x, y, w, h }) {
  Object.assign(node.style, {
    left: `${x}px`,
    top: `${y}px`,
    ...(w !== undefined && { width: `${w}px` }),
    ...(h !== undefined && { height: `${h}px` }),
  });
  return node;
}

// A fresh scene container with an SVG layer for lines and edges.
function newScene() {
  const scene = el('div', 'scene');
  const lines = svgEl('svg', { class: 'lines', viewBox: '0 0 1000 560' });
  scene.append(lines);
  stage.replaceChildren(scene);
  return { scene, lines };
}

// An arrow that draws itself along right-angled points,
// with a bright head, and an optional label that appears as it passes.
function light(svg, points, { color = 'cyan', ms = 1200, label, labelAt, keep = true } = {}) {
  const mine = token;
  const d = chamfer(points).map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join(' ');
  const path = svgEl('path', { d, class: `light light--${color}` });
  const head = svgEl('circle', { r: 4.5, class: `light-head light-head--${color}` });
  svg.append(path, head);
  const length = path.getTotalLength();
  path.style.strokeDasharray = `${length}`;
  path.style.strokeDashoffset = `${length}`;

  let text;
  if (label) {
    const [lx, ly] = labelAt ?? midpoint(points);
    text = svgEl('text', { x: lx, y: ly - 12, 'text-anchor': 'middle', class: `light-label light-label--${color}`, opacity: 0 });
    text.textContent = label;
    svg.append(text);
  }

  return new Promise((resolve) => {
    const start = performance.now();
    const duration = reduceMotion ? 1 : ms;
    const frame = (now) => {
      if (!alive(mine)) return;
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - (1 - p) ** 3;
      path.style.strokeDashoffset = `${length * (1 - eased)}`;
      const point = path.getPointAtLength(length * eased);
      head.setAttribute('cx', point.x);
      head.setAttribute('cy', point.y);
      if (text && p > 0.35) text.setAttribute('opacity', 1);
      if (p < 1) return requestAnimationFrame(frame);
      head.remove();
      if (!keep) fadeOut(path);
      resolve();
    };
    requestAnimationFrame(frame);
  });
}

// Cut every corner at 45°, so bends look smooth.
function chamfer(points, cut = 14) {
  if (points.length < 3) return points;
  const out = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const [ax, ay] = points[i - 1];
    const [px, py] = points[i];
    const [bx, by] = points[i + 1];
    const inLen = Math.hypot(px - ax, py - ay);
    const outLen = Math.hypot(bx - px, by - py);
    const r = Math.min(cut, inLen / 2, outLen / 2);
    out.push([px - ((px - ax) / inLen) * r, py - ((py - ay) / inLen) * r]);
    out.push([px + ((bx - px) / outLen) * r, py + ((by - py) / outLen) * r]);
  }
  out.push(points.at(-1));
  return out;
}

// The middle of a line made of points, for its label.
function midpoint(points) {
  const [x1, y1] = points[Math.floor((points.length - 1) / 2)];
  const [x2, y2] = points[Math.ceil((points.length - 1) / 2)];
  return [(x1 + x2) / 2, (y1 + y2) / 2];
}

// Fade an SVG element away, then remove it.
function fadeOut(node) {
  node.style.transition = 'opacity .6s';
  node.style.opacity = '0';
  setTimeout(() => node.remove(), 700);
}

// A traced box: its neon border draws itself in, then its content fades in.
// Returns the box (to place and flash) and its body (to fill).
function traced(className, rect) {
  const box = place(el('div', `traced ${className}`), rect);
  const border = svgEl('svg', { class: 'traced__border' });
  border.append(svgEl('rect', { x: 1, y: 1, width: 'calc(100% - 2px)', height: 'calc(100% - 2px)', rx: 10, pathLength: 1 }));
  const body = el('div', 'traced__body');
  box.append(border, body);
  return { box, body };
}

// A box for the browser, the server or DNS.
function node({ x, y, w, h = 116, icon, name, sub }) {
  const { box, body } = traced('node', { x, y, w, h });
  body.append(el('span', 'node__icon', icon), el('span', 'node__name', name), el('span', 'node__sub', sub));
  return box;
}

// Flash a box once, when the light reaches it.
function pulse(box) {
  box.classList.remove('is-flash');
  void box.offsetWidth;
  box.classList.add('is-flash');
}

// A panel with a title bar, holding source code lines.
function codePanel({ x, y, w, h, title, meta, lines, lang }) {
  const { box: panel, body } = traced('panel', { x, y, w, h });
  const head = el('div', 'panel__head');
  head.append(el('span', '', title), el('span', '', meta ?? ''));
  const pre = el('pre', 'src');
  for (const line of lines) {
    const row = el('span', 'src__line');
    row.innerHTML = colourCode(line, lang) || ' ';
    pre.append(row);
  }
  body.append(head, pre);
  return { panel, rows: [...pre.children] };
}

// Highlight the line being read; the ones before it stay lit.
function readLine(rows, index) {
  rows.forEach((row, i) => {
    row.classList.toggle('is-read', i <= index);
    row.classList.toggle('is-now', i === index);
  });
}

// A tree drawn on the stage: nodes as pills, edges as elbow lines in the SVG.
function createTree(scene, lines) {
  const nodes = new Map();
  const layer = el('div', 'tree');
  layer.style.inset = '0';
  scene.append(layer);

  // Add one node (and the edge from its parent).
  // `via` routes the edge out of the parent's right side and down a trunk at
  // that x, so it doesn't cut through the nodes in between.
  function add({ id, label, x, y, parent, kind, via }, animate = true) {
    if (parent && nodes.has(parent)) {
      const p = nodes.get(parent).spec;
      const mid = (p.y + y) / 2;
      const d = via
        ? `M${p.x + 28} ${p.y} H${via} V${y - 30} H${x} V${y - 13}`
        : `M${p.x} ${p.y + 13} V${mid} H${x} V${y - 13}`;
      const edge = svgEl('path', { d, class: `edge${kind === 'js' ? ' edge--orange' : ''}` });
      lines.append(edge);
      nodes.get(parent).edges.push(edge);
    }
    const pill = place(el('div', `tnode${kind ? ` tnode--${kind}` : ''}`, label), { x, y });
    if (!animate) pill.style.animation = 'none';
    layer.append(pill);
    nodes.set(id, { spec: { x, y }, pill, edges: [] });
    return pill;
  }

  return { add, get: (id) => nodes.get(id) };
}

// A download card with a progress bar that fills over `ms`.
async function download(scene, { x, y, name, size, ms }) {
  const card = place(el('div', 'dl'), { x, y });
  const row = el('div', 'dl__row');
  const status = el('span', '', 'downloading…');
  row.append(el('span', '', name), status);
  const bar = el('div', 'dl__bar');
  const fill = el('div', 'dl__fill');
  fill.style.transition = `width ${ms}ms linear`;
  bar.append(fill);
  card.append(row, bar);
  scene.append(card);
  await wait(30);
  fill.style.width = '100%';
  await wait(ms);
  card.classList.add('is-done');
  status.textContent = `✓ ${size}`;
}

// A note in grey code font, with optional bold orange parts.
function note(scene, { x, y, w, html }) {
  const box = place(el('p', 'note'), { x, y });
  if (w) box.style.maxWidth = `${w}px`;
  box.innerHTML = html;
  scene.append(box);
  return box;
}

// ── 00 · intro ───────────────────────────────────────────

// A plain hero: badge, title, one line, Start and a link to the studio.
async function sceneIntro() {
  const { scene } = newScene();
  const box = el('div', 'intro');
  const start = el('button', 'btn-primary', 'Start the walkthrough →');
  start.type = 'button';
  start.addEventListener('click', () => {
    playing = true;
    updatePlay();
    go(1);
  });
  const skip = el('a', 'btn-secondary', 'Skip to the studio');
  skip.href = 'studio.html';
  const actions = el('div', 'intro__actions');
  actions.append(skip, start);
  const kicker = el('p', 'intro__kicker');
  kicker.innerHTML = '<b>Day 1</b> Frontend training';
  box.append(
    kicker,
    Object.assign(el('h2', 'intro__title'), { innerHTML: 'How a browser<br><em>draws a page</em>' }),
    el('p', 'intro__sub', 'From typing an address to pixels on your screen, in ten steps, with DevTools open the whole way.'),
    actions,
  );
  scene.append(box);
  start.focus({ preventScroll: true });
  return 'wait';
}

// ── the page itself ──────────────────────────────────────

// Before the steps: the real hello.html, as text and as the browser draws it.
// The rest of the walkthrough is how one becomes the other.
async function sceneHello() {
  const { scene } = newScene();
  const box = el('div', 'hello');
  box.append(el('p', 'hello__kicker', 'Meet the page'), el('h2', 'hello__title', 'This is hello.html'));

  const pair = el('div', 'hello__pair');
  const { panel } = codePanel({ x: 0, y: 0, w: 420, h: 330, title: 'hello.html', meta: '12 lines of text', lines: HTML_SRC, lang: 'html' });
  panel.classList.add('hello__code');

  const arrow = el('div', 'hello__arrow', 'the browser draws it');

  const page = el('figure', 'hello__page');
  const bar = el('div', 'hello__bar');
  bar.append(el('span', 'hello__dots'), el('span', 'hello__url', PAGE_URL));
  const frame = el('iframe', 'hello__frame');
  frame.src = 'hello.html';
  frame.title = 'hello.html, rendered';
  page.append(bar, frame);
  pair.append(panel, arrow, page);

  const files = el('p', 'hello__files');
  files.innerHTML = 'Plus <code>hello.css</code> for the looks and <code>hello.js</code> for the button. Notice: the secret note isn’t drawn, and the button isn’t in the HTML at all.';

  const actions = el('div', 'intro__actions');
  const open = el('a', 'btn-secondary', 'Open it in a new tab');
  open.href = 'hello.html';
  open.target = '_blank';
  const next = el('button', 'btn-primary', 'How does text become this? →');
  next.type = 'button';
  next.addEventListener('click', () => go(current + 1));
  actions.append(open, next);

  box.append(pair, files, actions);
  scene.append(box);
  next.focus({ preventScroll: true });
  return 'wait';
}

// ── 01 · address ─────────────────────────────────────────

// The URL types into the real address bar above, Enter is pressed, and DNS
// answers with an IP. The request shows up in Network as (pending).
async function sceneAddress() {
  const { scene, lines } = newScene();
  devtools.show('network', false);
  const key = place(el('span', 'chip', 'Enter ↵'), { x: 440, y: 60 });
  key.style.fontSize = '18px';
  key.style.opacity = '0';
  scene.append(key);

  await wait(500);
  const omnibox = document.querySelector('.omnibox');
  omnibox.classList.add('is-typing');
  setUrl('');
  await typeInto($('omnibox-text'), PAGE_URL, 45);
  key.style.opacity = '1';
  await wait(350);
  pulseKey(key);
  omnibox.classList.remove('is-typing');
  setLoading(true);
  devtools.show('network');
  devtools.network.add('hello.html');
  await wait(500);

  // The URL, taken apart: which computer, which door, which file.
  const parts = [
    ['127.0.0.1', 'which computer', 'this laptop'],
    [':5500', 'which door', 'the port Live Server listens on'],
    ['/hello.html', 'which file', 'what we’re asking for'],
  ];
  const url = place(el('div', 'url-parts'), { x: 150, y: 170, w: 700 });
  scene.append(url);
  for (const [code, what, why] of parts) {
    const part = el('div', 'url-part');
    part.append(el('code', '', code), el('b', '', what), el('span', '', why));
    url.append(part);
    await wait(700);
  }
  note(scene, { x: 250, y: 400, w: 500, html: '↓ In Network, <code>hello.html</code> is waiting: <b>(pending)</b>.' }).style.textAlign = 'center';
}

// Light a key up as if it was pressed.
function pulseKey(key) {
  key.style.borderColor = 'var(--chrome-blue)';
  key.style.background = '#e8f0fe';
  key.style.color = 'var(--chrome-blue)';
}

// Type text into an element one character at a time.
async function typeInto(target, text, ms) {
  for (const ch of text) {
    target.textContent += ch;
    await wait(ms);
  }
}

// ── 02 · request and response ─────────────────────────

// One trail out with the question, one trail back with the answer, then the
// HTML text arrives line by line.
async function sceneRequest() {
  const { scene, lines } = newScene();
  devtools.show('network', false);
  devtools.network.focus('hello.html');
  const browser = node({ x: 60, y: 40, w: 190, icon: '◫', name: 'browser', sub: 'chrome · this tab' });
  const server = node({ x: 750, y: 40, w: 190, icon: '▤', name: 'server', sub: '127.0.0.1:5500' });
  scene.append(browser, server);
  await wait(800);

  await light(lines, [[250, 80], [750, 80]], { ms: 1100, label: 'GET /hello.html' });
  pulse(server);
  await wait(400);
   // green: the answer coming home
  await light(lines, [[750, 130], [250, 130]], { color: 'orange', ms: 1100, label: '200 OK · text/html · 412 B' });
  pulse(browser);
  devtools.network.finish('hello.html');

  const response = ['HTTP/1.1 200 OK', 'Content-Type: text/html', '', ...HTML_SRC];
  const { panel, rows } = codePanel({ x: 230, y: 200, w: 540, h: 350, title: 'response', meta: 'arriving…', lines: response, lang: 'html' });
  panel.querySelector('.src').style.cssText = 'font-size: 12.5px; line-height: 1.55; padding: 6px 0;';
  rows.forEach((row) => (row.style.visibility = 'hidden'));
  scene.append(panel);
  for (const row of rows) {
    row.style.visibility = 'visible';
    row.classList.add('is-read');
    await wait(120);
  }
  panel.querySelector('.panel__head span:last-child').textContent = 'complete · 412 B';
}

// ── 04 · parse ───────────────────────────────────────────

// Read the HTML line by line; nodes grow into the DOM; link and script start downloads.
async function sceneParse() {
  const { scene, lines } = newScene();
  const { panel, rows } = codePanel({ x: 20, y: 20, w: 410, h: 380, title: 'hello.html', meta: 'parsing', lines: HTML_SRC, lang: 'html' });
  scene.append(panel);
  const tree = createTree(scene, lines);
  note(scene, { x: 450, y: 6, html: '<span class="label-dim">dom</span>' });

  devtools.show('elements', false);
  await wait(500);
  tree.add(DOM[0]);
  devtools.elements.reveal(0);
  const downloads = [];
  for (let line = 1; line < HTML_SRC.length; line++) {
    readLine(rows, line);
    devtools.elements.reveal(line);
    for (const spec of DOM.filter((n) => n.line === line)) tree.add(spec);
    if (line === 3) {
      devtools.show('network');
      downloads.push(startDownload(scene, rows[3], { x: 20, y: 420, name: 'hello.css', size: '186 B', ms: 2200 }));
    }
    if (line === 4) downloads.push(startDownload(scene, rows[4], { x: 20, y: 480, name: 'hello.js', size: '214 B', ms: 2600 }));
    if (line === 6) devtools.show('elements');
    await wait(line === 3 || line === 4 ? 1100 : 420);
  }
  devtools.perf.upTo('parse', false);
  readLine(rows, -1);
  rows.forEach((row) => row.classList.add('is-read'));
  note(scene, { x: 300, y: 425, w: 300, html: '← found while parsing: <b>downloads start right away</b>, and the parser keeps going.' });
  await Promise.all(downloads);
}

// Mark the line that triggered a download, show its progress on the stage and
// as a row in Network, and finish both together.
async function startDownload(scene, row, spec) {
  row?.classList.add('is-found');
  devtools.network.add(spec.name);
  await download(scene, spec);
  devtools.network.finish(spec.name);
}

// ── 05 · CSSOM ───────────────────────────────────────────

// The CSS file becomes a tree of rules.
async function sceneCssom() {
  const { scene, lines } = newScene();
  const { panel, rows } = codePanel({ x: 20, y: 40, w: 430, h: 220, title: 'hello.css', meta: '186 B', lines: CSS_SRC, lang: 'css' });
  scene.append(panel);
  const tree = createTree(scene, lines);
  note(scene, { x: 480, y: 26, html: '<span class="label-dim">cssom</span>' });

  const rules = [
    { id: 'root', label: 'stylesheet', x: 720, y: 60, kind: 'rule' },
    { id: 'body', label: 'body · background', x: 720, y: 140, parent: 'root', kind: 'rule' },
    { id: 'h1', label: 'h1 · purple, 44px', x: 570, y: 230, parent: 'body', kind: 'rule' },
    { id: 'sub', label: '.sub · grey', x: 720, y: 300, parent: 'body', kind: 'rule' },
    { id: 'hidden', label: '.hidden · none', x: 870, y: 230, parent: 'body', kind: 'rule' },
    { id: 'button', label: 'button · purple border', x: 870, y: 370, parent: 'body', kind: 'rule' },
  ];
  devtools.show('elements', false);
  devtools.elements.select('h1');
  await wait(400);
  tree.add(rules[0]);
  for (let i = 0; i < CSS_SRC.length; i++) {
    if (i === 1) showH1Styles();
    readLine(rows, i);
    tree.add(rules[i + 1]);
    await wait(650);
  }
  readLine(rows, -1);
  rows.forEach((row) => row.classList.add('is-read'));
  hidePlayground(scene, { x: 20, y: 290, w: 430, h: 250 });
}

// A tiny rendered page. Click an element and it gets display: none: it leaves
// the page (the rest moves up) but stays in the DOM, dimmed in Elements.
function hidePlayground(scene, rect) {
  const page = place(el('div', 'try-page'), rect);
  page.append(el('p', 'try-page__label', 'your page · click something to hide it'));
  const items = [
    ['h1', el('h2', 'try-h1', 'Hello, World'), 'h1', 'hello.css:2', [['color', '#6941c6'], ['font-size', '44px']]],
    ['sub', el('p', 'try-sub', 'day 1 · how the web works'), '.sub', 'hello.css:3', [['color', 'grey']]],
  ];
  const secret = el('p', 'try-secret', 'a secret note');
  secret.hidden = true;
  const restore = el('button', 'try-btn try-btn--small', '↺ show again');
  restore.type = 'button';
  restore.hidden = true;
  page.append(...items.map((item) => item[1]), secret, restore);
  scene.append(page);
  devtools.elements.dim(['hidden']);

  for (const [key, node, selector, source, props] of items) {
    node.classList.add('is-clickable');
    node.title = 'click to hide';
    node.addEventListener('click', () => {
      pause();
      node.hidden = true;
      restore.hidden = false;
      devtools.show('elements');
      devtools.elements.select(key);
      devtools.elements.setDim(key, true);
      devtools.elements.styles([
        { selector: 'element.style', source: 'you just did this', props: [['display', 'none']] },
        { selector, source, props },
      ]);
    });
  }
  restore.addEventListener('click', () => {
    items.forEach(([key, node]) => {
      node.hidden = false;
      devtools.elements.setDim(key, false);
    });
    restore.hidden = true;
    devtools.elements.styles(null);
  });
  note(scene, { x: 470, y: 470, w: 500, html: '<code>p.hidden</code> was never drawn: <code>.hidden { display: none }</code>. It’s <b>still in the DOM</b>, just dimmed in Elements ↓' });
}

// DevTools' Styles pane for the selected <h1>: our rule, and the browser's own
// default rule under it with the font-size it lost crossed out.
function showH1Styles() {
  devtools.show('elements');
  devtools.elements.styles([
    { selector: 'h1', source: 'hello.css:2', props: [['color', '#6941c6'], ['font-size', '44px']] },
    { selector: 'h1', source: 'user agent stylesheet', props: [['display', 'block'], ['font-size', '2em', true], ['margin', '0.67em 0']] },
  ]);
  devtools.perf.upTo('css');
}

// ── 06 · JavaScript ──────────────────────────────────────

// The module script: first its import is fetched (the third wave), then it runs
// and adds a button to the DOM.
async function sceneJs() {
  const { scene, lines } = newScene();
  const { panel, rows } = codePanel({ x: 20, y: 30, w: 440, h: 190, title: 'hello.js', meta: 'module · runs after parsing', lines: JS_SRC, lang: 'js' });
  scene.append(panel);
  const tree = createTree(scene, lines);
  DOM.forEach((spec) => tree.add(spec, false));
  devtools.show('network', false);
  scene.append(place(el('span', 'chip', '⚑ parsing finished'), { x: 20, y: 236 }));

  await wait(900);
  readLine(rows, 0);
  await wait(600);
  readLine(rows, 1);
  note(scene, { x: 20, y: 290, w: 260, html: '<b>wave 3:</b> the browser only learns about <code>label.js</code> once it has read hello.js.' });
  devtools.show('network');
  await startDownload(scene, null, { x: 20, y: 360, name: 'label.js', size: '64 B', ms: 1600 });
  devtools.network.markers({ domContentLoaded: true });

  for (let i = 2; i < JS_SRC.length; i++) {
    readLine(rows, i);
    if (i === 4) {
      tree.add(BUTTON_NODE);
      devtools.show('elements');
      devtools.elements.addButton();
      devtools.elements.select('button');
    }
    await wait(900);
  }
  readLine(rows, -1);
  rows.forEach((row) => row.classList.add('is-read'));
  devtools.network.markers({ domContentLoaded: true, loaded: true });
  devtools.perf.upTo('script', false);
  setLoading(false);
  note(scene, { x: 20, y: 420, w: 420, html: 'The orange node didn’t come from the HTML: <b>JavaScript made it</b>. ↓ Elements shows it too.' });
  addPlayground(scene, tree);
}

// A button that runs three lines of DOM code. Each click adds a <p> to the
// tree on the stage and to Elements, the same way the script added the button.
function addPlayground(scene, tree) {
  const spots = [720, 820, 920];
  let added = 0;
  const button = el('button', 'try-btn');
  button.type = 'button';
  button.innerHTML = '▶ run <code>document.body.append(p)</code>';
  place(button, { x: 20, y: 480 });
  scene.append(button);
  button.addEventListener('click', () => {
    pause();
    added++;
    tree.add({ id: `new-${added}`, label: `p · ${added}`, x: spots[added - 1], y: 420, parent: 'body', kind: 'js', via: 995 });
    devtools.show('elements');
    devtools.elements.addNode(`new-${added}`, `<p>added ${added}</p>`);
    if (added === spots.length) {
      button.disabled = true;
      button.innerHTML = 'that’s enough for one page 🙂';
    }
  });
}

// ── 07 · render tree ─────────────────────────────────────

// Grey out what isn't drawn: <head> and its children, and display: none.
async function sceneRenderTree() {
  const { scene, lines } = newScene();
  devtools.show('performance', false);
  devtools.perf.upTo('style');
  const tree = createTree(scene, lines);
  [...DOM, BUTTON_NODE].forEach((spec) => tree.add(spec, false));

  const { box: cssom, body: cssomBody } = traced('panel', { x: 20, y: 60, w: 330, h: 190 });
  cssomBody.innerHTML = `<div class="panel__head"><span>CSSOM</span><span>5 rules</span></div>`;
  const pre = el('pre', 'src');
  const rows = CSS_SRC.map((line) => {
    const row = el('span', 'src__line is-read');
    row.innerHTML = colourCode(line.replace(/\s+/g, ' '), 'css');
    return row;
  });
  pre.style.fontSize = '12px';
  pre.append(...rows);
  cssomBody.append(pre);
  scene.append(cssom);
  note(scene, { x: 362, y: 120, html: '<span class="plus">+</span>' });

  await wait(1000);
  for (const id of ['head', 'link', 'script']) {
    tree.get(id).pill.classList.add('is-gone');
    tree.get(id).edges.forEach((edge) => (edge.style.opacity = '.15'));
    await wait(450);
  }
  await wait(400);
  rows[3].classList.add('is-now');
  await wait(500);
  tree.get('hidden').pill.classList.add('is-gone');
  await wait(600);
  note(scene, { x: 20, y: 290, w: 380, html: '<code>display: none</code> → not in the render tree.<br><code>visibility: hidden</code> → still takes up its space, just invisible.' });
}

// ── 07 · the box model ───────────────────────────────────

// The four layers of a box. `photo` is the framed-photo part each one stands for.
const BOX_PARTS = [
  { key: 'content', photo: 'the photo', css: 'width × height' },
  { key: 'padding', photo: 'the mat around it', css: 'padding' },
  { key: 'border', photo: 'the frame', css: 'border' },
  { key: 'margin', photo: 'bare wall to the next frame', css: 'margin' },
];

// Sliders for the CSS half: name, range and the button's starting value.
const BOX_SLIDERS = { padding: [0, 40, 12], border: [0, 12, 2], margin: [0, 40, 16] };

// First a framed photo on a wall, each part named in turn. Then the same four layers
// on the real button, with sliders, a Computed box diagram and live element.style.
async function sceneBox() {
  const { scene } = newScene();
  devtools.show('elements', false);
  devtools.elements.select('button');
  devtools.elements.styles(null);

  const wall = buildWall(scene);
  const legend = place(el('div', 'bm-legend'), { x: 610, y: 40, w: 360 });
  const rows = {};
  for (const part of BOX_PARTS) {
    const row = el('div', `bm-row bm-row--${part.key}`);
    const swatch = el('span', `bm-swatch bm-swatch--${part.key}`);
    const name = el('span', 'bm-row__name', part.key);
    const photo = el('span', 'bm-row__photo', part.photo);
    const control = el('span', 'bm-row__control');
    row.append(swatch, name, photo, control);
    row.addEventListener('pointerenter', () => scene.dataset.lit = part.key);
    row.addEventListener('pointerleave', () => delete scene.dataset.lit);
    legend.append(row);
    rows[part.key] = row;
  }
  scene.append(legend);

  // 1 · the analogy: name each part of the framed photo.
  await wait(700);
  for (const part of BOX_PARTS) {
    rows[part.key].classList.add('is-shown');
    scene.dataset.lit = part.key;
    await wait(1500);
  }
  delete scene.dataset.lit;
  await wait(600);

  // 2 · the same layers on the button from hello.html.
  wall.classList.add('is-out');
  const page = buildBoxPage(scene);
  const diagram = buildComputed(scene);
  const total = place(el('p', 'bm-total'), { x: 610, y: 470 });
  scene.append(total);
  legend.classList.add('is-css');

  const inputs = {};
  const update = () => {
    const v = Object.fromEntries(Object.entries(inputs).map(([k, input]) => [k, Number(input.value)]));
    const pad = `${v.padding}px ${v.padding * 2}px`;
    Object.assign(page.button.style, { padding: pad, borderWidth: `${v.border}px` });
    page.margin.style.padding = `${v.margin}px`;
    for (const [k, input] of Object.entries(inputs)) input.nextElementSibling.textContent = k === 'padding' ? pad : `${v[k]}px`;
    const content = page.content;
    const w = content.offsetWidth;
    const h = content.offsetHeight;
    rows.content.querySelector('.bm-row__control').textContent = `${w} × ${h}`;
    diagram.set({ ...v, w, h });
    const outer = w + 4 * v.padding + 2 * v.border;
    total.innerHTML = `On screen: <b>${w}</b> + <b>${4 * v.padding}</b> padding + <b>${2 * v.border}</b> border = <b>${outer}px</b> wide, plus <b>${2 * v.margin}px</b> of margin.`;
    devtools.elements.styles([
      { selector: 'element.style', source: '', props: [['padding', pad], ['border-width', `${v.border}px`], ['margin', `${v.margin}px`]] },
      { selector: 'button', source: 'hello.css:5', props: [['border', '2px solid #6941c6']] },
      { selector: 'button', source: 'user agent stylesheet', props: [['padding', '1px 6px', true], ['margin', '0', true]] },
    ]);
  };
  for (const [key, [min, max, value]] of Object.entries(BOX_SLIDERS)) {
    const input = Object.assign(el('input'), { type: 'range', min, max, value });
    input.setAttribute('aria-label', key);
    input.addEventListener('input', () => {
      pause();
      update();
    });
    rows[key].querySelector('.bm-row__control').append(input, el('output'));
    inputs[key] = input;
  }
  update();

  // Show each slider at work once, unless someone grabs one first.
  await wait(1400);
  for (const [key, to] of [['padding', 32], ['padding', 12], ['border', 10], ['border', 2], ['margin', 40], ['margin', 16]]) {
    if (!playing) return;
    scene.dataset.lit = key;
    await slide(inputs[key], to, 700, update);
    await wait(350);
  }
  delete scene.dataset.lit;
}

// The wall with two framed photos: a big one we name, and its neighbour.
function buildWall(scene) {
  const wall = place(el('div', 'bm-wall'), { x: 40, y: 40, w: 540, h: 460 });
  const frame = (big) => {
    const margin = el('div', `bm-frame-margin${big ? ' is-main' : ''}`);
    const border = el('div', 'bm-frame');
    const mat = el('div', 'bm-mat');
    const photo = el('div', 'bm-photo');
    photo.append(el('span', 'bm-photo__sun'), el('span', 'bm-photo__hill'), el('span', 'bm-photo__hill bm-photo__hill--back'));
    mat.append(photo);
    border.append(mat);
    margin.append(border);
    return margin;
  };
  wall.append(frame(true), frame(false));
  scene.append(wall);
  return wall;
}

// hello.html again, zoomed in on the button: the line above it, and the line below.
function buildBoxPage(scene) {
  const page = place(el('div', 'bm-page'), { x: 40, y: 40, w: 540, h: 460 });
  const margin = el('div', 'bm-margin');
  const button = el('div', 'bm-button');
  const content = el('span', 'bm-content', 'ENTER');
  button.append(content);
  margin.append(button);
  page.append(el('p', 'bm-text', 'day 1 · how the web works'), margin, el('p', 'bm-text', 'the next element'));
  scene.append(page);
  return { page, margin, button, content };
}

// The box diagram from DevTools → Computed: four nested boxes with their sizes.
function buildComputed(scene) {
  const root = place(el('div', 'bm-computed'), { x: 610, y: 250, w: 360 });
  const layers = {};
  let parent = root;
  for (const key of ['margin', 'border', 'padding']) {
    const layer = el('div', `cd cd--${key}`);
    layer.append(el('span', 'cd__name', key));
    for (const side of ['t', 'r', 'b', 'l']) layer.append(el('span', `cd__n cd__n--${side}`));
    parent.append(layer);
    layers[key] = layer;
    parent = layer;
  }
  const content = el('div', 'cd cd--content');
  parent.append(content);
  scene.append(root);

  const sides = (layer, v, h = v) => {
    const [t, r, b, l] = layer.querySelectorAll(':scope > .cd__n');
    t.textContent = b.textContent = v || '–';
    r.textContent = l.textContent = h || '–';
  };
  return {
    set({ margin, border, padding, w, h }) {
      sides(layers.margin, margin);
      sides(layers.border, border);
      sides(layers.padding, padding, padding * 2);
      content.textContent = `${w} × ${h}`;
    },
  };
}

// ── 08 · layout ──────────────────────────────────────────

// A real mini page with dashed boxes and their measured sizes. The slider changes
// its width, and the sizes update: that's a reflow.
async function sceneLayout() {
  const { scene } = newScene();
  devtools.show('performance', false);
  devtools.perf.upTo('layout');
  const { screen, items } = mockScreen(scene);
  screen.classList.add('is-layout');
  const control = place(el('label', 'width-control'), { x: 640, y: 120 });
  const input = Object.assign(el('input'), { type: 'range', min: 200, max: 580, value: 580 });
  const out = el('output', '', '580px');
  control.append('width', input, out);
  scene.append(control);

  const measure = () => {
    out.textContent = `${input.value}px`;
    screen.style.width = `${input.value}px`;
    items.forEach(labelSize);
  };
  input.addEventListener('input', () => {
    pause();
    measure();
  });
  measure();
  note(scene, { x: 640, y: 170, w: 320, html: 'Each dashed box is one element. The browser computes its <b>x, y, width and height</b> from the CSS and the window size.<br><br>Text wraps → boxes get taller → everything below moves.' });

  await wait(1600);
  for (const width of [440, 300, 210, 380, 580]) {
    if (!playing) return;
    await slide(input, width, 600, measure);
    await wait(500);
  }
}

// Move a slider smoothly to a value, calling onStep every frame.
function slide(input, to, ms, onStep) {
  const mine = token;
  const from = Number(input.value);
  const start = performance.now();
  return new Promise((resolve) => {
    const frame = (now) => {
      if (!alive(mine)) return;
      const p = Math.min(1, (now - start) / ms);
      input.value = Math.round(from + (to - from) * (1 - (1 - p) ** 3));
      onStep();
      if (p < 1) requestAnimationFrame(frame);
      else resolve();
    };
    requestAnimationFrame(frame);
  });
}

// The mock page used by layout and paint: h1, p.sub and the button.
function mockScreen(scene, { x = 40, y = 60, w = 580, h = 400 } = {}) {
  const screen = place(el('div', 'screen'), { x, y, w, h });
  const bg = el('div', 'paint-bg');
  const page = el('div', 'screen__page');
  const h1 = el('div', 'mock mock-h1', 'Hello, World');
  const p = el('div', 'mock mock-p', 'day 1 · how the web works');
  const button = el('div', 'mock mock-btn', 'ENTER');
  const items = [h1, p, button];
  items.forEach((item) => item.append(el('span', 'mock-size')));
  page.append(...items);
  screen.append(bg, page, el('div', 'scanline'));
  scene.append(screen);
  return { screen, items };
}

// Write an element's measured size above it.
function labelSize(item) {
  item.querySelector('.mock-size').textContent = `${item.offsetWidth} × ${item.offsetHeight}`;
}

// ── 09 · paint ───────────────────────────────────────────

// Fill the boxes in paint order, with a scanline sweeping for each pass.
async function scenePaint() {
  const { scene } = newScene();
  devtools.show('performance', false);
  devtools.perf.upTo('paint');
  const { screen, items } = mockScreen(scene);
  items.forEach(labelSize);
  const list = place(el('ol', 'paint-list'), { x: 660, y: 110 });
  const steps = ['background', 'text', 'button label', 'button border'];
  steps.forEach((step) => list.append(el('li', '', step)));
  scene.append(list);

  await wait(900);
  screen.classList.add('is-painted');
  const scan = screen.querySelector('.scanline');
  for (let i = 0; i < steps.length; i++) {
    list.children[i].classList.add('is-on');
    scan.classList.remove('is-running');
    void scan.offsetWidth;
    scan.classList.add('is-running');
    screen.classList.add(`paint-${i + 1}`);
    await wait(1200);
  }
  note(scene, { x: 660, y: 290, w: 300, html: 'Paint makes a list of drawing commands and turns them into pixels.<br><br>Big blurry shadows and filters cost the most.' });
}

// ── 10 · composite ───────────────────────────────────────

// The frame splits into its layers in 3D, then they snap together.
async function sceneComposite() {
  const { scene } = newScene();
  devtools.show('performance', false);
  devtools.perf.upTo('composite');
  const layers = place(el('div', 'layers'), { x: 40, y: 60, w: 580, h: 400 });
  const stack = el('div', 'layers__stack');
  const bg = el('div', 'layer layer--bg');
  bg.append(el('span', 'layer__name', 'layer 1 · background'));
  const text = el('div', 'layer layer--text');
  text.append(el('span', 'layer__name', 'layer 2 · text'), mockText('h1'), mockText('p'));
  const btn = el('div', 'layer layer--btn');
  const button = el('div', 'mock mock-btn', 'ENTER');
  Object.assign(button.style, { borderColor: 'var(--page-ink)', color: 'var(--page-ink)', outline: 'none', marginTop: '150px' });
  btn.append(el('span', 'layer__name', 'layer 3 · button (animated)'), button);
  stack.append(bg, text, btn);
  layers.append(stack);
  scene.append(layers);

  await wait(900);
  layers.classList.add('is-apart');
  devtools.show('layers');
  devtools.layers.on();
  note(scene, { x: 660, y: 140, w: 300, html: 'Each layer is a finished picture.<br><br>Elements that move get their own layer, so moving them only means <b>restacking</b>: no layout, no paint.' });
  await wait(3400);
  layers.classList.remove('is-apart');
  await wait(1400);
}

// A painted text line for the composite layers.
function mockText(kind) {
  const node = el('div', `mock ${kind === 'h1' ? 'mock-h1' : 'mock-p'}`, kind === 'h1' ? 'Hello, World' : 'day 1 · how the web works');
  Object.assign(node.style, { outline: 'none', color: kind === 'h1' ? 'var(--page-ink)' : 'grey' });
  if (kind === 'h1') node.style.marginTop = '-60px';
  return node;
}

// ── 11 · reveal ──────────────────────────────────────────

// Hello, World settles in like the Portal, then Enter, then this page's real
// numbers from the browser you're using.
async function sceneReveal() {
  const { scene } = newScene();
  const box = el('div', 'reveal');
  const enter = el('button', 'btn-primary', 'Enter the studio →');
  enter.type = 'button';
  enter.addEventListener('click', enterStudio);
  box.append(el('p', 'reveal__kicker', 'hello.html, drawn'), el('h2', 'reveal__title', 'Hello, World'), el('p', 'reveal__sub', 'day 1 · how the web works'), enter, realTimings());
  scene.append(box);
  await wait(1500);
  enter.focus({ preventScroll: true });
  return 'wait';
}

// What this very page took, measured by the browser you're using, as a hood strip.
function realTimings() {
  const strip = el('div', 'hood');
  const fill = () => {
    const [nav] = performance.getEntriesByType('navigation');
    if (!nav) return;
    const ms = (n) => `${Math.max(0, Math.round(n))} ms`;
    strip.replaceChildren(el('span', 'hood__label', 'This page, measured for real:'));
    for (const [name, value] of [
      ['first byte', nav.responseStart - nav.requestStart],
      ['DOM ready', nav.domContentLoadedEventEnd],
      ['loaded', nav.loadEventEnd],
    ]) {
      const item = el('span', 'hood__item', `${name} `);
      item.append(el('b', '', ms(value)));
      strip.append(item);
    }
  };
  // loadEventEnd is 0 until the load event has finished, so wait for it.
  if (document.readyState === 'complete' && performance.getEntriesByType('navigation')[0]?.loadEventEnd) fill();
  else addEventListener('load', () => setTimeout(fill), { once: true });
  return strip;
}

// Fade to white, then the studio opens.
function enterStudio() {
  const wipe = el('div', 'wipe');
  document.body.append(wipe);
  requestAnimationFrame(() => wipe.classList.add('is-running'));
  setTimeout(() => (location.href = 'studio.html'), reduceMotion ? 0 : 500);
}

// ── player ───────────────────────────────────────────────

// Show scene i: stop the old one, update rail and caption, run it, then
// move on by itself while playing.
async function go(i) {
  current = Math.max(0, Math.min(SCENES.length - 1, i));
  token++;
  timers.forEach(clearTimeout);
  timers = [];
  const mine = token;
  const scene = SCENES[current];
  app.dataset.scene = scene.id;
  app.classList.toggle('is-bare', !scene.rail);
  fitStage();
  prefill(current);
  renderCaption(scene);
  renderRail();
  history.replaceState(null, '', `#${scene.id}`);

  const result = await scene.run();
  if (result === 'wait' || !alive(mine)) return;
  await wait(2600);
  if (playing && alive(mine)) go(current + 1);
}

// Put the browser UI and DevTools where they'd be after all earlier steps,
// so jumping straight to a step shows the right state.
function prefill(index) {
  devtools.reset();
  setUrl('');
  setLoading(false);
  document.querySelector('.omnibox').classList.remove('is-typing');
  SCENES.slice(0, index).forEach((scene) => scene.after?.());
}

// What the address bar shows; the tab title follows it.
function setUrl(text) {
  $('omnibox-text').textContent = text;
  $('tab-title').textContent = text ? text.split('/').pop() : 'New Tab';
}

// The spinning favicon and Chrome's thin loading bar.
function setLoading(on) {
  app.classList.toggle('is-loading', on);
}

// The step number, title and explanation above the browser.
function renderCaption(scene) {
  const index = SCENES.indexOf(scene);
  const steps = SCENES.filter((s) => s.rail);
  $('caption-step').textContent = scene.rail ? `Step ${steps.indexOf(scene) + 1} of ${steps.length}` : '';
  $('caption-title').textContent = scene.title;
  $('caption-text').innerHTML = scene.text;
  $('count').textContent = `${String(index + 1).padStart(2, '0')} / ${SCENES.length} · ${scene.id}`;
  renderHood(scene.hood ?? []);
}

// UNDER THE HOOD: the real APIs and DevTools panels behind this step.
function renderHood(items) {
  const hood = $('hood');
  hood.replaceChildren();
  if (!items.length) return;
  hood.append(el('span', 'hood__label', 'UNDER THE HOOD'), ...items.map((item) => el('span', 'hood__item', item)));
}

// The step list along the top: done, current, and the ones still to come.
function renderRail() {
  const steps = SCENES.filter((scene) => scene.rail);
  $('rail').replaceChildren(
    ...steps.map((scene) => {
      const index = SCENES.indexOf(scene);
      const number = steps.indexOf(scene) + 1;
      const button = el('button', 'rail__step');
      button.type = 'button';
      button.setAttribute('aria-label', `step ${number}: ${scene.rail}`);
      button.append(el('span', '', `${String(number).padStart(2, '0')} ${scene.rail}`));
      button.classList.toggle('is-done', index < current);
      button.classList.toggle('is-current', index === current);
      button.addEventListener('click', () => {
        pause();
        go(index);
      });
      return button;
    }),
  );
}

// Stop moving on by itself (any manual step pauses).
function pause() {
  playing = false;
  updatePlay();
}

// The play button shows what clicking it will do.
function updatePlay() {
  $('play').textContent = playing ? '❚❚' : '▶';
  $('play').setAttribute('aria-pressed', String(playing));
}

// Play or pause; playing again moves on from here.
function togglePlay() {
  playing = !playing;
  updatePlay();
  if (playing) go(current + 1);
}

// Arrow keys step, space plays/pauses, R replays the step, H hides the guide.
function handleKey(event) {
  if (event.target.closest('input')) return;
  const actions = {
    ArrowRight: () => (pause(), go(current + 1)),
    ArrowLeft: () => (pause(), go(current - 1)),
    Home: () => (pause(), go(0)),
    End: () => (pause(), go(SCENES.length - 1)),
    ' ': togglePlay,
    r: () => go(current),
    f: toggleFullscreen,
    h: toggleGuide,
  };
  const action = actions[event.key.length === 1 ? event.key.toLowerCase() : event.key];
  if (!action || (event.key === ' ' && event.target.closest('button'))) return;
  event.preventDefault();
  action();
}

// Fullscreen for the projector.
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen?.();
  else document.documentElement.requestFullscreen?.();
}

// Collapse the guide to its header, or open it again. The stage refits.
function toggleGuide() {
  const open = $('guide').classList.toggle('is-collapsed') === false;
  $('guide-toggle').setAttribute('aria-expanded', String(open));
  $('guide-toggle').textContent = open ? '–' : '+';
  $('guide-toggle').title = open ? 'Hide the guide (H)' : 'Show the guide (H)';
  fitStage();
}

// Scale the 1000×560 stage to fit the space left of the guide card, and
// centre it there. A collapsed guide (or the intro) gives back the full width.
function fitStage() {
  const box = $('stage-wrap').getBoundingClientRect();
  const guide = $('guide');
  const open = !app.classList.contains('is-bare') && !guide.classList.contains('is-collapsed');
  const room = open ? box.width - guide.offsetWidth - 24 : box.width;
  const scale = Math.min(room / 1000, box.height / 560);
  stage.style.setProperty('--scale', Math.max(0.3, scale).toFixed(3));
  stage.style.setProperty('--stage-x', `${room / 2}px`);
}

// Wire the controls and start at the scene in the URL (or the intro).
function start() {
  $('prev').addEventListener('click', () => (pause(), go(current - 1)));
  $('next').addEventListener('click', () => (pause(), go(current + 1)));
  $('play').addEventListener('click', togglePlay);
  $('first').addEventListener('click', () => (pause(), go(0)));
  $('fullscreen').addEventListener('click', toggleFullscreen);
  document.addEventListener('fullscreenchange', () => $('fullscreen').setAttribute('aria-pressed', String(Boolean(document.fullscreenElement))));
  $('guide-toggle').addEventListener('click', toggleGuide);
  // On a narrow window the open guide would cover the stage: start it closed.
  if (innerWidth < 900) toggleGuide();
  document.addEventListener('keydown', handleKey);
  const resize = new ResizeObserver(fitStage);
  resize.observe($('stage-wrap'));
  resize.observe($('guide'));
  fitStage();
  const fromHash = SCENES.findIndex((scene) => scene.id === location.hash.slice(1));
  playing = fromHash <= 0;
  updatePlay();
  go(Math.max(0, fromHash));
}

start();
