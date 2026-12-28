// A pretend PC that speaks OK-Manager's phone protocol over HTTP (docs/PROTOCOL.md), with the PC of the demo behind it.
// With it the Android app, or the page in a browser, can be tried out without OK-Manager and without any game. The code for
// pairing is 123456.
//   npm run pretend-pc                       on 127.0.0.1:5181
//   HOST=100.x.y.z npm run pretend-pc        on this computer's Tailscale address, for a real phone
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createDemoPc } from '../web/src/demo/demo-pc.js';

const CODE = '123456', LONGEST_WAIT_MS = 25000;
const WEB = join(import.meta.dirname, '../web');
export const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp'
};
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const pause = ms => new Promise(done => setTimeout(done, ms));

const BASIC = ['startQueue', 'stopQueue', 'runProject', 'stopProject', 'getScreen', 'getLog', 'getRuns', 'getRunPicture'];
/** What is left of a state when a PC can do no more than that. What it does not know is not there. */
function onlyBasic({ time, today, queue, projects, runsRev }, { name, note, version, app, speaks }) {
  return {
    time, today, runsRev, pc: { name, note, version, app, speaks }, queue: { ...queue, plans: [] },
    projects: projects.map(({ id, title, subtitle, icon, inQueue, runState, queueStatus, message, step, target, task, canRun, canStop, blocked, startedAt, hasScreen, screenAt }) =>
      ({ id, title, subtitle, icon, inQueue, runState, queueStatus, message, step, target, task, canRun, canStop, blocked, startedAt, hasScreen, screenAt }))
  };
}

/**
 * @param {string[]} keys Keys of phones that are paired already.
 * @param language What OK-Manager speaks there.
 * @param {boolean} basic Whether it can only be watched, started and stopped: no plans, no games, nothing to change.
 * @param patch Changes a file of the page on its way out: { '/src/x.js': code => code }.
 */
