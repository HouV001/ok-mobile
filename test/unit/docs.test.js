import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const ROOT = join(import.meta.dirname, '../..');
const read = name => readFileSync(join(ROOT, name), 'utf8');
const pages = ['.', 'docs', '.github'].flatMap(folder => readdirSync(join(ROOT, folder)).filter(file => file.endsWith('.md')).map(file => join(folder, file)));

/** The projects in the list of supported games: the picture, and where its link leads. */
const listed = name => [...read(name).matchAll(/projects\/([\w-]+)\.webp"[^>]*> \| [^|]+ \| \[[^\]]+\]\(([^)]+)\)/g)].map(([, id, link]) => ({ id, link }));

test('both READMEs list every project of OK-Manager, in the same order', () => {
  const zh = listed('README.md'), pictures = readdirSync(join(ROOT, 'web/icons/projects')).map(file => file.replace('.webp', ''));
  assert.deepEqual(zh.map(one => one.id).sort(), pictures.sort());
  assert.deepEqual(listed('README_en.md'), zh);
});

test('both READMEs name the current version of the app, and the PC version it needs', () => {
  const { version } = JSON.parse(read('package.json')), needs = [];
  for (const [name, label] of [['README.md', '版本'], ['README_en.md', 'Versions']]) {
    const [, app, pc] = new RegExp(`^\\*\\*${label}\\*\\*.*? v([\\d.]+\\d).*? v([\\d.]+-phone\\.\\d+)`, 'm').exec(read(name)) ?? [];
    assert.equal(app, version, name);
    needs.push(pc);
  }
  assert.equal(needs[0], needs[1]);
});

/** The name GitHub gives to a heading. */
const anchor = heading => heading.trim().toLowerCase().replace(/[^\p{L}\p{N}\s_-]/gu, '').replaceAll(' ', '-');
const anchors = name => [...read(name).matchAll(/^#+ (.+)$/gm)].map(([, heading]) => anchor(heading));

test('every link and picture inside the project is there', () => {
  for (const page of pages) {
    const links = [...read(page).matchAll(/\]\(([^)\s]+)\)|(?:src|href)="([^"]+)"/g)].map(([, link, attribute]) => link ?? attribute).filter(link => !/^[a-z]+:/.test(link));
    for (const link of links) {
      const [path, heading] = link.split('#'), target = path ? join(page, '..', path) : page;
      assert.ok(existsSync(join(ROOT, target)), `${page}: ${link}`);
      if (heading) assert.ok(anchors(target).includes(decodeURIComponent(heading)), `${page}: ${link}`);
    }
  }
});
