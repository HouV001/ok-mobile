// The app with a PC that can only be watched, started and stopped: no plans, no games, nothing to change.
import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';
import { APP, sleep, startPhone, waitFor } from './phone.js';

let phone;
before(async () => { phone = await startPhone(6); });
after(() => phone?.stop());
afterEach(() => assert.deepEqual(phone.crashes(), []));

test('it starts the queue there, watches it, and tells how it ended', async () => {
  phone.pc.basic = true;
  phone.pc.changed();
  await phone.fresh();
  await phone.until('开始队列');
  await phone.tap('开始队列', 1500);
  await waitFor(() => phone.pc.snapshot.queue.state === 'running', 'the queue runs');
  await phone.home();
  await waitFor(phone.isWatching, 'the run is watched', 8);
  await waitFor(() => phone.notifications().some(one => one.title.startsWith('正在运行')), 'it is told', 12);
  phone.shot('basic-watched');
  await phone.pc.demo.send({ cmd: 'stopQueue' });
  const { title } = await phone.told('done', 'the end is told');
  assert.equal(title, '队列 已停止'); // Whether it was the queue or a plan, this PC does not know.
  await waitFor(() => !phone.isWatching(), 'the watch is over', 8);
  const asked = phone.pc.asked.filter(([what]) => what === 'command').map(([, body]) => body.cmd);
  assert.deepEqual([...new Set(asked)].filter(cmd => !['startQueue', 'getScreen', 'getRuns', 'getRunPicture', 'getLog'].includes(cmd)), []);
});

test('what nobody has watched is told at the next look', async () => {
  const bettergi = () => phone.pc.snapshot.projects.find(project => project.id === 'bettergi').runState;
  await phone.fresh();
  await phone.forget();
  await phone.pc.demo.send({ cmd: 'runProject', id: 'bettergi' });
  await waitFor(() => bettergi() === 'Running', 'it runs');
  await waitFor(() => bettergi() === 'Idle', 'it ends', 40);
  await sleep(1000);
  phone.sh(`cmd jobscheduler run -f ${APP} 1`);
  assert.equal((await phone.told('done', 'it is told')).title, 'BetterGI 已完成');
});
