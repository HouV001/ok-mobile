// What the 计划 and 记录 pages say. No DOM and no clock in here, so it can be tested directly.
import { list, t } from '../core/i18n.js';
import { daysText, draftOf, reopened, tasksOf } from './plan-draft.js';
import { addDays, dayName, dayOf, duration, fromNow, hourMinute, weekday } from './time.js';
import { startsQueue, taskLine, taskOf } from './view.js';

/** What starts by itself while the plans do not: the manual queue, or nothing. */
const offText = ({ schedule, options }) => startsQueue(options?.startRule)
  ? t`现在自动开始的是「运行」页的手动队列（${schedule.mode}），不是计划。打开「定时运行」，就改成按计划开始。`
  : t`现在什么都不会自动开始。打开「定时运行」，计划就会按时间开始。`;

/** The top of the 计划 page: the next run the PC will start by itself. */
export function nextRunView({ status, snapshot, now = 0, offset = 0 }) {
  if (!snapshot?.schedule) return { title: status === 'offline' ? t`连不上电脑` : t`正在连接电脑`, note: '' };
  const { on, nextAt, nextPlans } = snapshot.schedule;
  if (!on) return { title: t`定时运行没有开`, note: offText(snapshot) };
  if (!nextAt) return { title: t`没有可用的时间`, note: t`请启用一个计划，并打开它的时间。` };
  const title = `${dayName(dayOf(nextAt), dayOf(snapshot.time))} ${hourMinute(nextAt)}`;
  const plans = list(nextPlans);
  return { title, note: status === 'online' ? t`${fromNow(nextAt, now, offset)}自动运行「${plans}」。` : t`自动运行「${plans}」。` };
}

/** Said beside each way to start, so it is clear what will be running then. */
export const ruleHint = key => key === 'Scheduled' ? t`自动开始下面的计划` : startsQueue(key) ? t`自动开始「运行」页的手动队列` : t`什么都不自动开始`;

/** Games a plan closes and opens again because its tasks are not in a good order; `simple` when that can be put right with one tap. */
export function scattered(plan, { projects, games, options }) {
  if (!options?.closeGames) return { names: [], simple: false };
  const draft = draftOf(plan), again = reopened(draft, id => projects.find(p => p.id === id)?.game ?? null);
  return { names: again.map(id => games.find(g => g.id === id)?.name ?? id), simple: !draft.items.some(i => i.together) };
}

/** A plan as a card: its times, and its tasks, which stand under their time when each time has its own. */
export function planView(plan, projects) {
  const tasks = tasksOf(plan).map((item, n) => {
    const project = projects.find(p => p.id === item.id);
    const line = project ? taskLine(project, item.task) : { tone: 'plain', text: '' };
    return { ...item, n, title: project?.title ?? t`已移除的项目`, tone: line.tone, text: [item.together && t`和上一个同时`, line.text].filter(Boolean).join(' · ') };
  });
  return {
    times: [...plan.times].sort((a, b) => a.at.localeCompare(b.at)).map((time, nth) => {
      const own = plan.steps ? null : tasks.filter(x => x.time === nth);
      return { ...time, text: daysText(time.days) + (own && !own.length ? ` · ${t`没有选择项目`}` : ''), tasks: own ?? [] };
    }),
    tasks: plan.steps ? tasks : []
  };
}

/** A task by its name; one that follows the queue says so. */
export function taskText(project, key) {
  if (!project) return '';
  const { label } = taskOf(project, key);
  return key === null && project.canPickTask ? t`${label}（和手动队列一样）` : label;
}

const said = (tone, text) => ({ tone, get text() { return t(text); } });
export const OUTCOME = {
  Succeeded: said('good', '全部完成'), PartialFailed: said('bad', '部分失败'), Failed: said('bad', '失败'), Cancelled: said('plain', '已停止')
};
export const ITEM = { Succeeded: said('good', '已完成'), Failed: said('bad', '失败'), Cancelled: said('plain', '已取消') };

export function runView(run) {
  const failed = run.items.filter(i => i.status === 'Failed');
  const single = !run.queue && run.items.length === 1;
  const outcome = OUTCOME[run.outcome];
  const text = failed.length > 0 && !single ? t`${list(failed.map(i => i.title))} 失败` : single && run.outcome === 'Succeeded' ? t`已完成` : outcome.text;
  return {
    title: single ? run.items[0].title : run.plans?.length ? t`计划「${list(run.plans)}」` : run.plans ? t`队列` : t`手动队列`,
    tone: outcome.tone,
    // What a stopped run had not come to is only counted by project, so it is left out.
    text: single ? [run.items[0].task, text].filter(Boolean).join(' · ') : run.outcome === 'Cancelled' ? text : t`${run.items.length} 个任务 · ${text}`,
    time: hourMinute(run.startedAt), took: duration(run.startedAt, run.endedAt)
  };
}

/** The last seven days, oldest first, and the runs grouped by day, newest first. */
export function runsView(runs, today) {
  const week = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(today, i - 6);
    const mine = runs.filter(r => r.day === day);
    const bad = mine.some(r => OUTCOME[r.outcome].tone === 'bad');
    const good = mine.some(r => r.outcome === 'Succeeded');
    return { day, label: day === today ? t`今天` : weekday(day), tone: bad ? 'bad' : good ? 'good' : mine.length ? 'plain' : 'none' };
  });
  const recent = runs.filter(r => r.day >= week[0].day);
  const bad = recent.filter(r => OUTCOME[r.outcome].tone === 'bad').length;
  const stopped = recent.filter(r => r.outcome === 'Cancelled').length;
  const days = [...new Set(runs.map(r => r.day))].sort().reverse();
  return {
    title: recent.length ? t`7 天跑了 ${recent.length} 次` : t`还没有运行记录`,
    note: !recent.length ? t`运行过的项目和结果会显示在这里。`
      : bad && stopped ? t`其中 ${bad} 次有失败，${stopped} 次中途停止。` : bad ? t`其中 ${bad} 次有失败。`
        : stopped ? t`其中 ${stopped} 次中途停止。` : t`每一次都顺利完成。`,
    week,
    days: days.map(day => ({ day, label: dayName(day, today), runs: runs.filter(r => r.day === day) }))
  };
}
