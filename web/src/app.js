import { $, data, text } from './core/dom.js';
import { leaveGame } from './pages/games.js';
import { endEditing } from './pages/home.js';
import { list, t } from './core/i18n.js';
import { ask as askApp } from './pc/link.js';
import { lookAgain } from './sheets/notices.js';
import { appPage, offerApp, openLink, pair } from './sheets/pcs.js';
import './pages/runs.js';
import { offerToTell, updateWaiting } from './pages/settings.js';
import { closeTop } from './parts/sheets.js';
import { command, currentName, link, onRender, render, start, state, turnTo } from './core/store.js';
import { clockTime, secondsUntil } from './logic/time.js';
import { isActive } from './logic/view.js';

const tabs = [...document.querySelectorAll('.tabs [data-tab]')];

function show(tab) {
  if (state.tab === tab) { if (!leaveGame()) scrollTo({ top: 0, behavior: 'smooth' }); return; }
  state.tab = tab;
  state.game = null;
  data(document.documentElement, 'tab', tab);
  for (const el of document.querySelectorAll('[data-for]')) el.hidden = el.dataset.for !== tab;
  for (const button of tabs) button.dataset.tab === tab ? button.setAttribute('aria-current', 'page') : button.removeAttribute('aria-current');
  endEditing();
  scrollTo(0, 0);
  render();
}
for (const button of tabs) button.onclick = () => show(button.dataset.tab);

onRender(({ status, snapshot }) => {
  data(document.documentElement, 'link', status);
  text($('pc-name'), (link?.demo ? snapshot?.pc.name : '') || currentName() || t`我的电脑`);
  text($('link-text'), { online: link?.demo ? t`演示模式` : t`已连接`, connecting: t`正在连接`, offline: t`未连接`, new: t`未连接` }[status]);
  $('stale').hidden = status === 'online' || !snapshot;
  if (snapshot) text($('stale'), t`下面是 ${clockTime(snapshot.time)} 时的状态，现在可能已经变了。`);

  const note = status === 'online' ? snapshot?.pc.note : null;
  $('pc-note').hidden = !note || state.tab !== 'home';
  text($('pc-note'), note ?? '');

  // An older OK-Manager may not know all of this yet.
  const known = { plans: !!snapshot?.schedule, games: !!snapshot?.games, runs: status !== 'new' };
  for (const tab of tabs) {
    if (tab.dataset.tab in known) tab.hidden = !known[tab.dataset.tab];
    if (tab.dataset.tab === 'setup') tab.classList.toggle('live', updateWaiting());
  }
  if (known[state.tab] === false) show('home');

  tabs[0].classList.toggle('live', status === 'online' && !!snapshot?.projects.some(isActive));
  // The 运行 page shows the countdown itself; on the others it must not go unnoticed.
  const countdown = status === 'online' ? snapshot?.power?.countdown : null;
  $('alert').hidden = !countdown || state.tab === 'home';
  if (countdown) {
    text($('alert-text'), t`${secondsUntil(countdown.endsAt, Date.now(), state.offset)} 秒后${countdown.label}`);
    $('alert-cancel').disabled = state.pending.has('cancelPower');
  }
});
$('alert-cancel').onclick = () => command({ cmd: 'cancelPower' });

// The app around the page keeps the screen on during a run, goes on watching it when the user leaves the app, and wakes up
// for the plans that the PC starts by itself.
let told = '', seen = 0;
onRender(({ status, snapshot }) => {
  if (!state.app) return;
  const runs = status === 'online' && (snapshot.queue.state !== 'idle' || snapshot.projects.some(isActive));
  if (runs) {
    seen = state.startedAt;
    if (!link.demo && Date.now() - state.startedAt < 15000) offerToTell();
  }
  // Somebody may start a run and put the phone away before the PC has reported that it runs.
  const on = runs || status === 'online' && state.startedAt !== seen && Date.now() - state.startedAt < 10000;
  const real = status === 'online' && !link.demo, { nextAt = null, nextPlans = [] } = real ? snapshot.schedule ?? {} : {};
  const news = {
    pc: link?.demo ? null : link?.id ?? null, on: on && !link.demo, offset: real ? Math.round(state.offset / 1000) * 1000 : null,
    // When the PC starts its next plan by itself, by the phone's clock: the app wakes up then.
    ...(real && { next: nextAt && Math.round(Date.parse(nextAt) - state.offset), plans: list(nextPlans) })
  };
  const now = JSON.stringify([news.pc, news.on, news.offset === null, nextAt, news.plans]);
  if (now === told) return;
  told = now;
  void askApp('busy', news).catch(() => { told = ''; });
});

/** The app asks for a page when a notification was tapped. */
window.okShow = (tab, pc) => {
  closeTop();
  const other = state.pcs.find(known => known.id === pc);
  if (other && other.id !== link?.id) turnTo(other);
  if (state.tab !== tab) show(tab);
};

/** The app is in front again. `cutOff`: meanwhile the phone had stopped it for so long that something was told late. */
window.okHere = cutOff => {
  if (cutOff) { state.cutOff = true; render(); }
  lookAgain();
  return true;
};

$('link-button').onclick = openLink;

/** The Android app asks this when Back is pressed; false lets it leave the app. */
window.okBack = () => {
  if (closeTop() || endEditing() || leaveGame()) return true;
  if (state.tab === 'home') return false;
  show('home');
  return true;
};

// Clocks: running times, the countdown and "in 5 minutes".
setInterval(() => { if (!document.hidden && state.snapshot) render(); }, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) render(); });

/** In a browser, Back would leave the page at once. Here it first closes what is open, as it does in the app. */
function holdBack() {
  const hold = () => { if (!history.state?.held) history.pushState({ held: true }, ''); };
  addEventListener('click', hold, true); // What a page adds before anybody has touched it is skipped by Back.
  addEventListener('popstate', () => { if (window.okBack()) hold(); else history.back(); });
}

void start().then(() => {
  if (!state.here) return;
  // The app opens this address when there is a newer version of it to download.
  if (location.hash === '#app') location.replace(appPage());
  offerApp();
  holdBack();
  if (!link) pair();
});
