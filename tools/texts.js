// Finds every text a person can read in web/, as the keys that web/src/lang/ needs. Used by tools/i18n.js and by the tests.
import { readdirSync, readFileSync } from 'node:fs';

const HAN = /[\u3001-\u303f\u3400-\u9fff\uff00-\uffef]/; // Chinese full stops and quotes count, too.
const REGEX_AFTER = /(^|[(,=:[!&|?{};]|=>|\breturn|\btypeof)\s*$/;

/** The string and template literals of some JavaScript, `${...}` as {0}, {1}... Comments and regular expressions do not count. */
function literals(code) {
  const found = [];
  /** Reads code from i to the closing brace of a `${`, or to the end. */
  function scan(i, nested) {
    let depth = 0, before = '';
    for (; i < code.length; i++) {
      const c = code[i];
      if (c === '/' && code[i + 1] === '/') { i = code.indexOf('\n', i); if (i < 0) return code.length; continue; }
      if (c === '/' && code[i + 1] === '*') { i = code.indexOf('*/', i) + 1; continue; }
      if (c === '/' && REGEX_AFTER.test(before.slice(-12))) {
        for (let inClass = false; code[++i] !== '/' || inClass;) { if (code[i] === '\\') i++; else if (code[i] === '[') inClass = true; else if (code[i] === ']') inClass = false; }
        before += '/r/';
        continue;
      }
      if (c === '"' || c === "'") {
        let text = '';
        while (code[++i] !== c) text += code[i] === '\\' ? code[++i] : code[i];
        found.push(text);
      } else if (c === '`') {
        let text = '', n = 0;
        while (code[++i] !== '`') {
          if (code[i] === '\\') text += code[++i];
          else if (code[i] === '$' && code[i + 1] === '{') { text += `{${n++}}`; i = scan(i + 2, true); } else text += code[i];
        }
        found.push(text);
      } else if (c === '{') depth++;
      else if (c === '}' && nested && depth-- === 0) return i;
      before += c;
    }
    return i;
  }
  scan(0, false);
  return found;
}

const WEB = new URL('../web/', import.meta.url);
const file = path => readFileSync(new URL(path, WEB), 'utf8');
// The texts of the demo's settings are what OK-WW itself answers, and i18n.js has the names of the languages.
const LEFT_OUT = ['demo/demo-settings.js', 'core/i18n.js'];

export function keysOfThePage() {
  const keys = new Set();
  for (const name of readdirSync(new URL('src', WEB), { recursive: true }).map(path => path.replaceAll('\\', '/')).sort()) {
    if (!name.endsWith('.js') || name.startsWith('lang/') || LEFT_OUT.includes(name)) continue;
    for (const text of literals(file(`src/${name}`))) if (HAN.test(text) && !text.startsWith('<svg')) keys.add(text);
  }
  const html = file('index.html').replace(/<!--.*?-->/gs, '');
  for (const [, text] of html.matchAll(/>([^<]+)</g)) if (HAN.test(text)) keys.add(text.trim());
  for (const [, text] of html.matchAll(/(?:aria-label|placeholder)="([^"]+)"/g)) if (HAN.test(text)) keys.add(text);
  return [...keys];
}
