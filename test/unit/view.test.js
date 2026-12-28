import assert from 'node:assert/strict';
import { test } from 'node:test';
import { canStillStop, firstList, heroView, isNewer, isPicture, itemsOf, landing, projectAction, projectLine, reasonOf, runOf, stopQuestion, taskLine, taskOf, timedPlan } from '../../web/src/logic/view.js';
import { game, plan, project, running, several, snapshot } from './helpers.js';

const hero = (projects, queue, more) => heroView({ status: 'online', snapshot: snapshot(projects, queue), ...more });

test('a project line gives the reason for a failure, and the game when there is nothing to report', () => {
  assert.deepEqual(projectLine(project('a')), { tone: 'plain', text: 'a 的游戏' });
  assert.deepEqual(projectLine(project('a', { blocked: '未安装' })), { tone: 'plain', text: '未安装' });
  assert.deepEqual(projectLine(project('a', { runState: 'Error', queueStatus: 'Failed', message: '超时' })), { tone: 'bad', text: '超时' });
  assert.equal(projectLine(project('a', { runState: 'Error', queueStatus: 'Succeeded', message: '后来手动运行失败' })).tone, 'bad');
  assert.equal(projectLine(project('a', { runState: 'Error', message: '今日 17:50 失败: 脚本报告任务失败：找不到游戏装在哪。' })).text, '今日 17:50 失败: 找不到游戏装在哪。');
  assert.equal(reasonOf('脚本报告任务失败，已结束脚本：超时'), '超时');
  assert.equal(projectLine(project('a', { runState: 'Installing' })).text, '正在安装');
  assert.equal(projectLine(project('a', { subtitle: null })).text, '');
});

test('nothing can be started or stopped while the PC is out of reach, even with an old snapshot', () => {
  const old = snapshot([running('a')], { state: 'running', canStop: true, batch: ['a'] });
  assert.equal(heroView({ status: 'offline', snapshot: old }).action.kind, 'retry');
  assert.equal(heroView({ status: 'connecting', snapshot: old }).action, null);
  assert.equal(heroView({ status: 'connecting', snapshot: null }).mode, 'connecting');
});

test('without a PC the first page offers to connect one; a phone the PC removed has to pair again', () => {
  assert.equal(heroView({ status: 'new', snapshot: null }).action.kind, 'connect');
  const lost = heroView({ status: 'offline', snapshot: null, reason: '电脑不认识这部手机。', lost: true });
  assert.deepEqual([lost.action.kind, lost.note], ['connect', '电脑不认识这部手机。']);
  assert.equal(heroView({ status: 'offline', snapshot: null, reason: '手机上的 Tailscale 没有打开。' }).note, '手机上的 Tailscale 没有打开。');
});

test('a PC that cannot run anything says why instead of offering a start', () => {
  const view = hero([project('a')], {}, { snapshot: snapshot([project('a', { canRun: false })], { canStart: false }, { pc: { name: 'PC', problem: '远程桌面断开了。' } }) });
  assert.deepEqual([view.title, view.note, view.action], ['现在不能运行', '远程桌面断开了。', null]);
});

test('running: what the script says it is doing is shown', () => {
  const a = running('a', { step: '领取邮件', runningTask: '刷声骸' }), queue = { state: 'running', canStop: true, items: [{ id: 'a', key: '', state: 'Running' }] };
  assert.equal(hero([a], queue).note, '已跑完 0 个，共 1 个。领取邮件');
  assert.equal(hero([a], { canStart: false }).note, '单独运行「刷声骸」。领取邮件');
  assert.equal(hero([{ ...a, step: null }], queue).note, '已跑完 0 个，共 1 个。正在跑「刷声骸」。');
  assert.equal(hero([running('a')], { canStart: false }).note, '单独运行，不影响队列和计划。');
});

test('idle: counts what has been run today, and says that starting runs everything again', () => {
  const title = (...tasks) => hero(tasks.map((done, i) => several(`p${i}`, { daily: done }))).title;
  assert.equal(title(null, null), '2 个任务待运行');
  assert.equal(title(null, 'Cancelled'), '2 个任务待运行');
  assert.equal(title('Succeeded', null), '还有 1 个没跑');
  assert.equal(title('Succeeded', 'Failed'), '1 个任务失败');
  const all = hero([several('a', { daily: 'Succeeded' }), several('b', { daily: 'Succeeded' })]);
  assert.equal(all.title, '今天都跑完了');
  assert.equal(all.note, '手动队列，点「开始队列」才会运行。再次开始会重新运行全部 2 个。');
  // An older OK-Manager only knows about whole projects.
  assert.equal(hero([project('a', { tasks: undefined, queueStatus: 'Succeeded' }), project('b', { tasks: undefined })]).title, '还有 1 个没跑');
});

