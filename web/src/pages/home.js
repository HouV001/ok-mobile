// The 运行 page: what is going on, and one list of tasks to run, the manual queue or a plan.
import { askToClose, askToStop, runProject } from '../actions.js';
import { $, clone, data, drawIcon, drawSwitch, keyed, text } from '../core/dom.js';
import { dragKeys, dragRow } from '../parts/drag.js';
import { t } from '../core/i18n.js';
import { pair } from '../sheets/pcs.js';
import { drawScreen, loadScreen, viewScreen } from '../parts/pictures.js';
import { editPlan } from '../sheets/plan-editor.js';
import { choosePower } from './plans.js';
import { openTask } from '../sheets/task.js';
import { createRun, drawRun, justEnded } from './runs.js';
import { command, link, online, onLeave, onRender, render, state, wished } from '../core/store.js';
import { elapsed } from '../logic/time.js';
import { gameOf, leftOpen } from '../logic/view-games.js';
import { canChange, firstList, heroView, itemsOf, landing, planOf, runOf, taskFor, taskLine } from '../logic/view.js';

let editing = false;
let dragging = null;
let inView; // The list whose name has been brought into view, when there are many of them.
let list; // What stands on this page: the id of a plan, null for the manual queue, undefined while nothing is known.

export function endEditing() { const was = editing; editing = false; if (was) render(); return was; }

// ---- Top ----

function drawHero() {
  const view = heroView({ ...state, now: Date.now(), list: list ?? null });
  data($('hero'), 'mode', view.mode);
  text($('title'), view.title);
  text($('note'), view.note);
  $('say').setAttribute('aria-live', view.mode === 'countdown' || view.focus?.step ? 'off' : 'polite'); // Not a new sentence every second.

  // Emulator projects have no pictures: keep the tiger rather than an empty screen.
  const pictured = view.focus?.hasScreen ? view.focus : null;
  data($('hero'), 'picture', pictured ? 'yes' : 'no');
  $('mascot').hidden = !!pictured;
  $('hero-picture').hidden = !pictured;
  if (pictured) {
    drawScreen($('hero-picture'), pictured);
    void loadScreen(pictured);
    $('hero-picture').onclick = () => viewScreen(pictured.id);
  }

  $('steps').hidden = view.steps.length < 2;
  keyed($('steps'), view.steps, s => s.id, () => document.createElement('i'), (el, s) => data(el, 'tone', s.tone));

  const button = $('action'), { action, close } = view;
  $('actions').hidden = !action;
  if (action) {
    text(button, action.label);
    button.disabled = action.disabled;
    data(button, 'kind', action.kind);
    button.onclick = () => {
      if (action.kind === 'connect') pair(state.pcs.find(pc => pc.id === link?.id));
      else if (action.kind === 'retry') link.open();
      else if (action.kind === 'cancel') void command({ cmd: 'cancelPower' });
      else if (action.kind === 'stop') askToStop(action.id ?? null);
      else void command(action.plan ? { cmd: 'runPlan', plan: action.plan } : { cmd: 'startQueue' });
    };
  }
  // The task and its game are two things: each has a button of its own.
  $('action-close').hidden = !close;
  if (close) {
    text($('action-close'), close.label);
    $('action-close').disabled = close.disabled;
    $('action-close').onclick = () => askToClose(gameOf(state.snapshot, close.game));
  }

  // A game nobody plays any more is in the way of the next one, so it can be closed right here.
  const open = online() && ['idle', 'live'].includes(view.mode) ? leftOpen(state.snapshot) : [];
  $('left-open').hidden = !open.length;
  keyed($('left-open'), open, g => g.id, () => clone('open-game'), (li, game) => {
    const closing = game.state === 'closing', button = li.querySelector('button');
    text(li.querySelector('span'), closing ? t`正在关闭 ${game.name}…` : game.problem ? `${game.name} ${game.problem}` : t`${game.name} 还开着`);
    button.hidden = closing;
    button.onclick = () => askToClose(game);
  });

  $('try-demo').hidden = view.mode !== 'new';
  const power = state.snapshot?.power;
  $('after').hidden = !power || !['idle', 'live'].includes(view.mode);
  if (power) {
    const key = wished('power', power.action);
    const label = power.options.find(o => o.key === key)?.label ?? '';
    text($('after-text'), key !== 'None' && power.note ? t`${label}（只在定时运行后）` : label);
  }
}

