import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { posix } from 'node:path';
import { test } from 'node:test';

const SRC = new URL('../../web/src/', import.meta.url);
const files = readdirSync(SRC, { recursive: true }).map(path => path.replaceAll('\\', '/')).filter(path => path.endsWith('.js'));
const code = name => readFileSync(new URL(name, SRC), 'utf8');
const IMPORT = /^import (?:[^';]+ from )?'([^']+)';/gm;

// What each folder may use. Whatever stands lower does not know what is above it, so it can be understood and tested alone.
const MAY_USE = {
  lang: [],
  'core/i18n.js': ['lang'],
  logic: ['core/i18n.js', 'logic'],
  pc: ['core/i18n.js', 'pc'],
  demo: ['core/i18n.js', 'demo'],
  core: ['core', 'logic', 'pc', 'demo'],
  parts: ['core', 'logic', 'pc', 'parts']
  // sheets/, pages/, actions.js and app.js put it all together and may use everything.
};
const rulesFor = name => MAY_USE[name] ?? MAY_USE[name.split('/')[0]];

test('a part of the page only uses what stands below it', () => {
  for (const name of files) {
    const allowed = rulesFor(name);
    if (!allowed) continue;
    for (const [, path] of code(name).matchAll(IMPORT)) {
      const used = posix.normalize(posix.join(posix.dirname(name), path));
      assert.ok(allowed.some(place => used === place || used.startsWith(`${place}/`)), `${name} uses ${used}`);
    }
  }
});

test('logic/ works things out and never touches the page, the network or the storage', () => {
  for (const name of files.filter(name => name.startsWith('logic/'))) assert.doesNotMatch(code(name).replace(/\/\/.*|\/\*[\s\S]*?\*\//g, ''), /\b(document|window|localStorage|fetch)\b/, name);
});

test('every file that is used is there, and none comes from elsewhere', () => {
  for (const name of files) for (const [, path] of code(name).matchAll(IMPORT)) assert.ok(path.startsWith('.') && files.includes(posix.join(posix.dirname(name), path)), `${name} uses ${path}`);
  assert.match(readFileSync(new URL('../index.html', SRC), 'utf8'), /Content-Security-Policy" content="default-src 'self'/);
});
