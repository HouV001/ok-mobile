// What belongs to the app itself: several PCs, looks, languages, a new version, and the wheels for a time under a finger.
import assert from 'node:assert/strict';
import { after, afterEach, before, test } from 'node:test';
import { APP, OTHER_ADDRESS, PC_ADDRESS, sleep, startPhone, STOPPED, waitFor } from './phone.js';

let phone;
before(async () => { phone = await startPhone(4); });
after(() => phone?.stop());
afterEach(() => assert.deepEqual(phone.crashes(), []));

const pcs = () => JSON.parse(phone.saved().match(/name="pcs">(\[.*?\])</)[1]);
const current = () => pcs().find(pc => pc.id === phone.saved().match(/name="current">([^<]+)</)[1]).name;
const scrollDown = async () => { phone.sh('input swipe 540 1700 540 300 200'); await sleep(900); };

test('another PC is paired by typing its address and code, and can be removed again', async () => {
  await phone.fresh();
  await phone.tap('设置');
  await phone.tap('添加电脑', 900);
  await phone.until('配对码');
  const field = n => phone.see().filter(one => one.kind.endsWith('EditText'))[n];
  await phone.tap(field(0), 300);
  phone.sh(`input text ${OTHER_ADDRESS}`);
  await phone.tap(field(1), 300);
  phone.sh('input text 123456; input keyevent 66');
  await phone.until('已连接 STUDY');
  assert.equal(current(), 'STUDY');

  await phone.tap('已连接', 700); // The connection at the top.
  await phone.until('切换电脑');
  await phone.tap('GAMING-PC', 900);
  await waitFor(() => current() === 'GAMING-PC', 'it switches');
  phone.end();
  await phone.open();
  await phone.until('GAMING-PC');
  assert.ok(phone.pc.languages.has('zh-Hans'));

  await phone.tap('设置');
  await phone.tap(/^管理 STUDY/, 900);
  await phone.tap(/^删除这台电脑$/, 900);
  await phone.tap(phone.see().filter(one => one.text === '删除').pop(), 1500);
  await waitFor(() => phone.other.asked.some(([what]) => what === 'leave'), 'the PC is told', 10);
  assert.deepEqual(pcs().map(pc => pc.name), ['GAMING-PC']);
});

test('the theme is kept, and the screen stays on during a run', async () => {
  const staysOn = () => /KEEP_SCREEN_ON/.test(phone.sh(`dumpsys window windows | grep -A40 '${APP}/' | grep -E ' fl=|KEEP_SCREEN_ON' | head -2`));
  await phone.fresh();
  await phone.tap('设置');
  await phone.tap('外观');
  await phone.tap('深色', 1200);
  phone.end();
  await phone.open();
  phone.shot('dark');
  assert.match(phone.saved(), /"theme":"dark"/);

  await phone.tap('设置');
  await scrollDown();
  await phone.tap('运行时屏幕常亮');
  await phone.tap('运行', 500);
  await phone.tap('手动队列', 600);
  await phone.tap('开始队列', 1500);
  await waitFor(() => phone.pc.snapshot.queue.state === 'running', 'the queue runs');
  await waitFor(staysOn, 'the screen stays on', 5);
  await phone.pc.demo.send({ cmd: 'stopQueue' });
  await waitFor(() => !staysOn(), 'and may go off afterwards', 20);
});

test('in English everything is in English, notifications included', async () => {
  await phone.fresh();
  await phone.tap('设置');
  await phone.tap('语言');
  await phone.tap('English', 1200);
  await phone.until('Use English on the PC');
  await phone.tap('Change both', 1000);
  await phone.until('Settings');
  assert.equal(phone.pc.language, 'en');
  await phone.tap('Run', 500);
  await phone.tap('Start the queue', 1500);
  await waitFor(() => phone.pc.snapshot.queue.state === 'running', 'the queue runs');
  await phone.home();
  await waitFor(() => phone.notifications().some(one => /^Running/.test(one.title)), 'it is told', 12);
  assert.ok(phone.pc.languages.has('en'));
  await phone.pc.demo.send({ cmd: 'stopQueue' });
  assert.equal((await phone.told('done', 'the end is told')).title, 'The queue was stopped');
});

