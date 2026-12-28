// Two wheels to set a time of day with. The dialog a phone has for that cannot be told what to call its buttons.
const ROUNDS = 3;        // The numbers stand there several times, so 59 is followed by 00.
const RESTS_AFTER = 120;
const two = n => String(n).padStart(2, '0');

/** Makes an empty element a wheel with the numbers below `count`. What stands in its middle is its value. */
function createWheel(el, count) {
  for (let i = 0; i < count * ROUNDS; i++) {
    const row = document.createElement('span');
    row.textContent = two(i % count);
    el.append(row);
  }
  let held = false, rest;
  const high = () => el.firstElementChild.offsetHeight, at = () => Math.round(el.scrollTop / high());

  function settle() {
    if (held || !high()) return;
    // Back to the middle round, so it can be turned far either way. The same numbers stand there: nobody sees it.
    const value = at() % count, middle = value + count * Math.floor(ROUNDS / 2);
    if (middle !== at()) el.scrollTop = middle * high();
    el.setAttribute('aria-valuenow', value);
    el.setAttribute('aria-valuetext', two(value));
  }
  const soon = () => { clearTimeout(rest); rest = setTimeout(settle, RESTS_AFTER); };
  const turnTo = row => { el.scrollTop = row * high(); settle(); };

  el.setAttribute('aria-valuemin', 0);
  el.setAttribute('aria-valuemax', count - 1);
  el.addEventListener('scroll', soon, { passive: true });
  el.addEventListener('touchstart', () => { held = true; }, { passive: true });
  for (const end of ['touchend', 'touchcancel']) el.addEventListener(end, () => { held = false; soon(); }, { passive: true });
  el.addEventListener('click', event => {
    const row = [...el.children].indexOf(event.target);
    if (row >= 0) el.scrollTo({ top: row * high(), behavior: 'smooth' });
  });
  el.addEventListener('keydown', event => {
    const step = { ArrowUp: 1, ArrowDown: -1 }[event.key];
    if (step) { event.preventDefault(); turnTo(at() + step); }
  });
  return { get value() { return at() % count; }, set value(n) { turnTo(n + count); } };
}

/** @returns Something whose `value` is a time like "08:05". Wheels have no position, and so no value, before they are on the screen. */
export function createTimeWheels(el) {
  const [hours, minutes] = [...el.querySelectorAll('.wheel')].map((wheel, i) => createWheel(wheel, i ? 60 : 24));
  return {
    get value() { return `${two(hours.value)}:${two(minutes.value)}`; },
    set value(at) { [hours.value, minutes.value] = at.split(':').map(Number); }
  };
}
