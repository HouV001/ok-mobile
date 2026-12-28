// Takes the pictures for the README from the demo, so nothing in them is real.
//   npm run screenshots
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from '../test/browser/browser.js';
import { launch, sleep } from './chrome.js';

const IMAGES = join(import.meta.dirname, '../docs/images');
mkdirSync(IMAGES, { recursive: true });
const server = await serve(), browser = await launch(), page = await browser.page();
await page.size(390, 844, 2);
await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `Object.defineProperty(navigator, 'language', { get: () => 'zh-CN' })` });
await page.goto(server.url);
await page.waitFor(`document.documentElement.dataset.link === 'online'`);
const click = async (selector, wait = 400) => { await page.eval(`document.querySelector(${JSON.stringify(selector)}).click()`); await sleep(wait); };
const tab = name => click(`.tabs [data-tab="${name}"]`);

const shots = [];
async function shot() {
  await page.eval(`document.getElementById('toast').classList.remove('on'); scrollTo(0, 0)`);
  await sleep(500);
  const file = join(tmpdir(), `ok-mobile-shot-${shots.length}.png`);
  await page.shot(file);
  shots.push(`data:image/png;base64,${readFileSync(file).toString('base64')}`);
  rmSync(file);
}

await click('#action');
await page.waitFor(`document.getElementById('hero').dataset.mode === 'live'`, 12000);
await page.waitFor(`!document.querySelector('#hero-picture img').hidden`, 12000);
await sleep(2500);
await shot(); // A run with its picture.
await tab('games');
await click('#game-cards li:nth-child(2) .card');
await page.waitFor(`document.querySelectorAll('#task-groups li').length > 0`);
await shot(); // One game and its tasks.
await tab('plans');
await shot();
await tab('runs');
await page.waitFor(`document.querySelector('#days li')`);
await shot();

// Side by side, as phones on one picture.
await page.size(1640, 900, 1, false);
await page.goto('about:blank');
await page.eval(`(async () => {
  document.body.innerHTML = ${JSON.stringify(shots.map(src => `<img src="${src}">`).join(''))};
  document.body.style.cssText = 'margin:0;height:900px;display:flex;align-items:center;justify-content:center;gap:34px;background:linear-gradient(135deg,#3F74F2,#163CAF)';
  for (const image of document.images) {
    image.style.cssText = 'width:356px;border-radius:34px;border:7px solid #0E1A3A;box-shadow:0 18px 40px #0008';
    await image.decode();
  }
})()`);
const { data } = await page.send('Page.captureScreenshot', { format: 'png' });
writeFileSync(join(IMAGES, 'cover.png'), Buffer.from(data, 'base64'));
await browser.close();
server.close();
console.log('好了：docs/images/cover.png');
process.exit(0);