test('idle: a plan says when it starts by itself, or why it does not, and counts its own tasks', () => {
  const next = '2026-12-28T08:00:00+08:00', projects = [several('a', { daily: 'Succeeded' }), several('b')];
  const at = (more, schedule = {}) => heroView({ status: 'online', list: '1', snapshot: snapshot(projects, {}, { schedule: { on: true, mode: '', nextAt: next, nextPlans: [], plans: [plan('1', [{ a: 'weekly' }, { b: null }], { nextAt: next, ...more })], ...schedule } }) });
  assert.deepEqual(at(), { mode: 'idle', title: '2 个任务待运行', note: '计划「计划1」明天 08:00 自动开始。', focus: null, steps: [], action: { kind: 'start', label: '立即运行', disabled: false, plan: '1' } });
  assert.equal(at({ stepTasks: [{ a: 'daily' }, { b: null }] }).title, '还有 1 个没跑');
  assert.match(at({ on: false }).note, /停用了，不会自动开始/);
  assert.match(at({ times: [] }).note, /没有可用的时间/);
  assert.match(at({}, { on: false }).note, /定时运行没有打开/);
  assert.deepEqual([at({ stepTasks: [], steps: [] }).title, at({ stepTasks: [], steps: [] }).action], ['计划里没有任务', null]);
  const auto = heroView({ status: 'online', snapshot: snapshot(projects, {}, { options: { startRule: 'After15MinutesIdle' }, schedule: { on: false, mode: '电脑空闲 15 分钟后', plans: [] } }) });
  assert.equal(auto.note, '手动队列，也会自动开始：电脑空闲 15 分钟后。再次开始会重新运行全部 2 个。');
});

test('the first page starts with the queue, or with the next plan for somebody who only uses plans', () => {
  const of = (inQueue, ...plans) => firstList(snapshot([project('a', { inQueue })], {}, { schedule: { on: true, plans } }));
  const late = plan('late', [{ a: null }], { nextAt: '2026-12-29T08:00:00+08:00' }), soon = plan('soon', [{ a: null }], { nextAt: '2026-12-28T08:00:00+08:00' }), off = plan('off', [{ a: null }]);
  assert.deepEqual([of(true, late), of(false), of(false, off), of(false, off, late, soon)], [null, null, 'off', 'soon']);
});

test('the same task says the same in every list: what became of it today', () => {
  const p = several('a', { daily: 'Succeeded', weekly: 'Failed' });
  assert.deepEqual([taskLine(p), taskLine(p, 'daily'), taskLine(p, 'weekly')], [{ tone: 'good', text: '每日任务 · 12:00 已完成' }, { tone: 'good', text: '每日任务 · 12:00 已完成' }, { tone: 'bad', text: '超时' }]);
  assert.deepEqual(taskLine(several('a', { daily: 'Cancelled' })), { tone: 'plain', text: '每日任务 · 12:00 已停止' });
  assert.deepEqual([taskLine(several('a')).text, taskLine(project('a')).text], ['每日任务', 'a 的游戏']);
  assert.equal(taskLine(several('a', {}, { runState: 'Installing' })).text, '每日任务 · 正在安装');
  assert.equal(taskLine(several('a', {}, { blocked: '还没有安装' })).text, '每日任务 · 还没有安装');
  // Only the task that is being run is running, not the others of its project.
  const busy = several('a', { daily: 'Succeeded' }, { runState: 'Running', runningTask: '周常乐园' });
  assert.deepEqual([taskLine(busy, 'weekly'), taskLine(busy, 'daily')], [{ tone: 'live', text: '周常乐园 · 运行中' }, { tone: 'good', text: '每日任务 · 12:00 已完成' }]);
  assert.deepEqual([taskLine(busy, 'daily', 'Pending'), taskLine(busy, 'weekly', 'Running')].map(l => l.tone), ['wait', 'live']);
  // One the PC has just been told about, or does not list any more, has nothing but its key.
  assert.deepEqual(taskOf(p, 'gone'), { key: 'gone', label: 'gone', state: null, at: null, error: null });
  assert.deepEqual(taskLine(project('a', { tasks: undefined, message: '今日 08:00 已完成', queueStatus: 'Succeeded' })), { tone: 'good', text: '今日 08:00 已完成' });
});