$('after').onclick = choosePower;

// ---- Which list ----

/** A run brings its own list to the page, and it stays there when the run is over. */
function followRun(snapshot, run) {
  if (run) list = run.name ? run.plan ?? list : null;
  else if (list === undefined || list && !planOf(snapshot, list)) list = firstList(snapshot);
}

function drawChoice(plans, run) {
  const lists = run || !plans.length ? [] : [{ id: null, name: t`手动队列` }, ...plans];
  $('lists').hidden = !lists.length;
  keyed($('lists'), lists, l => l.id, ({ id }) => {
    const chip = clone('chip');
    chip.onclick = () => { editing = false; list = id; render(); };
    return chip;
  }, (chip, l) => { text(chip, l.name); chip.setAttribute('aria-checked', String(l.id === (list ?? null))); });
  const chosen = lists.length ? list ?? null : undefined, row = $('lists');
  if (chosen !== inView && chosen !== undefined) { const chip = row.querySelector('[aria-checked="true"]'); row.scrollLeft = chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2; }
  inView = chosen;
}

// ---- Rows ----

function createRow({ id }) {
  const li = clone('row');
  li.querySelector('.knob-button').onclick = () => setInQueue(id);
  const grip = li.querySelector('.grip');
  grip.onpointerdown = event => {
    if (dragging) return;
    const ids = group(li).map(p => p.id);
    dragRow(event, li, { began() { dragging = id; }, ended() { dragging = null; }, drop: to => move(ids, id, to) });
  };
  grip.onkeydown = dragKeys(step => { const ids = group(li).map(p => p.id); move(ids, id, ids.indexOf(id) + step); });
  return li;
}

const setInQueue = id => {
  const { inQueue } = state.snapshot.projects.find(p => p.id === id);
  void command({ cmd: 'setInQueue', id, on: !inQueue }, [`queue:${id}`, !inQueue]);
};

/** The projects in the queue or outside it, in the order just dragged to while the PC has yet to confirm it. */
function listed(inQueue) {
  const projects = (state.snapshot?.projects ?? []).filter(p => p.inQueue === inQueue);
  const order = wished(`order:${inQueue}`, null);
  return order ? [...projects].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id)) : projects;
}
const group = li => listed(li.closest('section').id === 'queued');

/** Every row is a project with the task it runs there. `place` finds it again when it is tapped. */
function rowsOf(run, plan) {
  if (run?.name) return run.items.map((item, n) => ({ row: `run/${n}/${item.id}`, id: item.id, key: item.key, step: item.state, place: { key: item.key ?? undefined } }));
  if (plan) return itemsOf(state.snapshot, plan).map(item => ({ row: `${plan.id}/${item.n}/${item.id}`, id: item.id, key: item.task, place: { plan: plan.id, n: item.n }, before: item.at ?? (item.together && t`和上一个同时`) }));
  return listed(true).map(({ id }) => ({ row: id, id, key: null, step: run?.items.find(i => i.id === id)?.state }));
}

