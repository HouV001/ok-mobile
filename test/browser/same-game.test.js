// A plan in which two tasks of one game stand apart: it says so, and one tap puts them together.
import { fast, run } from './browser.js';

const PLAN = "steps: [{ okww: null }, { m7a: null, maa: null }, { 'zzz-od': null }]";
const apart = s => {
  if (!s.includes(PLAN)) throw new Error('the plan of the demo has changed');
  return fast(s.replace(PLAN, "steps: [{ okww: 'TacetTask' }, { 'zzz-od': null }, { okww: 'DailyTask' }]"));
};
run(
  'tasks of the same game',
  async ({ page, check, sleep, shot }) => {
    const js = e => page.eval(e),
      card = `document.querySelectorAll('#plans .plan')[0]`,
      tip = `${card}.querySelector('.plan-scattered')`;
    const click = async (e, wait = 300) => {
      if (!(await js(`(()=>{const e=${e}; if(!e||e.disabled) return false; e.click(); return true})()`))) throw new Error('cannot click ' + e);
      await sleep(wait);
    };
    const tasks = () => js(`[...${card}.querySelectorAll(':scope > .plan-tasks .plan-task strong')].map(e=>e.textContent).join()`);
    await click(`document.querySelector('.tabs [data-tab="plans"]')`);
    check(
      'the plan says that the game is closed in between',
      !(await js(`${tip}.hidden`)) && (await js(`${tip}.querySelector('span').textContent`)) === '鸣潮 的任务没有挨着，中间会关一次游戏再打开。',
      await js(`${tip}.textContent`)
    );
    await js(`${tip}.scrollIntoView({ block: 'center' })`);
    await sleep(200);
    await shot('l1-apart');
    check(
      'the button is big enough for a finger, and nothing runs over the edge',
      await js(
        `(()=>{const b=${tip}.querySelector('button').getBoundingClientRect();return b.height>=44&&b.right<=innerWidth&&document.documentElement.scrollWidth<=innerWidth})()`
      ),
      await js(`(()=>{const b=${tip}.querySelector('button').getBoundingClientRect();return [b.width,b.height,b.right]})()`)
    );
    const before = await tasks();
    await click(`${tip}.querySelector('.plan-gather')`, 900);
    check('one tap puts them together', before === 'OK-WW,绝区零一条龙,OK-WW' && (await tasks()) === 'OK-WW,OK-WW,绝区零一条龙', [
      before,
      await tasks()
    ]);
    check('and the hint is gone', await js(`${tip}.hidden`));
    await shot('l2-together');
  },
  { patch: { '/src/demo/demo-pc.js': apart } }
);
