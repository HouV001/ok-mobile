// One test = one browser, one server and one page, so none can disturb another. It serves the real files of web/.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join } from 'node:path';
import { test } from 'node:test';
import { launch, sleep } from '../../tools/chrome.js';

const WEB = join(import.meta.dirname, '../../web'), SHOTS = join(import.meta.dirname, 'shots');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.webmanifest': 'application/manifest+json' };

/** The demo by the same rules, four times faster. */
export const fast = code => code.replace(/seconds: (\d+)/g, (_, n) => `seconds: ${n / 4}`)
  .replace('PICTURE_EVERY = 3000', 'PICTURE_EVERY = 900').replace('setTimeout(picture, 900)', 'setTimeout(picture, 300)');
/** How many tests of one file may run at a time. The computers that check a pull request are small. */
export const SIDE_BY_SIDE = process.env.CI ? 1 : 3;

/** The demo at its own speed, for tests that need a run to last. */
export const unhurried = code => code;

/** Serves web/. `answer(path, request)` may answer first; `patch` changes a file on its way out: { '/src/x.js': code => code }. */
export async function serve({ patch = {}, answer = () => null } = {}) {
  const server = createServer(async (request, response) => {
    const path = decodeURIComponent(request.url.split('?')[0]), file = path === '/' ? '/index.html' : path;
    const reply = await answer(path, request);
    if (reply) return response.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(reply));
    try {
      const body = await readFile(join(WEB, file));
      response.writeHead(200, { 'Content-Type': TYPES[extname(file)] ?? 'text/plain' }).end(patch[file] ? patch[file](body.toString()) : body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise(ready => server.listen(0, '127.0.0.1', ready));
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => { server.closeAllConnections(); server.close(); } };
}

/**
 * Registers a test. `body` gets
 *   page     the page (tools/chrome.js), with the app on it and connected
 *   check    check(what, holds, detail) for everything that is to be true; the test goes on when it is not
 *   textOf   the text of an element, by its id
 *   mode     waits until the first page shows this state: idle, live, offline...
 *   shot     keeps a picture in test/browser/shots/, when SHOTS=1 is set
 *   app      what `at` has made
 * @param {() => Promise} [options.at] Makes the server for the page, like the pretend Android app. Without it the demo is shown.
 * @param {RegExp} [options.expected] What the console of the browser may say, because the test brings it about.
 */
export function run(name, body, { patch = {}, width = 390, height = 844, scheme = 'light', language = 'zh-CN', seconds = 90, at = null, expected = null } = {}) {
  test(name, { timeout: seconds * 1000 }, async context => {
    const server = at ? await at() : await serve({ patch: { '/src/demo/demo-pc.js': fast, ...patch } });
    const browser = await launch(), checks = [];
    const check = (what, holds, detail) => checks.push(context.test(what, () => assert.ok(holds, detail === undefined ? what : JSON.stringify(detail))));
    try {
      const page = await browser.page();
      await page.size(width, height, 1.5);
      await page.media({ 'prefers-color-scheme': scheme });
      if (process.env.TZ) await page.send('Emulation.setTimezoneOverride', { timezoneId: process.env.TZ });
      await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `Object.defineProperty(navigator, 'language', { get: () => '${language}' })` });
      await page.goto(server.url);
      if (!at) await page.waitFor(`document.documentElement.dataset.link === 'online'`);
      await sleep(250);
      await body({
        page, check, sleep, app: server,
        textOf: id => page.eval(`document.getElementById('${id}').textContent`),
        mode: state => page.waitFor(`document.getElementById('hero').dataset.mode === '${state}'`, 20000),
        async shot(file) {
          if (!process.env.SHOTS) return;
          mkdirSync(SHOTS, { recursive: true });
          await page.shot(join(SHOTS, `${file}.png`));
        }
      });
      // A project may have no picture of its own, and in a browser there is no app around the page to ask.
      const complaints = page.complaints.filter(text => !(/404/.test(text) && /icons\/projects\/|\/pc\/who/.test(text)) && !expected?.test(text));
      check('the console of the browser stays quiet', complaints.length === 0, complaints);
    } finally {
      await Promise.all(checks);
      await browser.close();
      server.close();
    }
  });
}
