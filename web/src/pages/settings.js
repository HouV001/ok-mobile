// The 设置 page: the paired PCs, and what the app itself should be like.
import { createDemoPc } from '../demo/demo-pc.js';
import { $, drawSwitch, text } from '../core/dom.js';
import { currentLanguage, LANGUAGES, t } from '../core/i18n.js';
import { ask as askApp } from '../pc/link.js';
import { drawPcs, lookAround, openPc, pair, pickPc } from '../sheets/pcs.js';
import { prefs, setPref, systemLanguage, THEMES } from '../core/prefs.js';
import { openNotices } from '../sheets/notices.js';
import { ask, choose } from '../parts/sheets.js';
import { command, currentName, link, online, onRender, render, state, toast, use } from '../core/store.js';
import { isNewer } from '../logic/view.js';

const THEME_NAMES = { system: '跟随系统', light: '浅色', dark: '深色' };
const FOLLOW_WINDOWS = 'System'; // The PC's own word for it.
let open = false;

/** A newer version of the app is waiting on the PC. */
export const updateWaiting = () => !!state.app && isNewer(state.snapshot?.pc.app, state.app.version);

async function change(key, value) {
  const saving = setPref(key, value);
  render();
  const problem = await saving;
  if (problem) toast(problem);
  render();
  if (key === 'notify' && value && !problem) await openNotices(); // Many phones hold them back until the user allows more.
}

/** Once, right after something was started from this phone: that is when somebody wants to know how it ends. */
export function offerToTell() {
  if (prefs.asked || prefs.notify || document.querySelector('dialog[open]')) return;
  void setPref('asked', true);
  ask({
    title: t`要通知你吗？`, text: t`离开 App 以后，计划到点开始、任务跑完，都会告诉你。以后可以在「设置」里改。`, button: t`通知我`, keep: t`不用`, harmless: true,
    act: () => void change('notify', true)
  });
}

$('setup-add').onclick = () => pair();
$('setup-demo').onclick = () => { use(createDemoPc()); document.querySelector('.tabs [data-tab="home"]').click(); };

$('setup-language').onclick = () => void choose({
  title: t`语言`, selected: prefs.language,
  options: [{ key: 'system', label: state.here ? t`跟随电脑` : t`跟随系统`, hint: LANGUAGES[systemLanguage()] }, ...Object.entries(LANGUAGES).map(([key, label]) => ({ key, label }))],
  pick: async key => {
    await change('language', key);
    const next = currentLanguage(), pc = state.snapshot?.pc;
    if (link?.demo) use(createDemoPc()); // It made up its words when it started.
    else if (online() && pc?.speaks && pc.speaks !== next) ask({
      title: t`电脑也换成 ${LANGUAGES[next]}？`, text: t`任务名和运行状态是电脑发来的，电脑也换了语言，它们才会一起变。电脑上 OK-Manager 的窗口也会变。`,
      button: t`一起换`, keep: t`只换手机`, harmless: true, act: () => void command({ cmd: 'setLanguage', key: next })
    });
  }
});

$('setup-theme').onclick = () => void choose({
  title: t`外观`, selected: prefs.theme, options: THEMES.map(key => ({ key, label: t(THEME_NAMES[key]) })), pick: key => change('theme', key)
});

for (const key of ['notify', 'awake', 'sparing']) $(`setup-${key}`).onclick = () => void change(key, !prefs[key]);

// Many phones stop an app soon after the user has left it, whatever it is doing. Only the user can allow it to go on.
$('setup-notices').onclick = () => void openNotices();
const understood = () => { state.cutOff = false; render(); };
$('cut-off-ok').onclick = understood;
$('cut-off-open').onclick = () => { understood(); void openNotices(); };

$('setup-pc-language').onclick = () => void choose({
  title: t`OK-Manager 的语言`, selected: state.snapshot.pc.language,
  options: [{ key: FOLLOW_WINDOWS, label: t`跟随 Windows` }, ...Object.entries(LANGUAGES).map(([key, label]) => ({ key, label }))],
  pick: key => command({ cmd: 'setLanguage', key })
});

$('setup-version').onclick = () => ask({
  title: t`更新 OK-Mobile？`, text: t`会用浏览器打开电脑上的下载页面。下载后直接安装，配对和设置都会保留。`, button: t`去下载`, keep: t`先不`, harmless: true,
  act: () => void askApp('open', { pc: link.id }).then(reply => { if (!reply.ok) toast(reply.error); }, () => {})
});
// Whoever uses the program over a network has a right to its source code; the licence asks for a way there.
const SOURCE = 'https://github.com/HouV001/ok-mobile';
$('setup-source').onclick = () => {
  if (!state.app) window.open(SOURCE, '_blank', 'noopener');
  else void askApp('source').then(reply => { if (!reply.ok) toast(reply.error); }, () => {});
};
$('setup-help').onclick = () => { $('help').showModal(); $('help').scrollTop = 0; };

function note() {
  if (!link) return t`还没有连接电脑。`;
  if (link.demo) return t`现在看到的是一台模拟电脑。`;
  const name = currentName();
  return { online: t`已连接 ${name}。`, connecting: t`正在连接 ${name}…`, offline: t`连不上 ${name}。` }[state.status];
}

onRender(() => {
  $('cut-off').hidden = !state.cutOff || !prefs.notify;
  if (state.tab !== 'setup') { open = false; return; }
  if (!open) { open = true; lookAround(); }
  text($('setup-note'), note());
  drawPcs($('setup-pcs'), pickPc, openPc);
  $('setup-no-pc').hidden = !!link || state.pcs.length > 0;
  $('setup-add').hidden = !state.canConnect;
  $('setup-demo').hidden = !!link?.demo;

  text($('setup-language').querySelector('strong'), prefs.language !== 'system' ? LANGUAGES[prefs.language] : state.here ? t`跟随电脑` : t`跟随系统`);
  text($('setup-theme').querySelector('strong'), t(THEME_NAMES[prefs.theme]));
  // These need the Android app around the page.
  for (const key of ['notify', 'awake', 'sparing']) { $(`setup-${key}`).hidden = !state.app; drawSwitch($(`setup-${key}`), prefs[key]); }
  $('setup-notices').hidden = !state.app || !prefs.notify;

  const pc = online() ? state.snapshot.pc : null;
  $('setup-pc').hidden = !pc?.version;
  if (pc?.version) {
    text($('setup-pc-version'), pc.version);
    $('setup-pc-language').hidden = !pc.language;
    text($('setup-pc-language').querySelector('strong'), pc.language === FOLLOW_WINDOWS ? t`跟随 Windows` : LANGUAGES[pc.language] ?? '');
  }

  const version = $('setup-version'), waiting = updateWaiting();
  version.hidden = !state.app && !(state.here && pc?.app);
  version.disabled = !waiting;
  version.classList.toggle('news', waiting);
  text(version.querySelector('strong'), waiting ? t`${state.app.version}，有新版本 ${state.snapshot.pc.app}` : (state.app ? state.app.version : pc?.app) ?? '');
});
