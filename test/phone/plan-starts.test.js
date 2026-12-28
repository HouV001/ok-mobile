// A plan that the PC starts by itself: the phone wakes in time, and tells its start and its end.
import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';
import { APP, sleep, startPhone, STOPPED, waitFor } from './phone.js';
import { afterwards, planIn } from './plan-in.js';

let phone;
before(async () => { phone = await startPhone(1); });
after(() => phone?.stop());
afterEach(() => assert.deepEqual(phone.crashes(), []));

test('its start and its end are told although the app is not running', async () => {
  await phone.fresh();
  const alarm = await planIn(phone, 65);
  await phone.forget();
  assert.deepEqual([phone.isRunning(), phone.isWatching(), phone.notifications()], [false, false, []]);

  await waitFor(() => phone.pc.snapshot.queue.state === 'running', 'the plan starts', 130);
  const started = Date.now(), told = await phone.told('starts', 'the start is told', 30);
  assert.ok(Date.now() - started < 10000, `${Date.now() - started} ms`);
  phone.shot('plan-started');
  assert.equal(told.title, '计划「每日清单」开始了');
  assert.match(told.text, /^OK-WW 每日任务、三月七小助手 完整运行、MAA、绝区零一条龙/);
  assert.equal(told.onTop, true);
  await phone.told('now', 'the run is watched');
  await afterwards(phone, alarm);
});

test('in the app a line on the page says so, and there is no notification', async () => {
  await phone.fresh();
  await phone.tap('游戏');
  await planIn(phone, 62);
  await waitFor(() => phone.pc.snapshot.queue.state === 'running', 'the plan starts', 130);
  await phone.until('计划「每日清单」开始了。', 6);
  assert.deepEqual(phone.notifications(), []);
  await phone.home();
  await waitFor(phone.isWatching, 'the run is watched', 8);
  await sleep(2500);
  assert.equal(phone.notifications().some(one => one.channel === 'starts'), false, 'it has been seen in the app');
});

test('the alarm follows the switch, and comes back when the app was ended by force', async () => {
  await phone.fresh();
  assert.ok(phone.alarm());
  phone.end();
  await sleep(500);
  assert.equal(phone.alarm(), '');
  await phone.open();
  assert.ok(phone.alarm());
  await phone.tap('设置');
  await phone.tap('通知我', 1000);
  assert.equal(phone.alarm(), '');
  await phone.tap('通知我', 1200);
  assert.ok(phone.alarm());
});

test('a plan the phone slept through is a reason to say what is wrong, once', async () => {
  await phone.fresh();
  phone.end();
  // As if a plan had been due ten minutes ago, and no alarm had come.
  phone.sh(`sed -i -E 's/(name="next:[^"]+" value=")[0-9]+/\\1${Date.now() - 600000}/; s/(name="woken" value=")[0-9]+/\\10/' /data/data/${APP}/shared_prefs/pc.xml`);
  await phone.open();
  await phone.until(STOPPED);
  await phone.tap('知道了', 900);
  phone.end();
  await phone.open();
  assert.equal(phone.find(STOPPED), undefined);
});
