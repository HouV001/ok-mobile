// What the page says and allows while the PC cannot be reached.
import { run } from './browser.js';

run('a PC that is away', async ({ page, check, sleep, textOf, shot, mode }) => {
  await page.tap('#action');
  await mode('live');
  await sleep(900);
  await page.tap('#link-button');
  await sleep(300);
  await shot('c1-demo-sheet');
  await page.tap('#demo-offline');
  await mode('offline');
  await sleep(200);
  check(
    'says so, and how old the list is',
    (await textOf('title')) === '连不上电脑' && !(await page.eval(`document.getElementById('stale').hidden`))
  );
  await shot('c2-offline');
  check('nothing can be started', await page.eval(`[...document.querySelectorAll('.go')].every(e=>e.hidden)`));
  await page.tap('#queued li:nth-child(1) .open');
  await sleep(300);
  check(
    'nor from a sheet',
    (await page.eval(`document.getElementById('project-action').disabled`)) && (await textOf('project-hint')) === '电脑不在线。'
  );
  await page.tap('#project .close');
  const frozen = await page.eval(`document.querySelector('#queued .line').textContent`);
  await sleep(1300);
  check('no clock runs on old news', frozen === (await page.eval(`document.querySelector('#queued .line').textContent`)), frozen);
  await page.tap('#action');
  await mode('live');
  check('reconnects', await page.eval(`document.getElementById('stale').hidden`));
  await page.tap('#link-button');
  await sleep(250);
  await page.tap('#demo-restart');
  await mode('idle');
  check('demo restarts clean', (await textOf('title')) === '4 个任务待运行');
  await page.eval(`document.getElementById('action').click(),document.getElementById('demo-offline').onclick()`);
  await sleep(700);
  check(
    'a command that never arrives is reported',
    (await textOf('toast')) === '电脑不在线。' && (await page.eval(`document.getElementById('toast').classList.contains('on')`)),
    await textOf('toast')
  );
  await shot('c3-toast');
});
