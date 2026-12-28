import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { createDemoPc } from '../../web/src/demo/demo-pc.js';

let pc, now;
const wait = async ms => { for (let i = 0; i < ms; i += 50) { mock.timers.tick(50); await new Promise(setImmediate); } };
const send = async command => { const reply = pc.send(command); reply.catch(() => {}); await wait(400); return reply; };
const get = id => now.snapshot.projects.find(p => p.id === id);
const queue = () => now.snapshot.projects.filter(p => p.inQueue).map(p => p.id);
const results = () => now.snapshot.projects.filter(p => p.inQueue).map(p => p.queueStatus);
const clock = () => new Date().toTimeString().slice(0, 5); // Not from the snapshot: that is as old as the last change.
/** The minute after this one, as the PC would write it. */
const nextMinute = () => { const m = (+clock().slice(0, 2) * 60 + +clock().slice(3) + 1) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

beforeEach(async () => {
  mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: Date.parse('2026-12-27T04:00:00Z') });
  pc = createDemoPc();
  pc.subscribe(event => { now = event; });
  pc.open();
  await wait(800);
});
afterEach(() => { pc.close(); mock.timers.reset(); });

test('the queue runs in order, one at a time, and goes on after a failure', async () => {
  assert.equal((await send({ cmd: 'startQueue' })).ok, true);
  assert.deepEqual(results(), ['Running', 'Pending', 'Pending', 'Pending']);
  let most = 0;
  for (let i = 0; i < 70; i++) { await wait(1000); most = Math.max(most, now.snapshot.projects.filter(p => p.runState === 'Running').length); }
  assert.equal(most, 1);
  assert.deepEqual(results(), ['Succeeded', 'Succeeded', 'Failed', 'Succeeded']);
  assert.equal(now.snapshot.queue.state, 'idle');
  await send({ cmd: 'startQueue' }); // The whole queue again, finished projects included.
  assert.deepEqual(results(), ['Running', 'Pending', 'Pending', 'Pending']);
  await wait(60000);
  assert.deepEqual(results(), ['Succeeded', 'Succeeded', 'Succeeded', 'Succeeded']);
});

test('stopping the queue ends the running project and cancels the rest', async () => {
  await send({ cmd: 'startQueue' });
  await wait(17000);
  await send({ cmd: 'stopQueue' });
  assert.deepEqual([now.snapshot.queue.state, now.snapshot.queue.canStop], ['stopping', false]);
  await wait(1500);
  assert.deepEqual(results(), ['Succeeded', 'Cancelled', 'Cancelled', 'Cancelled']);
  await wait(30000);
  assert.equal(now.snapshot.queue.state, 'idle');
  assert.deepEqual((await send({ cmd: 'getRuns' })).runs[0].items.map(i => i.status), ['Succeeded', 'Cancelled', 'Cancelled', 'Cancelled']);
});

test('stopping one project lets the queue go on, and does not cut the next one short', async () => {
  await send({ cmd: 'startQueue' });
  await wait(15000); // One second before it would have finished by itself.
  await send({ cmd: 'stopProject', id: 'okww' });
  await wait(2100); // Its game is closed first.
  assert.deepEqual(results(), ['Cancelled', 'Running', 'Pending', 'Pending']);
  await wait(5000);
  assert.equal(get('m7a').runState, 'Running');
});

test('a single run keeps the queue results of the day and blocks everything else', async () => {
  await send({ cmd: 'runProject', id: 'bettergi' });
  assert.equal(now.snapshot.queue.canStart, false);
  assert.equal(now.snapshot.projects.some(p => p.canRun) || now.snapshot.schedule.plans.some(p => p.canRun), false);
  for (const cmd of [{ cmd: 'startQueue' }, { cmd: 'runProject', id: 'okww' }, { cmd: 'runPlan', plan: 'daily' }]) assert.equal((await send(cmd)).ok, false);
  await wait(15000);
  assert.deepEqual([get('bettergi').runState, get('bettergi').queueStatus], ['Idle', null]);
  assert.match(get('bettergi').message, /已完成/);
});

