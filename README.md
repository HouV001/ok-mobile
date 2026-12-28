<div align="center">

<img src="docs/images/cover.png" width="820" alt="OK-Mobile 的运行、游戏、计划和记录页面">

# OK脚本手机助理（OK-Mobile）

**用手机控制电脑上的游戏日常：开始、看进度、关游戏、安排计划。**

[**下载最新版**](https://github.com/HouV001/ok-mobile/releases/latest) · [更新日志](CHANGELOG.zh-CN.md) · [反馈问题](https://github.com/HouV001/ok-mobile/issues) · [使用说明](docs/usage.md)

国内下载（百度网盘）：[手机端 App v0.6.2（提取码 cpd7）](https://pan.baidu.com/s/1b8K3uH8TMMAOydoy7HjMzw?pwd=cpd7) · [手机端 Tailscale v1.106.7（提取码 bpfv）](https://pan.baidu.com/s/1CJlzy-RD8lff5mmKl4VLrg?pwd=bpfv) · [电脑端 Tailscale v1.106.6（提取码 tkp8）](https://pan.baidu.com/s/15QW6enbbnGnqAZD8VDcnXA?pwd=tkp8)

**简体中文** | [English](README_en.md)

</div>

OK脚本手机助理（OK-Mobile）是 [OK脚本管家（OK-Manager）](https://github.com/ok-oldking/ok-manager) 的手机端，由个人维护，不是 OK-Manager 的官方项目。脚本都在电脑上运行，手机只负责看和点。

## 它能帮你做什么

- **不在电脑前也能清日常**：选好手动队列或计划，点一下就开始，也可以只跑一个任务。
- **跑到哪了一看便知**：进度、运行画面、失败原因，还有最近 7 天的记录。
- **游戏随时能关**：看哪些游戏开着，单独关或全部关。只停任务时，游戏留着给你接着玩。
- **在手机上安排计划**：每个计划有自己的时间、星期和任务。同一个游戏的几个任务连着跑，中间不重启游戏。
- **开始和跑完都通知**：App 没打开也会提醒，不经过任何推送服务。很多手机要先打开几个开关，App 会带你去。
- **几台电脑都能管**：一部手机可以连几台电脑，随时切换。界面有浅色和深色。
- **不装 App 也能用**：iPhone、平板和别的电脑，用浏览器打开电脑的网址就行。只是网页关掉以后，不会再通知你。

## 支持的游戏

和 OK-Manager 一样，下面的项目都能用。在「游戏」页点「添加其他项目」，电脑就会下载并安装它。

| | 游戏 | 项目 | | 游戏 | 项目 |
|:-:|---|---|:-:|---|---|
| <img src="web/icons/projects/okww.webp" width="40" alt=""> | 鸣潮 | [OK-WW](https://github.com/ok-oldking/ok-wuthering-waves) | <img src="web/icons/projects/bettergi.webp" width="40" alt=""> | 原神 | [BetterGI](https://github.com/babalae/better-genshin-impact) |
| <img src="web/icons/projects/m7a.webp" width="40" alt=""> | 崩坏：星穹铁道 | [三月七小助手](https://github.com/moesnow/March7thAssistant) | <img src="web/icons/projects/zzz-od.webp" width="40" alt=""> | 绝区零 | [绝区零一条龙](https://github.com/OneDragon-Anything/ZenlessZoneZero-OneDragon) |
| <img src="web/icons/projects/maa.webp" width="40" alt=""> | 明日方舟 | [MAA](https://github.com/MaaAssistantArknights/MaaAssistantArknights) | <img src="web/icons/projects/m9a.webp" width="40" alt=""> | 重返未来：1999 | [M9A](https://github.com/MAA1999/M9A) |
| <img src="web/icons/projects/nkas.webp" width="40" alt=""> | 胜利女神：NIKKE | [NKAS](https://github.com/megumiss/NIKKEAutoScript) | <img src="web/icons/projects/aalc.webp" width="40" alt=""> | 边狱公司 | [AALC](https://github.com/KIYI671/AhabAssistantLimbusCompany) |
| <img src="web/icons/projects/baah.webp" width="40" alt=""> | 蔚蓝档案 | [BAAH](https://github.com/sanmusen214/BAAH) | <img src="web/icons/projects/alas.webp" width="40" alt=""> | 碧蓝航线 | [ALAS](https://github.com/LmeSzinc/AzurLaneAutoScript) |
| <img src="web/icons/projects/ok-end-field.webp" width="40" alt=""> | 明日方舟：终末地 | [OK-EndField](https://github.com/AliceJump/ok-end-field) | <img src="web/icons/projects/maaend.webp" width="40" alt=""> | 明日方舟：终末地 | [MaaEnd](https://maaend.com/) |
| <img src="web/icons/projects/ok-nte.webp" width="40" alt=""> | 异环 | [OK-NTE](https://github.com/BnanZ0/ok-nte) | <img src="web/icons/projects/ok-duet-night-abyss.webp" width="40" alt=""> | 二重螺旋 | [OK-DNA](https://github.com/BnanZ0/ok-duet-night-abyss) |
| <img src="web/icons/projects/ok-gf2.webp" width="40" alt=""> | 少女前线2：追放 | [OK-GF2](https://github.com/ok-oldking/ok-gf2) | <img src="web/icons/projects/ok-ap.webp" width="40" alt=""> | 蓝色星原：旅谣 | [OK-AP](https://github.com/longer-sausage/ok-ap) |
| <img src="web/icons/projects/azurpilot.webp" width="40" alt=""> | 碧蓝航线 | [AzurPilot](https://github.com/wess09/AzurPilot) | <img src="web/icons/projects/maanikki.webp" width="40" alt=""> | 无限暖暖 | [MaaNikki](https://maanikki.cn/) |
| <img src="web/icons/projects/ok-bd2.webp" width="40" alt=""> | 棕色尘埃2 | [OK-BD2](https://github.com/GodRaymond233/ok-bd2) | <img src="web/icons/projects/ok-kes.webp" width="40" alt=""> | 卡厄思梦境 | [OK-KES](https://github.com/baoxin1100/ok-kes) |
| <img src="web/icons/projects/ok-star-resonance.webp" width="40" alt=""> | 星痕共鸣 | [OK-Star-Resonance](https://github.com/Sanheiii/ok-star-resonance) | <img src="web/icons/projects/ok-onmyoji.webp" width="40" alt=""> | 阴阳师 | [OK-Onmyoji](https://github.com/YunLiuZ/ok-Onmyoji) |
| <img src="web/icons/projects/whimbox.webp" width="40" alt=""> | 无限暖暖 | [奇想盒](https://nikkigallery.vip/whimbox/) | <img src="web/icons/projects/maa-punish.webp" width="40" alt=""> | 战双帕弥什 | [MAA_Punish](https://github.com/overflow65537/MAA_Punish) |
| <img src="web/icons/projects/maapetit.webp" width="40" alt=""> | 星布谷地 | [MaaPetit](https://github.com/architect9331/MaaPetit) | <img src="web/icons/projects/maafgo.webp" width="40" alt=""> | 命运-冠位指定 | [MaaFgo](https://github.com/xlxyvergil/MaaFgo) |
| <img src="web/icons/projects/maa-bbb.webp" width="40" alt=""> | 崩坏3 | [Maa_bbb](https://github.com/miaojiuqing/Maa_bbb) | <img src="web/icons/projects/mra.webp" width="40" alt=""> | 战舰少女R | [MRA](https://github.com/Saratoga-Official/MRA) |
| <img src="web/icons/projects/maa-auto-naruto.webp" width="40" alt=""> | 火影忍者手游 | [MaaAutoNaruto](https://github.com/duorua/narutomobile) | <img src="web/icons/projects/ok-sp.webp" width="40" alt=""> | 白银之城 | [ok-sp（Els00Qan）](https://github.com/Els00Qan/ok-sp) |
| <img src="web/icons/projects/ok-sp-xicheng-z.webp" width="40" alt=""> | 白银之城 | [ok-sp（Xicheng-Z）](https://github.com/Xicheng-Z/ok-sp) | <img src="web/icons/projects/ok-spa.webp" width="40" alt=""> | 白银之城 | [ok-spa（yiboTvT）](https://github.com/yiboTvT/ok-spa) |
| ➕ | 任意游戏 | [自定义脚本](https://github.com/ok-oldking/ok-manager/blob/main/docs/getting-started.md#添加自定义脚本) |  | |  |

| 手机上能做的 | 哪些项目 |
|---|---|
| 安装、更新、运行、停止、看进度和记录、排进队列和计划 | 全部 |
| 选择跑哪个任务 | OK 系列、BetterGI、三月七小助手；MaaEnd、M9A、MaaNikki、MaaPetit、MaaFgo、MRA、MaaAutoNaruto 可以选择在电脑上建好的实例 |
| 修改任务设置 | OK 系列、BetterGI |
| 看游戏开没开、关闭游戏 | 直接在电脑上运行的游戏，模拟器和云游戏除外 |

很多项目第一次使用前，要先在电脑上打开它的界面完成设置。模拟器也要在电脑上选好。自定义脚本在电脑上添加，之后手机上同样能运行、停止、排进队列和计划。

## 下载与安装

| 需要 | 说明 |
|---|---|
| 手机 | 安卓 8.0 或更新可以装 App；iPhone、平板和别的电脑用浏览器 |
| Windows 电脑 | 装有[带「手机连接」的 OK-Manager](https://github.com/HouV001/ok-manager/releases/latest) |
| [Tailscale](https://tailscale.com/download) | 手机和电脑都装，登录同一个帐号，个人使用免费 |

> 官方版 OK-Manager 目前没有「手机连接」，请[下载带手机连接的版本](https://github.com/HouV001/ok-manager/releases/latest)。它是官方版的[分支](https://github.com/HouV001/ok-manager)，没有代码签名，安装前请看[说明](https://github.com/HouV001/ok-manager/blob/main/docs/phone.md#安装)。还没有电脑端时，App 里可以点「先看看演示」，里面是一台模拟电脑。

**版本**：手机端现在是 v0.7.0，需要电脑端 v0.1.66-phone.1 或更新；用浏览器打开时，要 v0.1.66-phone.3 或更新。两边各有自己的版本号，都写在下载的文件名里；电脑端的前半是它所基于的官方版本。装好以后，在 App 的「设置」页能看到两边各是哪一版。

1. **Tailscale**：手机和电脑都装上，登录同一个帐号。第一次用请看[下面的说明](#tailscale-怎么用)。
2. **电脑**：打开 OK-Manager，在「设置」里打开「手机连接」。第一次打开会直接显示地址、网址和配对码。
3. **安卓手机**：装上 App。从 GitHub 的[下载页面](https://github.com/HouV001/ok-mobile/releases/latest)下载，国内可以用[百度网盘（提取码 cpd7）](https://pan.baidu.com/s/1b8K3uH8TMMAOydoy7HjMzw?pwd=cpd7)。
   打开 App，点「连接电脑」，填上地址和 6 位配对码。只需要做一次。
4. **不装 App**：用浏览器打开电脑上显示的网址，填上配对码。iPhone、平板和别的电脑都可以，每个浏览器只要填一次。

详细步骤见[安装和配对](docs/getting-started.md)。

### Tailscale 怎么用

[Tailscale](https://tailscale.com/) 把你的手机和电脑连成一个只有你能用的私人网络。在外面也能连上家里的电脑，不用公网 IP，也不用设置路由器。个人非商业使用免费。

1. **电脑**：从[官方下载页](https://tailscale.com/download/windows)下载并安装，国内也可以用[百度网盘（v1.106.6，提取码 tkp8）](https://pan.baidu.com/s/15QW6enbbnGnqAZD8VDcnXA?pwd=tkp8)。右键点任务栏右下角的 Tailscale 图标，选「Log in」，在浏览器里登录。
2. **手机**：从[官方下载页](https://tailscale.com/download/android)安装；没有 Google Play 时，下载[官方 APK](https://pkgs.tailscale.com/stable/#android)，国内也可以用[百度网盘（v1.106.7，提取码 bpfv）](https://pan.baidu.com/s/1CJlzy-RD8lff5mmKl4VLrg?pwd=bpfv)。打开后点「Get Started」，同意添加 VPN，再登录和电脑**同一个帐号**。
3. **看看连上没有**：手机上 Tailscale 的设备列表里有这台电脑，就连上了。它的地址以 `100.` 开头，也就是 OK-Manager「手机连接」里显示的那个。
4. 以后两边都让 Tailscale 开着就行。

要注意：

- 安卓同一时间只能开一个 VPN。打开别的代理软件时，Tailscale 会断开。
- 登录默认 180 天过期，过期就连不上，重新登录一次就好。不想过期的话，在[管理页面](https://login.tailscale.com/admin/machines)打开那台电脑右边的菜单，选「Disable key expiry」。
- 有的手机会在后台停掉 Tailscale，通知就会晚到。请和 OK-Mobile 一样允许它在后台运行，见[常见问题](docs/faq.md#通知)。

官方说明（英文）：[Windows](https://tailscale.com/docs/install/windows) · [安卓](https://tailscale.com/docs/install/android)

## 快速上手

1. 在「**运行**」页选「手动队列」，点「**开始队列**」。
2. 想只跑一个任务，点它右边的播放按钮；点任务本身，可以换任务或改设置。
3. 想每天自动运行，到「**计划**」页点「新建计划」，选好时间和任务。
4. 想关游戏，到「**游戏**」页点「关闭游戏」。

## 文档

| 页面 | 内容 |
|---|---|
| [安装和配对](docs/getting-started.md) | 需要什么、安装、配对、第一次运行前要注意的 |
| [使用说明](docs/usage.md) | 每个页面、队列和计划、停止任务和关闭游戏、通知、几台电脑 |
| [常见问题](docs/faq.md) | 连不上电脑、收不到通知、画面是黑的 |
| [开发者文档](docs/DEVELOPMENT.md) | 结构、开发、测试、发布 |
| [和电脑的约定](docs/PROTOCOL.md) | 手机和电脑之间传什么、怎么保证安全 |

## 常见问题

<details>
<summary><b>连不上电脑？</b></summary>

依次检查：

1. 电脑开着，没有睡眠；OK-Manager 在运行，「设置 → 手机连接」是打开的。
2. 手机和电脑上的 Tailscale 都开着，登录的是同一个帐号。
3. 手机上没有开别的代理软件。安卓同一时间只能开一个 VPN。

</details>

<details>
<summary><b>收不到通知？</b></summary>

在 App 的「设置」页点「检查通知」。它会发一条试试，再带你去打开手机上的几个开关：悬浮通知、后台运行、自启动。很多手机默认关着它们，通知就不会弹出来，或者晚到。各个开关在哪里，见[常见问题](docs/faq.md#通知)。

</details>

<details>
<summary><b>跑完以后会关游戏吗？</b></summary>

从「运行」和「计划」启动的，跑完自动关；从「游戏」页启动的不关。详见[跑完以后关不关游戏](docs/usage.md#跑完以后关不关游戏)。

</details>

更多问题见[常见问题](docs/faq.md)。

## 反馈与参与

遇到问题或有建议，欢迎[提交 Issue](https://github.com/HouV001/ok-mobile/issues)，请先遮住电脑名、地址和游戏帐号等个人信息。某个脚本自身的问题，请到那个项目的页面反馈；OK-Manager 本身的问题，请到 [OK-Manager](https://github.com/ok-oldking/ok-manager/issues) 反馈。安全漏洞请[私下告诉维护者](.github/SECURITY.md)，不要公开提交。

想参与开发？请看[开发者文档](docs/DEVELOPMENT.md)。

## 隐私政策 (Privacy policy)

本程序不会收集或上传任何个人数据或使用统计。App 只和你自己配对的电脑通信，流量由 Tailscale 加密，不连接其他服务器。配对密钥只存在手机上，不参与备份；电脑上只保存它的哈希值。

This program does not collect or upload any personal data or usage statistics. The app only talks to the PCs you have paired yourself, over connections encrypted by Tailscale, and to no other server. The keys stay on the phone and are left out of backups; the PC only keeps their hashes.

## 免责声明

本软件开源、免费，仅供个人学习与交流使用。它只是用手机操作 OK-Manager，不读取也不修改任何游戏文件或数据。它启动的脚本由各自的项目提供。使用第三方脚本可能违反游戏的服务条款，并导致帐号受到处罚，请自行判断和承担风险。

## 许可证 (License)

[GNU Affero General Public License v3.0](LICENSE)

App 图标由 [OK-Manager](https://github.com/ok-oldking/ok-manager) 的图标改色而来。`web/icons/projects` 里的图标来自 OK-Manager，属于各自的项目。游戏名称属于各自的权利人。
