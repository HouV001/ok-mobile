// Turns the PC's snapshot into what the 运行 page says. No DOM and no clock in here, so it can be tested directly.
import { list, sentences, t } from '../core/i18n.js';
import { tasksOf } from './plan-draft.js';
import { dayName, dayOf, hourMinute, secondsUntil } from './time.js';

const ACTIVE = ['Running', 'Stopping'];
const BUSY = { CheckingUpdate: '正在检查更新', Installing: '正在安装', Uninstalling: '正在卸载' };
const busyText = project => BUSY[project.runState] ? t(BUSY[project.runState]) : '';

export const isActive = project => ACTIVE.includes(project.runState);

/** Why a run failed, in the PC's words, without the part that only says once more that it did. */
export const reasonOf = text => text.replace(/脚本报告任务失败(，已结束脚本)?：/, '');

/** One line under a project's name. `tone` picks the colour and the small mark on its icon. */
export function projectLine(project) {
  const { runState, queueStatus, message, blocked, subtitle } = project;
  if (runState === 'Running') return { tone: 'live', text: t`运行中` };
  if (runState === 'Stopping') return { tone: 'live', text: t`正在停止` };
  if (BUSY[runState]) return { tone: 'wait', text: busyText(project) };
  if (queueStatus === 'Pending') return { tone: 'wait', text: t`等待中` };
  // As on the PC: a later manual failure shows as an error even if today's queue run had finished.
  if (queueStatus === 'Failed' || runState === 'Error') return { tone: 'bad', text: reasonOf(message ?? t`失败`) };
  if (queueStatus === 'Succeeded') return { tone: 'good', text: message ?? t`已完成` };
  if (queueStatus === 'Cancelled') return { tone: 'plain', text: message ?? t`已取消` };
  if (blocked) return { tone: 'plain', text: blocked };
  return { tone: 'plain', text: message ?? subtitle ?? '' };
}

// ---- Tasks, and the lists they stand in: the manual queue and the plans ----

const DONE = ['Succeeded', 'Failed', 'Cancelled'];
const find = (snapshot, id) => snapshot.projects.find(p => p.id === id);

/** One task of a project, the project's own choice when no key is given, and what became of it today. */
export function taskOf(project, key = null) {
  const own = key === null || key === project.taskKey, known = project.tasks?.[own ? project.taskKey : key];
  return { key: own ? project.taskKey : key, label: known?.label ?? (own ? project.task : key), state: known?.state ?? null, at: known?.at ?? null, error: known?.error ?? null };
}

/** The key to write down for a project that is put into a plan: the task it has now, when it has several. */
export const taskFor = project => project?.canPickTask ? project.taskKey : null;

function stateLine(project, task, step) {
  if (isActive(project) && (step ? step === 'Running' : (project.runningTask ?? task.label) === task.label)) return { tone: 'live', text: project.runState === 'Stopping' ? t`正在停止` : t`运行中` };
  if (step === 'Pending') return { tone: 'wait', text: t`等待中` };
  if (BUSY[project.runState]) return { tone: 'wait', text: busyText(project) };
  const state = DONE.includes(step) ? step : task.state, at = task.at && hourMinute(task.at);
  if (state === 'Failed') return { tone: 'bad', text: reasonOf(task.error ?? t`失败`) };
  if (state === 'Succeeded') return { tone: 'good', text: at ? t`${at} 已完成` : t`已完成` };
  if (state === 'Cancelled') return { tone: 'plain', text: at ? t`${at} 已停止` : t`已停止` };
  return { tone: 'plain', text: project.blocked ?? '' };
}

/**
 * One line about a task in a list: which it is, and what became of it today, whoever has started it.
 * @param step Its state in the run that is going on, when it takes part in that.
 */
export function taskLine(project, key = null, step = null) {
  if (!project.tasks) return projectLine(project); // An older OK-Manager only knows about whole projects.
  const task = taskOf(project, key), { tone, text } = stateLine(project, task, step);
  return { tone, text: tone === 'bad' ? text : [project.canPickTask && task.label, text].filter(Boolean).join(' · ') || project.subtitle || '' };
}

/** Some PCs can only be watched, started and stopped. They do not say whether something can be changed, not even that it cannot. */
export const canChange = project => project?.canEdit !== undefined;

export const planOf = (snapshot, id) => id === null ? null : snapshot.schedule?.plans.find(p => p.id === id) ?? null;

