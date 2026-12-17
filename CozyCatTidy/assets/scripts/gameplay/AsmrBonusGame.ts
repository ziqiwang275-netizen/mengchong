import {
    Color,
    EventTouch,
    Graphics,
    Label,
    Node,
    Sprite,
    tween,
    UIOpacity,
    UITransform,
    Vec2,
    Vec3,
} from 'cc';
import { AssetManager } from '../core/AssetManager';
import { AudioManager } from '../core/AudioManager';
import { getChapterTheme } from '../core/GameConfig';
import { SaveManager } from '../core/SaveManager';
import { LevelDef } from '../core/Types';
import {
    COLORS,
    createCozyButton,
    createGuideHand,
    createLabel,
    createSpriteNode,
    createUINode,
    drawRoundedPanel,
    ensureUITransform,
    spawnFloatText,
    spawnSparkles,
} from '../ui/UIHelper';
import { GameplayCallbacks } from './ShelfSortGame';

type ToolId = 'brush' | 'soap' | 'shower' | 'dryer';

interface ToolSpec {
    id: ToolId;
    name: string;
    role: string;
    icon: string;
    sfx: string;
}

/**
 * A single puzzle target spot on the furniture/cat/box!
 * Each target can have:
 * - requiredTool: which tool must be selected to work on it
 * - blockedByIds: puzzle dependency! Must clear covering obstacles first (e.g. fur over mud, top tape over bottom tape)
 * - hp / maxHp: requires genuine deliberate scrubbing/peeling (~0.6-1.0s each, NEVER instant!)
 * - nextStage: transforms into the next cleaning stage (e.g. dry mud -> soapy foam -> water droplet -> sparkling clean!)
 */
interface PuzzleTarget {
    id: string;
    kind: 'fur' | 'mud' | 'foam' | 'water' | 'tape' | 'screw' | 'polish' | 'shine' | 'cream' | 'petal' | 'ribbon';
    x: number;
    y: number;
    radius: number;
    requiredTool: ToolId;
    wrongToolHint: string;
    blockedByIds: string[];
    hp: number;
    maxHp: number;
    done: boolean;
    orderBadge?: number;
    node: Node;
    ringGfx?: Graphics;
    nextStage?: {
        kind: PuzzleTarget['kind'];
        requiredTool: ToolId;
        wrongToolHint: string;
        maxHp: number;
    };
}

export class AsmrBonusGame {
    private root: Node;
    private level: LevelDef;
    private cbs: GameplayCallbacks;

    private stageLayer: Node;
    private targetLayer: Node;
    private fxLayer: Node;
    private hudLayer: Node;

    private tools: ToolSpec[] = [];
    private selectedTool: ToolId = 'brush';
    private toolButtons: Map<ToolId, Node> = new Map();
    private targets: PuzzleTarget[] = [];
    private totalWorkUnits = 0;
    private completedWorkUnits = 0;

    private lastSfxTime = 0;
    private lastHintTime = 0;
    private finished = false;

    private stageTitleLabel: Label | null = null;
    private toolDescLabel: Label | null = null;
    private progressLabel: Label | null = null;
    private progressFillGfx: Graphics | null = null;
    private toolCursorNode: Node | null = null;
    private mainSubjectNode: Node | null = null;
    private guideHandNode: Node | null = null;

    constructor(parent: Node, level: LevelDef, cbs: GameplayCallbacks) {
        this.level = level;
        this.cbs = cbs;

        this.root = createUINode('AsmrBonusGame', parent);
        ensureUITransform(this.root, 720, 1280);

        createSpriteNode(this.root, getChapterTheme(level.id).bgTexture, 720, 1280, 0, 0);

        this.stageLayer = createUINode('StageLayer', this.root);
        this.targetLayer = createUINode('TargetLayer', this.root);
        this.fxLayer = createUINode('FxLayer', this.root);
        this.hudLayer = createUINode('HudLayer', this.root);

        this.setupToolsForMode();
        this.buildHUD();
        this.buildStageAndPuzzleTargets();
        this.selectTool(this.tools[0].id, false);
        this.updateProgressUI();
        this.bindTouch();
        this.spawnFirstHintHand();
    }

    public destroy(): void {
        if (this.root && this.root.isValid) {
            this.root.destroy();
        }
    }

    public update(_dt: number): void {
        // Driven smoothly by player scrubbing & puzzle interactions
    }

