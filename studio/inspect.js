// DevTools-style highlight boxes over the app, drawn in the studio's own page on top
// of the iframe. Nothing is added to the app's DOM, so its DOM-changes panel stays honest.

const MAX_OUTLINES = 60;

// Build the overlay for one iframe. Returns show(elements, label) and clear().
export function createOverlay(frame) {
  const layer = document.createElement('div');
  layer.className = 'inspect-layer';
  layer.setAttribute('aria-hidden', 'true');
  document.body.append(layer);

  let current = [];
  let currentLabel = '';

  // Highlight elements: the first gets the full box model, the rest an outline.
  function show(elements, label = '') {
    current = elements;
    currentLabel = label;
    draw();
  }

  // Remove every highlight.
  function clear() {
    current = [];
    layer.replaceChildren();
  }

  // Draw (or redraw after a scroll) the boxes for the current elements.
  function draw() {
    const frameBox = frame.getBoundingClientRect();
    Object.assign(layer.style, {
      left: `${frameBox.left}px`,
      top: `${frameBox.top}px`,
      width: `${frameBox.width}px`,
      height: `${frameBox.height}px`,
    });
    const visible = current.filter((el) => el.isConnected);
    if (!visible.length) return layer.replaceChildren();
    const [first, ...rest] = visible;
    layer.replaceChildren(
      ...rest.slice(0, MAX_OUTLINES).map(outlineBox),
      ...boxModel(first),
      tooltip(first, visible.length, currentLabel, frameBox),
    );
  }

  return { show, clear, draw, has: () => current.length > 0, elements: () => current };
}

// Margin, border, padding and content, each as its own coloured layer.
function boxModel(el) {
  const rect = el.getBoundingClientRect();
  const style = el.ownerDocument.defaultView.getComputedStyle(el);
  const px = (name) => parseFloat(style[name]) || 0;
  const side = (prefix, suffix = '') => ['Top', 'Right', 'Bottom', 'Left'].map((s) => px(`${prefix}${s}${suffix}`));

  const margin = side('margin');
  const border = side('border', 'Width');
  const padding = side('padding');

  const marginBox = grow(rect, margin);
  const paddingBox = shrink(rect, border);
  const contentBox = shrink(paddingBox, padding);
  return [
    ring('inspect-box--margin', marginBox, margin),
    ring('inspect-box--border', rect, border),
    ring('inspect-box--padding', paddingBox, padding),
    ring('inspect-box--content', contentBox, [0, 0, 0, 0]),
  ];
}

// A rectangle made bigger by [top, right, bottom, left].
function grow(r, [t, rt, b, l]) {
  return { left: r.left - l, top: r.top - t, width: r.width + l + rt, height: r.height + t + b };
}

// A rectangle made smaller by [top, right, bottom, left].
function shrink(r, [t, rt, b, l]) {
  return { left: r.left + l, top: r.top + t, width: Math.max(0, r.width - l - rt), height: Math.max(0, r.height - t - b) };
}

// A box whose border is the coloured band (margin, border or padding).
function ring(className, box, [t, r, b, l]) {
  const div = document.createElement('div');
  div.className = `inspect-box ${className}`;
  Object.assign(div.style, {
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
    borderWidth: `${t}px ${r}px ${b}px ${l}px`,
  });
  return div;
}

// A dashed outline for the other matches.
function outlineBox(el) {
  const r = el.getBoundingClientRect();
  const div = document.createElement('div');
  div.className = 'inspect-box inspect-box--match';
  Object.assign(div.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  return div;
}

// The label: tag#id.class, size, and how many elements matched.
function tooltip(el, count, label, frameBox) {
  const r = el.getBoundingClientRect();
  const tip = document.createElement('div');
  tip.className = 'inspect-tip';
  const name = document.createElement('b');
  name.textContent = describe(el);
  const size = document.createElement('span');
  size.textContent = `${Math.round(r.width)} × ${Math.round(r.height)}`;
  tip.append(name, size);
  if (count > 1) tip.append(Object.assign(document.createElement('em'), { textContent: `+${count - 1} more` }));
  if (label) tip.append(Object.assign(document.createElement('code'), { textContent: label }));

  const below = r.bottom + 6 + 30 < frameBox.height;
  tip.style.left = `${Math.max(4, Math.min(r.left, frameBox.width - 260))}px`;
  tip.style.top = below ? `${Math.max(4, r.bottom + 6)}px` : `${Math.max(4, r.top - 34)}px`;
  return tip;
}

// "div.card.work" or "section#activity-grid", like DevTools writes it.
export function describe(el) {
  const id = el.id ? `#${el.id}` : '';
  const classes = [...el.classList].slice(0, 3).map((c) => `.${c}`).join('');
  return `${el.tagName.toLowerCase()}${id}${classes}`;
}
