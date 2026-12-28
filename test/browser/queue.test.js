// The manual queue: starting, watching, stopping, and what it says afterwards.
import { fast, run } from './browser.js';

/** The pretend PC takes its time to answer, so that waiting for it can be seen on a slow computer, too. */
const thoughtful = code => fast(code).replace('REPLY_AFTER = 350', 'REPLY_AFTER = 1500');

run(
  'the manual queue',
  async ({ page, check, sleep, textOf, shot, mode }) => {
    const go = `[...document.querySelectorAll('.go')].filter(e=>!e.hidden).length`;
    check('idle offers 6 of 7 projects', (await page.eval(go)) === 6);
    await page.tap('#action');
    const during = [await textOf('action'), await page.eval(`document.getElementById('action').disabled`)];
    check('button waits for the PC', during[0] === '正在启动…' && during[1], during);
    await mode('live');
    check('no project can be started during the queue', (await page.eval(go)) === 0);
    await page.waitFor(`!document.querySelector('#hero-picture img').hidden`);
    const first = await page.eval(`document.querySelector('#hero-picture img').dataset.shows`);
    const another = page.waitFor(`document.querySelector('#hero-picture img').dataset.shows !== ${JSON.stringify(first)}`, 10000);
    check('the picture is refreshed', await another.then(() => true, () => false));
    check('the picture really decodes', (await page.eval(`document.querySelector('#hero-picture img').naturalWidth`)) === 1280);
    await page.tap('#action');
    await sleep(300);
    check('stopping asks first', (await page.eval(`document.getElementById('confirm').open`)) && (await textOf('confirm-text')).includes('会取消'));
    await page.tap('#confirm-yes');
    await page.waitFor(`document.getElementById('action').textContent==='正在停止…'`);
    await mode('idle');
    await page.waitFor(`!document.getElementById('last').hidden`);
    // The first one may have finished just before.
    check('stopped', /^(4 个任务待运行|还有 3 个没跑)$/.test(await textOf('title')) && (await textOf('last')).includes('手动队列已停止'), await textOf('title'));
    await shot('a1-stopped');
    await page.tap('#action');
    await mode('live');
    await page.waitFor(`document.getElementById('title').textContent.includes('MAA')`, 20000);
    await sleep(200);
    check(
      'a project without pictures keeps the tiger',
      await page.eval(`document.getElementById('hero-picture').hidden && !document.getElementById('mascot').hidden`)
    );
    await shot('a2-no-picture');
    await mode('idle');
    check('one failure is the headline', (await textOf('title')) === '1 个任务失败', await textOf('title'));
    await shot('a3-finished');
    await page.tap('#queued li:nth-child(3) .open');
    await sleep(350);
    check('the failure says why', (await textOf('project-line')).includes('运行超过 60 分钟'), await textOf('project-line'));
    await shot('a4-failed-sheet');
  },
  { scheme: 'dark', patch: { '/src/demo/demo-pc.js': thoughtful } }
);
