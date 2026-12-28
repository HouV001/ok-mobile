import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { entryOf, releaseNotes } from '../../tools/release-notes.js';

const file = name => readFileSync(new URL(`../../${name}`, import.meta.url), 'utf8');
const { version, homepage } = JSON.parse(file('package.json'));

test('both changelogs say what is new in this version', () => {
  for (const name of ['CHANGELOG.zh-CN.md', 'CHANGELOG.md']) assert.ok(entryOf(file(name), version)?.text, `${name} has nothing about v${version}`);
});

test('the version is a number that Android can count with', () => {
  assert.match(version, /^\d{1,3}\.\d{1,2}\.\d{1,2}$/);
});

test('the app leads to the source code of this very project', () => {
  assert.ok(file('web/src/pages/settings.js').includes(`'${homepage}'`));
  assert.ok(file('android/app/src/main/java/app/okmanager/mobile/PcLink.java').includes(`"${homepage}"`));
});

const zh = '# 更新日志\n\n## v1.2.0 (2026-01-31)\n- 新的。\n\n## v1.1.0 (2026-01-01)\n- 旧的。\n', en = '# Changelog\n\n## v1.2.0 (2026-01-31)\n- New.\n';

test('a release gets the notes of its version in both languages', () => {
  assert.equal(releaseNotes('v1.2.0', { version: '1.2.0', zh, en }), '- 新的。\n\n---\n\n- New.\n');
  assert.deepEqual(entryOf(zh.replaceAll('\n', '\r\n'), '1.1.0'), { date: '2026-01-01', text: '- 旧的。' });
});

test('a tag that does not fit, or notes that are missing or have no date, stop it', () => {
  assert.throws(() => releaseNotes('v1.3.0', { version: '1.2.0', zh, en }), /标签/);
  assert.throws(() => releaseNotes('v1.1.0', { version: '1.1.0', zh, en }), /CHANGELOG\.md 里没有/);
  assert.throws(() => releaseNotes('v1.2.0', { version: '1.2.0', zh: zh.replace('(2026-01-31)', '(未发布)'), en }), /还没有写日期/);
});