    private setupToolsForMode(): void {
        if (this.level.mode === 'asmr_unbox') {
            this.tools = [
                { id: 'brush', name: '拆箱刀', role: '按编号 1→4 依次划开顶层胶带', icon: 'textures/asmr/tool_cutter', sfx: 'sfx_tape' },
                { id: 'dryer', name: '拧紧锤', role: '逐一敲紧内部家具卡扣', icon: 'textures/asmr/build_hammer', sfx: 'sfx_hammer' },
                { id: 'soap', name: '养护蜡', role: '涂抹木质养护蜡去灰尘', icon: 'textures/asmr/tool_soap', sfx: 'sfx_bubble' },
                { id: 'shower', name: '抛光巾', role: '仔细擦亮木面闪耀如新', icon: 'textures/asmr/tool_cloth', sfx: 'sfx_pickup' },
            ];
        } else if (this.level.mode === 'asmr_cake') {
            this.tools = [
                { id: 'soap', name: '奶油袋', role: '先在 5 处标记挤满松软奶油', icon: 'textures/asmr/tool_soap', sfx: 'sfx_bubble' },
                { id: 'brush', name: '裱花勺', role: '抹平奶油并放上新鲜草莓', icon: 'textures/asmr/tool_brush', sfx: 'sfx_place' },
                { id: 'dryer', name: '烘焙灯', role: '温柔定型烤出焦糖香气', icon: 'textures/asmr/tool_dryer', sfx: 'sfx_dryer' },
                { id: 'shower', name: '丝带盒', role: '最后为蛋糕系上粉红蝴蝶结！', icon: 'textures/asmr/tool_ribbon', sfx: 'sfx_tape' },
            ];
        } else if (this.level.mode === 'asmr_garden') {
            this.tools = [
                { id: 'brush', name: '小花铲', role: '先清理杂草并松动泥土', icon: 'textures/asmr/tool_brush', sfx: 'sfx_place' },
                { id: 'soap', name: '营养土', role: '在松好的土坑埋入营养肥', icon: 'textures/asmr/tool_soap', sfx: 'sfx_bubble' },
                { id: 'shower', name: '小花洒', role: '细细浇透晨露唤醒花芽', icon: 'textures/asmr/tool_shower', sfx: 'sfx_water' },
                { id: 'dryer', name: '暖阳灯', role: '晒暖露珠让星愿花绽放！', icon: 'textures/asmr/tool_dryer', sfx: 'sfx_harvest' },
            ];
        } else {
            // Default 4-tool puzzle cleaning kit for Furniture Deep Clean, Cat Wash Spa, and Onsen!
            this.tools = [
                { id: 'brush', name: '粘毛梳', role: '① 先清除表层毛团/树叶杂物', icon: 'textures/asmr/tool_brush', sfx: 'sfx_pickup' },
                { id: 'soap', name: '清洁泡', role: '② 涂抹顽固泥垢/爪印软化起泡', icon: 'textures/asmr/tool_soap', sfx: 'sfx_bubble' },
                { id: 'shower', name: '温花洒', role: '③ 冲净厚厚泡沫露出水珠', icon: 'textures/asmr/tool_shower', sfx: 'sfx_water' },
                { id: 'dryer', name: '暖风干', role: '④ 逐颗烘干水珠闪耀完工！', icon: 'textures/asmr/tool_dryer', sfx: 'sfx_dryer' },
            ];
        }
    }

    private buildHUD(): void {
        // Top Header Bar
        const topPanel = createUINode('TopBar', this.hudLayer);
        topPanel.setPosition(0, 565, 0);
        drawRoundedPanel(topPanel, 676, 108, 28, COLORS.cream, COLORS.outline, 4, true);

        createCozyButton(topPanel, '返回', 94, 56, COLORS.pinkSoft, () => this.cbs.onBackHome(), -276, 0, 21);
        createLabel(topPanel, this.level.title, 25, COLORS.textDark, -18, 20, true, 400);
        this.progressLabel = createLabel(topPanel, '益智工序进度：0%', 20, COLORS.textMuted, -18, -18, true);

        // Smart Puzzle Hint button (points out which tool & which unblocked spot to work on next!)
        createCozyButton(topPanel, '💡提示', 102, 56, COLORS.gold, () => this.triggerSmartPuzzleHint(), 272, 0, 20);

        // Step & Puzzle Strategy Banner
        const infoCard = createUINode('InfoCard', this.hudLayer);
        infoCard.setPosition(0, 428, 0);
        drawRoundedPanel(infoCard, 650, 120, 26, new Color(255, 252, 245, 244), COLORS.outline, 3.5, true);

        this.stageTitleLabel = createLabel(infoCard, '🧩 观察遮挡顺序，选对下方工具仔细清理！', 22, COLORS.textDark, 0, 28, true, 610);
        this.toolDescLabel = createLabel(infoCard, '', 19, new Color(206, 98, 52, 255), 0, -4, true, 610);

        const pbBg = createUINode('ProgressBg', infoCard);
        pbBg.setPosition(0, -38, 0);
        drawRoundedPanel(pbBg, 540, 22, 10, COLORS.woodSlot, COLORS.outline, 2.5, false);
        const pbFill = createUINode('ProgressFill', pbBg);
        this.progressFillGfx = pbFill.addComponent(Graphics);

        // Bottom Interactive 4-Tool Selector Dock
        const dock = createUINode('ToolDock', this.hudLayer);
        dock.setPosition(0, -515, 0);
        drawRoundedPanel(dock, 668, 168, 30, COLORS.cream, COLORS.outline, 4, true);
        const dockTip = this.level.mode === 'asmr_cake'
            ? '👆 点击切换工具 · 按【奶油→草莓→烘焙→系丝带】顺序细心制作！'
            : this.level.mode === 'asmr_unbox'
                ? '👆 点击切换工具 · 按【划胶带→敲卡扣→涂养护蜡→抛光】顺序组装！'
                : this.level.mode === 'asmr_garden'
                    ? '👆 点击切换工具 · 按【除草→施肥→浇水→暖阳绽放】顺序培育！'
                    : '👆 点击切换工具 · 按【表层→软化→冲洗→烘干】顺序逐点细擦！';
        createLabel(dock, dockTip, 18, COLORS.textMuted, 0, -56, true, 630);

        this.tools.forEach((t, idx) => {
            const tx = -234 + idx * 156;
            const slot = createUINode(`ToolBtn_${t.id}`, dock);
            slot.setPosition(tx, 14, 0);
            drawRoundedPanel(slot, 140, 102, 22, COLORS.warmPanel, COLORS.outline, 3, true);
            createSpriteNode(slot, t.icon, 64, 64, 0, 12);
            createLabel(slot, t.name, 19, COLORS.textDark, 0, -32, true);

            slot.on(Node.EventType.TOUCH_END, () => {
                AudioManager.instance.playSfx('sfx_btn');
                this.selectTool(t.id, true);
            });
            this.toolButtons.set(t.id, slot);
        });
    }

