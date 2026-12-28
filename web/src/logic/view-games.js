// What the 游戏 page and the page of one game say. No DOM and no clock in here, so it can be tested directly.
import { list, sentences, t } from '../core/i18n.js';
import { elapsed } from './time.js';
import { isActive, projectLine } from './view.js';

export const isOpen = game => game.state !== 'closed';
const titles = named => list(named.map(x => x.title ?? x.name));

/** The projects of a game, in the PC's order. */
export const projectsOf = (snapshot, game) => snapshot.projects.filter(p => game.projects.includes(p.id));

/** Which page a project is on: that of its game. When its game runs in an emulator or in the cloud, the PC knows of none, and it stands for itself. */
export const pageOf = project => project.game ?? `project:${project.id}`;
const alone = p => ({ id: pageOf(p), name: p.title, alone: true, featured: false, installed: true, state: 'closed', since: null, problem: null, projects: [p.id], offers: [] });
/** Everything that has a page. An older PC knows nothing about games; there is no such page then. */
export const pagesOf = snapshot => snapshot?.games ? [...snapshot.games, ...snapshot.projects.filter(p => !p.game).map(alone)] : [];
export const gameOf = (snapshot, id) => pagesOf(snapshot).find(g => g.id === id) ?? null;

/** Whether a game is open, in a few words. `tone` picks the colour. */
export function gameLine(snapshot, game, now = 0, offset = 0) {
  const playing = projectsOf(snapshot, game).find(isActive);
  if (game.state === 'closing') return { tone: 'wait', text: t`正在关闭游戏…` };
  if (game.problem) return { tone: 'bad', text: game.problem };
  if (playing) return { tone: 'live', text: t`正在运行 ${playing.runningTask ?? playing.task}` };
  if (game.alone) { const [{ subtitle, target }] = projectsOf(snapshot, game); return { tone: 'plain', text: subtitle ?? target }; }
  if (game.state === 'open') return { tone: 'open', text: game.since ? t`游戏开着 · ${elapsed(game.since, now, offset)}` : t`游戏开着` };
  if (game.projects.length) return { tone: 'plain', text: t`游戏已关闭` };
  return { tone: 'plain', text: game.installed ? t`还没有添加项目` : t`电脑上没有找到这个游戏` };
}

/** The top of the 游戏 page. */
export function gamesHero({ status, snapshot, now = 0, offset = 0 }) {
  if (!snapshot) return { title: status === 'offline' ? t`连不上电脑` : t`正在连接电脑`, note: '', open: 0 };
  const open = snapshot.games.filter(isOpen);
  if (!open.length) {
    return {
      title: t`没有游戏开着`, open: 0,
      note: snapshot.options.closeGames ? t`从「运行」和「计划」启动的任务，跑完会自动关游戏。` : t`任务跑完后，不会自动关游戏。`
    };
  }
  const [first] = open;
  return open.length === 1
    ? { title: t`${first.name} 开着`, note: first.since ? t`已经开了 ${elapsed(first.since, now, offset)}。` : '', open: 1 }
    : { title: t`${open.length} 个游戏开着`, note: t`${titles(open)}。`, open: open.length };
}

/** Games that are open although nothing plays them right now: what a queue or a person has left behind. */
export const leftOpen = snapshot => (snapshot.games ?? []).filter(g => isOpen(g) && !projectsOf(snapshot, g).some(isActive));

/** What closing will really do, asked before it happens. Without a game it is about all of them. */
export function closeQuestion(snapshot, game = null) {
  const playing = (game ? projectsOf(snapshot, game) : snapshot.projects).filter(isActive);
  const queue = snapshot.queue.state !== 'idle';
  const first = playing.length === 0 ? ''
    : game && queue ? t`${titles(playing)} 的任务会先停止，然后接着跑下一个。`
      : !game && queue ? t`正在跑的队列或计划会先停止。`
        : t`${titles(playing)} 的任务会先停止。`;
  return game
    ? { title: t`关闭 ${game.name}？`, text: sentences(first, t`游戏没有自己退出时，会强制结束它。`), button: t`关闭游戏`, keep: t`先不关`, command: { cmd: 'closeGame', game: game.id } }
    : { title: t`关闭所有游戏？`, text: sentences(first, t`${titles(snapshot.games.filter(isOpen))} 都会关闭。没有自己退出的，会强制结束。`), button: t`全部关闭`, keep: t`先不关`, command: { cmd: 'closeGames' } };
}

