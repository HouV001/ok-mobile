// The page when the PC has served it itself: any browser in the user's Tailscale network can open it, without the app. The
// page asks the same questions as in the app (PcLink.java); here they go straight to this one PC. The browser keeps the key
// in a cookie that no page can read, and the PC takes it only from its own page.
import { currentLanguage } from '../core/i18n.js';

const ANSWER_MS = 12000, NEWS_MS = 40000, WORK_MS = 75000; // As the app does it (Line.java, PcLink.java).
const KEPT = 'ok-mobile-browser';

let pc = null; // The PC as state.pcs has it, once this browser is paired.
const known = name => ({ id: 'here', name, label: '', address: globalThis.location?.hostname ?? '' });

async function talk(path, patience, body = null) {
  const stop = new AbortController(), timer = setTimeout(() => stop.abort(), patience);
  try {
    const response = await fetch(path, {
      method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), cache: 'no-store', signal: stop.signal,
      headers: { 'Accept-Language': currentLanguage() } // The PC words what went wrong.
    });
    return await response.json();
  } catch {
    return { ok: false, why: 'silent' };
  } finally {
    clearTimeout(timer);
  }
}

const first = (list, text) => list.find(([pattern]) => pattern.test(text))?.[1];

/** What the PC calls this browser in its list, such as "iPhone · Safari". Many of them claim to be others as well, so the order counts. */
export function browserName({ userAgent = '', maxTouchPoints = 0 } = globalThis.navigator ?? {}) {
  const device = first([[/iPhone/, 'iPhone'], [/iPad/, 'iPad'], [/Android/, 'Android'], [/Windows/, 'Windows'],
    [/Macintosh/, maxTouchPoints > 1 ? 'iPad' : 'Mac'], [/Linux|CrOS/, 'Linux']], userAgent);
  const browser = first([[/MicroMessenger/, 'WeChat'], [/QQBrowser|QQ\//, 'QQ'], [/VivoBrowser/i, 'vivo'], [/HuaweiBrowser/i, 'Huawei'], [/MiuiBrowser/i, 'Xiaomi'],
    [/HeyTapBrowser/i, 'OPPO'], [/SamsungBrowser/, 'Samsung'], [/Edg/, 'Edge'], [/OPR|Opera/, 'Opera'], [/Firefox|FxiOS/, 'Firefox'],
    [/Chrome|CriOS/, 'Chrome'], [/Safari/, 'Safari']], userAgent);
  return [device, browser].filter(Boolean).join(' · ') || 'Browser';
}

/** This browser's own id, so that pairing again takes the place of its last entry on the PC. */
function ownId() {
  try {
    const id = localStorage.getItem(KEPT) ?? Array.from(crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('');
    localStorage.setItem(KEPT, id);
    return id;
  } catch {
    return ''; // A browser that keeps nothing is a new one every time.
  }
}

/** @param who What the PC has said about itself, and whether it knows this browser. */
export function meet(who) {
  pc = who.paired ? known(who.name) : null;
  return { ok: true, here: true, language: who.language, pcs: pc ? [pc] : [], pc: pc?.id ?? '', app: null };
}

/** The questions of the page, as `ask` in link.js. What only the app can do is not asked here. */
export async function askHere(what, body) {
  switch (what) {
    case 'state': return talk(`/v1/state?after=${encodeURIComponent(body.after)}`, NEWS_MS);
    case 'command': return talk('/v1/command', WORK_MS, body.command);
    case 'pair': {
      const reply = await talk('/v1/pair', ANSWER_MS, { code: body.code, name: browserName(), phone: ownId() });
      return reply.ok ? { ok: true, pc: pc = known(reply.name) } : reply;
    }
    case 'forget': return talk('/v1/leave', ANSWER_MS, {});
    case 'network': return { ok: true, metered: false };
    default: return { ok: true, pc };
  }
}
