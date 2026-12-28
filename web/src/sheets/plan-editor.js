// Putting a plan together: a new one, one that is there already, or just one of its times or tasks.
import { $, clone, drawIcon, drawSwitch, keyed, text } from '../core/dom.js';
import { dragKeys, dragRow } from '../parts/drag.js';
import { list, t } from '../core/i18n.js';
import { addItem, dayLetter, daysText, draftOf, gather, moveItem, neverRun, newDraft, nextTime, planValue, problemOf, putTime, removeItem, setOwn, WEEK, withTask } from '../logic/plan-draft.js';
import { openSettings } from './task-settings.js';
import { offerToTell } from '../pages/settings.js';
import { ask, choose, chooseSeveral } from '../parts/sheets.js';
import { command, online, onLeave, onRender, request, state, toast } from '../core/store.js';
import { weekdayName } from '../logic/time.js';
import { taskText } from '../logic/view-plans.js';
import { planOf, taskFor, taskOf } from '../logic/view.js';
import { createTimeWheels } from '../parts/wheels.js';

const FOLLOW = null; // The key for "as chosen for the manual queue".
let draft = null;
let time = null;       // The time being edited: a copy, so closing the sheet changes nothing.
let itemKey = null;    // The task being edited.
let dragging = false;
const names = new Map(); // "project/key" -> what the project calls that task
const clock = createTimeWheels($('time-at'));

const project = id => state.snapshot?.projects.find(p => p.id === id);
const title = id => project(id)?.title ?? t`已移除的项目`;
const gameOf = id => project(id)?.game ?? null;
/** The PC does not know yet what was picked a moment ago; its name comes from the list it was picked from. */
const nameOf = (id, key) => project(id)?.tasks?.[key] || key === FOLLOW ? taskText(project(id), key) : names.get(`${id}/${key}`) ?? taskText(project(id), key);

/** @param inPlan Whether it may also follow what is chosen for the manual queue. `pick` hears the key and the name. */
export async function pickTask(id, current, inPlan, pick) {
  await choose({
    title: t`${title(id)} 跑什么`, selected: current, pick: key => pick(key, nameOf(id, key)),
    options: request({ cmd: 'getTasks', id }).then(result => {
      if (!result.ok) throw new Error(result.error);
      for (const { key, label } of result.tasks) names.set(`${id}/${key}`, label);
      return inPlan ? [...result.tasks, { key: FOLLOW, label: t`和手动队列一样`, hint: t`现在是 ${project(id)?.task ?? ''}` }] : result.tasks;
    })
  });
}

/** Asks which project, and then for its task when it has several. */
function pickNew(then) {
  void choose({
    title: t`添加哪个项目`, selected: undefined, options: projectOptions(),
    pick: id => project(id).canPickTask ? pickTask(id, undefined, true, key => then(id, key)) : then(id, FOLLOW)
  });
}

const projectOptions = () => state.snapshot.projects.map(p => ({ key: p.id, label: p.title, hint: p.blocked ?? p.subtitle ?? '', project: p }));

// ---- One change to a saved plan, right away ----

const save = (plan, edited, wish = null) => command({ cmd: 'savePlan', plan, value: planValue(edited) }, wish);

/** Changes the nth task of a plan, or takes it out; see withTask. */
export const changeTask = (id, n, change, wish = null) => save(id, withTask(planOf(state.snapshot, id), n, change), wish);

export const addTask = id => pickNew((project, task) => {
  const edited = draftOf(planOf(state.snapshot, id));
  addItem(edited, project, task, gameOf);
  void save(id, edited);
});

/** Puts the tasks of one game next to each other, so that it is opened only once. */
export function gatherTasks(id) {
  const edited = draftOf(planOf(state.snapshot, id));
  gather(edited, gameOf);
  void save(id, edited);
}

/** Puts one task into a plan the user chooses, or into a new one. */
export function addToPlan(id, key) {
  const { plans } = state.snapshot.schedule, places = plans.flatMap(p => p.steps ? { key: p.id, label: p.name, plan: p }
    : draftOf(p).times.map((one, nth) => ({ key: `${p.id}/${nth}`, label: `${p.name} · ${one.at}`, plan: p, nth })));
  const begin = () => { if ($('settings').open) $('settings').close(); editPlan(null, [{ id, task: key }]); };
  if (!places.length) { begin(); return; }
  void choose({
    title: t`加到哪个计划`, selected: undefined, options: [...places, { key: '', label: t`新建计划` }],
    pick: async place => {
      const { plan, nth } = places.find(p => p.key === place) ?? {};
      if (!plan) { begin(); return; }
      const edited = draftOf(plan);
      if (nth === undefined) addItem(edited, id, key, gameOf);
      else edited.times[nth].projects[id] = key;
      if (await save(plan.id, edited)) toast(t`已经加到计划「${plan.name}」。`);
    }
  });
}

