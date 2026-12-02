import { announce } from './bus.js';

// No DOM code in this file: it only talks to servers and returns data.

const DUMMYJSON = 'https://dummyjson.com';
const OPEN_METEO = 'https://api.open-meteo.com/v1/forecast';
const CHENNAI = 'latitude=13.08&longitude=80.27';

let nextRequestId = 1;

// Send one HTTP request and return the parsed JSON. The only place that calls fetch().
export async function request(url, { method = 'GET', body, token } = {}) {
  const id = nextRequestId++;
  const startedAt = performance.now();
  announce('request:start', { id, method, url });

  const options = { method, headers: {} };
  if (body !== undefined) {
    // Only requests with a body get this header. On a GET it would make the
    // browser send an extra CORS "preflight" (OPTIONS) request first.
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  if (token) {
    // Proves who we are. This header also triggers a preflight on cross-origin requests.
    options.headers.Authorization = `Bearer ${token}`;
  }

  let res;
  try {
    res = await fetch(url, options);
  } catch (error) {
    // fetch() only rejects when there is no response at all: offline, DNS, CORS.
    announce('request:end', { id, method, url, status: 0, ok: false, duration: performance.now() - startedAt, size: 0, error: error.message });
    throw error;
  }

  const text = await res.text();
  const size = new Blob([text]).size;
  announce('request:end', { id, method, url, status: res.status, ok: res.ok, duration: performance.now() - startedAt, size });

  // fetch() does NOT reject on 404 or 500, so we have to check ourselves.
  if (!res.ok) {
    throw new Error(`Request failed: ${res.status}`);
  }
  return text ? JSON.parse(text) : null;
}

// Tell the Network panel about a request we chose not to send.
function skipRequest(method, url, reason) {
  announce('request:skip', { id: nextRequestId++, method, url, reason });
}

/* ---------- Activities ---------- */

// Load the Frontend Mentor activity data that sits next to index.html.
export function fetchActivities() {
  return request('data.json');
}

/* ---------- Today's tasks (DummyJSON) ---------- */

// GET five todos. delay=1500 makes the server wait 1.5 s, so the loading state is visible.
export async function fetchTodos() {
  const data = await request(`${DUMMYJSON}/todos?limit=5&delay=1500`);
  return data.todos;
}

// POST a new todo. DummyJSON pretends to save it and sends it back with an id.
export function addTodo(text) {
  return request(`${DUMMYJSON}/todos/add`, {
    method: 'POST',
    body: { todo: text, completed: false, userId: 1 },
  });
}

// DummyJSON only *simulates* writes: a todo made with POST /todos/add never exists
// on the server, so a PUT or DELETE on its id comes back 404. Todos we created are
// tagged isLocal: true, and we change those here without sending anything.
// Open the Network tab while toggling one: no request appears.

// PUT the new done/not-done value and return the server's version of the todo.
export function updateTodo(todo, completed) {
  const url = `${DUMMYJSON}/todos/${todo.id}`;
  if (todo.isLocal) {
    skipRequest('PUT', url, 'local only');
    return Promise.resolve({ ...todo, completed });
  }
  return request(url, { method: 'PUT', body: { completed } });
}

// DELETE a todo and return the server's answer (the todo plus isDeleted: true).
export function deleteTodo(todo) {
  const url = `${DUMMYJSON}/todos/${todo.id}`;
  if (todo.isLocal) {
    skipRequest('DELETE', url, 'local only');
    return Promise.resolve({ ...todo, isDeleted: true });
  }
  return request(url, { method: 'DELETE' });
}

/* ---------- Mock login (DummyJSON) ---------- */

// POST a username and password; the answer is the user plus an access token.
export function logIn(username, password) {
  return request(`${DUMMYJSON}/auth/login`, {
    method: 'POST',
    body: { username, password, expiresInMins: 30 },
  });
}

// GET the logged-in user. Only works with the token from logIn().
export function fetchMe(token) {
  return request(`${DUMMYJSON}/auth/me`, { token });
}

/* ---------- Weather (Open-Meteo) ---------- */

// GET Chennai's current temperature. Free tier: under 600 calls a minute, so we only
// fetch on page load and when the refresh button is clicked. No polling.
export async function fetchWeather() {
  const data = await request(`${OPEN_METEO}?${CHENNAI}&current=temperature_2m,weather_code`);
  const { temperature_2m, weather_code, time } = data.current;
  return { temperature: temperature_2m, label: describeWeather(weather_code), time };
}

// Turn a WMO weather code into a short label.
function describeWeather(code) {
  if (code === 0) return 'Clear';
  if (code >= 1 && code <= 3) return 'Partly cloudy';
  if (code >= 45 && code <= 48) return 'Fog';
  if (code >= 51 && code <= 67) return 'Rain';
  if (code >= 80 && code <= 82) return 'Showers';
  if (code >= 95 && code <= 99) return 'Thunderstorm';
  return 'Cloudy';
}
