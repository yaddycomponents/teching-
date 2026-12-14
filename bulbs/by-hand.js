// Vanilla, the careful way: make the 10 divs once, then on a click
// change only the one that was clicked. Fast, but you must find it yourself.
const list = document.querySelector('#by-hand .bulbs');

for (let i = 0; i < 10; i++) {
  const bulb = document.createElement('div');
  bulb.className = 'bulb';
  list.append(bulb);
}

list.addEventListener('click', (event) => {
  const bulb = event.target.closest('.bulb');
  if (!bulb) return;
  bulb.classList.toggle('is-on'); // change just this one
});
