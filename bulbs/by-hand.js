// Vanilla, the careful way: make the 10 divs once, then on a click
// change only the one that was clicked. Fast, but you must find it yourself.
const list = document.querySelector('#by-hand .bulbs');
const allButton = document.querySelector('#by-hand .all');

for (let i = 0; i < 10; i++) {
  const bulb = document.createElement('div');
  bulb.className = 'bulb';
  list.append(bulb);
}

function updateAllButton() {
  const allOn = list.querySelectorAll('.bulb:not(.is-on)').length === 0;
  allButton.textContent = allOn ? 'All off' : 'All on';
}

list.addEventListener('click', (event) => {
  const bulb = event.target.closest('.bulb');
  if (!bulb) return;
  bulb.classList.toggle('is-on'); // change just this one
  updateAllButton();
});

allButton.addEventListener('click', () => {
  const on = allButton.textContent === 'All on';
  // Visit every div, but toggle(name, on) only writes when it's different.
  list.querySelectorAll('.bulb').forEach((bulb) => bulb.classList.toggle('is-on', on));
  updateAllButton();
});
