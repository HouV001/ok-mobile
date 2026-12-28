// The 游戏 page: every game of this PC, and for each one a page with all its tasks, settings, plans and results.
import { askToClose, askToStop, looked, openGame, runProject } from '../actions.js';
import { $, clone, data, drawIcon, drawSwitch, keyed, text } from '../core/dom.js';
import { list, sentences, t } from '../core/i18n.js';
import { openLog } from '../sheets/log.js';
import { drawScreen, loadScreen, viewScreen } from '../parts/pictures.js';
import { createPlan, drawOption, drawPlan } from './plans.js';
import { editPlan, pickTask } from '../sheets/plan-editor.js';
import { createRun, drawRun, loadRuns, runsOf } from './runs.js';
import { loadSettings, openSettings, settingsOf, turnHelper } from '../sheets/task-settings.js';
import { ask, choose } from '../parts/sheets.js';
import { command, online, onLeave, onRender, render, request, state, toast, wished } from '../core/store.js';
import { gameHero, gameLine, gameOf, gamesHero, isOpen, pagesOf, projectsOf, taskGroups } from '../logic/view-games.js';
import { taskFor } from '../logic/view.js';

let entered = null; // The game whose page was opened last: its settings are read again then.

/** The picture for a game is that of the project best known for it. */
const PICTURES = { genshin: 'bettergi', 'wuthering-waves': 'okww', 'silver-palace': 'ok-sp-xicheng-z' };
const iconOf = game => ({ id: PICTURES[game.id] ?? game.projects[0] ?? game.id, title: game.name });
const clocks = () => [Date.now(), state.offset];

/** False when no game's page was open. */
export function leaveGame() {
  const was = state.game !== null;
  state.game = null;
  if (was) { scrollTo(0, 0); render(); }
  return was;
}
$('back').onclick = leaveGame;

// ---- All games ----

function drawList() {
  const { snapshot } = state, top = gamesHero({ ...state, now: Date.now() });
  text($('games-title'), top.title);
  text($('games-note'), top.note);
  $('games-close').hidden = !top.open;
  $('games-close').disabled = !online() || !snapshot.games.some(g => g.state === 'open');
  text($('games-close'), top.open > 1 ? t`全部关闭` : t`关闭游戏`);
  $('games-close').onclick = () => askToClose(top.open > 1 ? null : snapshot.games.find(isOpen));

  const games = pagesOf(snapshot);
  keyed($('game-cards'), games.filter(g => g.featured), g => g.id, ({ id }) => {
    const li = clone('game-card');
    li.querySelector('.card').onclick = () => openGame(id);
    return li;
  }, (li, game) => {
    const line = gameLine(snapshot, game, ...clocks()), icon = iconOf(game), glow = li.querySelector('.glow');
    drawIcon(li.querySelector('.icon'), icon, '');
    const src = `icons/projects/${encodeURIComponent(icon.id)}.webp`;
    if (glow.getAttribute('src') !== src) glow.src = src;
    text(li.querySelector('strong'), game.name);
    data(li.querySelector('.line'), 'tone', line.tone);
    text(li.querySelector('.line'), line.text);
    text(li.querySelector('small'), list(projectsOf(snapshot, game).map(p => p.title)));
  });

  const others = games.filter(g => !g.featured);
  $('other-games').hidden = !others.length;
  keyed($('other-games').querySelector('ul'), others, g => g.id, ({ id }) => {
    const li = clone('game-row');
    li.querySelector('.open').onclick = () => openGame(id);
    li.querySelector('.small').onclick = () => askToClose(gameOf(state.snapshot, id));
    return li;
  }, (li, game) => {
    const line = gameLine(snapshot, game, ...clocks());
    drawIcon(li.querySelector('.icon'), iconOf(game), '');
    text(li.querySelector('strong'), game.name);
    data(li.querySelector('.line'), 'tone', line.tone);
    text(li.querySelector('.line'), line.text);
    li.querySelector('.open').disabled = !game.projects.length;
    li.querySelector('.small').hidden = game.state !== 'open';
    li.querySelector('.small').disabled = !online();
    li.querySelector('.small').setAttribute('aria-label', t`关闭 ${game.name}`);
  });

  drawInstalls($('installs'), snapshot?.installs ?? []);
  $('add-other').disabled = !online();
  if (snapshot?.options) drawOption($('close-games'), 'closeGames');
}

