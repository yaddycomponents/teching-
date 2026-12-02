import { announce } from './bus.js';

// No DOM code in this file: it only talks to servers and returns data.

const DUMMYJSON = 'https://dummyjson.com';

let nextRequestId = 1;

// Send one HTTP request and return the parsed JSON. The only place that calls fetch().
export async function request(url, { method = 'GET', body } = {}) {
  const id = nextRequestId++;
  const startedAt = performance.now();
  announce('request:start', { id, method, url });

  const options = { method };
  if (body !== undefined) {
    // Only requests with a body get this header. On a GET it would make the
    // browser send an extra CORS "preflight" (OPTIONS) request first.
    options.headers = { 'Content-Type': 'application/json' };
    options.body = JSON.stringify(body);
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

// Load the Frontend Mentor activity data that sits next to index.html.
export function fetchActivities() {
  return request('data.json');
}

// Load today's five tasks.
export async function fetchTodos() {
  const res = await fetch(`${DUMMYJSON}/tods?limit=5`);
  const data = await res.json();
  return data.todos;
}