/** The tasks of a list in their order: of a plan, or of the manual queue without one. */
export const itemsOf = (snapshot, plan = null) => plan
  ? tasksOf(plan).map((x, n) => ({ ...x, n })).filter(x => x.on !== false && find(snapshot, x.id))
  : snapshot.projects.filter(p => p.inQueue).map(({ id }) => ({ id, task: null }));

/** Which list the 运行 page starts with: the queue, or the next plan for somebody who only uses plans. */
export function firstList({ projects, schedule }) {
  if (projects.some(p => p.inQueue) || !schedule?.plans.length) return null;
  const next = [...schedule.plans].filter(p => p.nextAt).sort((a, b) => Date.parse(a.nextAt) - Date.parse(b.nextAt));
  return (next[0] ?? schedule.plans[0]).id;
}

/** The run of a queue or a plan that is going on, task by task; null when there is none. */
export function runOf({ queue, projects, schedule }) {
  if (queue.state === 'idle') return null;
  const plans = (schedule?.plans ?? []).filter(p => queue.plans?.includes(p.id));
  return {
    plan: plans.length === 1 ? plans[0].id : null, name: queue.label && (plans.length ? list(plans.map(p => p.name)) : queue.label),
    items: queue.items ?? queue.batch.map(id => ({ id, key: null, state: projects.find(p => p.id === id)?.queueStatus ?? 'Pending' }))
  };
}

/**
 * The plan a PC has started by itself, from the name it gives such a run: "每日 · 12-27 21:02". Null for any other run.
 * Plans that were missed are caught up together, each with its own time: "每日 · 12-27 21:02 / 周常 · 12-28 08:00".
 */
export function timedPlan({ state, label }) {
  if (state === 'idle' || !label) return null;
  const plans = label.split(/(?<= · \d\d-\d\d \d\d:\d\d) \/ /).map(part => part.match(/^(.+) · \d\d-\d\d \d\d:\d\d$/)?.[1]);
  return plans.every(Boolean) ? list(plans) : null;
}

const QUEUE_RULES = ['ImmediateOnStart', 'After15MinutesOnStart', 'After1HourOnStart', 'After15MinutesIdle'];
export const startsQueue = rule => QUEUE_RULES.includes(rule);

/** What makes a list start. */
export function whenText({ schedule, options, today }, plan = null) {
  if (!plan) return startsQueue(options?.startRule) ? t`手动队列，也会自动开始：${schedule?.mode}。` : t`手动队列，点「开始队列」才会运行。`;
  if (!plan.on) return t`计划「${plan.name}」停用了，不会自动开始。`;
  if (!plan.times.some(time => time.on)) return t`计划「${plan.name}」没有可用的时间，不会自动开始。`;
  if (!schedule.on) return t`定时运行没有打开，计划「${plan.name}」不会自动开始。`;
  return plan.nextAt ? t`计划「${plan.name}」${dayName(dayOf(plan.nextAt), today)} ${hourMinute(plan.nextAt)} 自动开始。` : t`计划「${plan.name}」。`;
}

/**
 * The top of the 运行 page: what is going on, and the one button that matters right now.
 * @param list The list shown below: the id of a plan, or null for the manual queue.
 */
export function heroView({ status, snapshot, reason = null, lost = false, pending = new Set(), now = 0, offset = 0, list = null }) {
  if (status === 'new') {
    return {
      mode: 'new', title: t`连接你的电脑`, note: t`连上以后，就能用手机启动游戏任务、看画面。`,
      focus: null, steps: [], action: { kind: 'connect', label: t`连接电脑`, disabled: false }
    };
  }
  if (status === 'offline') return offlineView(snapshot, reason, lost, now, offset);
  // Reconnecting with an old snapshot must not offer buttons for a state that may be gone.
  if (status !== 'online' || !snapshot) {
    return { mode: 'connecting', title: t`正在连接电脑`, note: '', focus: null, steps: [], action: null };
  }

  const { pc, queue, projects, power } = snapshot;
  const active = projects.filter(isActive);
  if (queue.state !== 'idle' || active.length > 0) return runningView(snapshot, active);
  if (power?.countdown) {
    const { label, endsAt } = power.countdown;
    return {
      mode: 'countdown', title: t`${secondsUntil(endsAt, now, offset)} 秒后${label}`, note: t`任务已经跑完。现在取消，电脑就会一直开着。`,
      focus: null, steps: [], action: { kind: 'cancel', label: t`取消${label}`, disabled: pending.has('cancelPower') }
    };
  }
  if (pc.problem) return { mode: 'idle', title: t`现在不能运行`, note: pc.problem, focus: null, steps: [], action: null };
  return idleView(snapshot, planOf(snapshot, list), pending);
}

