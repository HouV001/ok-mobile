// What the phone tells while the app is not open: a run that goes on, and how it ended.
import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';
import { APP, sleep, startPhone, STOPPED, waitFor } from './phone.js';

let phone;
before(async () => { phone = await startPhone(0); });
after(() => phone?.stop());
afterEach(() => assert.deepEqual(phone.crashes(), []));

const bettergi = () => phone.pc.snapshot.projects.find(project => project.id === 'bettergi').runState;
const queue = () => phone.pc.snapshot.queue.state;

/** Lets the PC run something and leaves the app, which goes on watching. */
async function runAndLeave(command, runs) {
  await phone.pc.demo.send(command);
  await waitFor(runs, 'it runs');
  await sleep(700);
  await phone.home();
  await waitFor(phone.isWatching, 'the run is watched', 8);
}

test('a run is watched after leaving the app, and its end is told at once', async () => {
  await phone.fresh();
  phone.pc.slow = 1500; // A PC writes a run down a moment after it has ended.
  await runAndLeave({ cmd: 'runProject', id: 'bettergi' }, () => bettergi() === 'Running');
  await sleep(1200);
  assert.deepEqual(phone.notifications(), [{ title: '正在运行 BetterGI', text: '默认实例', channel: 'now', onTop: false }]);
  await waitFor(() => bettergi() === 'Idle', 'the run ends', 40);
  const ended = Date.now();
  assert.deepEqual(await phone.told('done', 'the result is told'), { title: 'BetterGI 已完成', text: '默认实例', channel: 'done', onTop: true });
  assert.ok(Date.now() - ended < 6000, `${Date.now() - ended} ms`);
  phone.shot('result');
  await waitFor(() => !phone.isWatching(), 'the watch is over', 8);
  assert.deepEqual(phone.awakeFor(), []);
});

test('a tap on it leads to the run, and later to the history', async () => {
  await phone.fresh();
  await phone.tap('设置');
  await runAndLeave({ cmd: 'runPlan', plan: 'daily' }, () => queue() === 'running');
  await sleep(1500);
  phone.sh('cmd statusbar expand-notifications');
  await sleep(1300);
  await phone.tap(/^正在运行/, 2000);
  await phone.until('停止计划');
  assert.equal(phone.isWatching(), false);
  assert.deepEqual(phone.notifications(), []);

  await phone.home();
  await waitFor(phone.isWatching, 'it is watched again', 8);
  await waitFor(() => queue() === 'idle', 'the plan ends', 90);
  const { title, text } = await phone.told('done', 'the result is told');
  assert.equal(title, '计划「每日清单」 跑完了，1 个失败');
  assert.match(text, /^绝区零一条龙：运行超过 60 分钟/);
  phone.sh('cmd statusbar expand-notifications');
  await sleep(1300);
  await phone.tap(/^计划「每日清单」 跑完了/, 1800);
  await phone.until('7 天跑了');
  assert.deepEqual(phone.notifications(), []);
});

test('while the app is open there are no notifications', async () => {
  await phone.fresh();
  await phone.tap('手动队列');
  await phone.tap('开始队列', 1500);
  await waitFor(() => queue() === 'running', 'the queue runs');
  assert.deepEqual([phone.notifications(), phone.isWatching()], [[], false]);
});

test('Android is asked for permission when somebody wants to be told', async () => {
  await phone.fresh({ prefs: { notify: false }, connected: false });
  phone.sh(`pm revoke ${APP} android.permission.POST_NOTIFICATIONS`);
  await phone.open();
  await phone.tap('设置');
  await phone.tap('通知我', 1200);
  await phone.tap(/^(Allow|允许)$/i, 1200);
  assert.match(phone.saved(), /"notify":true/);
  assert.match(phone.sh(`dumpsys jobscheduler ${APP}`), /RunCheck/);
});

test('a run that nobody watched is told at the next look, and only once', async () => {
  const look = async () => { phone.sh(`cmd jobscheduler run -f ${APP} 1`); await sleep(2500); };
  await phone.fresh();
  await phone.home();
  await sleep(1200);
  assert.deepEqual([phone.notifications(), phone.isWatching()], [[], false]);
  await phone.pc.demo.send({ cmd: 'runProject', id: 'bettergi' });
  await waitFor(() => bettergi() === 'Running', 'it runs');
  await waitFor(() => bettergi() === 'Idle', 'it ends', 40);
  await look();
  assert.deepEqual(phone.notifications().map(one => one.title), ['BetterGI 已完成']);
  await look();
  assert.equal(phone.notifications().length, 1);
  await phone.open();
  await phone.home();
  await look();
  assert.deepEqual(phone.notifications(), []);
});

test('when the phone has ended the app during a run, the app says so, once', async () => {
  await phone.fresh();
  await runAndLeave({ cmd: 'startQueue' }, () => queue() === 'running');
  phone.sh(`kill -9 $(pidof ${APP})`);
  phone.end();
  await sleep(1500);
  assert.deepEqual([phone.notifications(), phone.isWatching()], [[], false]);
  await phone.pc.demo.send({ cmd: 'stopQueue' });
  await phone.open();
  await phone.until(STOPPED);
  await phone.tap('去解决', 900);
  await phone.until('检查通知');
  phone.sh('input keyevent 4');
  await sleep(900);
  assert.equal(phone.find(STOPPED), undefined);

  // Coming back before it is over is nothing to be told about.
  await runAndLeave({ cmd: 'startQueue' }, () => queue() === 'running');
  phone.launch();
  await sleep(1500);
  phone.end();
  await phone.open();
  assert.equal(phone.find(STOPPED), undefined);
});
