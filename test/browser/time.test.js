// Setting a time: two wheels in the sheet, one button that says 确认, nothing of the system in between.
import { run } from './browser.js';

run('setting a time', async ({ page, check, sleep, textOf, shot }) => {
  const click = async (js, wait = 250) => {
    if (!(await page.eval(`(()=>{const e=${js}; if(!e||e.disabled) return false; e.click(); return true})()`))) throw new Error('cannot click ' + js);
    await sleep(wait);
  };
  const js = e => page.eval(e),
    wheel = i => `document.querySelectorAll('#time-at .wheel')[${i}]`,
    shown = () =>
      js(
        `[0,1].map(i=>{const w=document.querySelectorAll('#time-at .wheel')[i];return w.children[Math.round(w.scrollTop/w.firstElementChild.offsetHeight)].textContent}).join(':')`
      );
  const touch = (type, x, y) => page.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const drag = async (i, rows) => {
    const [x, y] = await js(`(()=>{const r=${wheel(i)}.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`);
    await touch('touchStart', x, y);
    for (let n = 1; n <= 12; n++) {
      await touch('touchMove', x, y - (rows * 48 * n) / 12);
      await sleep(20);
    }
    await sleep(120);
    await touch('touchEnd');
    await sleep(600);
  };
  await click(`document.querySelector('.tabs [data-tab="plans"]')`);
  const before = await js(`document.querySelector('#plans .time-button strong').textContent`);
  await click(`document.querySelector('#plans .time-button')`, 400);
  check('the wheels stand at the time of the plan', (await shown()) === before, [await shown(), before]);
  check(
    'there is one button, and it says 确认',
    (await textOf('time-save')) === '确认' && !(await js(`!!document.querySelector('input[type=time]')`))
  );
  await shot('k1-time');
  const h = +before.slice(0, 2),
    m = +before.slice(3),
    two = n => String(n).padStart(2, '0');
  await drag(0, 1);
  check('dragging up by a row is an hour later', (await shown()) === `${two((h + 1) % 24)}:${two(m)}`, await shown());
  await drag(1, -3);
  check('the minutes turn past 00', (await shown()) === `${two((h + 1) % 24)}:${two((m + 57) % 60)}`, await shown());
  check(
    'a wheel that rests stands in its middle round',
    await js(
      `[0,1].every(i=>{const w=document.querySelectorAll('#time-at .wheel')[i],n=w.children.length/3,at=Math.round(w.scrollTop/48);return at>=n&&at<2*n})`
    )
  );
  await js(`(()=>{const w=${wheel(1)};w.children[Math.round(w.scrollTop/48)+1].click()})()`);
  await sleep(700);
  check('a tap on the next number takes it', (await shown()) === `${two((h + 1) % 24)}:${two((m + 58) % 60)}`, await shown());
  await js(`${wheel(0)}.focus()`);
  for (const key of ['ArrowDown', 'ArrowDown']) await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key });
  await sleep(300);
  check(
    'arrow keys work, and a screen reader hears the value',
    (await js(`${wheel(0)}.getAttribute('aria-valuetext')`)) === two((h + 23) % 24) &&
      (await shown()) === `${two((h + 23) % 24)}:${two((m + 58) % 60)}`,
    [await js(`${wheel(0)}.getAttribute('aria-valuetext')`), await shown()]
  );
  const wanted = await shown();
  await click(`document.getElementById('time-save')`, 900);
  check(
    '确认 changes the plan',
    !(await js(`document.getElementById('time').open`)) &&
      (await js(`[...document.querySelectorAll('#plans .plan')[0].querySelectorAll('.time-button strong')].map(e=>e.textContent).join()`)) === wanted,
    wanted
  );
  await click(`document.querySelector('#plans .time-button')`, 400);
  await drag(0, 2);
  await click(`document.querySelector('#time .close')`, 700);
  check('closing the sheet changes nothing', (await js(`document.querySelector('#plans .time-button strong').textContent`)) === wanted);
  // A new time only belongs to the plan once it is confirmed.
  await click(`document.querySelector('#plans .plan-edit')`, 400);
  const times = () => js(`document.querySelectorAll('#editor-times li').length`);
  await click(`document.getElementById('editor-add-time')`, 400);
  check('one that is new cannot be removed yet', await js(`document.getElementById('time-remove').hidden`));
  await click(`document.querySelector('#time .close')`);
  check('closed without 确认, it is not there', (await times()) === 1);
  await click(`document.getElementById('editor-add-time')`, 400);
  await click(`document.getElementById('time-save')`, 400);
  check('with it, it is', (await times()) === 2);
  await shot('k2-editor');
  await click(`document.querySelector('#plan-editor .close')`);
  // Tasks of one game.
  const tasks = () =>
      js(`[...document.querySelectorAll('#plans .plan')[0].querySelectorAll(':scope > .plan-tasks .plan-task strong')].map(e=>e.textContent).join()`),
    pick = async (a, b) => {
      await click(`document.querySelector('#plans .plan-add')`);
      await click(`[...document.querySelectorAll('#options .option')].find(e=>e.textContent.includes('${a}'))`, 600);
      await click(`[...document.querySelectorAll('#options .option')].find(e=>e.textContent.includes('${b}'))`, 900);
    };
  await pick('OK-WW', '无音区');
  check('a second task of a game goes next to the first', (await tasks()).startsWith('OK-WW,OK-WW,三月七小助手'), await tasks());
  check('so there is nothing to put right', await js(`document.querySelector('#plans .plan-scattered').hidden`));
});