    private selectTool(toolId: ToolId, showToast: boolean): void {
        this.selectedTool = toolId;
        const spec = this.tools.find(t => t.id === toolId)!;

        this.toolButtons.forEach((node, id) => {
            const active = id === toolId;
            drawRoundedPanel(
                node,
                140,
                102,
                22,
                active ? new Color(255, 222, 152, 255) : COLORS.warmPanel,
                active ? COLORS.pink : COLORS.outline,
                active ? 5 : 3,
                true
            );
            tween(node).to(0.1, { scale: active ? new Vec3(1.06, 1.06, 1) : new Vec3(0.96, 0.96, 1) }).start();
        });

        if (this.toolDescLabel) {
            this.toolDescLabel.string = `当前工具【${spec.name}】：${spec.role}`;
        }

        if (this.toolCursorNode && this.toolCursorNode.isValid) {
            this.toolCursorNode.destroy();
        }
        this.toolCursorNode = createSpriteNode(this.fxLayer, spec.icon, 92, 92, 210, -230);
        const op = this.toolCursorNode.addComponent(UIOpacity);
        op.opacity = 195;

        if (showToast) {
            spawnFloatText(this.fxLayer, `切换工具：${spec.name}`, 0, -370, COLORS.textDark, 21);
        }
    }

    private buildStageAndPuzzleTargets(): void {
        // Stage Mat
        const mat = createUINode('StageMat', this.stageLayer);
        mat.setPosition(0, -15, 0);
        drawRoundedPanel(mat, 616, 626, 42, new Color(255, 250, 240, 248), COLORS.outline, 5, true);
        const inner = createUINode('StageInner', mat);
        drawRoundedPanel(inner, 576, 586, 34, new Color(255, 242, 224, 255), null, 0, false);

        if (this.level.mode === 'asmr_spa') {
            this.mainSubjectNode = createSpriteNode(this.stageLayer, 'textures/cats/cat_orange_dirty', 390, 390, 0, -20);
            this.buildLayeredCleaningPuzzle('spa');
        } else if (this.level.mode === 'asmr_unbox') {
            this.mainSubjectNode = createSpriteNode(this.stageLayer, 'textures/asmr/cardboard_box', 430, 350, 0, -25);
            this.buildUnboxingOrderPuzzle();
        } else if (this.level.mode === 'asmr_onsen') {
            this.mainSubjectNode = createSpriteNode(this.stageLayer, 'textures/furniture/furn_onsen_pool_s0', 430, 300, 0, -25);
            this.buildLayeredCleaningPuzzle('onsen');
        } else if (this.level.mode === 'asmr_garden') {
            this.mainSubjectNode = createSpriteNode(this.stageLayer, 'textures/garden/crop_sprout', 330, 330, 0, -25);
            this.buildGardenPuzzle();
        } else if (this.level.mode === 'asmr_cake') {
            this.mainSubjectNode = createSpriteNode(this.stageLayer, 'textures/items/item_matcha_cake', 360, 360, 0, -20);
            this.buildCakeRecipePuzzle();
        } else {
            // asmr_clean: Furniture Deep Cleaning Puzzle (most requested!)
            this.mainSubjectNode = createSpriteNode(this.stageLayer, 'textures/furniture/furn_shelf_s0', 350, 440, 0, -18);
            this.buildLayeredCleaningPuzzle('furniture');
        }

        // Compute total work units (counting multi-stage transforms!)
        this.totalWorkUnits = 0;
        this.completedWorkUnits = 0;
        for (const t of this.targets) {
            this.totalWorkUnits += this.countTargetStages(t);
        }
    }

    private countTargetStages(t: PuzzleTarget): number {
        if (t.kind === 'mud') return 3;      // mud(soap) -> foam(shower) -> water(dryer)
        if (t.kind === 'screw') return 3;    // screw(dryer) -> wax(soap) -> polish(shower)
        if (t.kind === 'cream') return 3;    // cream(soap) -> petal(brush) -> bake(dryer)
        if (t.kind === 'foam') return 2;
        return 1;
    }

