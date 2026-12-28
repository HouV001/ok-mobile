// The settings of one task, as the project's own window on the PC has them. Every change is saved at once.
import { runProject } from '../actions.js';
import { $, drawSwitch, keyed, text } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { choose, chooseSeveral } from '../parts/sheets.js';
import { command, online, onLeave, onRender, render, request, state, toast } from '../core/store.js';
import { limitsText, readTyped, shownSettings, valueText } from '../logic/view-games.js';
import { taskOf } from '../logic/view.js';

const READING_TAKES = 70000; // The PC asks the project's own program, which takes a while the first time.
const replies = new Map();   // project id -> { tasks, pages, note, error }
const reading = new Map();
let shown = null;            // { id, key } while the sheet is open

/** What the PC last said about a project's tasks; null while it has not been asked. */
export const settingsOf = id => replies.get(id) ?? null;

export function loadSettings(id) {
  if (!reading.has(id)) {
    reading.set(id, request({ cmd: 'getSettings', id }, READING_TAKES).then(result => {
      if (!result.ok) throw new Error(result.error);
      replies.set(id, { tasks: result.tasks ?? [], pages: result.pages ?? [], note: result.note ?? null, error: null });
    }).catch(error => {
      if (!replies.has(id)) replies.set(id, { tasks: [], pages: [], note: null, error: error.message });
    }).finally(() => { reading.delete(id); render(); }));
  }
  return reading.get(id);
}

/** The task whose settings are on the screen: { id, key }. */
export const shownTask = () => shown;

