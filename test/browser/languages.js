// Every page and sheet in one language, on small and large screens: words of another length must fit, too. Each language has a
// file of its own (language-*.test.js), because the pretend PC speaks only one at a time.
import { describe } from 'node:test';
import { setLanguage } from '../../web/src/core/i18n.js';
import { run, SIDE_BY_SIDE } from './browser.js';
import { fitsEverywhere } from './layout.js';
import { pretendApp } from './pretend-app.js';

const LANGUAGES = { 'zh-Hans': 'zh-CN', 'zh-Hant': 'zh-TW', en: 'en-US' };
const SIZES = [
  [320, 568],
  [390, 844],
  [667, 375],
  [1280, 800]
];
const PCS = [
  ['LIVING-ROOM-GAMING', '100.127.255.254'],
  ['STUDY', '100.101.102.103', 'A rather long name for one PC in the study']
];

export function everyPageIn(language) {
  setLanguage(language);
  const part = (name, body) =>
    run(
      name,
      async tools => {
        const { page, sleep, shot } = tools;
        await page.waitFor(`document.documentElement.dataset.link === 'online'`);
        await sleep(300);
        await body({
          ...tools,
          /** Checks what is open, and keeps a picture of it. */
          async fits(what, picture) {
            await fitsEverywhere(tools, what, SIZES);
            if (picture) await shot(`${language}-${picture}`);
          },
          tab: async name => {
            await page.eval(`document.querySelector('.tabs [data-tab="${name}"]').click()`);
            await sleep(150);
          },
          open: async selector => {
            await page.eval(`document.querySelector(${JSON.stringify(selector)}).click()`);
            await sleep(350);
          },
          close: () => page.eval(`[...document.querySelectorAll('dialog[open]')].forEach(d => d.close())`)
        });
      },
      {
        language: LANGUAGES[language],
        seconds: 120,
        at: () => pretendApp({ pcs: PCS, offered: '0.5.1', prefs: { language, theme: 'system', notify: true, awake: false, sparing: false } })
      }
    );

  describe(`every page fits in ${language}`, { concurrency: SIDE_BY_SIDE }, () => {
    part('running', async ({ page, sleep, fits, tab, open, close }) => {
      await fits('the first page', 'home');
      await open('#lists .chip:nth-child(2)');
      await fits('a plan on the first page', 'plan-home');
      await open('#queued li:first-child .open');
      await fits('a task of a plan', 'plan-task');
      await open('#project-settings');
      await sleep(500);
      await fits('its settings', 'settings');
      await close();
      await open('#lists .chip:nth-child(3)');
      await fits('a plan with tasks for each time');
      await open('#lists .chip:nth-child(1)');
      await open('#edit');
      await fits('editing the queue');
      await open('#edit');
      await open('#queued li:first-child .open');
      await fits('a task of the queue', 'project');
      await close();
      await open('#after');
      await fits('what happens afterwards');
      await close();
      await tab('games');
      await fits('games', 'games');
      await open('#game-cards li:nth-child(2) .card');
      await page.waitFor(`document.querySelectorAll('#task-groups li').length > 0`);
      await fits('one game', 'game');
      await page.eval(`document.getElementById('game-action').click()`);
      await page.waitFor(`document.getElementById('game-action').dataset.kind === 'stop'`);
      await sleep(900);
      await fits('a game while it is played', 'playing');
      await tab('home');
      await fits('a run', 'running');
      await open('#action');
      await fits('the question before stopping', 'ask');
      await page.eval(`document.getElementById('confirm-yes').click()`);
      await page.waitFor(`!document.getElementById('last').hidden`, 8000);
      await fits('what has just ended', 'ended');
    });

    part('plans and runs', async ({ page, sleep, fits, tab, open, close }) => {
      await tab('plans');
      await fits('plans', 'plans');
      await open('#new-plan');
      await fits('how to begin a plan');
      await close();
      await open('#plans .plan-add');
      await fits('which project');
      await close();
      await open('#plans .plan:nth-child(2) .time-button');
      await fits('a time and its tasks', 'time-tasks');
      await close();
      await open('#plans .plan:first-child .plan-edit');
      await fits('the editor', 'editor');
      await open('#editor-items li:nth-child(2) .open');
      await fits('one task of a plan');
      await page.eval(`document.getElementById('item').close()`);
      await open('#editor-own');
      await fits('each time with its own tasks');
      await open('#editor-times .time-button');
      await fits('one time', 'time');
      await close();
      await open('#option-startRule');
      await fits('what starts by itself');
      await close();
      await tab('runs');
      await page.waitFor(`document.querySelector('#days li')`);
      await fits('runs', 'runs');
      await open('#days .run-button');
      await sleep(600);
      await fits('one run');
    });

    part('settings', async ({ page, app, sleep, fits, tab, open, close }) => {
      await tab('setup');
      await sleep(500);
      await fits('settings', 'setup');
      await open('#setup-pcs .pc:nth-child(2) .more');
      await fits('one PC', 'pc');
      await close();
      for (const [selector, what] of [
        ['#setup-language', 'languages'],
        ['#setup-pc-language', 'languages of the PC'],
        ['#setup-version', 'a new version']
      ]) {
        await open(selector);
        await fits(what);
        await close();
      }
      const at = Date.now() - 86400000;
      Object.assign(app.phone, { held: { at, ms: 3725000 }, told: [{ at, title: 'OK-WW' }, { at: at - 60000, title: 'The plan “A rather long name for one plan in the evening” is done, 12 failed' }] });
      await open('#setup-notices');
      await fits('checking notifications', 'notices');
      await open('#notices-try button');
      await fits('after one was sent');
      await open('#notices-try button:first-child');
      await fits('when it did not pop up', 'notices-held-back');
      await close();
      await open('#setup-help');
      await page.eval(`document.querySelectorAll('#help details').forEach(d => d.open = true)`);
      await sleep(100);
      await fits('help', 'help');
      await close();
      await open('#link-button');
      await fits('switching to another PC', 'switch');
      await open('#link-connect');
      await fits('pairing');
      await open('#connect-go');
      await fits('pairing when something is missing', 'pair');
      await close();
      app.cutOff = true;
      await page.eval('location.reload()');
      await sleep(1200);
      await fits('after the phone had ended the app', 'cut-off');
      app.cutOff = false;
      app.pcs.length = 0;
      await page.eval('location.reload()');
      await sleep(900);
      await fits('without a PC', 'new');
      await tab('setup');
      await fits('settings without a PC');
    });
  });
}
