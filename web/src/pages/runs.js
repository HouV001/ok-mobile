import { $, clone, drawIcon, keyed, text } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { loadRunPicture, view } from '../parts/pictures.js';
import { online, onLeave, onRender, render, request, state, toast } from '../core/store.js';
import { dayName, duration } from '../logic/time.js';
import { isActive, reasonOf, timedPlan } from '../logic/view.js';
import { ITEM, runsView, runView } from '../logic/view-plans.js';

const JUST_ENDED = 30 * 60000;
let runs = null, loadedRev = null, asking = false;
let watched = false; // Something has been running since the last result was told.
let label;           // Of the run that is going on; undefined before anything has been heard from the PC.

/** Asks for the list of runs when it has changed. Until it is here, the page says so. */
export async function loadRuns() {
  const { runsRev } = state.snapshot;
  if (asking || loadedRev === runsRev) return;
  asking = true;
  try {
    const result = await request({ cmd: 'getRuns' });
    if (result.ok) {
      const known = runs && new Set(runs.map(r => r.id)), [newest] = result.runs;
      runs = result.runs;
      loadedRev = runsRev;
      if (watched && known && newest && !known.has(newest.id)) { watched = false; tell(newest); }
    }
  } catch { /* Asked again with the next change. */ }
  asking = false;
  render();
}

/** Whoever has the app open gets no notification, so the page has to say it. The 运行 page shows these things at its top. */
function say(message) { if (state.tab !== 'home' || scrollY >= 200 || document.querySelector('dialog[open]')) toast(message, 7000); }

const tell = run => { const v = runView(run); say(t`${v.title}：${v.text}`); };

const running = ({ queue, projects }) => queue.state !== 'idle' || projects.some(isActive);

/** The last run, as long as it is news; null while something runs again. */
export function justEnded() {
  const run = runs?.[0];
  return run && state.snapshot && !running(state.snapshot) && Date.now() + state.offset - Date.parse(run.endedAt) < JUST_ENDED ? run : null;
}

/** The latest runs in which one of these projects took part. */
export const runsOf = (ids, most) => (runs ?? []).filter(run => run.items.some(i => ids.includes(i.id))).slice(0, most);

export const createRun = () => clone('run-row');
/** @param ids Only what became of these projects is told, when they are given. */
export function drawRun(li, run, ids = null) {
  const own = ids && run.items.filter(i => ids.includes(i.id));
  const v = runView(own ? { ...run, items: own, queue: false, outcome: own.length === 1 ? own[0].status : run.outcome } : run);
  li.querySelector('.mark').dataset.tone = v.tone;
  text(li.querySelector('strong'), own ? `${dayName(run.day, state.snapshot.today)} · ${v.title}` : v.title);
  const line = li.querySelector('.line');
  line.dataset.tone = v.tone;
  text(line, own?.length === 1 && own[0].error ? reasonOf(own[0].error) : v.text);
  text(li.querySelector('b'), v.time);
  text(li.querySelector('small'), v.took);
  li.querySelector('button').onclick = () => showRun(run);
}

function drawRuns() {
  const today = state.snapshot?.today;
  if (!today || !runs) {
    text($('runs-title'), state.status === 'offline' ? t`连不上电脑` : t`正在读取记录`);
    $('week').hidden = $('days').hidden = true;
    text($('runs-note'), '');
    return;
  }
  $('week').hidden = $('days').hidden = false;
  const shown = runsView(runs, today);
  text($('runs-title'), shown.title);
  text($('runs-note'), shown.note);
  keyed($('week'), shown.week, d => d.day, () => { const li = document.createElement('li'); li.append(document.createElement('i'), document.createElement('span')); return li; }, (li, d) => {
    li.dataset.tone = d.tone;
    text(li.querySelector('span'), d.label.replace(/^[周週]/, ''));
    li.setAttribute('aria-label', t`${d.label}：${{ good: t`顺利完成`, bad: t`有失败`, plain: t`中途停止`, none: t`没有运行` }[d.tone]}`);
  });
  keyed($('days'), shown.days, d => d.day, () => { const s = document.createElement('section'); s.append(document.createElement('h2'), document.createElement('ul')); return s; }, (section, d) => {
    text(section.querySelector('h2'), d.label);
    keyed(section.querySelector('ul'), d.runs, r => r.id, createRun, (li, run) => drawRun(li, run));
  });
}

function showRun(run) {
  const v = runView(run);
  text($('run-title'), v.title);
  text($('run-when'), t`${dayName(run.day, state.snapshot.today)} ${v.time} 开始，用时 ${v.took}`);
  keyed($('run-items'), run.items.map((item, i) => ({ ...item, i })), item => `${run.id}/${item.i}`, () => clone('run-item'), (li, item) => {
    const { tone, text: status } = ITEM[item.status];
    text(li.querySelector('strong'), item.task ? t`${item.title}：${item.task}` : item.title);
    drawIcon(li.querySelector('.icon'), item, tone);
    const line = li.querySelector('.line');
    line.dataset.tone = tone;
    text(line, item.error ? reasonOf(item.error) : (item.status === 'Cancelled' ? status : t`${status}，用时 ${duration(item.startedAt, item.endedAt)}`));
    const thumb = li.querySelector('.thumb');
    thumb.hidden = !item.hasPicture;
    thumb.setAttribute('aria-label', t`放大 ${item.title} 最后的画面`);
    if (item.hasPicture) void loadRunPicture(run.id, item.i).then(picture => {
      if (!picture) { thumb.hidden = true; return; }
      thumb.querySelector('img').src = picture.src;
      thumb.onclick = () => view(item.title, () => picture);
    });
  });
  $('run').showModal();
  $('run').scrollTop = 0;
}

onRender(() => {
  if (online()) {
    const { queue } = state.snapshot, before = label, plan = timedPlan(queue);
    label = queue.label;
    if (plan && before !== undefined && before !== label) say(t`计划「${plan}」开始了。`);
    if (running(state.snapshot)) watched = true;
  }
  if (online() && (watched || ['home', 'runs'].includes(state.tab))) void loadRuns();
  if (state.tab === 'runs') drawRuns();
});

onLeave(() => { runs = null; loadedRev = null; watched = false; label = undefined; });