    /**
     * Multi-layer puzzle cleaning:
     * - Some stubborn mud stains are COVERED by tangled furballs/leaves (blockedByIds)!
     * - Player must FIRST use [粘毛梳] to clear covering furballs,
     *   THEN switch to [清洁泡] to scrub dry mud into soft foam,
     *   THEN switch to [温花洒] to rinse foam into water droplets,
     *   FINALLY switch to [暖风干] to dry water droplets to a sparkle!
     * Each spot requires genuine deliberate scrubbing (~0.7s) instead of instant swipe-past!
     */
    private buildLayeredCleaningPuzzle(theme: 'furniture' | 'spa' | 'onsen'): void {
        const coords: [number, number, boolean][] = [
            [-120, 125, true],   // Covered by furball!
            [115, 118, false],
            [-130, -22, false],
            [12, 8, true],       // Center big stain covered by furball!
            [125, -35, true],    // Covered by furball!
            [-95, -165, false],
            [95, -160, false],
        ];

        coords.forEach(([x, y, hasCoveringFur], idx) => {
            const mudId = `mud_${idx}`;
            const furId = `fur_${idx}`;

            // Underlying 3-stage stubborn stain: mud (soap) -> foam (shower) -> water (dryer)
            this.addTarget({
                id: mudId,
                kind: 'mud',
                x,
                y,
                radius: 56,
                requiredTool: 'soap',
                wrongToolHint: '干结污垢太硬啦！请先选【清洁泡】仔细打圈起泡软化~',
                blockedByIds: hasCoveringFur ? [furId] : [],
                hp: 100,
                maxHp: 100,
                done: false,
                nextStage: {
                    kind: 'foam',
                    requiredTool: 'shower',
                    wrongToolHint: '已经起泡软化啦！换成【温花洒】把泡沫冲干净~',
                    maxHp: 100,
                },
            });

            if (hasCoveringFur) {
                this.addTarget({
                    id: furId,
                    kind: 'fur',
                    x: x + (idx % 2 === 0 ? -8 : 8),
                    y: y + 8,
                    radius: 52,
                    requiredTool: 'brush',
                    wrongToolHint: theme === 'spa' ? '先用【粘毛梳】把缠住的草叶毛结梳掉哦~' : '表面缠着顽固猫毛团！先换【粘毛梳】清理它~',
                    blockedByIds: [],
                    hp: 100,
                    maxHp: 100,
                    done: false,
                });
            }
        });
    }

    /**
     * Sequential tape overlap puzzle (Tape 1 covers Tape 2 covers Tape 3 covers Tape 4!)
     * -> reveals furniture -> screw assembly -> wax & polish!
     */
    private buildUnboxingOrderPuzzle(): void {
        // 4 clearly spaced overlapping tapes with strict peel order 1 -> 2 -> 3 -> 4 (no accidental mis-taps!)
        const tapeSpecs: [number, number, number][] = [
            [0, 112, 1],
            [0, 36, 2],
            [0, -40, 3],
            [0, -116, 4],
        ];
        tapeSpecs.forEach(([x, y, order]) => {
            this.addTarget({
                id: `tape_${order}`,
                kind: 'tape',
                x,
                y,
                radius: 56,
                requiredTool: 'brush',
                wrongToolHint: '请选【拆箱刀】按编号顺序 1→4 仔细划开胶带~',
                blockedByIds: order > 1 ? [`tape_${order - 1}`] : [],
                hp: 100,
                maxHp: 100,
                done: false,
                orderBadge: order,
            });
        });

        // 4 assembly screws locked until all 4 tapes are peeled!
        // Uses ALL 4 tools in strict logical order: 拆箱刀(brush) -> 拧紧锤(dryer) -> 养护蜡(soap) -> 抛光巾(shower)
        const screwPos: [number, number][] = [[-125, 95], [125, 95], [-125, -110], [125, -110]];
        screwPos.forEach(([x, y], idx) => {
            this.addTarget({
                id: `screw_${idx}`,
                kind: 'screw',
                x,
                y,
                radius: 54,
                requiredTool: 'dryer',
                wrongToolHint: '胶带划完啦！换【拧紧锤】逐个敲紧零件卡扣~',
                blockedByIds: ['tape_4'],
                hp: 100,
                maxHp: 100,
                done: false,
                nextStage: {
                    kind: 'polish',
                    requiredTool: 'soap',
                    wrongToolHint: '零件装紧啦！换【养护蜡】涂抹养护木面~',
                    maxHp: 100,
                },
            });
        });
    }

    private buildCakeRecipePuzzle(): void {
        // Uses ALL 4 tools cleanly: 奶油袋(soap) -> 裱花勺(brush) -> 烘焙灯(dryer) -> 丝带盒(shower)!
        const spots: [number, number][] = [[-112, 92], [112, 92], [0, 8], [-108, -108], [108, -108]];
        const creamIds: string[] = [];
        spots.forEach(([x, y], idx) => {
            const cid = `cream_${idx}`;
            creamIds.push(cid);
            this.addTarget({
                id: cid,
                kind: 'cream',
                x,
                y,
                radius: 58,
                requiredTool: 'soap',
                wrongToolHint: '第1步：先选【奶油袋】把5处奶油打底挤满！',
                blockedByIds: [],
                hp: 100,
                maxHp: 100,
                done: false,
                nextStage: {
                    kind: 'petal',
                    requiredTool: 'brush',
                    wrongToolHint: '奶油挤好啦！换【裱花勺】抹平并放上草莓装饰~',
                    maxHp: 100,
                },
            });
        });

        // Final 4th-tool finale: tie the pink satin gift ribbon once all 5 cake spots are baked!
        this.addTarget({
            id: 'cake_ribbon',
            kind: 'ribbon',
            x: 0,
            y: -172,
            radius: 64,
            requiredTool: 'shower',
            wrongToolHint: '蛋糕烤香啦！最后换【丝带盒】系上粉红蝴蝶结封箱！',
            blockedByIds: creamIds,
            hp: 100,
            maxHp: 100,
            done: false,
        });
    }

