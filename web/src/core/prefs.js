// What the user chose for the app itself. The Android app keeps it, because some of it is the app's own business; a page
// in a browser keeps it in that browser.
import { LANGUAGES, languageFor, setLanguage } from './i18n.js';
import { ask } from '../pc/link.js';

export const THEMES = ['system', 'light', 'dark'];
/**
 * notify: tell how a run ended. awake: keep the screen on during a run. sparing: no pictures by themselves on mobile data.
 * asked: the user has been asked about notify once.
 */
export const prefs = { language: 'system', theme: 'system', notify: false, awake: false, sparing: false, asked: false };

const KEPT = 'ok-mobile';
let inApp = false;
let pcLanguage = null; // In a browser: that of the PC that has served the page. What it says is in that language, too.

/** The language without a choice of one's own. */
export const systemLanguage = () => pcLanguage ?? languageFor(globalThis.navigator?.language);

function apply() {
  setLanguage(prefs.language in LANGUAGES ? prefs.language : systemLanguage());
  // In the app the theme comes from Android, which has to colour the system bars as well.
  if (inApp) return;
  if (prefs.theme === 'system') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = prefs.theme;
}

const take = saved => { for (const key of Object.keys(prefs)) if (typeof saved?.[key] === typeof prefs[key]) prefs[key] = saved[key]; };

/**
 * @param saved What the app around the page has kept; undefined in a browser.
 * @param language That of the PC, when it has served the page itself.
 */
export function readPrefs(saved, language = null) {
  inApp = saved !== undefined;
  pcLanguage = language in LANGUAGES ? language : null;
  if (inApp) take(saved);
  else try { take(JSON.parse(localStorage.getItem(KEPT))); } catch { /* A browser that keeps nothing. */ }
  apply();
}

/** The PC speaks another language now. */
export function followPc(language) {
  if (pcLanguage === null || language === pcLanguage || !(language in LANGUAGES)) return;
  pcLanguage = language;
  apply();
}

/** Answers what stood in the way, or null. */
export async function setPref(key, value) {
  const before = prefs[key];
  prefs[key] = value;
  apply();
  if (!inApp) {
    try { localStorage.setItem(KEPT, JSON.stringify(prefs)); } catch { /* It lasts until the page is closed. */ }
    return null;
  }
  const reply = await ask('set', { [key]: value }).catch(error => ({ ok: false, error: error.message }));
  if (reply.ok) return null;
  prefs[key] = before;
  apply();
  return reply.error;
}
