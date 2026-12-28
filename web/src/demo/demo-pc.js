// A pretend PC, so the app can be used and tested before a real connection exists. It follows OK-Manager's rules:
// MainViewModel.RunQueueAsync (the queue goes on after a failure or after stopping one project; a single run never
// changes the queue's result for the day), PlanDispatcher (projects in one step run together) and
// GroupSchedulePlanner.AllowPower (sleep or shutdown only after the last timed run of the day).
import { demoPicture } from './demo-picture.js';
import { DEMO_PAGES } from './demo-settings.js';
import { t } from '../core/i18n.js';

const minutes = list => list.map(n => ({ key: String(n), label: t`${n} 分钟` }));

/** Everything on this PC that has a name, made when the demo starts: only then the language is known. */
function furnish() {
  const only = [{ key: '', label: t`默认流程` }];
  const PROJECTS = [
    { id: 'okww', title: 'OK-WW', subtitle: t`鸣潮自动化`, inQueue: true, place: 'child', seconds: 16, hasScreen: true, game: 'wuthering-waves', version: 'v4.0.1',
      tasks: DEMO_PAGES.okww.filter(p => !p.trigger && !p.general).map(p => ({ key: p.id, label: p.name })) },
    { id: 'm7a', title: t`三月七小助手`, subtitle: t`崩坏：星穹铁道`, inQueue: true, place: 'child', seconds: 14, hasScreen: true, game: 'star-rail', version: 'v2026.12.20', keepsGame: true,
      tasks: [{ key: 'main', label: t`完整运行` }, { key: 'daily', label: t`每日实训` }, { key: 'power', label: t`清体力` }, { key: 'fight', label: t`锄大地` }] },
    // Fails the first time, so the failure can be seen too.
    { id: 'zzz-od', title: t`绝区零一条龙`, subtitle: 'ZenlessZoneZero-OneDragon', inQueue: true, place: 'child', seconds: 12, hasScreen: true, failures: 1, game: 'zenless', version: 'v2.9.0', keepsGame: true, tasks: only },
    { id: 'maa', title: 'MAA', subtitle: t`明日方舟助手`, inQueue: true, target: t`MuMu模拟器 #0`, seconds: 10, hasScreen: false, version: 'v6.3.0', tasks: only },
    { id: 'bettergi', title: 'BetterGI', subtitle: t`更好的原神`, inQueue: false, place: 'child', seconds: 14, hasScreen: true, game: 'genshin', version: '0.68.2', keepsGame: false,
      tasks: [{ key: '', label: t`默认实例` }, { key: 'instance:daily', label: t`日常` }, { key: 'instance:weekly', label: t`周常` }] },
    { id: 'ok-sp-xicheng-z', title: t`白银之城 ok-sp`, subtitle: 'Xicheng-Z', inQueue: false, place: 'main', seconds: 14, hasScreen: true, game: 'silver-palace', version: 'v0.0.39',
      tasks: DEMO_PAGES['ok-sp-xicheng-z'].map(p => ({ key: p.id, label: p.name })) },
    { id: 'ok-nte', title: 'OK-NTE', subtitle: t`异环自动化`, inQueue: false, place: 'child', seconds: 12, hasScreen: true, game: 'neverness', version: null, keepsGame: false, tasks: only,
      blocked: t`还没有安装` }
  ];
  const GAMES = [
    ['genshin', t`原神`, true], ['wuthering-waves', t`鸣潮`, true], ['silver-palace', t`白银之城`, true], ['star-rail', t`崩坏：星穹铁道`], ['zenless', t`绝区零`], ['neverness', t`异环`]
  ].map(([id, name, featured = false]) => ({ id, name, featured }));
  const OFFERS = [
    { id: 'ok-sp', game: 'silver-palace', title: t`白银之城 ok-sp（Els00Qan）`, about: t`《白银之城》自动化工具，支持日常、旅馆和战斗。` },
    { id: 'ok-spa', game: 'silver-palace', title: t`白银之城 ok-spa（yiboTvT）`, about: t`《白银之城》自动化工具，支持日常、咖啡工坊和红藤秘弈。` },
    { id: 'ok-gf2', game: 'exilium', title: t`OK-GF2（少女前线2：追放自动化）`, about: t`少女前线2：追放的自动化工具。` }
  ];
  const START_RULES = [['Never', t`仅手动运行`], ['ImmediateOnStart', t`打开 OK-Manager 后立即运行`], ['After15MinutesOnStart', t`打开 15 分钟后运行`], ['After15MinutesIdle', t`电脑空闲 15 分钟后运行`], ['Scheduled', t`按任务计划运行`]].map(([key, label]) => ({ key, label }));
  const PLACES = { main: t`主桌面`, child: t`子会话` };
  const POWER = [
    { key: 'None', label: t`不操作`, hint: t`电脑保持开启。` },
    { key: 'Sleep', label: t`睡眠`, hint: t`低功耗，几秒就能恢复。睡眠后手机会连不上它。` },
    { key: 'Hibernate', label: t`休眠`, hint: t`把当前状态存到硬盘后断电。` },
    { key: 'Shutdown', label: t`关机`, hint: t`关闭所有程序并关闭电脑。关机后不能用手机打开它。` }
  ];
  const TIMEOUT = t`运行超过 60 分钟，已终止并跳过。`;
  return { only, PROJECTS, GAMES, OFFERS, START_RULES, PLACES, POWER, TIMEOUT };
}