// ---- The whole plan ----

/** @param plan A plan of the snapshot, or null for a new one, which then starts with `projects`. */
export function editPlan(plan, projects = []) {
  draft = plan ? draftOf(plan) : newDraft(state.snapshot.schedule.plans, projects);
  text($('editor-title'), plan ? t`编辑计划` : t`新建计划`);
  $('editor-name').value = draft.name;
  $('editor-problem').hidden = true;
  $('plan-editor').showModal();
  $('plan-editor').scrollTop = 0;
  draw();
}

function draw() {
  if (!draft) return;
  if ($('plan-editor').open) drawEditor();
  if ($('time').open) drawTime();
  if ($('item').open) drawItem();
}

function drawEditor() {
  drawSwitch($('editor-on'), draft.on);
  drawSwitch($('editor-skip'), draft.skipDone);
  const left = neverRun(draft);
  text($('editor-skip-tip'), left.length ? t`${list(left.map(title))} 在这个计划里有几个不同的任务。按上面的设置，其中一个跑成功以后，其他的今天就不跑了。` : '');
  $('editor-skip-tip').hidden = !left.length;
  $('editor-same').setAttribute('aria-checked', String(!draft.own));
  $('editor-own').setAttribute('aria-checked', String(draft.own));

  keyed($('editor-times'), [...draft.times].sort((a, b) => a.at.localeCompare(b.at)), t => t.id, () => clone('draft-time'), (li, one) => {
    const names = list(Object.keys(one.projects).map(title));
    text(li.querySelector('strong'), one.at);
    text(li.querySelector('.line'), draft.own ? `${daysText(one.days)} · ${names || t`没有选择项目`}` : daysText(one.days));
    li.querySelector('em').hidden = one.on;
    li.classList.toggle('off', !one.on);
    li.querySelector('button').onclick = () => openTime(one);
  });
  $('editor-no-times').hidden = draft.times.length > 0 || draft.own;

  $('editor-items-part').hidden = draft.own;
  if (!draft.own && !dragging) {
    keyed($('editor-items'), draft.items, i => i.key, createItem, (li, item, n) => {
      text(li.querySelector('strong'), title(item.id));
      text(li.querySelector('.line'), [item.together && t`和上一个同时`, nameOf(item.id, item.task)].filter(Boolean).join(' · '));
      drawIcon(li.querySelector('.icon'), { id: item.id, title: title(item.id) }, '');
      li.classList.toggle('together', item.together);
      const grip = li.querySelector('.grip');
      grip.disabled = draft.items.length < 2;
      grip.setAttribute('aria-label', t`移动 ${title(item.id)}，用上下方向键也可以`);
      grip.onkeydown = dragKeys(step => { moveItem(draft, item.key, n + step); draw(); });
    });
  }
  text($('editor-item-tip'), draft.items.length === 0 ? t`还没有任务。` : draft.items.length > 1 ? t`点任务可以换任务、改设置或移除。按住右边的把手拖动，调整顺序。` : t`点任务可以换任务、改设置或移除。`);
  $('editor-remove').hidden = draft.id === null;
  const saving = state.pending.has(`savePlan${draft.id ?? ''}`);
  $('editor-save').disabled = saving || !online();
  text($('editor-save'), saving ? t`正在保存…` : t`保存计划`);
}

function createItem({ key }) {
  const li = clone('draft-item');
  li.querySelector('.open').onclick = () => { itemKey = key; $('item').showModal(); draw(); };
  li.querySelector('.grip').onpointerdown = event => dragRow(event, li, {
    scroller: $('plan-editor'), began() { dragging = true; }, ended() { dragging = false; }, drop: to => { moveItem(draft, key, to); draw(); }
  });
  return li;
}

$('editor-name').oninput = () => { draft.name = $('editor-name').value; };
$('editor-on').onclick = () => { draft.on = !draft.on; draw(); };
$('editor-skip').onclick = () => { draft.skipDone = !draft.skipDone; draw(); };
$('editor-same').onclick = () => { setOwn(draft, false); draw(); };
$('editor-own').onclick = () => { setOwn(draft, true); draw(); };
$('editor-add-time').onclick = () => openTime(nextTime(draft));
$('editor-add-item').onclick = () => pickNew((id, task) => { addItem(draft, id, task, gameOf); draw(); });

$('editor-save').onclick = async () => {
  const problem = problemOf(draft);
  text($('editor-problem'), problem ?? '');
  $('editor-problem').hidden = !problem;
  if (problem || !await send()) return;
  $('plan-editor').close();
  // A plan with times that nothing starts would be a nasty surprise the next morning.
  if (draft.on && draft.times.some(t => t.on) && !state.snapshot.schedule.on) {
    ask({
      title: t`打开定时运行？`, text: t`计划已保存，但电脑现在的设置是不按计划自动运行，到点不会开始。`, button: t`打开`, keep: t`先不`, harmless: true,
      act: async () => { if (await command({ cmd: 'setSchedule', on: true })) toast(t`到点会自动运行。`); }
    });
  } else {
    toast(t`计划已保存。`);
    if (state.app && draft.on) offerToTell(); // It will start while the phone is somewhere else.
  }
};
const send = () => command({ cmd: 'savePlan', plan: draft.id, value: planValue(draft) });

