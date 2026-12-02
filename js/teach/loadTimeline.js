// Panel: how this page loaded, drawn from the browser's own timing data.
import { el, ms, bytes } from './ui.js';

export const loadTimeline = {
  id: 'load',
  title: 'load_timeline',
  caption: 'how this page just loaded. Every bar was measured by your browser, in ms since you pressed Enter.',
  mount,
};

let chart;

// Draw the chart once the page has finished loading, then keep adding new files.
function mount(body) {
  chart = el('div', 'tl');
  chart.append(el('p', 'teach-muted', 'Waiting for the load event…'));
  body.append(chart);

  if (document.readyState === 'complete') {
    setTimeout(draw);
  } else {
    window.addEventListener('load', () => setTimeout(draw), { once: true });
  }
  new PerformanceObserver(draw).observe({ type: 'resource' });
  new PerformanceObserver(draw).observe({ type: 'paint', buffered: true });
}

// Turn the navigation entry into the steps of loading the HTML document.
function navigationSteps(nav) {
  return [
    { label: 'DNS lookup', start: nav.domainLookupStart, end: nav.domainLookupEnd, kind: 'net' },
    { label: 'Connect', start: nav.connectStart, end: nav.connectEnd, kind: 'net' },
    { label: 'Request → first byte (TTFB)', start: nav.requestStart, end: nav.responseStart, kind: 'net' },
    { label: 'Download HTML', start: nav.responseStart, end: nav.responseEnd, kind: 'net' },
    { label: 'Parse HTML → DOM', start: nav.responseEnd, end: nav.domInteractive, kind: 'dom' },
    { label: 'DOMContentLoaded', start: nav.domContentLoadedEventStart, end: nav.domContentLoadedEventEnd, kind: 'event' },
    { label: 'load event', start: nav.loadEventStart, end: nav.loadEventEnd, kind: 'event' },
  ];
}

// Turn paint entries into single moments on the chart.
function paintSteps() {
  const names = { 'first-paint': 'First paint', 'first-contentful-paint': 'First contentful paint' };
  return performance.getEntriesByType('paint').map((entry) => ({
    label: names[entry.name] ?? entry.name,
    start: entry.startTime,
    end: entry.startTime,
    kind: 'paint',
  }));
}

// Turn every file the page asked for into one bar.
function resourceSteps() {
  return performance.getEntriesByType('resource').map((entry) => ({
    label: shortName(entry.name),
    start: entry.startTime,
    end: entry.responseEnd,
    kind: 'file',
    note: `${entry.initiatorType} · ${entry.transferSize ? bytes(entry.transferSize) : 'cached / cross-origin'}`,
  }));
}

// Redraw every row, scaled so the last thing to finish touches the right edge.
function draw() {
  const [nav] = performance.getEntriesByType('navigation');
  if (!nav || nav.loadEventEnd === 0) return;

  const pageSteps = [...navigationSteps(nav), ...paintSteps()].sort((a, b) => a.start - b.start);
  const fileSteps = resourceSteps();
  const total = Math.max(...pageSteps.map((s) => s.end), ...fileSteps.map((s) => s.end));

  chart.replaceChildren(
    drawLegend(),
    el('h3', 'tl__group', `The HTML document — load finished at ${ms(nav.loadEventEnd)}`),
    ...pageSteps.map((step) => drawRow(step, total)),
    el('h3', 'tl__group', `Files the HTML asked for (${fileSteps.length})`),
    ...fileSteps.map((step) => drawRow(step, total)),
  );
}

// The colour key: network, DOM, events, paint, files.
function drawLegend() {
  const legend = el('p', 'tl__legend');
  for (const [kind, label] of [['net', 'network'], ['dom', 'dom'], ['event', 'event'], ['paint', 'paint'], ['file', 'file']]) {
    legend.append(el('span', `tl__row--${kind}`, label));
  }
  return legend;
}

// One labelled row with a bar placed on a shared time axis.
function drawRow(step, total) {
  const row = el('div', `tl__row tl__row--${step.kind}`);
  const track = el('div', 'tl__track');
  const bar = el('div', 'tl__bar');
  bar.style.left = `${(step.start / total) * 100}%`;
  bar.style.width = `${((step.end - step.start) / total) * 100}%`;
  track.append(bar);

  const duration = step.end - step.start;
  const value = step.kind === 'paint' ? `at ${ms(step.start)}` : ms(duration);
  const label = el('span', 'tl__label', step.label);
  if (step.note) label.append(el('small', 'tl__note', step.note));
  row.append(label, track, el('span', 'tl__value', value));
  return row;
}

// "http://127.0.0.1:5500/js/app.js" → "js/app.js".
function shortName(url) {
  const { origin, pathname } = new URL(url);
  return origin === location.origin ? pathname.slice(1) || '/' : new URL(url).hostname + pathname;
}
