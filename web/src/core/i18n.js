// The language of the app. The texts in the code are Simplified Chinese and are at the same time the keys of the other
// languages, so each one is written where it is used: t`还有 ${n} 个没跑` is looked up as "还有 {0} 个没跑".
import en from '../lang/en.js';
import hant from '../lang/zh-Hant.js';

/** By their own names, so everybody finds theirs in any language. */
export const LANGUAGES = { 'zh-Hans': '简体中文', 'zh-Hant': '繁體中文', en: 'English' };
const TABLES = { 'zh-Hant': hant, en };

let language = 'zh-Hans';
export const currentLanguage = () => language;

/** The language for a phone that is set to `tag`, by the same rule as on the PC: English for whoever reads no Chinese. */
export function languageFor(tag) {
  if (!/^zh\b/i.test(tag ?? '')) return 'en';
  return /hant|tw|hk|mo/i.test(tag) ? 'zh-Hant' : 'zh-Hans';
}

/** A text in the chosen language. Something without a translation, like a name from the PC, stays as it is. */
export function t(source, ...values) {
  const key = typeof source === 'string' ? source : source.reduce((all, part, i) => `${all}{${i - 1}}${part}`);
  const found = TABLES[language]?.[key] ?? key;
  if (typeof found === 'function') return found(...values);
  return values.length ? found.replace(/\{(\d)\}/g, (_, i) => values[i]) : found;
}

/** A、B、C, or A, B, C. */
export const list = items => items.join(t`、`);
/** Whole sentences one after the other; those that do not apply are empty. */
export const sentences = (...all) => all.filter(Boolean).join(language === 'en' ? ' ' : '');

// ---- The texts in index.html ----

const HAN = /[\u3400-\u9fff]/;
const ATTRIBUTES = ['aria-label', 'placeholder'];
const written = new WeakMap(); // A text or an element -> what index.html says there.
let read = false;

const walk = root => document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);

function eachNode(root, visit) {
  const nodes = walk(root);
  for (let node = nodes.currentNode; node; node = nodes.nextNode()) {
    visit(node);
    if (node.localName === 'template') eachNode(node.content, visit);
  }
}

function remember(node) {
  const said = node.nodeType === Node.TEXT_NODE ? HAN.test(node.data) && node.data
    : ATTRIBUTES.filter(name => HAN.test(node.getAttribute?.(name) ?? '')).map(name => [name, node.getAttribute(name)]);
  if (said.length) written.set(node, said);
}

function translate(node) {
  const said = written.get(node);
  if (typeof said === 'string') node.data = said.replace(/\S(.*\S)?/s, text => t(text));
  else for (const [name, text] of said ?? []) node.setAttribute(name, t(text));
}

/** For a copy of a template: it has to change with the language, too. */
export function copyOf(original) {
  const copy = original.cloneNode(true), from = walk(original), to = walk(copy);
  for (let a = from.currentNode, b = to.currentNode; a && b; a = from.nextNode(), b = to.nextNode()) if (written.has(a)) written.set(b, written.get(a));
  return copy;
}

export function setLanguage(next) {
  language = next;
  if (!globalThis.document) return;
  document.documentElement.lang = next;
  if (!read) { eachNode(document.documentElement, remember); read = true; }
  eachNode(document.documentElement, translate);
}
