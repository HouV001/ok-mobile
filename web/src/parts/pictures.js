import { $, text } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { ask } from '../pc/link.js';
import { prefs } from '../core/prefs.js';
import { online, onLeave, onRender, render, request, state } from '../core/store.js';
import { clockTime } from '../logic/time.js';
import { isActive, isPicture } from '../logic/view.js';

const screens = new Map(); // project id -> { at, src }, the latest only
const asked = new Map();   // project id -> the screenAt already asked for, so one picture is fetched once
const kept = new Map();    // "run/item" -> { at, src }
const held = new Set();    // Projects whose pictures wait for a tap, because the phone is on mobile data.
let viewing = null;        // { title, picture() } while the viewer is open
let network = { at: 0, metered: false };

async function onMobileData() {
  if (Date.now() - network.at > 15000) {
    network.at = Date.now();
    network.metered = !!(await ask('network').catch(() => null))?.metered;
  }
  return network.metered;
}

/** @param wanted The user asked for it; without that, pictures may have to wait on mobile data. */
export async function loadScreen(project, wanted = false) {
  if (!project?.screenAt || document.hidden || !online() || asked.get(project.id) === project.screenAt) return;
  if (!wanted && prefs.sparing && state.app && await onMobileData()) {
    if (!held.has(project.id)) { held.add(project.id); render(); }
    return;
  }
  held.delete(project.id);
  asked.set(project.id, project.screenAt);
  try {
    const result = await request({ cmd: 'getScreen', id: project.id });
    if (result.ok && isPicture(result.image)) { screens.set(project.id, { at: result.at, src: result.image }); render(); }
  } catch { /* The next picture is only seconds away. */ }
}

export async function loadRunPicture(run, item) {
  const key = `${run}/${item}`;
  if (!kept.has(key)) {
    const result = await request({ cmd: 'getRunPicture', run, item }).catch(() => ({ ok: false }));
    if (!result.ok || !isPicture(result.image)) return null;
    if (kept.size > 40) kept.delete(kept.keys().next().value);
    kept.set(key, { at: result.at, src: result.image });
  }
  return kept.get(key);
}

export function drawScreen(el, project) {
  const latest = screens.get(project.id);
  const img = el.querySelector('img');
  // A picture from an earlier run must not pass for the current one.
  const current = latest && !(project.startedAt && Date.parse(latest.at) < Date.parse(project.startedAt)) ? latest : null;
  img.hidden = !current;
  if (current && img.dataset.shows !== `${project.id} ${current.at}`) {
    img.dataset.shows = `${project.id} ${current.at}`;
    img.src = current.src;
  }
  const waits = !current && held.has(project.id);
  text(el.querySelector('.empty'), current ? '' : waits ? t`正在用流量，点一下加载画面` : t`等待第一张画面…`);
  text(el.querySelector('time'), current ? clockTime(current.at) : '');
  el.disabled = !current && !waits;
  el.setAttribute('aria-label', current ? t`放大 ${project.title} 的画面` : waits ? t`加载 ${project.title} 的画面` : t`${project.title} 还没有画面`);
}

export function viewScreen(id) {
  const find = () => state.snapshot?.projects.find(p => p.id === id);
  if (!screens.has(id)) { void loadScreen(find(), true); return; }
  view(find().title, () => {
    const project = find();
    if (project && isActive(project)) void loadScreen(project, true);
    return screens.get(id);
  });
}

export function view(title, picture) {
  viewing = { title, picture };
  $('viewer').querySelector('.pan').classList.remove('big');
  $('viewer').showModal();
  drawViewer();
}

function drawViewer() {
  if (!$('viewer').open) return;
  const picture = viewing.picture();
  if (!picture) { $('viewer').close(); return; }
  const img = $('viewer').querySelector('img');
  if (img.src !== picture.src) img.src = picture.src;
  text($('viewer-text'), `${viewing.title} · ${clockTime(picture.at)}`);
}

onLeave(() => { screens.clear(); asked.clear(); kept.clear(); held.clear(); });

$('viewer').querySelector('.pan').onclick = event => {
  const pan = event.currentTarget;
  if (pan.classList.toggle('big')) pan.scrollLeft = (pan.scrollWidth - pan.clientWidth) / 2;
};
onRender(drawViewer);
