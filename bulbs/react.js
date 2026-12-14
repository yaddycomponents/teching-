// React: describe ALL 10 bulbs from the data, every time. React compares the
// new description with the last one and changes only the div that differs.
import { createElement as h, useState } from 'react';
import { createRoot } from 'react-dom/client';

export const renders = { count: 0 }; // how many Bulb()s ran, for the meter

function Bulb({ on, onClick }) {
  renders.count++;
  return h('div', { className: on ? 'bulb is-on' : 'bulb', onClick });
}

function Bulbs() {
  const [bulbs, setBulbs] = useState(Array(10).fill(false));
  const flip = (i) => setBulbs(bulbs.map((on, j) => (j === i ? !on : on)));
  return h('div', { className: 'bulbs' },
    bulbs.map((on, i) => h(Bulb, { key: i, on, onClick: () => flip(i) })),
  );
}

createRoot(document.querySelector('#react .bulbs-root')).render(h(Bulbs));