    private buildGardenPuzzle(): void {
        const spots: [number, number][] = [[-115, 70], [115, 70], [0, -10], [-105, -115], [105, -115]];
        spots.forEach(([x, y], idx) => {
            const weedId = `weed_${idx}`;
            const soilId = `soil_${idx}`;
            this.addTarget({
                id: weedId,
                kind: 'fur',
                x,
                y,
                radius: 54,
                requiredTool: 'brush',
                wrongToolHint: '先选【小花铲】铲除杂草并松松泥土！',
                blockedByIds: [],
                hp: 100,
                maxHp: 100,
                done: false,
            });
            this.addTarget({
                id: soilId,
                kind: 'mud',
                x,
                y,
                radius: 56,
                requiredTool: 'soap',
                wrongToolHint: '土松好啦！换【营养土】埋入魔法花肥~',
                blockedByIds: [weedId],
                hp: 100,
                maxHp: 100,
                done: false,
                nextStage: {
                    kind: 'foam',
                    requiredTool: 'shower',
                    wrongToolHint: '换【小花洒】细细浇水滋润花芽！',
                    maxHp: 100,
                },
            });
        });
    }

    private addTarget(spec: Omit<PuzzleTarget, 'node'>): void {
        const node = createUINode(`Target_${spec.id}`, this.targetLayer);
        node.setPosition(spec.x, spec.y, 0);
        const t: PuzzleTarget = { ...spec, node };
        this.targets.push(t);
        this.renderTargetVisual(t);
    }

    private isTargetBlocked(t: PuzzleTarget): boolean {
        for (const bid of t.blockedByIds) {
            const blocker = this.targets.find(x => x.id === bid);
            if (blocker && !blocker.done) return true;
        }
        return false;
    }

    private renderTargetVisual(t: PuzzleTarget): void {
        t.node.removeAllChildren();
        if (t.done) return;

        const blocked = this.isTargetBlocked(t);
        const pct = Math.max(0.15, t.hp / t.maxHp);
        t.node.setScale(0.65 + 0.35 * pct, 0.65 + 0.35 * pct, 1);

        const gNode = createUINode('Gfx', t.node);
        const g = gNode.addComponent(Graphics);

        if (t.kind === 'fur') {
            // Tangled fluffy cat furball / dry leaves cluster
            g.fillColor = new Color(188, 134, 88, 240);
            g.circle(-14, -4, 24);
            g.circle(14, -6, 22);
            g.circle(0, 14, 25);
            g.fill();
            g.strokeColor = COLORS.outline;
            g.lineWidth = 3.5;
            g.circle(0, 2, 34);
            g.stroke();
            createLabel(t.node, '毛团', 16, COLORS.white, 0, 0, true);
        } else if (t.kind === 'mud') {
            // Stubborn dark brown grime / cat paw stain
            g.fillColor = blocked ? new Color(128, 96, 74, 150) : new Color(132, 94, 68, 230);
            g.circle(0, 0, 38);
            g.circle(-22, 16, 18);
            g.circle(24, -14, 16);
            g.fill();
            g.strokeColor = COLORS.outline;
            g.lineWidth = 3;
            g.circle(0, 0, 38);
            g.stroke();
            createLabel(t.node, blocked ? '🔒污垢' : '污垢', 16, COLORS.white, 0, 0, true);
        } else if (t.kind === 'foam') {
            // Soft bubbly white soap foam ready to rinse!
            createSpriteNode(t.node, 'textures/asmr/bubble', 78, 78, -10, 6);
            createSpriteNode(t.node, 'textures/asmr/bubble', 64, 64, 18, -8);
            createLabel(t.node, '待冲洗', 15, new Color(68, 132, 184, 255), 0, -2, true);
        } else if (t.kind === 'water') {
            // Sparkling wet water droplets waiting for warm dryer!
            g.fillColor = new Color(138, 212, 252, 225);
            g.circle(-12, 8, 18);
            g.circle(16, -6, 22);
            g.circle(-6, -18, 14);
            g.fill();
            g.strokeColor = new Color(76, 154, 208, 255);
            g.lineWidth = 3;
            g.circle(16, -6, 22);
            g.stroke();
            createLabel(t.node, '水珠', 15, COLORS.white, 6, -4, true);
        } else if (t.kind === 'tape') {
            const strip = createSpriteNode(t.node, 'textures/asmr/tape_strip', 330, 48, 0, 0);
            if (blocked) {
                const sp = strip.getComponent(Sprite);
                if (sp) sp.color = new Color(195, 185, 175, 220);
            }
            createLabel(t.node, blocked ? `🔒胶带 #${t.orderBadge}` : `✂️ 划开胶带 #${t.orderBadge}`, 18, COLORS.textDark, 0, 0, true);
        } else if (t.kind === 'screw') {
            drawRoundedPanel(t.node, 74, 74, 34, blocked ? new Color(210, 204, 198, 200) : COLORS.gold, COLORS.outline, 3.5, true);
            createLabel(t.node, blocked ? '🔒' : '🔩敲紧', 18, COLORS.textDark, 0, 0, true);
        } else if (t.kind === 'polish') {
            g.fillColor = new Color(255, 242, 188, 225);
            g.circle(0, 0, 34);
            g.fill();
            g.strokeColor = COLORS.outline;
            g.lineWidth = 3;
            g.circle(0, 0, 34);
            g.stroke();
            createLabel(t.node, this.level.mode === 'asmr_cake' ? '🔥烤香' : '🧴涂蜡', 16, COLORS.textDark, 0, 0, true);
        } else if (t.kind === 'shine') {
            g.fillColor = new Color(188, 242, 224, 225);
            g.circle(0, 0, 35);
            g.fill();
            g.strokeColor = COLORS.outline;
            g.lineWidth = 3;
            g.circle(0, 0, 35);
            g.stroke();
            createLabel(t.node, '✨抛光', 16, COLORS.textDark, 0, 0, true);
        } else if (t.kind === 'ribbon') {
            drawRoundedPanel(t.node, 152, 54, 22, blocked ? new Color(216, 210, 204, 210) : COLORS.pink, COLORS.outline, 3.5, true);
            createLabel(t.node, blocked ? '🔒待烤好系丝带' : '🎀 系上丝带！', 17, blocked ? COLORS.textMuted : COLORS.white, 0, 0, true);
        } else if (t.kind === 'cream') {
            g.fillColor = new Color(255, 250, 238, 230);
            g.circle(0, 0, 36);
            g.fill();
            g.strokeColor = new Color(224, 178, 134, 255);
            g.lineWidth = 3.5;
            g.circle(0, 0, 36);
            g.stroke();
            createLabel(t.node, '挤奶油', 16, COLORS.textDark, 0, 0, true);
        } else if (t.kind === 'petal') {
            g.fillColor = new Color(255, 168, 186, 235);
            g.circle(0, 0, 34);
            g.fill();
            g.strokeColor = COLORS.outline;
            g.lineWidth = 3;
            g.circle(0, 0, 34);
            g.stroke();
            createLabel(t.node, '🍓装饰', 16, COLORS.white, 0, 0, true);
        }

        // Circular progress arc around active spot while scrubbing so player FEELS deliberate cleaning effort!
        if (!blocked && t.hp < t.maxHp) {
            const rNode = createUINode('ProgressRing', t.node);
            const rg = rNode.addComponent(Graphics);
            const doneFrac = 1 - t.hp / t.maxHp;
            rg.strokeColor = COLORS.mint;
            rg.lineWidth = 7;
            rg.arc(0, 0, 44, Math.PI / 2, Math.PI / 2 - Math.PI * 2 * doneFrac, false);
            rg.stroke();
            t.ringGfx = rg;
        }
    }