test('idle: an empty queue has no start button; a start in flight cannot be sent twice', () => {
  assert.equal(hero([project('a', { inQueue: false })], { canStart: false }).action, null);
  assert.equal(hero([project('a')], { canStart: false }).action.disabled, true);
  assert.deepEqual(hero([project('a')], {}, { pending: new Set(['startQueue']) }).action, { kind: 'start', label: '正在启动…', disabled: true });
  const planned = snapshot([project('a')], {}, { schedule: { on: true, plans: [plan('1', [{ a: null }])] } });
  assert.equal(heroView({ status: 'online', snapshot: planned, list: '1', pending: new Set(['runPlan1']) }).action.label, '正在启动…');
});

test('running: progress counts this run only, failures included, not what finished earlier today', () => {
  const view = hero([project('early'), project('a'), running('b'), project('c')], { state: 'running', canStart: false, canStop: true, items: [['a', 'Failed'], ['b', 'Running'], ['c', 'Pending']].map(([id, state]) => ({ id, key: '', state })) });
  assert.equal(view.title, '正在运行 B');
  assert.equal(view.note, '已跑完 1 个，共 3 个。');
  assert.deepEqual(view.steps.map(s => s.tone), ['bad', 'live', 'wait']);
  assert.equal(view.action.label, '停止队列');
  const older = hero([project('a', { queueStatus: 'Failed' }), running('b')], { state: 'running', canStop: true, batch: ['a', 'b'], items: undefined, plans: undefined });
  assert.deepEqual([older.note, older.steps.map(s => s.tone)], ['已跑完 1 个，共 2 个。', ['bad', 'live']]);
});

test('running: a plan is named, and several projects at once show the one that has a picture', () => {
  const items = ['a', 'b'].map(id => ({ id, key: '', state: 'Running' })), schedule = { on: true, plans: [plan('1', [{ a: null }], { name: '每日清单' })] };
  const view = hero([running('a'), running('b', { screenAt: '2026-12-27T12:00:03+08:00' })], {}, { snapshot: snapshot([running('a'), running('b', { screenAt: '2026-12-27T12:00:03+08:00' })], { state: 'running', canStop: true, label: '每日清单 · 12-27 08:00', plans: ['1'], items }, { schedule }) });
  assert.equal(view.title, '2 个任务正在运行');
  assert.equal(view.note, '计划「每日清单」已跑完 0 个，共 2 个。');
  assert.deepEqual([view.focus.id, view.action.label], ['b', '停止计划']);
  assert.deepEqual(runOf(snapshot([], { state: 'running', label: '甲 · 乙', plans: ['1', '2'], items: [] }, { schedule: { plans: [plan('1', []), plan('2', [])] } })), { plan: null, name: '计划1、计划2', items: [] });
  assert.equal(runOf(snapshot([])), null);
});

test('a plan that started by itself is known by the name of its run', () => {
  const of = (label, state = 'running') => timedPlan({ state, label });
  assert.deepEqual([of('计划 1 · 12-27 21:02'), of('每日 · 周常 · 12-27 08:00'), of('每日 · 08:00'), of('每日'), of(null), of('每日 · 12-27 08:00', 'idle')], ['计划 1', '每日 · 周常', null, null, null, null]);
  assert.deepEqual([of('每日 · 12-27 21:02 / 周常 · 12-28 08:00'), of('早 / 晚 · 12-28 08:00'), of('每日 · 12-27 21:02 / 周常')], ['每日、周常', '早 / 晚', null], 'plans that were missed are caught up together');
});

test('running: between projects the PC says what it is doing', () => {
  const view = hero([project('a')], { state: 'running', canStop: true, text: '正在检查「A」更新...', items: [{ id: 'a', key: '', state: 'Pending' }] });
  assert.deepEqual([view.title, view.note, view.close], ['正在准备', '正在检查「A」更新...', null]);
});

