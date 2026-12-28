// What a project is writing right now. The PC keeps the last few hundred lines; new ones are asked for while they are watched.
import { $, text } from '../core/dom.js';
import { t } from '../core/i18n.js';
import { online, onLeave, request, state } from '../core/store.js';
import { hourMinute } from '../logic/time.js';

const AGAIN = 2000, KEPT = 800;
let shown = null, after = 0, timer;

export function openLog(id) {
  shown = id;
  after = 0;
  $('log-lines').replaceChildren();
  text($('log-title'), t`${state.snapshot.projects.find(p => p.id === id).title} 的日志`);
  text($('log-note'), t`正在读取…`);
  $('log').showModal();
  void more();
}

async function more() {
  clearTimeout(timer);
  const id = shown, list = $('log-lines');
  const reply = online() && !document.hidden ? await request({ cmd: 'getLog', id, after }).catch(() => null) : null;
  if (id !== shown || !$('log').open) return;
  if (reply?.ok) {
    const atEnd = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
    for (const line of reply.lines) {
      after = line.n;
      const li = document.createElement('li'), time = document.createElement('time'), words = document.createElement('span');
      time.textContent = `${hourMinute(line.at)}${line.at.slice(16, 19)}`;
      words.textContent = line.text;
      if (line.tone) li.dataset.tone = line.tone;
      li.append(time, words);
      list.append(li);
    }
    while (list.childElementCount > KEPT) list.firstElementChild.remove();
    if (atEnd && reply.lines.length) list.scrollTop = list.scrollHeight;
    text($('log-note'), list.childElementCount ? t`有新内容会自动出现。` : t`打开 OK-Manager 以后，它还没有运行过。`);
  }
  timer = setTimeout(more, AGAIN);
}

$('log').addEventListener('close', () => { shown = null; clearTimeout(timer); });
onLeave(() => { if ($('log').open) $('log').close(); });
