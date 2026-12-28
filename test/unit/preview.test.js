import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const PORT = 5187;
const preview = spawn(process.execPath, [fileURLToPath(new URL('../../tools/preview.js', import.meta.url))], { env: { ...process.env, PORT, HOST: '127.0.0.1' }, stdio: ['ignore', 'pipe', 'inherit'] });
after(() => preview.kill());
const ready = new Promise(done => preview.stdout.once('data', text => done(String(text))));
// Not fetch(): it would tidy up the paths first.
const get = path => new Promise((done, failed) => http.get({ host: '127.0.0.1', port: PORT, path }, answer => { answer.resume(); done([answer.statusCode, answer.headers['content-type']]); }).on('error', failed));

test('the preview serves the page and nothing around it', async () => {
  assert.match(await ready, /只能通过这个地址打开/);
  assert.deepEqual(await get('/'), [200, 'text/html; charset=utf-8']);
  assert.deepEqual(await get('/src/app.js'), [200, 'text/javascript; charset=utf-8']);
  for (const path of ['/src/pages/home.js', '/icons/projects/m7a.webp', '/manifest.webmanifest']) assert.equal((await get(path))[0], 200, path);
  for (const path of ['/package.json', '/../package.json', '/..%2fpackage.json', '/..%2f..%2flocal.json', '/../web-other/x.js', '/%', '/nope.js']) assert.equal((await get(path))[0], 404, path);
});
