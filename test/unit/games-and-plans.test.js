import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEMO_PAGES } from '../../web/src/demo/demo-settings.js';
import { addItem, daysText, draftOf, gather, moveItem, neverRun, newDraft, nextTime, planValue, problemOf, putTime, removeItem, reopened, setOwn, tasksOf, withTask } from '../../web/src/logic/plan-draft.js';
import { closeQuestion, gameHero, gameLine, gameOf, gamesHero, leftOpen, limitsText, pagesOf, readTyped, shownSettings, taskGroups, valueText } from '../../web/src/logic/view-games.js';
import { game, plan as saved, project, running, snapshot } from './helpers.js';

const NOW = Date.parse('2026-12-27T12:00:00+08:00');
const open = (id, projects, more) => game(id, projects, { state: 'open', since: '2026-12-27T10:58:00+08:00', ...more });

test('a game says whether it is open, who plays it, and what is missing', () => {
  const now = snapshot([running('a', { runningTask: '刷声骸' }), project('b')]);
  const line = g => gameLine(now, g, NOW).text;
  assert.equal(line(open('1', ['a'])), '正在运行 刷声骸');
  assert.equal(line(open('2', ['b'])), '游戏开着 · 1:02:00');
  assert.equal(line(open('3', ['b'], { since: null })), '游戏开着'); // Some games do not tell when they started.
  assert.equal(line(game('4', ['b'])), '游戏已关闭');
  assert.equal(line(game('5')), '还没有添加项目');
  assert.equal(line(game('6', [], { installed: false })), '电脑上没有找到这个游戏');
  assert.equal(line(open('7', ['a'], { state: 'closing' })), '正在关闭游戏…');
  assert.deepEqual(gameLine(now, open('8', ['b'], { problem: '没能关闭' })), { tone: 'bad', text: '没能关闭' });
});

test('the games page counts what is open; without anything open it says what the queue does', () => {
  const at = games => gamesHero({ status: 'online', snapshot: snapshot([], {}, { games }), now: NOW });
  assert.deepEqual(at([open('甲', []), game('乙')]), { title: '游戏甲 开着', note: '已经开了 1:02:00。', open: 1 });
  assert.deepEqual([at([open('甲', []), open('乙', [])]).title, at([open('甲', []), open('乙', [])]).note], ['2 个游戏开着', '游戏甲、游戏乙。']);
  assert.match(at([game('甲')]).note, /跑完会自动关游戏/);
  assert.equal(gamesHero({ status: 'offline', snapshot: null }).title, '连不上电脑');
});

test('a game left open is offered for closing, one being played is not', () => {
  const now = snapshot([running('a'), project('b')], {}, { games: [open('1', ['a']), open('2', ['b']), game('3', ['b'])] });
  assert.deepEqual(leftOpen(now).map(g => g.id), ['2']);
});

test('closing a game says what has to stop first', () => {
  const games = [open('1', ['a']), open('2', ['b'])];
  const queue = snapshot([running('a'), project('b')], { state: 'running', canStop: true }, { games });
  assert.match(closeQuestion(queue, games[0]).text, /^A 的任务会先停止，然后接着跑下一个。/);
  assert.match(closeQuestion(queue).text, /^正在跑的队列或计划会先停止。游戏1、游戏2 都会关闭/);
  const single = snapshot([running('a'), project('b')], {}, { games });
  assert.match(closeQuestion(single, games[0]).text, /^A 的任务会先停止。/);
  assert.match(closeQuestion(single, games[1]).text, /^游戏没有自己退出时/);
  assert.deepEqual(closeQuestion(single, games[1]).command, { cmd: 'closeGame', game: '2' });
});

test('the page of a game offers the chosen task, or stopping what runs, or says why neither', () => {
  const idle = snapshot([project('a', { task: '每日任务' })], {}, { games: [game('1', ['a'])] });
  assert.deepEqual(gameHero(idle, idle.games[0], idle.projects[0]).action, { kind: 'start', label: '运行 每日任务', disabled: false });
  const busy = snapshot([running('a', { runningTask: '刷声骸', step: '等待开始' }), project('b', { canRun: false })], {}, { games: [open('1', ['a']), game('2', ['b'])] });
  const top = gameHero(busy, busy.games[0], busy.projects[0], { now: NOW + 65000 });
  assert.deepEqual([top.note, top.step, top.action.kind, top.closable], ['A 正在运行 刷声骸 · 1:05', '等待开始', 'stop', true]);
  assert.equal(gameHero(busy, busy.games[1], busy.projects[1]).why, '有任务正在运行，结束后才能启动。');
  const blocked = snapshot([project('a', { canRun: false, blocked: '还没有安装' })], {}, { games: [game('1', ['a'])] });
  assert.equal(gameHero(blocked, blocked.games[0], blocked.projects[0]).why, '还没有安装');
  assert.equal(gameHero(idle, idle.games[0], null).action, null);
  // That the game stays open is only said where it is certain, and when it would be closed otherwise.
  const why = (keepsGame, closeGames) => { const s = snapshot([project('a', { keepsGame })], {}, { games: [game('1', ['a'])], options: { closeGames } }); return gameHero(s, s.games[0], s.projects[0]).why; };
  assert.deepEqual([why(true, true), why(false, true), why(true, false)], ['从这一页启动的任务，跑完不会关游戏。', '', '']);
});