test('refuses what the PC would refuse', async () => {
  assert.match((await send({ cmd: 'runProject', id: 'ok-nte' })).error, /没有安装/);
  for (const cmd of [{ cmd: 'runProject', id: 'C:/evil.exe' }, { cmd: 'stopQueue' }, { cmd: 'format' }, { cmd: 'setTask', id: 'okww', key: '--exec evil' },
    { cmd: 'setPower', action: 'Format' }, { cmd: 'setTime', plan: 'daily', time: 't1', at: '25:00', on: true }, { cmd: 'cancelPower' }]) assert.equal((await send(cmd)).ok, false, cmd.cmd);
});

test('the queue can be edited: order, membership and task', async () => {
  await send({ cmd: 'moveProject', id: 'maa', before: 'okww' });
  assert.deepEqual(queue(), ['maa', 'okww', 'm7a', 'zzz-od']);
  await send({ cmd: 'moveProject', id: 'maa', before: null });
  assert.deepEqual(queue(), ['okww', 'm7a', 'zzz-od', 'maa']);
  assert.equal((await send({ cmd: 'moveProject', id: 'maa', before: 'bettergi' })).ok, false); // The other group.
  await send({ cmd: 'setInQueue', id: 'okww', on: false });
  await send({ cmd: 'setInQueue', id: 'bettergi', on: true });
  assert.deepEqual(queue(), ['m7a', 'zzz-od', 'maa', 'bettergi']);
  assert.equal(now.snapshot.projects[4].id, 'okww'); // First of those outside the queue.
  const { tasks } = await send({ cmd: 'getTasks', id: 'm7a' });
  await send({ cmd: 'setTask', id: 'm7a', key: tasks[2].key });
  assert.equal(get('m7a').task, tasks[2].label);
});

test('while the queue runs, projects can join and leave, but not the one that is running', async () => {
  await send({ cmd: 'startQueue' });
  assert.equal((await send({ cmd: 'setInQueue', id: 'okww', on: false })).ok, false);
  await send({ cmd: 'setInQueue', id: 'zzz-od', on: false });
  await send({ cmd: 'setInQueue', id: 'bettergi', on: true });
  assert.deepEqual(now.snapshot.queue.batch.sort(), ['bettergi', 'm7a', 'maa', 'okww']);
  await wait(60000);
  assert.deepEqual([get('bettergi').queueStatus, get('zzz-od').queueStatus], ['Succeeded', null]);
});

test('a plan runs its steps in order and the projects of one step together', async () => {
  assert.equal((await send({ cmd: 'runPlan', plan: 'daily' })).ok, true);
  assert.equal(now.snapshot.queue.label, '每日清单');
  await wait(17000);
  assert.deepEqual(['okww', 'm7a', 'maa', 'zzz-od'].map(id => get(id).queueStatus), ['Succeeded', 'Running', 'Running', 'Pending']);
  await wait(12000);
  assert.deepEqual(['m7a', 'maa', 'zzz-od'].map(id => get(id).queueStatus), ['Running', 'Succeeded', 'Pending']); // Waits for the whole step.
  await wait(20000);
  assert.deepEqual([now.snapshot.queue.state, now.snapshot.queue.label], ['idle', null]);
});

test('a plan starts by itself at its time, once, and a paused one never does', async () => {
  const at = nextMinute();
  await send({ cmd: 'setTime', plan: 'daily', time: 't1', at, on: true });
  assert.equal(now.snapshot.schedule.nextAt.slice(11, 16), at);
  await wait(70000);
  assert.match(now.snapshot.queue.label, /^每日清单 · \d\d-\d\d \d\d:\d\d$/);
  await wait(60000);
  assert.equal(now.snapshot.queue.state, 'idle');
  assert.notEqual(now.snapshot.schedule.nextAt.slice(0, 10), now.snapshot.time.slice(0, 10)); // Tomorrow again.
  await send({ cmd: 'setTime', plan: 'daily', time: 't1', at: nextMinute(), on: true });
  await send({ cmd: 'setSchedule', on: false });
  assert.equal(now.snapshot.schedule.nextAt, null);
  await wait(70000);
  assert.equal(now.snapshot.queue.state, 'idle');
});

