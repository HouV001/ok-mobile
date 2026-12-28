// Drawn stand-ins for the PC's run screenshots. Every one is labelled 示例画面.
import { t } from '../core/i18n.js';

const SCENES = {
  okww: { kind: 'hills', sky: ['#7cc7e8', '#fde9c4'], far: '#86b3bd', mid: '#4d8488', near: '#24494c', suit: '#f7efe0', foe: '#16292c', glow: '#ffd36b' },
  m7a: { kind: 'space', sky: ['#15163f', '#7a4fa8'], far: '#4a3f8c', mid: '#332a6b', near: '#1b1642', suit: '#ffd9ec', foe: '#0d0a26', glow: '#8fe3ff' },
  'zzz-od': { kind: 'city', sky: ['#2b2338', '#f08a4b'], far: '#6b3f52', mid: '#41283c', near: '#1f1522', suit: '#e9f7c6', foe: '#120c15', glow: '#d6ff5c' },
  bettergi: { kind: 'hills', sky: ['#5fb7f0', '#e9f7ff'], far: '#9fd0b0', mid: '#63a86f', near: '#33683f', suit: '#fff3df', foe: '#1d3a25', glow: '#a8f0e0' }
};

const range = n => Array.from({ length: n }, (_, i) => i);

const BACKDROPS = {
  hills: (c, drift) => `<circle cx="500" cy="92" r="34" fill="#fff" opacity=".85"/>
    <path transform="translate(${-drift / 2})" fill="${c.far}" d="M-60 250 L70 120 L150 200 L260 90 L380 215 L470 140 L600 235 L760 130 V360 H-60Z"/>
    <path transform="translate(${-drift})" fill="${c.mid}" d="M-60 270 Q60 190 190 250 T430 240 T820 220 V360 H-60Z"/>`,
  space: (c, drift) => `${range(26).map(i => `<circle cx="${(i * 97) % 640}" cy="${(i * 53) % 190}" r="${1 + i % 3 * .6}" fill="#fff" opacity="${.4 + i % 4 * .15}"/>`).join('')}
    <circle cx="470" cy="105" r="62" fill="${c.far}"/><ellipse cx="470" cy="105" rx="104" ry="16" fill="none" stroke="${c.glow}" stroke-width="5" opacity=".7" transform="rotate(-14 470 105)"/>
    <path transform="translate(${-drift})" fill="${c.mid}" d="M-60 262 H900 V360 H-60Z"/>
    ${range(9).map(i => `<rect x="${i * 100 - drift}" y="214" width="82" height="40" rx="10" fill="${c.mid}" stroke="${c.glow}" stroke-width="2"/>`).join('')}`,
  city: (c, drift) => [[c.far, 92, 1 / 2, 130], [c.mid, 74, 1, 178]].map(([fill, width, speed, top], layer) => range(12).map(i => {
    const h = top - 40 + (i * 37 + layer * 21) % 70;
    return `<rect x="${i * width - drift * speed - 40}" y="${h}" width="${width - 12}" height="260" fill="${fill}"/>
      ${range(4).map(w => `<rect x="${i * width - drift * speed - 26}" y="${h + 16 + w * 22}" width="${width - 52}" height="6" fill="${c.glow}" opacity="${(i + w) % 3 ? .15 : .7}"/>`).join('')}`;
  }).join('')).join('')
};

export function demoPicture(id, frame = 1) {
  const c = SCENES[id] ?? SCENES.okww;
  const drift = (frame * 22) % 120;
  const x = 214 + (frame % 3) * 14;
  const foeLife = 1 - (frame % 6) / 6;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" width="1280" height="720" font-family="sans-serif">
    <defs><linearGradient id="s" x2="0" y2="1"><stop stop-color="${c.sky[0]}"/><stop offset="1" stop-color="${c.sky[1]}"/></linearGradient></defs>
    <path fill="url(#s)" d="M0 0h640v360H0z"/>${BACKDROPS[c.kind](c, drift)}
    <path fill="${c.near}" d="M0 288 Q170 262 330 284 T640 276 V360 H0Z"/>
    <ellipse cx="${x}" cy="304" rx="34" ry="7" opacity=".35"/><ellipse cx="440" cy="306" rx="52" ry="9" opacity=".35"/>
    <path fill="${c.foe}" d="M392 304 q-6 -92 48 -100 q56 8 50 100 q-14 -14 -25 0 q-12 -14 -25 0 q-12 -14 -24 0 q-12 -14 -24 0z"/>
    <circle cx="424" cy="240" r="5" fill="${c.glow}"/><circle cx="452" cy="240" r="5" fill="${c.glow}"/>
    <path fill="${c.suit}" d="M${x - 17} 304 l5 -52 q12 -10 24 0 l7 52 q-18 8 -36 0z"/><circle cx="${x}" cy="236" r="13" fill="${c.suit}"/>
    <path stroke="${c.glow}" stroke-width="6" stroke-linecap="round" fill="none" opacity=".9" d="M${x + 14} 262 q60 ${frame % 2 ? -46 : 26} 118 -8"/>
    <path fill="#000" opacity=".35" d="M390 182h100v8H390z"/><path fill="#ff5d4d" d="M390 182h${100 * foeLife}v8H390z"/>
    <circle cx="52" cy="54" r="34" fill="#000" opacity=".35"/><circle cx="52" cy="54" r="34" fill="none" stroke="#fff" stroke-width="3" opacity=".8"/><path fill="#fff" d="M52 44l7 18-7-4-7 4z" transform="rotate(${frame * 40} 52 54)"/>
    <path fill="#000" opacity=".35" d="M220 332h200v10H220z"/><path fill="#7ee08a" d="M220 332h${150 + frame % 4 * 14}v10H220z"/>
    ${[[590, 318, 24], [540, 330, 18], [604, 266, 18]].map(([cx, cy, r]) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="#000" opacity=".35"/><circle cx="${cx}" cy="${cy}" r="${r - 7}" fill="#fff" opacity=".85"/>`).join('')}
    <path fill="#000" opacity=".45" d="M548 14h78v26h-78z"/><text x="587" y="32" text-anchor="middle" font-size="14" fill="#fff">${t`示例画面`}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg.replace(/\s*\n\s*/g, ''))}`;
}