test('a project whose game runs in an emulator or in the cloud has a page of its own, after the games', () => {
  const projects = more => [project('maa', { title: 'MAA', subtitle: '明日方舟助手', ...more }), project('ww', { game: '1' }), project('mine', { subtitle: null, target: '主桌面' })];
  const now = snapshot(projects(), {}, { games: [game('1', ['ww'])] }), page = gameOf(now, 'project:maa');
  assert.deepEqual(pagesOf(now).map(g => [g.id, g.name]), [['1', '游戏1'], ['project:maa', 'MAA'], ['project:mine', 'MINE']]);
  assert.deepEqual([gameLine(now, page).text, gameLine(now, gameOf(now, 'project:mine')).text], ['明日方舟助手', '主桌面']);
  const top = gameHero(now, page, now.projects[0]);
  assert.deepEqual([top.title, top.note, top.action.label, top.closable], ['MAA', '明日方舟助手', '运行 默认流程', false]);
  assert.equal(gamesHero({ status: 'online', snapshot: now }).open, 0); // There is no game to be closed.
  const busy = snapshot(projects({ runState: 'Running', canStop: true }), {}, { games: [] });
  assert.equal(gameLine(busy, gameOf(busy, 'project:maa')).text, '正在运行 默认流程');
  assert.deepEqual(pagesOf(snapshot(projects(), {}, { games: undefined })), []); // An older PC.
});

test('after a run that failed, the page of its game says why until the next one starts', () => {
  const last = { runState: 'Error', message: '今日 17:50 失败: 脚本报告任务失败：找不到游戏装在哪。' };
  const said = extra => { const s = snapshot([project('a', { ...last, ...extra })], {}, { games: [game('1', ['a'])] }); return gameHero(s, s.games[0], s.projects[0]).failed; };
  assert.equal(said(), '今日 17:50 失败: 找不到游戏装在哪。');
  assert.equal(said({ runState: 'Running' }), '');
  assert.equal(said({ runState: 'Idle', queueStatus: 'Succeeded', message: '今日 18:00 已完成' }), '');
});

test('tasks keep the groups of the project; one without a page of settings can still be run', () => {
  const pages = DEMO_PAGES.okww;
  const shown = taskGroups({ tasks: [{ key: 'DailyTask', label: 'DailyTask' }, { key: 'MergeEchoTask', label: 'x' }, { key: 'New', label: '新任务' }], pages });
  assert.deepEqual(shown.groups.map(g => [g.title, g.rows.map(r => r.name)]), [['日常活动', ['每日任务']], ['声骸管理', ['合成弃置声骸']], ['', ['新任务']]]);
  assert.deepEqual(shown.helpers.map(p => p.id), ['AutoCombatTask', 'AutoPickTask', 'AutoLoginTask']);
  assert.deepEqual(shown.general.map(p => p.id), ['Game Hotkey']);
});

test('a setting under another one shows only while that one has the right value', () => {
  const daily = structuredClone(DEMO_PAGES.okww[0]), farm = daily.settings.find(s => s.key === 'Which to Farm');
  const keys = () => shownSettings(daily).map(s => s.key);
  assert.ok(keys().includes('Which Tacet Suppression to Farm') && !keys().includes('Material Selection'));
  farm.value = 'Simulation Challenge';
  assert.ok(!keys().includes('Which Tacet Suppression to Farm') && keys().includes('Material Selection'));
  const s = (key, value, when = null) => ({ key, value, when });
  const under = (key, ...any) => [{ key, any }];
  // Hidden with its parent, for one of several chosen values, and not lost in a circle.
  const page = { settings: [s('a', false), s('b', ['x', 'y'], under('a', true)), s('c', 1, under('b', 'y')), s('d', 1, under('e', 1)), s('e', 1, under('d', 1))] };
  assert.deepEqual(shownSettings(page).map(x => x.key), ['a']);
  page.settings[0].value = true;
  assert.deepEqual(shownSettings(page).map(x => x.key), ['a', 'b', 'c']);
});

