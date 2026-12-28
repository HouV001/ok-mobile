// The same while the phone is in its deepest sleep (Doze), as it lies on a table at night.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { sleep, startPhone, waitFor } from './phone.js';
import { afterwards, planIn } from './plan-in.js';

let phone;
before(async () => { phone = await startPhone(2); });
after(() => phone?.stop());

test('a plan wakes the phone from deep sleep', async () => {
  await phone.fresh();
  const alarm = await planIn(phone, 75);
  await phone.forget();
  phone.sh('dumpsys battery unplug; input keyevent 223; dumpsys deviceidle enable; dumpsys deviceidle force-idle');
  await sleep(1500);
  assert.equal(phone.sh('dumpsys deviceidle get deep'), 'IDLE');

  await waitFor(() => phone.pc.snapshot.queue.state === 'running', 'the plan starts', 130);
  const started = Date.now();
  assert.equal((await phone.told('starts', 'the start is told', 40)).title, '计划「每日清单」开始了');
  assert.ok(Date.now() - started < 20000, `${Date.now() - started} ms`);
  await afterwards(phone, alarm);
  assert.deepEqual(phone.crashes(), []);
});
