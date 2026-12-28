// One task by itself, its picture, and stopping it without closing its game.
import { run } from './browser.js';

run('one task by itself', async ({ page, check, sleep, textOf, shot, mode }) => {
  await page.tap('#others li:nth-child(1) .go');
  await mode('live');
  check(
    'runs the tapped project',
    (await textOf('title')) === '正在运行 BetterGI' && (await textOf('note')) === '单独运行「默认实例」。',
    await textOf('title')
  );
  check(
    'its button stops only it',
    (await textOf('action')) === '停止任务' &&
      (await textOf('action-close')) === '关闭游戏' &&
      !(await page.eval(`document.getElementById('action-close').hidden`))
  );
  await page.tap('#queued li:nth-child(1) .open');
  await sleep(300);
  check(
    'others say why they wait',
    (await textOf('project-hint')) === '有任务正在运行，结束后才能启动。' && (await page.eval(`document.getElementById('project-action').disabled`))
  );
  await page.tap('#project .close');
  await page.waitFor(`!document.querySelector('#hero-picture img').hidden`);
  await page.tap('#hero-picture');
  await sleep(250);
  check('picture opens', await page.eval(`document.getElementById('viewer').open`));
  await page.tap('#viewer .pan');
  await sleep(200);
  const pan = await page.eval(
    `(()=>{const e=document.querySelector('.pan');return[e.scrollWidth>e.clientWidth*2,e.scrollLeft>0,e.scrollHeight<=e.clientHeight+1]})()`
  );
  check('tap fills the height and centres', pan.every(Boolean), pan);
  await shot('b1-viewer-big');
  await page.tap('#viewer .close');
  await page.tap('#action');
  await sleep(250);
  check('asks before stopping one', (await textOf('confirm-title')).includes('BetterGI'));
  await page.waitFor(`document.getElementById('hero').dataset.mode==='idle'`, 8000);
  check('the question goes away when the run ends by itself', !(await page.eval(`document.getElementById('confirm').open`)));
  await page.waitFor(`!document.getElementById('last').hidden`);
  check(
    'the queue result is untouched',
    (await textOf('title')) === '4 个任务待运行' && (await textOf('last')).includes('BetterGI默认实例 · 已完成'),
    await textOf('title')
  );
  await page.tap('#others li:nth-child(1) .open');
  await sleep(300);
  check('shows how it went', (await textOf('project-line')).includes('已完成'));
  await shot('b2-done-sheet');
  await page.tap('#project-action');
  await mode('live');
  check('runs from the sheet too', !(await page.eval(`document.getElementById('project').open`)) && (await textOf('title')) === '正在运行 BetterGI');
  await page.tap('#action');
  await sleep(200);
  check('it says the game stays', (await textOf('confirm-text')) === '只停脚本，原神 不会关。', await textOf('confirm-text'));
  await page.tap('#confirm-yes');
  await mode('idle');
  check('and it does stay', (await textOf('left-open')).includes('原神 还开着'), await textOf('left-open'));
  await page.tap('#others li:nth-child(3) .open');
  await sleep(300);
  check(
    'not installed: no way to start',
    (await page.eval(`document.getElementById('project-action').disabled`)) && (await textOf('project-line')).includes('没有安装')
  );
  await shot('b3-not-installed');
});