test('values read like words, and typed numbers have to fit', () => {
  const options = [{ key: 'A', label: '甲' }, { key: 'B', label: '乙' }];
  assert.equal(valueText({ kind: 'choice', value: 'B', options }), '乙');
  assert.equal(valueText({ kind: 'choices', value: ['A', 'B'], options }), '甲、乙');
  assert.equal(valueText({ kind: 'choices', value: [], options }), '没有选择');
  const whole = { kind: 'whole', min: 0, max: 200 }, number = { kind: 'number', min: null, max: null };
  assert.deepEqual(['120', ' 7 ', '201', '-1', '1.5', '', 'x'].map(t => readTyped(whole, t)), [120, 7, undefined, undefined, undefined, undefined, undefined]);
  assert.deepEqual(['13.8', '13，8', '-2'].map(t => readTyped(number, t)), [13.8, 13.8, -2]);
  assert.equal(readTyped({ kind: 'whole' }, '7'), 7); // The PC leaves out what there is none of.
  assert.deepEqual([{ kind: 'whole' }, { kind: 'whole', min: 1 }, { kind: 'number', min: 0, max: 9.5 }, { kind: 'text', min: 1 }].map(limitsText), ['', '最小 1', '0 到 9.5', '']);
  assert.deepEqual(readTyped({ kind: 'list' }, ' 吸收\n\nAbsorb '), ['吸收', 'Absorb']);
});

const plan = more => ({ id: 'p', name: '每日', on: true, skipDone: false, times: [{ id: 't', at: '07:30', on: true, projects: [], days: null, tasks: null }], steps: [['a'], ['b', 'c']], stepTasks: [{ a: null }, { b: 'Daily', c: null }], ...more });

test('a plan goes to the PC as it came, when nothing was changed', () => {
  assert.deepEqual(planValue(draftOf(plan())), {
    name: '每日', on: true, ownProjects: false, skipDone: false, times: [{ at: '07:30', on: true, days: null, projects: null }], steps: [{ a: null }, { b: 'Daily', c: null }]
  });
  const own = plan({ steps: null, stepTasks: null, times: [{ id: '2', at: '21:00', on: false, days: [1, 3], projects: ['b'], tasks: { b: 'Farm' } }, { id: '1', at: '08:00', on: true, days: null, projects: ['a'], tasks: { a: null } }] });
  assert.deepEqual(planValue(draftOf(own)).times, [{ at: '08:00', on: true, days: null, projects: { a: null } }, { at: '21:00', on: false, days: [1, 3], projects: { b: 'Farm' } }]);
  assert.equal(planValue(draftOf(own)).steps, null);
});

test('one task of a saved plan can be changed or taken out without touching the rest', () => {
  const steps = saved('1', [{ a: 'x', b: null }, { a: 'y' }]);
  assert.deepEqual(tasksOf(steps).map(x => [x.id, x.task, x.together]), [['a', 'x', false], ['b', null, true], ['a', 'y', false]]);
  assert.deepEqual(planValue(withTask(steps, 2, item => { item.task = 'z'; })).steps, [{ a: 'x', b: null }, { a: 'z' }]);
  assert.deepEqual(planValue(withTask(steps, 1, item => { item.together = false; })).steps, [{ a: 'x' }, { b: null }, { a: 'y' }]);
  assert.deepEqual(planValue(withTask(steps, 0, () => false)).steps, [{ b: null }, { a: 'y' }]);
  // The times are counted from the earliest, whatever order the PC keeps them in.
  const times = saved('2', null, { times: [{ id: '1', at: '21:00', on: true, days: [1], tasks: { a: 'x', b: 'y' } }, { id: '2', at: '08:00', on: false, days: null, tasks: { b: null } }] });
  assert.deepEqual(tasksOf(times).map(x => [x.id, x.task, x.time, x.on]), [['b', null, 0, false], ['a', 'x', 1, true], ['b', 'y', 1, true]]);
  assert.deepEqual(planValue(withTask(times, 2, item => { item.task = 'z'; })).times.map(t => [t.at, t.projects]), [['08:00', { b: null }], ['21:00', { a: 'x', b: 'z' }]]);
  assert.deepEqual(planValue(withTask(times, 1, () => false)).times.map(t => t.projects), [{ b: null }, { b: 'y' }]);
});

