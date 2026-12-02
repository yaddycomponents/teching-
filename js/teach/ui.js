// Small DOM helpers shared by the teaching panels.

// Make an element with an optional class and text.
export function el(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text) node.textContent = text;
  return node;
}

// Format milliseconds for people: 0.4 → "0.4 ms", 1234 → "1,234 ms".
export function ms(value) {
  if (value < 10) return `${value.toFixed(1)} ms`;
  return `${Math.round(value).toLocaleString()} ms`;
}

// Format bytes for people: 980 → "980 B", 24576 → "24.0 KB".
export function bytes(value) {
  if (value < 1024) return `${value} B`;
  return `${(value / 1024).toFixed(1)} KB`;
}

// Is this panel on screen right now? Used to skip work while hidden.
export function isShowing(body) {
  return !body.hidden && !body.closest('.teach-dock').hidden;
}
