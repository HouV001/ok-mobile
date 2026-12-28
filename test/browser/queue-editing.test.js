// Changing the queue: dragging, arrow keys, switches, and the task of a project.
import { run } from './browser.js';

run('editing the queue', async ({ page, check, sleep, textOf, shot }) => {
  const order = () => page.eval("[...document.querySelectorAll('#queued li strong')].map(e=>e.textContent).join()");
  await page.tap('#edit');
  await page.eval('scrollTo(0, 300)');
  await sleep(100); // Away from the lower edge, where dragging scrolls the page.
  const g = await page.eval(
    "(()=>{const r=[...document.querySelectorAll('#queued .grip')].map(e=>e.getBoundingClientRect());return r.map(q=>[q.x+q.width/2,q.y+q.height/2])})()"
  );
  const touch = (type, x, y) => page.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', ...g[0]);
  for (let i = 1; i <= 6; i++) {
    await touch('touchMove', g[0][0], g[0][1] + ((g[1][1] - g[0][1]) * i) / 6);
    await sleep(20);
  }
  await touch('touchEnd');
  await sleep(60);
  check('the row stays where it was dropped while the PC answers', (await order()).startsWith('三月七小助手,OK-WW'), await order());
  await sleep(700);
  check('and after it answered', (await order()).startsWith('三月七小助手,OK-WW'), await order());
  check(
    'no leftovers of the drag',
    await page.eval(
      "document.querySelectorAll('.dragged,.dragging').length===0 && [...document.querySelectorAll('#queued li')].every(e=>!e.style.transform)"
    )
  );
  await page.eval("document.querySelector('#queued li:nth-child(1) .grip').focus()");
  await page.send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'ArrowDown', code: 'ArrowDown' });
  await sleep(700);
  check('arrow keys move it too', (await order()).startsWith('OK-WW,三月七小助手'), await order());
  await page.tap('#queued li:nth-child(4) .knob-button');
  await sleep(700);
  check('a switch takes a project out of the queue', await textOf('queued').then(x => x.includes('3 个任务')));
  await page.tap('#edit');
  await page.tap('#queued li:nth-child(1) .open');
  await sleep(300);
  await page.tap('#project-task');
  await sleep(700);
  await page.tap('#options .option:nth-child(2)');
  await sleep(700);
  check('the task is changed', (await page.eval("document.querySelector('#project-task strong').textContent")) === '副本/大世界刷4C声骸');
  await page.tap('#project .close');
  await page.tap('#after');
  await sleep(300);
  await page.tap('#options .option:nth-child(4)');
  await sleep(700);
  check('the power choice says when it applies', (await textOf('after-text')) === '关机（只在定时运行后）', await textOf('after-text'));
  await page.tap('.tabs [data-tab="plans"]');
  await sleep(150);
  await page.tap('#schedule-switch');
  await sleep(700);
  check('timed runs can be switched off', (await textOf('next-title')) === '定时运行没有开');
  await page.tap('#schedule-switch');
  await sleep(700);
  await page.tap('#plans .time-button');
  await sleep(300);
  await page.eval("(()=>{const [h,m]=document.querySelectorAll('#time-at .wheel');h.scrollTop=(23+24)*48;m.scrollTop=(59+60)*48})()");
  await sleep(300);
  await page.tap('#time-save');
  await sleep(700);
  check('a new time is taken over', (await textOf('next-title')).includes('23:59'), await textOf('next-title'));
  await page.eval("document.querySelector('.tabs [data-tab=runs]').click()");
  await sleep(900);
  const before = await page.eval("document.querySelectorAll('#days li').length");
  await page.eval("document.querySelector('.tabs [data-tab=home]').click()");
  await sleep(100);
  await page.eval("document.querySelector('#queued .go').click()");
  await sleep(6000);
  await page.eval("document.querySelector('.tabs [data-tab=runs]').click()");
  await sleep(900);
  check(
    'a finished run appears among the records',
    (await page.eval("document.querySelectorAll('#days li').length")) === before + 1 &&
      (await page.eval("document.querySelector('#days h2').textContent")) === '今天'
  );
});
