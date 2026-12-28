import { createDemoPc } from '../demo/demo-pc.js';
import { $, text } from './dom.js';
import { t } from './i18n.js';
import { ask, createPcLink } from '../pc/link.js';
import { followPc, readPrefs } from './prefs.js';
import { clockOffset } from '../logic/time.js';

const NO_ANSWER_AFTER = 12000;
const STARTS = ['startQueue', 'runProject', 'runPlan'];

export let link = null; // Changes when the user turns to another PC, so always read it from here.
export const state = {
  status: 'connecting', reason: null, lost: false, snapshot: null, offset: 0, tab: 'home',
  game: null, // The game whose page is open.
  canConnect: false, // In the app, and in a browser when the PC has served the page. Everywhere else it shows the demo.
  here: false,       // The PC has served the page itself: there is only this one, and what the app does is not there.
  app: null,         // { version } of the Android app.
  cutOff: false,     // The phone stopped the app while it was watching a run or waiting for a plan, so that was not told in time.
  pcs: [],           // The paired PCs: { id, name, label, address }. The label is the user's own name for it.
  startedAt: 0, // When this phone last started something.
  pending: new Set(), // Commands on their way, so none is sent twice.
  wishes: new Map()   // What the user just set, shown until the PC confirms or refuses it.
};

const painters = [];
export const onRender = paint => { painters.push(paint); };
export const render = () => { for (const paint of painters) paint(state); };
export const online = () => state.status === 'online';
export const wished = (key, actual) => state.wishes.has(key) ? state.wishes.get(key) : actual;

export function request(command, patience = NO_ANSWER_AFTER) {
  let timer;
  const silence = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(t`电脑没有响应，请再试一次。`)), patience);
  });
  return Promise.race([link.send(command), silence]).finally(() => clearTimeout(timer));
}

/**
 * Sends something the user asked for. The screen changes when the PC reports it, not when the button is pressed.
 * A switch or a dragged row passes a wish, [key, value], and falls back by itself when the PC refuses.
 */
export async function command(cmd, wish = null) {
  const key = cmd.id ? `${cmd.cmd}:${cmd.id}${cmd.page ? `/${cmd.page}/${cmd.key}` : ''}`
    : cmd.cmd + (cmd.plan ?? '') + (cmd.time ?? '') + (cmd.game ?? '') + (cmd.key ?? '');
  if (state.pending.has(key)) return false;
  const before = state.startedAt;
  if (STARTS.includes(cmd.cmd)) state.startedAt = Date.now();
  state.pending.add(key);
  if (wish) state.wishes.set(...wish);
  render();
  try {
    const result = await request(cmd);
    if (!result.ok) { state.startedAt = before; toast(result.error ?? t`电脑没有执行这个操作。`); }
    return result.ok;
  } catch (error) {
    state.startedAt = before;
    toast(error.message);
    return false;
  } finally {
    state.pending.delete(key);
    if (wish) state.wishes.delete(wish[0]);
    render();
  }
}

let toastTimer;
export function toast(message, stays = 4000) {
  // An open sheet covers the page, so the message goes inside it.
  ([...document.querySelectorAll('dialog[open]')].pop() ?? document.body).append($('toast'));
  text($('toast'), message);
  $('toast').classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => $('toast').classList.remove('on'), stays);
}

const leaving = [];
/** Called when another PC takes over, to drop what belonged to the last one. */
export const onLeave = act => { leaving.push(act); };

function leave() {
  link?.close();
  link = null;
  for (const act of leaving) act();
  state.pending.clear();
  state.wishes.clear();
}

export function use(next) {
  leave();
  link = next;
  link.subscribe(({ status, snapshot, reason = null, lost = false }) => {
    if (link !== next) return;
    Object.assign(state, { status, snapshot, reason, lost });
    const known = state.pcs.find(pc => pc.id === next.id);
    if (known && snapshot && snapshot.pc.name !== known.name) {
      known.name = snapshot.pc.name;
      void ask('edit', { pc: known.id, name: known.name }).catch(() => {});
    }
    if (snapshot && status === 'online') {
      state.offset = clockOffset(snapshot.time, Date.now());
      if (!next.demo) followPc(snapshot.pc.speaks);
    }
    render();
  });
  link.open();
}

export const nameOf = pc => pc.label || pc.name || pc.address;
/** What the user calls the PC the app is turned to; empty without one. */
export const currentName = () => { const pc = state.pcs.find(known => known.id === link?.id); return pc ? nameOf(pc) : link?.name ?? ''; };

/** Turns to one of the paired PCs, and comes back to it the next time the app is opened. */
export function turnTo(pc) {
  void ask('use', { pc: pc.id }).catch(() => {});
  use(createPcLink(pc));
}

/** Nothing connected yet: the first page asks for a PC. */
export function useNothing() {
  leave();
  Object.assign(state, { status: 'new', snapshot: null, reason: null, lost: false });
  render();
}

export async function start() {
  const known = await ask('who').catch(() => null);
  readPrefs(known?.prefs, known?.language);
  Object.assign(state, { canConnect: known !== null, here: !!known?.here, app: known?.app ?? null, cutOff: !!known?.cutOff, pcs: known?.pcs ?? [] });
  if (state.here) document.documentElement.dataset.from = 'here';
  const last = state.pcs.find(pc => pc.id === known?.pc) ?? state.pcs[0];
  if (!known) use(createDemoPc());
  else if (last) use(createPcLink(last));
  else useNothing();
  document.documentElement.classList.remove('starting');
}
