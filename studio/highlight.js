// A small syntax highlighter for the studio: no library, just a few regex rules per
// language. Good enough to read our own files; not a full parser.

const COMMENT_BLOCK = /\/\*[\s\S]*?\*\//y;
const STRING_SINGLE = /'(?:\\.|[^'\\\n])*'/y;
const STRING_DOUBLE = /"(?:\\.|[^"\\\n])*"/y;

const RULES = {
  js: [
    [/\/\/[^\n]*/y, 'comment'],
    [COMMENT_BLOCK, 'comment'],
    [/`(?:\\[\s\S]|[^`\\])*`/y, 'string'],
    [STRING_SINGLE, 'string'],
    [STRING_DOUBLE, 'string'],
    [/\b\d+(?:\.\d+)?\b/y, 'number'],
    [/\b(?:import|export|from|const|let|var|function|return|if|else|for|of|in|while|do|new|class|extends|async|await|try|catch|finally|throw|default|typeof|instanceof|switch|case|break|continue|this|delete)\b/y, 'keyword'],
    [/\b(?:true|false|null|undefined|NaN|Infinity)\b/y, 'const'],
    [/(?<=\.)[A-Za-z_$][\w$]*(?=\s*\()/y, 'func'],
    [/[A-Za-z_$][\w$]*(?=\s*\()/y, 'func'],
    [/(?<=\.)[A-Za-z_$][\w$]*/y, 'prop'],
    [/[A-Za-z_$][\w$]*/y, null],
    [/=>|[{}()[\];,.]/y, 'punct'],
  ],
  css: [
    [COMMENT_BLOCK, 'comment'],
    [STRING_SINGLE, 'string'],
    [STRING_DOUBLE, 'string'],
    [/@[\w-]+/y, 'at'],
    [/!important/y, 'keyword'],
    [/--[\w-]+/y, 'var'],
    [/#[0-9a-fA-F]{3,8}\b/y, 'color'],
    [/-?(?:\d*\.)?\d+(?:px|rem|em|%|ms|s|vh|vw|fr|deg|ch)?\b%?/y, 'number'],
    [/[\w-]+(?=\s*:[^{;]*;)/y, 'cssprop'],
    [/[\w-]+(?=\()/y, 'func'],
    [/\.[A-Za-z_][\w-]*|::?[\w-]+|\[[^\]\n]*\]/y, 'selector'],
    [/[\w-]+/y, null],
    [/[{}();,:>+~]/y, 'punct'],
  ],
  html: [
    [/<!--[\s\S]*?-->/y, 'comment'],
    [/<!doctype[^>]*>/iy, 'keyword'],
    [/<\/?[\w-]+/y, 'tag'],
    [/\/?>/y, 'tag'],
    [/[\w:@-]+(?==)/y, 'attr'],
    [STRING_DOUBLE, 'string'],
    [/&[#\w]+;/y, 'const'],
    [/[\w'’-]+/y, null],
  ],
  json: [
    [/"(?:\\.|[^"\\])*"(?=\s*:)/y, 'prop'],
    [STRING_DOUBLE, 'string'],
    [/-?\d+(?:\.\d+)?/y, 'number'],
    [/\b(?:true|false|null)\b/y, 'const'],
    [/[{}[\],:]/y, 'punct'],
  ],
  md: [
    [/(?<=^|\n)#{1,6} [^\n]*/y, 'heading'],
    [/`[^`\n]+`/y, 'code'],
    [/\*\*[^*\n]+\*\*/y, 'bold'],
    [/(?<=^|\n)\s*(?:[-*]|\d+\.)(?= )/y, 'punct'],
    [/\|/y, 'punct'],
    [/[\w'’-]+/y, null],
  ],
};

// The language for a file name, by its extension.
export function languageOf(path) {
  const ext = path.split('.').pop();
  return { js: 'js', mjs: 'js', css: 'css', html: 'html', json: 'json', md: 'md' }[ext] ?? 'text';
}

// Highlight a whole file and return one HTML string per line.
export function highlightLines(text, lang) {
  const tokens = tokenize(text, RULES[lang] ?? []);
  return toLines(tokens);
}

// Split the text into [text, class] tokens, trying each rule at the current position.
function tokenize(text, rules) {
  const tokens = [];
  let i = 0;
  while (i < text.length) {
    const [match, cls] = matchAt(text, i, rules);
    const last = tokens.at(-1);
    if (cls === null && last && last[1] === null) last[0] += match; // merge plain text
    else tokens.push([match, cls]);
    i += match.length;
  }
  return tokens;
}

// The first rule that matches at position i, or one plain character.
function matchAt(text, i, rules) {
  for (const [re, cls] of rules) {
    re.lastIndex = i;
    const m = re.exec(text);
    if (m && m[0].length) return [m[0], cls];
  }
  return [text[i], null];
}

// Turn tokens into lines; a token that spans lines (a block comment) is split.
function toLines(tokens) {
  const lines = [''];
  for (const [text, cls] of tokens) {
    text.split('\n').forEach((part, index) => {
      if (index > 0) lines.push('');
      if (part) lines[lines.length - 1] += wrap(part, cls);
    });
  }
  return lines;
}

// One token as HTML: escaped text in a coloured span (colours get a swatch).
function wrap(text, cls) {
  const safe = escapeHTML(text);
  if (!cls) return safe;
  if (cls === 'color') return `<span class="swatch" style="background:${safe}"></span><span class="t-number">${safe}</span>`;
  return `<span class="t-${cls}">${safe}</span>`;
}

// Make text safe to put inside innerHTML.
export function escapeHTML(text) {
  return text.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]);
}
