// The page when the PC has served it itself: any browser in the same Tailscale network, without the app.
import { fast, run } from './browser.js';
import { fitsEverywhere } from './layout.js';
import { pretendPc } from '../../tools/pretend-pc.js';

const ON_ANDROID = 'Mozilla/5.0 (Linux; Android 16; Pixel 9) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';
const ON_IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1';
const speaking = language => () => pretendPc({ port: 0, language, patch: { '/src/demo/demo-pc.js': fast } }), at = speaking('zh-Hans');
const seen = id => `!!document.getElementById('${id}').offsetParent`;
const open = id => `document.getElementById('${id}').open`;
const typed = (id, value) => `document.getElementById('${id}').value = '${value}'`;
const connected = `document.documentElement.dataset.link === 'online'`;

run('the page of the PC itself', async ({ page, check, sleep, textOf, shot, mode, app }) => {
  await page.waitFor(open('connect'));
  check('it asks for the code at once, and for nothing else', await page.eval(`${seen('connect-code')} && !${seen('connect-address')} && document.activeElement.id === 'connect-code'`));
  check('nothing about the PC is told yet', !(await page.eval(`document.body.innerText`)).includes('GAMING-PC'));
  check('no app is offered where it does not run', !(await page.eval(`[...document.querySelectorAll('.get-app')].some(e => e.offsetParent)`)));
  await shot('w1-code');

  await page.eval(typed('connect-code', '12 34'));
  await page.tap('#connect-go');
  check('a code that is too short is not sent', (await textOf('connect-error')).includes('6 位数字') && !app.asked.length, app.asked);
  await page.eval(typed('connect-code', '000000'));
  await page.tap('#connect-go');
  await page.waitFor(`document.getElementById('connect-error').textContent.includes('还可以试')`);
  await page.eval(typed('connect-code', '123 456'));
  await page.tap('#connect-go');
  await page.waitFor(connected);
  const [, said] = app.asked.findLast(([what]) => what === 'pair');
  check('the PC hears which browser it is', / · Chrome$/.test(said.name) && /^[0-9a-f]{32}$/.test(said.phone), said);
  const key = [...app.keys.keys()][0];
  check('the page itself never sees the key', !(await page.eval(`document.cookie + JSON.stringify(localStorage)`)).includes(key));
  check('it is connected', (await textOf('pc-name')) === 'GAMING-PC' && (await textOf('link-text')) === '已连接');

  await page.tap('#action');
  await mode('live');
  await page.waitFor(`!document.querySelector('#hero-picture img').hidden`);
  check('it starts the queue and shows a picture', app.asked.some(([, body]) => body?.cmd === 'startQueue') && (await page.eval(`document.querySelector('#hero-picture img').naturalWidth`)) > 0);
  await shot('w2-running');
  await page.tap('#action');
  await page.waitFor(open('confirm'));
  await page.tap('#confirm-yes');
  await mode('idle');

  await page.goto(app.url);
  await page.waitFor(connected);
  check('opened again, it is still paired', app.keys.size === 1 && !(await page.eval(open('connect'))));

  // Back, as the browser does it.
  await page.tap('[data-tab="setup"]');
  await page.tap('#link-button');
  await page.waitFor(open('link'));
  check('there is no second PC to add', !(await page.eval(seen('link-connect'))) && !(await page.eval(seen('setup-add'))));
  await page.eval('history.back()');
  await page.waitFor(`!${open('link')}`);
  check('Back closes what is open', await page.eval(`document.documentElement.dataset.tab === 'setup'`));
  await sleep(100);
  await page.eval('history.back()');
  await page.waitFor(`document.documentElement.dataset.tab === 'home'`);
  check('then it goes to the first page, and stays', (await page.eval('location.href')) === app.url);

  await page.tap('[data-tab="setup"]');
  check('what only the app can do is not there', !(await page.eval(['setup-notify', 'setup-notices', 'setup-awake', 'setup-sparing'].map(seen).join(' || '))));
  check('the version is that of the page', (await page.eval(`document.querySelector('#setup-version strong').textContent`)) === app.offered && (await page.eval(`document.getElementById('setup-version').disabled`)));
  await shot('w3-settings');
}, { at });

