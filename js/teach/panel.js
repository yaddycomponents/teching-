// The teaching dock: one tab per panel, docked at the bottom of the page.
// App code never imports this file. index.html loads it as its own module.
import { el } from './ui.js';
import { loadTimeline } from './loadTimeline.js';
import { whereItRuns } from './whereItRuns.js';
import { domWatch } from './domWatch.js';
import { eventPath } from './eventPath.js';
import { netLog } from './netLog.js';
import { storageView } from './storageView.js';
import { stateView } from './stateView.js';

// The panels in this checkpoint, in tab order. Later tags add more.
const PANELS = [loadTimeline, whereItRuns, domWatch, eventPath, netLog, storageView, stateView];

const dock = el('aside', 'teach-dock');
const caption = el('p', 'teach-dock__caption');
const tabs = [];

// Build the dock, mount every panel, and open the first tab.
function buildDock() {
  dock.setAttribute('aria-label', 'Teaching panels');

  const bar = el('div', 'teach-dock__bar');
  const tablist = el('div', 'teach-dock__tabs');
  tablist.setAttribute('role', 'tablist');
  bar.append(buildBrand(), tablist, buildSizeButton(), buildHint());
  dock.append(bar, caption);

  PANELS.forEach((panel, index) => {
    const tab = el('button', 'teach-dock__tab');
    tab.append(el('span', 'num', String(index + 1).padStart(2, '0')), panel.title);
    tab.type = 'button';
    tab.id = `teach-tab-${panel.id}`;
    tab.setAttribute('role', 'tab');
    tab.setAttribute('aria-controls', `teach-panel-${panel.id}`);
    tab.addEventListener('click', () => selectPanel(panel.id));
    tablist.append(tab);

    const body = el('section', 'teach-dock__panel');
    body.id = `teach-panel-${panel.id}`;
    body.setAttribute('role', 'tabpanel');
    body.setAttribute('aria-labelledby', tab.id);
    body.hidden = true;
    dock.append(body);

    tabs.push({ panel, tab, body });
    panel.mount(body);
  });

  document.body.append(dock);
  selectPanel(PANELS[0].id);
}

// "[ under_the_hood ]", in the same style as the app's top bar.
function buildBrand() {
  const brand = el('strong', 'teach-dock__brand');
  brand.append(el('span', '', '[ '), 'under_the_hood', el('span', '', ' ]'));
  return brand;
}

// The keyboard hint at the right of the bar.
function buildHint() {
  const hint = el('span', 'teach-dock__hint');
  hint.append(el('kbd', '', 'T'), 'hide');
  return hint;
}

// A button that switches the dock between short and tall.
function buildSizeButton() {
  const button = el('button', 'teach-dock__size', '↑ taller');
  button.type = 'button';
  button.addEventListener('click', () => {
    const tall = document.documentElement.classList.toggle('teach-tall');
    button.textContent = tall ? '↓ shorter' : '↑ taller';
  });
  return button;
}

// Show one panel, hide the others, and update the caption.
function selectPanel(id) {
  for (const { panel, tab, body } of tabs) {
    const selected = panel.id === id;
    tab.setAttribute('aria-selected', String(selected));
    body.hidden = !selected;
    if (selected) {
      caption.replaceChildren(el('strong', '', "// what you're seeing:"), panel.caption);
      panel.onShow?.();
    }
  }
}

// Show or hide the whole dock. Hiding it never touches the app.
function setDockVisible(visible) {
  dock.hidden = !visible;
  document.documentElement.classList.toggle('teach-on', visible);
}

// Toggle the dock with T, unless the user is typing in a field.
function handleKeydown(event) {
  if (event.key.toLowerCase() !== 't' || event.metaKey || event.ctrlKey || event.altKey) return;
  if (event.target.closest('input, textarea, select, [contenteditable]')) return;
  setDockVisible(dock.hidden);
}

// On by default for the projector; ?teach=0 starts with it hidden.
function startsVisible() {
  return new URLSearchParams(location.search).get('teach') !== '0';
}

buildDock();
setDockVisible(startsVisible());
document.addEventListener('keydown', handleKeydown);
