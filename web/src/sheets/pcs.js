// The PCs this phone is paired with: the list behind the connection at the top of every page and on the 设置 page, the
// sheet of one PC, and pairing with another one.
import { createDemoPc } from '../demo/demo-pc.js';
import { $, clone, keyed, text } from '../core/dom.js';
import { currentLanguage, t } from '../core/i18n.js';
import { ask as askApp, createPcLink } from '../pc/link.js';
import { ask } from '../parts/sheets.js';
import { link, nameOf, onRender, render, state, toast, turnTo, use, useNothing } from '../core/store.js';

/** What people really type: with http:// in front, the port behind, or the full stops of a Chinese keyboard. */
export const cleanAddress = typed => typed.trim().replace(/[。．，,]/g, '.').replace(/^https?:\/\//i, '').replace(/[:/].*$/, '').replace(/\s/g, '');
export const cleanCode = typed => typed.normalize('NFKC').replace(/\D/g, '');

const say = (id, message) => { text($(id), message ?? ''); $(id).hidden = !message; };
const failed = error => ({ ok: false, error: error.message });

// ---- The list ----

const DEMO = 'demo';
const heard = new Map(); // id of a PC -> what came of asking it, for those that are not connected.

/** Asks the other PCs whether they could be turned to right now. */
export function lookAround() {
  if (!state.canConnect) return;
  for (const { id } of state.pcs.filter(pc => pc.id !== link?.id)) {
    void askApp('check', { pc: id }).catch(failed).then(reply => { heard.set(id, reply.ok ? 'here' : reply.forgotten ? 'forgotten' : 'away'); render(); });
  }
}

const isCurrent = pc => pc.id === (link?.demo ? DEMO : link?.id);

function stateOf(pc) {
  if (pc.id === DEMO) return t`现在看到的是一台模拟电脑`;
  const words = isCurrent(pc) ? { online: t`已连接`, connecting: t`正在连接`, offline: t`连不上` }[state.status]
    : { here: t`在线`, away: t`连不上`, forgotten: t`需要重新配对` }[heard.get(pc.id)];
  return [words, pc.address].filter(Boolean).join(' · ');
}

/** @param pick Hears the PC that was tapped. @param manage The same for the button beside it, which is only there with it. */
export function drawPcs(el, pick, manage = null) {
  const all = [...state.pcs, ...(link?.demo ? [{ id: DEMO, name: t`演示模式` }] : [])];
  el.hidden = !all.length;
  keyed(el, all, pc => pc.id, () => clone('pc-row'), (row, pc) => {
    const button = row.querySelector('.option'), more = row.querySelector('.more');
    text(row.querySelector('strong'), nameOf(pc));
    text(row.querySelector('small'), stateOf(pc));
    button.setAttribute('aria-checked', String(isCurrent(pc)));
    button.onclick = () => pick(pc);
    more.hidden = !manage || pc.id === DEMO;
    more.setAttribute('aria-label', t`管理 ${nameOf(pc)}`);
    more.onclick = () => manage(pc);
  });
}

/** A tap on a PC in the list: turns to it. The one that is connected already only tries again when it has to. */
export function pickPc(pc) {
  if (!isCurrent(pc)) { turnTo(pc); lookAround(); }
  else if (state.status === 'offline') state.lost ? pair(pc) : link.open();
}

// ---- The sheet behind the connection at the top ----

export function openLink() {
  if (!link) { pair(); return; }
  $('link').showModal();
  lookAround();
  drawLink();
}

function drawLink() {
  if (!$('link').open || !link) return;
  const { demo } = link;
  text($('link-title'), state.pcs.length > 1 ? t`切换电脑` : t`连接`);
  say('link-about', demo ? t`所有按钮都可以放心点，每个项目十几秒就会跑完。` : state.status === 'offline' ? state.reason ?? t`连不上电脑` : null);
  drawPcs($('link-pcs'), pc => { $('link').close(); pickPc(pc); });
  $('link-demo').hidden = !demo;
  $('demo-offline').disabled = $('demo-shutdown').disabled = state.status !== 'online';
  $('link-again').hidden = demo || state.status !== 'offline';
  text($('link-again'), state.lost ? t`重新配对` : t`重新连接`);
  $('link-connect').hidden = !state.canConnect;
}

const then = act => () => { $('link').close(); act(); };
$('link-connect').onclick = then(() => pair());
$('link-again').onclick = then(() => pickPc(state.pcs.find(isCurrent)));
$('demo-offline').onclick = then(() => link.goOffline());
$('demo-shutdown').onclick = then(() => link.pretendShutdown());
$('demo-restart').onclick = then(() => use(createDemoPc()));
$('try-demo').onclick = () => use(createDemoPc());

// ---- Pairing ----

/** @param pc The PC to pair with again; without it another one is added. */
export function pair(pc = null) {
  $('connect-address').value = state.here ? location.hostname : pc?.address ?? '';
  $('connect-code').value = '';
  say('connect-error', null);
  $('connect').showModal();
  $(pc || state.here ? 'connect-code' : 'connect-address').focus();
}

$('connect-form').onsubmit = async event => {
  event.preventDefault();
  const button = $('connect-go'), address = cleanAddress($('connect-address').value), code = cleanCode($('connect-code').value);
  if (!address) { say('connect-error', t`请填电脑地址。它在 OK-Manager 的「设置 → 手机连接」里，以 100 开头。`); $('connect-address').focus(); return; }
  if (code.length !== 6) { say('connect-error', t`配对码是 6 位数字，在 OK-Manager 的「设置 → 手机连接」里。`); $('connect-code').focus(); return; }
  button.disabled = true;
  text(button, t`正在连接…`);
  say('connect-error', null);
  const result = await askApp('pair', { address, code }).catch(failed);
  button.disabled = false;
  text(button, t`连接`);
  if (!result.ok) { say('connect-error', result.error); return; }
  $('connect').close();
  // Pairing again with a PC that is there already gives it a new key, not a second place in the list.
  state.pcs = [...state.pcs.filter(pc => pc.id !== result.pc.id), result.pc];
  use(createPcLink(result.pc));
  toast(t`已连接 ${nameOf(result.pc)}`);
};

// ---- One PC ----

let shown = null;

export function openPc(pc) {
  shown = pc;
  $('pc-label').value = pc.label;
  $('pc-label').placeholder = pc.name;
  $('pc-address').value = pc.address;
  say('pc-problem', null);
  $('pc').showModal();
  drawPc();
}

function drawPc() {
  if (!$('pc').open || !shown) return;
  text($('pc-title'), nameOf(shown));
  text($('pc-about'), stateOf(shown));
  $('pc-use').hidden = isCurrent(shown) && state.status !== 'offline';
  text($('pc-use'), isCurrent(shown) ? t`重新连接` : t`切换到这台电脑`);
}

$('pc-form').onsubmit = async event => {
  event.preventDefault();
  const pc = shown, button = $('pc-save'), label = $('pc-label').value.trim(), address = cleanAddress($('pc-address').value), moved = address !== pc.address;
  if (!moved && label === pc.label) { $('pc').close(); return; }
  button.disabled = true;
  // A wrong address is not kept: the PC has to answer there first, and to know this phone.
  text(button, moved ? t`正在检查新地址…` : t`正在保存…`);
  say('pc-problem', null);
  const reply = await askApp('edit', { pc: pc.id, label, ...(moved && { address }) }).catch(failed);
  button.disabled = false;
  text(button, t`保存`);
  if (!reply.ok) { say('pc-problem', reply.error); return; }
  Object.assign(pc, reply.pc);
  if ($('pc').open && shown === pc) $('pc').close();
  if (moved && isCurrent(pc)) turnTo(pc);
  render();
  toast(t`已保存。`);
};

$('pc-use').onclick = () => { $('pc').close(); pickPc(shown); };
$('pc-forget').onclick = () => {
  const pc = shown;
  ask({
    title: t`删除 ${nameOf(pc)}？`, button: t`删除`, keep: t`不删除`,
    text: state.here ? t`这个浏览器会忘掉这台电脑。以后要再用，需要重新配对。` : t`手机会忘掉这台电脑。以后要再用，需要重新配对。`,
    act: async () => {
      const current = isCurrent(pc), reply = await askApp('forget', { pc: pc.id }).catch(failed);
      // Only the PC can take the key from a browser. The app forgets it by itself, whether the PC hears of it or not.
      if (state.here && !reply.ok && !reply.forgotten) { toast(reply.error); return; }
      state.pcs = state.pcs.filter(other => other !== pc);
      if ($('pc').open) $('pc').close();
      if (current) state.pcs.length ? turnTo(state.pcs[0]) : useNothing();
      render();
    }
  });
};

/** The page with the download of the app, in the same language. */
export const appPage = () => `app?language=${currentLanguage()}`;

// In a browser there is also the app to be had, for phones it runs on.
export const offerApp = () => {
  for (const button of document.querySelectorAll('.get-app')) {
    button.hidden = !/Android/.test(navigator.userAgent);
    button.onclick = () => { location.href = appPage(); };
  }
};

onRender(() => { drawLink(); drawPc(); });
