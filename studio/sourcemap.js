// Links lines of code to elements on the page, both ways:
// - HTML: each tag in index.html becomes a CSS selector for the element it made.
// - CSS: a line inside a rule gives that rule's selector.
// - JS: a querySelector('…') / getElementById('…') on the line gives its selector.

const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const TAG_RE = /<!--[\s\S]*?-->|<(\/?)([a-zA-Z][\w-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/g;

// Every element in an HTML file: { selector, start, end } with 1-based line numbers.
export function mapHtml(text) {
  const entries = [];
  const stack = [{ selector: '', counts: new Map() }];
  let line = 1;
  let last = 0;
  for (const match of text.matchAll(TAG_RE)) {
    line += countNewlines(text, last, match.index);
    last = match.index;
    const [whole, closing, rawTag, attrs] = match;
    if (!rawTag) continue; // a comment
    const tag = rawTag.toLowerCase();
    if (closing) closeTag(stack, tag, line);
    else openTag(stack, entries, tag, attrs ?? '', line, whole.endsWith('/>'));
  }
  return entries;
}

// Count the newlines between two positions.
function countNewlines(text, from, to) {
  let n = 0;
  for (let i = from; i < to; i++) if (text[i] === '\n') n++;
  return n;
}

// An opening tag: work out its selector and push it (unless it's a void tag).
function openTag(stack, entries, tag, attrs, line, selfClosing) {
  const parent = stack.at(-1);
  const index = (parent.counts.get(tag) ?? 0) + 1;
  parent.counts.set(tag, index);

  const selector = selectorFor(tag, attrs, parent, index);
  const entry = { tag, selector, start: line, end: line };
  if (tag !== 'template') entries.push(entry); // the template itself never shows

  if (VOID_TAGS.has(tag) || selfClosing) return;
  // Inside a <template>, the copies land anywhere, so their chain starts fresh.
  const childBase = tag === 'template' ? '' : selector;
  stack.push({ tag, entry, selector: childBase, counts: new Map() });
}

// A closing tag: pop back to its opening tag and record where it ended.
function closeTag(stack, tag, line) {
  const at = stack.findLastIndex((item) => item.tag === tag);
  if (at < 1) return;
  stack[at].entry.end = line;
  stack.length = at;
}

// #id when there is one; otherwise the parent's chain > tag.classes:nth-of-type(n).
function selectorFor(tag, attrs, parent, index) {
  const id = attrs.match(/\bid\s*=\s*["']([^"']+)["']/)?.[1];
  if (id) return `#${CSS.escape(id)}`;
  const classes = (attrs.match(/\bclass\s*=\s*["']([^"']*)["']/)?.[1] ?? '').split(/\s+/).filter(Boolean);
  const part = tag + classes.map((name) => `.${CSS.escape(name)}`).join('');
  if (['html', 'head', 'body'].includes(tag)) return tag;
  if (!parent.selector) return part; // the top of a template: match every copy
  return `${parent.selector} > ${part}:nth-of-type(${index})`;
}

// The innermost HTML element whose tag spans this line.
export function htmlEntryAt(entries, line) {
  let best = null;
  for (const entry of entries) {
    if (entry.start <= line && line <= entry.end && (!best || entry.start >= best.start)) best = entry;
  }
  return best;
}

// The source entry for an element on the page: itself, or its closest ancestor.
export function htmlEntryFor(entries, element) {
  for (let el = element; el && el.nodeType === 1; el = el.parentElement) {
    for (let i = entries.length - 1; i >= 0; i--) {
      if (safeMatches(el, entries[i].selector)) return { entry: entries[i], exact: el === element };
    }
  }
  return null;
}

// element.matches that doesn't throw on a selector the browser can't read.
function safeMatches(el, selector) {
  try {
    return el.matches(selector);
  } catch {
    return false;
  }
}

// Every style rule in a CSS file: { selector, start, end }. @media wraps rules;
// @keyframes steps (from, to, 50%) are not selectors, so they're left out.
export function mapCss(text) {
  const clean = text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  const rules = [];
  const stack = [];
  let start = 0;
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === '{') {
      const head = clean.slice(start, i);
      const selector = head.trim();
      const skip = selector.startsWith('@') || stack.some((item) => item.keyframes);
      const keyframes = /^@(-\w+-)?keyframes/.test(selector);
      const begin = start + head.length - head.trimStart().length;
      stack.push({ selector, skip, keyframes, start: lineAt(clean, begin) });
      start = i + 1;
    } else if (ch === '}') {
      const rule = stack.pop();
      if (rule && !rule.skip) rules.push({ selector: rule.selector, start: rule.start, end: lineAt(clean, i) });
      start = i + 1;
    } else if (ch === ';') {
      start = i + 1;
    }
  }
  return rules;
}

// The 1-based line number of a position in the text.
function lineAt(text, index) {
  return countNewlines(text, 0, index) + 1;
}

// The innermost CSS rule around this line.
export function cssRuleAt(rules, line) {
  let best = null;
  for (const rule of rules) {
    if (rule.start <= line && line <= rule.end && (!best || rule.start >= best.start)) best = rule;
  }
  return best;
}

// A selector written in JavaScript on this line, if there is one.
export function jsSelectorAt(lineText) {
  const query = lineText.match(/\b(?:querySelector(?:All)?|closest)\(\s*(['"`])(.+?)\1/);
  if (query) return query[2];
  const byId = lineText.match(/\bgetElementById\(\s*(['"`])(.+?)\1/);
  return byId ? `#${CSS.escape(byId[2])}` : null;
}

// Find the elements a selector matches. States like :hover and ::before can't be
// matched right now, so they're dropped and the plain part is used instead.
export function queryAll(doc, selector) {
  const tries = [selector, stripStates(selector)];
  for (const attempt of tries) {
    try {
      const found = [...doc.querySelectorAll(attempt)];
      if (found.length) return { elements: found, selector: attempt };
    } catch {
      // not a selector the browser understands; try the next form
    }
  }
  return { elements: [], selector };
}

// Remove pseudo-elements and the pseudo-classes that depend on the mouse or focus.
function stripStates(selector) {
  return selector
    .replace(/::?(?:hover|focus-visible|focus-within|focus|active|visited|before|after|placeholder|first-letter|first-line|selection|marker|backdrop|-webkit-[\w-]+|-moz-[\w-]+)\b/g, '')
    .replace(/\s+>?\s*,/g, ',')
    .trim();
}