    private bindTouch(): void {
        this.root.on(Node.EventType.TOUCH_START, this.onTouch, this);
        this.root.on(Node.EventType.TOUCH_MOVE, this.onTouch, this);
    }

    private onTouch(e: EventTouch): void {
        if (this.finished) return;
        const uiLoc = e.getUILocation();
        const tf = this.root.getComponent(UITransform)!;
        const local = tf.convertToNodeSpaceAR(new Vec3(uiLoc.x, uiLoc.y, 0));

        // Only work inside stage mat
        if (Math.abs(local.x) > 295 || local.y > 295 || local.y < -320) return;

        if (this.toolCursorNode && this.toolCursorNode.isValid) {
            this.toolCursorNode.setPosition(local.x + 28, local.y - 16, 0);
        }

        // Find topmost uncompleted target under finger (precise rect hit-test for tapes!)
        const hitList = this.targets.filter(t => {
            if (t.done) return false;
            if (t.kind === 'tape') {
                return Math.abs(local.x - t.x) <= 172 && Math.abs(local.y - t.y) <= 30;
            }
            if (t.kind === 'ribbon') {
                return Math.abs(local.x - t.x) <= 84 && Math.abs(local.y - t.y) <= 36;
            }
            return Math.hypot(local.x - t.x, local.y - t.y) <= t.radius + 14;
        });
        if (hitList.length === 0) return;

        // Prioritize unblocked target on top (e.g., furball covering mud)
        const target = hitList.find(t => !this.isTargetBlocked(t)) || hitList[0];

        if (this.isTargetBlocked(target)) {
            this.showRateLimitedTip('🔒 被表层障碍压住啦！请先清理覆盖在上面的毛团/顶层胶带~', target.x, target.y);
            this.shakeTarget(target);
            return;
        }

        // Puzzle check: MUST use the right tool!
        if (this.selectedTool !== target.requiredTool) {
            this.showRateLimitedTip(target.wrongToolHint, 0, 265);
            this.shakeTarget(target);
            return;
        }

        // Clear initial guide hand once player makes real progress
        if (this.guideHandNode && this.guideHandNode.isValid) {
            this.guideHandNode.destroy();
            this.guideHandNode = null;
        }

        // Deliberate, satisfying scrub pacing (~14-18 move ticks or ~0.7s per spot — NEVER instant!)
        const scrubPower = e.type === Node.EventType.TOUCH_START ? 10 : 5.5;
        target.hp = Math.max(0, target.hp - scrubPower);

        const now = Date.now();
        if (now - this.lastSfxTime > 240) {
            this.lastSfxTime = now;
            const spec = this.tools.find(x => x.id === this.selectedTool);
            if (spec) AudioManager.instance.playSfx(spec.sfx, 0.85);
        }

        if (Math.random() < 0.28) {
            spawnSparkles(this.fxLayer, local.x, local.y, 3, target.kind === 'foam' ? '#BAE4FC' : '#FFE082');
        }

        if (target.hp <= 0) {
            this.advanceTargetStage(target);
        } else {
            this.renderTargetVisual(target);
        }
    }

