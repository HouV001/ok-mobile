import { showTab } from '../actions.js';
import { $, clone, drawIcon, drawSwitch, keyed, text } from '../core/dom.js';
import { list, t } from '../core/i18n.js';
import { addTask, addToPlan, editPlan, editTime, gatherTasks } from '../sheets/plan-editor.js';
import { openTask } from '../sheets/task.js';
import { shownTask } from '../sheets/task-settings.js';
import { choose } from '../parts/sheets.js';
import { command, online, onRender, state, wished } from '../core/store.js';
import { nextRunView, planView, ruleHint, scattered } from '../logic/view-plans.js';
import { taskFor } from '../logic/view.js';

function drawNext() {
  const next = nextRunView({ ...state, now: Date.now() });
  text($('next-title'), next.title);
  text($('next-note'), next.note);
  $('schedule-switch').hidden = !state.snapshot?.schedule;
  if (state.snapshot?.schedule) drawSwitch($('schedule-switch'), wished('schedule', state.snapshot.schedule.on), { waiting: state.wishes.has('schedule'), disabled: !online() });
}
$('schedule-switch').onclick = () => {
  const on = !state.snapshot.schedule.on;
  void command({ cmd: 'setSchedule', on }, ['schedule', on]);
};

const planOf = id => state.snapshot.schedule.plans.find(p => p.id === id);

/** One plan as a card. Also stands on the page of a game that takes part in it. */
export function createPlan({ id }) {
  const el = clone('plan');
  el.querySelector('.knob-button').onclick = () => { const on = !planOf(id).on; void command({ cmd: 'setPlan', plan: id, on }, [`plan:${id}`, on]); };
  el.querySelector('.plan-edit').onclick = () => editPlan(planOf(id));
  el.querySelector('.plan-add').onclick = () => addTask(id);
  el.querySelector('.plan-gather').onclick = () => gatherTasks(id);
  el.querySelector('.plan-run').onclick = async () => { if (await command({ cmd: 'runPlan', plan: id })) showTab('home'); };
  return el;
}

/** The tasks of a plan. Each opens the same sheet as on the 运行 page. */
function drawTasks(ul, plan, tasks) {
  keyed(ul, tasks, x => `${x.n}/${x.id}`, () => clone('plan-task'), (li, task) => {
    text(li.querySelector('strong'), task.title);
    drawIcon(li.querySelector('.icon'), task, task.tone);
    li.querySelector('.line').dataset.tone = task.tone;
    text(li.querySelector('.line'), task.text);
    li.classList.toggle('together', task.together);
    li.querySelector('button').disabled = !state.snapshot.projects.some(p => p.id === task.id);
    li.querySelector('button').onclick = () => openTask(task.id, { plan: plan.id, n: task.n });
  });
}

export function drawPlan(el, plan) {
  const { projects } = state.snapshot, shown = planView(plan, projects), key = `plan:${plan.id}`, on = wished(key, plan.on);
  el.classList.toggle('paused', !on);
  text(el.querySelector('h2'), plan.name);
  const toggle = el.querySelector('.knob-button');
  toggle.setAttribute('aria-label', t`启用计划 ${plan.name}`);
  drawSwitch(toggle, on, { waiting: state.wishes.has(key), disabled: !online() });

  keyed(el.querySelector('.times'), shown.times, t => t.id, () => clone('time-row'), (li, t) => {
    const button = li.querySelector('button');
    text(li.querySelector('strong'), t.at);
    text(li.querySelector('.line'), t.text);
    li.querySelector('em').hidden = t.on;
    li.classList.toggle('off', !t.on);
    button.disabled = !online();
    button.onclick = () => editTime(planOf(plan.id), t.id);
    drawTasks(li.querySelector('ul'), plan, t.tasks);
  });
  drawTasks(el.querySelector(':scope > .plan-tasks'), plan, shown.tasks); // Each time has such a list as well.

  const { names, simple } = scattered(plan, state.snapshot);
  el.querySelector('.plan-scattered').hidden = !names.length;
  if (names.length) text(el.querySelector('.plan-scattered span'), t`${list(names)} 的任务没有挨着，中间会关一次游戏再打开。`);
  el.querySelector('.plan-gather').hidden = !simple;
  el.querySelector('.plan-gather').disabled = !online();
  el.querySelector('.plan-add').hidden = !plan.steps;
  el.querySelector('.plan-add').disabled = el.querySelector('.plan-edit').disabled = !online();
  const run = el.querySelector('.plan-run');
  run.disabled = !plan.canRun || !online() || state.pending.has(`runPlan${plan.id}`);
  run.setAttribute('aria-label', t`立即运行 ${plan.name}`);
}