function drawInstalls(section, installs) {
  section.hidden = !installs.length;
  keyed(section.querySelector('ul'), installs, i => i.id, () => clone('offer-row'), (li, install) => {
    drawIcon(li.querySelector('.icon'), install, install.error ? 'bad' : 'live');
    text(li.querySelector('strong'), install.title);
    const about = li.querySelector('.about');
    about.classList.toggle('bad', !!install.error);
    text(about, install.error ?? install.text ?? t`正在准备…`);
    const button = li.querySelector('.small');
    text(button, install.error ? t`知道了` : t`取消`);
    button.disabled = !online();
    button.onclick = () => void command({ cmd: 'cancelInstall', key: install.id });
  });
}

const add = async offer => { if (await command({ cmd: 'addProject', key: offer.id })) toast(t`电脑开始下载 ${offer.title}，装好后会出现在这里。`); };

$('add-other').onclick = () => {
  let offers = [];
  void choose({
    title: t`添加项目`, note: t`电脑会下载并安装它。文件比较大，需要几分钟。`, selected: undefined,
    options: request({ cmd: 'getCatalog' }).then(result => {
      if (!result.ok) throw new Error(result.error);
      offers = result.catalog;
      if (!offers.length) throw new Error(t`所有项目都已经添加了。`);
      return offers.map(o => ({ key: o.id, label: o.title, hint: o.about, project: o }));
    }),
    pick: id => add(offers.find(o => o.id === id))
  });
};

// ---- One game ----

function drawGame(game) {
  const { snapshot } = state, projects = projectsOf(snapshot, game);
  const project = projects.find(p => p.id === looked.get(game.id)) ?? projects[0] ?? null;
  const top = gameHero(snapshot, game, project, { pending: state.pending, now: Date.now(), offset: state.offset });

  drawIcon($('game-top').querySelector('.icon'), iconOf(game), '');
  text($('game-title'), top.title);
  text($('game-note'), top.step ? `${top.note}\n${top.step}` : top.note);
  const pictured = project && project.hasScreen && top.action?.kind === 'stop' ? project : null;
  $('game-picture').hidden = !pictured;
  if (pictured) {
    drawScreen($('game-picture'), pictured);
    void loadScreen(pictured);
    $('game-picture').onclick = () => viewScreen(pictured.id);
  }
  $('game-chips').hidden = projects.length < 2;
  keyed($('game-chips'), projects, p => p.id, ({ id }) => {
    const chip = clone('chip');
    chip.onclick = () => { looked.set(game.id, id); render(); };
    return chip;
  }, (chip, p) => { text(chip, p.title); chip.setAttribute('aria-checked', String(p === project)); });

  const action = $('game-action');
  $('game-actions').hidden = !top.action && !top.closable && !top.closing;
  action.hidden = !top.action;
  if (top.action) {
    text(action, top.action.label);
    data(action, 'kind', top.action.kind);
    action.disabled = top.action.disabled || !online();
    action.onclick = () => top.action.kind === 'stop' ? askToStop(project.id) : runProject(project.id);
  }
  $('game-close').hidden = !top.closable && !top.closing;
  $('game-close').disabled = top.closing || !online();
  text($('game-close'), top.closing ? t`正在关闭游戏…` : t`关闭游戏`);
  $('game-close').onclick = () => askToClose(gameOf(state.snapshot, game.id));
  text($('game-why'), online() ? top.why : t`电脑不在线。`);
  $('game-why').hidden = !$('game-why').textContent;
  text($('page-failed'), top.failed);
  $('page-failed').hidden = !top.failed;

  drawTasks(game, project);
  for (const id of ['page-project', 'page-more']) $(id).hidden = !project;
  if (project) drawProjectRows(game, project);
  drawPageRuns(projects);
  drawOffers(game);
}

