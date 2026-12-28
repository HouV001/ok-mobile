// Plays the Android app around the page: answers /pc/... as PcLink.java does. Every paired PC is a demo PC of its own.
import { createDemoPc } from '../../web/src/demo/demo-pc.js';
import { serve } from './browser.js';

const CODE = '123456', LONGEST_WAIT_MS = 8000;
const pause = ms => new Promise(done => setTimeout(done, ms));
const no = why => ({ ok: false, why });

/**
 * @param {object} options
 * @param {[name: string, address: string, label?: string][]} options.pcs PCs it is paired with.
 * @param {object} options.prefs What the user has chosen before.
 * @param {string} options.version Its own version; `offered` is the one that can be downloaded from the PCs.
 */
export async function pretendApp({ pcs = [], prefs = {}, version = '0.5.0', offered = version } = {}) {
  let next = 1;
  /** Every PC that can be reached, by its address, paired or not. */
  const machines = new Map();
  const app = {
    machines, pcs: [], pc: '', prefs,
    vpn: true, away: new Set(), metered: false, denied: false, cutOff: false,
    /** What the phone lets notifications do, as far as it says. */
    phone: { shown: true, pops: true, quiet: false, stays: false, maker: 'vivo', held: null, told: [] },
    offered,            // The version that can be downloaded from the PCs.
    said: [],           // What the page asked for: [what, body].
    busy: null,         // What it last said about a run.
    opened: [],         // What it wanted to see in a browser.

    /** Turns on a PC that is not paired yet. */
    machine(name, address) {
      const demo = createDemoPc(), waiting = new Set();
      let sent = '';
      const machine = {
        name, address, language: 'zh-Hans', left: false, rev: 1, snapshot: null, waiting, send: command => demo.send(command),
        changed() { machine.rev++; for (const go of waiting) go(); waiting.clear(); }
      };
      demo.subscribe(event => {
        if (!event.snapshot) return;
        const { time, ...rest } = event.snapshot, json = JSON.stringify(rest);
        machine.snapshot = event.snapshot;
        if (json !== sent) { sent = json; machine.changed(); }
      });
      demo.open();
      machines.set(address, machine);
      return machine;
    }
  };
  for (const [name, address, label = ''] of pcs) {
    app.machine(name, address);
    app.pcs.push({ id: `id${next++}`, name, label, address });
    app.pc ||= app.pcs[0].id;
  }

  /** Why a PC cannot be reached; null when it can. */
  const unreachable = address => !app.vpn ? no('vpn') : !machines.has(address) || app.away.has(address) ? no('refused') : null;

  function pair({ address, code }) {
    if (!/^100\./.test(address)) return no('address');
    const why = unreachable(address);
    if (why) return why;
    if (code !== CODE) return { ok: false, error: '配对码不对，还可以试 4 次。' };
    const known = app.pcs.find(pc => pc.address === address), pc = known ?? { id: `id${next++}`, label: '', address }, machine = machines.get(address);
    pc.name = machine.name;
    machine.left = false;
    if (!known) app.pcs.push(pc);
    app.pc = pc.id;
    return { ok: true, pc: { ...pc } };
  }

  function edit(pc, { address, label, name }) {
    if (address && address !== pc.address) {
      if (!/^100\./.test(address)) return no('address');
      const why = unreachable(address);
      if (why) return why;
      if (machines.get(address).name !== pc.name) return no('stranger');
      pc.address = address;
    }
    if (label !== undefined) pc.label = label;
    if (name !== undefined) pc.name = name;
    return { ok: true, pc: { ...pc } };
  }

  async function state(machine, after) {
    if (machine.left) return { ok: false, forgotten: true, error: '电脑不认识这部手机。请重新配对。' };
    while (!machine.snapshot) await pause(50);
    if (after === `r${machine.rev}`) await new Promise(go => { machine.waiting.add(go); setTimeout(go, LONGEST_WAIT_MS); });
    const now = new Date(), zone = machine.snapshot.time.slice(19);
    const time = new Date(now - now.getTimezoneOffset() * 60000).toISOString().slice(0, 19) + zone;
    const pc = { name: machine.name, note: null, version: '0.1.64', app: app.offered, language: machine.language, speaks: machine.language === 'System' ? 'en' : machine.language };
    return { ok: true, rev: `r${machine.rev}`, time, snapshot: { ...machine.snapshot, pc, time } };
  }

  async function answer(what, body) {
    if (!['state', 'who', 'busy', 'network', 'notices'].includes(what)) app.said.push([what, body]);
    const pc = app.pcs.find(one => one.id === body?.pc), machine = pc && machines.get(pc.address);
    switch (what) {
      case 'who': return { ok: true, pcs: app.pcs, pc: app.pc, prefs: app.prefs, app: { version }, cutOff: app.cutOff };
      case 'pair': return pair(body);
      case 'use': app.pc = pc.id; return { ok: true };
      case 'edit': return edit(pc, body);
      case 'forget': app.pcs.splice(app.pcs.indexOf(pc), 1); return { ok: true };
      case 'check': return unreachable(pc.address) ?? (machine.left ? { ok: false, forgotten: true, error: 'x' } : { ok: true });
      case 'state': return unreachable(pc.address) ?? state(machine, body.after);
      case 'command':
        if (body.command.cmd !== 'setLanguage') return unreachable(pc.address) ?? machine.send(body.command);
        machine.language = body.command.key;
        machine.changed();
        return { ok: true };
      case 'set':
        if (body.notify && app.denied) return no('denied');
        Object.assign(app.prefs, body);
        return { ok: true };
      case 'busy': app.busy = body; return { ok: true };
      case 'network': return { ok: true, metered: app.metered };
      case 'notices': return { ok: true, ...app.phone };
      case 'try': case 'permissions': return { ok: true };
      case 'open': app.opened.push(pc.address); return { ok: true };
      case 'source': app.opened.push('source'); return { ok: true };
      default: return no(what);
    }
  }

  const server = await serve({
    answer: (path, request) => path.startsWith('/pc/') ? answer(path.slice(4), request.headers['x-body'] && JSON.parse(decodeURIComponent(request.headers['x-body']))) : null
  });
  return Object.assign(app, server);
}