    private advanceTargetStage(t: PuzzleTarget): void {
        this.completedWorkUnits++;
        AudioManager.instance.playMatchCombo(Math.min(6, (this.completedWorkUnits % 6) + 1));
        spawnSparkles(this.fxLayer, t.x, t.y, 12, '#FFD452');

        if (t.nextStage) {
            // Transform into next cleaning stage (mud -> foam -> water!)
            const nxt = t.nextStage;
            t.kind = nxt.kind;
            t.requiredTool = nxt.requiredTool;
            t.wrongToolHint = nxt.wrongToolHint;
            t.maxHp = nxt.maxHp;
            t.hp = nxt.maxHp;

            // Chain multi-stage puzzles accurately!
            if (t.kind === 'foam') {
                t.nextStage = {
                    kind: 'water',
                    requiredTool: 'dryer',
                    wrongToolHint: this.level.mode === 'asmr_garden'
                        ? '浇透晨露啦！最后选【暖阳灯】晒暖花芽绽放~'
                        : '冲干净啦！最后选【暖风干】烘干晶莹水珠~',
                    maxHp: 100,
                };
            } else if (t.kind === 'polish' && t.requiredTool === 'soap') {
                // Unboxing stage 3 -> stage 4 final shine!
                t.nextStage = {
                    kind: 'shine',
                    requiredTool: 'shower',
                    wrongToolHint: '养护蜡涂好啦！最后换【抛光巾】擦得闪闪发亮！',
                    maxHp: 100,
                };
            } else if (t.kind === 'petal') {
                // Cake stage 2 -> stage 3 warm bake!
                t.nextStage = {
                    kind: 'polish',
                    requiredTool: 'dryer',
                    wrongToolHint: '草莓放好啦！最后选【烘焙灯】温柔烤香定型！',
                    maxHp: 100,
                };
            } else {
                t.nextStage = undefined;
            }
            this.renderTargetVisual(t);
        } else {
            t.done = true;
            this.renderTargetVisual(t);

            // Re-render any targets that were blocked by this target (unlocks them visually!)
            for (const other of this.targets) {
                if (!other.done && other.blockedByIds.indexOf(t.id) !== -1) {
                    this.renderTargetVisual(other);
                    spawnSparkles(this.fxLayer, other.x, other.y, 6, '#94CE86');
                }
            }

            // Reveal fresh box interior once all 4 tapes are peeled in unboxing mode!
            if (this.level.mode === 'asmr_unbox' && t.id === 'tape_4' && this.mainSubjectNode) {
                const sp = this.mainSubjectNode.getComponent(Sprite);
                AssetManager.loadSpriteFrame('textures/furniture/furn_plant_s0', sf => {
                    if (sf && sp && sp.isValid) {
                        sp.spriteFrame = sf;
                        ensureUITransform(this.mainSubjectNode!, 300, 380);
                    }
                });
                spawnFloatText(this.fxLayer, '📦 快递箱打开啦！快换【拧紧锤】组装零件~', 0, 260, COLORS.textDark, 23);
            }
        }

        // Update cat/flower visual transformation milestones!
        this.updateSubjectVisualMilestone();
        this.updateProgressUI();

        // Check full completion!
        if (this.targets.every(x => x.done)) {
            this.finishLevel();
        }
    }

    private updateSubjectVisualMilestone(): void {
        const ratio = this.totalWorkUnits > 0 ? this.completedWorkUnits / this.totalWorkUnits : 0;
        if (!this.mainSubjectNode) return;
        const sp = this.mainSubjectNode.getComponent(Sprite);
        if (!sp) return;

        if (this.level.mode === 'asmr_spa') {
            if (ratio >= 0.95) {
                AssetManager.loadSpriteFrame('textures/cats/cat_orange_happy', sf => {
                    if (sf && sp.isValid) sp.spriteFrame = sf;
                });
            } else if (ratio >= 0.55) {
                AssetManager.loadSpriteFrame('textures/cats/cat_orange', sf => {
                    if (sf && sp.isValid) sp.spriteFrame = sf;
                });
            }
        } else if (this.level.mode === 'asmr_garden' && ratio >= 0.65) {
            AssetManager.loadSpriteFrame('textures/garden/crop_starflower', sf => {
                if (sf && sp.isValid) sp.spriteFrame = sf;
            });
        }
    }

