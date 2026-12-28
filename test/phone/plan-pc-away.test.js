// A PC that cannot be reached, when a plan is due and during a run.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { sleep, startPhone, waitFor } from './phone.js';
import { planIn } from './plan-in.js';

let phone;
before(async () => { phone = await startPhone(3); });
after(() => phone?.stop());

const now = () => { const { title, text } = phone.notifications().find(one => one.channel === 'now') ?? {}; return [title, text]; };

test('a PC that is gone during a run is not said to be running anything, until it is back', async () => {
  await phone.fresh();
  await phone.pc.demo.send({ cmd: 'runPlan', plan: 'daily' });
  await waitFor(() => phone.pc.snapshot.queue.state === 'running', 'the plan runs');
  await sleep(700);
  await phone.home();
  await waitFor(() => /^正在运行/.test(now()[0]), 'the run is watched', 12);
  phone.pc.leave();
  await waitFor(() => now()[0] === '连不上 GAMING-PC', 'it says that the PC is gone', 45);
  assert.equal(now()[1], '正在重试，连上以后继续看着。');
  phone.pc.away = false;
  await waitFor(() => phone.notifications().some(one => /^正在运行|跑完了/.test(one.title)), 'it goes on with the run', 20);
  await phone.told('done', 'the end is told', 60);
});

test('a plan is due and the PC does not answer: the phone waits for three minutes and then says so', async () => {
  await phone.fresh();
  await planIn(phone, 62);
  await phone.forget();
  phone.pc.close();
  assert.deepEqual((({ title, text }) => [title, text])(await phone.told('now', 'the phone waits', 130)), ['计划「每日清单」到点了', '正在等电脑开始']);
  const told = await phone.told('starts', 'it gives up', 230);
  assert.equal(told.title, '连不上 GAMING-PC');
  assert.match(told.text, /计划「每日清单」到点了，但现在连不上电脑/);
  await waitFor(() => !phone.isWatching(), 'the watch is over', 8);
  assert.deepEqual([phone.awakeFor(), phone.crashes()], [[], []]);
});
