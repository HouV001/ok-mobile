// A test phone: an Android emulator without a window, started for one test file and thrown away afterwards, so nothing one
// test leaves behind can mislead another. It keeps apart from other emulators and phones on this computer.
//
// Tailscale is pretended: to the app it is on, and the addresses of the PCs lead to tools/pretend-pc.js on this computer.
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';
import { pretendPc } from '../../tools/pretend-pc.js';

const ROOT = join(import.meta.dirname, '../..'), SHOTS = join(import.meta.dirname, 'shots');
const local = existsSync(join(ROOT, 'local.json')) ? JSON.parse(readFileSync(join(ROOT, 'local.json'), 'utf8')) : {};
const SDK = local.androidTools ? join(local.androidTools, 'sdk') : process.env.ANDROID_HOME;
const JDK = local.androidTools ? join(local.androidTools, 'jdk') : process.env.JAVA_HOME;
const IMAGE = 'system-images/android-36/default/x86_64';

/** What the app says when the phone has stopped it, and something was told late or not at all. */
export const STOPPED = '手机让 ok-mobile 停下来了';

// The app for trying things out; APK=dist/ok-mobile.apk tests the one for phones.
const APK = join(ROOT, process.env.APK ?? 'dist/ok-mobile-dev.apk');
export const APP = /-dev\.apk$/.test(APK) ? 'app.okmanager.mobile.dev' : 'app.okmanager.mobile';

