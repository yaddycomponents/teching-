// Not part of the three apps: for each column, count how many divs the
// browser had to change after a click, and show it under the bulbs.
import { renders } from './react.js';

for (const column of document.querySelectorAll('.column')) {
  const meter = column.querySelector('.meter');
  let added = 0;
  let removed = 0;
  let changed = new Set();
  let rendersBefore = 0;
  let clicked = false; // only count changes that a click caused

  column.addEventListener('pointerdown', () => {
    clicked = true;
    rendersBefore = renders.count;
  }, true);

  new MutationObserver((records) => {
    for (const record of records) {
      // Count bulbs only, not the button's label.
      const isBulb = (node) => node.nodeType === 1 && node.classList.contains('bulb');
      if (record.type === 'attributes' && isBulb(record.target)) changed.add(record.target);
      added += [...record.addedNodes].filter(isBulb).length;
      removed += [...record.removedNodes].filter(isBulb).length;
    }
    report();
  }).observe(column.querySelector('.bulbs, .bulbs-root'), { subtree: true, childList: true, attributes: true });

  function report() {
    if (!clicked) {
      added = 0;
      removed = 0;
      changed = new Set();
      return;
    }
    if (!added && !removed && !changed.size) return;
    const parts = [];
    if (removed) parts.push(`${removed} divs thrown away`);
    if (added) parts.push(`${added} made new`);
    if (changed.size) parts.push(`${changed.size} div${changed.size === 1 ? '' : 's'} changed`);
    let text = parts.join(', ');
    if (column.id === 'react') {
      const ran = renders.count - rendersBefore;
      const only = changed.size < ran ? 'but only ' : 'and ';
      if (ran > 0 && !added) text = `${ran} Bulb() components ran, ${only}${text} in the DOM`;
    } else if (column.id === 'by-hand' && changed.size > 1 && changed.size < 10) {
      text += ': only the ones that were different';
    }
    meter.textContent = text;
    meter.classList.toggle('is-many', added + changed.size > 1);
    added = 0;
    removed = 0;
    changed = new Set();
  }
}

// Show each column's real source, so what you read is what runs.
for (const pre of document.querySelectorAll('.code')) {
  fetch(pre.dataset.src).then((res) => res.text()).then((text) => (pre.textContent = text));
}
