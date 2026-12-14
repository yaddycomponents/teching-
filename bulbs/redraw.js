// Vanilla, the easy way: keep the data, and on every change
// write the whole list's HTML again. Simple, but all 10 divs are new each time.
const list = document.querySelector('#redraw .bulbs');
const allButton = document.querySelector('#redraw .all');
const bulbs = Array(10).fill(false); // false = off, true = on

function render() {
  list.innerHTML = bulbs
    .map((on, i) => `<div class="bulb ${on ? 'is-on' : ''}" data-i="${i}"></div>`)
    .join('');
  allButton.textContent = bulbs.every(Boolean) ? 'All off' : 'All on';
}

list.addEventListener('click', (event) => {
  const bulb = event.target.closest('.bulb');
  if (!bulb) return;
  const i = Number(bulb.dataset.i);
  bulbs[i] = !bulbs[i];
  render(); // redraw all 10
});

allButton.addEventListener('click', () => {
  bulbs.fill(!bulbs.every(Boolean));
  render(); // redraw all 10, even the ones that were already right
});

render();
