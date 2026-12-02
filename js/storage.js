import { announce } from './bus.js';

// No DOM code in this file: it only reads and writes the browser's storage.
// localStorage keeps values until they're cleared. sessionStorage keeps them for
// this tab only: a refresh keeps them, a new tab starts empty.

// Save any value. Storage only holds strings, so it goes in as JSON.
// (Without JSON.stringify, an object would be saved as "[object Object]".)
export function saveJSON(storage, key, value) {
  storage.setItem(key, JSON.stringify(value));
  announce('storage:change', { key });
}

// Read a value saved with saveJSON, or the fallback if it's missing or unreadable.
export function loadJSON(storage, key, fallback) {
  const raw = storage.getItem(key);
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

// Delete one key.
export function removeItem(storage, key) {
  storage.removeItem(key);
  announce('storage:change', { key });
}