test('setting a time to the current minute does not start it on the spot', async () => {
  await send({ cmd: 'setTime', plan: 'daily', time: 't1', at: clock(), on: true });
  await wait(20000);
  assert.equal(now.snapshot.queue.state, 'idle');
});

test('shutdown follows only the last timed run of the day, as on the PC', async () => {
  await send({ cmd: 'setPower', action: 'Shutdown' });
  assert.match(now.snapshot.power.note, /手动运行后不会执行/);
  await send({ cmd: 'startQueue' });
  await wait(60000);
  assert.deepEqual([now.snapshot.queue.state, now.snapshot.power.countdown], ['idle', null]);

  await send({ cmd: 'setTime', plan: 'daily', time: 't1', at: nextMinute(), on: true });
  await wait(110000);
  assert.equal(now.snapshot.power.countdown.label, '关机');
  await send({ cmd: 'cancelPower' });
  assert.equal(now.snapshot.power.countdown, null);
  await wait(60000);
  assert.equal(now.status, 'online');
});

test('without timed runs a manual queue is followed by the shutdown, and starting something cancels it', async () => {
  await send({ cmd: 'setSchedule', on: false });
  await send({ cmd: 'setPower', action: 'Shutdown' });
  assert.equal(now.snapshot.power.note, null);
  await send({ cmd: 'startQueue' });
  await wait(54000);
  assert.ok(now.snapshot.power.countdown);
  await send({ cmd: 'runProject', id: 'bettergi' });
  assert.equal(now.snapshot.power.countdown, null);
  await wait(16000);
  assert.equal(now.snapshot.power.countdown, null); // A single run is not followed by it.
  await send({ cmd: 'startQueue' });
  await wait(90000);
  assert.equal(now.status, 'offline');
  pc.open(); // Somebody switched it on again.
  await wait(800);
  assert.equal(now.status, 'online');
});

