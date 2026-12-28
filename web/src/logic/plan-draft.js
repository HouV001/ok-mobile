// A plan while it is being put together on the phone. It goes to the PC as a whole when it is saved.
import { list, t } from '../core/i18n.js';

const DAYS = ['日', '一', '二', '三', '四', '五', '六'];
export const WEEK = [1, 2, 3, 4, 5, 6, 0]; // Monday first; 0 is Sunday, as on the PC.
export const dayLetter = day => t(DAYS[day]);

export function daysText(days) {
  if (!days || days.length === 7) return t`每天`;
  const chosen = WEEK.filter(d => days.includes(d)), all = chosen.join();
  if (all === '1,2,3,4,5') return t`工作日`;
  if (all === '6,0') return t`周末`;
  return t`周${list(chosen.map(dayLetter))}`;
}

let next = 0;
const key = () => `new${++next}`;

const sorted = times => [...times].sort((a, b) => a.at.localeCompare(b.at));

/**
 * Everything a plan runs, in its order. `task` is null when the plan follows what is chosen for the manual queue. A plan
 * with other projects at each time also says at which one, counted from the earliest. The place in this list is how the
 * phone names a task of a plan: neither has an id of its own.
 */
export const tasksOf = plan => plan.steps
  ? plan.stepTasks.flatMap(step => Object.entries(step).map(([id, task], i) => ({ id, task, together: i > 0 })))
  : sorted(plan.times).flatMap((time, nth) => Object.entries(time.tasks ?? {}).map(([id, task]) => ({ id, task, together: false, time: nth, at: time.at, on: time.on })));

/** The plan with one of its tasks changed; `change` gets the task, and false for it takes the task out of the plan. */
export function withTask(plan, n, change) {
  const draft = draftOf(plan), { id, time } = tasksOf(plan)[n];
  if (plan.steps) {
    const item = draft.items[n];
    if (change(item) === false) removeItem(draft, item.key);
  } else {
    const { projects } = draft.times[time], item = { id, task: projects[id] };
    if (change(item) === false) delete projects[id];
    else projects[id] = item.task;
  }
  return draft;
}

/** @param plan A plan of the snapshot. */
export function draftOf(plan) {
  const own = plan.steps === null;
  return {
    id: plan.id, name: plan.name, on: plan.on, own, skipDone: plan.skipDone,
    times: sorted(plan.times).map(t => ({ id: t.id, at: t.at, on: t.on, days: t.days ?? null, projects: { ...(t.tasks ?? {}) } })),
    // One list instead of steps within steps: a project runs together with the one above it, or after it. The same project
    // may come up again later with another task.
    items: (plan.stepTasks ?? []).flatMap(step => Object.entries(step).map(([id, task], i) => ({ key: key(), id, task, together: i > 0 })))
  };
}

export function newDraft(plans, projects = []) {
  let n = plans.length + 1;
  while (plans.some(p => p.name === t`计划 ${n}`)) n++;
  return {
    id: null, name: t`计划 ${n}`, on: true, own: false, skipDone: false,
    times: [{ id: key(), at: '08:00', on: true, days: null, projects: {} }],
    items: projects.map(({ id, task = null }) => ({ key: key(), id, task, together: false }))
  };
}

/** One more time to offer, an hour after the last one. It belongs to the plan once it is confirmed. */
export function nextTime(draft) {
  const last = draft.times.map(t => t.at).sort().pop() ?? '07:00';
  return { id: key(), at: `${String((Number(last.slice(0, 2)) + 1) % 24).padStart(2, '0')}:${last.slice(3)}`, on: true, days: null, projects: {} };
}

/** Puts a time into the plan, or takes over what has been changed about it. */
export function putTime(draft, time) {
  const known = draft.times.find(t => t.id === time.id);
  if (known) Object.assign(known, time);
  else draft.times.push(time);
}

