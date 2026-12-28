export const project = (id, more = {}) => ({
  id, title: id.toUpperCase(), subtitle: `${id} 的游戏`, inQueue: true, runState: 'Idle', queueStatus: null, message: null,
  target: '子会话', task: '默认流程', taskKey: '', tasks: { '': { label: '默认流程', state: null, at: null, error: null } }, canPickTask: false, canEdit: true, canRun: true, canStop: false, blocked: null,
  startedAt: null, hasScreen: true, screenAt: null, game: null, runningTask: null, place: null, keepsGame: false, version: 'v1', update: null, ...more
});
/** A project with several tasks. `done` says what became of some of them today, at noon. */
export const several = (id, done = {}, more = {}) => project(id, {
  canPickTask: true, task: '每日任务', taskKey: 'daily', ...more,
  tasks: Object.fromEntries(Object.entries({ daily: '每日任务', weekly: '周常乐园' }).map(([key, label]) => [key, { label, state: done[key] ?? null, at: done[key] ? '2026-12-27T12:00:00+08:00' : null, error: done[key] === 'Failed' ? '脚本报告任务失败：超时' : null }]))
});
export const plan = (id, steps, more = {}) => ({
  id, name: `计划${id}`, on: true, canRun: true, skipDone: false, nextAt: null, times: [{ id: 't', at: '08:00', on: true, days: null, projects: [], tasks: null }],
  stepTasks: steps, steps: steps?.map(step => Object.keys(step)) ?? null, ...more
});
export const running = (id, more = {}) => project(id, { runState: 'Running', queueStatus: 'Running', canRun: false, canStop: true, startedAt: '2026-12-27T12:00:00+08:00', ...more });
export const game = (id, projects = [], more = {}) => ({ id, name: `游戏${id}`, featured: true, installed: true, state: 'closed', since: null, problem: null, projects, offers: [], ...more });
export const snapshot = (projects, queue = {}, more = {}) => ({
  time: '2026-12-27T12:00:00+08:00', today: '2026-12-27', pc: { name: 'PC' },
  queue: { state: 'idle', canStart: true, canStop: false, text: '队列空闲', label: null, batch: [], plans: [], items: [], ...queue }, projects,
  games: [], installs: [], options: { closeGames: true },
  schedule: { on: true, mode: '按任务计划运行', nextAt: null, nextPlans: [], plans: [] },
  power: { action: 'None', options: [], note: null, countdown: null }, runsRev: 1, ...more
});