/** The manual queue is the most likely thing to run every day, so a new plan can start as a copy of it. */
$('new-plan').onclick = () => {
  const queue = state.snapshot.projects.filter(p => p.inQueue);
  if (!queue.length) { editPlan(null); return; }
  void choose({
    title: t`新建计划`, selected: undefined,
    options: [{ key: 'queue', label: t`照着手动队列`, hint: list(queue.map(p => p.title)) }, { key: 'empty', label: t`从空白开始` }],
    pick: from => editPlan(null, from === 'queue' ? queue.map(p => ({ id: p.id, task: taskFor(p) })) : [])
  });
};
$('settings-plan').onclick = () => addToPlan(shownTask().id, shownTask().key);

// ---- How queues and plans start and end ----

const SWITCHES = ['wake', 'keepAwake', 'closeGames', 'removeDone', 'onlyAfterAuto'];
const CHOICES = { startRule: ['自动开始什么', 'startRules'], wakeLead: ['提前多久唤醒', 'wakeLeads'], countdown: ['倒计时多久', 'countdowns'] };

/** A switch for one of the PC's options; the same one can stand on several pages. */
export function drawOption(el, key) {
  const wish = `option:${key}`, on = wished(wish, state.snapshot.options[key]);
  drawSwitch(el, on, { waiting: state.wishes.has(wish), disabled: !online() });
  el.onclick = () => void command({ cmd: 'setOption', key, value: !on }, [wish, !on]);
}

export function choosePower() {
  const { power } = state.snapshot;
  void choose({
    title: t`跑完后做什么？`, note: power.note, options: power.options, selected: power.action,
    pick: action => command({ cmd: 'setPower', action }, ['power', action])
  });
}

function drawOptions() {
  const options = state.snapshot?.options;
  $('plan-options').hidden = !options;
  if (!options) return;
  for (const key of SWITCHES) drawOption($(`option-${key}`), key);
  for (const [key, [title, list]] of Object.entries(CHOICES)) {
    const el = $(`option-${key}`), chosen = wished(`option:${key}`, options[key]);
    text(el.querySelector('strong'), options[list].find(o => o.key === chosen)?.label ?? '');
    el.disabled = !online();
    const all = key === 'startRule' ? options[list].map(o => ({ ...o, hint: ruleHint(o.key) })) : options[list];
    el.onclick = () => void choose({ title: t(title), options: all, selected: chosen, pick: value => command({ cmd: 'setOption', key, value }, [`option:${key}`, value]) });
  }
  const { power } = state.snapshot, action = wished('power', power.action);
  text($('option-power').querySelector('strong'), power.options.find(o => o.key === action)?.label ?? '');
  $('option-power').disabled = !online();
  $('option-power').onclick = choosePower;
  // These only mean something together with the choice above them.
  $('option-wakeLead').hidden = !options.wake;
  $('option-countdown').hidden = $('option-onlyAfterAuto').hidden = action === 'None';
}

onRender(() => {
  if (state.tab !== 'plans') return;
  drawNext();
  $('plan-rule').hidden = !state.snapshot?.schedule?.on; // While it is off, the top of the page says what happens.
  $('new-plan').disabled = !online();
  keyed($('plans'), state.snapshot?.schedule?.plans ?? [], p => p.id, createPlan, drawPlan);
  drawOptions();
});
