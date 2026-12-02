// Panel: the server only sends files; your browser runs the code.
import { el, isShowing } from './ui.js';

export const whereItRuns = {
  id: 'where',
  title: 'where_it_runs',
  caption: 'two computers. The server sent files and stopped. Everything after that happens on this laptop.',
  mount,
};

let body;
let counter;
let frames = 0;

// Build the two columns, ask the server about itself, and start the live counter.
function mount(panelBody) {
  body = panelBody;
  const server = column('Server', 'sent files, then stopped');
  const browser = column('Your browser', 'running the JavaScript right now');
  browser.classList.add('where__col--browser');

  addFact(server, 'Files came from', location.origin);
  const serverHeader = addFact(server, 'server header', 'asking…');
  const typeHeader = addFact(server, 'content-type', 'asking…');
  server.append(el('p', 'where__punchline', 'The server only sent files. It never ran app.js.'));

  addFact(browser, 'Browser (user agent)', navigator.userAgent);
  addFact(browser, 'CPU cores', String(navigator.hardwareConcurrency ?? 'unknown'));
  addFact(browser, 'Screen', `${screen.width} × ${screen.height} at ${devicePixelRatio}x`);
  counter = addFact(browser, 'JS frames run on this laptop', '0');
  counter.classList.add('where__counter');
  browser.append(el('p', 'where__punchline', 'This JS is executing on this laptop right now.'));

  const columns = el('div', 'where');
  columns.append(server, browser);
  body.append(columns);

  askServer(serverHeader, typeHeader);
  requestAnimationFrame(countFrame);
}

// One column with a heading and a subtitle.
function column(title, subtitle) {
  const box = el('div', 'where__col');
  box.append(el('h3', 'where__title', title), el('p', 'teach-muted', subtitle));
  return box;
}

// Add a "name: value" line and return the value element so it can be updated.
function addFact(box, name, value) {
  const fact = el('p', 'where__fact');
  const valueNode = el('code', '', value);
  fact.append(el('span', 'where__name', name), valueNode);
  box.append(fact);
  return valueNode;
}

// Send a same-origin HEAD request and show what the server says about itself.
async function askServer(serverHeader, typeHeader) {
  try {
    const res = await fetch(location.href, { method: 'HEAD', cache: 'no-store' });
    serverHeader.textContent = res.headers.get('server') ?? '(not sent)';
    typeHeader.textContent = res.headers.get('content-type') ?? '(not sent)';
  } catch {
    serverHeader.textContent = typeHeader.textContent = '(no answer)';
  }
}

// Count every animation frame; it freezes if this tab's JS is ever blocked.
function countFrame() {
  frames += 1;
  if (isShowing(body)) counter.textContent = frames.toLocaleString();
  requestAnimationFrame(countFrame);
}
