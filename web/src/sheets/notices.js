// The sheet that helps when notifications do not come, or do not pop up. What it says is worked out in logic/view-notices.js.
import { $, clone, data, keyed, text } from '../core/dom.js';
import { toast } from '../core/store.js';
import { popView, stayView, toldView } from '../logic/view-notices.js';
import { ask as askApp } from '../pc/link.js';

let phone = null; // What the app knows about the phone.
let tried = null; // What became of the one that was sent to see whether it pops up.

async function act(what) {
  try {
    if (what === 'seen' || what === 'unseen') { tried = what; draw(); return; }
    if (what === 'try') { tried = 'sent'; await askApp('try'); await look(); return; }
    if (what === 'pop' && tried) tried = 'opened'; // Seen when the user comes back.
    await askApp('permissions', { for: what });
  } catch (error) { toast(error.message); }
}

function draw() {
  const now = Date.now(), pop = popView(phone, tried), stay = stayView(phone, now), told = toldView(phone, now);
  data($('notices-can-pop'), 'tone', pop.tone);
  text($('notices-can-pop'), pop.text);
  keyed($('notices-try'), pop.buttons, b => b.act, () => clone('pair-button'), (el, b) => {
    text(el, b.label);
    el.classList.toggle('main', b.main);
    el.onclick = () => act(b.act);
  });

  text($('notices-stays'), stay.text);
  text($('notices-held'), stay.held ?? '');
  $('notices-held').hidden = !stay.held;
  keyed($('notices-steps'), stay.steps, step => step.act, () => clone('step-row'), (el, step) => {
    text(el.querySelector('b'), step.label);
    text(el.querySelector('small'), step.hint);
    text(el.querySelector('strong'), step.state);
    el.disabled = !!step.state;
    el.onclick = () => act(step.act);
  });

  keyed($('notices-told'), told, one => one.key, () => clone('told-row'), (li, one) => { text(li.querySelector('strong'), one.title); text(li.querySelector('time'), one.when); });
  $('notices-none').hidden = told.length > 0;
}

async function look() {
  const reply = await askApp('notices');
  if (!reply.ok) return;
  phone = reply;
  draw();
}

export async function openNotices() {
  tried = null;
  try { await look(); } catch { return; } // There is no app around the page.
  if (!$('notices').open) $('notices').showModal();
  $('notices').scrollTop = 0;
}

/** The user is back from the settings of the phone, where something may have changed. */
export function lookAgain() { if ($('notices').open) void look().catch(() => {}); }
