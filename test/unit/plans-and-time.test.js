import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays, clockOffset, dayName, duration, elapsed, fromNow, hourMinute, secondsUntil } from '../../web/src/logic/time.js';
import { nextRunView, planView, ruleHint, runsView, runView, scattered, taskText } from '../../web/src/logic/view-plans.js';
import { game, plan, project, several, snapshot } from './helpers.js';

const NOON = Date.parse('2026-12-27T12:00:00+08:00');
const schedule = more => snapshot([project('a'), project('b')], {}, { schedule: { on: true, mode: '按任务计划运行', nextAt: null, nextPlans: [], plans: [], ...more } });

test('times are the PC\'s wall clock, whatever zone the phone is in', () => {
  assert.equal(hourMinute('2026-12-28T07:00:00+08:00'), '07:00');
  assert.equal(hourMinute('2026-12-27T19:30:00-05:00'), '19:30');
});

test('durations follow the PC clock, not the phone clock', () => {
  const phone = NOON + 300000; // Five minutes fast.
  const offset = clockOffset('2026-12-27T12:00:00+08:00', phone);
  assert.equal(elapsed('2026-12-27T11:59:00+08:00', phone + 5000, offset), '1:05');
  assert.equal(elapsed('2026-12-27T10:57:58+08:00', phone, offset), '1:02:02');
  assert.equal(elapsed('2026-12-27T12:00:09+08:00', phone, offset), '0:00');
  assert.equal(secondsUntil('2026-12-27T12:00:30+08:00', phone, offset), 30);
  assert.equal(fromNow('2026-12-27T14:10:00+08:00', phone, offset), '2 小时 10 分钟后');
});

test('days and spans read naturally', () => {
  const today = '2026-12-31';
  assert.deepEqual(['2026-12-31', '2027-01-01', '2026-12-30', '2026-12-28', '2026-12-20'].map(d => dayName(d, today)), ['今天', '明天', '昨天', '周一', '12月20日']);
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  const t = m => new Date(NOON + m * 60000).toISOString();
  assert.deepEqual([0.5, 45, 125, 1560].map(m => fromNow(t(m), NOON)), ['不到 1 分钟后', '45 分钟后', '2 小时 5 分钟后', '1 天 2 小时后']);
  assert.deepEqual([[0, .2], [0, 12.5], [0, 78]].map(([a, b]) => duration(t(a), t(b))), ['12 秒', '12 分 30 秒', '1 小时 18 分']);
});

test('the next run is named; when there is none the page says why', () => {
  const at = { status: 'online', now: NOON };
  assert.deepEqual(nextRunView({ ...at, snapshot: schedule({ nextAt: '2026-12-28T07:00:00+08:00', nextPlans: ['每日清单'] }) }), { title: '明天 07:00', note: '19 小时 0 分钟后自动运行「每日清单」。' });
  assert.equal(nextRunView({ ...at, snapshot: schedule({}) }).title, '没有可用的时间');
  assert.equal(nextRunView({ ...at, snapshot: schedule({ on: false, mode: '仅手动运行' }) }).title, '定时运行没有开');
  assert.equal(nextRunView({ status: 'offline', snapshot: null }).title, '连不上电脑');
});

test('a plan shows every task: in their order, or under its time when each has its own', () => {
  const projects = [several('a', { daily: 'Succeeded' }), project('b')];
  const steps = planView(plan('1', [{ a: 'daily' }, {}, { a: 'weekly', b: null }, { gone: null }]), projects);
  assert.deepEqual(steps.tasks.map(x => [x.n, x.title, x.tone, x.text]), [[0, 'A', 'good', '每日任务 · 12:00 已完成'], [1, 'A', 'plain', '周常乐园'], [2, 'B', 'plain', '和上一个同时 · b 的游戏'], [3, '已移除的项目', 'plain', '']]);
  assert.deepEqual(steps.times.map(x => [x.text, x.tasks]), [['每天', []]]);
  const times = planView(plan('2', null, { times: [{ id: '1', at: '21:00', on: true, days: null, tasks: { b: null, a: 'weekly' } }, { id: '2', at: '08:00', on: false, days: [0, 6], tasks: {} }] }), projects);
  assert.deepEqual(times.times.map(x => [x.at, x.text, x.tasks.map(y => [y.n, y.title])]), [['08:00', '周末 · 没有选择项目', []], ['21:00', '每天', [[0, 'B'], [1, 'A']]]]);
  assert.deepEqual(times.tasks, []);
});