$('editor-remove').onclick = () => {
  const { id, name } = draft;
  ask({
    title: t`删除计划「${name}」？`, text: t`它的时间和项目安排都会删掉，不能恢复。项目本身不受影响。`, button: t`删除`, keep: t`不删除`,
    act: async () => { if (await command({ cmd: 'removePlan', plan: id })) $('plan-editor').close(); }
  });
};

// ---- One time ----

/** Changes one time of a plan right away, without opening the whole plan. */
export function editTime(plan, id) {
  draft = draftOf(plan);
  openTime(draft.times.find(t => t.id === id));
}

function openTime(from) {
  time = { ...from, days: from.days ? [...from.days] : null, projects: { ...from.projects } };
  text($('time-title'), draft.name.trim() || t`时间`);
  $('time').showModal();
  clock.value = time.at;
  draw();
}

function drawTime() {
  const direct = !$('plan-editor').open;
  keyed($('time-days'), WEEK, day => day, day => {
    const button = document.createElement('button');
    button.type = 'button';
    button.setAttribute('role', 'checkbox');
    button.onclick = () => {
      const chosen = new Set(time.days ?? WEEK);
      if (!chosen.delete(day)) chosen.add(day);
      if (!chosen.size) { toast(t`至少选一天。不想运行的话，可以关掉这个时间。`); return; }
      time.days = chosen.size === 7 ? null : [...chosen];
      draw();
    };
    return button;
  }, (button, day) => {
    text(button, dayLetter(day));
    button.setAttribute('aria-label', weekdayName(day));
    button.setAttribute('aria-checked', String(!time.days || time.days.includes(day)));
  });

  const ids = Object.keys(time.projects);
  $('time-projects').hidden = !draft.own;
  text($('time-projects').querySelector('strong'), list(ids.map(title)) || t`请选择`);
  keyed($('time-tasks'), draft.own ? ids.filter(id => project(id)?.canPickTask) : [], id => id, () => clone('time-task'), (row, id) => {
    text(row.querySelector('span'), t`${title(id)} 跑什么`);
    text(row.querySelector('strong'), nameOf(id, time.projects[id]));
    row.onclick = () => void pickTask(id, time.projects[id], true, key => { time.projects[id] = key; draw(); });
  });
  drawSwitch($('time-on'), time.on);
  $('time-remove').hidden = draft.times.length < 2 && direct || !draft.times.some(t => t.id === time.id);
}

$('time-on').onclick = () => { time.on = !time.on; draw(); };
$('time-projects').onclick = () => chooseSeveral({
  title: t`${clock.value} 运行哪些`, note: t`选了多个时，它们会同时开始。`, options: projectOptions(), selected: Object.keys(time.projects),
  done: ids => { time.projects = Object.fromEntries(ids.map(id => [id, id in time.projects ? time.projects[id] : taskFor(project(id))])); draw(); }
});
$('time-save').onclick = () => {
  time.at = clock.value;
  putTime(draft, time);
  finishTime();
};
$('time-remove').onclick = () => { draft.times = draft.times.filter(t => t.id !== time.id); finishTime(); };

function finishTime() {
  const direct = !$('plan-editor').open;
  $('time').close();
  if (direct) void send();
  else draw();
}

// ---- One project in the list ----

const item = () => draft.items.find(i => i.key === itemKey);

function drawItem() {
  const it = item();
  if (!it) { $('item').close(); return; }
  text($('item-title'), title(it.id));
  text($('item-task').querySelector('strong'), nameOf(it.id, it.task));
  $('item-task').disabled = !project(it.id)?.canPickTask || !online();
  $('item-settings').disabled = !project(it.id) || !online();
  $('item-together').hidden = draft.items[0] === it;
  drawSwitch($('item-together'), it.together);
}
$('item-task').onclick = () => { const it = item(); void pickTask(it.id, it.task, true, key => { it.task = key; draw(); }); };
$('item-settings').onclick = () => { const it = item(); openSettings(it.id, taskOf(project(it.id), it.task).key); };
$('item-together').onclick = () => { const it = item(); it.together = !it.together; draw(); };
$('item-remove').onclick = () => { removeItem(draft, itemKey); $('item').close(); draw(); };

onRender(draw);
onLeave(() => {
  names.clear();
  for (const id of ['item', 'time', 'plan-editor']) if ($(id).open) $(id).close();
});
