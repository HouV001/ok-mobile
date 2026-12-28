# 开发者文档

面向想要参与开发或自行编译的人。使用方法请看 [README](../README.md)。

OK-Mobile 是一个网页界面加一层安卓外壳。界面只用浏览器自带的功能，不依赖任何框架，也不需要打包。

## 开发、测试、发布分开

| | 开发 | 测试 | 发布 |
|---|---|---|---|
| 做什么 | 改界面和 App，马上看到效果 | 每次改完自动检查 | 做出给手机安装的正式版 |
| 命令 | `npm start`、`npm run apk:dev` | `npm test`、`npm run test:browser`、`npm run test:phone` | 推送标签 `vX.Y.Z` |
| 用哪个 App | 「OK-Mobile 开发版」，灰色图标 | 临时的测试手机，用完就删 | 「OK-Mobile」，蓝色图标 |
| 签名 | 本机自动生成的测试签名 | 同左 | 正式签名，只在维护者手里 |
| 连哪台电脑 | 模拟电脑 | 模拟电脑 | 真实的 OK-Manager |

开发版和正式版的 App 编号不同，可以装在同一部手机上，各有各的配对和设置，互不影响。

## 文件夹

```text
ok-mobile
├── web/                 界面。安卓 App 和浏览器演示用的是同一份
│   ├── index.html       所有页面和弹层的结构
│   ├── app.css          颜色、字号、版面
│   ├── icons/
│   └── src/
│       ├── app.js       启动和页签
│       ├── actions.js   从任何页面都能做的事：运行、停止、关闭、跳转
│       ├── pages/       运行、游戏、计划、记录、设置，一页一个文件
│       ├── sheets/      大的弹层：任务、任务设置、计划编辑、日志、电脑
│       ├── parts/       小部件：弹层、选时间的滚轮、画面、拖动排序
│       ├── logic/       把电脑的状态变成界面文字，不碰页面，可以单独测试
│       ├── core/        状态和操作、App 自己的设置、语言、更新页面的小工具
│       ├── pc/          和电脑说话：约定（protocol.js）、真实的连接（link.js）、网页由电脑自己提供时怎么连（here.js）
│       ├── demo/        模拟电脑，按 OK-Manager 的真实规则运行
│       └── lang/        英文和繁体中文
├── android/             安卓外壳：连接电脑、保存密钥、通知
├── test/
│   ├── unit/            算得对不对，几秒钟
│   ├── browser/         在真的浏览器里点一遍，约半分钟
│   └── phone/           在安卓模拟器里跑真的 App，几分钟
├── tools/               预览、模拟电脑、翻译、打包、图标、截图、隐私检查
├── docs/
└── .github/             自动测试、发布、反馈表单
```

`web/src` 里，下面的不能用上面的：`logic` 不碰页面，`parts` 不知道有哪些页面。`test/unit/structure.test.js` 会检查。

安卓外壳在 `android/app/src/main/java/app/okmanager/mobile`：

| 文件 | 内容 |
|---|---|
| `MainActivity` | 显示界面，处理返回键、主题、权限 |
| `PcLink`、`Line` | 替界面访问电脑。界面自己不能上网，也看不到密钥 |
| `Store` | 保存已配对的电脑、密钥和设置 |
| `PlanAlarm` | 计划到点时醒来 |
| `RunWatch` | 离开 App 以后，看着正在跑的任务 |
| `WatchAlarm` | 手机把 `RunWatch` 停住时，用闹钟让它继续 |
| `RunCheck` | 每隔一阵看一眼 |
| `Results` | 通知的内容 |

## 开发

