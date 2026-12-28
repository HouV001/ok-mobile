// Builds the Android app into dist/.
//   npm run apk:dev       ok-mobile-dev.apk, another app beside the real one, for trying things out
//   npm run apk:release   ok-mobile.apk, the one for phones, signed with the key that local.json names. OK-Manager takes it
//                         along. The same file named after its version, OK-Mobile-v1.2.3.apk, is the one to hand out
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const KINDS = {
  dev: { task: 'assembleDebug', built: 'debug/app-debug.apk', named: 'ok-mobile-dev.apk' },
  release: { task: 'assembleRelease', built: 'release/app-release.apk', named: 'ok-mobile.apk' }
};
const kind = KINDS[process.argv[2]];
if (!kind) stop('用法：node tools/apk.js dev 或 node tools/apk.js release');

function stop(why) {
  console.error(why);
  process.exit(1);
}

/** Where things are on this computer. Never committed; local.example.json shows what can be in it. */
const own = join(ROOT, 'local.json');
const local = existsSync(own) ? JSON.parse(readFileSync(own, 'utf8')) : {};
const env = { ...process.env };
if (local.androidTools) {
  Object.assign(env, {
    JAVA_HOME: join(local.androidTools, 'jdk'), ANDROID_HOME: join(local.androidTools, 'sdk'),
    ANDROID_USER_HOME: join(local.androidTools, 'android-home'), GRADLE_USER_HOME: join(local.androidTools, 'gradle-home')
  });
}

if (process.argv[2] === 'release') {
  if (local.key === 'test') {
    // Every Android SDK makes such a key for itself, and its password is the same everywhere.
    Object.assign(env, { OK_MOBILE_KEY_FILE: join(env.ANDROID_USER_HOME ?? join(env.HOME ?? env.USERPROFILE, '.android'), 'debug.keystore'), OK_MOBILE_KEY_PASSWORD: 'android', OK_MOBILE_KEY_ALIAS: 'androiddebugkey' });
    console.log('注意：这次用的是测试签名，只能给自己的手机用，不要发布。');
  } else if (local.key) {
    Object.assign(env, { OK_MOBILE_KEY_FILE: local.key.file, OK_MOBILE_KEY_PASSWORD: readFileSync(local.key.passwordFile, 'utf8').trim(), OK_MOBILE_KEY_ALIAS: local.key.alias });
  }
  if (!env.OK_MOBILE_KEY_FILE) stop('没有签名密钥，手机装不上没有签名的 App。请看 docs/DEVELOPMENT.md 的「签名」。');
  if (!existsSync(env.OK_MOBILE_KEY_FILE)) stop('找不到签名密钥：' + env.OK_MOBILE_KEY_FILE);
}

const [gradle, first] = process.platform === 'win32' ? ['cmd.exe', ['/c', '.\\gradlew.bat']] : ['sh', ['./gradlew']];
const { status } = spawnSync(gradle, [...first, kind.task, '--no-daemon', '--console=plain', '-q'], { cwd: join(ROOT, 'android'), env, stdio: 'inherit' });
if (status !== 0) stop('没有构建成功。');

const built = join(ROOT, 'android/app/build/outputs/apk', kind.built);
mkdirSync(join(ROOT, 'dist'), { recursive: true });
copyFileSync(built, join(ROOT, 'dist', kind.named));
console.log(`好了：dist/${kind.named}`);
// One with the test key is for nobody else, so it gets no such name.
if (process.argv[2] === 'release' && local.key !== 'test') {
  const named = `OK-Mobile-v${JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version}.apk`;
  copyFileSync(built, join(ROOT, 'dist', named));
  console.log(`发布和传网盘用这个，文件名里有版本号：dist/${named}`);
}
