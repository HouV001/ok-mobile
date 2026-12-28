import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { currentLanguage, setLanguage } from '../../web/src/core/i18n.js';
import { ask } from '../../web/src/pc/link.js';
import { prefs, readPrefs, setPref } from '../../web/src/core/prefs.js';

afterEach(() => { delete globalThis.fetch; setLanguage('zh-Hans'); });
/** An app around the page that gives this answer to everything. */
const app = reply => { const asked = []; globalThis.fetch = async (url, { headers }) => { asked.push([url, headers['X-Body'] && JSON.parse(decodeURIComponent(headers['X-Body']))]); return { ok: true, json: async () => reply }; }; return asked; };

test('what the app has kept counts; what makes no sense, or is new, stays at its default', () => {
  readPrefs({ language: 'en', theme: 5, notify: true, older: 'x' });
  assert.deepEqual({ ...prefs }, { language: 'en', theme: 'system', notify: true, awake: false, sparing: false, asked: false });
  assert.equal(currentLanguage(), 'en');
});

test('a choice shows at once, and is taken back when the phone does not allow it', async () => {
  readPrefs({ language: 'zh-Hans' });
  prefs.notify = false;
  const asked = app({ ok: false, why: 'denied' }), saving = setPref('notify', true);
  assert.equal(prefs.notify, true);
  assert.match(await saving, /没有允许 OK-Mobile 发通知/);
  assert.equal(prefs.notify, false);
  assert.deepEqual(asked, [['/pc/set', { notify: true }]]);
  app({ ok: true });
  assert.equal(await setPref('language', 'zh-Hant'), null);
  assert.equal(currentLanguage(), 'zh-Hant');
});

test('what went wrong on the phone is said in the chosen language; what the PC says is passed on', async () => {
  setLanguage('en');
  app({ ok: false, why: 'vpn' });
  assert.equal((await ask('state')).error, 'Tailscale is off on this phone. Please turn it on first.');
  app({ ok: false, error: 'from the PC' });
  assert.equal((await ask('state')).error, 'from the PC');
});