function offlineView(snapshot, reason, lost, now, offset) {
  const action = lost ? { kind: 'connect', label: t`重新配对`, disabled: false } : { kind: 'retry', label: t`重新连接`, disabled: false };
  // The last thing heard was a countdown that has run out: the PC did what it was told, nothing is wrong.
  const countdown = snapshot?.power?.countdown;
  return countdown && secondsUntil(countdown.endsAt, now, offset) <= 1
    ? { mode: 'offline', title: t`电脑已${countdown.label}`, note: t`任务跑完后，按你的设置执行的。要继续用，请先打开电脑。`, focus: null, steps: [], action }
    : { mode: 'offline', title: t`连不上电脑`, note: reason ?? t`请确认电脑开着、没有睡眠，并且 OK-Manager 正在运行。`, focus: null, steps: [], action };
}

const TONES = { Pending: 'wait', Running: 'live', Succeeded: 'good', Failed: 'bad', Cancelled: 'plain' };

function runningView(snapshot, active) {
  const { queue } = snapshot, run = runOf(snapshot);
  const focus = active.find(p => p.screenAt) ?? active[0] ?? null;

  let title;
  if (queue.state === 'stopping') title = run.name ? t`正在停止计划` : t`正在停止队列`;
  else if (active.length > 1) title = t`${active.length} 个任务正在运行`;
  else if (focus) title = focus.runState === 'Stopping' ? t`正在停止 ${focus.title}` : t`正在运行 ${focus.title}`;
  else title = t`正在准备`;

  const stopping = queue.state === 'stopping' || !run && focus.runState === 'Stopping';
  const action = {
    kind: 'stop', label: stopping ? t`正在停止…` : !run ? t`停止任务` : run.name ? t`停止计划` : t`停止队列`,
    disabled: stopping || !(run ? queue : focus).canStop, ...(!run && { id: focus.id })
  };

  const { items = [] } = run ?? {}, progress = t`已跑完 ${items.filter(i => DONE.includes(i.state)).length} 个，共 ${items.length} 个。`;
  const doing = focus?.step ?? '', task = focus?.runningTask;
  return {
    mode: 'live', title, focus, action, close: closeAction(snapshot, focus),
    note: !run ? sentences(task ? t`单独运行「${task}」。` : t`单独运行，不影响队列和计划。`, doing)
      : !focus ? queue.text
      : sentences(run.name ? t`计划「${run.name}」${progress}` : progress, doing || task && t`正在跑「${task}」。`),
    steps: items.map((item, n) => ({ id: `${n}/${item.id}`, tone: TONES[item.state] }))
  };
}

/** The button for the game itself, beside the one for the task: null when it is not open. */
function closeAction({ games = [] }, project) {
  const game = games.find(g => g.id === project?.game);
  return !game || game.state === 'closed' ? null : { game: game.id, label: game.state === 'open' ? t`关闭游戏` : t`正在关闭…`, disabled: game.state !== 'open' };
}

function idleView(snapshot, plan, pending) {
  const items = itemsOf(snapshot, plan), total = items.length, which = whenText(snapshot, plan);
  if (total === 0) {
    return {
      mode: 'idle', title: plan ? t`计划里没有任务` : t`手动队列是空的`, note: plan ? which : snapshot.projects.some(canChange) ? t`点下面的「编辑」，选择哪些项目加入队列。` : t`请在电脑的 OK-Manager 里，选择哪些项目加入队列。`,
      focus: null, steps: [], action: null
    };
  }

  const states = items.map(i => { const p = find(snapshot, i.id); return p.tasks ? taskOf(p, i.task).state : p.queueStatus; });
  const done = states.filter(s => s === 'Succeeded').length, failed = states.filter(s => s === 'Failed').length;
  let title = t`${total} 个任务待运行`;
  if (failed > 0) title = t`${failed} 个任务失败`;
  else if (done === total) title = t`今天都跑完了`;
  else if (done > 0) title = t`还有 ${total - done} 个没跑`;
  // Starting always runs the whole list again, finished tasks included, so say so.
  const again = done + failed > 0 && t`再次开始会重新运行全部 ${total} 个。`;

  const starting = pending.has(plan ? `runPlan${plan.id}` : 'startQueue');
  return {
    mode: 'idle', title, note: sentences(which, failed > 0 && t`点开任务可以看原因。`, again), focus: null, steps: [],
    action: { kind: 'start', label: starting ? t`正在启动…` : plan ? t`立即运行` : t`开始队列`, disabled: starting || !(plan ? plan.canRun : snapshot.queue.canStart), ...(plan && { plan: plan.id }) }
  };
}

