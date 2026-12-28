import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { currentLanguage, languageFor, list, sentences, setLanguage, t } from '../../web/src/core/i18n.js';
import en from '../../web/src/lang/en.js';
import hant from '../../web/src/lang/zh-Hant.js';
import { gameHero } from '../../web/src/logic/view-games.js';
import { nextRunView, runsView } from '../../web/src/logic/view-plans.js';
import { heroView, stopQuestion } from '../../web/src/logic/view.js';
import { daysText } from '../../web/src/logic/plan-draft.js';
import { dayName, duration } from '../../web/src/logic/time.js';
import { game, project, running, several, snapshot } from './helpers.js';
import { keysOfThePage } from '../../tools/texts.js';

afterEach(() => setLanguage('zh-Hans'));
const keys = keysOfThePage();
const numbered = text => [...new Set(text.match(/\{\d\}/g) ?? [])].sort().join();

for (const [name, table] of Object.entries({ en, 'zh-Hant': hant })) {
  test(`every text of the page is there in ${name}, and nothing that is no longer used`, () => {
    assert.ok(keys.length > 450);
    assert.deepEqual(keys.filter(key => !(key in table)), []);
    assert.deepEqual(Object.keys(table).filter(key => key !== '、' && !keys.includes(key)), []);
  });
  test(`no number or name gets lost in ${name}`, () => {
    for (const [key, text] of Object.entries(table)) {
      if (typeof text === 'function') assert.ok(text(1, 2, 3).length > 0, key);
      else assert.equal(numbered(text), numbered(key), key);
    }
  });
}

test('the English texts have no Chinese left in them', () => {
  for (const [key, text] of Object.entries(en)) assert.doesNotMatch(typeof text === 'function' ? text(1, 2) : text, /[\u3001-\u303f\u3400-\u9fff\uff00-\uffef]/, key);
});

test('a phone gets the language it is set to, and English when that is none of the three', () => {
  for (const [tag, expected] of [['zh-CN', 'zh-Hans'], ['zh', 'zh-Hans'], ['zh-Hans-SG', 'zh-Hans'], ['zh-TW', 'zh-Hant'], ['zh-Hant-HK', 'zh-Hant'], ['zh-MO', 'zh-Hant'], ['en-US', 'en'], ['ja-JP', 'en'], [undefined, 'en']]) assert.equal(languageFor(tag), expected, tag);
});

test('texts are looked up with what changes in them; what is not known stays as it came', () => {
  assert.equal(t`还有 ${3} 个没跑`, '还有 3 个没跑');
  setLanguage('en');
  assert.equal(currentLanguage(), 'en');
  assert.equal(t`还有 ${3} 个没跑`, '3 left to run');
  assert.equal(t`${1} 个任务失败`, '1 task failed');
  assert.equal(t`${2} 个任务失败`, '2 tasks failed');
  assert.equal(t('OK-WW {0}'), 'OK-WW {0}');
  assert.equal(list(['A', 'B']), 'A, B');
  assert.equal(sentences('One.', '', null, 'Two.'), 'One. Two.');
  assert.equal(t`停止 ${'$& {0}'}？`, 'Stop $& {0}?'); // A name is never read as a pattern.
  setLanguage('zh-Hant');
  assert.equal(t`${2} 个任务失败`, '2 個任務失敗');
  assert.equal(list(['A', 'B']), 'A、B');
});

test('whole pages speak English, from the days to the questions', () => {
  setLanguage('en');
  const idle = snapshot([several('a'), several('b', { daily: 'Failed' })]);
  const hero = heroView({ status: 'online', snapshot: idle });
  assert.deepEqual([hero.title, hero.note, hero.action.label], ['1 task failed', 'The queue runs when you tap “Start the queue”. Tap a task to see why. Starting again runs all 2 once more.', 'Start the queue']);
  const busy = snapshot([running('a'), project('b')], { state: 'running', items: [{ id: 'a', key: '', state: 'Running' }, { id: 'b', key: '', state: 'Pending' }] });
  assert.equal(stopQuestion(busy).text, 'A will stop. 1 more task will be called off.');
  const page = snapshot([running('a', { runningTask: 'Daily Task' })], {}, { games: [game('1', ['a'])] });
  assert.match(gameHero(page, page.games[0], page.projects[0], { now: Date.parse('2026-12-27T12:01:05+08:00') }).note, /^A Running Daily Task · 1:05$/);
  assert.deepEqual([daysText([1, 3]), daysText([1, 2, 3, 4, 5]), daysText(null)], ['Mo, We', 'Weekdays', 'Every day']);
  assert.deepEqual([dayName('2026-12-20', '2026-12-27'), dayName('2026-12-26', '2026-12-27'), dayName('2026-12-24', '2026-12-27')], ['Dec 20', 'Yesterday', 'Thu']);
  assert.equal(duration('2026-12-27T08:00:00+08:00', '2026-12-27T08:03:05+08:00'), '3 min 5 s');
  assert.equal(runsView([], '2026-12-27').title, 'No runs yet');
  assert.equal(nextRunView({ status: 'offline', snapshot: null }).title, 'The PC cannot be reached');
});
