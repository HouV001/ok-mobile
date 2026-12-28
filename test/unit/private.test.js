import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findPrivate, privateIn } from '../../tools/private.js';

test('nothing that would be published belongs to one person or one computer', () => {
  assert.deepEqual(findPrivate(), []);
});

// The examples are put together here, or this file itself would be found.
const inText = (text, names = []) => privateIn('notes.md', Buffer.from(text), names).map(([line, what]) => `${line} ${what}`);
const path = (...parts) => parts.join('\\');

test('it finds folders, addresses, keys and names in texts, and says where', () => {
  assert.deepEqual(inText(`first line\nsee ${path('C:', 'Users', 'somebody', 'x')}`), ['2 a folder of one person']);
  assert.deepEqual(inText(['', 'home', 'somebody', '.ssh'].join('/')), ['1 a folder of one person']);
  assert.deepEqual(inText(`write to ${['somebody', 'mail.org'].join('@')}`), ['1 an e-mail address']);
  assert.deepEqual(inText(`${'-'.repeat(5)}BEGIN PRIVATE KEY${'-'.repeat(5)}`), ['1 a private key']);
  assert.deepEqual(inText(`ghp_${'a1'.repeat(18)}`), ['1 an access token']);
  assert.deepEqual(inText(`http://${[100, 99, 8, 7].join('.')}:5181`), ['1 a real address inside Tailscale']);
  assert.deepEqual(inText('MY-PC is on', [/\bmy-pc\b/i]), ['1 the name of this computer or its user']);
});

test('examples are fine', () => {
  assert.deepEqual(inText(`${path('C:', 'Users', 'you')} 100.x.y.z 100.64.0.7 192.168.1.5 ${['1+you', 'users.noreply.github.com'].join('@')} v1.2.3`), []);
});

test('keys, apps and settings of one computer never belong to the project', () => {
  for (const name of ['android/release.keystore', 'a.pem', 'dist/ok-mobile.apk', 'local.json', 'state.json', 'x.log', '.env']) assert.equal(privateIn(name, Buffer.alloc(0), []).length, 1, name);
  assert.equal(privateIn('local.example.json', Buffer.from('{}'), []).length, 0);
});

test('a picture says nothing about where and with what it was made', () => {
  const chunk = (type, data) => { const size = Buffer.alloc(4); size.writeUInt32BE(data.length); return Buffer.concat([size, Buffer.from(type), Buffer.from(data), Buffer.alloc(4)]); };
  const png = (...chunks) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]), ...chunks, chunk('IEND', '')]);
  assert.deepEqual(privateIn('a.png', png(chunk('IDAT', 'xx')), []), []);
  assert.equal(privateIn('a.png', png(chunk('tEXt', 'Author somebody'), chunk('IDAT', 'xx')), []).length, 1);
});
