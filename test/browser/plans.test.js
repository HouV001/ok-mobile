// Plans: every task can be opened, changed, set up and removed right where it stands.
import { run } from './browser.js';

run('plans', async ({ page, check, sleep, textOf, shot, mode }) => {
  const click = async (js, wait = 250) => {
    if (!(await page.eval(`(()=>{const e=${js}; if(!e||e.disabled) return false; e.click(); return true})()`))) throw new Error('cannot click ' + js);
    await sleep(wait);
  };
  const byText = (sel, w) => `[...document.querySelectorAll('${sel}')].find(e=>e.offsetParent&&e.textContent.includes('${w}'))`,
    all = sel => page.eval(`[...document.querySelectorAll('${sel}')].filter(e=>e.offsetParent).map(e=>e.textContent.replace(/\\s+/g,' ').trim())`);
  const open = id => page.eval(`document.getElementById('${id}').open`),
    tab = n => click(`document.querySelector('.tabs [data-tab="${n}"]')`),
    plan = i => `document.querySelectorAll('#plans .plan')[${i}]`;
  // The first page: one list at a time.
  check('the lists stand side by side', (await all('#lists .chip')).join() === '手动队列,每日清单,体力任务', await all('#lists .chip'));
  check(
    'the queue comes first, with its tasks',
    (await all('#queued li .line'))[0] === '每日任务' && (await textOf('others')).includes('其他项目 · 3'),
    await all('#queued li .line')
  );
  await click(byText('#lists .chip', '每日清单'));
  check(
    'a plan shows its own tasks and when it starts',
    /计划「每日清单」今天|计划「每日清单」明天/.test(await textOf('note')) &&
      (await textOf('action')) === '立即运行' &&
      !(await page.eval(`document.getElementById('others').offsetParent`)),
    await textOf('note')
  );
  await click(byText('#lists .chip', '体力任务'));
  check(
    'only the times that are on count',
    (await all('#queued li')).length === 2 && (await textOf('note')).includes('停用了'),
    await all('#queued li')
  );
  await click(`document.querySelector('#queued li .open')`);
  check(
    'its task opens as part of the plan',
    (await textOf('project-subtitle')) === '计划「体力任务」里的任务' &&
      (await textOf('project-task')).includes('无音区') &&
      (await page.eval(`document.getElementById('project-queue').hidden`))
  );
  await click(`document.querySelector('#project .close')`);
  await click(byText('#lists .chip', '手动队列'));
  // The plans page: each task is changed on the spot.
  await tab('plans');
  check('it is said how plans and the queue differ', (await textOf('plan-rule')).startsWith('每个计划跑它自己的任务'));
  check(
    'a card lists every task with what it runs',
    (await all('#plans .plan:nth-child(1) .plan-task')).join('|') ===
      'OOK-WW每日任务|三三月七小助手完整运行|MMAA和上一个同时 · 明日方舟助手|绝绝区零一条龙ZenlessZoneZero-OneDragon',
    await all('#plans .plan:nth-child(1) .plan-task')
  );
  check(
    'a plan with its own tasks for each time shows them under the time',
    (await page.eval(`[...${plan(1)}.querySelectorAll('.times > li')].map(l=>l.querySelectorAll('.plan-task').length).sort().join()`)) === '1,2'
  );
  await click(`${plan(0)}.querySelector('.plan-task')`);
  await click(`document.getElementById('project-task')`, 600);
  await click(byText('#options .option', '无音区'), 700);
  check(
    'another task is chosen and saved at once',
    (await page.eval(`document.querySelector('#project-task strong').textContent`)) === '无音区' &&
      (await all('#plans .plan-task'))[0]?.includes('无音区') !== false,
    await page.eval(`document.querySelector('#project-task strong').textContent`)
  );
  await click(`document.getElementById('project-settings')`, 700);
  check(
    'its settings open right there',
    (await open('settings')) &&
      (await textOf('settings-title')) === '无音区' &&
      !(await page.eval(`document.getElementById('settings-shared').hidden`)),
    await textOf('settings-title')
  );
  await shot('j1-settings');
  await click(`document.querySelector('#settings .close')`);
  await click(`document.getElementById('project-game')`, 500);
  check(
    'and it leads to the page of the game',
    (await page.eval(`document.documentElement.dataset.game`)) === 'yes' && (await textOf('game-title')) === '鸣潮' && !(await open('project'))
  );
  await tab('games');
  await tab('plans');
  await click(`${plan(0)}.querySelectorAll('.plan-task')[2]`);
  await click(`document.getElementById('project-together')`, 700);
  check(
    'two tasks at once can become one after the other',
    (await page.eval(`document.getElementById('project-together').getAttribute('aria-checked')`)) === 'false' &&
      !(await page.eval(`${plan(0)}.querySelectorAll('.plan-tasks > li')[2].classList.contains('together')`))
  );
  await click(`document.getElementById('project-remove')`);
  check('taking it out is asked first', (await textOf('confirm-title')) === '把 MAA 从计划里移除？');
  await click(`document.getElementById('confirm-yes')`, 800);
  check('then it is gone', (await page.eval(`${plan(0)}.querySelectorAll('.plan-task').length`)) === 3 && !(await open('project')));
  await click(`${plan(0)}.querySelector('.plan-add')`);
  await click(byText('#options .option', 'BetterGI'), 600);
  check('a new task asks for the project and then for the task', (await textOf('choices-title')) === 'BetterGI 跑什么');
  await click(byText('#options .option', '周常'), 900);
  check(
    'and stands at the end',
    (await page.eval(`${plan(0)}.querySelectorAll('.plan-task')[3]?.textContent.replace(/\\s+/g,'')`)) === 'BBetterGI周常',
    await page.eval(`${plan(0)}.textContent`)
  );
  await shot('j2-plan');
  // Which of its two times is the earlier one depends on the time of day: the demo counts them from now on.
  const ofOkww = `[...${plan(1)}.querySelectorAll('.times > li')].find(l=>l.textContent.includes('OK-WW'))`;
  await click(`${ofOkww}.querySelector('.time-button')`);
  check('a time shows what each project runs', (await all('#time-tasks .field')).join() === 'OK-WW 跑什么无音区', await all('#time-tasks .field'));
  await click(`document.querySelector('#time-tasks .field')`, 600);
  await click(byText('#options .option', '每日任务'));
  await click(`document.getElementById('time-save')`, 800);
  check('which can be changed there', (await page.eval(`${ofOkww}.querySelector('.plan-task .line').textContent`)) === '每日任务');
  // From a task into a plan, and from the queue into a new one.
  await tab('games');
  await click(byText('.card', '鸣潮'), 800);
  await click(byText('#task-groups .open', '噩梦巢穴任务'), 500);
  await click(`document.getElementById('settings-plan')`, 400);
  check(
    'a task can be added to any plan or time',
    (await all('#options .option strong')).length === 4 && (await all('#options .option strong')).at(-1) === '新建计划',
    await all('#options .option strong')
  );
  await click(byText('#options .option', '每日清单'), 900);
  check('and says so', (await textOf('toast')) === '已经加到计划「每日清单」。', await textOf('toast'));
  await click(`document.getElementById('settings-queue')`, 900);
  check(
    'or put into the queue',
    (await textOf('toast')) === '手动队列里会跑「噩梦巢穴任务」。' && (await page.eval(`document.getElementById('settings-queue').hidden`)),
    await textOf('toast')
  );
  await click(`document.querySelector('#settings .close')`);
  await tab('home');
  check('there it is', (await all('#queued li .line'))[0] === '噩梦巢穴任务', await all('#queued li .line'));
  await click(`document.getElementById('queue-plan')`, 400);
  check(
    'the queue becomes a new plan with the same tasks',
    (await open('plan-editor')) && (await all('#editor-items .line')).join() === '噩梦巢穴任务,完整运行,默认流程,默认流程',
    await all('#editor-items .line')
  );
  await click(`document.querySelector('#editor-items .open')`);
  await click(`document.getElementById('item-settings')`, 600);
  check('settings can be reached from the editor, too', (await textOf('settings-title')) === '噩梦巢穴任务');
  await click(`document.querySelector('#settings .close')`);
  await click(`document.querySelector('#item .close')`);
  await click(`document.getElementById('editor-add-item')`);
  await click(byText('#options .option', 'OK-WW'), 600);
  await click(byText('#options .option', '每日任务'), 300);
  await click(`document.getElementById('editor-skip')`);
  check(
    'a trap is pointed out: once a day means one task of each project',
    (await textOf('editor-skip-tip')).startsWith('OK-WW 在这个计划里有几个不同的任务'),
    await textOf('editor-skip-tip')
  );
  await shot('j3-editor');
  await click(`document.getElementById('editor-skip')`);
  check('and only then', await page.eval(`document.getElementById('editor-skip-tip').hidden`));
  await click(`document.getElementById('editor-save')`, 900);
  check('the new plan is saved', !(await open('plan-editor')) && (await all('#lists .chip')).length === 4, await all('#lists .chip'));
  // A plan with the same project twice: each of the two has its own state.
  await click(byText('#lists .chip', '计划 3'));
  await click(`document.getElementById('action')`, 400);
  await mode('live');
  await sleep(900);
  check(
    'during a plan the page shows that plan',
    (await page.eval(`document.querySelector('#queued h2').textContent`)) === '计划「计划 3」 · 5' &&
      !(await page.eval(`document.getElementById('lists').offsetParent`)) &&
      (await textOf('action')) === '停止计划',
    await page.eval(`document.querySelector('#queued h2').textContent`)
  );
  const lines = await all('#queued li .line');
  check(
    'only the task that runs is running, and both of one game stand together',
    lines[0].startsWith('噩梦巢穴任务 · 运行中') && lines[1] === '每日任务 · 等待中',
    lines
  );
  await shot('j4-live');
  await click(`document.getElementById('action')`);
  check('stopping the plan names it', (await textOf('confirm-title')) === '停止计划「计划 3」？');
  await click(`document.getElementById('confirm-yes')`);
  await mode('idle');
  await sleep(600);
  check(
    'afterwards the plan stays on the page, with its result above',
    (await textOf('last')).includes('计划「计划 3」') && (await all('#lists .chip[aria-checked="true"]'))[0] === '计划 3',
    await textOf('last')
  );
  await shot('j5-after');
});
