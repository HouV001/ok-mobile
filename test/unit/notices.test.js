import assert from 'node:assert/strict';
import { test } from 'node:test';
import { popView, stayView, toldView } from '../../web/src/logic/view-notices.js';
import { lasting } from '../../web/src/logic/time.js';

const phone = (more = {}) => ({ shown: true, pops: true, quiet: false, stays: true, maker: 'google', held: null, told: [], ...more });
const acts = view => view.buttons.map(b => b.act + (b.main ? '!' : ''));
const NOON = new Date(2026, 11, 28, 12, 20).getTime(); // By the clock of the phone.

test('whether a notification pops up only the user can see, so one is sent and they are asked', () => {
  const at = tried => popView(phone(), tried);
  assert.deepEqual(acts(at(null)), ['try!']);
  assert.deepEqual([at('sent').text, acts(at('sent'))], ['刚发了一条。看到它从屏幕上方弹出来了吗？', ['unseen', 'seen!']]);
  assert.deepEqual([at('seen').tone, acts(at('seen'))], ['good', ['try']]);
  assert.deepEqual([at('unseen').tone, acts(at('unseen'))], ['bad', ['try', 'pop!']]);
  assert.deepEqual(acts(at('opened')), ['pop', 'try!'], 'back from the settings the next step is to try again');
});

test('it says where to look, in the words of the phone', () => {
  assert.match(popView(phone({ maker: 'vivo' }), 'unseen').text, /「提醒方式」.*「悬浮通知」/);
  assert.match(popView(phone(), 'unseen').text, /「横幅通知」/);
  assert.match(popView(phone({ quiet: true, maker: 'vivo' }), 'unseen').text, /勿扰/);
});

test('what Android itself does not allow is said without trying', () => {
  assert.deepEqual([popView(phone({ shown: false }), null).tone, acts(popView(phone({ shown: false }), 'sent'))], ['bad', ['pop!']]);
  assert.deepEqual([popView(phone({ pops: false }), null).tone, acts(popView(phone({ pops: false }), null))], ['bad', ['try', 'pop!']]);
});

test('a phone with only the switch of Android needs one step', () => {
  const at = stays => stayView(phone({ stays }), NOON);
  assert.deepEqual(at(true), { text: '离开 App 以后，它会继续看着任务。', held: null, steps: [{ act: 'stay', label: '允许后台运行', hint: '', state: '已允许' }] });
  assert.deepEqual([at(false).steps.map(step => step.act), at(false).steps[0].state], [['stay'], '']);
  assert.match(at(false).text, /请允许它在后台运行/);
});

test('most makers have two more, and vivo gets its own words', () => {
  const at = more => stayView(phone(more), NOON).steps;
  assert.deepEqual(at({ maker: 'vivo' }).map(step => step.act), ['stay', 'battery', 'start']);
  assert.match(at({ maker: 'vivo' })[1].hint, /后台耗电管理.*允许后台高耗电.*Tailscale/);
  assert.match(at({ maker: 'xiaomi' })[1].hint, /不限制/);
  assert.match(at({ maker: 'xiaomi' })[2].hint, /自启动/);
});

test('a phone that has held the app still is told so, with the time', () => {
  const at = held => stayView(phone({ held }), NOON);
  assert.equal(at({ at: NOON - 5 * 60000, ms: 62000 }).held, '最近一次停下来：今天 12:15，停了 1 分 2 秒。');
  assert.match(at({ at: NOON - 86400000, ms: 240000 }).held, /昨天 12:20，停了 4 分。/);
  assert.equal(at({ at: NOON, ms: 60000 }).steps.length, 3, 'whoever made it');
});

test('what was sent is listed with its time, even when the phone has not shown it', () => {
  assert.deepEqual(toldView(phone({ told: [{ at: NOON - 120000, title: '计划「计划 1」 跑完了' }, { at: NOON - 40 * 86400000, title: 'x' }] }), NOON).map(({ when, title }) => [when, title]),
    [['今天 12:18', '计划「计划 1」 跑完了'], ['11月18日 12:20', 'x']]);
});

test('how long something took', () => {
  assert.deepEqual([400, 59000, 60000, 62000, 3600000, 3 * 3600000 + 5 * 60000].map(lasting), ['0 秒', '59 秒', '1 分', '1 分 2 秒', '1 小时 0 分', '3 小时 5 分']);
});
