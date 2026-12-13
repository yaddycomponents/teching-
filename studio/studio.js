// Studio: the project's code on the left, the running app on the right, in one window.
// Read-only: you still edit in your real editor. When a file changes, the studio
// shows the new code and reloads the app, like Live Server does.
import { highlightLines, languageOf } from './highlight.js';
import { mapHtml, htmlEntryAt, htmlEntryFor, mapCss, cssRuleAt, jsSelectorAt, queryAll } from './sourcemap.js';
import { createOverlay, describe } from './inspect.js';

// The projects the studio can open. Each lists only the files interns write, in the
// order a lesson reads them; the teaching code (js/teach, the todo's pretend server
// and DevTools) stays out of sight. A file the checkpoint doesn't have isn't shown.
const MY_DAY_TREE = [
  'index.html',
  'styles.css',
  { folder: 'css', open: true, files: ['base.css', 'layout.css', 'profile.css', 'cards.css', 'today.css'] },
  'data.json',
  { folder: 'js', open: true, files: ['app.js', 'render.js', 'api.js', 'storage.js'] },
  'README.md',
  'NOTES.template.md',
  'BUG-HUNT.md',
];

const PROJECTS = {
  'my-day': { name: 'my-day', repo: 'day1-my-day', html: 'index.html', tree: MY_DAY_TREE, first: 'js/render.js', folders: ['js', 'css'] },
  todo: {
    name: 'todo',
    repo: 'todo',
    html: 'todo.html',
    tree: ['todo.html', { folder: 'todo', open: true, files: ['app.js', 'todo.css'] }, { folder: 'todo/css', open: true, files: ['base.css', 'form.css', 'list.css'] }],
    first: 'todo/app.js',
    folders: ['todo', 'todo/css'],
  },
};

// The project that's open now.
function project() {
  return PROJECTS[prefs.project] ?? PROJECTS['my-day'];
}

const ICONS = { js: 'JS', css: '#', html: '<>', json: '{}', md: 'M↓', text: '≡' };
const SAVE_KEY = 'studio';
const IS_LOCAL = ['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname);

const $ = (id) => document.getElementById(id);
const studio = $('studio');
const frame = $('frame');

const texts = new Map(); // path → file text (null when the file doesn't exist)
const scrolls = new Map(); // path → editor scroll position
const prefs = loadPrefs();
const maps = new Map(); // path → { text, map } so a file is parsed once per version
const overlay = createOverlay(frame);
let inspecting = false;
let consoleRows = [];
let hookedDocument = null; // the frame keeps one window object across loads, so track the document

// ── prefs ────────────────────────────────────────────────

// Everything the studio remembers between reloads (Live Server reloads this page too).
function loadPrefs() {
  const fallback = {
    tabs: ['js/render.js'],
    active: 'js/render.js',
    layout: 'split',
    width: 'fill',
    teach: true,
    url: 'index.html',
    explorer: true,
    console: false,
    codeSize: 14,
    browserShare: 0.46,
    openFolders: ['js', 'css'],
    project: 'my-day',
    saved: {}, // per project: its tabs, active file, address and open folders
  };
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(SAVE_KEY)) };
  } catch {
    return fallback;
  }
}

// Save the prefs (call after every change).
function savePrefs() {
  localStorage.setItem(SAVE_KEY, JSON.stringify(prefs));
}

// ── files ────────────────────────────────────────────────

// Every path in the tree, folders flattened.
function allPaths() {
  return project().tree.flatMap((item) => (typeof item === 'string' ? [item] : item.files.map((file) => `${item.folder}/${file}`)));
}

// Fetch one file fresh from the server, or null if it isn't there.
async function fetchText(path) {
  try {
    const res = await fetch(path, { cache: 'no-store' });
    return res.ok ? await res.text() : null;
  } catch {
    return null;
  }
}

