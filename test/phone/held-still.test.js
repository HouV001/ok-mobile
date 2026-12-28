// Many phones hold an app still once it is out of sight, or end it, although it is watching a run. The notification says
// "正在运行" for ever then. An alarm has to get the watch going again.
import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';
import { APP, sleep, startPhone, waitFor } from './phone.js';

let phone;
before(async () => { phone = await startPhone(5); });
after(() => phone?.stop());
afterEach(() => assert.deepEqual(phone.crashes(), []));

const queue = () => phone.pc.snapshot.queue.state;
const running = one => one.channel === 'now' && /^正在运行/.test(one.title);

/** Starts a plan, leaves the app, and lets something happen to it. Answers how long after the end of the plan that was told. */
async function lateBy(mishap) {
  await phone.fresh();
  await phone.pc.demo.send({ cmd: 'runPlan', plan: 'daily' });
  await waitFor(() => queue() === 'running', 'the plan runs');
  await sleep(700);
  await phone.home();
  await waitFor(() => phone.notifications().some(running), 'the run is watched', 12);
  await mishap();
  await waitFor(() => queue() === 'idle', 'the plan ends', 90);
  const ended = Date.now();
  assert.match((await phone.told('done', 'the end is told', 80)).title, /^计划「每日清单」 跑完了/);
  await waitFor(() => !phone.isWatching(), 'the watch is over', 8);
  assert.deepEqual([phone.notifications().length, phone.awakeFor(), phone.saved().includes('"watching"')], [1, [], false]);
  return Date.now() - ended;
}

test('a phone that holds the app still hears of the end within a minute or so', async () => {
  const late = await lateBy(async () => { await phone.hold(); await sleep(3000); assert.ok(phone.isHeld()); });
  assert.ok(late < 75000, `${late} ms`);
  assert.match(phone.saved(), /name="held">\d+ \d{5,}</, 'and the app knows about it');
});

test('so does a phone that has ended the app', async () => {
  const late = await lateBy(async () => { phone.sh(`kill -9 $(pidof ${APP})`); await sleep(500); assert.deepEqual([phone.isRunning(), phone.notifications()], [false, []]); });
  assert.ok(late < 75000, `${late} ms`);
});
