// Drives Chrome (or Edge) without a window, over its DevTools protocol. Needs nothing but Node.js and the browser itself.
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const USUAL_PLACES = {
  win32: ['ProgramFiles', 'ProgramFiles(x86)', 'LOCALAPPDATA'].flatMap(folder => ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe']
    .map(program => join(process.env[folder] ?? '', program))),
  darwin: ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'],
  linux: ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge']
};
export const sleep = ms => new Promise(done => setTimeout(done, ms));

/** Opens a browser with a profile of its own, which is thrown away afterwards. */
export async function launch() {
  const program = process.env.CHROME ?? USUAL_PLACES[process.platform]?.find(existsSync);
  if (!program) throw new Error('没有找到 Chrome 或 Edge。可以用环境变量 CHROME 写明它在哪。');
  const profile = mkdtempSync(join(tmpdir(), 'ok-mobile-browser-'));
  const browser = spawn(program, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--disable-extensions', '--disable-breakpad', '--disable-background-networking', '--hide-scrollbars', ...(process.env.CI ? ['--no-sandbox'] : []), 'about:blank'], { stdio: 'ignore' });

  // It picks a free port by itself, and writes down which.
  const written = join(profile, 'DevToolsActivePort');
  let port, path;
  for (let i = 0; i < 150 && !path; i++) {
    await sleep(100);
    try { [port, path] = readFileSync(written, 'utf8').trim().split(/\s+/); } catch { /* Not yet. */ }
  }
  if (!path) { browser.kill(); throw new Error('浏览器没有启动。'); }

  return {
    page: () => openPage(port),
    async close() {
      const gone = new Promise(done => browser.once('exit', done));
      // When it is asked, it lets go of its files before it ends. Otherwise Windows would not let them be deleted.
      const socket = new WebSocket(`ws://127.0.0.1:${port}${path}`);
      socket.onopen = () => socket.send(JSON.stringify({ id: 1, method: 'Browser.close' }));
      await Promise.race([gone, sleep(5000)]);
      browser.kill();
      try { rmSync(profile, { recursive: true, force: true, maxRetries: 20, retryDelay: 250 }); } catch { /* It is in the temporary folder. */ }
    }
  };
}

async function openPage(port) {
  const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((ready, failed) => { socket.onopen = ready; socket.onerror = failed; });

  const answers = new Map(), complaints = [];
  let last = 0;
  socket.onmessage = ({ data }) => {
    const { id, method, params, result, error } = JSON.parse(data);
    if (id) {
      const { done, failed } = answers.get(id);
      answers.delete(id);
      if (error) failed(new Error(error.message)); else done(result);
    } else if (method === 'Runtime.exceptionThrown') complaints.push(`exception ${params.exceptionDetails.exception?.description ?? params.exceptionDetails.text}`);
    else if (method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(params.type)) complaints.push(`${params.type} ${params.args.map(a => a.value ?? a.description).join(' ')}`);
    else if (method === 'Log.entryAdded' && params.entry.level === 'error') complaints.push(`log ${params.entry.text} ${params.entry.url ?? ''}`);
  };
  const send = (method, params = {}) => new Promise((done, failed) => {
    answers.set(++last, { done, failed });
    socket.send(JSON.stringify({ id: last, method, params }));
  });
  for (const part of ['Page', 'Runtime', 'Log']) await send(`${part}.enable`);

  const page = {
    send,
    /** Errors and warnings in the console of the page. */
    complaints,
    async size(width, height, scale = 2, mobile = true) {
      await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile });
      await send('Emulation.setTouchEmulationEnabled', { enabled: mobile });
    },
    async media(features) {
      await send('Emulation.setEmulatedMedia', { features: Object.entries(features).map(([name, value]) => ({ name, value })) });
    },
    async goto(url) {
      await send('Page.navigate', { url });
      for (let i = 0; i < 100; i++) { await sleep(60); if (await page.eval('document.readyState') === 'complete') break; }
      await sleep(150);
    },
    async eval(expression) {
      const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
      return result.value;
    },
    /** GitHub's machines are sometimes several times slower than a PC, so they get longer. */
    async waitFor(expression, timeout = process.env.CI ? 30_000 : 8000) {
      for (const end = Date.now() + timeout; Date.now() < end; await sleep(60)) if (await page.eval(`!!(${expression})`)) return true;
      throw new Error(`timeout waiting for: ${expression}`);
    },
    /** A real tap in the middle of an element, so anything that covers it makes the test fail. */
    async tap(selector) {
      const at = await page.eval(`(() => {
        const e = document.querySelector(${JSON.stringify(selector)});
        if (!e) return null;
        e.scrollIntoView({ block: 'nearest' });
        const r = e.getBoundingClientRect();
        return { x: r.x + r.width / 2, y: r.y + r.height / 2, width: r.width };
      })()`);
      if (!at?.width) throw new Error(`not tappable: ${selector}`);
      await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: at.x, y: at.y }] });
      await sleep(40);
      await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await sleep(120);
    },
    async shot(file, options = {}) {
      const { data } = await send('Page.captureScreenshot', { format: 'png', ...options });
      writeFileSync(file, Buffer.from(data, 'base64'));
    },
    close: () => socket.close()
  };
  return page;
}