export async function pretendPc({ port, host = '127.0.0.1', name = 'GAMING-PC', keys = [], language = 'zh-Hans', basic = false, patch = {} }) {
  const demo = createDemoPc(), waiting = new Set();
  let rev = 0, sent = '', latest = null, runsRev = null, writing = false;

  const pc = {
    name, demo, language, basic,
    snapshot: null,        // What the app is told, while the demo may be a little ahead.
    offered: version,      // The version of the app that can be downloaded from it.
    slow: 0,               // ms between the end of a run and the moment it can be asked for, as on a PC with a busy disk.
    asked: [],             // Everything the app wanted: [what, body].
    languages: new Set(),  // What the app says it speaks.
    keys: new Map(keys.map(key => [key, 'paired before'])), // The key of a phone, and its own id.
    changed() { rev++; for (const go of waiting) go(); waiting.clear(); },
    away: false,           // Whether it cannot be reached, as when its network is gone.
    leave() { pc.away = true; server.closeAllConnections(); },
    close() { server.closeAllConnections(); server.close(); }
  };

  function take(snapshot) {
    latest = snapshot;
    if (runsRev === null) runsRev = snapshot.runsRev;
    else if (snapshot.runsRev !== runsRev && !writing) {
      writing = true;
      setTimeout(() => { writing = false; runsRev = latest.runsRev; take(latest); }, pc.slow);
    }
    pc.snapshot = { ...snapshot, runsRev };
    const { time, ...rest } = pc.snapshot, json = JSON.stringify(rest);
    if (json !== sent) { sent = json; pc.changed(); }
  }
  demo.subscribe(event => { if (event.snapshot) take(event.snapshot); });
  demo.open();

  async function state(after) {
    if (after === `r.${rev}`) await new Promise(go => { waiting.add(go); setTimeout(go, LONGEST_WAIT_MS); });
    const reply = { ok: true, rev: `r.${rev}`, time: pc.snapshot.time };
    if (after === reply.rev) return reply; // Nothing has changed.
    const about = { name, note: null, version: '0.1.64', app: pc.offered, language: pc.language, speaks: pc.language };
    return { ...reply, snapshot: pc.basic ? onlyBasic(pc.snapshot, about) : { ...pc.snapshot, pc: about } };
  }

  async function command(body) {
    pc.asked.push(['command', body]);
    if (pc.basic && !BASIC.includes(body.cmd)) return { ok: false, error: '电脑不认识这个操作。' };
    if (body.cmd === 'setLanguage') { pc.language = body.key; pc.changed(); return { ok: true }; }
    const reply = await demo.send(body);
    if (body.cmd === 'getRuns' && writing) reply.runs = reply.runs.slice(1);
    if (body.cmd === 'getRuns' && pc.basic) reply.runs = reply.runs.map(run => ({ ...run, plans: [] })); // It cannot tell a plan from the queue.
    return !body.cmd.startsWith('get') && reply.ok ? { ...reply, rev: `r.${rev}` } : reply;
  }

  function pair(body) {
    pc.asked.push(['pair', body]);
    if (body.code !== CODE) return { ok: false, error: '配对码不对，还可以试 4 次。' };
    for (const [key, phone] of pc.keys) if (phone === body.phone) pc.keys.delete(key);
    const key = randomUUID();
    pc.keys.set(key, body.phone);
    return { ok: true, key, name };
  }

  async function page(path, response) {
    try {
      const file = decodeURIComponent(path === '/' ? '/index.html' : path), type = TYPES[extname(file)], place = join(WEB, file);
      if (!type || !place.startsWith(WEB + sep)) throw new Error('not served');
      const body = await readFile(place);
      response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' }).end(patch[file] ? patch[file](body.toString()) : body);
    } catch {
      response.writeHead(404).end();
    }
  }

  const server = createServer(async (request, response) => {
    if (pc.away) { request.socket.destroy(); return; }
    const url = new URL(request.url, 'http://localhost');
    const send = (reply, status = 200) => response.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(reply));
    let text = '';
    for await (const part of request) text += part;
    // A page of its own may ask, and has its key in a cookie. A page from anywhere else gets nothing at all.
    const { origin, cookie } = request.headers, own = `http://${request.headers.host}`;
    if (origin && origin !== own) { request.socket.destroy(); return; }
    const jar = `ok-mobile-${server.address().port}`, kept = new RegExp(`(?:^|; )${jar}=([^;]+)`).exec(cookie ?? '')?.[1];
    const keep = value => response.setHeader('Set-Cookie', `${jar}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${value ? 31536000 : 0}`);
    const body = text ? JSON.parse(text) : null, key = request.headers.authorization?.replace('Bearer ', '') ?? kept;
    if (url.pathname.startsWith('/v1/')) pc.languages.add(request.headers['accept-language']);

    if (url.pathname === '/pc/who') {
      const paired = pc.keys.has(kept);
      return send({ ok: true, here: true, paired, language: pc.language, ...(paired && { name }) });
    }
    if (url.pathname === '/app') return response.writeHead(200, { 'Content-Type': 'text/html' }).end(`download page of ${name}`);
    if (url.pathname === '/v1/pair') {
      const { key: made, ...reply } = pair(body);
      if (made && origin) keep(made);
      return send(made && !origin ? { ...reply, key: made } : reply);
    }
    if (!url.pathname.startsWith('/v1/')) return page(url.pathname, response);
    if (!pc.keys.has(key)) return send({ ok: false, error: '电脑不认识这部手机。请重新配对。', forgotten: true }, 401);
    while (!pc.snapshot) await pause(50); // The app can be there before the demo is.
    switch (url.pathname) {
      case '/v1/leave': pc.asked.push(['leave', null]); pc.keys.delete(key); keep(''); return send({ ok: true });
      case '/v1/state': return send(await state(url.searchParams.get('after')));
      case '/v1/command': return send(await command(body));
      default: return send({ ok: false }, 404);
    }
  });
  await new Promise((ready, failed) => server.once('error', failed).listen(port, host, ready));
  pc.url = `http://${host}:${server.address().port}/`;
  return pc;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const port = Number(process.env.PORT) || 5181, host = process.env.HOST ?? '127.0.0.1';
  await pretendPc({ port, host });
  console.log(`模拟电脑在 http://${host}:${port}，配对码 ${CODE}。App 可以连接它，浏览器可以直接打开它。按 Ctrl+C 结束。`);
}
