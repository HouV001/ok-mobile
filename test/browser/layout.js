// Looks for what goes wrong on small and large screens: text that is cut off, buttons that are too small, off the screen,
// or on top of each other.

export const SIZES = [[320, 568], [360, 640], [390, 844], [430, 932], [720, 1000], [667, 375], [740, 360], [844, 390], [932, 430], [860, 600], [1280, 800]];

/** Runs in the page, and answers with a list of what is wrong there. */
function problems() {
  const dialog = [...document.querySelectorAll('dialog[open]')].pop(), root = dialog ?? document.body, found = [];
  const name = e => e.id || e.className || e.tagName, shown = e => e.getClientRects().length > 0;
  if (document.documentElement.scrollWidth > innerWidth) found.push('the page scrolls sideways');

  for (const e of root.querySelectorAll('button, input')) {
    const r = e.getBoundingClientRect();
    if (!r.width || (!dialog && e.closest('dialog'))) continue;
    if (r.width < (e.closest('.days') ? 34 : 44) || r.height < 44) found.push(`too small for a finger: ${name(e)} ${Math.round(r.width)}×${Math.round(r.height)}`);
    if (r.left < -1 || r.right > innerWidth + 1) found.push(`off the screen: ${name(e)}`);
  }
  for (const e of root.querySelectorAll('h1, h2, p, .field strong, .action, .soft, .plan-steps li, .option strong')) {
    if (shown(e) && e.scrollWidth > e.clientWidth + 1) found.push(`cut off: ${name(e)}`);
    if (shown(e) && e.matches('.field strong') && e.textContent.trim().length > 6 && e.clientWidth < 60) found.push(`squeezed to ${e.clientWidth}: ${e.textContent.trim().slice(0, 30)}`);
  }

  if (!dialog && document.documentElement.dataset.tab === 'home') {
    const parts = [...document.querySelectorAll('.bar, .panel[data-for=home] > *')].filter(shown).map(e => [name(e), e.getBoundingClientRect()]);
    parts.forEach(([a, x], i) => {
      for (const [b, y] of parts.slice(i + 1)) if (x.left < y.right - 1 && y.left < x.right - 1 && x.top < y.bottom - 1 && y.top < x.bottom - 1) found.push(`on top of each other: ${a} and ${b}`);
    });
    const button = document.getElementById('action').getBoundingClientRect(), tabs = document.querySelector('.tabs').getBoundingClientRect();
    if (button.height && tabs.top > innerHeight / 2 && button.bottom > tabs.top + 1 && scrollY === 0) found.push(`the button is behind the tabs by ${Math.round(button.bottom - tabs.top)}`);
  }
  return found;
}

/** Checks what is on the screen now in every size. */
export async function fitsEverywhere({ page, check, sleep }, what, sizes = SIZES) {
  for (const [width, height] of sizes) {
    await page.size(width, height, 1, width < 860);
    await sleep(60);
    const found = await page.eval(`(${problems})()`);
    check(`${what}, ${width}×${height}`, found.length === 0, found);
  }
  await page.size(390, 844, 1.5);
  await sleep(40);
}