test('a single run stops that task, not the queue, and its game has a button of its own', () => {
  const at = (state, more = {}) => heroView({ status: 'online', snapshot: snapshot([running('a', { game: 'g', ...more })], { canStart: false }, { games: [game('g', ['a'], { state })] }) });
  assert.deepEqual([at('open').action, at('open').steps.length], [{ kind: 'stop', label: '停止任务', disabled: false, id: 'a' }, 0]);
  assert.deepEqual([at('open').close, at('closing').close, at('closed').close], [{ game: 'g', label: '关闭游戏', disabled: false }, { game: 'g', label: '正在关闭…', disabled: true }, null]);
  assert.deepEqual(at('open', { runState: 'Stopping', canStop: false }).action, { kind: 'stop', label: '正在停止…', disabled: true, id: 'a' });
});

test('the shutdown countdown can be cancelled; afterwards a silent PC is explained, not reported as a fault', () => {
  const at = Date.parse('2026-12-27T12:00:00+08:00');
  const counting = snapshot([project('a', { queueStatus: 'Succeeded' })], {}, { power: { action: 'Shutdown', options: [], note: null, countdown: { label: '关机', endsAt: '2026-12-27T12:00:30+08:00' } } });
  const view = heroView({ status: 'online', snapshot: counting, now: at + 5000 });
  assert.deepEqual([view.mode, view.title, view.action.kind, view.action.label], ['countdown', '25 秒后关机', 'cancel', '取消关机']);
  assert.equal(heroView({ status: 'offline', snapshot: counting, now: at + 30000 }).title, '电脑已关机');
  assert.equal(heroView({ status: 'offline', snapshot: counting, now: at + 5000 }).title, '连不上电脑');
  // A phone five minutes fast must not see the countdown as over.
  assert.equal(heroView({ status: 'online', snapshot: counting, now: at + 305000, offset: -300000 }).title, '25 秒后关机');
});

test('stopping asks with what will really happen, and the question lapses when the run ends', () => {
  const games = [game('g', ['a'], { state: 'open', name: '鸣潮' })], playing = running('a', { game: 'g', runningTask: '每日任务' });
  const items = [['a', 'Running'], ['b', 'Pending'], ['c', 'Pending']].map(([id, state]) => ({ id, key: '', state }));
  const run = (closeGames, more = {}) => snapshot([playing, project('b'), project('c')], { state: 'running', canStop: true, items, ...more }, { games, options: { closeGames } });
  const queue = stopQuestion(run(true));
  assert.deepEqual([queue.title, queue.button, queue.text], ['停止队列？', '停止队列', '正在运行的 A 会停下。剩下的 2 个任务会取消。鸣潮 不会关。']);
  const single = snapshot([playing], {}, { games });
  assert.deepEqual([stopQuestion(single, 'a').title, stopQuestion(single, 'a').button, stopQuestion(single, 'a').text], ['停止 A 的「每日任务」？', '停止任务', '只停脚本，鸣潮 不会关。']);
  assert.equal(stopQuestion(run(true), 'a').text, '脚本会停下，鸣潮 也会关掉。然后接着跑下一个任务。');
  assert.equal(stopQuestion(run(false), 'a').text, '只停脚本，鸣潮 不会关。然后接着跑下一个任务。');
  assert.equal(stopQuestion(run(false, { items: items.slice(0, 1) }), 'a').text, '只停脚本，鸣潮 不会关。');
  assert.equal(stopQuestion(snapshot([running('a')]), 'a').text, '它的脚本会停下。');
  const twice = snapshot([playing], { state: 'running', canStop: true, items: [{ id: 'a', key: 'x', state: 'Running' }, { id: 'a', key: 'y', state: 'Pending' }] }, { games, options: { closeGames: true } });
  assert.equal(stopQuestion(twice, 'a').text, '只停脚本，鸣潮 不会关。然后接着跑下一个任务。'); // The next one plays it, too.
  assert.equal(stopQuestion(snapshot([running('a')], { state: 'running', label: '每日清单' })).title, '停止计划「每日清单」？');
  assert.equal(stopQuestion(snapshot([project('a')], { state: 'running' })).text, '队列会结束。');
  assert.equal(canStillStop(run(true), queue.command), true);
  assert.equal(canStillStop(snapshot([project('a')]), queue.command), false);
  assert.equal(canStillStop(snapshot([project('a')]), { cmd: 'stopProject', id: 'a' }), false);
  const open = snapshot([], {}, { games: [game('g', [], { state: 'open' })] }), closing = snapshot([], {}, { games: [game('g', [], { state: 'closing' })] });
  assert.deepEqual([open, closing].map(s => canStillStop(s, { cmd: 'closeGame', game: 'g' })), [true, false]);
  assert.deepEqual([open, closing].map(s => canStillStop(s, { cmd: 'closeGames' })), [true, false]);
});

