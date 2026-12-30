# 猫咪整理屋 · 项目交接

更新于 2026-12-28。版本 **v0.0.5**，引擎 **Cocos Creator 3.8.8**，目标平台为微信小游戏手机竖屏。下文路径相对仓库根目录，工程入口为 [Main.scene](CozyCatTidy/assets/scenes/Main.scene)。

## 接手时先看

**当前任务为微信小游戏打包、上传开发版本及 7E 真机验收。** 使用 `release/wechatgame`，游戏代码基线 [44c7e6d](https://github.com/ziqiwang275-netizen/mengchong/commit/44c7e6dfaab8b923a7ff6fe24a8749e7654bcc8d)。先按[换机接续](#换机接续)同步，再按[微信小游戏打包与上传](#微信小游戏打包与上传)操作。未提审、未发布。

| 阶段 | 已确认的结果 |
|---|---|
| 7B-1、7B-2 | 已验收。原画归档与无损压缩见 `54610e5`。分包构建在隔离目录生成资源索引，合并同包请求，关卡资源失败时返回首页。保留双语、无广告和设置图标更新。 |
| 7C | 已验收。微信开发者工具中检查过四大玩法、短屏裁切、全景和触控、前后台恢复。短屏近景不再露出或提前加载相邻房间。 |
| 7D | 已验收。模拟器验证首次播放、独立开关、纯 ASMR、前后台和四大玩法音效。配乐加载失败后，当前曲目延迟 1.25 秒重试一次。115 个音频文件与源件一致。 |
| 7E | **未通过完整验收。** Android 曾通过 Wi-Fi 扫码连接，微信 8.0.81，基础库 3.18.3。工具记录了分包成功事件，也出现多次文件下载失败。17:56:31 调试会话结束。没有足够证据判断结束原因或失败文件，尚未确认发生闪退。iOS 与低性能设备待测。 |

**v0.0.5 正式地址构建记录**。Mac 通过 7 组 Node 回归、Python v7 压测、TypeScript 和 846 个原文件校验。微信主包 3.176 MiB，6 个分包 6.848 MiB，本地合计 10.023 MiB，微信实际包体以开发者工具检测为准。部分音乐、装箱、出餐、ASMR 和庄园环境音已改为远程加载并预加载。

**远程资源**。正式桶 `cozy-cat-tidy-prod` 的 `v0.0.5-xjk3sq/remote/` 已部署 22 组、803 个文件，共 68.754 MiB。旧测试桶已删除，删除后通过正式 HTTPS 地址逐文件复核，803 个文件均与 Mac 构建一致。手机端仍需实测，下载失败时记录脱敏路径、错误码、时间和触发步骤，区分主包、本地分包和远程组。

### 本轮改动与复测

音乐调高了六首配乐的播放增益，调整了音效、切曲淡入淡出和消除、结算时的音乐压低幅度。未换音源。复听首页、普通关、连续消除、甜品出餐和纯 ASMR，另测前后台恢复。听感以手机实测和用户反馈为准。

| 批次 | 推荐复测 | 预期 |
|---|---|---|
| 一 · 装箱 | 第 28 关抓住四格长件左端连续右移，再抓右端左移 | 抓取位置保持，回原格不报移动成功、不改变撤回顺序 |
| 二 · 货架 | 第 14 关在第三、四层间拖动，再试点选放下 | 悬浮商品、空位高亮和落层一致，靠近空位有轻微吸附 |
| 三 · 防误触 | 第 28 关轻点蜡烛或长件，再测试超时、换件、改为拖动。第 14 关点选后等传送带换位 | 箱内第一次轻点只提示，1.6 秒内再点同一件才取出。托盘单点旋转。选中框跟随顶层商品，固定层选择保留 |
| 四 · ASMR | 第 3、7、11、15、21、25、30 关 | 双向拆封、梳毛、擦拭、挤花断笔、温泉水纹、花房培土和右侧工具跟手。轻点及自由滑动仍有效 |

**已验证范围**。Windows 从 Git 暂存内容导出独立副本，7 组 Node 回归和 Python v7 压力测试通过。核对了 6 首 MP3、109 段 WAV、CozyRound 字体和资源元数据。两份构建中的本轮修改源码均与暂存内容一致。分批在 393 × 852 竖屏 Web 预览中抽测过上述操作，第 6 关也抽测过误点保留食材和连续出餐。新版微信包已构建，尚未在公司 Mac、微信模拟器和 Android、iOS 上完整复验。之前的 7C、7D 验收结论对应当时的版本。

## 换机接续

1. 核对 [仓库](https://github.com/ziqiwang275-netizen/mengchong) 与当前路径。可能存在外层旧工程和内层 `cat`。在实际 Git 根目录运行 `git rev-parse --show-toplevel`、`git remote -v`、`git status -sb`、`git branch -vv`。保护已有修改和本地提交，遇分叉或不确定的工作区先停下核对，不覆盖、不重置、不强推。
2. 没有仓库时克隆到空闲目录，执行 `git clone --branch release/wechatgame https://github.com/ziqiwang275-netizen/mengchong.git cat`。已有仓库执行 `git fetch origin`。确认安全后，有本地分支用 `git switch release/wechatgame`，只有远端分支用 `git switch --track origin/release/wechatgame`。在目标分支执行 `git pull --ff-only origin release/wechatgame`。不要把发包分支拉入 `mengchong`。
3. `git merge-base --is-ancestor 44c7e6d HEAD` 应返回 0。用 `git log -4 --oneline` 和 `git rev-list --left-right --count HEAD...origin/release/wechatgame` 核对，完全一致时为 `0 0`。旧的 `mengchong` 分支不要用来继续开发。
4. 核对 Cocos Creator 3.8.8、Node.js 18+、Python 3 和微信开发者工具。以实际安装路径为准。在新机器重建，不复制构建、缓存、账号、AppID、二维码、存档、局域网地址或临时诊断脚本。

### 微信小游戏打包与上传

在仓库根目录执行。先确认微信开发者工具已登录正确的小游戏账号，有上传权限，后台 `downloadFile` 合法域名包含 `https://cat-assets.buzzogame.com`。缺少权限时可先完成本地构建，上传前必须核实账号。Creator 路径不同可设置 `COCOS_CREATOR`，使用其内置 TypeScript。

macOS 终端

```bash
export WECHAT_ASSET_SERVER='https://cat-assets.buzzogame.com/v0.0.5-xjk3sq/'
node tools/build_wechat.cjs
```

Windows PowerShell

```powershell
$env:WECHAT_ASSET_SERVER = 'https://cat-assets.buzzogame.com/v0.0.5-xjk3sq/'
node tools/build_wechat.cjs
```

1. 不加 `--devtools` 或 `--web`。以本次日志“完成”后的 `CozyCatTidy/build/split-wx-*/CozyCatTidy/build/wechatgame` 为导入目录。不要导入源码、历史试玩副本或“资源目录”。
2. 核对 `src/settings.json` 的 `assets.server` 与上面的地址完全一致，末尾保留斜杠，不追加 `remote/`。检查 6 个分包和 22 组远程配置。按“资源目录”下的相对路径，将本次 803 个文件与正式地址下的 `remote/` 逐个比对。遇到差异先停下核查，不覆盖 R2。
3. 构建脚本默认写入 `touristappid`。只在本次生成的 `project.config.json` 中将 `appid` 换成已核实的小游戏正式 AppID，保留 `setting.urlCheck: true`。按小游戏导入，确认开发者工具没有跳过域名校验。不要提交账号信息、构建产物或密钥。
4. 编译、预览并核对实际包体，检查启动、首页、首关及远程资源加载。遇到阻塞先报告。获授权后上传微信开发版本，版本号 `0.0.5`，在后台版本管理读回版本号、描述和上传时间。已有同一构建时先核实，避免重复上传。上传开发版本不包含提交审核或发布。
5. 按下文“7E 复测顺序”记录真机结果。后台资质、备案、隐私配置及审核材料待负责人核实。

### 公司 Mac 环境

以下回环地址和 `--devtools` 仅用于本机模拟器。打包上传跳过本节及“微信本机调试”。

在仓库根目录执行，变量仅对当前终端生效。若 Creator 位于其他目录，先按实际路径调整首行。先用 `lsof -nP -iTCP:18672 -sTCP:LISTEN` 核对端口，已占用时改用其他空闲端口并修改下方回环地址。下列命令在隔离副本中构建，保留原工程和历史调试目录。

```bash
export COCOS_CREATOR="/Applications/Cocos/Creator/3.8.8/CocosCreator.app/Contents/MacOS/CocosCreator"
export TYPESCRIPT_PATH="$(dirname "$COCOS_CREATOR")/../Resources/app.asar.unpacked/node_modules/typescript"
export PYTHON="$(command -v python3)"
export WECHAT_ASSET_SERVER="http://127.0.0.1:18672/"
(
  set -e
  test -x "$COCOS_CREATOR" && test -f "$TYPESCRIPT_PATH/bin/tsc" || exit 1
  node -e 'console.log(process.version); if (parseInt(process.versions.node) < 18) process.exit(1)'
  "$PYTHON" -c 'import sys; print(sys.version); assert sys.version_info.major == 3'
  for testfile in tools/regression*.cjs; do node "$testfile"; done
  "$PYTHON" tools/stress_test_v7.py
  node tools/build_wechat.cjs --devtools
)
```

构建成功后，把下方 `WORK` 改为本次日志中「隔离构建」的目录，再运行。复制出的 `CozyCatTidy7E` 使用独立存档和语言键。服务只提供此次构建的远程资源，按 Ctrl+C 停止。

```bash
export WORK="CozyCatTidy/build/split-wx-本次后缀"
"$PYTHON" - <<'PY'
import json, os, pathlib, shutil, sys
from urllib.parse import urlsplit
work = pathlib.Path(os.environ["WORK"]).resolve(strict=True)
game = work / "CozyCatTidy/build/wechatgame"
play, site = work / "CozyCatTidy7E", work / "loopback"
cfg = json.loads((game / "src/settings.json").read_text(encoding="utf-8"))["assets"]
url = urlsplit(cfg["server"])
if (cfg["server"].rstrip("/") != os.environ["WECHAT_ASSET_SERVER"].rstrip("/")
        or url.scheme != "http" or url.hostname != "127.0.0.1" or not url.port):
    raise SystemExit("请核对本次构建的回环地址与端口")
if play.exists() or site.exists():
    raise SystemExit("保留已有副本，请使用新构建目录")
groups = cfg["remoteBundles"]
if len(groups) != 22 or not all((work / "remote" / g / "config.json").is_file() for g in groups):
    raise SystemExit("请检查 22 组资源清单")
entry = pathlib.Path("assets/main/index.js")
code = (game / entry).read_text(encoding="utf-8")
for old, new in [("cozy_cat_tidy_save_v3", "cozy_cat_tidy_7e_review_v3"),
                 ("cozy_cat_tidy_language", "cozy_cat_tidy_7e_language")]:
    if old not in code:
        raise SystemExit("请核对存档键")
    code = code.replace(old, new)
shutil.copytree(game, play)
(play / entry).write_text(code, encoding="utf-8")
shutil.copytree(work / "remote", site / "remote")
print("微信开发者工具导入", play, flush=True)
os.chdir(site)
os.execl(sys.executable, sys.executable, "-m", "http.server", str(url.port), "--bind", "127.0.0.1")
PY
```

在微信开发者工具中选择小游戏，导入打印的副本路径并选测试号。用本次端口检查 22 组清单可读，先在模拟器复验改动，再准备真机调试。仅本机试玩副本关闭域名校验。以下 Windows 步骤可跳过。

### 微信本机调试

在仓库根目录运行 `node tools/build_wechat.cjs --devtools`。默认资源地址为 `http://127.0.0.1:18672/`。先确认端口空闲，若已占用，在本次终端设置 `WECHAT_ASSET_SERVER` 为另一个空闲的本机回环地址，并用同一端口启动资源服务。不要停止其他项目。构建脚本仅生成和校验文件，服务需单独启动。

以下 PowerShell 示例将本次输出复制成独立试玩工程，只替换副本内的存档和语言键。把第一行改成本次终端打印的「隔离构建」目录。示例单独复制 `remote`，让静态服务只能访问该目录下的资源。保留原构建供对比。

```powershell
$work = (Resolve-Path './CozyCatTidy/build/split-wx-本次后缀').Path
$port = 18672
$game = Join-Path $work 'CozyCatTidy/build/wechatgame'
$play = Join-Path $work 'CozyCatTidy7E'
$site = Join-Path $work 'loopback'
if ((Test-Path $play) -or (Test-Path $site)) { throw 'Use a fresh build directory' }
$server = (Get-Content -Raw (Join-Path $game 'src/settings.json') | ConvertFrom-Json).assets.server
if ($server.TrimEnd('/') -ne "http://127.0.0.1:$port") { throw 'Check WECHAT_ASSET_SERVER and port' }
Copy-Item -LiteralPath $game -Destination $play -Recurse -ErrorAction Stop
$main = Join-Path $play 'assets/main/index.js'
$js = [IO.File]::ReadAllText($main)
if (!$js.Contains('cozy_cat_tidy_save_v3') -or !$js.Contains('cozy_cat_tidy_language')) { throw 'Check storage keys' }
$js = $js.Replace('cozy_cat_tidy_save_v3','cozy_cat_tidy_7e_review_v3').Replace('cozy_cat_tidy_language','cozy_cat_tidy_7e_language')
[IO.File]::WriteAllText($main, $js, [Text.UTF8Encoding]::new($false))
New-Item -ItemType Directory -Path $site -ErrorAction Stop | Out-Null
Copy-Item -LiteralPath (Join-Path $work 'remote') -Destination (Join-Path $site 'remote') -Recurse -ErrorAction Stop
Write-Host $play
python -m http.server $port --bind 127.0.0.1 --directory $site
```

保持服务运行，核对 `/remote/games/config.json` 等 22 组清单。在微信开发者工具中以小游戏导入 `$play`，选择适用的测试身份。确认没有导入上次目录。仅本机调试副本关闭域名校验。二维码和连接都需重新建立。首次安装与旧档复测分开，保留既有存档。真机调试和预览包只用于本轮验收，不上传发行版、不提交审核。

**7E 复测顺序**

先记录机型、系统、微信及基础库、可用窗口。新档测冷启动、杂货铺、首关、音乐及音效开关、拖拽、前后台和重启读档。连接中断前及时保留失败路径、分包结果和时序。完整资源可达后复测全景、20 猫、长按与双指切换以及第 6、7、14、15、28、30 关。分别记录首屏时间、帧率、长帧、内存、音频与主观流畅度。区分调试通信延迟和游戏帧耗时。临时测量脚本只在公司机忽略目录中准备过，未装入已扫码的包，未取得有效实测性能样本。

如需 Web 对照，在根目录运行 `node tools/resume_web.cjs`，使用本次打印的地址加 `/newgame` 单窗有声试玩，点击游戏解锁声音。设置页为 `/settings`，加 `?compare=1` 做双语对照，仅中文窗有声。指定关卡用 `/index.html?level=30&style=0&audio=0`，替换关卡号即可。需要复测分包版时运行 `node tools/build_wechat.cjs --web`，再执行 `node tools/preview_ui.cjs "本次输出的 web-mobile 绝对路径"`。Web 结果单独记录。

### v0.0.5 重点

- 首页通过 `ShopHomeView.buildRoomEdges` 和 `buildHUD` 延伸房间画面，合并资源栏，居中招牌，移除营业按钮背板和底部导航厚框。检查长屏地毯和毛线球、深色房间文字对比、全景往返与自选地板衔接。
- `gameplay/ManorFloor.ts` 处理家具与猫咪的空间关系，保留旧档、自由摆放、互动和绕行。12 区、60 件家具、180 款造型已调比例。环境动效见 `ui/RoomAmbience.ts`，重点按钮引导见 `ui/ActionGuide.ts`。
- 四大玩法已加强退出保护和操作反馈，保留首件地毯选款，调整经营目标、免费家具提示、好感图鉴、奖励和弹窗。选关按进度开放，已通关可重玩，保留历史进度与无限模式。装箱合并图块、封箱反馈和无限货架场景已更新。
- 本次混音仅调整 `core/AudioManager.ts`，保留当前 115 个音频文件，避免用早期 Poto 导出覆盖现有文件。

### 历史参考 · 宝箱与界面更新

- 首页的资源、入口、猫咪心愿、家具互动和庄园全景，以及装扮、猫咪乐园、活动中心、设置和指南，统一了奶油原木手绘风格。关卡木牌、提示、工具栏、营业祝福、四大玩法及通关、失败、复活弹窗均有调整。共用结算界面见 `assets/scripts/ui/LevelResult.ts`。
- [A8 原画](art-source/A8/)包含扭蛋花园和里程碑宝箱两张图集。运行时使用 `textures/garden/wish_*` 和 `textures/milestones/` 各 12 张 PNG 及其 .meta。保留原有音频、字体和共享图标。
- 庄园任务按累计进度一次领取。12 档宝箱按实际家具件数开放，依次为 4、9、14、19、23、28、31、34、37、41、45、60。旧存档 ID 中的数字不等于门槛。任务和宝箱共用限时到账反馈，切页或连续领取时检查数量、红点、奖励防重和最后一档长文案。
- 公司 Mac 已完成两种竖屏 Web 抽测，覆盖连续开箱、最后一档、翻页、重复点击、任务、花园和扭蛋。自动回归与本机预览不代表用户已验收。Creator 日志有时记录打包子进程 SIGTERM，需同时核对构建结束标记、实际产物和浏览器运行情况。下一步先复核最新版 UI 和听感，按用户反馈继续迭代。

### 新配乐与拟音

正式资源位于 `CozyCatTidy/assets/resources/audio/`。v0.0.5 的 6 首 MP3 和 109 段 WAV 共 13,198,068 字节，均附带导入元数据。两个旧 BGM 已由 MP3 接替，保留原资源键。原始作品、版本历史、生成模型和候选试听文件仍在制作机。后续重制应先核对《猫咪整理屋》独立 Poto 项目和现有任务，避免覆盖原作或重复生成。

| 资源键 | 触发场景 |
|---|---|
| `bgm_cozy` | 杂货铺等普通房间 |
| `scene_stars` | 星空露台、魔法书屋、音乐琴房、观星阁楼，平移时短暂停留不切曲 |
| `scene_tidy` | 普通货架分拣、空间装箱 |
| `bgm_rush` | 甜品出餐、每日挑战货架 |
| `scene_nap` | 六类 ASMR 玩法 |
| `scene_home` | 猫咪入住，播放一次后回到房间音乐 |

### 历史参考 · 早期交接验证

Windows 本机从 Git 暂存内容导出独立副本，运行 `node tools/resume_web.cjs`，6 组回归、v7 压力测试、Web Mobile 重建、TypeScript 检查和本地服务启动通过。另已在浏览器抽测长短屏首页和房间切换。公司电脑本轮尚未复测，微信端和真机结果仍待确认。

### 历史参考 · UI 与验收边界

- 12 个区域、6 项营业祝福、10 级繁华徽章复用手绘资源。脚本已清理 Emoji，选关显示具体玩法，剧场、任务、指南和提示文案已精简。23 个固定标题使用项目内的 Cozy Round 子集，正文和动态文字优先使用系统字体。保留 [OFL 授权](CozyCatTidy/assets/resources/CozyRound-OFL.txt)。新增圆体标题前检查字形覆盖，完整源字体未打包。
- 通用弹窗、跨面板切换、独立提示、关闭热区和按钮反馈已调整。桌面内置浏览器按 393 × 852、360 × 640 两种竖屏抽测。小屏花圃切页后，按钮中心与旧失效位置均可关闭。检查了区域导览、繁华度、设置、指南、活动、猫咪图鉴、剧场、换造型取消、选关，以及货架打包、祝福加时、甜品送达、装箱提示取消与吸附、清洁工具和滑动反馈。
- 6 个 Node 回归脚本、v7 压力测试、TypeScript 检查及 Web Mobile 构建通过。60 关配置与本次替换前对比，剔除展示字段后保持一致。本机 Web 目录约 92.42 MiB，不能据此判断微信主包大小。浏览器启动时仍出现过 `MutationObserver.observe` 参数异常，来源未定位，未观察到阻塞。换机复测应保留调用栈。未逐关手动通关，微信端字体加载、胶囊与安全区、真机触感、切后台及音频恢复需另验。

## 整体品质升级验收清单

| 已验收阶段 | 成果与后续回归重点 |
|---|---|
| 第一至第五阶段 | 首关到云朵入住、页面过渡和触控、四大玩法手感、鲜花暖房及 31–35 关、猫咪生活与庄园表现 |
| 6A、6B、6C | 固定 60 关节奏与装箱引导。61 关起每 6 关含 3 次货架、1 次装箱、1 次出餐、1 次 ASMR。覆盖 9 种装箱模板、6 类 ASMR。重玩固定关后首页仍恢复最远无限进度 |
| 6D | 长期经济模拟、装修提示、区域与宝箱门槛、离线和扭蛋收益上限。保留旧档已获得的奖励 |
| 6E | 魔法书屋、音乐琴房、奶油画室、星空影院、观星阁楼及对应 36–60 关统一美术。与鲜花暖房一起覆盖 31–60 关。源图见 `art-source/A6/` |
| 6F-1 至 6F-3 | 20 只猫咪的代表性动作，30 件自主互动家具的 90 款造型。关注常驻猫优先、访客避让、头饰、遮挡、移动家具和抚摸打断。新增动作源图见 `art-source/A7/` |
| 6F-4、6F-5 | 声音按需加载、请求合并、失效回调保护、前后台恢复。12 区共享 6 种环境底声，配合房间和猫咪细节音。纯 ASMR 关闭配乐和环境底声，保留操作与自然拟音 |
| 6F-6A 至 6F-6C | 货架材质与打包、托盘与出餐、装箱落位与封箱。操作、奖励、细节分路，保留六级连击 |
| 6F-6D1、6F-6D2 | 洗护、清洁、拆箱、温泉、花园、蛋糕。仅有效操作续播，停手或滑出后约 160 毫秒内淡出。第 15 关的丝带打结声与胜利音可共存 |
| 6F-7 | 用户已确认本地联合试玩。记录和验收边界见下文 |

## 历史参考 · 7A 资源与验证记录

- 运行资源目录 `CozyCatTidy/assets/resources/` 含 696 张 PNG、35 张 JPG、111 段 WAV。音频共 6,588,744 字节，按文件前缀分为 bgm 2、amb 6、room 20、cat 10、sfx 19、shelf 9、tray 9、box 11、asmr 25。后四组共 54 段，与 54 份同名 `.meta` 一起归档。保留原有 `bgm_cozy` 32 秒和 `bgm_rush` 24 秒。
- 以 6F-7 复用的 6F-6D2 隔离 Web 构建为对照，核对了全部音频的导入器、UUID 唯一性和打包后文件内容。脚本、场景及资源原文件一致。49 份 `.meta` 存在差异，其中 37 份仅格式不同、11 份仅文件顺序不同。`textures/shop/bg_shop.png.meta` 的 `userData.hasAlpha` 在仓库为 false，在隔离工程为 true，图片及 UUID 一致。未回写导入缓存，7B 重导入时复核。
- 7A 重跑 6 个 Node 回归脚本、Python v7 压力测试、TypeScript 检查和差异空白检查。经济模拟覆盖 15 类策略，扭蛋策略各 300 个种子，输出与 6F-7 相同。以 `7749d93` 的货架脚本做六次消除对照，结算结果一致。
- 6F-7 本地补充模拟检查了 153 组猫咪动作资源、918 组头饰定位和 90 款互动家具资源与邀请。240 轮约 91 分钟虚拟时间中，前后半程结束时均缓存 72 段音频。该检查使用引擎替身，未逐帧人工检查全部组合，未测手机内存。
- 内置浏览器实测了十二区切换、抚摸、三套造型抽查、四类玩法进出、货架重玩和普通与纯拟音输出。Web 目录约 85.54 MiB。一次 393 × 852 满装档首载在 2.5 秒时累计约 13.16 MiB 资源、2 个 WAV 请求，随后切区，60 秒时 JS 堆约 68.63 MiB。这些是桌面 Web 样本，微信包体、冷启动、峰值内存和帧率均待测。
- 本机[联合试玩页](http://127.0.0.1:18661/)使用独立临时档。保留原构建时可运行 `node CozyCatTidy/build/listen67/listen.cjs`，依赖同级 `listen66d2/` 的构建、试听脚本及 Creator 自带 TypeScript。左侧 12 区、3 套造型、5 种声音组合和 9 个选关入口仅供测试。临时档将最远关卡设为 60，避免首页自动恢复无限关。正式游戏设置仍在配乐与纯 ASMR 间切换。
- Git 归档包括正式代码、资源、回归脚本及本交接记录。忽略目录下的本地拟音生成草稿、补充模拟、日志、试玩器和构建不会随 Git 同步。新机器按下文从源码重建普通预览，使用独立测试档。7B 需从最新源码重新生成微信构建，不能沿用旧调试目录作为验收依据。

## 已确认的玩法与开发成果

### 杂货铺首页

| 阶段 | 已实现的内容 | 后续修改要保留的行为 |
|---|---|---|
| 1–2 | 手绘近景、奶糖、资源栏、导航与开始营业，地毯选款、施工、云朵入住 | 新档能看懂鱼干缺口。已跳过首装引导的旧档不被强制打断 |
| 3–5 | 绿植、爬架、吊灯、展示架、四猫构图、贴贴、跳跃、玩球、睡眠及光影反馈 | 家具和猫咪的层次、脚底接触点、头饰、心愿与触控区域随画面同步 |
| 6 | 按实际持有家具布局，支持非顺序建造、三款混搭、自由摆设、撤销、恢复推荐布局及独立墙地 | 购买顺序不限制布局。家具位置与猫咪解锁分开判断 |
| 7 | 经营目标跳过已完成项，显示余额、花费和差额。鱼干、钻石、繁华等级可查看说明，木牌切区、全景缩放 | 活动分页只提醒可领取奖励。可建提示检查区域、持有和余额。扭蛋次数与成熟盆数分开显示。签到展示与实际发放共用配置 |
| 8 | 奶糖、云朵自主拜访家具、双猫传球与问候，花卷和蓝莓按家具调整动作。心愿显示收益及好感进度 | 探索不打断入住、贴贴或跳跃。待机动画不写档，拖动结束不误领心愿 |
| 9 | 轻点家具打开快捷栏，长按约 0.45 秒后拖动，三款实景预览，单件归位与编辑撤销 | 预览与正式存档分离。固定家具不能拖走。中断、双指接管和取消不误保存 |
| 10 | 统一装扮庄园、猫咪乐园、活动中心、扭蛋花圃、设置及关联弹窗的外框、分页、卡片和提示 | 奖励、锁定条件、种植目标和选中态与存档一致，长文字可读，关闭后回到正确界面 |
| 11 | 精简引擎、延迟创建屏外家具和锁区遮罩、按需加载访客动作与出餐音乐 | 保持绘制顺序。屏外访客继续决策与移动。返回近景恢复家具和提示，迟到的音乐回调不覆盖当前曲目 |

**经营目标与入住。** 初始收银台和奶糖已在店。默认推荐依次为猫爪地毯（80 鱼干，迎接云朵）、森系大盆栽（105）、梦幻猫爬架（135）、第 7 关洗护迎接花卷、暖光吊灯（165）、原木展示架（200，迎接蓝莓）。前三件齐备且花卷尚未入住时，目标可引导前往洗护或当前已开放关卡。建造爬架本身不会解锁花卷。杂货铺家具齐全后收起常驻卡，装扮目录仍可提示待办，切到已开放新区可查看当地目标。

**装修与存档。** 存档键为 `cozy_cat_tidy_save_v3`。`SaveManager.load` 合并旧字段与默认值，`firstRugGuideSkipped` 缺失时按回访处理。读取位置时采用房间边界校验和杂货铺高度换算，异常坐标回退显示，避免打开首页就重写存档。`ShopStylePreview` 仅在确认有效变更后应用。`ShopEdits` 最多保留本次摆设的 40 条位置或造型记录。恢复推荐布局只清除杂货铺已拥有家具的自定义位置，保留造型、墙地、其他区域、奖励与解锁。

### 庄园与营业

- 庄园世界为 2880 × 2760，4 列 × 3 层。由左至右，底层为烘焙坊、杂货铺、游乐花园、鲜花暖房，中层为星空露台、猫咖馆、温泉屋、魔法书屋，上层为音乐琴房、奶油画室、星空影院、观星阁楼。按累计家具件数开放，首个新区需要 4 件。
- 60 件家具各有奶油原木、甜心公主、森系星夜 3 款。另有每房间 4 款墙纸与 4 款地板、6 款墙面挂饰、4 套全庄园滤镜、20 只猫、6 顶头饰、12 幕开业剧场。保留七日签到、挑战、任务、宝箱、花圃和拍立得。
- 家具配置总价 64,665 鱼干。每多开放一区，通关收益倍率增加 0.2，范围 1.0–3.2。离线鱼干上限随开放区域数从 160 增至 2,200。十二区累计家具开放门槛依次为 0、4、9、14、19、23、28、31、34、37、41、45 件。繁华等级、开放区域数和营业关卡进度是不同指标。
- 固定关卡 1–60，61 起由 `getLevelConfig` 生成无限关。关卡 15 涉及首章庆典，需区分直达、补齐前序关、首次完成和重玩。重复进入不能重复发首章奖励。

| 营业玩法 | 实现与回归关注点 |
|---|---|
| 货架分拣 · 25 关 | 祝福、胶带、盲盒、玻璃锁柜、黄金商品、传送带、VIP 连单、狂欢和四种道具。批量消除先统一置空，再上浮后排，最后处理连锁，避免遗留孤品 |
| 甜品出餐 · 10 关 | 三位客人、托盘撤回、黄金急单、隐藏套餐、连续出餐与狂欢冻结。关注重复上菜、超时及返回首页后的音乐 |
| 空间装箱 · 12 关 | 旋转、吸附、隔柱、保温格、回溯提示、胶带封箱和猫爪贴纸。关卡分别为 4、8、13、18、23、28、33、38、43、48、53、58 |
| ASMR · 13 关 | 拆箱、洗护、清洁、蛋糕、温泉、种植六类。关注工具顺序、连续滑动、第 7 关花卷入住、第 15 与 30 关蛋糕及结算 |

## 代码索引

以下脚本路径均相对 [CozyCatTidy/assets/scripts](CozyCatTidy/assets/scripts/)。

| 入口 | 主要职责 |
|---|---|
| `GameApp.ts`、`ui/MobileLayout.ts` | `Main.scene` 入口、视图切换、返回前台重排、切后台取消手势、窗口与安全区、微信菜单胶囊回退、离线收益、保留的广告回调（入口已关闭） |
| `core/GameConfig.ts`、`core/Types.ts` | 区域、家具、关卡、入住、收益、签到与共享数据类型 |
| `core/SaveManager.ts` | 本地存档、货币、活动领取、花圃成长、家具位置与款式、猫咪好感 |
| `ui/ShopHomeView.ts` | 庄园相机、首页 HUD、施工与目标、手势和弹窗。`refreshRooms`、`refreshScenery`、`refreshVisitor` 控制视口内外的显示 |
| `ui/FurnishedShop.ts` | `layoutShop`、`shopPosition`、爬架停靠点、展示架高度、造型草稿和编辑历史 |
| `ui/ShopMotion.ts`、`gameplay/CatAgent.ts` | 近景动作时序、家具探索与互动、访客漫步、心愿、头饰、动作贴图加载 |
| `ui/UIHelper.ts`、`ui/CakeParty.ts` | UI 层级、布局回调、手势热区、按钮与特效、首章庆典 |
| `core/AssetManager.ts`、`core/AudioManager.ts` | 合并同路径贴图加载、保留相邻视图缓存、音效与音乐切换、纯 ASMR |
| `core/ManorAudio.ts`、`ui/RenovationGoal.ts` | 区域底声、家具与猫咪反馈，以及装修推荐和资源缺口 |
| `gameplay/ShelfSortGame.ts`、`gameplay/BistroRushGame.ts`、`gameplay/PackingGame.ts`、`gameplay/AsmrBonusGame.ts` | 货架、出餐、装箱和 ASMR 的操作与结算 |
| [engine.json](CozyCatTidy/settings/v2/packages/engine.json) | Creator 3.8.8 的 `modules.configs.defaultConfig`。核对构建日志里的 `includeModules`，防止回退到全模块打包 |

动态界面沿用 `createUINode` 和 `UI_2D`。注册触摸事件前确保节点有 `UITransform`，使用 `touchTarget` 时检查相邻区域。圆角绘制沿用 `drawRoundedPanel` 的半径限制与圆角连接。修改布局或动效前先看[手机端适配规范](art-source/美术规范与替换顺序.md#微信小游戏手机端适配规范)。

## 构建与回归

### 换机启动命令

`node tools/resume_web.cjs` 依次运行 7 个回归脚本、v7 压力测试，在忽略目录 `CozyCatTidy/build/resume-*/` 下复制源码、资源与配置进行全新导入和 Web Mobile 构建，再执行 TypeScript 检查并启动 `tools/preview_ui.cjs`。默认只监听 `127.0.0.1:18664`，被占用时自动分配空闲端口。按 Ctrl+C 结束服务。后续编辑原工程，副本仅供本次验证。构建日志保存在副本旁的 `creator.log`。

默认使用下方 Windows 安装位置或 macOS 的 `/Applications/Cocos/Creator/3.8.8/CocosCreator.app/Contents/MacOS/CocosCreator`。如有不同，仅在本机当前终端设置 `COCOS_CREATOR` 为可执行文件路径。Windows 用 `$env:COCOS_CREATOR = 'D:/实际目录/CocosCreator.exe'`，macOS 用 `export COCOS_CREATOR='/实际目录/CocosCreator.app/Contents/MacOS/CocosCreator'`。可选 `TYPESCRIPT_PATH` 指向 Creator 自带的 typescript 目录，`PYTHON` 指向 Python 3 可执行文件。不要将个人路径、账号凭据或缓存写入 Git。

### 可从源码运行的检查

在仓库根目录运行。先用 Creator 打开工程生成 `temp/tsconfig.cocos.json`。以下为 Windows PowerShell 示例，按实际安装位置调整 `$creator`。Web 构建输出在 `CozyCatTidy/build/web-mobile/`。

```powershell
$creator = 'C:/ProgramData/cocos/editors/Creator/3.8.8/CocosCreator.exe'
$project = (Resolve-Path ./CozyCatTidy).Path
$env:TYPESCRIPT_PATH = Join-Path (Split-Path $creator) 'resources/app.asar.unpacked/node_modules/typescript'
node "$env:TYPESCRIPT_PATH/bin/tsc" -p $project --noEmit --skipLibCheck --lib es2020,dom
if ($LASTEXITCODE) { throw 'TypeScript 检查失败' }
foreach ($test in Get-ChildItem ./tools/regression*.cjs) {
    node $test.FullName
    if ($LASTEXITCODE) { throw $test.Name }
}
python tools/stress_test_v7.py
if ($LASTEXITCODE) { throw '压力测试失败' }
```

```powershell
$argsBuild = "--project `"$project`" --build `"configPath=$project/build-config-web.json`""
$build = Start-Process -FilePath $creator -ArgumentList $argsBuild -WindowStyle Hidden -Wait -PassThru
$build.ExitCode
```

本次 Creator 3.8.8 成功构建退出码为 `36`，同时检查完成日志和产物。预览普通 Web 构建可在仓库根目录执行 `python -m http.server 8088 --bind 127.0.0.1 --directory CozyCatTidy/build/web-mobile`。该入口使用普通游戏存档，测试不同进度时优先使用隔离试玩档。

### 当前 UI 与音频验收页

在仓库根目录执行。若 Creator 安装在其他位置，先按上文修改 `$creator` 和 `TYPESCRIPT_PATH`。确认构建完成并存在 `CozyCatTidy/build/web-mobile/index.html` 后启动：

```powershell
node tools/preview_ui.cjs
```

打开 [本机验收页](http://127.0.0.1:18664/)。服务只监听本机。端口被占用时可指定构建目录与空闲端口，例如 `node tools/preview_ui.cjs CozyCatTidy/build/web-mobile 18665`。不要停止其他预览。构建产物、缓存、日志、用户存档和旧测试服务不会随 Git 同步。

验收页使用当前标签页的临时档，默认满装、20 只猫已入住，从第 1 关开始。可切换两种尺寸、三套造型、五种声音组合和 11 个关卡入口。切换到不同关卡会把此前的关卡设为已完成，选择第 61 关可测试无限模式。在游戏里点「开始营业」进入。重置只影响该临时档。新手引导、首次入住和首次发奖请另用独立的新档验证。正式游戏没有左侧测试面板。

### 历史参考 · 杂货铺首页第十一阶段工作区产物

以下路径位于 Git 忽略的 `CozyCatTidy/build/` 下。克隆仓库或清理构建缓存后可能不存在。普通 Web 构建不会生成多档试玩器或微信资源拆分目录。

| 相对该目录的路径 | 用途 |
|---|---|
| `preview11.cjs` | 独立试玩器和本机资源服务。若进程已停止且产物仍在，从仓库根目录执行 `node CozyCatTidy/build/preview11.cjs`，访问 [127.0.0.1:18767](http://127.0.0.1:18767/) |
| `check/CozyCatTidy/build/stage10/`、`stage11/`（同级） | 两次 Web Mobile 对照构建。默认试玩为第十一阶段满装四猫，侧栏可换档或另开新档 |
| `check/CozyCatTidy/build/stage11-wx/` | Creator 的 `wechatgame` 原始输出。`remote/resources/` 是本次另行整理的本机资源副本 |
| `check/CozyCatTidy/build/stage11-wechat-local/` | 供后续微信开发者工具导入的本机调试目录，使用游客配置、竖屏和本机资源服务 |

**微信构建边界。** 本轮在隔离工程使用 `build-config-11-wx.json` 构建。Creator 原始输出仍把资源放在 `assets/resources/`。随后单独制作调试目录，把资源入口脚本留在 `src/bundle-scripts/resources/index.js`，在 `src/settings.json` 将 `resources` 列入 `assets.remoteBundles`，通过 [本机资源清单](http://127.0.0.1:18767/remote/resources/config.json)加载其余文件。重建时先确认清单的 `paths` 非空、脚本位置正确、文件内容与源包一致。调试目录约 2.15 MiB，资源约 52.50 MiB，均为磁盘文件统计。微信工具内的包体分析、资源下载和运行尚待验证。

`127.0.0.1` 在手机上指向手机自身。真机验证前需准备设备可访问且获准使用的测试资源地址、适用的小游戏身份与调试条件。保持本机服务仅监听回环地址。当前没有上传资源、发布或部署。

## 历史参考 · 第十一阶段验收记录

| 环境 | 结果与边界 |
|---|---|
| 静态与自动化 | TypeScript、5 个 `regression*.cjs`、`stress_test_v7.py` 和 `git diff --check` 通过。Node 脚本使用引擎替身和合成存档，安全区与胶囊为模拟输入 |
| Web Mobile · 内置浏览器 | 393 × 852、360 × 640 竖屏。校验新档、满装四猫、全庄园 20 猫、全景与锁区、家具预览取消、烘焙坊建造和布丁入住。实操第 6 关连续出餐、第 14 关撕封条、第 28 关拖放，抽查第 7、15、30 关场景与切换。没有逐关完整通关 |
| 用户本地预览 | 第一至十一阶段逐阶段确认通过，保留当前手绘首页和玩法基线 |
| 微信构建 | 构建完成。已核对竖屏配置、入口脚本、拆分资源一致性和本机清单 HTTP 200 |
| 微信开发者工具 | **待验**。本轮未安装或启动开发者工具，未验证导入、编译、平台网络与生命周期 |
| 微信真机 | **待验**。iOS、Android 及低性能设备未实测，触控、音频、内存、帧率和冷启动均需单独记录 |

[家具与首页回归](tools/regression_furniture_reload.cjs)覆盖旧档读取、32 种购买组合、729 种造型组合、目标与七日实际发放、动作与心愿、取消和撤销、屏外延迟创建、全景标记及出餐音乐异步返回。其余脚本覆盖出餐、ASMR、计时、道具、货架连锁、存档迁移和庆典条件。[压力测试](tools/stress_test_v7.py)检查资产、区域坐标、关卡、12 套装箱精确覆盖及经济模拟。

### Web 性能对照

同一台电脑的内置浏览器，393 × 852，60 件家具、20 只猫的独立档，观察杂货铺近景。取一组同场景采样，绘制统计窗口为开始计数后第 3 至 5.5 秒。资源统计截至第 5.5 秒，包含加载期间的资源请求。

| 指标 | 第十阶段 | 第十一阶段 |
|---|---:|---:|
| Web `cocos-js/` 目录大小 | 4.96 MiB | 1.54 MiB |
| 每帧 WebGL 绘制调用中位数 | 202 | 98 |
| 采样期资源请求数 | 699 | 366 |
| 资源响应体合计（`encodedBodySize`） | 25.77 MiB | 14.56 MiB |

本机保留两份构建时，可用 `/?case=9&bench=10&qa=before` 与 `/?case=9&bench=11&qa=after` 对照。每轮换用未使用的 `qa` 值，保持同一视口、前台静置，等侧栏出现统计值后再操作。样本仅反映该 Web 场景，不能推算手机帧率、耗电、峰值内存或微信冷启动时间。

**待排查。** 内置浏览器曾记录 `MutationObserver.observe` 参数不是 `Node` 的异常。尚未定位来源，未观察到上述操作受阻。复测时记录发生环境和调用栈。

## 后续路线

**7B 至 7D 已验收，当前仅推进 7E。** 下表保留各阶段验收依据，真机实测进度见[接手时先看](#接手时先看)。7F 等用户另行确认。

| 顺序 | 工作 | 完成依据 |
|---|---|---|
| 7C · 微信开发者工具 | 导入调试目录，核对资源请求、小游戏启动、包体、不同屏幕比例、菜单胶囊、底部手势区、触点和前后台返回 | 记录工具与基础库版本、窗口和问题复现步骤。确认首屏资源齐全、无阻塞，返回后布局和触控正常 |
| 7D · 微信音频 | 复核首次触摸、音乐切换、纯拟音、连续滑动、弹窗与前后台恢复 | 记录无声、延迟、叠音、截断及异常续播，区分开发工具与真机 |
| 7E · 微信真机 | 准备可达资源后，在 iOS、Android 和至少一台低性能设备上测冷启动、全景往返、20 猫压力场景、长按与双指接管、音频、切后台再进入和重启读档 | 分机型记录系统与微信版本、可用窗口、加载时间、帧率、内存和触控结果。重点复验 6、7、14、15、28、30 关 |
| 7F · 修复和复验 | 优先处理白屏、资源失败、进度或奖励异常、误触和卡顿，按实测定位性能热点 | 同机同档复验，保留已验收视觉与手势行为，补必要回归，记录仍未覆盖项 |
| 后续评审 | 第八阶段配乐试听与混音，第九阶段美术与 UI 一致性，第十阶段长期与真人体验，第十一阶段平台及运营能力，第十二阶段发行准备 | 音频替换和 UI 精修已提前接入，后续根据玩家反馈与真机表现复核。实际广告、分享、云存档、数据采集以及发布均需另行确认 |

### 手感与反馈开发计划

本轮先借 7E 收集真机证据，7F 修复仍按原路线另行确认。区分微信 v0.0.5 与 BuzzoGame Beta 分支，同一条结论注明适用构建，不跨端代验。

| 编号 | 优先级 | 状态 | 迭代场景与参考 | 具体方案 | 验收标准 |
| --- | --- | --- | --- | --- | --- |
| CAT01 | P1 | 待验证 | **装箱预览** · GF54、GF56 | [装箱](CozyCatTidy/assets/scripts/gameplay/PackingGame.ts) 的邻格修正阈值先保留 0.35 格。预览与抬手共用吸附结果，原格显示中性轮廓，移动到有效新格才给成功提示，冲突格标出隔柱或占物。 | 第 28 关从四格长件两端分别抓取，另用隔柱样例在 0.49、0.51、0.64、0.66 格附近松手。预览与落位逐次一致，原位和取消无成功音、不改撤回栈，合法移动只记一次。复测 1.6 秒双点取出。 |
| CAT02 | P1 | 待验证 | **货架落位** · GF55、GF56、GF71 | 沿用[货架](CozyCatTidy/assets/scripts/gameplay/ShelfSortGame.ts)的抬升、吸附和空位高亮。只在落位确认后短压回稳，普通放置、三件消除和连消分级，连消时收短重复表现。 | 第 14 关跨第三、四层拖放及点选，穿插传送带换位、满格、取消和撤回。高亮与实际落层一致，不能跨占用格吸附。连续三次操作仍可接手，撤回还原层次和收益，静音可辨三类结果。 |
| CAT03 | P2 | 待前置 | **ASMR 与猫咪反应** · GF16、GF69、GF71 | 7E 完成后先听[现有擦拭反馈](CozyCatTidy/assets/scripts/gameplay/AsmrBonusGame.ts)。按有效清理距离调摩擦声，限制重复素材连播，完成时只给一次猫咪回应。触觉仅在设备已支持时对照。 | 手机外放、耳机和静音分别试慢擦、快擦、原地按住、扫过已清区域、切后台再恢复。空擦不循环报功，松手即停，完成只回应一次，猫咪不挡下一目标，开关与进度均保留。 |

**迭代跟进**　2026-12-30 纳入计划。P0 优先纠正操作或信息错误，P1 随核心体验迭代，P2 待对应内容成熟。试调值按同场景单变量 A → B → A 比较。每次涉及本表的迭代，按编号更新状态并在下方追加证据。仅有走查或模拟时保留待验证。

| 日期与版本 | 编号 | 实测条件与证据 | 结论与下一步 |
| --- | --- | --- | --- |
