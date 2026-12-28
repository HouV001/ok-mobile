// What can be done with a project or a game from any page.
import { list, t } from './core/i18n.js';
import { ask } from './parts/sheets.js';
import { command, render, state } from './core/store.js';
import { closeQuestion, leftOpen } from './logic/view-games.js';
import { stopQuestion } from './logic/view.js';

export const looked = new Map(); // game id -> the project last looked at on its page

export const showTab = tab => { if (state.tab !== tab) document.querySelector(`.tabs [data-tab="${tab}"]`).click(); };

/** Opens the page of one game. */
export function openGame(id, project = null) {
  if (project) looked.set(id, project);
  showTab('games');
  state.game = id;
  scrollTo(0, 0);
  render();
}

export const askToClose = game => ask(closeQuestion(state.snapshot, game));
/** @param id One project; without it, the whole queue or plan. */
export const askToStop = (id = null) => ask(stopQuestion(state.snapshot, id));

/** Whoever starts a task on the page of its game is there to play, and goes on when it is done. Everywhere else the game is closed then. */
export const closesAfterwards = () => state.tab !== 'games' && !!state.snapshot?.options?.closeGames;

/** Runs one project, with another task than its own when there is a key. Another game that is still open may get in its way. */
export function runProject(id, key) {
  const { game } = state.snapshot.projects.find(p => p.id === id), closeGame = closesAfterwards();
  const start = more => void command({ cmd: 'runProject', id, ...(key !== undefined && { key }), closeGame, ...more });
  const others = leftOpen(state.snapshot).filter(g => g.id !== game && g.state === 'open');
  if (!others.length) { start(); return; }
  const names = list(others.map(g => g.name));
  ask({ title: t`${names} 还开着`, text: t`两个游戏同时开着，脚本可能会点错。`, button: t`先关闭再运行`, keep: t`直接运行`, harmless: true, act: () => start({ closeOthers: true }), otherwise: () => start() });
}
