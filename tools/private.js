// Finds what belongs to one person or one computer in the files that would be published. `npm test` runs it, so nothing of
// that kind is committed by mistake. It never says what it found, only where, because its output ends up in public logs, too.
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { homedir, hostname, userInfo } from 'node:os';
import { basename, join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
// As in .gitignore, for a copy that is not a git repository.
const NOT_PUBLISHED = new Set(['.git', 'node_modules', 'dist', 'shots', 'build', '.gradle', '.kotlin', '.idea', '.vscode', 'local.json', 'local.properties']);
const PICTURES = /\.(png|webp|jpe?g|ico|gif)$/i, BINARY = /\.(png|webp|jpe?g|ico|gif|jar)$/i;
const NEVER = /\.(keystore|jks|p12|pfx|pem|key|apk|aab|log)$|^(state|local)\.json$|^\.env/i;

/** Every file that git would publish. */
export function publishedFiles() {
  try {
    const list = execFileSync('git', ['ls-files', '-co', '--exclude-standard', '-z'], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString();
    if (list) return [...new Set(list.split('\0').filter(Boolean))];
  } catch { /* No git here, or not a repository. */ }
  const walk = folder => readdirSync(join(ROOT, folder), { withFileTypes: true }).filter(entry => !NOT_PUBLISHED.has(entry.name))
    .flatMap(entry => entry.isDirectory() ? walk(`${folder}${entry.name}/`) : [`${folder}${entry.name}`]);
  return walk('');
}

const escaped = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const word = text => new RegExp(`(?<![\\p{L}\\p{N}_])${escaped(text)}(?![\\p{L}\\p{N}_])`, 'iu');

// Names that say nothing about anybody, and are words in our own texts as well.
const COMMON = /^(users?|admin|administrator|test(er)?|root|runner|ubuntu|home|desktop|laptop|android|dev|developer|guest|owner|windows|localhost|name|phone|player|games?|gaming)$/i;

/** Whoever publishes the project is named in its own address already. */
const published = () => JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).homepage.split('/');

/** The names of whoever runs this. They are asked for here rather than written down, which would publish them. */
function ownNames() {
  if (process.env.CI) return [];
  const names = [userInfo().username, hostname(), hostname().split('-')[0], basename(homedir())];
  for (const key of ['user.email', 'user.name']) {
    try { names.push(execFileSync('git', ['config', key], { cwd: ROOT, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim()); } catch { /* Not set. */ }
  }
  return [...new Set(names)].filter(name => name.length > 2 && !/noreply/.test(name) && !COMMON.test(name) && !published().includes(name)).map(word);
}

// Tailscale gives every device an address from 100.64.0.0/10. These are made up, for tests and examples.
const MADE_UP = /^100\.(64\.0\.\d+|100\.1\.2|101\.102\.103|127\.255\.25[45])$/;
const inTailscale = text => (text.match(/\b100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.\d{1,3}\.\d{1,3}\b/g) ?? []).some(address => !MADE_UP.test(address));

const RULES = [
  ['a folder of one person', text => /[a-z]:[\\/]+Users[\\/]+(?!you\b)\w/i.test(text) || /\/(home|Users)\/(?!you\b|runner\b)\w/.test(text)],
  ['an e-mail address', text => (text.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g) ?? []).some(address => !/@(users\.noreply\.github\.com|example\.\w+)$/.test(address))],
  ['a private key', text => /-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(text)],
  ['an access token', text => /\b(gh[pousr]_[A-Za-z0-9]{20,}|github_pat_\w{20,}|sk-[\w-]{20,}|AKIA[0-9A-Z]{16})\b/.test(text)],
  ['a real address inside Tailscale', inTailscale]
];

/** Cameras and drawing programs write names, places and times into pictures. */
function hiddenInPicture(bytes) {
  if (bytes.subarray(1, 4).toString() === 'PNG') {
    for (let at = 8; at < bytes.length; at += 12 + bytes.readUInt32BE(at)) if (['tEXt', 'iTXt', 'zTXt', 'eXIf', 'tIME'].includes(bytes.toString('latin1', at + 4, at + 8))) return true;
    return false;
  }
  if (bytes.toString('latin1', 0, 4) === 'RIFF') {
    for (let at = 12; at + 8 <= bytes.length; at += 8 + bytes.readUInt32LE(at + 4) + (bytes.readUInt32LE(at + 4) & 1)) if (['EXIF', 'XMP '].includes(bytes.toString('latin1', at, at + 4))) return true;
    return false;
  }
  return bytes.includes('Exif') || bytes.includes('http://ns.adobe.com/');
}

/** What is wrong with a file, as [line, what]; nothing for most of them. */
export function privateIn(name, bytes, names = ownNames()) {
  if (NEVER.test(basename(name))) return [[0, 'a file that is not to be published']];
  if (PICTURES.test(name)) return hiddenInPicture(bytes) ? [[0, 'details hidden in a picture']] : [];
  if (BINARY.test(name)) return [];
  const found = [];
  bytes.toString('utf8').split('\n').forEach((text, i) => {
    for (const [what, applies] of RULES) if (applies(text)) found.push([i + 1, what]);
    if (names.some(own => own.test(text))) found.push([i + 1, 'the name of this computer or its user']);
  });
  return found;
}

/** "file:line what" for everything that should not be published. */
export function findPrivate(files = publishedFiles()) {
  const names = ownNames();
  return files.flatMap(name => privateIn(name, readFileSync(join(ROOT, name)), names).map(([line, what]) => `${name}${line ? `:${line}` : ''} ${what}`));
}