function drawRows(section, rows, own) {
  const { projects } = state.snapshot;
  section.querySelector('ul').classList.toggle('editing', editing);
  keyed(section.querySelector('ul'), rows.filter(r => projects.some(p => p.id === r.id)), r => r.row, createRow, (li, { id, key, step, place, before }) => {
    const project = projects.find(p => p.id === id), line = taskLine(project, key, step), el = li.querySelector('.line');
    text(li.querySelector('strong'), project.title);
    drawIcon(li.querySelector('.icon'), project, line.tone);
    data(el, 'tone', line.tone);
    text(el, [before, line.tone === 'live' && project.startedAt && online() ? `${line.text} ${elapsed(project.startedAt, Date.now(), state.offset)}` : line.text].filter(Boolean).join(' · '));
    li.querySelector('.open').disabled = editing;
    li.querySelector('.open').onclick = () => openTask(id, place);

    const go = li.querySelector('.go');
    go.hidden = editing || !project.canRun || !online();
    go.disabled = state.pending.has(`runProject:${id}`);
    go.setAttribute('aria-label', t`运行 ${project.title}`);
    go.onclick = () => runProject(id, own || key === null ? undefined : key);

    const toggle = li.querySelector('.knob-button'), wish = `queue:${id}`;
    toggle.hidden = !editing;
    toggle.setAttribute('aria-label', t`${project.title} 加入手动队列`);
    drawSwitch(toggle, wished(wish, project.inQueue), { waiting: state.wishes.has(wish), disabled: !project.canEdit || !online() });

    const grip = li.querySelector('.grip');
    grip.hidden = !editing;
    grip.disabled = rows.length < 2 || !online();
    grip.setAttribute('aria-label', t`移动 ${project.title}，用上下方向键也可以`);
  });
}

function move(ids, id, to) {
  if (to < 0 || to >= ids.length || ids.indexOf(id) === to) return;
  const before = landing(ids, id, to);
  const order = ids.filter(x => x !== id);
  order.splice(to, 0, id);
  const { inQueue } = state.snapshot.projects.find(p => p.id === id);
  void command({ cmd: 'moveProject', id, before }, [`order:${inQueue}`, order]);
}

function drawLists() {
  const { snapshot } = state;
  for (const id of ['queued', 'others']) $(id).hidden = !snapshot;
  if (!snapshot) { $('lists').hidden = true; return; }
  const run = runOf(snapshot), plan = run?.name ? null : planOf(snapshot, list ?? null), queue = !run?.name && !plan;
  if (editing && (!online() || !queue)) editing = false;
  drawChoice(snapshot.schedule?.plans ?? [], run);

  const rows = rowsOf(run, plan), others = queue ? listed(false) : [];
  // With the lists side by side, the chosen one has its name right above.
  text($('queued').querySelector('h2'), run?.name ? `${t`计划「${run.name}」`} · ${rows.length}` : $('lists').hidden ? `${t`手动队列`} · ${rows.length}` : t`${rows.length} 个任务`);
  drawRows($('queued'), rows, queue);
  $('others').hidden = !others.length;
  text($('others').querySelector('h2'), `${t`其他项目`} · ${others.length}`);
  drawRows($('others'), others.map(({ id }) => ({ row: id, id, key: null })), true);

  $('edit').hidden = !plan && !(queue && snapshot.projects.some(canChange));
  $('edit').disabled = !online();
  text($('edit'), editing ? t`完成` : t`编辑`);
  $('edit').onclick = () => { if (plan) editPlan(plan); else { editing = !editing; render(); } };
  const tip = editing ? t`开关决定项目是否加入手动队列。按住右边的把手拖动，可以调整顺序。` : rows.length || queue ? '' : t`这个计划里还没有任务。`; // The top of the page says what to do about an empty queue.
  text($('list-tip'), tip);
  $('list-tip').hidden = !tip;
  $('queue-plan').hidden = !queue || !!run || editing || !rows.length || !snapshot.schedule;
  $('queue-plan').disabled = !online();
}
$('queue-plan').onclick = () => editPlan(null, listed(true).map(p => ({ id: p.id, task: taskFor(p) })));

onRender(() => {
  const { snapshot } = state;
  if (snapshot && online()) followRun(snapshot, runOf(snapshot));
  drawHero();
  if (!dragging) drawLists();
  const ended = justEnded();
  $('last').hidden = !ended;
  keyed($('last'), ended ? [ended] : [], r => r.id, createRun, (li, run) => drawRun(li, run));
});
onLeave(() => { list = undefined; });