/** @param key Of a task, or of another page of settings. */
export function openSettings(id, key) {
  shown = { id, key };
  if (state.tab !== 'games') void loadSettings(id); // The page of a game has just done that.
  $('settings-rows').replaceChildren();
  $('settings').showModal();
  $('settings').scrollTop = 0;
  draw();
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** Shows the new value right away and takes it back when the PC refuses it. */
async function save(project, page, setting, value) {
  const before = setting.value;
  if (same(before, value)) return;
  setting.value = value;
  render();
  if (!await command({ cmd: 'setSetting', id: project, page: page.id, key: setting.key, value })) { setting.value = before; render(); }
}

export async function turnHelper(project, page) {
  page.on = !page.on;
  render();
  if (!await command({ cmd: 'setSetting', id: project, page: page.id, key: '_enabled', value: page.on })) { page.on = !page.on; render(); }
}

const TYPED = ['whole', 'number', 'text', 'lines'];
const isTyped = setting => TYPED.includes(setting.kind) || setting.kind === 'list' && !setting.options;
const isLong = setting => ['lines', 'list'].includes(setting.kind);
const typedText = setting => Array.isArray(setting.value) ? setting.value.join('\n') : String(setting.value ?? '');

function createRow(setting) {
  const typed = isTyped(setting), el = document.createElement(typed ? 'label' : 'button');
  el.className = setting.kind === 'switch' ? 'toggle two' : `field two${isLong(setting) && typed ? ' stacked' : ''}`;
  const words = document.createElement('span');
  words.append(document.createElement('b'), document.createElement('small'));
  el.append(words);
  if (typed) {
    const input = document.createElement(isLong(setting) ? 'textarea' : 'input');
    if (isLong(setting)) input.rows = 3;
    else { input.type = 'text'; input.autocomplete = 'off'; if (setting.kind !== 'text') input.inputMode = setting.kind === 'whole' && setting.min >= 0 ? 'numeric' : 'decimal'; }
    el.append(input);
  } else {
    el.type = 'button';
    if (setting.kind === 'switch') { el.setAttribute('role', 'switch'); const knob = document.createElement('i'); knob.className = 'knob'; el.append(knob); }
    else { const chevron = document.createElement('i'); chevron.className = 'chevron'; el.append(document.createElement('strong'), chevron); }
  }
  return el;
}

function drawRow(el, page, setting, disabled) {
  text(el.querySelector('b'), setting.label);
  text(el.querySelector('small'), [setting.about, limitsText(setting), setting.kind === 'list' && !setting.options ? t`一行写一个` : ''].filter(Boolean).join(' · '));
  const change = value => void save(shown.id, page, setting, value);
  if (isTyped(setting)) {
    const input = el.querySelector('input, textarea');
    input.disabled = disabled;
    if (document.activeElement !== input && input.value !== typedText(setting)) input.value = typedText(setting);
    input.onchange = () => {
      const value = readTyped(setting, input.value);
      if (value === undefined) { toast(limitsText(setting) ? t`请填一个 ${limitsText(setting)} 的数字。` : setting.kind === 'whole' ? t`请填一个整数。` : t`请填一个数字。`); input.value = typedText(setting); }
      else change(value);
    };
    return;
  }
  el.disabled = disabled;
  if (setting.kind === 'switch') {
    drawSwitch(el, setting.value === true, { disabled });
    el.onclick = () => change(!setting.value);
    return;
  }
  text(el.querySelector('strong'), valueText(setting));
  const options = setting.options.map(o => ({ key: o.key, label: o.label }));
  el.onclick = () => setting.kind === 'choice'
    ? void choose({ title: setting.label, note: setting.about, options, selected: setting.value, pick: change })
    : chooseSeveral({ title: setting.label, note: setting.about, options, selected: setting.value, done: change });
}

function draw() {
  if (!$('settings').open || !shown) return;
  const project = state.snapshot?.projects.find(p => p.id === shown.id), reply = settingsOf(shown.id);
  if (!project) { $('settings').close(); return; }
  const page = reply?.pages.find(p => p.id === shown.key) ?? null, known = reply?.tasks.find(t => t.key === shown.key);
  // Opened from a plan or the queue, the PC may still be reading them.
  const task = page?.general || page?.trigger ? null : known ?? taskOf(project, shown.key);

  const name = page?.name ?? task.label;
  text($('settings-title'), name);
  text($('settings-about'), page?.about ?? (task ? project.title : ''));
  const settings = page ? shownSettings(page) : [], locked = !project.canEdit || !online();
  text($('settings-tip'), !online() ? t`电脑不在线，现在不能改。` : !reply ? t`正在读取设置…` : !settings.length ? reply.error ?? reply.note ?? t`这个任务没有可以在手机上改的设置。` : locked ? t`项目正在运行，结束后才能改设置。` : '');
  $('settings-tip').hidden = !$('settings-tip').textContent;
  keyed($('settings-rows'), settings, s => `${s.key}/${s.kind}`, createRow, (el, s) => drawRow(el, page, s, locked));
  $('settings-shared').hidden = !task || !settings.length;

  const run = $('settings-run'), starting = state.pending.has(`runProject:${project.id}`);
  run.hidden = !task;
  text(run, starting ? t`正在启动…` : t`运行这个任务`);
  run.disabled = !project.canRun || !online() || starting;
  run.onclick = () => { $('settings').close(); runProject(project.id, task.key); };
  $('settings-queue').hidden = !task || project.inQueue && project.taskKey === task.key;
  text($('settings-queue'), project.inQueue ? t`手动队列改跑这个` : t`放进手动队列`); // The queue has room for one task of each project.
  $('settings-queue').disabled = locked;
  $('settings-queue').onclick = async () => {
    if (project.taskKey !== task.key && !await command({ cmd: 'setTask', id: project.id, key: task.key })) return;
    if (project.inQueue || await command({ cmd: 'setInQueue', id: project.id, on: true })) toast(t`手动队列里会跑「${name}」。`);
  };
  $('settings-plan').hidden = !task || !state.snapshot.schedule;
  $('settings-plan').disabled = !online();
}
onRender(draw);
$('settings').addEventListener('close', () => { shown = null; });
onLeave(() => { replies.clear(); reading.clear(); if ($('settings').open) $('settings').close(); });
