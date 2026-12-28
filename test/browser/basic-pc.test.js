// A PC that can only be watched, started and stopped: what it does not know has no place on the page, and no button leads to it.
import { fast, run } from './browser.js';
import { fitsEverywhere } from './layout.js';
import { pretendPc } from '../../tools/pretend-pc.js';

const at = () => pretendPc({ port: 0, basic: true, patch: { '/src/demo/demo-pc.js': fast } });
const connected = `document.documentElement.dataset.link === 'online'`;
/** Everything on the page, or on the sheet over it, that can be tapped now. */
const buttons = `[...([...document.querySelectorAll('dialog[open]')].pop() ?? document.body).querySelectorAll('button')].filter(b => b.offsetParent && !b.disabled).map(b => b.id || b.className || b.textContent.trim())`;

run('a PC that can do little', async tools => {
  const { page, check, sleep, textOf, shot, mode, app } = tools;
  const refused = () => app.asked.filter(([what, body]) => what === 'command' && !['startQueue', 'stopQueue', 'runProject', 'stopProject', 'getScreen', 'getLog', 'getRuns', 'getRunPicture'].includes(body.cmd)).map(([, body]) => body.cmd);
  await page.waitFor(`document.getElementById('connect').open`);
  await page.eval(`document.getElementById('connect-code').value = '123456'`);
  await page.tap('#connect-go');
  await page.waitFor(connected);
  await sleep(300);
  const tabs = await page.eval(`[...document.querySelectorAll('.tabs button')].filter(b => b.offsetParent).map(b => b.dataset.tab)`);
  check('there are no plans and no games', tabs.join() === 'home,runs,setup', tabs);
  check('nothing on the first page can be edited', !(await page.eval(buttons)).some(b => /edit|after|plan|knob|grip/.test(b)), await page.eval(buttons));
  await shot('p1-home');
  await fitsEverywhere(tools, 'the first page', [[320, 568], [1280, 800]]);

  await page.tap('#action');
  await mode('live');
  await page.waitFor(`!document.querySelector('#hero-picture img').hidden`);
  check('the queue runs, with a picture', (await textOf('title')).includes('正在运行'), await textOf('title'));
  check('there is no game to close', !(await page.eval(`document.getElementById('action-close').offsetParent`)));
  await shot('p2-running');
  await page.tap('#queued li:nth-child(1) .open');
  await page.waitFor(`document.getElementById('project').open`);
  await sleep(300);
  await shot('p3-project');
  const inSheet = await page.eval(buttons);
  check('the sheet of a project only offers what works', !inSheet.some(b => /task|settings|game|place|plan|queue|version/.test(b)), inSheet);
  await fitsEverywhere(tools, 'the sheet of a project', [[320, 568], [1280, 800]]);
  await page.eval(`[...document.querySelectorAll('dialog[open]')].forEach(d => d.close())`);
  await page.tap('#action');
  await page.waitFor(`document.getElementById('confirm').open`);
  await page.tap('#confirm-yes');
  await mode('idle');

  await page.tap('[data-tab="runs"]');
  await page.waitFor(`document.querySelector('#days li')`);
  await shot('p4-runs');
  const names = await page.eval(`[...document.querySelectorAll('#runs strong, #days ~ * strong')].map(e => e.textContent)`);
  check('a run of several tasks is not called something the PC has not said', !names.some(name => name.includes('手动队列')), names);
  await page.tap('[data-tab="setup"]');
  await sleep(200);
  check('the language of the PC cannot be changed from here', !(await page.eval(`document.getElementById('setup-pc-language').offsetParent`)));
  await shot('p5-settings');
  check('nothing was asked of the PC that it does not know', refused().length === 0, refused());
}, { at });
