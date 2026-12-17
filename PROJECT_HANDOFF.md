# 《猫咪整理屋 / Cozy Cat Tidy》项目上下文交接文档

> **最后更新**：2026-12-17（v7.0 已实机验收，0 报错 / 0 404）  
> **引擎版本**：Cocos Creator **3.8.8** (`C:\ProgramData\cocos\editors\Creator\3.8.8\CocosCreator.exe`)  
> **工程根目录**：`d:\work\yutou\CozyCatTidy`  
> **辅助脚本与策划案**：`d:\work\yutou\tools\`、`d:\work\yutou\游戏策划案_猫咪整理屋.md`

---

## 一、当前项目定位与核心玩法架构（v7.0 已实机验收，0 报错）

定位为海内外通吃的 **Hybrid-Casual 混合休闲游戏（微信/抖音小游戏 + Web/App）**，核心循环为 **「快节奏甜品出餐 × 策略货架分拣 × 空间隔柱装箱封箱 × 益智 4 工具 ASMR 彩蛋 + 12 大区域极简立体庄园与 20 只猫咪生态」**：

### 1. 营业玩法（60 关精选 + 61 关起无限程序化关卡）
- **货架策略三消分拣**（`assets/scripts/gameplay/ShelfSortGame.ts`）：
  - **🆕 局前「3 选 1 猫神经营祝福」**：第 2 关起开局免费挑选策略卡（狂欢大师/贵宾小费/黄金特供/温柔安抚/悠闲营业/开门大吉），让每局节奏与流派富有变化。
  - **🆕 多元货架机制**：除胶带封印、调皮猫爪、可视化滚轮预告传送带外，新增 **「🎁 神秘猫爪盲盒（移动/同格变动拆开 +2🐟）」**、**「🔒 玻璃锁柜（打包 N 组弹开，内置防软锁保护）」**、**「✨ 黄金特供商品（消除 +10🐟 + 狂欢充能）」** 与 **「限时轮换庄园猫咪 VIP 连单系统（28s 耐心条 + 连单倍率递增）」**。
  - 基础手感与防卡死：拖拽/点选移动、1~3 层景深压缩上浮、渐升木琴 Combo、🔥喵星狂欢 Fever、🔥连胜火焰开局瞬清、4 大道具（无损快照撤销、两阶段原子清除魔法打包、临时藤编筐、揭示盲盒的逗猫洗牌），货架满格自动脉冲提示救援道具。
- **甜品/猫咖极速出餐连击**（`assets/scripts/gameplay/BistroRushGame.ts`）：
  - L6 / L12 / L19 / L26 + 31 关起无限循环穿插；3 位庄园猫咪客人携 2~3 样订单与独立耐心条轮番到店；支持 **托盘单格点击撤回** + 上菜后 200ms 防误触保护；新增 **👑 黄金急单客人（+15🐟 + 随机掉道具）** 与 **隐藏美食组合套餐（☕抹茶拿铁下午茶 / 🍮鲜奶布丁套餐等 +5🐟）**；连击蓄满触发 **8 秒狂欢冻结全员耐心 + 每单额外 +5🐟**！
- **空间严丝合缝装箱 + 隔柱与封箱仪式**（`assets/scripts/gameplay/PackingGame.ts`）：
  - 6 套回溯算法验证 100% 可解的精选关卡（L4/L8/L13，及新增固定木质「隔柱」与 `❄️保温` 加分格的 L18/L23/L28）；轻点旋转 90°、绿/红吸附预览、冲突恢复回溯提示（完全避让隔柱）；全部拼满触发 **合盖 → 滑动/点击拉封箱胶带 → 盖下🐱猫爪认证贴纸** ASMR 封箱仪式！
- **益智分层 4 工具 ASMR 彩蛋关**（`assets/scripts/gameplay/AsmrBonusGame.ts`）：
  - 6 种模式：深度清洁橱窗（L11）、流浪猫洗护 SPA（L7）、快递拆箱组装（L3，独立美工刀/抛光巾图标、76px 胶带防误触矩形判定与专属抛光阶段）、手作猫爪蛋糕（L15/L30，完整 4 工具闭环含最终系丝带礼盒）、和风樱花温泉汤（L21）、魔法花房种植（L25）；各模式拥有独立精准引导文案。

### 2. 12 大区域超大庄园大地图 & 极简清爽主界面（`assets/scripts/ui/ShopHomeView.ts`）
- **🆕 12 大无缝连通房间（`4 列 × 3 层`，`2880 × 2760`，贴图 `bg_manor_v7.png`）**：
  - 1F：焦糖烘焙坊 / 街角杂货铺 / 游乐花园 / **💐 鲜花暖房**；
  - 2F：星空露台 / 午后猫咖馆 / 和风温泉屋 / **📚 魔法书屋**；
  - 3F：**🎵 音乐琴房** / **🎨 奶油画室** / **🎬 星空影院** / **🔭 观星阁楼**。
  - **老存档坐标安全迁移**：自动校验 `furniturePos` 是否在对应房间边界内，旧版 3×2 存档自动平滑迁移到 4×3 新坐标。
- **🆕 极简清爽主界面 HUD（v6.6）**：主画面取消左右全部悬浮工具栏与冗余提示条，仅留顶栏 5 枚紧凑状态胶囊 + 3 枚轻盈聚合入口（`🎁活动中心` / `📍房间导览▾|🗺️全景` / `🌟扭蛋花圃`）+ 底部核心 CTA 与 3 大聚合底座（`🛋️装扮庄园` / `🐱猫咪乐园` / `🗺️选择关卡`）。
- **60 件「一物一画」真 3 套造型家具（180 张定制贴图）+ 活体环境动效**：
  - 覆盖 12 大区域，新增玫瑰花拱门、暖冬壁炉、奶油三角钢琴、实木画架、巨幕影院银幕、黄铜天文望远镜、星辉水晶池等 30 件家具 × 3 套差异造型（共 90 张新贴图）；
  - 严格建筑景深排序（地毯底层 → Y 轴排序地板家具 → 吊灯/银幕顶层）+ 活体环境动效（壁炉/银幕/吊灯光晕、钢琴/留声机/黑胶飘音符、水晶池/花盆浴池水波涟漪等）。
- **20 只独立自主行走、家具互动与社交猫咪 AI**（`assets/scripts/gameplay/CatAgent.ts`）+ **12 大区域开业剧情小剧场**：
  - 新增 6 只专属猫咪（蔷薇/墨宝/音符/颜料/爆米花/星河），并支持在三角钢琴、天鹅绒椅、影院卡座、云朵月亮窝、水晶池等新家具上物理互动。
- **🆕 12 区经济精准校准（v7.0）**：
  - 60 件家具总造价精准校准为 **`64,665 🐟`**（Z1 杂货铺 `80~200🐟` → Z7 鲜花暖房 `980~1,200🐟` → Z12 观星阁楼 `2,180~2,620🐟`）；
  - 60 关基础鱼干由 **`42🐟 → 136🐟`** 平滑递增，配合 12 区繁华加成 **`+20%/区`（`1.00x → 3.20x`）**、12 档里程碑宝箱（`100~1,600🐟`）、10 级繁华度称号与动态离线鱼干上限（`160 → 3,600🐟`），实测纯活跃推进平滑保持在 **`1.19 → 4.97 关/件家具`**，全程零数值断崖！
- **房间硬装与长线系统**：每房间独立 4 套壁纸 + 4 套地板、🌟 星愿扭蛋机 & 6 款墙面限定挂饰、保连胜续关（广告/10💎）、📅 七日签到、⭐ 今日限定挑战、📸 一键拍立得打卡模式、🌱 魔法花圃、👑 猫咪头饰衣橱、🎨 4 套全庄园氛围滤镜、双段 Lo-fi/Rush BGM 与 4 套章节营业皮肤。

---

## 二、核心目录与脚本索引

| 路径 | 职责 |
| :--- | :--- |
| `CozyCatTidy/assets/scenes/Main.scene` | 极简入口场景（Canvas 挂载 `GameApp`，Camera 渲染 `UI_2D\|UI_3D\|DEFAULT`） |
| `CozyCatTidy/assets/scripts/GameApp.ts` | 主控制器（全端 `SHOW_ALL` 自适应、场景切换、通关/失败/离线/模拟激励广告弹窗） |
| `CozyCatTidy/assets/scripts/core/Types.ts` | 全部接口与数据结构 |
| `CozyCatTidy/assets/scripts/core/GameConfig.ts` | 6 区域、30 家具、14 猫咪、6 头饰、4 氛围、4 作物、30 关+无限关卡、任务与宝箱数值 |
| `CozyCatTidy/assets/scripts/core/SaveManager.ts` | `localStorage` 持久化存档、经济与花圃/衣橱/连胜/任务状态机 |
| `CozyCatTidy/assets/scripts/core/AssetManager.ts` | `SpriteFrame` 加载与 `ImageAsset` 安全回退缓存 |
| `CozyCatTidy/assets/scripts/core/AudioManager.ts` | 19 段高保真 ASMR 拟音与 Lo-fi BGM（含纯 ASMR 模式与连击音阶） |
| `CozyCatTidy/assets/scripts/ui/UIHelper.ts` | 奶油手绘风圆角面板、按钮、飘字、粒子、动态小手引导（全部强制 `UI_2D` 层） |
| `CozyCatTidy/assets/scripts/ui/ShopHomeView.ts` | 6 区域可漫游缩放庄园、建造动画、花圃/衣橱/氛围/图鉴/任务/宝箱/30关弹窗 |
| `CozyCatTidy/assets/scripts/gameplay/CatAgent.ts` | 独立自主行走猫咪 AI 状态机 |
| `CozyCatTidy/assets/scripts/gameplay/ShelfSortGame.ts` | 货架策略分拣主玩法（含祝福/盲盒/锁柜/黄金商品/限时VIP连单） |
| `CozyCatTidy/assets/scripts/gameplay/BistroRushGame.ts` | 甜品/猫咖极速出餐连击主玩法 |
| `CozyCatTidy/assets/scripts/gameplay/PackingGame.ts` | 空间隔柱严丝合缝装箱 + 封箱胶带猫爪贴纸仪式 |
| `CozyCatTidy/assets/scripts/gameplay/AsmrBonusGame.ts` | 益智分层 4 工具 ASMR 彩蛋玩法 |
| `tools/generate_assets.py` & `generate_manor_assets.py` & `generate_v3_assets.py` | 4x 超采样 PIL 美术与 WAV ASMR 拟音生成脚本 |
| `tools/stress_test_logic.py` & `stress_test_v3.py` | 1,000 局货架 + 300 局装箱 + 资产完整性 + 经济曲线自动化压测 |

---

## 三、开发、构建与踩坑注意事项（新窗口必读）

1. **Cocos 3.8.8 命令行无头构建（Windows PowerShell，需 `BypassSandbox: true`）**：
   ```powershell
   $p = Start-Process -FilePath "C:\ProgramData\cocos\editors\Creator\3.8.8\CocosCreator.exe" -ArgumentList '--project', 'd:\work\yutou\CozyCatTidy', '--build', 'configPath=d:\work\yutou\CozyCatTidy\build-config-web.json' -Wait -PassThru -RedirectStandardOutput "d:\work\yutou\cocos_out.log" -RedirectStandardError "d:\work\yutou\cocos_err.log"; Write-Host "ExitCode:" $p.ExitCode
   ```
   - `ExitCode: 36` 表示构建成功（产物输出到 `d:\work\yutou\CozyCatTidy\build\web-mobile`）。
2. **本地预览服务（需 `BypassSandbox: true` 且 `IsDaemon: true`）**：
   ```powershell
   python -m http.server 8088 --directory "d:\work\yutou\CozyCatTidy\build\web-mobile"
   ```
3. **关键 Cocos 3.8.8 踩坑防回归红线**：
   - **所有动态 UI 节点**必须使用 `createUINode` 设置 `Layers.Enum.UI_2D`，否则会被相机剔除不可见；
   - **所有注册 `TOUCH_*` 事件的节点**必须先调用 `ensureUITransform(node, w, h)`，否则 Cocos `PointerEventDispatcher` 会报 `Cannot read properties of null (reading 'cameraPriority')` 导致全屏触摸卡死；
   - **货架三消批量删除**必须采用“先全部置 `null` → 再统一后排上浮 `promoteBackLayersCleanly` → 最后链式消除”的两阶段原子操作，严禁循环内边删边上浮导致孤品残留；
   - **圆角 `Graphics.roundRect`** 半径必须限制 `<= h * 0.46` 并设置 `LineJoin.ROUND`，防止两侧出现描边尖刺。
4. **自动化压测命令**：`python d:\work\yutou\tools\stress_test_v7.py`（验证 12 区、180 家具贴图、20 猫咪、60 关、12 套装箱精确覆盖与 12 区经济曲线）

---

## 四、后续推荐迭代方向
1. **接入微信/抖音小游戏平台 SDK**：将 `GameApp.ts` 中的 `showSimulatedAdModal` 替换为真实 `wx/tt.createRewardedVideoAd`，接入排行榜与好友分享裂变，并构建 `wechatgame` / `bytedance-mini-game` 包。
2. **深化猫咪互动与剧情事件**：增加猫咪专属小故事/对话气泡事件、猫咪之间相遇打招呼/追逐玩耍互动、以及“家具互动动画”（猫跳上猫爬架顶层、泡进温泉池冒热气、躺上吊篮秋千摇晃）。
3. **ASMR 拆箱与清洗细节再升级**：为 L3 拆箱增加独立工具图标（美工刀/木蜡/抛光布）并加大 4 条胶带垂直间距防止相邻误触；增加更多家具污渍种类与自定义清洁关卡。
4. **商业化与运营活动模块**：七日签到、限定主题通行证（Battle Pass）、限时节日装修活动与一键拍立得分享截图。
