# 猫咪整理屋 / Cozy Cat Tidy

用营业闯关赚取鱼干，给街角杂货铺添置家具，迎接猫咪，再逐步开放整座庄园。项目使用 **Cocos Creator 3.8.8**，工程版本 **v0.0.5**，以微信小游戏手机竖屏、单手触控为主要设计目标。

**2026-12-24 公司交接** · 微信发包分支 `release/wechatgame`，代码基线 `7d683b8`。新混音与四批手感优化已完成，继续 **7E 真机验收**。Android 下载失败原因待查，iOS 和低性能设备待测，暂不进入 7F。先读[本轮改动与复测](PROJECT_HANDOFF.md#本轮改动与复测)、[换机接续](PROJECT_HANDOFF.md#换机接续)、[公司 Mac 环境](PROJECT_HANDOFF.md#公司-mac-环境)及[公司接续提示词](PROJECT_HANDOFF.md#公司接续提示词)。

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

## 运行和检查

微信验收在仓库根目录运行 `node tools/build_wechat.cjs --devtools`，按[微信本机调试](PROJECT_HANDOFF.md#微信本机调试)准备隔离存档和本机资源服务。手机无法直接访问电脑的回环地址。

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
