// What the tests of plans have in common.
import assert from 'node:assert/strict';
import { hourMinute, waitFor } from './phone.js';

/** Moves the daily plan to a full minute that is at least so many seconds away, and waits until the phone has heard of it. */
export async function planIn(phone, seconds) {
  const before = phone.alarm(), at = hourMinute(new Date(Date.now() + seconds * 1000)), [time] = phone.pc.snapshot.schedule.plans[0].times;
  await phone.pc.demo.send({ cmd: 'setTime', plan: 'daily', time: time.id, at, on: true });
  return waitFor(() => { const now = phone.alarm(); return now !== before && now; }, 'the phone sets an alarm for the plan');
}

/** The end of a plan that was told when it began. @param alarm The alarm that has gone off. */
export async function afterwards(phone, alarm) {
  assert.ok(phone.alarm() && phone.alarm() !== alarm, 'the next alarm is set');
  await waitFor(() => phone.pc.snapshot.queue.state === 'idle', 'the plan ends', 90);
  assert.match((await phone.told('done', 'the end is told')).title, /^计划「每日清单」 跑完了/);
  await waitFor(() => phone.notifications().length === 1, 'the end takes the place of the start', 5);
  await waitFor(() => !phone.isWatching(), 'the watch is over', 8);
  assert.deepEqual(phone.awakeFor(), []);
}
