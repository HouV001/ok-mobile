import { $, clone, drawIcon, keyed, text } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { command, online, onRender } from '../core/store.js';
import { canStillStop } from '../logic/view.js';

let question = null;

/**
 * Asks before something is stopped, or done on this phone when there is an `act` instead of a command. `otherwise` is for
 * a question where both answers do something; leaving the sheet any other way does nothing.
 */
export function ask(what) {
  question = what;
  text($('confirm-title'), what.title);
  text($('confirm-text'), what.text);
  text($('confirm-yes'), what.button);
  text($('confirm-no'), what.keep ?? t`继续运行`);
  $('confirm-yes').classList.toggle('danger', !what.harmless);
  $('confirm-yes').classList.toggle('main', !!what.harmless);
  $('confirm').showModal();
}
$('confirm-yes').onclick = () => { $('confirm').close(); question.act ? question.act() : void command(question.command); };
$('confirm-no').onclick = () => { $('confirm').close(); question.otherwise?.(); };
onRender(({ snapshot }) => {
  // The run may end while the question is on screen; then there is nothing left to stop.
  if ($('confirm').open && question.command && (!online() || !canStillStop(snapshot, question.command))) $('confirm').close();
});

/** One of several choices. `options` may be a promise while the PC is still being asked for them. A `project` among them shows its icon. */
export async function choose({ title, note = null, options, selected, pick }) {
  const list = $('options');
  const draw = (items, message) => {
    text($('choices-note'), message ?? '');
    $('choices-note').hidden = !message;
    keyed(list, items, o => o.key, o => clone(o.project ? 'option-pictured' : 'option'), (el, o) => {
      if (o.project) drawIcon(el.querySelector('.icon'), o.project, '');
      text(el.querySelector('strong'), o.label);
      text(el.querySelector('small'), o.hint ?? '');
      el.setAttribute('aria-checked', String(o.key === selected));
      el.onclick = () => { $('choices').close(); if (o.key !== selected) pick(o.key); };
    });
  };
  text($('choices-title'), title);
  draw([], t`正在读取…`);
  $('choices').showModal();
  try { draw(await options, note); } catch (error) { draw([], error.message); }
}

/** Any number of the choices. `done` hears the chosen keys in the order of the options, when the sheet is confirmed. */
export function chooseSeveral({ title, note = null, options, selected, done }) {
  const chosen = new Set(selected);
  text($('several-title'), title);
  text($('several-note'), note ?? '');
  $('several-note').hidden = !note;
  const draw = () => keyed($('several-options'), options, o => o.key, () => clone('check'), (el, o) => {
    text(el.querySelector('strong'), o.label);
    text(el.querySelector('small'), o.hint ?? '');
    el.setAttribute('aria-checked', String(chosen.has(o.key)));
    el.onclick = () => { if (!chosen.delete(o.key)) chosen.add(o.key); draw(); };
  });
  draw();
  $('several-done').onclick = () => { $('several').close(); done(options.map(o => o.key).filter(key => chosen.has(key))); };
  $('several').showModal();
  $('several').scrollTop = 0;
}

for (const dialog of document.querySelectorAll('dialog')) {
  for (const button of dialog.querySelectorAll('.close')) button.onclick = () => dialog.close();
  // A tap on the dimmed area lands on the dialog itself, outside its box. What is being put together stays: a slip of the
  // finger must not throw it away.
  if (dialog.id === 'plan-editor') continue;
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientY < box.top || event.clientY > box.bottom || event.clientX < box.left || event.clientX > box.right) dialog.close();
  });
}

/** Phone's Back key: closes what is on top. The dialogs stand in the page in the order they can cover each other. */
export function closeTop() {
  const open = [...document.querySelectorAll('dialog[open]')].pop();
  open?.close();
  return !!open;
}