function drawTasks(game, project) {
  const reply = project && settingsOf(project.id);
  const tip = !project ? (game.installed ? t`电脑上还没有添加${game.name}的项目，可以从下面添加。` : t`电脑上没有找到${game.name}。装好游戏以后，再从下面添加项目。`)
    : !reply ? (online() ? t`正在读取任务…` : '') : reply.error ?? reply.note ?? '';
  text($('page-tip'), tip);
  $('page-tip').hidden = !tip;

  const shown = reply ? taskGroups(reply) : { groups: [], helpers: [], general: [] };
  keyed($('task-groups'), shown.groups, g => g.title, () => {
    const section = document.createElement('section'), head = document.createElement('div');
    head.className = 'list-head';
    head.append(document.createElement('h2'));
    section.append(head, document.createElement('ul'));
    return section;
  }, (section, group) => {
    text(section.querySelector('h2'), group.title || t`任务`);
    keyed(section.querySelector('ul'), group.rows, r => r.key, () => clone('task-row'), (li, row) => {
      text(li.querySelector('strong'), row.name);
      text(li.querySelector('.about'), row.about ?? '');
      li.querySelector('.open').onclick = () => openSettings(project.id, row.key);
      const go = li.querySelector('.go');
      go.disabled = !project.canRun || !online() || state.pending.has(`runProject:${project.id}`);
      go.setAttribute('aria-label', t`运行 ${row.name}`);
      go.onclick = () => runProject(project.id, row.key);
    });
  });

  $('helpers').hidden = !shown.helpers.length;
  keyed($('helpers').querySelector('ul'), shown.helpers, p => p.id, () => clone('helper-row'), (li, page) => {
    text(li.querySelector('strong'), page.name);
    text(li.querySelector('.about'), page.about ?? '');
    li.querySelector('.open').onclick = () => openSettings(project.id, page.id);
    li.querySelector('.open').disabled = !page.settings.length;
    const knob = li.querySelector('.knob-button');
    knob.setAttribute('aria-label', page.name);
    drawSwitch(knob, page.on === true, { disabled: !project.canEdit || !online() });
    knob.onclick = () => void turnHelper(project.id, page);
  });

  $('general').hidden = !shown.general.length;
  keyed($('general').querySelector('ul'), shown.general, p => p.id, () => { const li = clone('task-row'); li.querySelector('.go').remove(); return li; }, (li, page) => {
    text(li.querySelector('strong'), page.name);
    text(li.querySelector('.about'), page.about ?? '');
    li.querySelector('.open').onclick = () => openSettings(project.id, page.id);
  });
}

