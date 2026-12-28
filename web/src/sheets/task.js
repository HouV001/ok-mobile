// The sheet of one task: a project, and what it runs in the manual queue, in a plan, or right now.
import { askToClose, askToStop, closesAfterwards, openGame, runProject } from '../actions.js';
import { $, data, drawIcon, drawSwitch, text } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { openLog } from './log.js';
import { drawScreen, loadScreen, viewScreen } from '../parts/pictures.js';
import { tasksOf } from '../logic/plan-draft.js';
import { changeTask, pickTask } from './plan-editor.js';
import { openSettings } from './task-settings.js';
import { ask } from '../parts/sheets.js';
import { command, online, onLeave, onRender, render, state, wished } from '../core/store.js';
import { gameOf, pageOf } from '../logic/view-games.js';
import { taskText } from '../logic/view-plans.js';
import { canChange, isActive, planOf, projectAction, taskLine, taskOf } from '../logic/view.js';

let shown = null; // { id, plan, n, key } while the sheet is open

/**
 * @param place Where the task stands: { plan, n } for the nth task of a plan, { key } for one that cannot be changed right
 *   now because it belongs to a run. Without either it is the project's own task, which the manual queue runs.
 */
export function openTask(id, place = {}) {
  shown = { id, ...place };
  $('project').showModal();
  $('project').scrollTop = 0;
  render();
}
$('project').addEventListener('close', () => { shown = null; });

function draw() {
  const { snapshot } = state, { id, n } = shown, project = snapshot?.projects.find(p => p.id === id);
  const plan = shown.plan && snapshot ? planOf(snapshot, shown.plan) : null, entry = plan && tasksOf(plan)[n];
  // Somebody may have moved it or taken it out in the meantime.
  if (!project || shown.plan && entry?.id !== id) { $('project').close(); return; }

  const key = plan ? entry.task : shown.key ?? null, task = taskOf(project, key), line = taskLine(project, key), active = isActive(project);
  text($('project-title'), project.title);
  text($('project-subtitle'), plan ? t`计划「${plan.name}」里的任务` : project.subtitle ?? '');
  drawIcon($('project').querySelector('.icon'), project, line.tone);
  data($('project-line'), 'tone', line.tone);
  text($('project-line'), line.text);
  $('project-line').hidden = [project.subtitle ?? '', task.label].includes(line.text); // Said already.

  const own = !plan && shown.key === undefined; // The project's own choice, not one that belongs to a plan or a run.
  const pictured = project.screenAt !== null || project.hasScreen && active;
  $('project-picture').hidden = !pictured;
  if (pictured) { drawScreen($('project-picture'), project); void loadScreen(project); }

  const wish = plan ? `planTask:${plan.id}/${n}` : `task:${id}`, locked = !online() || (plan ? false : !project.canEdit);
  text($('project-task').querySelector('strong'), wished(wish, plan ? taskText(project, key) : task.label));
  $('project-task').disabled = locked || !project.canPickTask || !own && !plan;
  $('project-task').hidden = $('project-settings').hidden = !canChange(project);
  $('project-task').onclick = () => void pickTask(id, plan ? key : project.taskKey, plan, (picked, label) =>
    plan ? changeTask(plan.id, n, item => { item.task = picked; }, [wish, label]) : command({ cmd: 'setTask', id, key: picked }, [wish, label]));
  $('project-settings').disabled = !online();
  $('project-settings').onclick = () => openSettings(id, task.key);

  $('project-together').hidden = !plan?.steps || n === 0;
  if (plan) drawSwitch($('project-together'), wished(`${wish}/together`, entry.together), { waiting: state.wishes.has(`${wish}/together`), disabled: locked });
  $('project-together').onclick = () => void changeTask(plan.id, n, item => { item.together = !entry.together; }, [`${wish}/together`, !entry.together]);
  const queue = `queue:${id}`;
  $('project-queue').hidden = !own || !canChange(project);
  drawSwitch($('project-queue'), wished(queue, project.inQueue), { waiting: state.wishes.has(queue), disabled: locked });
  $('project-queue').onclick = () => void command({ cmd: 'setInQueue', id, on: !project.inQueue }, [queue, !project.inQueue]);

  const game = gameOf(snapshot, pageOf(project)), action = projectAction(snapshot, project, state.pending, closesAfterwards());
  $('project-game').hidden = !game;
  if (game) {
    text($('project-game').querySelector('span'), game.alone ? t`更多` : t`所属游戏`);
    text($('project-game').querySelector('strong'), game.alone ? t`记录、版本和更新` : `${game.name} · ${{ open: t`开着`, closing: t`正在关闭…`, closed: t`已关闭` }[game.state]}`);
  }
  $('project-game').onclick = () => { $('project').close(); openGame(game.id, id); };
  text($('project-target'), project.target);
  $('project-log').disabled = !online();
  $('project-log').onclick = () => openLog(id);

  const button = $('project-action'), close = $('project-close');
  text(button, action.label);
  data(button, 'kind', action.kind);
  button.disabled = action.disabled || !online();
  button.onclick = () => {
    $('project').close();
    if (action.kind === 'stop') askToStop(id);
    else runProject(id, own ? undefined : task.key);
  };
  close.hidden = !action.close;
  if (action.close) {
    text(close, action.close.label);
    close.disabled = action.close.disabled || !online();
    close.onclick = () => { $('project').close(); askToClose(game); };
  }
  text($('project-hint'), online() ? action.hint : t`电脑不在线。`);
  $('project-remove').hidden = !plan;
  $('project-remove').disabled = !online();
  $('project-remove').onclick = () => ask({
    title: t`把 ${project.title} 从计划里移除？`, text: t`计划「${plan.name}」以后不再跑它的「${task.label}」。项目本身不受影响。`, button: t`移除`, keep: t`不移除`,
    act: () => { $('project').close(); void changeTask(plan.id, n, () => false); }
  });
}
$('project-picture').onclick = () => viewScreen(shown.id);

onRender(() => { if ($('project').open && shown) draw(); });
onLeave(() => { if ($('project').open) $('project').close(); });