test('it is said what starts by itself: the plans, the queue, or nothing', () => {
  const text = startRule => nextRunView({ status: 'online', snapshot: snapshot([], {}, { schedule: { on: false, mode: '电脑空闲 15 分钟后', plans: [] }, options: { startRule } }) }).note;
  assert.match(text('After15MinutesIdle'), /^现在自动开始的是「运行」页的手动队列（电脑空闲 15 分钟后），不是计划/);
  assert.match(text('Never'), /^现在什么都不会自动开始/);
  assert.deepEqual(['Scheduled', 'ImmediateOnStart', 'Never'].map(ruleHint), ['自动开始下面的计划', '自动开始「运行」页的手动队列', '什么都不自动开始']);
});

test('a plan that opens a game twice says so, unless games stay open anyway', () => {
  const now = closeGames => snapshot([project('a', { game: '1' }), project('b', { game: '2' })], {}, { games: [game('1', ['a']), game('2', ['b'])], options: { closeGames } });
  const apart = plan('1', [{ a: 'x' }, { b: null }, { a: 'y' }]);
  assert.deepEqual([scattered(apart, now(true)), scattered(apart, now(false)), scattered(plan('2', [{ a: 'x' }, { a: 'y' }, { b: null }]), now(true)).names], [{ names: ['游戏1'], simple: true }, { names: [], simple: false }, []]);
  assert.equal(scattered(plan('3', [{ a: 'x' }, { b: null, a: 'z' }, { b: null }, { a: 'y' }]), now(true)).simple, false);
  assert.deepEqual(scattered(plan('4', null, { times: [] }), now(true)).names, []);
});

test('a task that follows the queue says so', () => {
  const p = several('a');
  assert.deepEqual([taskText(p, 'weekly'), taskText(p, null), taskText(project('b'), null), taskText(undefined, null)], ['周常乐园', '每日任务（和手动队列一样）', '默认流程', '']);
});

const item = (title, status = 'Succeeded') => ({ id: title, title, status, startedAt: '2026-12-27T07:00:00+08:00', endedAt: '2026-12-27T07:20:00+08:00', error: null, hasPicture: false });
const run = (day, outcome, items, queue = true) => ({ id: day + outcome, day, queue, outcome, items, startedAt: `${day}T07:00:00+08:00`, endedAt: `${day}T08:18:00+08:00` });

test('a run says whether it was the queue, a plan or one task, and what failed', () => {
  assert.deepEqual(runView(run('2026-12-27', 'PartialFailed', [item('A'), item('B', 'Failed')])), { title: '手动队列', tone: 'bad', text: '2 个任务 · B 失败', time: '07:00', took: '1 小时 18 分' });
  assert.equal(runView({ ...run('2026-12-27', 'Succeeded', [item('A'), item('B')]), plans: ['每日', '周常'] }).title, '计划「每日、周常」');
  assert.equal(runView({ ...run('2026-12-27', 'Succeeded', [item('A'), item('B')]), plans: [] }).title, '队列'); // A PC that cannot tell.
  const single = more => runView(run('2026-12-27', more.status ?? 'Succeeded', [{ ...item('A'), ...more }], false));
  assert.deepEqual([single({}).title, single({}).text, single({ task: '每日任务' }).text], ['A', '已完成', '每日任务 · 已完成']);
  assert.equal(single({ status: 'Failed' }).text, '失败');
});

test('the week always has seven days, and one bad run marks its day', () => {
  const runs = [run('2026-12-27', 'Succeeded', [item('A')]), run('2026-12-26', 'Succeeded', [item('A')]), run('2026-12-26', 'Failed', [item('A', 'Failed')]), run('2026-12-24', 'Cancelled', [item('A', 'Cancelled')]), run('2026-12-10', 'Failed', [item('A', 'Failed')])];
  const view = runsView(runs, '2026-12-27');
  assert.deepEqual(view.week.map(d => d.tone), ['none', 'none', 'none', 'plain', 'none', 'bad', 'good']);
  assert.deepEqual([view.title, view.note], ['7 天跑了 4 次', '其中 1 次有失败，1 次中途停止。']);
  assert.deepEqual(view.days.map(d => d.label), ['今天', '昨天', '周四', '12月10日']);
  assert.equal(runsView([], '2026-12-27').title, '还没有运行记录');
});