export const PC_ADDRESS = '100.64.0.1', OTHER_ADDRESS = '100.64.0.2';
const KEY = 'a key made up for tests';
export const sleep = ms => new Promise(done => setTimeout(done, ms));
export const hourMinute = date => `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;

/** Asks until there is an answer, and gives up with a reason. */
export async function waitFor(ask, what, seconds = 20) {
  for (const end = Date.now() + seconds * 1000; ; await sleep(300)) {
    const answer = await ask();
    if (answer) return answer;
    if (Date.now() > end) throw new Error(`${what}: not after ${seconds} s`);
  }
}

/**
 * Starts a phone with the app on it, paired with GAMING-PC.
 * @param {number} number Which phone of this computer, from 0. Every test file has its own.
 */
export async function startPhone(number) {
  if (!SDK) throw new Error('没有找到安卓 SDK。请看 docs/DEVELOPMENT.md 的「手机测试」。');
  if (!existsSync(join(SDK, IMAGE))) throw new Error(`安卓 SDK 里没有 ${IMAGE}。请看 docs/DEVELOPMENT.md 的「手机测试」。`);
  if (!existsSync(APK)) throw new Error(`没有 ${APK}。请先运行 npm run apk:dev。`);

  const port = 5620 + number * 2, home = mkdtempSync(join(tmpdir(), 'ok-mobile-phone-'));
  const env = { ...process.env, ANDROID_HOME: SDK, ANDROID_SDK_ROOT: SDK, JAVA_HOME: JDK, ANDROID_USER_HOME: home, ANDROID_EMULATOR_HOME: home, ANDROID_AVD_HOME: join(home, 'avd'), ANDROID_ADB_SERVER_PORT: '5099' };
  const device = join(home, 'avd', 'test.avd');
  mkdirSync(device, { recursive: true });
  writeFileSync(join(home, 'avd', 'test.ini'), `avd.ini.encoding=UTF-8\npath=${device}\ntarget=android-36\n`);
  writeFileSync(join(device, 'config.ini'), Object.entries({
    AvdId: 'test', 'PlayStore.enabled': 'no', 'abi.type': 'x86_64', 'avd.ini.encoding': 'UTF-8', 'disk.dataPartition.size': '4G', 'hw.cpu.arch': 'x86_64', 'hw.cpu.ncore': 4,
    'hw.gpu.enabled': 'yes', 'hw.gpu.mode': 'auto', 'hw.keyboard': 'yes', 'hw.lcd.density': 420, 'hw.lcd.height': 2400, 'hw.lcd.width': 1080, 'hw.ramSize': 3072,
    'image.sysdir.1': `${IMAGE}/`, 'tag.id': 'default', target: 'android-36'
  }).map(([key, value]) => `${key}=${value}\n`).join(''));

  const windows = process.platform === 'win32' ? '.exe' : '';
  const emulator = spawn(join(SDK, `emulator/emulator${windows}`), ['-avd', 'test', '-port', String(port), '-no-window', '-no-audio', '-no-boot-anim', '-no-snapshot', '-no-metrics', '-gpu', process.env.GPU ?? 'host'], { env, stdio: 'ignore' });
  const adb = (...words) => execFileSync(join(SDK, `platform-tools/adb${windows}`), ['-s', `emulator-${port}`, ...words], { env, maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] });
  const sh = command => adb('shell', `${command}; true`).toString().replaceAll('\r', '').trim();

  /** Starts it once more when the first try is lost, as happens right after booting. */
  const patiently = async (what, action) => waitFor(async () => { try { return await action() || true; } catch { return false; } }, what, 60);

  const pcs = {
    first: await pretendPc({ port: 6100 + number * 10, name: 'GAMING-PC', keys: [KEY] }),
    other: await pretendPc({ port: 6101 + number * 10, name: 'STUDY' })
  };

  const phone = {
    adb, sh, pc: pcs.first, other: pcs.other,

    async stop() {
      for (const pc of Object.values(pcs)) pc.close();
      const gone = new Promise(done => emulator.once('exit', done));
      try { adb('emu', 'kill'); } catch { emulator.kill(); }
      await Promise.race([gone, sleep(30000)]);
      try { rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 500 }); } catch { /* It is in the temporary folder. */ }
    },

    /** As if newly installed and paired. Every test begins with this. */
    async fresh({ prefs = {}, connected = true } = {}) {
      sh(`am force-stop ${APP}; cmd statusbar collapse; pm clear ${APP}`);
      await pcs.first.demo.send({ cmd: 'stopQueue' }).catch(() => {});
      Object.assign(pcs.first, { slow: 0, language: 'zh-Hans' });
      const text = value => JSON.stringify(value).replaceAll('"', '&quot;');
      const paired = [{ id: 'one', name: 'GAMING-PC', label: '', address: PC_ADDRESS, key: KEY, seen: Date.now() }];
      const file = join(home, 'pc.xml');
      writeFileSync(file, `<?xml version='1.0' encoding='utf-8' standalone='yes' ?>\n<map><string name="pcs">${text(paired)}</string><string name="current">one</string><string name="prefs">${text({ notify: true, asked: true, language: 'zh-Hans', ...prefs })}</string></map>`);
      adb('push', file, '/data/local/tmp/pc.xml');
      sh(`D=/data/data/${APP}; mkdir -p $D/shared_prefs && cp /data/local/tmp/pc.xml $D/shared_prefs/pc.xml && U=$(stat -c %u:%g $D) && chown -R $U $D/shared_prefs && chmod 660 $D/shared_prefs/pc.xml && restorecon -R $D/shared_prefs`);
      sh(`pm grant ${APP} android.permission.POST_NOTIFICATIONS; logcat -b all -c`);
      if (connected) await phone.open();
    },

    launch: () => sh(`am start -W -n ${APP}/app.okmanager.mobile.MainActivity`),
    /** Opens the app and waits until it is connected. */
    async open(words = '已连接') { phone.launch(); await phone.until(words, 60); await sleep(900); },
    async home() { sh('input keyevent 3'); await sleep(900); },
    end: () => sh(`am force-stop ${APP}`),
    /** Ends the app the way Android does to save memory. Its alarms stay. */
    async forget() { await phone.home(); await sleep(600); sh(`am kill ${APP}`); await sleep(1200); },
    isRunning: () => !!sh(`pidof ${APP}`),
    /** Holds the app still, as many phones do to save power. Android lets it go on when an alarm of its own goes off. */
    async hold() { sh(`am freeze ${APP}`); await waitFor(phone.isHeld, 'the app is held still', 10); },
    isHeld: () => sh(`cat /sys/fs/cgroup$(grep ^0:: /proc/$(pidof ${APP})/cgroup | cut -c4-)/cgroup.freeze`) === '1',
    /** Whether the app goes on watching a run in the background. */
    isWatching: () => /RunWatch/.test(sh(`dumpsys activity services ${APP}`)),
    /** Crashes of the app. The tool that reads the screen crashes now and then, too, which is not our business. */
    crashes: () => sh('logcat -d -b crash').split('\n').filter(line => line.includes(`Process: ${APP}`)),
    /** What the app has stored. */
    saved: () => sh(`cat /data/data/${APP}/shared_prefs/pc.xml`).replaceAll('&quot;', '"'),
    /** Its next alarm for a plan, as Android lists it; empty when there is none. */
    alarm: () => sh(`dumpsys alarm | grep -A1 "tag=.walarm.:${APP}/.*PlanAlarm" | grep -m1 -oE "origWhen=[^ ]+ [^ ]+"`),
    awakeFor: () => sh('dumpsys power | grep -A30 "Wake Locks"').split('\n').filter(line => /ok-mobile/.test(line)),

    /** The notifications of the app. One that is only just on its way is listed a second time further down. */
    notifications: () => sh('dumpsys notification --noredact').split('Enqueued Notification List')[0].split('NotificationRecord(').slice(1).filter(one => one.includes(`pkg=${APP} `))
      .map(one => ({
        title: one.match(/android\.title=String \((.*)\)/)?.[1], text: one.match(/android\.text=String \((.*)\)/)?.[1],
        channel: one.match(/channel=(\w+)/)?.[1] ?? one.match(/mId='(\w+)'/)?.[1], onTop: /importance=4/.test(one)
      })),
    told: (channel, what, seconds) => waitFor(() => phone.notifications().find(one => one.channel === channel), what, seconds),

    /** What is on the screen, for a reader: text, place and kind. */
    see() {
      for (let i = 0; i < 6; i++) {
        try {
          const screen = adb('exec-out', 'sh', '-c', 'uiautomator dump /sdcard/ui.xml >/dev/null 2>&1 && cat /sdcard/ui.xml').toString();
          if (!screen.includes('<node')) continue;
          return [...screen.matchAll(/<node [^>]*>/g)].map(([node]) => {
            const read = key => node.match(new RegExp(` ${key}="([^"]*)"`))?.[1] ?? '', [left, top, right, bottom] = read('bounds').match(/-?\d+/g).map(Number);
            return { text: read('text') || read('content-desc'), kind: read('class'), of: read('package'), left, top, right, bottom };
          });
        } catch { /* The screen was moving. */ }
      }
      return [];
    },
    texts: () => phone.see().map(one => one.text).filter(Boolean),
    find(words, screen = phone.see()) {
      const shown = screen.filter(one => one.right > one.left), fits = words instanceof RegExp ? one => words.test(one.text) : one => one.text === words;
      return shown.find(fits) ?? (words instanceof RegExp ? undefined : shown.find(one => one.text.includes(words)));
    },
    async until(words, seconds = 30) {
      try { return await waitFor(() => phone.find(words), String(words), seconds); }
      catch (error) { throw new Error(`${error.message}. On the screen: ${phone.texts().join(' | ').slice(0, 600)}`); }
    },
    async tap(what, wait = 700) {
      const at = typeof what === 'string' || what instanceof RegExp ? await phone.until(what) : what;
      sh(`input tap ${(at.left + at.right) >> 1} ${(at.top + at.bottom) >> 1}`);
      await sleep(wait);
    },
    /** Keeps a picture in test/phone/shots/, when SHOTS=1 is set. */
    shot(name) {
      if (!process.env.SHOTS) return;
      mkdirSync(SHOTS, { recursive: true });
      writeFileSync(join(SHOTS, `${name}.png`), adb('exec-out', 'screencap', '-p'));
    }
  };

  try {
    await waitFor(() => { try { return sh('getprop sys.boot_completed') === '1'; } catch { return false; } }, 'the phone starts', 240);
    await patiently('the phone lets tests look inside', () => { adb('root'); return sh('id').includes('uid=0'); });
    sh('for s in window_animation_scale transition_animation_scale animator_duration_scale; do settings put global $s 0; done; settings put system screen_off_timeout 1800000');
    // To the app, Tailscale is a network interface with an address from 100.64.0.0/10.
    sh('ip tuntap add dev tun9 mode tun; ip addr add 100.101.102.103/32 dev tun9; ip link set tun9 up');
    [PC_ADDRESS, OTHER_ADDRESS].forEach((address, i) => sh(`iptables -t nat -A OUTPUT -p tcp -d ${address} --dport 5181 -j DNAT --to-destination 10.0.2.2:${6100 + number * 10 + i}`));
    await patiently('the app is installed', () => { adb('install', '-r', '-g', APK); return true; });
    return phone;
  } catch (error) {
    await phone.stop();
    throw error;
  }
}
