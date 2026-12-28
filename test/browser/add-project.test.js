// The sheet that offers every project of OK-Manager. The README sends people here, and the demo itself has only three to add.
import { readdirSync } from 'node:fs';
import { fast, run } from './browser.js';

const THERE = ['okww', 'm7a', 'zzz-od', 'maa', 'bettergi', 'ok-sp-xicheng-z', 'ok-nte']; // The demo has these from the start.
const ALL = readdirSync(new URL('../../web/icons/projects/', import.meta.url)).map(file => file.replace('.webp', '')).filter(id => !THERE.includes(id))
  .map(id => ({ id, game: null, title: `${id}（某个游戏的小助手）`, about: '自动化工具。请先打开它的界面，完成首次设置，再选择模拟器和要跑的任务。'.repeat(3) }));

run(
  'adding a project',
  async ({ page, check, sleep, shot }) => {
    await page.eval("document.querySelector('.tabs [data-tab=games]').click()");
    await sleep(200);
    await page.eval("document.getElementById('add-other').click()");
    await page.waitFor(`document.querySelectorAll('#options .option').length === ${ALL.length}`);
    await page.waitFor("[...document.querySelectorAll('#options img')].every(img => img.complete)");
    await shot('add-project');
    check('every one has its icon', await page.eval("[...document.querySelectorAll('#options img')].filter(img => img.naturalWidth && !img.hidden).length") === ALL.length);
    check('a long description takes two lines', await page.eval("[...document.querySelectorAll('#options small')].every(small => small.clientHeight > 20 && small.clientHeight < 45)"));
    check('nothing scrolls sideways', await page.eval("document.getElementById('choices').scrollWidth <= document.getElementById('choices').clientWidth"));
    await page.eval("document.getElementById('options').lastElementChild.scrollIntoView({ block: 'end' })");
    await sleep(200);
    await page.tap('#options > :last-child');
    await sleep(700);
    const installing = await page.eval("document.querySelector('#installs').hidden ? '' : document.querySelector('#installs strong').textContent");
    check('the last one can be reached, and begins to install', installing === ALL.at(-1).title, installing);

    // The game may run in an emulator, so the PC knows of none. The project still appears here, as was promised, with a page of its own.
    const [title] = ALL.at(-1).title.split('（');
    await page.waitFor(`[...document.querySelectorAll('#other-games strong')].some(strong => strong.textContent === '${title}')`, 12000);
    await shot('added-project');
    await page.eval(`[...document.querySelectorAll('#other-games .open')].find(open => open.textContent.includes('${title}')).click()`);
    await sleep(900);
    await shot('added-project-page');
    check('its page has the task, the version and the log', await page.eval(`document.getElementById('game-title').textContent === '${title}' && document.querySelectorAll('#task-groups li').length === 1
      && document.getElementById('game-close').hidden && document.querySelector('#page-version strong').textContent === 'v1.0.0' && !!document.getElementById('page-log').offsetHeight`));
  },
  { width: 360, height: 640, patch: { '/src/demo/demo-pc.js': code => fast(code).replace(/const OFFERS = \[[\s\S]*?\n  \];/, () => `const OFFERS = ${JSON.stringify(ALL)};`) } }
);