// Fetch every file once, so the tree knows which ones exist.
async function loadAll() {
  const paths = allPaths();
  const results = await Promise.all(paths.map(fetchText));
  paths.forEach((path, i) => texts.set(path, results[i]));
}

// ── explorer ─────────────────────────────────────────────

// Draw the file tree, leaving out files this checkpoint doesn't have.
function renderTree() {
  const exists = (path) => texts.get(path) !== null;
  const items = project()
    .tree.map((item) => {
      if (typeof item === 'string') return exists(item) ? fileItem(item, 0) : null;
      const files = item.files.filter((file) => exists(`${item.folder}/${file}`));
      return files.length ? folderItem({ ...item, files }) : null;
    })
    .filter(Boolean);
  $('tree').replaceChildren(...items);
}

// A folder row that opens and closes, with its files under it.
function folderItem({ folder, files }) {
  const li = document.createElement('li');
  const isOpen = prefs.openFolders.includes(folder);
  const button = treeButton(`${isOpen ? '▾' : '▸'}`, folder.split('/').pop(), 'is-folder', folder.split('/').length - 1);
  button.setAttribute('aria-expanded', String(isOpen));
  button.addEventListener('click', () => toggleFolder(folder));

  const list = document.createElement('ul');
  list.hidden = !isOpen;
  list.append(...files.map((file) => fileItem(`${folder}/${file}`, folder.split('/').length)));
  li.append(button, list);
  return li;
}

// A file row; dimmed when the file doesn't exist on this checkpoint.
function fileItem(path, depth) {
  const li = document.createElement('li');
  const lang = languageOf(path);
  const button = treeButton(ICONS[lang], path.split('/').pop(), `is-${lang}`, depth);
  button.dataset.path = path;
  button.classList.toggle('is-open', path === prefs.active);
  button.classList.toggle('is-missing', texts.get(path) === null);
  if (texts.get(path) === null) button.title = 'Not in this checkpoint';
  button.addEventListener('click', () => openFile(path));
  li.append(button);
  return li;
}

// The shared look of a tree row: icon, name, indent.
function treeButton(icon, name, typeClass, depth) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `tree__item ${typeClass}`;
  button.style.setProperty('--depth', depth);
  button.innerHTML = `<span class="tree__icon"></span><span class="tree__name"></span>`;
  button.querySelector('.tree__icon').textContent = icon;
  button.querySelector('.tree__name').textContent = name;
  return button;
}

// Open or close a folder in the tree.
function toggleFolder(folder) {
  const open = new Set(prefs.openFolders);
  open.has(folder) ? open.delete(folder) : open.add(folder);
  prefs.openFolders = [...open];
  savePrefs();
  renderTree();
}

// ── projects ─────────────────────────────────────────────

// Open another project: keep this one's tabs and address, restore the other's.
async function switchProject(key) {
  if (key === prefs.project) return;
  rememberScroll();
  prefs.saved[prefs.project] = { tabs: prefs.tabs, active: prefs.active, url: prefs.url, openFolders: prefs.openFolders };
  const next = PROJECTS[key];
  const saved = prefs.saved[key] ?? { tabs: [next.first], active: next.first, url: next.html, openFolders: next.folders };
  Object.assign(prefs, saved, { project: key });
  savePrefs();
  showProject();
  navigate(prefs.url);
  await loadAll();
  pruneTabs();
  renderEditor();
  $('code').scrollTop = scrolls.get(prefs.active) ?? 0;
}

// Close tabs for files that aren't in the explorer (an old save, or a file this
// checkpoint doesn't have), and open the project's first file if none are left.
function pruneTabs() {
  prefs.tabs = prefs.tabs.filter((path) => texts.get(path) != null);
  if (!prefs.tabs.length && texts.get(project().first) != null) prefs.tabs = [project().first];
  if (!prefs.tabs.includes(prefs.active)) prefs.active = prefs.tabs[0] ?? null;
  savePrefs();
}