function drawProjectRows(game, project) {
  const { id } = project, locked = !project.canEdit || !online();
  drawSwitch($('page-queue'), wished(`queue:${id}`, project.inQueue), { waiting: state.wishes.has(`queue:${id}`), disabled: locked });
  $('page-queue').onclick = () => void command({ cmd: 'setInQueue', id, on: !project.inQueue }, [`queue:${id}`, !project.inQueue]);
  text($('page-task').querySelector('strong'), wished(`task:${id}`, project.task));
  $('page-task').disabled = !project.canPickTask || locked;
  $('page-task').onclick = () => void pickTask(id, project.taskKey, false, (key, label) => command({ cmd: 'setTask', id, key }, [`task:${id}`, label]));
  text($('page-place').querySelector('strong'), project.target);
  $('page-place').disabled = !project.place || locked;
  $('page-place').onclick = () => void choose({
    title: t`${project.title} 在哪里运行`, selected: project.place,
    options: [{ key: 'main', label: t`主桌面`, hint: t`用电脑当前的桌面。运行时不要动鼠标键盘，远程桌面也要连着。` }, { key: 'child', label: t`子会话`, hint: t`在后台的另一个桌面里运行，不占用鼠标键盘。要先在电脑上设置好子会话。` }],
    pick: key => command({ cmd: 'setPlace', id, key })
  });

  const plans = (state.snapshot.schedule?.plans ?? []).filter(plan => (plan.steps ?? plan.times.map(t => t.projects)).some(ids => ids.includes(id)));
  keyed($('page-plans'), plans, p => p.id, createPlan, drawPlan);
  $('page-new-plan').disabled = !online();
  $('page-new-plan').onclick = () => editPlan(null, [{ id, task: taskFor(project) }]);

  $('page-log').onclick = () => openLog(id);
  $('page-log').disabled = !online();
  const version = $('page-version'), busy = state.snapshot.installs.some(i => i.id === id) || ['CheckingUpdate', 'Installing'].includes(project.runState);
  text(version.querySelector('strong'), busy ? project.message ?? t`正在更新…` : project.update ? `${project.version ?? t`未安装`} → ${project.update}` : project.version ?? t`未安装`);
  version.disabled = busy || locked;
  version.onclick = async () => {
    if (project.update || !project.version) {
      ask({
        title: project.version ? t`更新 ${project.title}？` : t`安装 ${project.title}？`, text: sentences(project.update && t`会更新到 ${project.update}。`, t`下载要几分钟，期间不能运行它。`), button: project.version ? t`更新` : t`安装`, keep: t`先不`, harmless: true,
        act: () => void command({ cmd: 'updateProject', id })
      });
    } else if (await command({ cmd: 'checkUpdate', id })) toast(t`正在检查新版本，有的话会显示在这里。`);
  };
}

function drawPageRuns(projects) {
  if (online()) void loadRuns();
  const ids = projects.map(p => p.id), runs = runsOf(ids, 5);
  $('page-runs').hidden = !runs.length;
  keyed($('page-runs').querySelector('ul'), runs, r => r.id, createRun, (li, run) => drawRun(li, run, ids));
}

function drawOffers(game) {
  const installs = state.snapshot.installs, offers = game.offers;
  $('offers').hidden = !offers.length;
  keyed($('offers').querySelector('ul'), offers, o => o.id, () => clone('offer-row'), (li, offer) => {
    const install = installs.find(i => i.id === offer.id);
    drawIcon(li.querySelector('.icon'), offer, install?.error ? 'bad' : install ? 'live' : '');
    text(li.querySelector('strong'), offer.title);
    const about = li.querySelector('.about');
    about.classList.toggle('bad', !!install?.error);
    text(about, install ? install.error ?? install.text ?? t`正在准备…` : offer.about ?? '');
    const button = li.querySelector('.small');
    text(button, install ? install.error ? t`重试` : t`取消` : t`添加`);
    button.disabled = !online();
    button.onclick = () => install && !install.error ? void command({ cmd: 'cancelInstall', key: offer.id }) : void add(offer);
  });
}

onRender(() => {
  const game = state.tab === 'games' && state.game ? gameOf(state.snapshot, state.game) : null;
  if (state.game && state.snapshot && !game && state.tab === 'games') state.game = null; // Its last project was removed.
  $('back').hidden = !game;
  $('pc-name').hidden = !!game;
  data(document.documentElement, 'game', game ? 'yes' : 'no');
  if (state.tab !== 'games') return;
  $('games-top').hidden = $('games-list').hidden = !!game;
  $('game-top').hidden = $('game-page').hidden = !game;
  if (game) {
    drawGame(game);
    // Also after reconnecting, or once a project has been added on the page.
    if (online()) for (const p of projectsOf(state.snapshot, game)) if (entered !== game.id || !settingsOf(p.id)) void loadSettings(p.id);
    entered = game.id;
  } else { entered = null; drawList(); }
});

onLeave(() => { looked.clear(); state.game = entered = null; });