只需要 [Node.js](https://nodejs.org/) 22 或更新，不用安装其他依赖：

```powershell
npm start            # 在浏览器里看界面，背后是一台模拟电脑
npm test             # 改完跑一下
```

`npm start` 默认让同一个网络里的手机也能打开。只给自己看时，先设置 `HOST=127.0.0.1`。

### 界面文字

代码里直接写简体中文：`` t`还有 ${n} 个没跑` ``。它同时是另外两种语言的索引。加了新文字以后：

1. 在 `web/src/lang/en.js` 里写上英文。
2. 运行 `npm run i18n`。繁体中文会自动补上，请看一遍；改过的不会被覆盖。

漏翻的、不再用到的，`npm test` 都会指出来。

### 安卓 App

需要 JDK 21 和安卓 SDK（platform 36）。设置好 `JAVA_HOME` 和 `ANDROID_HOME`，或者把 `local.example.json` 复制成 `local.json`，写上它们在哪。`local.json` 不会提交。

```powershell
npm run apk:dev      # dist/ok-mobile-dev.apk
npm run pretend-pc   # 一台按真实约定说话的模拟电脑，配对码 123456。浏览器也能直接打开它
```

要在自己的手机上试开发版，让模拟电脑监听这台电脑的 Tailscale 地址：

```powershell
$env:HOST = "100.x.y.z"; npm run pretend-pc
```

### OK-Manager 新增了项目

App 不用改就能使用新项目，只差图标和说明：

1. 运行 `node tools/icons.js ../ok-manager`，把它的图标加进 `web/icons/projects`。
2. 在 `README.md` 和 `README_en.md` 的「支持的游戏」里各加一格，顺序和 OK-Manager 的 README 一样。漏了的话，`npm test` 会指出来。
3. 电脑游戏还要在 OK-Manager 的 `GameCatalog.cs` 里写上名字和进程，手机才知道它叫什么。

## 测试

| 命令 | 需要 | 检查什么 |
|---|---|---|
| `npm test` | Node.js | 文字、计划、时间、翻译是否完整、颜色对比、结构、隐私、更新日志 |
| `npm run test:browser` | Chrome 或 Edge | 每个页面和弹层：操作、11 种屏幕大小、三种语言 |
| `npm run test:phone` | 安卓 SDK、模拟器 | 通知、计划到点唤醒、深度休眠、被手机冻结或停掉、配对、连不上电脑 |

- 加上环境变量 `SHOTS=1`，后两种会把截图存到各自的 `shots` 文件夹。
- 演示里的时间从现在算起。加上环境变量 `TZ`，例如 `TZ=America/New_York`，可以在一天里的别的时间跑网页测试。
- 提交代码后，GitHub 会自动运行前两种，并构建开发版。

### 手机测试

先装好模拟器和系统镜像：

```powershell
sdkmanager "emulator" "system-images;android-36;default;x86_64"
npm run apk:dev
npm run test:phone
```

每个测试文件自己开一台没有窗口的模拟器，用完就删，不影响你自己的模拟器和手机。`npm run test:phone` 同时开三台，大约需要 10 GB 内存。要测试正式版，先设置 `APK=dist/ok-mobile.apk`。

### 隐私检查

`npm test` 会检查所有要公开的文件：个人文件夹、邮箱、密钥、真实的 Tailscale 地址、这台电脑和用户的名字，还有图片里隐藏的信息。发现了只说在哪一行，不显示内容。

测试和截图里的电脑名、地址都用编造的，例如 `GAMING-PC`、`100.64.0.1`。

## 发布

1. 改 `package.json` 里的 `version`。安卓的版本号由它算出来，不用另外改。
2. 在 `CHANGELOG.zh-CN.md` 和 `CHANGELOG.md` 顶部写上这一版，格式是 `## vX.Y.Z (YYYY-MM-DD)`。在 `README.md` 和 `README_en.md` 的「版本」里改成这一版，`npm test` 会检查；要用更新的电脑端时，也写在那里。
3. 运行三种测试，再运行 `npm run apk:release`。它在这台电脑上签名，做出两个一样的文件：`dist/OK-Mobile-vX.Y.Z.apk` 用来发布，`dist/ok-mobile.apk` 给 OK-Manager 带上。
4. 提交，打标签 `vX.Y.Z` 并推送。GitHub Actions 会再测一遍，标签、版本号和更新日志对不上时会失败。
5. 通过以后，用自己的 GitHub 帐号发布。文件名和标题里都要有版本：

   ```powershell
   node tools/release-notes.js vX.Y.Z dist/notes.md
   gh release create vX.Y.Z dist/OK-Mobile-vX.Y.Z.apk --verify-tag --title "OK-Mobile vX.Y.Z" --notes-file dist/notes.md
   ```

6. 把同一个文件传到百度网盘，不要改文件名。链接变了的话，改 `README.md` 和 `docs/getting-started.md`。

第一次发布前，还要在 GitHub 的仓库设置里打开 Private vulnerability reporting，让别人能私下报告安全漏洞。

### 签名

手机只接受同一签名的更新。**密钥丢了，所有人都要先卸载再安装**，所以要备份；泄露了，别人就能冒充，所以不能放进这个文件夹，也不能上传。

生成密钥，只做一次：

```powershell
keytool -genkeypair -keystore ok-mobile.keystore -alias ok-mobile -keyalg RSA -keysize 4096 -validity 10000 -dname "CN=ok-mobile"
```

然后在 `local.json` 里写上密钥、别名和密码文件的位置。

正式证书的指纹写在[安装和配对](getting-started.md#安装)里，发布前核对一下：`apksigner verify --print-certs dist/ok-mobile.apk`。

只给自己的手机用时，可以把 `local.json` 里的 `key` 写成 `"test"`，用本机的测试签名。这样的安装包不要发布。

## 和 OK-Manager 的关系

电脑端是 OK-Manager 的分支 [HouV001/ok-manager](https://github.com/HouV001/ok-manager) 里的「手机连接」，说明见它的 [docs/phone.md](https://github.com/HouV001/ok-manager/blob/main/docs/phone.md)。手机和电脑之间的约定见 [PROTOCOL.md](PROTOCOL.md)，`npm run pretend-pc` 就是按它说话的模拟电脑。

- OK-Manager 会把 App 和 `web/` 一起带上，供手机下载，也供浏览器直接打开。编译它时，把两个仓库放在同一个文件夹里，它就会取用 `ok-mobile/dist/ok-mobile.apk` 和 `ok-mobile/web`。
- 网页版和 App 用同一份 `web/`。只有 App 能做的事，界面里用 `state.app` 判断；只在电脑提供的网页里才对的，用 `state.here`，或者在 `index.html` 里写 `data-only`。
- **约定只能增加，不能改变**。手机和电脑的版本常常不一样：新字段要能缺少，旧操作要继续能用。
- **不改变接入的项目**。只用它们公开的参数和配置，先看它们的说明再动手。
- 要改 OK-Manager 本身时，请遵循它的[开发者文档](https://github.com/ok-oldking/ok-manager/blob/main/docs/DEVELOPMENT.md)和 PR 模板，并先看看上游有没有人在做。