run('a browser the PC no longer knows', async ({ page, check, textOf, app }) => {
  const pair = async () => { await page.waitFor(open('connect')); await page.eval(typed('connect-code', '123456')); await page.tap('#connect-go'); await page.waitFor(connected); };
  await pair();
  app.keys.clear();
  app.changed();
  await page.waitFor(`document.getElementById('action').textContent === '重新配对'`);
  check('it says so', (await textOf('note')).includes('不认识'), await textOf('note'));
  await page.tap('#action');
  check('again only the code is asked for', await page.eval(`${open('connect')} && !${seen('connect-address')}`));
  await pair();
  check('it has one place in the list of the PC', app.keys.size === 1);

  app.leave();
  await page.waitFor(`document.documentElement.dataset.link === 'offline'`);
  check('a PC that is gone is reported', (await textOf('note')).includes('电脑没有回答'), await textOf('note'));
  await page.tap('[data-tab="setup"]');
  await page.tap('#setup-pcs .more');
  await page.waitFor(open('pc'));
  check('it has no address to change', !(await page.eval(seen('pc-address'))));
  await page.tap('#pc-forget');
  await page.waitFor(open('confirm'));
  await page.tap('#confirm-yes');
  await page.waitFor(`document.getElementById('toast').classList.contains('on')`);
  check('without the PC, it cannot be forgotten', (await textOf('toast')).includes('电脑没有回答') && app.keys.size === 1);
  app.away = false;
  await page.waitFor(connected, 15000);
  await page.tap('#pc-forget');
  await page.waitFor(open('confirm'));
  await page.tap('#confirm-yes');
  await page.waitFor(`document.documentElement.dataset.link === 'new'`);
  check('the PC takes it off its list', app.keys.size === 0 && app.asked.some(([what]) => what === 'leave'));
  await page.goto(app.url);
  await page.waitFor(open('connect'));
}, { at, seconds: 60, expected: /401|ERR_/ }); // It is turned away, and then the PC is gone.

run('the page of the PC on a phone', async ({ page, check, shot, app }) => {
  const as = async userAgent => { await page.send('Emulation.setUserAgentOverride', { userAgent, acceptLanguage: 'en' }); await page.goto(app.url); await page.waitFor(open('connect')); };
  const offered = () => page.eval(`[...document.querySelectorAll('.get-app')].filter(e => e.offsetParent).length`);
  await as(ON_IPHONE);
  check('an iPhone is not offered an Android app', (await offered()) === 0);
  await page.eval(typed('connect-code', '000000'));
  await page.tap('#connect-go');
  await page.waitFor(`document.getElementById('connect-error').textContent.includes('还可以试')`);
  check('it is called what it is', app.asked.at(-1)[1].name === 'iPhone · Safari', app.asked.at(-1));
  check('the PC hears the language of the page', app.languages.has('en') && !app.languages.has('zh-Hans'), [...app.languages]);
  await as(ON_ANDROID);
  check('an Android phone is', (await offered()) === 1);
  await shot('w4-android');
  await page.tap('#connect .get-app');
  await page.waitFor(`location.pathname === '/app'`);
  await page.goto(`${app.url}#app`);
  await page.waitFor(`location.pathname === '/app'`);
  check('the app comes to the download right away', (await page.eval('document.body.innerText')).includes('download page'));
}, { at: speaking('en'), width: 320, height: 640, language: 'ja', expected: /favicon/ });

run('the page speaks as the PC does', async ({ page, check, sleep, textOf, app }) => {
  const spoken = () => page.eval('document.documentElement.lang');
  await page.waitFor(open('connect'));
  check('from the start, whatever the browser is set to', (await spoken()) === 'zh-Hant' && (await textOf('connect-title')) === '連接電腦', await textOf('connect-title'));
  await page.eval(typed('connect-code', '123456'));
  await page.tap('#connect-go');
  await page.waitFor(connected);
  app.language = 'zh-Hans';
  app.changed();
  await page.waitFor(`document.documentElement.lang === 'zh-Hans'`);
  await page.tap('[data-tab="setup"]');
  check('the settings say so', (await page.eval(`document.querySelector('#setup-language strong').textContent`)) === '跟随电脑');
  await page.tap('#setup-language');
  await page.waitFor(open('choices'));
  await page.eval(`[...document.querySelectorAll('#choices .option')].find(e => e.textContent.includes('English')).click()`);
  await page.waitFor(open('confirm')); // Whether the PC is to change as well.
  await page.tap('#confirm-no');
  await page.goto(app.url);
  await page.waitFor(connected);
  await sleep(200);
  check('a choice of ones own stays', (await spoken()) === 'en' && app.language === 'zh-Hans');
}, { at: speaking('zh-Hant'), language: 'en-US' });

for (const language of ['zh-Hans', 'zh-Hant', 'en']) run(`the page of the PC fits, ${language}`, async tools => {
  const { page, app } = tools, SIZES = [[320, 568], [390, 844], [667, 375], [1280, 800]];
  await page.send('Emulation.setUserAgentOverride', { userAgent: ON_ANDROID });
  await page.goto(app.url);
  await page.waitFor(open('connect'));
  await page.eval(typed('connect-code', '000000'));
  await page.tap('#connect-go');
  await page.waitFor(`!document.getElementById('connect-error').hidden`);
  await fitsEverywhere(tools, 'pairing', SIZES);
  await page.eval(typed('connect-code', '123456'));
  await page.tap('#connect-go');
  await page.waitFor(connected);
  await page.tap('[data-tab="setup"]');
  await fitsEverywhere(tools, 'settings', SIZES);
  await page.tap('#setup-pcs .more');
  await page.waitFor(open('pc'));
  await fitsEverywhere(tools, 'the PC', SIZES);
}, { at: speaking(language) });
