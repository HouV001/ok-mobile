// Every page and sheet on eleven sizes of screen, from a small phone to a desktop window.
import { describe } from 'node:test';
import { run, SIDE_BY_SIDE, unhurried } from './browser.js';
import { fitsEverywhere } from './layout.js';

/** What every part needs. The demo keeps its own speed here, or a run would be over before all sizes are through. */
const part = (name, body) => run(name, tools => {
  const { page, sleep } = tools;
  return body({
    ...tools,
    fits: what => fitsEverywhere(tools, what),
    tab: async name => { await page.eval(`document.querySelector('.tabs [data-tab="${name}"]').click()`); await sleep(120); },
    open: async selector => { await page.eval(`document.querySelector(${JSON.stringify(selector)}).click()`); await sleep(500); },
    close: () => page.eval(`[...document.querySelectorAll('dialog[open]')].forEach(d => d.close())`)
  });
}, { patch: { '/src/demo/demo-pc.js': unhurried } });

const oneGame = async ({ page, tab, open }) => {
  await tab('games');
  await open('#game-cards li:nth-child(2) .card');
  await page.waitFor(`document.querySelectorAll('#task-groups li').length > 0`);
};

describe('everything fits on every screen', { concurrency: SIDE_BY_SIDE }, () => {
  part('pages', async ({ page, sleep, fits, tab, open }) => {
    await fits('the first page');
    await open('#edit');
    await fits('editing the queue');
    await open('#edit');
    await tab('plans');
    await fits('plans');
    await tab('runs');
    await page.waitFor(`document.querySelector('#days li')`);
    await fits('runs');
    await page.eval(`document.getElementById('demo-shutdown').onclick()`);
    await sleep(300);
    await fits('the PC is about to shut down, on another page');
    await tab('home');
    await fits('the PC is about to shut down');
  });

  part('sheets', async ({ page, check, sleep, fits, tab, open, close }) => {
    await open('#queued li:nth-child(2) .open');
    check('the sheet is filled in while nothing runs', await page.eval(`['project-title', 'project-target', 'project-action'].every(id => document.getElementById(id).textContent)`));
    await fits('a task');
    await open('#project-task');
    await sleep(300);
    await fits('choosing another task');
    await close();
    await open('#after');
    await fits('what happens afterwards');
    await close();
    await tab('plans');
    await open('#plans .time-button');
    await fits('the time of a plan');
    await close();
    await tab('runs');
    await page.waitFor(`document.querySelector('#days li')`);
    await open('#days section:nth-child(3) .run-button');
    await sleep(1500);
    await fits('one run');
    await close();
    await open('#link-button');
    await fits('the demo');
  });

  part('while something runs', async ({ page, sleep, fits, open, shot, mode }) => {
    await open('#action');
    await mode('live');
    await page.waitFor(`!document.querySelector('#hero-picture img').hidden`);
    await fits('a run with its picture');
    for (const [name, width, height, mobile] of [['landscape', 740, 360, true], ['desktop', 1280, 800, false]]) {
      await page.size(width, height, 1.5, mobile);
      await sleep(80);
      await shot(name);
    }
    await page.size(390, 844, 1.5);
    await page.eval(`document.getElementById('action').click()`);
    await sleep(250);
    await fits('the question before stopping');
  });

  part('games', async tools => {
    const { page, sleep, fits, tab } = tools;
    await tab('games');
    await fits('games');
    await oneGame(tools);
    await fits('one game');
    await page.eval(`document.getElementById('game-action').click()`);
    await page.waitFor(`document.getElementById('game-action').dataset.kind === 'stop'`);
    await sleep(1200);
    await fits('a game while it is played');
    await page.eval(`document.getElementById('game-close').click()`);
    await sleep(300);
    await fits('the question before closing a game');
  });

  part('settings of tasks', async tools => {
    const { page, sleep, fits, open, close } = tools;
    await oneGame(tools);
    await open('#task-groups li:first-child .open');
    await fits('the settings of a task');
    await close();
    await page.eval(`[...document.querySelectorAll('#task-groups li')].find(li => li.textContent.includes('批量强化')).querySelector('.open').click()`);
    await sleep(300);
    await page.eval(`[...document.querySelectorAll('#settings-rows button')].find(b => !b.querySelector('.knob') && b.textContent.includes('词条'))?.click()`);
    await sleep(400);
    await fits('choosing several');
    await close();
    await open('#helpers li:nth-child(2) .open');
    await fits('a list to type');
  });

  part('editing a plan', async ({ page, sleep, fits, tab, open, close }) => {
    await tab('plans');
    await open('#plans .plan:first-child .plan-edit');
    await sleep(500);
    await fits('the editor');
    await open('#editor-items li:nth-child(2) .open');
    await fits('one task of a plan');
    await page.eval(`document.getElementById('item').close()`);
    await open('#editor-own');
    await fits('the editor when each time has its own tasks');
    await open('#editor-times .time-button');
    await fits('a time with its tasks');
    await open('#time-projects');
    await fits('choosing the tasks of a time');
    await close();
    await tab('home');
    await open('#queued li:first-child .open');
    await open('#project-log');
    await fits('the log');
  });
});