const PICTURE_EVERY = 3000;
const REPLY_AFTER = 350;
const STOP_TAKES = 1200;
const COUNTDOWN = 30;
const CLOSING_TAKES = 600;
const INSTALLING_TAKES = 6000;
const CHECK_PLANS_EVERY = 5000;

const MINUTE = 60000;
const pad = n => String(n).padStart(2, '0');
/** ISO with this machine's offset, as the PC's DateTimeOffset prints it. */
function iso(ms = Date.now()) {
  const offset = -new Date(ms).getTimezoneOffset(), o = Math.abs(offset);
  return `${new Date(ms + offset * MINUTE).toISOString().slice(0, 19)}${offset < 0 ? '-' : '+'}${pad(Math.floor(o / 60))}:${pad(o % 60)}`;
}
const logicalDay = ms => iso(ms - 4 * 60 * MINUTE).slice(0, 10); // The PC's day starts at 04:00.
const copy = value => JSON.parse(JSON.stringify(value));


export function createDemoPc() {
  const { only, PROJECTS, GAMES, OFFERS, START_RULES, PLACES, POWER, TIMEOUT } = furnish();
  const fresh = p => ({ update: null, target: PLACES[p.place], place: null, game: null, ...p, taskKey: p.tasks[0].key, runState: 'Idle', queueStatus: null, message: null, startedAt: null, screenAt: null, runningTask: null });
  let s; // Everything the PC knows. Replaced as a whole on restart, so old timers can tell they are stale.
  const listeners = new Set();

  function restart() {
    clearInterval(s?.clock); clearTimeout(s?.powerTimer);
    for (const { timer } of s?.installs.values() ?? []) clearInterval(timer);
    const old = s;
    // Two hours ahead on the half hour, so there is always a run to look forward to today.
    const first = Math.ceil((Date.now() + 120 * MINUTE) / (30 * MINUTE)) * 30 * MINUTE;
    s = {
      status: 'connecting', last: null, queue: null, single: null, running: new Map(), frames: new Map(),
      projects: PROJECTS.map(fresh),
      open: new Map(), closing: new Set(), installs: new Map(), offers: [...OFFERS], pages: copy(DEMO_PAGES), log: new Map(),
      options: { closeGames: true, startRule: 'Scheduled', wake: false, wakeLead: '2', keepAwake: true, onlyAfterAuto: false, countdown: '1', removeDone: false },
      power: 'None', countdown: null, toClose: new Set(),
      // A step or a time says which task each project runs; null follows the project.
      plans: [
        { id: 'daily', name: t`每日清单`, on: true, skipDone: true, steps: [{ okww: null }, { m7a: null, maa: null }, { 'zzz-od': null }], times: [{ id: 't1', at: iso(first).slice(11, 16), on: true, days: null }] },
        { id: 'stamina', name: t`体力任务`, on: false, skipDone: false, steps: null, times: [
          { id: 't2', at: iso(first + 240 * MINUTE).slice(11, 16), on: true, days: null, projects: { okww: 'TacetTask', maa: null } },
          { id: 't3', at: iso(first + 480 * MINUTE).slice(11, 16), on: false, days: [6, 0], projects: { m7a: 'power' } }] }
      ],
      runs: pastRuns(first, PROJECTS, TIMEOUT), rev: 1, ids: 0
    };
    s.clock = setInterval(startDuePlans, CHECK_PLANS_EVERY);
    for (const execution of old?.running.values() ?? []) execution.finish('stopped');
  }

  // ---- What the phone sees ----

  const find = id => s.projects.find(p => p.id === id);
  const isBusy = () => !!s.queue || s.single !== null;
  const canRun = p => !p.blocked && !isBusy() && ['Idle', 'Error'].includes(p.runState);
  const canEdit = p => !s.running.has(p.id);
  const label = (p, key = null) => p.tasks.find(t => t.key === (key ?? p.taskKey)).label;
  const tasksIn = plan => plan.steps ?? plan.times.map(t => t.projects);

  /** The newest result of today for each task, whoever started it: of the runs before, and of the one that is going on. */
  function newest() {
    const found = new Map(), today = logicalDay(Date.now());
    for (const item of [...s.queue?.items ?? [], ...s.runs.filter(r => r.day === today).flatMap(r => r.items)]) {
      const key = `${item.id}/${item.key}`;
      if (item.key !== undefined && !(Date.parse(found.get(key)?.endedAt) >= Date.parse(item.endedAt))) found.set(key, item);
    }
    return found;
  }

  function tasksOfToday(p, results) {
    const keys = [p.taskKey, ...s.plans.flatMap(tasksIn).map(tasks => tasks[p.id]), ...p.tasks.map(t => t.key).filter(key => results.has(`${p.id}/${key}`))].filter(key => key != null);
    return Object.fromEntries(keys.map(key => {
      const done = results.get(`${p.id}/${key}`);
      return [key, { label: label(p, key), state: done?.status ?? null, at: done?.endedAt ?? null, error: done?.error ?? null }];
    }));
  }

  /** The run that is going on, task by task. */
  const steps = q => q.plan(q).map(({ id, key }) => ({
    id, key, state: s.running.has(id) && find(id).runningTask === label(find(id), key) ? 'Running' : q.items.find(i => i.id === id && i.key === key)?.status ?? 'Pending'
  }));
  const some = projects => Object.keys(projects).length > 0;
  const hasWork = (plan, t) => plan.steps ? plan.steps.some(some) : some(t.projects);
  const timed = () => s.options.startRule === 'Scheduled';
  const activeTimes = () => timed() ? s.plans.filter(p => p.on).flatMap(p => p.times.filter(t => t.on && hasWork(p, t)).map(t => ({ plan: p, t }))) : [];

  const at = (clock, ms) => { const d = new Date(ms); d.setHours(+clock.slice(0, 2), +clock.slice(3), 0, 0); return d.getTime(); };
  const onDay = (t, ms) => !t.days || t.days.includes(new Date(ms).getDay());
  function nextRun(now = Date.now(), only = null) {
    const slots = activeTimes().filter(x => !only || x.plan === only).map(({ plan, t }) => {
      let ms = at(t.at, now);
      while (ms <= now || !onDay(t, ms)) ms = at(t.at, ms + 1440 * MINUTE);
      return { plan, ms };
    });
    const ms = Math.min(...slots.map(x => x.ms));
    return slots.length ? { ms, plans: slots.filter(x => x.ms === ms).map(x => x.plan.name) } : null;
  }

  function snapshot() {
    const next = nextRun(), q = s.queue, idle = !isBusy(), results = newest();
    return copy({
      time: iso(), today: logicalDay(Date.now()), pc: { name: t`游戏电脑` },
      queue: {
        state: q?.state ?? 'idle', canStart: idle && s.projects.some(p => p.inQueue), canStop: q?.state === 'running',
        text: q?.text ?? t`队列空闲`, label: q?.label ?? null, batch: q?.batch() ?? [], plans: q?.plans.map(p => p.id) ?? [], items: q ? steps(q) : []
      },
      projects: s.projects.map(({ seconds, failures, tasks, ...p }) => ({
        ...p, blocked: p.blocked ?? null, task: label({ ...p, tasks }), canPickTask: tasks.length > 1,
        keepsGame: p.keepsGame ?? p.place === 'main', // OK-WW needs a window in the child session, and closes its game then.
        canEdit: canEdit(p), canRun: canRun(p), canStop: p.runState === 'Running', tasks: tasksOfToday({ ...p, tasks }, results)
      })),
      games: GAMES.map(g => ({
        ...g, installed: g.id !== 'neverness', state: s.closing.has(g.id) ? 'closing' : s.open.has(g.id) ? 'open' : 'closed', since: s.open.get(g.id) ?? null, problem: null,
        projects: s.projects.filter(p => p.game === g.id).map(p => p.id), offers: g.featured ? s.offers.filter(o => o.game === g.id) : []
      })),
      installs: [...s.installs].map(([id, { title, percent }]) => ({ id, title, text: t`正在下载 (${percent}%)`, percent, error: null })),
      schedule: {
        on: timed(), mode: START_RULES.find(r => r.key === s.options.startRule).label, nextAt: next && iso(next.ms), nextPlans: next?.plans ?? [],
        plans: s.plans.map(plan => ({ plan, own: nextRun(Date.now(), plan) })).map(({ plan: { id, name, on, skipDone, steps, times }, own }) => ({
          id, name, on, skipDone, nextAt: own && iso(own.ms), canRun: idle && (steps ? steps.some(some) : times.some(t => some(t.projects))),
          steps: steps?.map(step => Object.keys(step)) ?? null, stepTasks: steps,
          times: times.map(t => ({ id: t.id, at: t.at, on: t.on, days: t.days, projects: Object.keys(t.projects ?? {}), tasks: t.projects ?? null }))
        }))
      },
      options: { ...s.options, startRules: START_RULES, wakeLeads: minutes([1, 2, 5, 10]), countdowns: minutes([1, 2, 5]) },
      power: {
        action: s.power, options: POWER, countdown: s.countdown,
        note: activeTimes().length ? t`今天有定时任务，所以手动运行后不会执行。今天最后一个定时任务跑完才会。` : null
      },
      runsRev: s.rev
    });
  }

  // Off line, the PC carries on but the phone keeps the last thing it was told.
  const event = () => ({ status: s.status, snapshot: s.status === 'online' ? (s.last = snapshot()) : s.last });
  const emit = () => { const e = event(); for (const listener of listeners) listener(e); };

  // ---- Running ----

  function write(p, words, tone = null) {
    if (!s.log.has(p.id)) s.log.set(p.id, []);
    const lines = s.log.get(p.id);
    lines.push({ n: lines.length + 1, at: iso(), tone, text: words });
  }

  /** Closes a game, which takes a moment, as it does on a PC. */
  function closeGame(id) {
    const mine = s;
    if (!s.open.has(id) || s.closing.has(id)) return Promise.resolve();
    s.closing.add(id);
    emit();
    return new Promise(resolve => setTimeout(() => { mine.closing.delete(id); mine.open.delete(id); if (mine === s) emit(); resolve(); }, CLOSING_TAKES));
  }

  /** Two games on one desktop get in each other's way. */
  const closeOthers = p => Promise.all([...s.open.keys()].filter(id => id !== p.game && !s.projects.some(x => x.game === id && s.running.has(x.id))).map(closeGame));

  /** Runs one project. Resolves to 'ok', 'failed' or 'stopped'. */
  function execute(p, task = null) {
    const mine = s;
    p.runningTask = p.tasks.find(t => t.key === (task ?? p.taskKey)).label;
    write(p, t`开始运行「${p.runningTask}」`);
    if (p.game && !s.open.has(p.game)) { s.open.set(p.game, iso()); write(p, t`游戏已启动`); }
    return new Promise(resolve => {
      const picture = () => { mine.frames.set(p.id, (mine.frames.get(p.id) ?? 0) + 1); p.screenAt = iso(); emit(); };
      const pictures = p.hasScreen ? [setTimeout(picture, 900), setInterval(picture, PICTURE_EVERY)] : [];
      const finish = result => {
        if (mine.running.get(p.id) !== execution) return; // Already over.
        mine.running.delete(p.id);
        clearTimeout(end); clearTimeout(pictures[0]); clearInterval(pictures[1]);
        p.startedAt = p.runningTask = null;
        if (mine === s) write(p, { ok: t`运行结束`, failed: TIMEOUT, stopped: t`已停止` }[result], result === 'failed' ? 'bad' : null);
        resolve(result);
      };
      const end = setTimeout(() => {
        const failed = p.failures > 0;
        if (failed) p.failures--;
        finish(failed ? 'failed' : 'ok');
      }, p.seconds * 1000);
      const execution = {
        finish,
        stop() { clearTimeout(end); p.runState = 'Stopping'; emit(); setTimeout(() => finish('stopped'), STOP_TAKES); }
      };
      mine.running.set(p.id, execution);
      Object.assign(p, { runState: 'Running', message: null, startedAt: iso(), screenAt: null });
      emit();
    });
  }

  function settle(p, result, startedAt, key) {
    const now = iso(), clock = now.slice(11, 16);
    p.runState = result === 'failed' ? 'Error' : 'Idle';
    p.message = { ok: t`今日 ${clock} 已完成`, failed: t`今日 ${clock} 失败: ${TIMEOUT}`, stopped: t`今日 ${clock} 已停止` }[result];
    return {
      id: p.id, title: p.title, key, task: p.tasks.length > 1 ? label(p, key) : null, startedAt, endedAt: now, hasPicture: p.screenAt !== null, frame: s.frames.get(p.id),
      status: { ok: 'Succeeded', failed: 'Failed', stopped: 'Cancelled' }[result], error: result === 'failed' ? TIMEOUT : null
    };
  }

  function remember(queue, startedAt, items, plans = []) {
    s.runs.unshift(summarize({ id: `run${++s.rev}`, day: logicalDay(Date.parse(startedAt)), queue, plans: plans.length ? plans.map(p => p.name) : null, startedAt, endedAt: iso(), items }));
  }

  /**
   * `next` gives the projects to run together, each with its task, then the ones after them, until null. `peek` tells what
   * would come next, `plan` all of them.
   */
  async function runQueue(next, peek, batch, plan, plans = [], slot = null) {
    const mine = s, startedAt = iso(), items = [];
    cancelPower();
    const queue = s.queue = { state: 'running', label: plans.map(p => p.name).join(' · ') + (slot ? ` · ${startedAt.slice(5, 10)} ${slot}` : '') || null, plans, plan, items, batch, text: t`正在执行队列，共 ${batch().length} 个项目...` };
    for (const id of batch()) Object.assign(find(id), { queueStatus: 'Pending', runState: 'Idle', message: null });
    for (let step = next(); step && queue.state === 'running'; step = next()) {
      await Promise.all(Object.entries(step).map(async ([id, task]) => {
        const p = find(id), began = iso(), key = task ?? p.taskKey;
        p.queueStatus = 'Running';
        if (s.options.closeGames) await closeOthers(p);
        const result = await execute(p, task);
        if (mine !== s) return;
        // The next game must not start beside this one, but one that is needed again stays open. Whoever stops the whole
        // queue may want to go on playing.
        const goesOn = Object.keys(peek() ?? {}).some(id => find(id).game === p.game) && !s.toClose.has(p.game);
        if (s.options.closeGames && queue.state === 'running' && !goesOn) await closeGame(p.game);
        if (mine !== s) return;
        const item = settle(p, result, began, key);
        p.queueStatus = item.status;
        items.push(item);
        emit();
      }));
      if (mine !== s) return;
    }
    const now = iso();
    for (const p of s.projects.filter(x => x.queueStatus === 'Pending')) {
      p.queueStatus = 'Cancelled';
      items.push({ id: p.id, title: p.title, task: null, status: 'Cancelled', startedAt: now, endedAt: now, error: null, hasPicture: false });
    }
    s.queue = null;
    remember(true, startedAt, items, plans);
    if (queue.state === 'running') countDown(slot);
    emit();
  }

  function startQueue() {
    const visited = new Set();
    const waiting = () => s.projects.filter(p => p.inQueue && !visited.has(p.id));
    // Projects can join or leave while the queue runs, as on the PC.
    void runQueue(() => { const p = waiting()[0]; if (!p) return null; visited.add(p.id); return { [p.id]: null }; }, () => waiting()[0] ? { [waiting()[0].id]: null } : null,
      () => s.projects.filter(p => visited.has(p.id) || p.inQueue).map(p => p.id),
      ({ items }) => s.projects.filter(p => visited.has(p.id) || p.inQueue).map(p => ({ id: p.id, key: items.find(i => i.id === p.id)?.key ?? p.taskKey })));
  }

  function startPlans(plans, clock = null) {
    const steps = plans.flatMap(p => p.steps ?? p.times.filter(t => clock ? t.at === clock && t.on : t.on)
      .sort((a, b) => a.at.localeCompare(b.at)).map(t => t.projects)).map(step => Object.fromEntries(Object.entries(step).filter(([id]) => find(id)))).filter(some);
    if (!steps.length) return false;
    const left = [...steps], ids = [...new Set(steps.flatMap(step => Object.keys(step)))];
    const all = steps.flatMap(step => Object.entries(step).map(([id, task]) => ({ id, key: task ?? find(id).taskKey })));
    void runQueue(() => left.shift() ?? null, () => left[0], () => ids, () => all, plans, clock);
    return true;
  }

  function startDuePlans() {
    const minute = iso().slice(0, 16), clock = minute.slice(11);
    const due = activeTimes().filter(({ t }) => t.at === clock && t.fired !== minute && onDay(t, Date.now()));
    if (!due.length) return;
    for (const { t } of due) t.fired = minute;
    if (!isBusy()) startPlans([...new Set(due.map(d => d.plan))], clock); // The PC skips a time that finds it busy.
  }
  /** A time changed to this very minute waits until tomorrow instead of starting at once. */
  const edited = t => { t.fired = iso().slice(0, 16); };

  async function runSingle(p, task, alone, closes) {
    const mine = s, startedAt = iso();
    cancelPower();
    s.single = p.id;
    if (alone) await closeOthers(p);
    const result = await execute(p, task);
    if (closes && result === 'ok') await closeGame(p.game);
    if (mine !== s) return;
    const item = settle(p, result, startedAt, task ?? p.taskKey);
    s.single = null;
    remember(false, startedAt, [item]);
    emit();
  }

  // ---- After the queue ----

  function countDown(slot) {
    const times = activeTimes();
    const last = slot ? !times.some(({ t }) => t.at > slot) : times.length === 0;
    if (s.power === 'None' || !last) return;
    startCountdown(POWER.find(o => o.key === s.power).label);
  }
  function startCountdown(name) {
    clearTimeout(s.powerTimer);
    s.countdown = { label: name, endsAt: iso(Date.now() + COUNTDOWN * 1000) };
    const mine = s;
    s.powerTimer = setTimeout(() => { if (mine === s && s.countdown) { emit(); s.gone = true; s.status = 'offline'; emit(); } }, COUNTDOWN * 1000);
  }
  function cancelPower() { clearTimeout(s.powerTimer); s.countdown = null; }

  // ---- Commands ----

  const refuse = error => ({ ok: false, error });
  const BUSY = t`有任务正在运行，结束后才能启动。`;

  const RUNNING = t`正在运行的项目不能修改。`;
  const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

  /** Stops what still plays these games, then closes them. */
  async function closeGames(ids, stopQueue) {
    const mine = s;
    if (!stopQueue && s.queue?.state === 'running') for (const id of ids) s.toClose.add(id); // Not kept for the next task either.
    if (stopQueue && s.queue?.state === 'running') handle({ cmd: 'stopQueue' });
    else for (const p of s.projects) if (ids.includes(p.game) && p.runState === 'Running') s.running.get(p.id)?.stop();
    for (let i = 0; i < 40 && s.projects.some(p => ids.includes(p.game) && s.running.has(p.id)); i++) await new Promise(resolve => setTimeout(resolve, 100));
    for (const id of ids) mine.toClose.delete(id);
    await Promise.all(ids.map(closeGame));
  }

  function savePlan(plan, value) {
    const known = projects => Object.entries(projects ?? {}).every(([id, task]) => find(id) && (task === null || find(id).tasks.some(t => t.key === task)));
    if (!value?.name?.trim() || !value.times.every(t => TIME.test(t.at) && known(t.projects)) || !(value.steps ?? []).every(known)) return refuse(t`计划的内容不完整，没有保存。`);
    const saved = plan ?? { id: `plan${++s.ids}` };
    Object.assign(saved, {
      name: value.name.trim(), on: value.on, skipDone: value.skipDone, steps: value.ownProjects ? null : value.steps,
      times: value.times.map(t => ({ id: `time${++s.ids}`, at: t.at, on: t.on, days: t.days, projects: value.ownProjects ? t.projects : undefined }))
    });
    saved.times.forEach(edited);
    if (!plan) s.plans.push(saved);
    emit();
    return { ok: true, plan: saved.id };
  }

  function install(id, title, done) {
    const mine = s, job = { title, percent: 0 };
    s.installs.set(id, job);
    job.timer = setInterval(() => {
      job.percent += 10;
      if (job.percent >= 100) { clearInterval(job.timer); mine.installs.delete(id); done(); }
      if (mine === s) emit();
    }, INSTALLING_TAKES / 10);
    emit();
    return { ok: true };
  }

  function handle(c) {
    const p = 'id' in c ? find(c.id) : null;
    if ('id' in c && !p) return refuse(t`电脑上没有这个项目。`);
    const plan = c.plan ? s.plans.find(x => x.id === c.plan) : null;
    if (c.plan && !plan) return refuse(t`电脑上没有这个计划。`);
    switch (c.cmd) {
      case 'startQueue':
        if (isBusy()) return refuse(t`有任务正在运行，结束后才能开始队列。`);
        if (!s.projects.some(x => x.inQueue)) return refuse(t`队列是空的。`);
        startQueue(); return { ok: true };
      case 'stopQueue':
        if (s.queue?.state !== 'running') return refuse(t`队列没有在运行。`);
        Object.assign(s.queue, { state: 'stopping', text: t`正在停止当前队列任务...` });
        for (const execution of s.running.values()) execution.stop();
        emit(); return { ok: true };
      case 'runProject':
        if (!canRun(p)) return refuse(p.blocked ?? BUSY);
        if (c.key !== undefined && !p.tasks.some(t => t.key === c.key)) return refuse(t`这个任务不可用，请重新选择。`);
        void runSingle(p, c.key ?? null, !!c.closeOthers, !!c.closeGame); return { ok: true };
      case 'stopProject':
        if (p.runState !== 'Running') return refuse(t`这个项目没有在运行。`);
        s.running.get(p.id)?.stop(); return { ok: true };
      case 'getScreen':
        return p.screenAt ? { ok: true, at: p.screenAt, image: demoPicture(p.id, s.frames.get(p.id)) } : refuse(t`这个项目没有画面。`);
      case 'setInQueue': {
        if (!canEdit(p)) return refuse(t`正在运行的项目不能修改。`);
        if (p.inQueue !== c.on) {
          p.inQueue = c.on;
          p.queueStatus = c.on && s.queue?.state === 'running' && !s.queue.label ? 'Pending' : null;
          // To the end of the queue, or to the top of the projects outside it.
          s.projects.splice(s.projects.indexOf(p), 1);
          s.projects.splice(s.projects.filter(x => x.inQueue).length, 0, p);
        }
        emit(); return { ok: true };
      }
      case 'moveProject': {
        const before = c.before === null ? null : find(c.before);
        if (before === undefined || before && before.inQueue !== p.inQueue) return refuse(t`只能在同一组里调整顺序。`);
        if (before === p) return { ok: true };
        s.projects.splice(s.projects.indexOf(p), 1);
        const group = s.projects.filter(x => x.inQueue === p.inQueue);
        s.projects.splice(before ? s.projects.indexOf(before) : group.length ? s.projects.indexOf(group[group.length - 1]) + 1 : p.inQueue ? 0 : s.projects.length, 0, p);
        emit(); return { ok: true };
      }
      case 'getTasks': return { ok: true, tasks: copy(p.tasks) };
      case 'setTask':
        if (!canEdit(p)) return refuse(t`正在运行的项目不能修改。`);
        if (!p.tasks.some(t => t.key === c.key)) return refuse(t`这个任务不可用，请重新选择。`);
        p.taskKey = c.key;
        if (p.queueStatus !== 'Pending') p.queueStatus = null;
        emit(); return { ok: true };
      case 'setSchedule':
        s.options.startRule = c.on ? 'Scheduled' : 'Never';
        for (const t of s.plans.flatMap(x => x.times)) edited(t);
        emit(); return { ok: true };
      case 'setPlan':
        plan.on = c.on; plan.times.forEach(edited);
        emit(); return { ok: true };
      case 'setTime': {
        const time = plan.times.find(x => x.id === c.time);
        if (!time) return refuse(t`电脑上没有这个时间。`);
        if (!TIME.test(c.at)) return refuse(t`时间不正确。`);
        Object.assign(time, { at: c.at, on: c.on }); edited(time);
        emit(); return { ok: true };
      }
      case 'runPlan':
        if (isBusy()) return refuse(t`当前有任务运行，请结束后再手动启动计划。`);
        return startPlans([plan]) ? { ok: true } : refuse(t`这个计划里没有可以运行的任务。`);
      case 'setPower':
        if (!POWER.some(o => o.key === c.action)) return refuse(t`电脑不支持这个操作。`);
        if (c.action !== s.power) cancelPower();
        s.power = c.action; emit(); return { ok: true };
      case 'cancelPower':
        if (!s.countdown) return refuse(t`倒计时已经结束。`);
        cancelPower(); emit(); return { ok: true };
      case 'getRuns':
        return { ok: true, runs: copy(s.runs.map(r => ({ ...r, items: r.items.map(({ frame, key, ...item }) => item) }))) };
      case 'getRunPicture': {
        const item = s.runs.find(r => r.id === c.run)?.items[c.item];
        return item?.hasPicture ? { ok: true, at: item.endedAt, image: demoPicture(item.id, item.frame) } : refuse(t`这次运行没有留下画面。`);
      }
      case 'savePlan': return savePlan(plan, c.value);
      case 'removePlan': s.plans.splice(s.plans.indexOf(plan), 1); emit(); return { ok: true };
      case 'setOption':
        if (!(c.key in s.options) || typeof c.value !== typeof s.options[c.key]) return refuse(t`这个值不能用，没有保存。`);
        s.options[c.key] = c.value; emit(); return { ok: true };
      case 'closeGame':
        if (!GAMES.some(g => g.id === c.game)) return refuse(t`电脑上没有这个游戏。`);
        void closeGames([c.game], false); return { ok: true };
      case 'closeGames': void closeGames([...s.open.keys()], true); return { ok: true };
      case 'setPlace':
        if (!canEdit(p)) return refuse(RUNNING);
        Object.assign(p, { place: c.key, target: PLACES[c.key] }); emit(); return { ok: true };
      case 'getSettings': return { ok: true, tasks: copy(p.tasks), pages: copy(s.pages[p.id] ?? []) };
      case 'setSetting': {
        if (!canEdit(p)) return refuse(RUNNING);
        const page = s.pages[p.id]?.find(x => x.id === c.page), setting = page?.settings.find(x => x.key === c.key);
        if (c.key === '_enabled' && page?.trigger) { page.on = c.value; return { ok: true }; }
        const outside = setting && typeof c.value === 'number' && (setting.min !== null && c.value < setting.min || setting.max !== null && c.value > setting.max);
        if (!setting || outside) return refuse(t`这个值不能用，没有保存。`);
        setting.value = c.value; return { ok: true };
      }
      case 'getLog': return { ok: true, lines: copy((s.log.get(p.id) ?? []).filter(l => l.n > (c.after ?? 0))) };
      case 'getCatalog': return { ok: true, catalog: copy(s.offers) };
      case 'addProject': {
        const offer = s.offers.find(o => o.id === c.key);
        if (!offer) return refuse(t`电脑上没有这个项目。`);
        if (s.installs.has(offer.id)) return refuse(t`已经在安装了。`);
        const mine = s;
        return install(offer.id, offer.title, () => {
          mine.offers = mine.offers.filter(o => o !== offer);
          mine.projects.push(fresh({ id: offer.id, title: offer.title.split(/ ?[（(]/)[0], subtitle: offer.title.split(/[（(]/)[1].slice(0, -1), inQueue: false, place: 'child', seconds: 12, hasScreen: true, game: offer.game, version: 'v1.0.0', tasks: only }));
        });
      }
      case 'cancelInstall': clearInterval(s.installs.get(c.key)?.timer); s.installs.delete(c.key); emit(); return { ok: true };
      case 'checkUpdate': if (p.id === 'okww' && p.version !== 'v4.0.2') p.update = 'v4.0.2'; emit(); return { ok: true };
      case 'updateProject':
        if (!canEdit(p)) return refuse(RUNNING);
        return install(p.id, p.title, () => { Object.assign(p, { version: p.update ?? 'v1.0.0', update: null, blocked: undefined }); });
      default: return refuse(t`电脑不认识这个操作。`);
    }
  }

  function open() {
    if (s.gone) restart(); // It was shut down; pretend somebody switched it on again.
    const mine = s;
    s.status = 'connecting'; emit();
    setTimeout(() => { if (mine === s && s.status === 'connecting') { s.status = 'online'; emit(); } }, 700);
  }

  restart();
  return {
    demo: true, name: t`演示模式`,
    subscribe(listener) { listeners.add(listener); listener(event()); },
    open,
    close() { listeners.clear(); clearInterval(s.clock); clearTimeout(s.powerTimer); for (const { timer } of s.installs.values()) clearInterval(timer); },
    send: command => new Promise((resolve, reject) => setTimeout(() =>
      s.status === 'online' ? resolve(handle(command)) : reject(new Error(t`电脑不在线。`)), REPLY_AFTER)),
    // Only the demo has these.
    goOffline() { s.status = 'offline'; emit(); },
    pretendShutdown() { startCountdown(t`关机`); emit(); }
  };
}

const summarize = run => {
  const n = status => run.items.filter(i => i.status === status).length;
  const outcome = n('Failed') ? (n('Succeeded') ? 'PartialFailed' : 'Failed') : n('Cancelled') ? 'Cancelled' : 'Succeeded';
  return { ...run, outcome };
};

/** A believable week: the daily plan at the same time every day, some evenings of single runs, two bad days. */
function pastRuns(first, PROJECTS, TIMEOUT) {
  const names = Object.fromEntries(PROJECTS.map(p => [p.id, p])), taskOf = p => p.tasks.length > 1 ? p.tasks[0].label : null, daily = t`每日清单`;
  const runs = [];
  for (let ago = 1; ago <= 6; ago++) {
    const start = first - ago * 1440 * MINUTE;
    let t = start;
    const items = [['okww', 18], ['m7a', 24], ['maa', 15], ['zzz-od', ago === 3 ? 60 : 21]].map(([id, minutes], i) => {
      const cancelled = ago === 5 && i > 1, failed = ago === 3 && id === 'zzz-od';
      const from = t, to = cancelled ? from : from + minutes * MINUTE + (ago * 7 + i * 13) % 50 * 1000;
      t = to;
      return { id, title: names[id].title, task: taskOf(names[id]), startedAt: iso(from), endedAt: iso(to), hasPicture: names[id].hasScreen && !cancelled, frame: ago + i * 3,
        status: cancelled ? 'Cancelled' : failed ? 'Failed' : 'Succeeded', error: failed ? TIMEOUT : null };
    });
    if (ago % 2 === 0) {
      const from = t + 150 * MINUTE;
      runs.push({ id: `past${ago}b`, day: logicalDay(from), queue: false, plans: null, startedAt: iso(from), endedAt: iso(from + 26 * MINUTE), items: [{ id: 'bettergi', title: 'BetterGI', task: taskOf(names.bettergi), startedAt: iso(from), endedAt: iso(from + 26 * MINUTE), status: 'Succeeded', error: null, hasPicture: true, frame: ago }] });
    }
    runs.push({ id: `past${ago}`, day: logicalDay(start), queue: true, plans: [daily], startedAt: iso(start), endedAt: iso(t), items });
  }
  return runs.map(summarize);
}