test('tasks of one game belong next to each other, so it is opened only once', () => {
  const gameOf = id => ({ ww: 'ww', ww2: 'ww', zzz: 'zzz' })[id] ?? null, ids = draft => draft.items.map(i => `${i.id}${i.task ?? ''}${i.together ? '+' : ''}`).join(' ');
  const made = (...steps) => draftOf(saved('1', steps));
  const draft = made({ ww: '1' }, { zzz: '1' });
  addItem(draft, 'ww', '2', gameOf);
  addItem(draft, 'ww2', null, gameOf);
  addItem(draft, 'maa', null, gameOf);
  assert.deepEqual(draft.items.map(i => i.id), ['ww', 'ww', 'ww2', 'zzz', 'maa']);
  assert.deepEqual(reopened(draft, gameOf), []);
  const pair = made({ ww: '1', maa: null }, { zzz: '1' });
  addItem(pair, 'ww', '2', gameOf); // Behind both that run together.
  assert.equal(ids(pair), 'ww1 maa+ ww2 zzz1');

  const apart = made({ ww: '1' }, { zzz: '1' }, { maa: null }, { ww: '2' }, { zzz: '2' });
  assert.deepEqual(reopened(apart, gameOf), ['ww', 'zzz']);
  gather(apart, gameOf);
  assert.equal(ids(apart), 'ww1 ww2 zzz1 zzz2 maa');
  assert.deepEqual([reopened(made({ ww: '1' }, { maa: null }, { ww: '2' }), gameOf), reopened(made({ ww: '1', zzz: '1' }, { zzz: '2' }), gameOf)], [[], []]);
});

test('running a project once a day leaves out its other tasks, which is said before saving', () => {
  const draft = draftOf(saved('1', [{ a: 'x' }, { a: 'y' }, { b: null }, { b: null }], { skipDone: true }));
  assert.deepEqual(neverRun(draft), ['a']);
  draft.skipDone = false;
  assert.deepEqual(neverRun(draft), []);
});

test('projects can be added twice, moved, joined and removed', () => {
  const draft = newDraft([{ name: '计划 1' }, { name: '计划 3' }], [{ id: 'a' }]);
  assert.equal(draft.name, '计划 4');
  addItem(draft, 'b'); addItem(draft, 'a');
  assert.deepEqual(draft.items.map(i => i.id), ['a', 'a', 'b']); // The same project goes on with its game.
  moveItem(draft, draft.items[1].key, 2);
  Object.assign(draft.items[2], { task: 'Farm', together: true });
  assert.deepEqual(planValue(draft).steps, [{ a: null }, { b: null, a: 'Farm' }]);
  moveItem(draft, draft.items[2].key, 0); // The first one has nothing to run together with.
  assert.deepEqual(planValue(draft).steps, [{ a: 'Farm' }, { a: null }, { b: null }]);
  draft.items[1].together = true; // One project cannot run beside itself.
  assert.deepEqual(planValue(draft).steps, [{ a: 'Farm' }, { a: null }, { b: null }]);
  removeItem(draft, draft.items[0].key);
  assert.deepEqual(planValue(draft).steps, [{ a: null }, { b: null }]);
});

test('changing the kind of plan keeps the projects; what is missing is said before saving', () => {
  const draft = draftOf(plan());
  setOwn(draft, true);
  assert.deepEqual(planValue(draft).times[0].projects, { a: null, b: 'Daily', c: null });
  const later = nextTime(draft);
  assert.deepEqual([later.at, draft.times.length], ['08:30', 1]); // It is only offered.
  putTime(draft, later);
  putTime(draft, { ...draft.times[0], at: '07:45' });
  assert.deepEqual(draft.times.map(t => t.at), ['07:45', '08:30']);
  assert.equal(problemOf(draft), '有的时间还没有选择项目。');
  putTime(draft, { ...later, projects: { a: null } });
  assert.equal(problemOf(draft), null);
  draft.name = '  ';
  assert.match(problemOf(draft), /名字/);
  assert.equal(problemOf(newDraft([])), '请选择要运行的项目。');
  assert.equal(problemOf({ ...draftOf(plan()), times: [] }), null); // Then it only runs by hand.
});

test('days read like a week', () => {
  assert.deepEqual([null, [0, 1, 2, 3, 4, 5, 6], [5, 4, 3, 2, 1], [6, 0], [3, 1], [0]].map(daysText), ['每天', '每天', '工作日', '周末', '周一、三', '周日']);
});