// The project's name in the switcher, the title bar and the status bar.
function showProject() {
  const { name, repo } = project();
  document.querySelectorAll('[data-project]').forEach((button) => button.setAttribute('aria-pressed', String(button.dataset.project === prefs.project)));
  document.querySelector('.titlebar__title').innerHTML = `${name} — <b>studio</b>`;
  document.querySelector('.status__branch').textContent = `⑂ ${repo}`;
  document.title = `${name} — studio`;
  $('address-input').value = prefs.url;
}

// ── editor ───────────────────────────────────────────────

// Show a file: add a tab for it if needed and make it the active one.
function openFile(path) {
  rememberScroll();
  if (!prefs.tabs.includes(path)) prefs.tabs.push(path);
  prefs.active = path;
  savePrefs();
  renderEditor();
  $('code').scrollTop = scrolls.get(path) ?? 0;
}

// Close a tab; the neighbour becomes active.
function closeTab(path) {
  const index = prefs.tabs.indexOf(path);
  prefs.tabs.splice(index, 1);
  if (prefs.active === path) prefs.active = prefs.tabs[Math.max(0, index - 1)] ?? null;
  savePrefs();
  renderEditor();
  $('code').scrollTop = scrolls.get(prefs.active) ?? 0;
}

// Keep the scroll position of the file we're leaving.
function rememberScroll() {
  if (prefs.active) scrolls.set(prefs.active, $('code').scrollTop);
}

// Redraw tabs, breadcrumbs, the code and the status bar.
function renderEditor() {
  renderTabs();
  renderCode();
  renderTree();
  renderStatus();
}

// One tab per open file; the active one has the mauve top line.
function renderTabs() {
  const tabs = prefs.tabs.map((path) => {
    const lang = languageOf(path);
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.role = 'tab';
    tab.className = `tab is-${lang}`;
    tab.dataset.path = path;
    tab.classList.toggle('is-active', path === prefs.active);
    tab.setAttribute('aria-selected', String(path === prefs.active));
    tab.innerHTML = `<span class="tab__icon"></span><span class="tab__name"></span><span class="tab__close" aria-label="Close">×</span>`;
    tab.querySelector('.tab__icon').textContent = ICONS[lang];
    tab.querySelector('.tab__name').textContent = path.split('/').pop();
    return tab;
  });
  $('tabs').replaceChildren(...tabs);
}

// Tabs: a click on × closes, anywhere else switches.
function handleTabClick(event) {
  const tab = event.target.closest('.tab');
  if (!tab) return;
  if (event.target.closest('.tab__close')) closeTab(tab.dataset.path);
  else openFile(tab.dataset.path);
}

// The highlighted code, one row per line with its number.
function renderCode() {
  const path = prefs.active;
  $('crumbs').replaceChildren(...(path ? path.split('/') : []).map((part) => Object.assign(document.createElement('span'), { textContent: part })));
  if (!path) return $('code').replaceChildren(emptyState('open a file from the explorer'));

  const text = texts.get(path);
  if (text === null || text === undefined) return $('code').replaceChildren(emptyState(`${path} isn't in this checkpoint`));

  const lines = highlightLines(text.replace(/\n$/, ''), languageOf(path));
  $('code').innerHTML = lines
    .map((html, i) => `<div class="line"><span class="line__no">${i + 1}</span><span>${html || ' '}</span></div>`)
    .join('');
}

// A centred grey message in the editor.
function emptyState(message) {
  const p = document.createElement('p');
  p.className = 'code__empty';
  p.textContent = `// ${message}`;
  return p;
}