/** Changing between the two kinds of plan keeps the projects already chosen. */
export function setOwn(draft, own) {
  if (draft.own === own) return;
  draft.own = own;
  if (own) {
    for (const time of draft.times) if (!Object.keys(time.projects).length) time.projects = Object.fromEntries([...draft.items].reverse().map(i => [i.id, i.task]));
  } else if (!draft.items.length) {
    const all = Object.assign({}, ...draft.times.map(t => t.projects));
    draft.items = Object.entries(all).map(([id, task]) => ({ key: key(), id, task, together: false }));
  }
}

/** A new task goes behind the last one of the same game, which then does not have to be closed and opened again for it. */
export function addItem(draft, id, task = null, gameOf = () => null) {
  const game = gameOf(id);
  let at = draft.items.map(i => i.id === id || game !== null && gameOf(i.id) === game).lastIndexOf(true) + 1 || draft.items.length;
  while (draft.items[at]?.together) at++; // Not into the middle of what runs together.
  draft.items.splice(at, 0, { key: key(), id, task, together: false });
}

/** The games that a plan opens more than once, because another one is played in between. */
export function reopened(draft, gameOf) {
  const steps = [], seen = new Set(), again = new Set();
  for (const { id, together } of draft.own ? [] : draft.items) {
    if (!together || !steps.length) steps.push(new Set());
    if (gameOf(id) !== null) steps[steps.length - 1].add(gameOf(id)); // An emulator does not get in the way.
  }
  let before = new Set();
  for (const games of steps.filter(s => s.size)) {
    for (const game of games) { if (seen.has(game) && !before.has(game)) again.add(game); seen.add(game); }
    before = games;
  }
  return [...again];
}

/** Puts the tasks of each game next to each other, in the order in which the games first come up. */
export function gather(draft, gameOf) {
  const groups = new Map();
  for (const item of draft.items) {
    const of = gameOf(item.id) ?? item.key;
    groups.set(of, [...groups.get(of) ?? [], item]);
  }
  draft.items = [...groups.values()].flat();
}

export function removeItem(draft, itemKey) {
  draft.items = draft.items.filter(i => i.key !== itemKey);
  if (draft.items.length) draft.items[0].together = false;
}

export function moveItem(draft, itemKey, to) {
  const from = draft.items.findIndex(i => i.key === itemKey);
  if (from < 0 || to < 0 || to >= draft.items.length) return;
  draft.items.splice(to, 0, ...draft.items.splice(from, 1));
  draft.items[0].together = false;
}

/** Projects with several tasks in a plan that runs each project only once a day: the PC would leave out all but one. */
export function neverRun(draft) {
  if (!draft.skipDone) return [];
  const all = draft.own ? draft.times.flatMap(t => Object.entries(t.projects).map(([id, task]) => ({ id, task }))) : draft.items;
  return [...new Set(all.filter(a => all.some(b => b.id === a.id && b.task !== a.task)).map(a => a.id))];
}

/** Why the plan cannot be saved yet; null when it can. */
export function problemOf(draft) {
  if (!draft.name.trim()) return t`请给计划起个名字。`;
  if (draft.name.trim().length > 40) return t`名字太长了，最多 40 个字。`;
  if (draft.own ? draft.times.some(t => !Object.keys(t.projects).length) : !draft.items.length) return draft.own ? t`有的时间还没有选择项目。` : t`请选择要运行的项目。`;
  if (draft.own && !draft.times.length) return t`请至少添加一个时间。`;
  return null;
}

/** As the PC's savePlan command wants it. */
export function planValue(draft) {
  const steps = [];
  for (const { id, task, together } of draft.items) {
    const last = steps[steps.length - 1];
    if (together && last && !(id in last)) last[id] = task; // One project cannot run beside itself.
    else steps.push({ [id]: task });
  }
  return {
    name: draft.name.trim(), on: draft.on, ownProjects: draft.own, skipDone: draft.skipDone,
    times: draft.times.map(t => ({ at: t.at, on: t.on, days: t.days && t.days.length < 7 ? t.days : null, projects: draft.own ? t.projects : null })),
    steps: draft.own ? null : steps
  };
}