/** The top of one game's page: its state, and the button for the task it would run. */
export function gameHero(snapshot, game, project, { pending = new Set(), now = 0, offset = 0 } = {}) {
  const line = gameLine(snapshot, game, now, offset);
  const active = project && isActive(project);
  const last = project && !active ? projectLine(project) : null;
  let action = null, note = line.text;
  if (active) {
    note = `${project.title} ${line.text}${project.startedAt ? ` · ${elapsed(project.startedAt, now, offset)}` : ''}`;
    action = { kind: 'stop', label: project.canStop ? t`停止任务` : t`正在停止…`, disabled: !project.canStop };
  } else if (project) {
    const starting = pending.has(`runProject:${project.id}`);
    action = { kind: 'start', label: starting ? t`正在启动…` : t`运行 ${project.task}`, disabled: starting || !project.canRun };
  }
  // Started here, a task leaves its game open; everywhere else it is closed afterwards. Some projects end as they are set up
  // themselves, so the PC says for which of them this holds.
  const stays = action?.kind === 'start' && project.canRun && project.keepsGame && snapshot.options.closeGames ? t`从这一页启动的任务，跑完不会关游戏。` : '';
  const why = project && !active && !project.canRun ? project.blocked ?? (snapshot.projects.some(isActive) || snapshot.queue.state !== 'idle' ? t`有任务正在运行，结束后才能启动。` : '') : '';
  return { title: game.name, note, tone: line.tone, action, why: why || stays, failed: last?.tone === 'bad' ? last.text : '', step: active ? project.step ?? '' : '', closable: game.state === 'open', closing: game.state === 'closing' };
}

// ---- Tasks and their settings ----

/**
 * The tasks of a project in the groups its own window has. `reply` is the PC's answer to getSettings: every task that can
 * be run, and pages with explanations and settings for those the PC can read.
 */
export function taskGroups({ tasks, pages }) {
  const page = new Map(pages.map(p => [p.id, p]));
  const groups = new Map();
  for (const task of tasks) {
    const own = page.get(task.key), group = own?.group ?? '';
    if (!groups.has(group)) groups.set(group, []);
    groups.get(group).push({ key: task.key, name: own?.name ?? task.label, about: own?.about ?? null });
  }
  return {
    groups: [...groups].map(([title, rows]) => ({ title, rows })),
    helpers: pages.filter(p => p.trigger),
    general: pages.filter(p => p.general && p.settings.length)
  };
}

/** The settings that matter with the current values: some only show while another one has a certain value. */
export function shownSettings(page) {
  const all = new Map(page.settings.map(s => [s.key, s]));
  const matters = (s, asked = new Set()) => {
    if (asked.has(s.key)) return false;
    asked.add(s.key);
    return (s.when ?? []).every(({ key, any }) => {
      const parent = all.get(key);
      return !!parent && matters(parent, new Set(asked)) && [parent.value].flat().some(v => any.includes(v));
    });
  };
  return page.settings.filter(s => matters(s));
}

const optionLabel = (setting, key) => setting.options?.find(o => o.key === key)?.label ?? String(key);

/** The value of a setting in words. */
export function valueText(setting) {
  const { kind, value } = setting;
  if (kind === 'switch') return value ? t`开` : t`关`;
  if (Array.isArray(value)) return value.length ? list(value.map(v => optionLabel(setting, v))) : t`没有选择`;
  if (kind === 'choice') return optionLabel(setting, value);
  return String(value ?? '');
}

/** What was typed, as the PC wants it; undefined when it cannot be right. */
export function readTyped(setting, typed) {
  if (setting.kind === 'text') return typed.trim();
  if (setting.kind === 'lines') return typed;
  if (setting.kind === 'list') return typed.split('\n').map(line => line.trim()).filter(Boolean);
  const text = typed.trim().replace(/[，。]/g, '.');
  if (!(setting.kind === 'whole' ? /^-?\d+$/ : /^-?\d+(\.\d+)?$/).test(text)) return undefined;
  const number = Number(text);
  return number < (setting.min ?? -Infinity) || number > (setting.max ?? Infinity) ? undefined : number;
}

export function limitsText({ kind, min = null, max = null }) {
  if (kind !== 'whole' && kind !== 'number') return '';
  if (min !== null && max !== null) return t`${min} 到 ${max}`;
  return min !== null ? t`最小 ${min}` : max !== null ? t`最大 ${max}` : '';
}
