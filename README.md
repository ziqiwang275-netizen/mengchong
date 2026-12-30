# 猫咪整理屋 / Cozy Cat Tidy

用营业闯关赚取鱼干，给街角杂货铺添置家具，迎接猫咪，再逐步开放整座庄园。项目使用 **Cocos Creator 3.8.8**，工程版本 **v0.0.5**，以微信小游戏手机竖屏、单手触控为主要设计目标。

**微信小游戏 v0.0.5** · 发包分支 `release/wechatgame`，游戏代码基线 `44c7e6d`。先看[换机接续](PROJECT_HANDOFF.md#换机接续)和[微信小游戏打包与上传](PROJECT_HANDOFF.md#微信小游戏打包与上传)。正式远程资源已部署，正式 AppID、后台配置和 7E 真机验收仍需核实。

## 杂货铺首页历史进度

| 阶段 | 玩家可以体验的内容 |
|---|---|
| 1 | 暖色手绘店面、资源栏、导航、营业按钮和店长奶糖 |
| 2 | 挑选地毯、观看施工、迎接云朵和双猫互动 |
| 3 | 猫爬架、绿植、吊灯与展示架组成满装修场景，四只猫各有落脚点 |
| 4 | 贴贴、拨球、跳跃、打哈欠和蜷睡等专属动作 |
| 5 | 店内光影、家具微动效、触控反馈和首页细节打磨 |
| 6 | 非顺序建造、三款混搭、墙地搭配、自由摆设、撤销及恢复推荐布局，猫咪跟随家具 |
| 7 | 经营目标随进度变化，资源缺口、可领奖分页、可建家具与花圃状态按存档显示 |
| 8 | 猫咪自主探索家具、双猫玩毛线球、心愿达成与好感升级反馈 |
| 9 | 轻点快捷操作、长按拖动、实景试换造型、取消或应用、单件归位 |
| 10 | 装扮庄园、猫咪乐园、活动中心、扭蛋花圃、设置等弹窗统一纸张、图标、分页和状态样式 |
| 11 | 精简引擎模块，按视口加载庄园物件和访客动作，按需加载出餐音乐，完成 Web 对照和微信本地构建 |

杂货铺允许先买任意可建家具。地毯迎来云朵，第 7 关洗护迎来花卷，展示架迎来蓝莓。满装修时首页收起常驻目标卡，下一步可从「装扮庄园」查看。详见[杂货铺首页制作清单](art-source/A5/杂货铺首页/制作清单.md)。

## 游戏规模

- 庄园共有 12 个区域、60 件家具、每件 3 款造型、20 只猫和 12 幕区域开业剧场。各房间可搭配墙纸与地板。
- 60 个精选关卡包括 25 关货架分拣、10 关甜品出餐、12 关空间装箱和 13 关 ASMR 彩蛋。第 61 关起进入无限模式。
- 经营系统包括繁华等级、离线收益、签到、每日挑战、任务、宝箱、星愿扭蛋、花圃和头饰。支持中英文切换，激励广告入口已隐藏。

## BuzzoGame 网站交付 V1

网站首发版为 Beta v0.1.0。`tools/buzzogame.cjs` 在核对来源后、启动 Creator 前，仅将隔离网站工程的 `package.json.version` 设为 `0.1.0`。导出时复核并读取该版本生成 `release.json.gameVersion`。微信构建使用的原工程版本保留为 `0.0.5`。资源目录仍使用运行包 SHA-256 的前 12 位。

在 `release/buzzogame` 的仓库根目录运行 `node tools/resume_web.cjs --buzzogame`。固定构建环境为 Windows、Creator 3.8.8、Node 24.22.3、Python 3.12.14、Creator 自带 TypeScript 5.8.2 和 cwebp 1.4.0。通过当前终端的 `COCOS_CREATOR`、`TYPESCRIPT_PATH`、`PYTHON`、`CWEBP_PATH` 指定已有工具。Windows 的 Creator 自带 cwebp 1.0.2 不符合网站基线，需将 `CWEBP_PATH` 指向已核验的 1.4.0 可执行文件。编码参数为 `-quiet -lossless -exact -m 3`。更换环境或工具后须重新独立构建两次并逐文件复核。

构建只处理 `CozyCatTidy/build/buzzogame-*/` 下的新副本。以命令成功结束时打印的子目录为交付根。干净提交输出到 `delivery/`。有本地修改时输出到 `LOCAL-UNCOMMITTED/`，清单中的 commit 仅指示基线，禁止将该目录作为正式来源交付。提交后须用干净工作区重建，平台独立审核来源及素材许可。

交付根仅含 `release.json`、`files.json` 和 `game-assets/cozy-cat/<version>/`。本地静态服务只指向版本目录，入口为 `index.html`。清单按目录逐层排序、递归，版本取平台整包 SHA-256 前 12 位。每次完整构建，保留旧包，平台按文件摘要核对增量。构建不会上传或发布。

## 运行和检查

仅微信本机模拟器调试时在仓库根目录运行 `node tools/build_wechat.cjs --devtools`，按[微信本机调试](PROJECT_HANDOFF.md#微信本机调试)准备隔离存档和本机资源服务。手机无法直接访问电脑的回环地址。 真机和微信上传包禁止使用该参数。

Web 对照可在仓库根目录运行 `node tools/resume_web.cjs`。需要 Creator 3.8.8、Node.js 18+ 和 Python 3。脚本在独立副本中重建 Web Mobile，通过检查后打印本地试玩地址。使用本次输出的端口，访问 `/newgame` 单窗试玩，轻点开启声音。以下为分步运行方法。

1. 用 Creator 打开 [CozyCatTidy](CozyCatTidy/)，等待资源导入，预览 [Main.scene](CozyCatTidy/assets/scenes/Main.scene)。
2. 按[构建与回归](PROJECT_HANDOFF.md#构建与回归)重建 Web Mobile，在仓库根目录运行 `node tools/preview_ui.cjs`，打开[独立验收页](http://127.0.0.1:18664/)。验收脚本随 Git 同步，构建产物和本地存档需在新机器生成。
3. 在仓库根目录运行以下检查。Node 脚本默认读取 Windows 上 Creator 3.8.8 自带的 TypeScript，其他安装位置可通过 `TYPESCRIPT_PATH` 指向该模块目录。

```powershell
node tools/regression_economy.cjs
node tools/regression_furniture_reload.cjs
node tools/regression_language.cjs
node tools/regression_m3.cjs
node tools/regression_p0_batch1.cjs
node tools/regression_p0_batch2.cjs
node tools/regression_p0_batch3.cjs
python tools/stress_test_v7.py
```

## 后续路线

在 Android 和 iOS 上实测启动、分包加载、触控、音频、前后台恢复和流畅度，包含低性能设备。保留可复现记录。

- [项目交接与后续路线](PROJECT_HANDOFF.md)收录代码索引、构建步骤、性能采样和待验清单。
- [微信小游戏手机端适配规范](art-source/美术规范与替换顺序.md#微信小游戏手机端适配规范)列出安全区、触控与验收标准。
- [游戏策划案](游戏策划案_猫咪整理屋.md)记录设计意图。实际关卡、资源与解锁条件见 [GameConfig.ts](CozyCatTidy/assets/scripts/core/GameConfig.ts) 和 [SaveManager.ts](CozyCatTidy/assets/scripts/core/SaveManager.ts)。
