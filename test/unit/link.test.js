import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createPcLink } from '../../web/src/pc/link.js';
import { project, snapshot } from './helpers.js';

/** A PC whose answers the test gives one by one, and a page that can be hidden. */
function setUp() {
  const asked = [], waits = [], events = [];
  const page = Object.assign(new EventTarget(), { hidden: false });
  const link = createPcLink({ id: 'one', name: 'PC', label: '', address: '100.64.0.1' }, {
    page, say: (what, body) => new Promise((resolve, reject) => asked.push({ what, body, resolve, reject })),
    wait: ms => new Promise(resolve => waits.push({ ms, resolve }))
  });
  link.subscribe(e => events.push(e));
  const settle = () => new Promise(resolve => setTimeout(resolve));
  const answer = async reply => { asked.at(-1).resolve(reply); await settle(); };
  const show = hidden => { page.hidden = hidden; page.dispatchEvent(new Event('visibilitychange')); };
  return { link, asked, waits, events, answer, settle, show, last: () => events.at(-1) };
}
const state = (rev, more = {}) => ({ ok: true, rev, time: 't', snapshot: snapshot([project('a')], {}, more) });

test('asks for the next state from the last one it got, and an answer without news changes nothing', async () => {
  const { link, asked, events, answer } = setUp();
  link.open();
  await answer(state('x.1'));
  assert.equal(asked.at(-1).body.after, 'x.1');
  const before = events.length;
  await answer({ ok: true, rev: 'x.1', time: 't' });
  assert.deepEqual([events.length, asked.length, asked.at(-1).body.after], [before, 3, 'x.1']);
});

test('one missed answer is not an outage; the second one is, with the reason, and it goes on trying', async () => {
  const { link, asked, waits, answer, settle, last } = setUp();
  link.open();
  await answer(state('x.1'));
  await answer({ ok: false, error: '连接中断了' });
  assert.equal(last().status, 'online');
  waits.at(-1).resolve(); await settle();
  await answer({ ok: false, error: '手机上的 Tailscale 没有打开' });
  assert.deepEqual([last().status, last().reason, last().snapshot.projects.length], ['offline', '手机上的 Tailscale 没有打开', 1]);
  assert.ok(waits.at(-1).ms > waits[0].ms);
  waits.at(-1).resolve(); await settle();
  assert.equal(asked.at(-1).body.after, ''); // Everything anew: the PC may have been restarted.
  await answer(state('y.1'));
  assert.deepEqual([last().status, last().reason], ['online', null]);
});

test('a PC that never answered is reported at once', async () => {
  const { link, answer, last } = setUp();
  link.open();
  await answer({ ok: false, error: '连不上电脑' });
  assert.deepEqual([last().status, last().reason, last().snapshot], ['offline', '连不上电脑', null]);
});

test('a phone the PC has removed stops asking', async () => {
  const { link, asked, waits, answer, last, show } = setUp();
  link.open();
  await answer({ ok: false, forgotten: true, error: '电脑不认识这部手机' });
  assert.deepEqual([last().status, last().lost, waits.length], ['offline', true, 0]);
  show(false);
  assert.equal(asked.length, 1);
});

test('hidden it rests; back in front it asks afresh and ignores what the old line still brings', async () => {
  const { link, asked, answer, settle, show, last } = setUp();
  link.open();
  await answer(state('x.1'));
  const old = asked.at(-1);
  show(true);
  show(false);
  assert.deepEqual([asked.length, asked.at(-1).body.after], [3, '']);
  await answer(state('x.5', { today: 'new' }));
  old.resolve(state('x.2', { today: 'old' })); await settle();
  assert.equal(last().snapshot.today, 'new');
  show(true);
  await answer({ ok: true, rev: 'x.5', time: 't' });
  assert.equal(asked.length, 4);
});

test('after closing, nothing arrives any more', async () => {
  const { link, asked, events, answer, show } = setUp();
  link.open();
  const before = events.length;
  link.close();
  await answer(state('x.1'));
  show(false);
  assert.deepEqual([events.length, asked.length], [before, 1]);
});

test('a change is done when the page has the state it is part of, or after a while without one', async () => {
  const { link, asked, waits, answer, settle } = setUp();
  const change = async rev => {
    const change = { done: false };
    void link.send({ cmd: 'setPlan' }).then(() => { change.done = true; });
    asked.at(-1).resolve({ ok: true, rev });
    asked.splice(-1);
    await settle();
    return change;
  };
  link.open();
  await answer(state('x.1'));
  const late = await change('x.3');
  await answer(state('x.2')); // Something else has changed.
  assert.equal(late.done, false);
  await answer(state('x.3'));
  assert.equal(late.done, true);
  assert.equal((await change('x.3')).done, true); // The state was quicker than the answer.
  const never = await change('y.1'); // OK-Manager was started again, and its numbers begin anew.
  assert.equal(never.done, false);
  waits.at(-1).resolve();
  await settle();
  assert.equal(never.done, true);
});

test('commands go through as they are, to the PC they are for, and its answer comes back', async () => {
  const { link, asked, answer } = setUp();
  const sent = link.send({ cmd: 'runProject', id: 'a' });
  assert.deepEqual([asked[0].what, asked[0].body], ['command', { pc: 'one', command: { cmd: 'runProject', id: 'a' } }]);
  await answer({ ok: false, error: '有任务正在运行' });
  assert.equal((await sent).error, '有任务正在运行');
});