/**
 * What stopping will really do, asked before it happens. `id` stops one project instead of the whole run. The script ends;
 * its game stays, unless a queue is going on and closes it for the next one.
 */
export function stopQuestion(snapshot, id = null) {
  const { queue, projects, games = [], options } = snapshot, run = runOf(snapshot);
  const gameOf = p => games.find(g => g.id === p.game && g.state === 'open')?.name;
  if (id !== null) {
    const project = find(snapshot, id), game = gameOf(project), more = run?.items.find(i => i.state === 'Pending');
    // It stays open for the next task when that one plays it, too.
    const closes = run && options?.closeGames && !(more && find(snapshot, more.id)?.game === project.game);
    return {
      title: project.runningTask ? t`停止 ${project.title} 的「${project.runningTask}」？` : t`停止 ${project.title}？`,
      text: sentences(!game ? t`它的脚本会停下。` : closes ? t`脚本会停下，${game} 也会关掉。` : t`只停脚本，${game} 不会关。`, more && t`然后接着跑下一个任务。`),
      button: t`停止任务`, command: { cmd: 'stopProject', id }
    };
  }
  const active = projects.filter(isActive), rest = run?.items.filter(i => i.state === 'Pending').length ?? 0, open = active.map(gameOf).filter(Boolean);
  return {
    title: queue.label ? t`停止计划「${run?.name ?? queue.label}」？` : t`停止队列？`,
    text: sentences(active.length && t`正在运行的 ${list(active.map(p => p.title))} 会停下。`, rest && t`剩下的 ${rest} 个任务会取消。`, open.length && t`${list(open)} 不会关。`)
      || (queue.label ? t`计划会结束。` : t`队列会结束。`),
    button: queue.label ? t`停止计划` : t`停止队列`, command: { cmd: 'stopQueue' }
  };
}

/** False once the thing being asked about has already ended. */
export function canStillStop(snapshot, command) {
  switch (command.cmd) {
    case 'stopQueue': return snapshot.queue.canStop;
    case 'stopProject': return snapshot.projects.some(p => p.id === command.id && p.canStop);
    case 'closeGame': return snapshot.games.some(g => g.id === command.game && g.state === 'open');
    case 'closeGames': return snapshot.games.some(g => g.state === 'open');
    default: return true;
  }
}

/**
 * The buttons in the sheet of a task, and the sentence under them.
 * @param closes Whether the game is closed when the task is done.
 */
export function projectAction(snapshot, project, pending = new Set(), closes = false) {
  const close = closeAction(snapshot, project);
  if (project.runState === 'Stopping') return { kind: 'stop', label: t`正在停止…`, disabled: true, close, hint: '' };
  if (project.canStop) {
    return { kind: 'stop', label: t`停止任务`, disabled: false, close, hint: snapshot.queue.state === 'idle' ? '' : t`只停这一个，然后接着跑下一个任务。` };
  }
  if (project.canRun) {
    const starting = pending.has(`runProject:${project.id}`);
    return { kind: 'start', label: starting ? t`正在启动…` : t`运行任务`, disabled: starting, close, hint: closes && project.game ? t`现在只跑这一个，跑完自动关游戏。` : t`现在只跑这一个，不影响队列和计划。` };
  }
  let hint = t`现在不能启动，请到电脑上看一下。`;
  if (project.blocked) hint = ''; // The project's own line already says why.
  else if (BUSY[project.runState]) hint = t`${busyText(project)}，完成后才能启动。`;
  else if (snapshot.queue.state !== 'idle' || snapshot.projects.some(isActive)) hint = t`有任务正在运行，结束后才能启动。`;
  return { kind: 'start', label: t`运行任务`, disabled: true, close, hint };
}

/** Where a dragged project lands: the id it goes in front of, or null for the end. */
export function landing(ids, id, index) {
  const rest = ids.filter(x => x !== id);
  return rest[index] ?? null;
}

/** Whether one version, like "0.5.1", comes after another. False when either is not known. */
export function isNewer(version, than) {
  if (!version || !than) return false;
  const [a, b] = [version, than].map(v => v.split('.').map(Number));
  const i = a.findIndex((n, at) => n !== (b[at] ?? 0));
  return i >= 0 && a[i] > (b[i] ?? 0);
}

/** Only pictures that came over the link itself; never an address the phone would go and fetch. */
export const isPicture = src => typeof src === 'string' && /^(data:image\/|blob:)/.test(src);