test('a new version, the help and the source code are in the settings', async () => {
  const opened = address => waitFor(() => phone.sh('logcat -d -b all | grep "START u0"').includes(`dat=${address}`), address, 8);
  phone.pc.offered = '99.0.0';
  await phone.fresh();
  await phone.tap('设置');
  await scrollDown();
  await phone.tap('源代码', 1500);
  await opened('https://github.com/');
  phone.launch(); // Back to the page as it was left.
  await phone.tap('OK-Mobile 版本', 800);
  await phone.tap('去下载', 1500);
  await opened(`http://${PC_ADDRESS}:5181/`); // Android leaves out of its log what comes after that.
});

test('one can be sent to see whether it pops up, and is listed with the others', async () => {
  await phone.fresh();
  await phone.tap('设置');
  await phone.tap('检查通知', 900);
  await phone.tap('发一条试试', 600);
  const { title, onTop } = await phone.told('done', 'one is sent', 5);
  assert.deepEqual([title, onTop], ['通知会这样弹出来', true]);
  phone.shot('tried');
  await phone.tap('弹出来了');
  await phone.until('能弹出来，没有问题。');
  await waitFor(() => !phone.notifications().length, 'it goes away by itself', 30);
});

test('a phone that has held the app still for long says so once, and what to do about it', async () => {
  phone.sh(`cmd deviceidle whitelist -${APP}`);
  await phone.fresh();
  phone.end();
  phone.sh(`sed -i 's#</map>#<string name="held">${Date.now() - 60000} 900000</string><boolean name="heldLong" value="true" /></map>#' /data/data/${APP}/shared_prefs/pc.xml`);
  await phone.open();
  await phone.until(STOPPED);
  await phone.tap('去解决', 900);
  await phone.until(/最近一次停下来：.*停了 15 分/);
  await phone.tap(/^允许后台运行/, 1500);
  await phone.tap(/^(Allow|允许)$/i, 1500);
  await phone.until(/^允许后台运行.*已允许$/);
  phone.shot('may-stay');
  for (const step of [/^电池里的后台限制/, /^自启动/]) {
    await phone.tap(step, 2500);
    assert.ok(phone.see().some(one => one.of === 'com.android.settings'), phone.texts().join('|'));
    phone.sh('input keyevent 4');
    await phone.until('检查通知');
  }
  phone.end();
  await phone.open();
  assert.equal(phone.find(STOPPED), undefined);
});

test('a time is set with two wheels and 确认', async () => {
  const time = () => phone.pc.snapshot.schedule.plans[0].times[0].at;
  await phone.fresh();
  await phone.tap('计划', 800);
  await phone.tap(phone.see().find(one => /^\d\d:\d\d/.test(one.text) && one.top > 500), 1200);
  assert.ok(phone.find('确认') && phone.see().every(one => one.of === APP), 'nothing of the system in between');
  // One row is 48 CSS pixels, and the screen has 2.625 pixels for each. The wheels are left and right of the middle.
  const row = 48 * 2.625, before = time(), y = Math.round(phone.find('开始时间').bottom + row * 1.5 + 20);
  phone.sh(`input swipe 410 ${y} 410 ${Math.round(y - row)} 1200`); // Slowly, so it does not roll on.
  await sleep(1200);
  phone.shot('wheels');
  phone.sh(`input swipe 670 ${y} 670 ${y - 500} 90`);
  await sleep(1800);
  await phone.tap('确认', 1500);
  const [hour, minute] = before.split(':').map(Number), [newHour, newMinute] = time().split(':').map(Number);
  assert.equal(newHour, (hour + 1) % 24, 'one row is an hour');
  assert.notEqual(newMinute, minute, 'a quick swipe rolls on');
  assert.equal(phone.find('确认'), undefined);
});