test('a project that cannot run says why; what is open can be closed at any time', () => {
  const busy = snapshot([running('a', { game: 'g' }), project('b', { canRun: false })], { state: 'running' }, { games: [game('g', ['a'], { state: 'open' })] });
  assert.equal(projectAction(busy, busy.projects[1]).hint, '有任务正在运行，结束后才能启动。');
  assert.deepEqual([projectAction(busy, busy.projects[0]).label, projectAction(busy, busy.projects[0]).close.label], ['停止任务', '关闭游戏']);
  const left = snapshot([project('a', { game: 'g' })], {}, { games: [game('g', ['a'], { state: 'open' })] });
  assert.deepEqual([projectAction(left, left.projects[0]).label, projectAction(left, left.projects[0]).close.label], ['运行任务', '关闭游戏']);
  assert.deepEqual([true, false].map(closes => projectAction(left, left.projects[0], new Set(), closes).hint), ['现在只跑这一个，跑完自动关游戏。', '现在只跑这一个，不影响队列和计划。']);
  const installing = snapshot([project('a', { runState: 'Installing', canRun: false })]);
  assert.match(projectAction(installing, installing.projects[0]).hint, /正在安装/);
  const blocked = snapshot([project('a', { canRun: false, blocked: '未安装' })]);
  assert.deepEqual([projectAction(blocked, blocked.projects[0]).disabled, projectAction(blocked, blocked.projects[0]).hint], [true, '']);
});

test('a list is its tasks in order: of the queue, of the steps of a plan, or of its times that are on', () => {
  const at = (at, on, tasks) => ({ id: at, at, on, days: null, projects: Object.keys(tasks), tasks });
  const now = snapshot([several('a'), several('b', {}, { inQueue: false }), project('c')]);
  assert.deepEqual(itemsOf(now).map(i => i.id), ['a', 'c']);
  const steps = plan('1', [{ a: 'daily' }, { gone: null }, { b: 'weekly', a: 'weekly' }]);
  assert.deepEqual(itemsOf(now, steps).map(i => [i.id, i.task, i.together, i.n]), [['a', 'daily', false, 0], ['b', 'weekly', false, 2], ['a', 'weekly', true, 3]]);
  const times = plan('2', null, { times: [at('21:00', true, { a: 'weekly' }), at('08:00', true, { b: null }), at('12:00', false, { c: null })] });
  assert.deepEqual(itemsOf(now, times).map(i => [i.id, i.at, i.n]), [['b', '08:00', 0], ['a', '21:00', 2]]);
});

test('a dragged project goes in front of the one it lands on', () => {
  const ids = ['a', 'b', 'c', 'd'];
  assert.equal(landing(ids, 'a', 2), 'd'); // b c a d
  assert.equal(landing(ids, 'd', 0), 'a');
  assert.equal(landing(ids, 'b', 3), null);
});

test('only pictures sent over the link are shown', () => {
  assert.equal(isPicture('data:image/jpeg;base64,AAAA'), true);
  for (const bad of ['https://example.com/a.jpg', 'data:text/html,<b>', 'javascript:alert(1)', null, undefined]) assert.equal(isPicture(bad), false);
});

test('versions are compared as numbers, and an unknown one is never newer', () => {
  for (const [version, than, expected] of [['0.5.1', '0.5.0', true], ['0.10.0', '0.9.9', true], ['1.0', '0.9.9', true], ['0.5.0', '0.5.0', false], ['0.4.9', '0.5.0', false], ['0.5', '0.5.0', false], ['0.5.0.1', '0.5.0', true], [null, '0.5.0', false], ['0.5.1', undefined, false]]) {
    assert.equal(isNewer(version, than), expected, `${version} after ${than}`);
  }
});