// Flash and scroll to the first line that changed, so the class sees the edit.
function flashChange(before, after) {
  const a = (before ?? '').split('\n');
  const b = after.split('\n');
  let line = 0;
  while (line < b.length && a[line] === b[line]) line++;
  const row = $('code').children[line];
  if (!row) return;
  row.classList.add('is-flash');
  row.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

// Bigger or smaller code, for the projector.
function zoom(step) {
  prefs.codeSize = Math.min(24, Math.max(11, prefs.codeSize + step));
  document.documentElement.style.setProperty('--code-size', `${prefs.codeSize}px`);
  savePrefs();
}

// ── status bar ───────────────────────────────────────────

// File name, language, line count and the error/warning counts.
function renderStatus() {
  const text = texts.get(prefs.active);
  $('status-file').textContent = prefs.active ?? '';
  $('status-lang').textContent = prefs.active ? languageOf(prefs.active).toUpperCase() : '';
  $('status-lines').textContent = text ? `${text.split('\n').length} lines` : '';
  $('status-live').textContent = IS_LOCAL ? `▶ Live · ${location.host}` : `▶ ${location.host}`;

  const errors = consoleRows.filter((row) => row.level === 'error').length;
  const warnings = consoleRows.filter((row) => row.level === 'warn').length;
  $('status-errors').textContent = `✗ ${errors}  ⚠ ${warnings}`;
  $('status-errors').classList.toggle('has-errors', errors > 0);
}

// ── browser ──────────────────────────────────────────────

// The app's address with the teach flag set from the toggle.
function appUrl(path) {
  const url = new URL(path || project().html, location.href);
  url.searchParams.set('teach', prefs.teach ? '1' : '0');
  return url.pathname + url.search + url.hash;
}

// Load a page into the frame and start listening to its console.
function navigate(path) {
  overlay.clear();
  $('browser').classList.add('is-loading');
  frame.src = appUrl(path);
  watchForNewWindow();
}

// Reload the app; the spin is the only feedback a reload gets.
function reloadApp() {
  $('reload').classList.remove('is-spinning');
  void $('reload').offsetWidth; // restart the animation
  $('reload').classList.add('is-spinning');
  navigate(prefs.url);
}

// After a load, show the frame's real address in the address bar.
function handleFrameLoad() {
  hookConsole();
  $('browser').classList.remove('is-loading');
  try {
    $('tab-title').textContent = frame.contentDocument.title || prefs.url;
    const { pathname, search, hash } = frame.contentWindow.location;
    prefs.url = `${pathname.replace(/^\//, '')}${search}${hash}`;
    savePrefs();
    $('address-input').value = prefs.url;
  } catch {
    // another origin: we can't read it, and that's fine
  }
}

// Typing an address and pressing Enter loads it (same site only).
function handleAddressSubmit(event) {
  event.preventDefault();
  prefs.url = $('address-input').value.trim().replace(/^\//, '');
  savePrefs();
  navigate(prefs.url);
}

// Turn the teaching dock on or off, then reload with the new flag.
function toggleTeach() {
  prefs.teach = !prefs.teach;
  $('teach-toggle').setAttribute('aria-pressed', String(prefs.teach));
  savePrefs();
  navigate(prefs.url);
}

// Pretend to be a phone (375), a tablet (768) or fill the pane.
function setWidth(width) {
  prefs.width = width;
  savePrefs();
  const device = $('device');
  device.classList.toggle('is-sized', width !== 'fill');
  device.style.width = width === 'fill' ? '' : `${width}px`;
  document.querySelectorAll('[data-width]').forEach((b) => b.classList.toggle('is-active', b.dataset.width === String(width)));
}

// ── console mirror ───────────────────────────────────────

// A new page replaces the frame's window. Catch it while it's still parsing, so the
// app's first logs and errors (the ones during load) are caught too.
function watchForNewWindow() {
  const started = performance.now();
  const check = () => {
    const doc = frame.contentDocument;
    if (doc && doc !== hookedDocument && doc.URL !== 'about:blank') {
      addRow('nav', `navigated to ${doc.URL.replace(location.origin, '')}`);
      hookConsole();
      return;
    }
    if (performance.now() - started < 5000) setTimeout(check, 4);
  };
  check();
}

// Copy the frame's console.log/info/warn/error, uncaught errors and failed fetches here.
function hookConsole() {
  const win = frame.contentWindow;
  const doc = frame.contentDocument;
  if (!doc || doc === hookedDocument || doc.URL === 'about:blank') return;
  hookedDocument = doc;
  for (const level of ['log', 'info', 'warn', 'error']) {
    const original = win.console[level].bind(win.console);
    win.console[level] = (...args) => {
      addRow(level, args.map(formatValue).join(' '));
      original(...args);
    };
  }
  win.addEventListener('error', (e) => addRow('error', `Uncaught ${e.error?.name ?? 'Error'}: ${e.message}`));
  win.addEventListener('unhandledrejection', (e) => addRow('error', `Uncaught (in promise) ${formatValue(e.reason)}`));
  wrapFetch(win);
  hookInspect(win);
}

// Log failed requests the way DevTools does: "GET url 404 (Not Found)".
function wrapFetch(win) {
  const original = win.fetch.bind(win);
  win.fetch = async (input, init = {}) => {
    const method = (init.method ?? 'GET').toUpperCase();
    const url = String(input?.url ?? input);
    try {
      const res = await original(input, init);
      if (!res.ok) addRow('error', `${method} ${url} ${res.status} (${res.statusText || 'error'})`);
      return res;
    } catch (error) {
      addRow('error', `${method} ${url} net::ERR_FAILED — ${error.message}`);
      throw error;
    }
  };
}

// A value as the console would print it: strings plain, objects as JSON.
function formatValue(value) {
  if (typeof value === 'string') return value;
  if (value instanceof Error || value?.message) return `${value.name ?? 'Error'}: ${value.message}`;
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

// Add one row to the console panel; errors open the panel by themselves.
function addRow(level, text) {
  consoleRows.push({ level, text });
  const row = document.createElement('li');
  row.className = `console__row is-${level}`;
  row.textContent = text;
  const list = $('console-list');
  list.querySelector('.console__empty')?.remove();
  list.append(row);
  list.scrollTop = list.scrollHeight;
  if (level === 'error' && !prefs.console) toggleConsole(true);
  updateConsoleCount();
  renderStatus();
}

// "3 messages" next to the console tab.
function updateConsoleCount() {
  const count = consoleRows.filter((row) => row.level !== 'nav').length;
  $('console-count').textContent = count ? `${count} message${count === 1 ? '' : 's'}` : '';
}

// Empty the console panel.
function clearConsole() {
  consoleRows = [];
  $('console-list').replaceChildren(Object.assign(document.createElement('li'), { className: 'console__empty', textContent: '// console is empty' }));
  updateConsoleCount();
  renderStatus();
}

// ── code ↔ page ──────────────────────────────────────────

// The parsed map for a file (HTML elements or CSS rules), cached per version of its text.
function mapFor(path) {
  const text = texts.get(path);
  const cached = maps.get(path);
  if (cached && cached.text === text) return cached.map;
  const lang = languageOf(path);
  const map = lang === 'html' ? mapHtml(text) : lang === 'css' ? mapCss(text) : null;
  maps.set(path, { text, map });
  return map;
}

// What a line of code points at on the page: a selector, or null.
function selectorForLine(path, line) {
  const text = texts.get(path);
  if (!text) return null;
  const lang = languageOf(path);
  if (lang === 'html') return htmlEntryAt(mapFor(path), line)?.selector ?? null;
  if (lang === 'css') return cssRuleAt(mapFor(path), line)?.selector ?? null;
  if (lang === 'js') return jsSelectorAt(text.split('\n')[line - 1] ?? '');
  return null;
}

// The line row under the mouse, and its 1-based number.
function lineFromEvent(event) {
  const row = event.target.closest('.line');
  if (!row) return null;
  return { row, line: [...$('code').children].indexOf(row) + 1 };
}

// Hovering a line highlights what it styles, builds or selects on the page.
function handleCodeHover(event) {
  if (inspecting) return;
  const hit = lineFromEvent(event);
  if (!hit) return;
  markLine(hit.row);
  const selector = selectorForLine(prefs.active, hit.line);
  if (!selector || !frame.contentDocument) return showLink(null), overlay.clear();
  const { elements } = queryAll(frame.contentDocument, selector);
  hit.row.classList.add('is-linkable');
  hit.row.classList.toggle('is-dead', elements.length === 0);
  overlay.show(elements, selector);
  showLink(selector, elements.length);
}

// Leaving the code clears the highlight.
function handleCodeLeave() {
  if (inspecting) return;
  overlay.clear();
  markLine(null);
  showLink(null);
}

// Clicking a linked line scrolls the app to the first element it matches.
function handleCodeClick(event) {
  const first = overlay.elements()[0];
  if (!first || !lineFromEvent(event)) return;
  first.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

// Give one line the mauve "linked" mark (and take it off the others).
function markLine(row) {
  $('code').querySelectorAll('.is-linked, .is-dead').forEach((el) => el.classList.remove('is-linked', 'is-dead'));
  row?.classList.add('is-linked');
}

// "⌖ .card__title · 6 elements" in the status bar.
function showLink(selector, count = 0, note = '') {
  const status = $('status-inspect');
  if (!selector) return (status.textContent = '');
  status.textContent = note || `⌖ ${selector} · ${count ? `${count} element${count === 1 ? '' : 's'}` : 'not on the page right now'}`;
  status.classList.toggle('is-empty', !count && !note);
}

// Inspect mode: hovering the page finds the code, clicking jumps to it.
function setInspecting(on) {
  inspecting = on;
  $('inspect').setAttribute('aria-pressed', String(on));
  studio.classList.toggle('is-inspecting', on);
  if (!on) {
    overlay.clear();
    showLink(null);
  }
}

// Listen to the page (once per document) for inspect mode and for scrolling.
function hookInspect(win) {
  // On window, capture phase: runs before the app's own listeners (even its event-path
  // panel), so an inspect click never reaches the app.
  win.addEventListener('mousemove', (e) => inspecting && inspectHover(e.target), true);
  win.addEventListener('click', (e) => inspecting && inspectPick(e), true);
  win.addEventListener('keydown', (e) => e.key === 'Escape' && inspecting && setInspecting(false), true);
  win.addEventListener('scroll', () => overlay.draw(), true);
  win.addEventListener('resize', () => overlay.draw());
}

// Where an element on the page was written in index.html.
function sourceOf(element) {
  const html = project().html;
  if (!texts.get(html)) return null;
  return htmlEntryFor(mapFor(html), element);
}

// Inspect hover: box the element and point at its line in index.html.
function inspectHover(element) {
  if (overlay.elements()[0] === element) return;
  const found = sourceOf(element);
  overlay.show([element], found ? `${project().html}:${found.entry.start}` : '');
  const where = found
    ? `${project().html}:${found.entry.start}${found.exact ? '' : ` (inside ${found.entry.tag})`}`
    : `made by JavaScript, not in ${project().html}`;
  showLink(describe(element), 1, `⌖ ${describe(element)} → ${where}`);
  if (found && prefs.active === project().html) {
    const row = $('code').children[found.entry.start - 1];
    markLine(row);
    row?.scrollIntoView({ block: 'nearest' });
  }
}

// Inspect click: don't let the app see it; open index.html at the element's line.
function inspectPick(event) {
  event.preventDefault();
  event.stopImmediatePropagation();
  const found = sourceOf(event.target);
  setInspecting(false);
  if (!found) return;
  openFile(project().html);
  const row = $('code').children[found.entry.start - 1];
  row?.scrollIntoView({ block: 'center' });
  markLine(row);
  row?.classList.add('is-flash');
}

// ── layout ───────────────────────────────────────────────

// code only, split, or browser only.
function setLayout(layout) {
  prefs.layout = layout;
  studio.dataset.layout = layout;
  document.querySelectorAll('[data-layout]').forEach((b) => b.classList.toggle('is-active', b.dataset.layout === layout));
  savePrefs();
}

// Show or hide the explorer.
function toggleExplorer(force) {
  prefs.explorer = force ?? !prefs.explorer;
  studio.classList.toggle('show-explorer', prefs.explorer);
  document.querySelector('[data-toggle="explorer"]').classList.toggle('is-active', prefs.explorer);
  savePrefs();
}

// Show or hide the console panel under the code.
function toggleConsole(force) {
  prefs.console = force ?? !prefs.console;
  studio.classList.toggle('show-console', prefs.console);
  document.querySelector('[data-toggle="console"]').classList.toggle('is-active', prefs.console);
  savePrefs();
}

// Drag the splitter to give the browser more or less room.
function startDrag(event) {
  event.preventDefault();
  studio.classList.add('is-dragging');
  const move = (e) => setBrowserWidth(window.innerWidth - e.clientX);
  const stop = () => {
    studio.classList.remove('is-dragging');
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', stop);
    savePrefs();
  };
  window.addEventListener('pointermove', move);
  window.addEventListener('pointerup', stop);
}

// Set the browser pane's width from px, saved as a share of the window so it
// still fits when the window size changes (laptop → projector).
function setBrowserWidth(px) {
  const width = Math.min(window.innerWidth - 360, Math.max(320, px));
  prefs.browserShare = Math.min(0.75, Math.max(0.25, width / window.innerWidth));
  applyBrowserShare();
}

// Put the saved share into the layout.
function applyBrowserShare() {
  document.documentElement.style.setProperty('--browser-width', `${(prefs.browserShare * 100).toFixed(1)}%`);
}

// Arrow keys on the focused splitter resize it too.
function handleSplitterKey(event) {
  const step = { ArrowLeft: 40, ArrowRight: -40 }[event.key];
  if (!step) return;
  const current = $('splitter').nextElementSibling.offsetWidth;
  setBrowserWidth(current + step);
  savePrefs();
}

// Studio shortcuts: 1/2/3 layouts, B explorer, J console, R reload, Escape leaves the address bar.
function handleKey(event) {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.target.closest('input, textarea')) {
    if (event.key === 'Escape') event.target.blur();
    return;
  }
  const actions = {
    1: () => setLayout('code'),
    2: () => setLayout('split'),
    3: () => setLayout('browser'),
    b: () => toggleExplorer(),
    j: () => toggleConsole(),
    r: reloadApp,
    i: () => setInspecting(!inspecting),
  };
  const action = actions[event.key.toLowerCase()];
  if (action) {
    event.preventDefault();
    action();
  }
}

// ── live reload ──────────────────────────────────────────

// On a local server, check the existing files every second. Missing files are only
// checked when the window gets focus again (after a git checkout, say), so the
// studio doesn't fill DevTools with a 404 every second.
function startLiveWatch() {
  if (!IS_LOCAL) return;
  setInterval(() => checkFiles(existingPaths()), 1000);
  window.addEventListener('focus', () => checkFiles(allPaths()));
}

// The paths we know are on the server.
function existingPaths() {
  return allPaths().filter((path) => texts.get(path) !== null);
}

// Fetch these files again and apply whatever changed.
async function checkFiles(paths) {
  if (document.hidden) return;
  const changed = await findChanges(paths);
  if (changed.length) applyChanges(changed);
}

// The files whose text is different from what we have.
async function findChanges(paths) {
  const fresh = await Promise.all(paths.map(fetchText));
  return paths
    .map((path, i) => ({ path, before: texts.get(path), after: fresh[i] }))
    .filter(({ before, after }) => before !== after);
}

// Store the new texts, jump to the file you just saved, flash the edit and reload the app.
function applyChanges(changed) {
  for (const { path, after } of changed) texts.set(path, after);
  const saved = changed.filter(({ after }) => after !== null);
  if (saved.length === 1 && saved[0].path !== prefs.active) openFile(saved[0].path);
  const active = changed.find(({ path }) => path === prefs.active);
  const top = $('code').scrollTop;
  renderEditor();
  $('code').scrollTop = top;
  if (active && active.after !== null) flashChange(active.before, active.after);
  markChangedTabs(changed.map(({ path }) => path));
  pulseLive();
  addRow('nav', `changed: ${changed.map(({ path }) => path).join(', ')} → reloading`);
  reloadApp();
}

// A yellow dot on the tabs of changed files, for a few seconds.
function markChangedTabs(paths) {
  for (const path of paths) {
    const tab = $('tabs').querySelector(`[data-path="${CSS.escape(path)}"]`);
    tab?.classList.add('is-changed');
    setTimeout(() => tab?.classList.remove('is-changed'), 2500);
  }
}

// The "Live" label blinks once when a change is picked up.
function pulseLive() {
  const live = $('status-live');
  live.classList.remove('is-pulse');
  void live.offsetWidth;
  live.classList.add('is-pulse');
}

// ── start ────────────────────────────────────────────────

// Wire every control to its handler.
function bindEvents() {
  $('tabs').addEventListener('click', handleTabClick);
  $('reload').addEventListener('click', reloadApp);
  $('back').addEventListener('click', () => frame.contentWindow.history.back());
  $('forward').addEventListener('click', () => frame.contentWindow.history.forward());
  $('address').addEventListener('submit', handleAddressSubmit);
  $('teach-toggle').addEventListener('click', toggleTeach);
  $('console-clear').addEventListener('click', clearConsole);
  $('console-close').addEventListener('click', () => toggleConsole(false));
  $('splitter').addEventListener('pointerdown', startDrag);
  $('splitter').addEventListener('keydown', handleSplitterKey);
  frame.addEventListener('load', handleFrameLoad);
  document.addEventListener('keydown', handleKey);
  document.querySelectorAll('[data-layout]').forEach((b) => b.addEventListener('click', () => setLayout(b.dataset.layout)));
  document.querySelectorAll('[data-width]').forEach((b) => b.addEventListener('click', () => setWidth(b.dataset.width === 'fill' ? 'fill' : Number(b.dataset.width))));
  document.querySelectorAll('[data-zoom]').forEach((b) => b.addEventListener('click', () => zoom(Number(b.dataset.zoom))));
  document.querySelector('[data-toggle="explorer"]').addEventListener('click', () => toggleExplorer());
  document.querySelector('[data-toggle="console"]').addEventListener('click', () => toggleConsole());
  $('code').addEventListener('scroll', rememberScroll, { passive: true });
  $('code').addEventListener('mouseover', handleCodeHover);
  $('code').addEventListener('mouseleave', handleCodeLeave);
  $('code').addEventListener('click', handleCodeClick);
  $('inspect').addEventListener('click', () => setInspecting(!inspecting));
  document.querySelectorAll('[data-project]').forEach((b) => b.addEventListener('click', () => switchProject(b.dataset.project)));
  window.addEventListener('resize', () => overlay.draw());
}

// Restore the last session, load the files, then start the app and the watcher.
async function start() {
  $('address-host').textContent = `${location.host}/`;
  showProject();
  $('teach-toggle').setAttribute('aria-pressed', String(prefs.teach));
  applyBrowserShare();
  zoom(0);
  setLayout(prefs.layout);
  setWidth(prefs.width);
  toggleExplorer(prefs.explorer);
  toggleConsole(prefs.console);
  clearConsole();
  bindEvents();

  navigate(prefs.url);
  await loadAll();
  pruneTabs();
  renderEditor();
  startLiveWatch();
}

start();
