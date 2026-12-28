// Text from the PC (names of custom scripts, error messages) is only ever set as text, never as HTML.
// Nodes are updated in place: replacing a button between finger down and finger up would swallow the tap.
import { copyOf } from './i18n.js';
export const $ = id => document.getElementById(id);
export const text = (el, value) => { if (el.textContent !== value) el.textContent = value; };
export const data = (el, key, value) => { if (el.dataset[key] !== value) el.dataset[key] = value; };
export const clone = id => copyOf($(id).content.firstElementChild);

const children = new WeakMap();
/** Keeps one child per item, matched by key, in the order of the items. */
export function keyed(parent, items, keyOf, create, update) {
  if (!children.has(parent)) children.set(parent, new Map());
  const known = children.get(parent), seen = new Set();
  items.forEach((item, i) => {
    const key = keyOf(item);
    seen.add(key);
    if (!known.has(key)) known.set(key, create(item));
    const el = known.get(key);
    if (parent.children[i] !== el) parent.insertBefore(el, parent.children[i] ?? null);
    update(el, item, i);
  });
  for (const [key, el] of known) if (!seen.has(key)) { el.remove(); known.delete(key); }
}

export function drawIcon(el, { id, icon = id, title }, tone) {
  data(el, 'tone', tone);
  text(el.querySelector('b'), [...title][0] ?? '?');
  const img = el.querySelector('img');
  const src = `icons/projects/${encodeURIComponent(icon)}.webp`;
  if (img.getAttribute('src') === src) return;
  // Custom scripts have no icon here; their first letter shows instead.
  img.onload = () => { img.hidden = false; };
  img.onerror = () => { img.hidden = true; };
  img.hidden = true;
  img.src = src;
}

/** `waiting` shows a switch the PC has not confirmed yet. */
export function drawSwitch(el, on, { waiting = false, disabled = false } = {}) {
  el.setAttribute('aria-checked', String(on));
  el.classList.toggle('waiting', waiting);
  el.disabled = disabled;
}
