// A pretend server that lives inside this page. It answers like a real REST API
// (GET, POST, PATCH, DELETE on /api/todos), only slower on purpose, so you can watch
// each request go out and come back. The "database" is localStorage.
//
// Every request is announced on `network`, which the DevTools dock listens to.

export const network = new EventTarget();
export const history = []; // every event so far, for a listener that starts late

const DB_KEY = 'todo-db';
const SPEEDS = { fast: [150, 450], slow: [1200, 2200], offline: [300, 300] };
let speed = 'fast';
let nextRequestId = 1;

// The starting todos, used the first time (and after "reset").
const SEED = [
  { id: 1, title: 'Open DevTools and find the Network tab', done: true },
  { id: 2, title: 'Add a todo and watch the POST go out', done: false },
  { id: 3, title: 'Hide the done ones three different ways', done: false },
];

// ── the API the app calls ────────────────────────────────

export const api = {
  list: () => request('GET', '/api/todos'),
  create: (title) => request('POST', '/api/todos', { title }),
  update: (id, changes) => request('PATCH', `/api/todos/${id}`, changes),
  remove: (id) => request('DELETE', `/api/todos/${id}`),
};

// "fast", "slow" (like Slow 3G) or "offline" (every request fails).
export function setSpeed(value) {
  speed = value;
}

// Put the seed todos back.
export function resetDatabase() {
  save(SEED);
}

// ── one request, start to finish ─────────────────────────

// Send a request to the pretend server. Resolves with the response body,
// or rejects with an Error when the status is 400 or more.
async function request(method, url, body) {
  const id = nextRequestId++;
  const started = performance.now();
  announce('request', { id, method, url, body });

  await sleep(randomBetween(...SPEEDS[speed]));
  const { status, data } = speed === 'offline' ? { status: 0, data: { error: 'Failed to fetch (offline)' } } : route(method, url, body);
  const time = Math.round(performance.now() - started);
  announce('response', { id, method, url, status, data, time, size: JSON.stringify(data ?? '').length });

  if (status === 0 || status >= 400) throw new Error(data?.error ?? `HTTP ${status}`);
  return data;
}

// The server side: find the handler for this method and URL.
function route(method, url, body) {
  const todos = load();
  const id = Number(url.split('/')[3]);
  const index = todos.findIndex((todo) => todo.id === id);

  if (method === 'GET' && url === '/api/todos') return { status: 200, data: todos };

  if (method === 'POST' && url === '/api/todos') {
    const title = String(body?.title ?? '').trim();
    if (!title) return { status: 400, data: { error: 'A todo needs a title' } };
    const todo = { id: Math.max(0, ...todos.map((t) => t.id)) + 1, title, done: false };
    save([...todos, todo]);
    return { status: 201, data: todo };
  }

  if (index === -1) return { status: 404, data: { error: `No todo with id ${id}` } };

  if (method === 'PATCH') {
    const todo = { ...todos[index], ...body, id };
    save(todos.map((t) => (t.id === id ? todo : t)));
    return { status: 200, data: todo };
  }

  if (method === 'DELETE') {
    save(todos.filter((t) => t.id !== id));
    return { status: 204, data: null };
  }

  return { status: 405, data: { error: `${method} not allowed` } };
}

// ── helpers ──────────────────────────────────────────────

function load() {
  try {
    return JSON.parse(localStorage.getItem(DB_KEY)) ?? SEED;
  } catch {
    return SEED;
  }
}

function save(todos) {
  localStorage.setItem(DB_KEY, JSON.stringify(todos));
}

function announce(type, detail) {
  history.push({ type, detail });
  network.dispatchEvent(new CustomEvent(type, { detail }));
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function randomBetween(min, max) {
  return Math.round(min + Math.random() * (max - min));
}
