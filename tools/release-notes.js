// The notes of a release, out of both changelogs. Fails when the version is missing there, has no date yet, or is not the
// one in package.json, so a tag that was set too early does not become a release.
//   node tools/release-notes.js v1.2.3                 shows them
//   node tools/release-notes.js v1.2.3 dist/notes.md   writes them into a file
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const read = name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8');

/** What a changelog says about one version: `## v1.2.3 (2026-01-31)` and the lines below it. */
export function entryOf(changelog, version) {
  const found = changelog.replaceAll('\r\n', '\n').split(/^## /m).slice(1).find(part => part.split(/[\s（(]/)[0] === `v${version}`);
  if (!found) return null;
  const [title, ...lines] = found.split('\n');
  return { date: title.match(/\((\d{4}-\d\d-\d\d)\)/)?.[1] ?? null, text: lines.join('\n').trim() };
}

export function releaseNotes(tag, { version = JSON.parse(read('package.json')).version, zh = read('CHANGELOG.zh-CN.md'), en = read('CHANGELOG.md') } = {}) {
  if (tag !== `v${version}`) throw new Error(`标签是 ${tag}，package.json 里是 ${version}。`);
  const parts = [['CHANGELOG.zh-CN.md', entryOf(zh, version)], ['CHANGELOG.md', entryOf(en, version)]];
  for (const [name, entry] of parts) {
    if (!entry?.text) throw new Error(`${name} 里没有 v${version}。`);
    if (!entry.date) throw new Error(`${name} 里的 v${version} 还没有写日期。`);
  }
  return `${parts[0][1].text}\n\n---\n\n${parts[1][1].text}\n`;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [tag, file] = process.argv.slice(2);
  try { file ? writeFileSync(file, releaseNotes(tag)) : process.stdout.write(releaseNotes(tag)); }
  catch (error) { console.error(error.message); process.exit(1); }
}
