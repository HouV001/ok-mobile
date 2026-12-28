// The settings of the app: several PCs, pairing, languages, notifications, a new version.
import { run } from './browser.js';
import { pretendApp } from './pretend-app.js';

run(
  'the settings page and several PCs',
  async ({ app, page, check, sleep, textOf, shot }) => {
    const js = e => page.eval(e),
      wait = (e, ms) => page.waitFor(e, ms),
      text = sel => js(`document.querySelector(${JSON.stringify(sel)})?.textContent ?? ''`),
      click = async (sel, words = '') => {
        await js(
          `(()=>{const e=[...document.querySelectorAll(${JSON.stringify(sel)})].find(e=>e.textContent.includes(${JSON.stringify(words)}));if(!e)throw new Error('no '+${JSON.stringify(sel + ' ' + words)});e.click()})()`
        );
        await sleep(150);
      };
    const type = (sel, v) => js(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});e.value=${JSON.stringify(v)}})()`),
      online = () => wait(`document.documentElement.dataset.link==='online'`),
      said = what => app.said.filter(x => x[0] === what);
    const rows = sel =>
      js(
        `[...document.querySelectorAll('${sel} .pc')].map(r=>r.querySelector('strong').textContent+'|'+r.querySelector('small').textContent+'|'+r.querySelector('.option').getAttribute('aria-checked'))`
      );
    await online();
    check('starts with the PC used last', (await textOf('pc-name')) === 'GAMING-PC', await textOf('pc-name'));
    // Switching from the connection at the top.
    app.away.add('100.64.0.2');
    await page.tap('#link-button');
    await wait(`document.querySelector('#link-pcs').textContent.includes('连不上')`);
    await shot('s1-switch');
    check(
      'the sheet lists the PCs and says which can be reached',
      JSON.stringify(await rows('#link-pcs')) === JSON.stringify(['GAMING-PC|已连接 · 100.64.0.1|true', '书房|连不上 · 100.64.0.2|false']),
      await rows('#link-pcs')
    );
    await js(`document.querySelector('#link .close').click()`);
    app.away.clear();
    await page.tap('#link-button');
    await wait(`document.querySelector('#link-pcs').textContent.includes('在线')`);
    await page.tap('#link-pcs .pc:nth-child(2) .option');
    await wait(`document.getElementById('pc-name').textContent==='书房'`);
    await online();
    check(
      'one tap switches to the other PC, and the app remembers it',
      app.pc === 'id2' && !(await js(`document.getElementById('link').open`)),
      app.pc
    );
    await click('#action');
    await wait(`document.getElementById('hero').dataset.mode==='live'`, 12000);
    await wait(`document.getElementById('confirm').open`);
    await shot('s0-tell');
    check('the first start asks whether to tell how it ends', (await textOf('confirm-title')) === '要通知你吗？');
    await click('#confirm-no');
    await sleep(300);
    check('and only once', app.prefs.asked === true && !app.prefs.notify, app.prefs);
    check(
      'commands go to that PC only',
      app.machines.get('100.64.0.2').snapshot.queue.state === 'running' && app.machines.get('100.64.0.1').snapshot.queue.state === 'idle'
    );
    check('the app is told that something runs', app.busy.pc === 'id2' && app.busy.on === true && Math.abs(app.busy.offset) < 3000, app.busy);
    // The 设置 page.
    await page.tap('.tabs [data-tab="setup"]');
    await sleep(300);
    await shot('s2-setup');
    check('the page says what it is connected to', (await textOf('setup-note')) === '已连接 书房。', await textOf('setup-note'));
    check(
      'it has the version of the PC and of the app',
      (await textOf('setup-pc-version')) === '0.1.64' && (await text('#setup-version strong')) === '0.5.0',
      [await textOf('setup-pc-version'), await text('#setup-version strong')]
    );
    await page.tap('#setup-pcs .pc:nth-child(1) .more');
    await sleep(300);
    await shot('s3-pc');
    await type('#pc-label', '客厅');
    await type('#pc-address', 'http://100.64.0.9:5181/');
    await click('#pc-save');
    await wait(`!document.getElementById('pc-problem').hidden`);
    check(
      'an address where no PC answers is not kept',
      /请确认电脑开着/.test(await textOf('pc-problem')) && app.pcs[0].address === '100.64.0.1',
      await textOf('pc-problem')
    );
    await shot('s4-problem');
    await type('#pc-address', '100.64.0.2');
    await click('#pc-save');
    await wait(`document.getElementById('pc-problem').textContent.includes('不认识')`);
    check('nor the address of another PC', app.pcs[0].address === '100.64.0.1');
    app.machines.set('100.64.0.7', app.machines.get('100.64.0.1'));
    await type('#pc-address', '100.64.0.7');
    await click('#pc-save');
    await wait(`!document.getElementById('pc').open`);
    check(
      'a new address of the same PC is taken without pairing again, and so is its new name',
      app.pcs[0].address === '100.64.0.7' && (await rows('#setup-pcs'))[0].startsWith('客厅|'),
      await rows('#setup-pcs')
    );
    await page.tap('#setup-pcs .pc:nth-child(1) .option');
    await wait(`document.getElementById('pc-name').textContent==='客厅'`);
    await online();
    check('a tap in the list switches, too', app.pc === 'id1');
    await page.tap('#setup-pcs .pc:nth-child(1) .more');
    await sleep(200);
    await type('#pc-label', '卧室');
    await click('#pc-save');
    await wait(`!document.getElementById('pc').open`);
    check('a new name of the current PC shows at the top at once', (await textOf('pc-name')) === '卧室', await textOf('pc-name'));
    await page.tap('#setup-pcs .pc:nth-child(1) .more');
    await sleep(200);
    await type('#pc-label', '客厅');
    await click('#pc-save');
    await wait(`!document.getElementById('pc').open`);
    await js(`document.querySelector('.tabs [data-tab="plans"]').click()`);
    await sleep(200);
    await click('#plans .time-button');
    await sleep(200);
    check('the days of a plan', (await text('#time-days')) === '一二三四五六日', await text('#time-days'));
    await js(`document.querySelector('#time .close').click()`);
    await page.tap('.tabs [data-tab="setup"]');
    await sleep(200);
    // Another PC.
    app.machine('THIRD', '100.64.0.3');
    await click('#setup-add');
    await sleep(200);
    await type('#connect-address', '100。64。0。3');
    await type('#connect-code', '１２３ ４５6');
    await click('#connect-go');
    await wait(`document.getElementById('pc-name').textContent==='THIRD'`);
    await online();
    check('another PC can be paired and is used at once', app.pcs.length === 3 && app.pc === 'id3', app.pcs);
    await click('#setup-add');
    await sleep(200);
    await type('#connect-address', '100.64.0.3');
    await type('#connect-code', '123456');
    await click('#connect-go');
    await wait(`!document.getElementById('connect').open`);
    await sleep(300);
    check('pairing again does not list it twice', (await rows('#setup-pcs')).length === 3, await rows('#setup-pcs'));
    // The PC has thrown this phone out.
    app.machines.get('100.64.0.3').left = true;
    for (const w of app.machines.get('100.64.0.3').waiting) w();
    await wait(`document.documentElement.dataset.link==='offline'`, 12000);
    await page.tap('#link-button');
    await sleep(300);
    check('a PC that forgot the phone offers to pair again', (await textOf('link-again')) === '重新配对', await textOf('link-again'));
    await click('#link-again');
    await sleep(200);
    check('with its address filled in', (await js(`document.getElementById('connect-address').value`)) === '100.64.0.3');
    await js(`document.querySelector('#connect .close').click()`);
    await page.tap('#setup-pcs .pc:nth-child(3) .more');
    await sleep(200);
    await click('#pc-forget');
    await sleep(200);
    await shot('s5-remove');
    await click('#confirm-yes');
    await wait(`document.getElementById('pc-name').textContent!=='THIRD'`);
    await online();
    check('removing the current PC turns to another one', app.pcs.length === 2 && (await textOf('pc-name')) === '客厅', [
      app.pcs,
      await textOf('pc-name')
    ]);
    // What the app itself should be like.
    await click('#setup-language');
    await sleep(200);
    await shot('s6-language');
    await click('#options .option', 'English');
    await wait(`document.getElementById('confirm').open`);
    await shot('s7-both');
    check(
      'the page speaks English, and asks about the PC',
      (await textOf('confirm-title')) === 'Use English on the PC, too?' &&
        (await text('.tabs [data-tab="setup"]')) === 'Settings' &&
        (await js('document.documentElement.lang')) === 'en',
      [await textOf('confirm-title'), await text('.tabs [data-tab="setup"]')]
    );
    await click('#confirm-yes');
    await wait(`document.querySelector('#setup-pc-language strong').textContent==='English'`);
    check('the PC changes with it', app.machines.get('100.64.0.7').language === 'en' && app.prefs.language === 'en');
    await shot('s8-english');
    await js(`document.querySelector('.tabs [data-tab="plans"]').click()`);
    await sleep(200);
    await click('#plans .time-button');
    await sleep(200);
    check('the days of a plan change with the language', (await text('#time-days')) === 'MoTuWeThFrSaSu', await text('#time-days'));
    await js(`document.querySelector('#time .close').click()`);
    await page.tap('.tabs [data-tab="setup"]');
    await sleep(200);
    check(
      'nothing on the page is left in Chinese',
      !/[\u3400-\u9fff]/.test(
        (await js(`[...document.querySelectorAll('.tabs button:not([hidden]),[data-for="setup"],#help')].map(e=>e.textContent).join()`)).replace(
          /客厅|书房|简体中文|繁體中文/g,
          ''
        )
      ),
      await js(`document.querySelector('main [data-for="setup"]').textContent`)
    );
    await click('#setup-language');
    await sleep(150);
    await click('#options .option', '繁體中文');
    await wait(`document.getElementById('confirm').open`);
    await click('#confirm-no');
    check(
      'back in Chinese, the other kind',
      (await text('.tabs [data-tab="setup"]')) === '設定' && app.machines.get('100.64.0.7').language === 'en',
      await text('.tabs [data-tab="setup"]')
    );
    await click('#setup-language');
    await sleep(150);
    await click('#options .option', '跟隨系統');
    await sleep(300);
    await js(`document.getElementById('confirm').open&&document.getElementById('confirm-no').click()`);
    check('and as the phone is set', (await text('.tabs [data-tab="setup"]')) === '设置' && app.prefs.language === 'system');
    await click('#setup-theme');
    await sleep(150);
    await click('#options .option', '深色');
    await sleep(200);
    check('the app is told the theme', app.prefs.theme === 'dark' && (await text('#setup-theme strong')) === '深色');
    app.denied = true;
    await click('#setup-notify');
    await wait(`document.getElementById('toast').textContent.includes('没有允许')`);
    check('without permission the switch goes back', (await js(`document.getElementById('setup-notify').getAttribute('aria-checked')`)) === 'false');
    app.denied = false;
    await click('#setup-notify');
    await wait(`document.getElementById('notices').open`);
    // Whoever turns them on is led to see whether the phone lets them through.
    const buttons = () => js(`[...document.querySelectorAll('#notices-try button')].map(b=>b.textContent+(b.classList.contains('main')?'!':'')).join()`),
      steps = () => js(`[...document.querySelectorAll('#notices-steps button')].map(b=>b.querySelector('b').textContent+'|'+b.querySelector('strong').textContent+'|'+b.disabled).join()`),
      opened = () => said('permissions').at(-1)?.[1].for,
      saysPop = words => wait(`document.getElementById('notices-can-pop').textContent.includes(${JSON.stringify(words)})`);
    check('turning them on leads to a try', (await buttons()) === '发一条试试!', await buttons());
    await click('#notices-try button', '发一条试试');
    await saysPop('刚发了一条');
    check('one is sent, and the user is asked whether it popped up', said('try').length === 1 && (await buttons()) === '没有弹出来,弹出来了!', [app.said, await buttons()]);
    await click('#notices-try button', '没有弹出来');
    await shot('s8b-notices');
    check('when it did not, the sheet says where to allow it', /「提醒方式」/.test(await textOf('notices-can-pop')), await textOf('notices-can-pop'));
    await click('#notices-try button', '去打开');
    check('and leads there', opened() === 'pop', app.said);
    await js(`okHere(false)`);
    await saysPop('打开「悬浮通知」以后');
    await click('#notices-try button', '再试一次');
    await saysPop('刚发了一条');
    await click('#notices-try button', '弹出来了');
    check('back from there it is tried again', said('try').length === 2 && (await textOf('notices-can-pop')) === '能弹出来，没有问题。', await textOf('notices-can-pop'));
    check('going on in the background takes three steps on this phone', (await steps()) === '允许后台运行||false,后台耗电管理||false,自启动||false', await steps());
    for (const [label, what] of [['允许后台运行', 'stay'], ['后台耗电管理', 'battery'], ['自启动', 'start']]) {
      await click('#notices-steps button', label);
      check(`one tap leads to ${what}`, opened() === what, app.said);
    }
    const at = Date.now() - 180000;
    Object.assign(app.phone, { stays: true, held: { at, ms: 62000 }, told: [{ at, title: '计划「每日清单」 跑完了' }] });
    await js(`okHere(false)`);
    await wait(`document.querySelector('#notices-steps strong').textContent === '已允许'`);
    check(
      'what has changed shows at once, and what the phone has done',
      (await steps()).startsWith('允许后台运行|已允许|true,') && /停了 1 分 2 秒/.test(await textOf('notices-held')) && /每日清单.*\d\d:\d\d$/.test(await textOf('notices-told')),
      [await steps(), await textOf('notices-held'), await textOf('notices-told')]
    );
    await js(`document.querySelector('#notices .close').click()`);
    await js(`okHere(true)`);
    await page.tap('.tabs [data-tab="home"]');
    await sleep(200);
    check('a phone that has stopped the app for long is reported on the first page', !(await js(`document.getElementById('cut-off').hidden`)));
    await click('#cut-off-open');
    await wait(`document.getElementById('notices').open`);
    check('which leads to the same sheet', await js(`document.getElementById('cut-off').hidden`));
    await js(`document.querySelector('#notices .close').click()`);
    await page.tap('.tabs [data-tab="setup"]');
    await sleep(200);
    await click('#setup-awake');
    await click('#setup-sparing');
    await sleep(200);
    check('switches are kept by the app', app.prefs.notify === true && app.prefs.awake === true && app.prefs.sparing === true, app.prefs);
    // A new version on the PC.
    check('no word about updates while there is none', !(await js(`document.querySelector('.tabs [data-tab=setup]').classList.contains('live')`)));
    app.offered = '0.10.0';
    app.machines.get('100.64.0.7').rev++;
    for (const w of app.machines.get('100.64.0.7').waiting) w();
    await wait(`document.querySelector('.tabs [data-tab=setup]').classList.contains('live')`, 12000);
    await shot('s9-update');
    await click('#setup-version');
    await sleep(200);
    await click('#confirm-yes');
    await sleep(200);
    check(
      'a newer one is offered, and opens the page of that PC',
      app.opened.join() === '100.64.0.7' && (await text('#setup-version strong')).includes('0.10.0'),
      app.opened
    );
    await click('#setup-source');
    await sleep(200);
    check('the source code is one tap away', app.opened.at(-1) === 'source', app.opened);
    await click('#setup-help');
    await sleep(300);
    await click('#help summary', '电脑的地址变了');
    await sleep(200);
    await shot('s10-help');
    await js(`document.querySelector('#help .close').click()`);
    // On mobile data pictures wait.
    app.metered = true;
    await page.tap('.tabs [data-tab="home"]');
    await click('#action');
    await wait(`document.querySelector('#hero-picture:not([hidden]) .empty')?.textContent.includes('正在用流量')`, 20000);
    await shot('s11-sparing');
    await page.tap('#hero-picture');
    await wait(`!document.querySelector('#hero-picture img').hidden`);
    check('on mobile data a picture waits for a tap, and then comes', true);
    // From a notification.
    await js(`okShow('runs','id2')`);
    await wait(`document.getElementById('pc-name').textContent==='书房'`);
    await online();
    check('a notification leads to the runs of its PC', (await js('document.documentElement.dataset.tab')) === 'runs' && app.pc === 'id2');
    // Without any PC.
    await page.tap('.tabs [data-tab="setup"]');
    for (let i = 0; i < 2; i++) {
      await click('#setup-pcs .more');
      await sleep(100);
      await click('#pc-forget');
      await sleep(150);
      await click('#confirm-yes');
      await sleep(300);
    }
    check(
      'without a PC the settings stay, and offer to add one',
      (await js('document.documentElement.dataset.link')) === 'new' &&
        (await js(`[...document.querySelectorAll('.tabs button:not([hidden])')].map(b=>b.dataset.tab).join()`)) === 'home,setup' &&
        !(await js(`document.getElementById('setup-no-pc').hidden`)),
      await js(`[...document.querySelectorAll('.tabs button:not([hidden])')].map(b=>b.dataset.tab).join()`)
    );
    await shot('s12-none');
    await page.tap('.tabs [data-tab="home"]');
    await sleep(200);
    await shot('s13-new');
    await click('#try-demo');
    await online();
    await page.tap('#link-button');
    await sleep(300);
    await shot('s14-demo');
    check('the demo is one more in the list', (await rows('#link-pcs')).join() === '演示模式|现在看到的是一台模拟电脑|true', await rows('#link-pcs'));
  },
  {
    at: () =>
      pretendApp({
        pcs: [
          ['GAMING-PC', '100.64.0.1'],
          ['STUDY', '100.64.0.2', '书房']
        ]
      }),
    seconds: 150
  }
);