    private updateProgressUI(): void {
        const pct = this.totalWorkUnits > 0 ? Math.min(1, this.completedWorkUnits / this.totalWorkUnits) : 0;
        if (this.progressLabel) {
            this.progressLabel.string = `精细工序：${this.completedWorkUnits} / ${this.totalWorkUnits} (${Math.round(pct * 100)}%)`;
        }
        if (this.progressFillGfx) {
            this.progressFillGfx.clear();
            const w = Math.max(18, 532 * pct);
            if (pct > 0.01) {
                this.progressFillGfx.fillColor = COLORS.mint;
                this.progressFillGfx.roundRect(-266, -8, w, 16, 7);
                this.progressFillGfx.fill();
            }
        }

        // Dynamically show how many spots remain for the currently active tool or hint next tool
        const activeSpots = this.targets.filter(t => !t.done && !this.isTargetBlocked(t));
        const hasMatchForCurTool = activeSpots.some(t => t.requiredTool === this.selectedTool);
        if (this.stageTitleLabel && activeSpots.length > 0) {
            if (hasMatchForCurTool) {
                const count = activeSpots.filter(t => t.requiredTool === this.selectedTool).length;
                const spec = this.tools.find(x => x.id === this.selectedTool)!;
                this.stageTitleLabel.string = `✨ 当前【${spec.name}】可处理 ${count} 处目标，请细心打圈擦拭~`;
            } else {
                const neededTool = this.tools.find(x => x.id === activeSpots[0].requiredTool);
                this.stageTitleLabel.string = `🧩 这一阶段清理完毕！请思考并切换下方【${neededTool?.name || '合适工具'}】~`;
            }
        }
    }

    private triggerSmartPuzzleHint(): void {
        if (this.finished) return;
        const target = this.targets.find(t => !t.done && !this.isTargetBlocked(t));
        if (!target) return;

        const needed = this.tools.find(x => x.id === target.requiredTool)!;
        if (this.selectedTool !== target.requiredTool) {
            this.selectTool(target.requiredTool, false);
        }
        if (this.guideHandNode && this.guideHandNode.isValid) {
            this.guideHandNode.destroy();
        }
        this.guideHandNode = createGuideHand(
            this.fxLayer,
            target.x - 28,
            target.y,
            target.x + 28,
            target.y,
            `用【${needed.name}】在这里仔细来回擦拭！`
        );
        spawnFloatText(this.fxLayer, `💡 已自动切换【${needed.name}】并标出目标！`, 0, 275, COLORS.textDark, 22);
    }

    private spawnFirstHintHand(): void {
        const first =
            this.targets.find(t => !t.done && !this.isTargetBlocked(t) && t.requiredTool === this.selectedTool) ||
            this.targets.find(t => !t.done && !this.isTargetBlocked(t));
        if (!first) return;
        const needed = this.tools.find(x => x.id === first.requiredTool);
        const guideCap = this.level.mode === 'asmr_cake'
            ? `先用【${needed?.name || '奶油袋'}】挤满奶油，再按步骤裱花烘焙~`
            : this.level.mode === 'asmr_unbox'
                ? `先用【${needed?.name || '拆箱刀'}】按 1→4 顺序划开胶带~`
                : this.level.mode === 'asmr_garden'
                    ? `先用【${needed?.name || '小花铲'}】铲除杂草，再施肥浇水~`
                    : `先用【${needed?.name || '工具'}】清除表层障碍，再换工具处理！`;
        this.guideHandNode = createGuideHand(
            this.fxLayer,
            first.x - 32,
            first.y,
            first.x + 32,
            first.y,
            guideCap
        );
    }

    private showRateLimitedTip(msg: string, x: number, y: number): void {
        const now = Date.now();
        if (now - this.lastHintTime < 1100) return;
        this.lastHintTime = now;
        AudioManager.instance.playSfx('sfx_btn', 0.6);
        spawnFloatText(this.fxLayer, msg, x, y, new Color(216, 86, 46, 255), 21);
    }

    private shakeTarget(t: PuzzleTarget): void {
        tween(t.node).stop();
        tween(t.node)
            .to(0.05, { position: new Vec3(t.x + 8, t.y, 0) })
            .to(0.05, { position: new Vec3(t.x - 8, t.y, 0) })
            .to(0.05, { position: new Vec3(t.x, t.y, 0) })
            .start();
    }

    private finishLevel(): void {
        if (this.finished) return;
        this.finished = true;
        AudioManager.instance.playSfx('sfx_win');
        AudioManager.instance.playSfx('sfx_meow');
        spawnSparkles(this.fxLayer, 0, 0, 26, '#FFD452');

        let bonusMsg = '✨ 深度精细护理 100% 焕然一新！';
        if (this.level.asmr?.rewardCatId) {
            if (SaveManager.instance.unlockCat(this.level.asmr.rewardCatId)) {
                bonusMsg = '🐱 新猫咪已欢喜入住你的庄园啦！';
            }
        }
        if (this.level.asmr?.rewardFurnitureId) {
            SaveManager.instance.grantFurnitureFree(this.level.asmr.rewardFurnitureId);
            bonusMsg = '🎉 新家具已免费送进你的庄园！';
        }

        spawnFloatText(this.fxLayer, bonusMsg, 0, 200, COLORS.textDark, 26);
        tween(this.root).delay(0.95).call(() => this.cbs.onWin(12)).start();
    }
}
