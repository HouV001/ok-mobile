// Names come from the PC and can be anything: very long, or look like HTML.
import { fast, run } from './browser.js';

run(
  'strange names',
  async ({ page, check, sleep, textOf, shot, mode }) => {
    await shot('hostile-list');
    await page.eval("document.getElementById('action').click()");
    await mode('live');
    await sleep(200);
    await shot('hostile-running');
    await mode('idle');
    await page.eval("document.querySelector('#queued li .open').click()");
    await sleep(300);
    await shot('hostile-sheet');
    check(
      'names are text, never HTML',
      (await page.eval('window.pwned')) === undefined && (await page.eval('document.querySelectorAll(\'img[src="x"]\').length')) === 0
    );
    check(
      'nothing scrolls sideways',
      await page.eval(
        "document.documentElement.scrollWidth<=innerWidth && document.getElementById('project').scrollWidth<=document.getElementById('project').clientWidth+1"
      )
    );
    await page.eval("document.getElementById('project').close();document.querySelector('.tabs [data-tab=plans]').click()");
    await sleep(200);
    await shot('hostile-plans');
    check('nor on the plans page', await page.eval('document.documentElement.scrollWidth<=innerWidth'));
    await page.eval("document.querySelector('.tabs [data-tab=runs]').click()");
    await sleep(700);
    await page.eval("document.querySelector('#days .run-button').click()");
    await sleep(400);
    await shot('hostile-run');
    check(
      'nor in a record',
      (await page.eval("document.getElementById('run').scrollWidth<=document.getElementById('run').clientWidth+1")) &&
        (await page.eval('window.pwned')) === undefined
    );
  },
  {
    width: 360,
    height: 640,
    patch: {
      '/src/demo/demo-pc.js': s =>
        fast(s)
          .replace("title: 'OK-WW'", () => 'title: \'<img src=x onerror="window.pwned=1">我的超级无敌长的自定义脚本名字放不下的那种\'')
          .replace("subtitle: '鸣潮自动化'", 'subtitle: null')
          .replace("target: '子会话'", "target: '<b>主桌面</b> + VeryLongEmulatorNameWithoutAnySpacesInItSoItCannotWrap'")
          .replace("name: '每日清单'", "name: '<script>window.pwned=1</script>一个名字特别特别长的计划放在这里看看会不会撑破'")
    }
  }
);
