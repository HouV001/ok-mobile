// Draws the pictures of the app from web/icons/ok-mobile.svg, and takes over the icons of the projects from OK-Manager.
//   node tools/icons.js                 the app's own icon, for the home screen and for Android
//   node tools/icons.js ../ok-manager   the icons in its scripts/icons as well, made small for the phone
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { launch } from './chrome.js';

const ICONS = join(import.meta.dirname, '../web/icons'), DRAWABLE = join(import.meta.dirname, '../android/app/src/main/res/drawable-nodpi');
const TYPES = { '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml' };
const browser = await launch(), page = await browser.page();
await page.goto('about:blank');

const address = (type, bytes) => `data:${type};base64,${bytes.toString('base64')}`;
/** Puts a picture on a square. `share` is how much of the width it takes; `ground` paints what is behind it. */
async function draw({ picture, size, type, quality = 1, share = 1, ground = '' }) {
  const drawn = await page.eval(`(async () => {
    const image = new Image();
    image.src = ${JSON.stringify(picture)};
    await image.decode();
    const canvas = document.createElement('canvas'), size = canvas.width = canvas.height = ${size}, g = canvas.getContext('2d');
    g.imageSmoothingQuality = 'high';
    ${ground}
    const scale = size * ${share} / Math.max(image.naturalWidth, image.naturalHeight), width = image.naturalWidth * scale, height = image.naturalHeight * scale;
    g.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
    return canvas.toDataURL('${type}', ${quality}).split(',')[1];
  })()`);
  return Buffer.from(drawn, 'base64');
}

const svg = readFileSync(join(ICONS, 'ok-mobile.svg'), 'utf8'), tiger = address('image/svg+xml', Buffer.from(svg));
const BLUE = `const blue = g.createLinearGradient(0, 0, size, size); blue.addColorStop(0, '#3F74F2'); blue.addColorStop(1, '#163CAF'); g.fillStyle = blue; g.fillRect(0, 0, size, size);`;
for (const [name, size, share] of [['app-192.png', 192, 0.74], ['app-512.png', 512, 0.74], ['apple-touch-icon.png', 180, 0.8]]) {
  writeFileSync(join(ICONS, name), await draw({ picture: tiger, size, share, type: 'image/png', ground: BLUE }));
}
// Android cuts the outer sixth of each layer away, so the head takes 56 of 108 parts.
writeFileSync(join(DRAWABLE, 'tiger.webp'), await draw({ picture: tiger, size: 432, share: 0.56, type: 'image/webp' }));

if (process.argv[2]) {
  const from = join(process.argv[2], 'scripts/icons');
  for (const file of readdirSync(from)) {
    const picture = address(TYPES[extname(file)], readFileSync(join(from, file)));
    writeFileSync(join(ICONS, 'projects', `${basename(file, extname(file))}.webp`), await draw({ picture, size: 144, type: 'image/webp', quality: 0.88 }));
  }
}
await browser.close();
console.log('好了。请用 git diff 看看哪些图变了。');
process.exit(0);
