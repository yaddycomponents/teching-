// React: describe ALL 10 bulbs from the data, every time. React compares the
// new description with the last one and changes only the divs that differ.
import { createElement as h, Fragment, useState } from 'react';
import { createRoot } from 'react-dom/client';

export const renders = { count: 0 }; // how many Bulb()s ran, for the meter

function Bulb({ on, onClick }) {
  renders.count++;
  return h('div', { className: on ? 'bulb is-on' : 'bulb', onClick });
}

function Bulbs() {
  const [bulbs, setBulbs] = useState(Array(10).fill(false));
  const allOn = bulbs.every(Boolean);
  const flip = (i) => setBulbs(bulbs.map((on, j) => (j === i ? !on : on)));
  const setAll = () => setBulbs(Array(10).fill(!allOn));
  return h(Fragment, null,
    h('div', { className: 'bulbs' },
      bulbs.map((on, i) => h(Bulb, { key: i, on, onClick: () => flip(i) })),
    ),
    h('button', { className: 'all', type: 'button', onClick: setAll }, allOn ? 'All off' : 'All on'),
  );
}

createRoot(document.querySelector('#react .bulbs-root')).render(h(Bulbs));