test('every run is recorded, newest first, with its pictures', async () => {
  const before = (await send({ cmd: 'getRuns' })).runs;
  assert.ok(before.length >= 6 && before.every((r, i) => i === 0 || r.startedAt <= before[i - 1].startedAt));
  assert.ok(before.every(r => r.startedAt < now.snapshot.time));
  const rev = now.snapshot.runsRev;
  await send({ cmd: 'runProject', id: 'okww' });
  await wait(17000);
  assert.notEqual(now.snapshot.runsRev, rev);
  const [run] = (await send({ cmd: 'getRuns' })).runs;
  assert.deepEqual([run.queue, run.outcome, run.items[0].title], [false, 'Succeeded', 'OK-WW']);
  assert.match((await send({ cmd: 'getRunPicture', run: run.id, item: 0 })).image, /^data:image\//);
  assert.equal((await send({ cmd: 'getRunPicture', run: run.id, item: 5 })).ok, false);
});

test('pictures belong to the current run, and only to projects that have them', async () => {
  await send({ cmd: 'runProject', id: 'okww' });
  assert.equal(get('okww').screenAt, null);
  await wait(1000);
  const first = get('okww').screenAt;
  assert.match((await send({ cmd: 'getScreen', id: 'okww' })).image, /^data:image\//);
  await wait(3500);
  assert.notEqual(get('okww').screenAt, first);
  await wait(15000);
  await send({ cmd: 'runProject', id: 'maa' });
  await wait(5000);
  assert.deepEqual([get('maa').hasScreen, get('maa').screenAt], [false, null]);
});

test('off line the phone keeps the last snapshot; the PC carries on and is seen again after reconnecting', async () => {
  await send({ cmd: 'startQueue' });
  pc.goOffline();
  await wait(20000);
  assert.deepEqual([now.status, get('okww').runState], ['offline', 'Running']);
  await assert.rejects(send({ cmd: 'stopQueue' }));
  pc.open();
  await wait(800);
  assert.deepEqual([now.status, get('okww').queueStatus], ['online', 'Succeeded']);
});

test('switched on again after a shutdown in the middle of a run, the demo starts afresh', async () => {
  await send({ cmd: 'startQueue' });
  pc.pretendShutdown();
  await wait(31000);
  assert.equal(now.status, 'offline');
  pc.open();
  await wait(60000);
  assert.deepEqual([now.status, ...results()], ['online', null, null, null, null]);
  assert.equal((await send({ cmd: 'startQueue' })).ok, true);
});

test('a demo the user has left says nothing more', async () => {
  await send({ cmd: 'startQueue' });
  const last = now;
  pc.close();
  await wait(60000);
  assert.equal(now, last);
});

const gameState = id => now.snapshot.games.find(g => g.id === id).state;

test('the game of a project is closed before the next project starts; a single run leaves it open', async () => {
  await send({ cmd: 'startQueue' });
  assert.equal(gameState('wuthering-waves'), 'open');
  await wait(16200);
  assert.equal(gameState('wuthering-waves'), 'closing');
  assert.equal(get('m7a').runState, 'Idle');
  await wait(600);
  assert.deepEqual([gameState('wuthering-waves'), gameState('star-rail'), get('m7a').runState], ['closed', 'open', 'Running']);
  await send({ cmd: 'stopQueue' });
  await wait(2500);
  assert.equal(gameState('star-rail'), 'open'); // Whoever stops the queue may want to go on playing.
  await send({ cmd: 'closeGames' });
  await wait(700);
  assert.equal(gameState('star-rail'), 'closed');
  await send({ cmd: 'runProject', id: 'okww', key: 'TacetTask' });
  assert.deepEqual([get('okww').runningTask, get('okww').task], ['无音区', '每日任务']);
  await wait(17000);
  assert.equal(gameState('wuthering-waves'), 'open');
  await send({ cmd: 'runProject', id: 'okww', closeGame: true }); // Not from the page of the game.
  await wait(17000);
  assert.equal(gameState('wuthering-waves'), 'closed');
});

test('several tasks of one game in a row open and close it once', async () => {
  const steps = [{ okww: 'TacetTask' }, { okww: 'DailyTask' }, { bettergi: null }];
  const { plan } = await send({ cmd: 'savePlan', plan: null, value: { name: '晚上', on: true, ownProjects: false, skipDone: false, times: [], steps } });
  await send({ cmd: 'runPlan', plan });
  const opened = now.snapshot.games.find(g => g.id === 'wuthering-waves').since;
  await wait(18000);
  assert.deepEqual([get('okww').runningTask, now.snapshot.games.find(g => g.id === 'wuthering-waves').since, now.snapshot.queue.items.map(i => i.state)], ['每日任务', opened, ['Succeeded', 'Running', 'Pending']]);
  await wait(17000);
  assert.deepEqual([gameState('wuthering-waves'), get('bettergi').runState], ['closed', 'Running']);
  await send({ cmd: 'stopQueue' });
  await wait(2000);
  // Closing it by hand closes it, although the next task will open it again.
  await send({ cmd: 'runPlan', plan });
  await wait(1000); // The other game is closed first.
  await send({ cmd: 'closeGame', game: 'wuthering-waves' });
  await wait(1300);
  assert.equal(gameState('wuthering-waves'), 'closing');
  await wait(1000);
  assert.deepEqual([gameState('wuthering-waves'), get('okww').runningTask], ['open', '每日任务']);
});

test('what else is open is closed before a queue starts playing, and before a single run on request', async () => {
  await send({ cmd: 'runProject', id: 'bettergi' });
  await wait(15000);
  assert.equal(gameState('genshin'), 'open');
  await send({ cmd: 'startQueue' });
  assert.deepEqual([gameState('genshin'), gameState('wuthering-waves')], ['closing', 'closed']);
  await wait(700);
  assert.deepEqual([gameState('genshin'), gameState('wuthering-waves')], ['closed', 'open']);
  await send({ cmd: 'stopQueue' });
  await wait(2000);
  await send({ cmd: 'runProject', id: 'bettergi' }); // Without asking for it, both stay.
  assert.deepEqual([gameState('genshin'), gameState('wuthering-waves')], ['open', 'open']);
  await send({ cmd: 'stopProject', id: 'bettergi' });
  await wait(2000);
  await send({ cmd: 'runProject', id: 'ok-sp-xicheng-z', closeOthers: true });
  await wait(1000);
  assert.deepEqual(['genshin', 'wuthering-waves', 'silver-palace'].map(gameState), ['closed', 'closed', 'open']);
});

test('closing a game stops what still plays it', async () => {
  await send({ cmd: 'startQueue' });
  await send({ cmd: 'closeGame', game: 'wuthering-waves' });
  await wait(2500);
  assert.deepEqual([get('okww').queueStatus, gameState('wuthering-waves'), get('m7a').runState], ['Cancelled', 'closed', 'Running']);
});

test('without the option, games stay open', async () => {
  await send({ cmd: 'setOption', key: 'closeGames', value: false });
  await send({ cmd: 'startQueue' });
  await wait(17000);
  assert.deepEqual([gameState('wuthering-waves'), get('m7a').runState], ['open', 'Running']);
});

test('a plan can be made, changed and removed, and runs the tasks it names', async () => {
  const value = { name: '晚上', on: true, ownProjects: false, skipDone: false, times: [{ at: '23:10', on: true, days: [0], projects: null }], steps: [{ okww: 'TacetTask' }, { bettergi: null }] };
  const { plan } = await send({ cmd: 'savePlan', plan: null, value });
  const saved = () => now.snapshot.schedule.plans.find(p => p.id === plan);
  assert.deepEqual([saved().name, saved().steps, saved().times[0].days], ['晚上', [['okww'], ['bettergi']], [0]]);
  assert.equal((await send({ cmd: 'savePlan', plan, value: { ...value, steps: [{ gone: null }] } })).ok, false);
  assert.equal((await send({ cmd: 'savePlan', plan, value: { ...value, name: '夜里' } })).plan, plan);
  await send({ cmd: 'runPlan', plan });
  assert.equal(get('okww').runningTask, '无音区');
  await send({ cmd: 'stopQueue' });
  await send({ cmd: 'removePlan', plan });
  assert.equal(saved(), undefined);
});

test('settings are kept, and only values that fit are taken', async () => {
  const set = (key, value, page = 'instance:daily', id = 'bettergi') => send({ cmd: 'setSetting', id, page, key, value });
  assert.equal((await set('MinResinToKeep', 40)).ok, true);
  assert.equal((await set('MinResinToKeep', 400)).ok, false);
  assert.equal((await set('_enabled', false, 'AutoCombatTask', 'okww')).ok, true);
  const { pages } = await send({ cmd: 'getSettings', id: 'bettergi' });
  assert.equal(pages[0].settings.find(s => s.key === 'MinResinToKeep').value, 40);
  await send({ cmd: 'runProject', id: 'bettergi' });
  assert.match((await set('MinResinToKeep', 20)).error, /正在运行/);
});

test('a project can be added; it shows up once it is installed', async () => {
  await send({ cmd: 'addProject', key: 'ok-spa' });
  assert.equal(now.snapshot.installs[0].id, 'ok-spa');
  await wait(6500);
  assert.equal(get('ok-spa').version, 'v1.0.0');
  assert.deepEqual(now.snapshot.games.find(g => g.id === 'silver-palace').offers.map(o => o.id), ['ok-sp']);
  await send({ cmd: 'addProject', key: 'ok-sp' });
  await send({ cmd: 'cancelInstall', key: 'ok-sp' });
  await wait(7000);
  assert.equal(get('ok-sp'), undefined);
});
