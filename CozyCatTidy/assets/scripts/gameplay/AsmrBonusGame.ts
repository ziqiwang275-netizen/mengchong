import {
    Color,
    EventTouch,
    Graphics,
    Label,
    Mask,
    Node,
    Sprite,
    tween, Tween,
    UIOpacity,
    UITransform,
    Vec2,
    Vec3,
} from 'cc';
import { AssetManager } from '../core/AssetManager';
import { AudioManager } from '../core/AudioManager';
import { getChapterTheme, openingBackdrop, getSpaCat, PARTY_LEVEL, stageArt } from '../core/GameConfig';
import { CAKE_SPOTS, createPartyCake, decorateCake } from '../ui/CakeParty';
import { SaveManager } from '../core/SaveManager';
import { LevelDef } from '../core/Types';
import {
    COLORS,
    pin, touchTarget, gestureDistance,
    createCozyButton,
    createGuideHand,
    createLabel,
    createSpriteNode,
    createUINode,
    drawPaperPanel,
    createLevelHeading,
    drawRoundedPanel,
    ensureUITransform,
    spawnSparkles,
} from '../ui/UIHelper';
import { GameplayCallbacks } from './ShelfSortGame';

type ToolId = 'brush' | 'soap' | 'shower' | 'dryer';

const GARDEN_STEPS = {
    fur: ['weed', '除草'], mud: ['hole', '施肥'], foam: ['seed', '浇水'], water: ['shoot', '暖阳'],
} as const;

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

// The same tool id can mean a comb, a blade or a spade. Follow the actual material.
const STROKES: Partial<Record<LevelDef['mode'], Partial<Record<PuzzleTarget['kind'], string>>>> = {
    asmr_spa: { fur: 'comb', mud: 'suds', foam: 'rinse', water: 'air' },
    asmr_clean: { fur: 'comb', mud: 'wipe', foam: 'rinse', water: 'air' },
    asmr_unbox: { tape: 'slice', polish: 'wax', shine: 'buff' },
    asmr_onsen: { fur: 'comb', mud: 'suds', foam: 'ripple', water: 'air' },
    asmr_garden: { fur: 'spade', mud: 'soil', foam: 'sprinkle', water: 'sun' },
    asmr_cake: { cream: 'pipe', petal: 'smooth', polish: 'bake', ribbon: 'satin' },
};

export class AsmrBonusGame {
    private root: Node;
    private level: LevelDef;
    private readonly illustrated: boolean;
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
    private lastFinishSound = 0;
    private lastHintTime = 0;
    private stroke: { id: number; point: Vec2; worked: boolean } | null = null;
    private tipTime = 0;
    private finished = false;

    private stageTitleLabel: Label | null = null;
    private toolDescLabel: Label | null = null;
    private progressLabel: Label | null = null;
    private progressFillGfx: Graphics | null = null;
    private toolCursorNode: Node | null = null;
    private mainSubjectNode: Node | null = null;
    private guideHandNode: Node | null = null;
    private partyCake?: Node;
    private readonly illustratedCake: boolean;
    private get archive(): boolean {
        return this.level.mode === 'asmr_unbox' && !!stageArt(this.level)?.library;
    }

    private get studioWindow(): boolean {
        return this.level.mode === 'asmr_clean' && !!stageArt(this.level)?.studio;
    }

    private get illustratedBathOrGarden(): boolean {
        return this.illustrated && (this.level.mode === 'asmr_onsen' || this.level.mode === 'asmr_garden');
    }

    public get finishedCake(): Node | undefined {
        return this.finished ? this.partyCake : undefined;
    }

    constructor(parent: Node, level: LevelDef, cbs: GameplayCallbacks) {
        this.level = level;
        const backdrop = openingBackdrop(level);
        this.illustrated = !!backdrop;
        this.illustratedCake = this.illustrated && level.mode === 'asmr_cake' && level.id !== PARTY_LEVEL;
        this.cbs = cbs;

        this.root = createUINode('AsmrBonusGame', parent);
        ensureUITransform(this.root, 720, 1280);

        createSpriteNode(this.root, backdrop || getChapterTheme(level.id).bgTexture, 720, 1280, 0, 0);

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
        if (STROKES[this.level.mode]) AudioManager.instance.stopStroke();
        if (this.root && this.root.isValid) {
            this.root.destroy();
        }
    }

    public update(dt: number): void {
        if (STROKES[this.level.mode]) AudioManager.instance.updateStroke();
        if (!this.finished && this.tipTime > 0 && (this.tipTime -= dt) <= 0) this.updateProgressUI();
    }

    private setupToolsForMode(): void {
        if (this.level.mode === 'asmr_unbox') {
            this.tools = [
                { id: 'brush', name: '拆箱刀', role: '按编号 1→4 依次划开顶层胶带', icon: 'textures/asmr/tool_cutter', sfx: 'sfx_tape' },
                { id: 'dryer', name: '拧紧锤', role: this.archive ? '敲紧典藏匣的四角卡扣' : '逐一敲紧内部家具卡扣', icon: 'textures/asmr/build_hammer', sfx: 'sfx_hammer' },
                { id: 'soap', name: '养护蜡', role: '涂抹木质养护蜡去灰尘', icon: this.illustrated ? 'textures/a2/tin' : 'textures/asmr/tool_soap', sfx: 'sfx_bubble' },
                { id: 'shower', name: '抛光巾', role: '仔细擦亮木面闪耀如新', icon: 'textures/asmr/tool_cloth', sfx: 'sfx_pickup' },
            ];
        } else if (this.level.mode === 'asmr_cake') {
            this.tools = [
                { id: 'soap', name: '奶油袋', role: '先在 5 处标记挤满松软奶油', icon: 'textures/asmr/tool_piping', sfx: 'sfx_bubble' },
                { id: 'brush', name: '裱花勺', role: '抹平奶油并放上新鲜草莓', icon: 'textures/asmr/tool_spoon', sfx: 'sfx_place' },
                { id: 'dryer', name: '烘焙灯', role: '温柔定型烤出焦糖香气', icon: 'textures/asmr/tool_lamp', sfx: 'sfx_dryer' },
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
        if (this.illustratedCake) {
            const icons = { soap: 'piping', brush: 'spoon', dryer: 'heat', shower: 'ribbon_case' };
            for (const tool of this.tools) tool.icon = 'textures/a5/' + icons[tool.id];
        } else if (this.illustratedBathOrGarden || this.studioWindow || stageArt(this.level)?.music) {
            const icons = this.level.mode === 'asmr_garden'
                ? { brush: 'spade', soap: 'compost', shower: 'can', dryer: 'sunlamp' }
                : { brush: 'comb', soap: 'suds', shower: 'rinse', dryer: 'warm_air' };
            for (const tool of this.tools) tool.icon = 'textures/a5/' + icons[tool.id];
            if (this.studioWindow) {
                this.tools[0].role = '① 梳走挡住爪印的毛团';
                this.tools[1].role = '② 轻擦颜料爪印，涂上清洁泡';
            }
        }
    }

    private buildHUD(): void {
        // Top Header Bar
        const topPanel = createUINode('TopBar', this.hudLayer);
        topPanel.setPosition(0, 565, 0);
        pin(topPanel, 0.95);
        drawPaperPanel(topPanel, 686, 108);

        createCozyButton(topPanel, '返回', 94, 70, COLORS.pinkSoft, () => {
            if (!this.finished) this.cbs.onBackHome();
        }, -276, 0, 26);
        createLevelHeading(topPanel, this.level.title);
        this.progressLabel = createLabel(topPanel, '益智工序进度：0%', 26, COLORS.textMuted, -20, -18, true, 356);

        // Smart Puzzle Hint button (points out which tool & which unblocked spot to work on next!)
        createCozyButton(topPanel, '提示', 102, 70, COLORS.gold, () => this.triggerSmartPuzzleHint(), 272, 0, 26);

        // Step & Puzzle Strategy Banner
        const infoCard = createUINode('InfoCard', this.hudLayer);
        infoCard.setPosition(0, 428, 0);
        pin(infoCard, 0.8);
        drawPaperPanel(infoCard, 676, 124);

        this.stageTitleLabel = createLabel(infoCard, '🧩 观察遮挡顺序，选对下方工具仔细清理！', 27, COLORS.textDark, 0, 28, true, 610);
        this.toolDescLabel = createLabel(infoCard, '', 24, new Color(158, 67, 37), 0, -4, true, 610);

        const pbBg = createUINode('ProgressBg', infoCard);
        pbBg.setPosition(0, -38, 0);
        drawRoundedPanel(pbBg, 540, 22, 10, COLORS.woodSlot, COLORS.outline, 2.5, false);
        const pbFill = createUINode('ProgressFill', pbBg);
        this.progressFillGfx = pbFill.addComponent(Graphics);

        // Bottom Interactive 4-Tool Selector Dock
        const dock = createUINode('ToolDock', this.hudLayer);
        dock.setPosition(0, -515, 0);
        pin(dock, -0.85);
        if (this.illustrated) {
            // Centre a shorter backing around the existing tool hit areas.
            const rail = createUINode('ToolRail', dock);
            rail.setPosition(0, 14, 0);
            drawPaperPanel(rail, 676, 144);
        } else {
            drawRoundedPanel(dock, 668, 168, 30, COLORS.cream, COLORS.outline, 4, true);
            const dockTip = this.level.mode === 'asmr_cake'
                ? '👆 点击切换工具 · 按【奶油→草莓→烘焙→系丝带】顺序细心制作！'
                : this.level.mode === 'asmr_unbox'
                    ? '👆 点击切换工具 · 按【划胶带→敲卡扣→涂养护蜡→抛光】顺序组装！'
                    : this.level.mode === 'asmr_garden'
                        ? '👆 点击切换工具 · 按【除草→施肥→浇水→暖阳绽放】顺序培育！'
                        : '👆 点击切换工具 · 按【表层→软化→冲洗→烘干】顺序逐点细擦！';
            createLabel(dock, dockTip, 18, COLORS.textMuted, 0, -56, true, 630);
        }

        this.tools.forEach((t, idx) => {
            const tx = -234 + idx * 156;
            const slot = createUINode(`ToolBtn_${t.id}`, dock);
            slot.setPosition(tx, 14, 0);
            drawRoundedPanel(slot, 140, 102, 22, COLORS.warmPanel, COLORS.outline, 3, true);
            createSpriteNode(slot, t.icon, 64, 64, 0, 12);
            createLabel(slot, t.name, 25, COLORS.textDark, 0, -32, true);

            touchTarget(slot, 140, 102);
            slot.on(Node.EventType.TOUCH_END, () => {
                if (this.finished || this.stroke) return;
                AudioManager.instance.playSfx('sfx_btn');
                this.selectTool(t.id, true);
            });
            this.toolButtons.set(t.id, slot);
        });
    }

    private selectTool(toolId: ToolId, showToast: boolean): void {
        if (this.selectedTool !== toolId && STROKES[this.level.mode]) AudioManager.instance.updateStroke(true);
        if (this.guideHandNode?.isValid && this.selectedTool !== toolId) {
            this.guideHandNode.destroy();
            this.guideHandNode = null;
        }
        this.tipTime = 0;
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
                active ? COLORS.binding : this.illustrated ? COLORS.seam : COLORS.outline,
                active ? 5 : this.illustrated ? 2 : 3,
                !this.illustrated
            );
            // Redrawing the button resets its transform, so keep the padded size.
            const tf = node.getComponent(UITransform)!;
            tf.setContentSize(140, Math.max(102, gestureDistance(44)));
            Tween.stopAllByTarget(node);
            tween(node).to(0.1, { scale: active ? new Vec3(1.04, 1.04, 1) : new Vec3(1, 1, 1) }).start();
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
        this.toolCursorNode.active = false;
        if (showToast) this.updateProgressUI();
    }

    private buildStageAndPuzzleTargets(): void {
        // Stage Mat
        const mat = createUINode('StageMat', this.stageLayer);
        mat.setPosition(0, -15, 0);
        drawRoundedPanel(mat, 616, 626, 42, new Color(255, 250, 240, 248), COLORS.outline, 5, true);
        const inner = createUINode('StageInner', mat);
        drawRoundedPanel(inner, 576, 586, 34, new Color(255, 242, 224, 255), null, 0, false);

        if (this.level.mode === 'asmr_spa') {
            const cat = getSpaCat(this.level);
            if (this.illustrated) {
                const music = stageArt(this.level)?.music;
                createSpriteNode(inner, music ? 'textures/a6/music/towel' : 'textures/a2/towel', 566, 555);
                if (music) createSpriteNode(this.stageLayer, 'textures/a6/music/clef', 55, 55, -167, 331);
                const tag = createUINode('NamePlate', this.stageLayer);
                tag.setPosition(0, 331, 0);
                drawRoundedPanel(tag, 292, 45, 19, COLORS.cream, COLORS.woodDark, 3, false);
            }
            createLabel(this.stageLayer, `${cat.name}  ·  ${cat.breed}`, 25, COLORS.textDark, 0, 331, true, 530);
            // The puzzle's fur, mud, soap and water layers reveal this same cat throughout.
            this.mainSubjectNode = createSpriteNode(this.stageLayer, cat.texture, 390, 390, 0, -20);
            this.buildLayeredCleaningPuzzle('spa');
        } else if (this.level.mode === 'asmr_unbox') {
            this.mainSubjectNode = this.archive
                ? createSpriteNode(this.stageLayer, 'textures/a6/library/parcel', 414, 406, 0, -8)
                : createSpriteNode(this.stageLayer, 'textures/asmr/cardboard_box', 430, 350, 0, -25);
            this.buildUnboxingOrderPuzzle();
        } else if (this.level.mode === 'asmr_onsen') {
            this.mainSubjectNode = this.illustrated
                ? createSpriteNode(this.stageLayer, stageArt(this.level)?.cinema ? 'textures/a6/cinema/pool' : 'textures/a5/stone_pool', 568, 568, 0, -15)
                : createSpriteNode(this.stageLayer, 'textures/furniture/furn_onsen_pool_s0', 430, 300, 0, -25);
            this.buildLayeredCleaningPuzzle('onsen');
        } else if (this.level.mode === 'asmr_garden') {
            this.mainSubjectNode = this.illustrated
                ? createSpriteNode(this.stageLayer, 'textures/a5/seedbed', 568, 568, 0, -15)
                : createSpriteNode(this.stageLayer, 'textures/garden/crop_sprout', 330, 330, 0, -25);
            if (stageArt(this.level)?.flowerShop) {
                const plate = createUINode('RoseLabel', this.stageLayer);
                // Leave the upper rail clear for both the opening and the manual hint.
                plate.setPosition(0, -245, 0);
                drawRoundedPanel(plate, 256, 50, 21, COLORS.cream, COLORS.binding, 3, false);
                createSpriteNode(plate, 'textures/a6/rose', 47, 47, -93, 2);
                createLabel(plate, '玫瑰星愿花', 27, COLORS.textDark, 16, 0, true);
            }
            this.buildGardenPuzzle();
        } else if (this.level.mode === 'asmr_cake') {
            if (this.illustratedCake) {
                const galaxy = stageArt(this.level)?.observatory;
                this.partyCake = createUINode(galaxy ? 'GalaxyCake' : 'RainbowCake', this.stageLayer);
                createSpriteNode(this.partyCake, galaxy ? 'textures/a6/observatory/cake' : 'textures/a5/rainbow', 528, 522, 0, -43);
            } else if (this.level.id === PARTY_LEVEL && !this.level.isDailyChallenge) {
                this.partyCake = createPartyCake(this.stageLayer);
            } else {
                this.mainSubjectNode = createSpriteNode(this.stageLayer, 'textures/items/item_matcha_cake', 360, 360, 0, -20);
            }
            this.buildCakeRecipePuzzle();
        } else {
            this.mainSubjectNode = this.studioWindow
                ? createSpriteNode(this.stageLayer, 'textures/a6/studio/window', 566, 574, 0, -15)
                : this.illustrated
                ? createSpriteNode(this.stageLayer, 'textures/a2/cabinet', 448, 460, 0, -18)
                : createSpriteNode(this.stageLayer, 'textures/furniture/furn_shelf_s0', 350, 440, 0, -18);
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
     * Work depends on travel through the spot, independent of move-event frequency.
     */
    private buildLayeredCleaningPuzzle(theme: 'furniture' | 'spa' | 'onsen'): void {
        const fixedId = this.level.isDailyChallenge ? undefined : this.level.id;
        let coords: [number, number][];
        if (fixedId === 50) {
            // Stagger four spots on the left and three on the right of the window.
            coords = [[-94, 175], [112, 135], [-159, 42], [110, -18], [-88, -89], [115, -173], [-152, -221]];
        } else if (fixedId === 55) {
            // Follow the pool rim and leave the water in the middle visible.
            coords = [[-76, 50], [-213, -23], [-145, -153], [76, 50], [213, -23], [145, -153], [0, -174]];
        } else {
            coords = [[-120, 125], [115, 118], [-130, -22], [12, 8], [125, -35], [-95, -165], [95, -160]];
        }

        coords.forEach(([x, y], idx) => {
            const hasCoveringFur = idx === 0 || idx === 3 || idx === 4;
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
        const creamIds: string[] = [];
        CAKE_SPOTS.forEach(([x, y], idx) => {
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
        // Mud is registered before its covering. Paint it when the fur clears.
        if (this.illustrated && t.kind === 'mud' && t.blockedByIds.length) return;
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
        if (t.done) {
            t.ringGfx?.clear();
            const strip = t.kind === 'tape' || t.kind === 'ribbon';
            const opacity = t.node.addComponent(UIOpacity);
            tween(opacity).to(0.15, { opacity: 0 }).start();
            tween(t.node).to(0.16, {
                position: new Vec3(t.x + (strip ? 68 : 0), t.y + 14, 0),
                scale: strip ? new Vec3(0.48, 0.95, 1) : new Vec3(0.55, 0.55, 1),
            }, { easing: 'quadOut' }).call(() => t.node.destroyAllChildren()).start();
            return;
        }
        t.node.destroyAllChildren();
        t.node.removeAllChildren();
        t.ringGfx = undefined;

        const blocked = this.isTargetBlocked(t);
        const pct = Math.max(0.15, t.hp / t.maxHp);
        t.node.setScale(0.65 + 0.35 * pct, 0.65 + 0.35 * pct, 1);

        const gNode = createUINode('Gfx', t.node);
        const g = gNode.addComponent(Graphics);

        if (this.illustrated && !this.partyCake && t.kind !== 'tape') {
            // Reveal the lower layer only once its covering has been removed.
            if (blocked) return;
            const garden = this.level.mode === 'asmr_garden' ? GARDEN_STEPS[t.kind as keyof typeof GARDEN_STEPS] : undefined;
            const tangle = this.level.mode === 'asmr_onsen' && t.kind === 'fur';
            const art = t.kind === 'polish' ? 'wax' : t.kind === 'shine' ? 'glint' : t.kind;
            const paint = this.studioWindow && t.kind === 'mud';
            const path = paint ? 'textures/a6/studio/paw'
                : garden ? 'textures/a5/' + garden[0] : tangle ? 'textures/a5/tangle' : 'textures/a2/' + art;
            const size = garden || t.kind === 'fur' || t.kind === 'foam' ? 104 : 89;
            const material = createSpriteNode(t.node, path, size, size);
            if (paint) material.angle = t.x < 0 ? -22 : 18;
            material.setScale(0.78, 0.78, 1);
            tween(material).to(0.16, { scale: Vec3.ONE }, { easing: 'backOut' }).start();
            const captions: Record<string, string> = {
                fur: '毛团', mud: paint ? '爪印' : '污垢', foam: '冲洗', water: '吹干',
                screw: '敲紧', polish: '涂蜡', shine: '抛光',
            };
            const tag = createUINode('MaterialTag', t.node);
            tag.setPosition(0, -38, 0);
            drawRoundedPanel(tag, 66, 32, 14, COLORS.cream, COLORS.woodDark, 2, false);
            createLabel(tag, garden ? garden[1] : captions[t.kind], 21, COLORS.textDark);
        } else if (this.partyCake && (t.kind === 'petal' || t.kind === 'polish')) {
            const tag = createUINode('Step', t.node);
            tag.setPosition(0, -41, 0);
            drawRoundedPanel(tag, 88, 32, 14, t.kind === 'petal' ? COLORS.pinkSoft : COLORS.gold, COLORS.outline, 2, false);
            createLabel(tag, t.kind === 'petal' ? '放草莓' : '烤香', 21);
        } else if (t.kind === 'fur') {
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
            if (this.illustrated) {
                createSpriteNode(t.node, blocked ? 'textures/a2/lock' : 'textures/asmr/tool_cutter', 50, 50, -125, 0);
                createSpriteNode(t.node, 'textures/a2/ticket', 40, 40, 127, 0);
            }
            createLabel(t.node, blocked ? `🔒胶带 #${t.orderBadge}` : `划开胶带 #${t.orderBadge}`, 22, COLORS.textDark, 0, 0, true);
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
        } else if (t.kind === 'ribbon' && this.illustratedCake) {
            // Keep the panel on the disposable marker so it clears together with the text.
            const tag = createUINode('RibbonStep', t.node);
            tag.setPosition(0, -10, 0);
            drawRoundedPanel(tag, 134, 54, 22, blocked ? new Color(235, 226, 215, 248) : COLORS.pink, COLORS.outline, 3.5, true);
            createLabel(tag, blocked ? '烤好后系带' : '系上丝带', 20, blocked ? COLORS.textMuted : COLORS.textDark, 0, 0, true);
        } else if (t.kind === 'ribbon') {
            drawRoundedPanel(t.node, 152, 54, 22, blocked ? new Color(216, 210, 204, 210) : COLORS.pink, COLORS.outline, 3.5, true);
            createLabel(t.node, blocked ? '🔒待烤好系丝带' : '🎀 系上丝带！', 17, blocked ? COLORS.textMuted : COLORS.textDark, 0, 0, true);
        } else if (t.kind === 'cream') {
            g.fillColor = new Color(255, 250, 238, 230);
            g.circle(0, 0, 36);
            g.fill();
            g.strokeColor = this.illustratedCake ? new Color(179, 119, 81) : new Color(224, 178, 134, 255);
            g.lineWidth = 3.5;
            g.circle(0, 0, 36);
            g.stroke();
            createLabel(t.node, '挤奶油', 21, COLORS.textDark, 0, 0, true);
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

    }

    private drawWorkProgress(t: PuzzleTarget): void {
        // Reuse the sprite, label and ring while the material stays the same.
        if (!t.ringGfx) t.ringGfx = createUINode('ProgressRing', t.node).addComponent(Graphics);
        const ring = t.ringGfx;
        const fraction = 1 - t.hp / t.maxHp;
        const strip = t.kind === 'tape' || t.kind === 'ribbon';
        const scale = strip ? 1 : 1 - fraction * 0.09;
        t.node.setScale(scale, scale, 1);
        ring.clear();
        const ink = strip ? new Color(166, 82, 39) : t.kind === 'foam' || t.kind === 'water'
            ? new Color(37, 126, 165) : new Color(28, 133, 102);
        ring.strokeColor = ink;
        ring.lineWidth = 7;
        let x: number, y: number;
        if (strip) {
            const width = t.kind === 'tape' ? 316 : 128;
            x = width * (fraction - 0.5);
            y = t.kind === 'tape' ? -26 : -41;
            ring.moveTo(-width / 2, y);
            ring.lineTo(x, y);
        } else {
            // Leave the bottom of the dial open for the material label.
            const start = -Math.PI * 0.83;
            const angle = start - Math.PI * 1.34 * fraction;
            x = 50 * Math.cos(angle);
            y = 50 * Math.sin(angle);
            ring.arc(0, 0, 50, start, angle, false);
        }
        ring.stroke();
        ring.fillColor = ink;
        ring.circle(x, y, 7);
        ring.fill();
        ring.fillColor = COLORS.cream;
        ring.circle(x, y, 3.5);
        ring.fill();
    }

    private bindTouch(): void {
        this.root.on(Node.EventType.TOUCH_START, this.onTouch, this);
        this.root.on(Node.EventType.TOUCH_MOVE, this.onTouch, this);
        this.root.on(Node.EventType.TOUCH_END, this.onTouch, this);
        this.root.on(Node.EventType.TOUCH_CANCEL, (e: EventTouch) => {
            if (this.stroke?.id === e.getID()) this.cancelGesture();
        });
    }

    public cancelGesture(): void {
        if (this.stroke && STROKES[this.level.mode]) AudioManager.instance.updateStroke(true);
        this.stroke = null;
        if (this.toolCursorNode?.isValid) this.toolCursorNode.active = false;
    }

    private onTouch(e: EventTouch): void {
        if (this.finished || e.target !== this.root) return;
        const ui = e.getUILocation();
        const local = this.root.getComponent(UITransform)!.convertToNodeSpaceAR(new Vec3(ui.x, ui.y, 0));
        const pt = new Vec2(local.x, local.y);
        if (e.type === Node.EventType.TOUCH_START) {
            if (this.stroke || Math.abs(pt.x) > 295 || pt.y > 295 || pt.y < -320) return;
            this.stroke = { id: e.getID(), point: pt, worked: false };
            this.scrubAt(pt.x, pt.y, 10);
        } else {
            if (!this.stroke || this.stroke.id !== e.getID()) return;
            const prev = this.stroke.point;
            this.stroke.point = pt;
            this.scrubSegment(prev, pt);
        }
        if (this.finished || e.type === Node.EventType.TOUCH_END) {
            this.cancelGesture();
        } else if (this.toolCursorNode?.isValid) {
            this.toolCursorNode.active = Math.abs(pt.x) <= 295 && pt.y <= 295 && pt.y >= -320;
            this.toolCursorNode.setPosition(pt.x + (pt.x > 180 ? -66 : 66), pt.y + 54, 0);
        }
    }

    private scrubSegment(from: Vec2, to: Vec2): void {
        // Integrate distance in the same space as the artwork. A sparse swipe
        // still crosses the target, stationary move events do no work.
        const length = Vec2.distance(from, to);
        if (length <= 0) return;
        const steps = Math.ceil(length / 8);
        const dirty = new Set<PuzzleTarget>();
        for (let i = 0; i < steps && !this.finished; i++) {
            const ratio = (i + 0.5) / steps;
            this.scrubAt(from.x + (to.x - from.x) * ratio, from.y + (to.y - from.y) * ratio,
                length / steps * 0.55, dirty);
        }
        dirty.forEach(t => { if (!t.done && t.hp < t.maxHp) this.drawWorkProgress(t); });
    }

    private scrubAt(x: number, y: number, power: number, dirty?: Set<PuzzleTarget>): void {
        if (Math.abs(x) > 295 || y > 295 || y < -320 || !this.stroke) return;
        let target: PuzzleTarget | undefined;
        let best = Infinity;
        for (const t of this.targets) {
            if (t.done) continue;
            const dx = Math.abs(x - t.x), dy = Math.abs(y - t.y);
            const d = Math.hypot(dx, dy);
            const hit = t.kind === 'tape' ? dx <= 172 && dy <= 30
                : t.kind === 'ribbon' ? dx <= 84 && dy <= 36 : d <= t.radius + 14;
            if (!hit) continue;
            const score = d + (this.isTargetBlocked(t) ? 500 : 0);
            if (score < best) { target = t; best = score; }
        }
        if (!target) return;
        const blocked = this.isTargetBlocked(target);
        if (blocked || target.requiredTool !== this.selectedTool) {
            // A completed spot can transform under the finger mid-stroke.
            if (this.stroke.worked) return;
            const next = blocked ? this.targets.find(t => target!.blockedByIds.indexOf(t.id) >= 0
                && !t.done && !this.isTargetBlocked(t)) || this.targets.find(t => !t.done && !this.isTargetBlocked(t)) : target;
            const tool = this.tools.find(s => s.id === next?.requiredTool);
            const tip = next?.kind === 'tape' ? `请先用拆箱刀划开 ${next.orderBadge} 号胶带`
                : blocked && target.kind === 'ribbon' ? '先烤好五处装饰，再系丝带'
                : `${blocked ? '请先用' : '这里需要'}【${tool?.name || '合适工具'}】`;
            this.showRateLimitedTip(tip, target);
            return;
        }

        this.stroke.worked = true;
        if (this.tipTime > 0) {
            this.tipTime = 0;
            this.updateProgressUI();
        }
        if (this.guideHandNode?.isValid) {
            this.guideHandNode.destroy();
            this.guideHandNode = null;
        }
        target.hp = Math.max(0, target.hp - power);
        const textures = STROKES[this.level.mode];
        const texture = textures?.[target.kind];
        if (texture) AudioManager.instance.playStroke(texture);
        else if (target.kind === 'screw') AudioManager.instance.playSfx('asmr_knock');
        const now = Date.now();
        if (now - this.lastSfxTime > 200) {
            const spec = this.tools.find(s => s.id === this.selectedTool)!;
            const sustained = spec.sfx === 'sfx_water' || spec.sfx === 'sfx_dryer' || spec.sfx === 'sfx_bubble';
            const interval = sustained ? 420 : spec.sfx === 'sfx_hammer' ? 200 : 290;
            if (now - this.lastSfxTime >= interval) {
                this.lastSfxTime = now;
                if (!textures) AudioManager.instance.playSfx(spec.sfx, sustained ? 0.52 : 0.68);
                spawnSparkles(this.fxLayer, x, y, 2, target.kind === 'foam' ? '#BAE4FC' : '#FFE082');
            }
        }
        if (target.hp <= 0) this.advanceTargetStage(target);
        else if (dirty) dirty.add(target);
        else this.drawWorkProgress(target);
    }

    private advanceTargetStage(t: PuzzleTarget): void {
        if (this.partyCake) decorateCake(this.partyCake, t.x, t.y, t.kind, this.illustratedCake);
        this.completedWorkUnits++;
        const now = Date.now();
        if (STROKES[this.level.mode]) {
            AudioManager.instance.updateStroke(true);
            if (t.kind === 'tape') AudioManager.instance.playSfx('asmr_peel');
            if (t.kind === 'screw') AudioManager.instance.playSfx('asmr_lock');
            if (t.kind === 'mud' && this.level.mode === 'asmr_clean') AudioManager.instance.playSfx('asmr_clear');
            if (t.kind === 'foam' && this.level.mode === 'asmr_onsen') AudioManager.instance.playSfx('asmr_drop');
            if (t.kind === 'water' && this.level.mode === 'asmr_garden') AudioManager.instance.playSfx('asmr_bloom');
            if (t.kind === 'petal' && this.level.mode === 'asmr_cake') AudioManager.instance.playSfx('asmr_berry');
            if (t.kind === 'ribbon') AudioManager.instance.playSfx('asmr_knot');
        } else if (!t.nextStage && now - this.lastFinishSound > 320 && this.completedWorkUnits < this.totalWorkUnits) {
            this.lastFinishSound = now;
            AudioManager.instance.playMatchCombo(1);
        }
        spawnSparkles(this.fxLayer, t.x, t.y, t.nextStage ? 3 : 7, '#FFD452');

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
            // A finished spot stays on the mat even if the player alternates tools.
            if (this.illustrated && t.kind === 'water') {
                if (this.level.mode === 'asmr_garden') {
                    const rose = stageArt(this.level)?.flowerShop;
                    const flower = createSpriteNode(this.stageLayer, rose ? 'textures/a6/rose' : 'textures/a5/starflower',
                        134, 134, t.x, t.y + 9);
                    if (rose) flower.angle = -Math.sign(t.x) * 9;
                    flower.setScale(0.4, 0.4, 1);
                    tween(flower).to(0.24, { scale: Vec3.ONE }, { easing: 'backOut' }).start();
                } else if (this.level.mode === 'asmr_onsen') {
                    createSpriteNode(this.stageLayer, stageArt(this.level)?.cinema ? 'textures/a2/glint' : 'textures/a5/petal', 46, 46, t.x, t.y);
                }
            }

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
                const inside = this.archive ? 'textures/a6/library/lid'
                    : this.illustrated ? 'textures/a2/plank' : 'textures/furniture/furn_plant_s0';
                AssetManager.loadSpriteFrame(inside, sf => {
                    if (sf && sp && sp.isValid) {
                        sp.spriteFrame = sf;
                        ensureUITransform(this.mainSubjectNode!, this.illustrated ? 394 : 300, this.illustrated ? 388 : 380);
                    }
                });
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

        if (this.level.mode === 'asmr_garden' && !this.illustrated && ratio >= 0.65) {
            AssetManager.loadSpriteFrame('textures/garden/crop_starflower', sf => {
                if (sf && sp.isValid) sp.spriteFrame = sf;
            });
        }
    }

    private updateProgressUI(): void {
        const pct = this.totalWorkUnits > 0 ? Math.min(1, this.completedWorkUnits / this.totalWorkUnits) : 0;
        if (this.progressLabel) {
            this.progressLabel.string = this.illustrated ? `进度 ${this.completedWorkUnits} / ${this.totalWorkUnits}` : `精细工序：${this.completedWorkUnits} / ${this.totalWorkUnits} (${Math.round(pct * 100)}%)`;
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
        if (activeSpots.length === 0 && this.totalWorkUnits > 0 && this.completedWorkUnits === this.totalWorkUnits) {
            if (this.stageTitleLabel) this.stageTitleLabel.string =
                this.archive ? '典藏匣养护完成！' : this.level.mode === 'asmr_unbox' ? '家具组装完成！' :
                this.level.mode === 'asmr_cake' ? '庆典蛋糕完成！' : '所有工序已完成！';
            if (this.toolDescLabel) this.toolDescLabel.string = '';
            return;
        }
        const hasMatchForCurTool = activeSpots.some(t => t.requiredTool === this.selectedTool);
        if (this.stageTitleLabel && activeSpots.length > 0) {
            if (hasMatchForCurTool) {
                const count = activeSpots.filter(t => t.requiredTool === this.selectedTool).length;
                const spec = this.tools.find(x => x.id === this.selectedTool)!;
                if (this.toolDescLabel) this.toolDescLabel.string = spec.role;
                if (activeSpots[0].kind === 'tape') {
                    this.stageTitleLabel.string = `拆箱刀 · 横划 ${activeSpots[0].orderBadge} 号胶带`;
                    return;
                }
                const kind = activeSpots.find(t => t.requiredTool === this.selectedTool)!.kind;
                const action = kind === 'ribbon' ? '横划系好' : kind === 'screw' ? '轻敲或滑动'
                    : kind === 'cream' ? '打圈挤满' : kind === 'foam' ? '来回浇淋'
                    : kind === 'water' ? '缓缓扫过' : '来回滑动';
                this.stageTitleLabel.string = `${spec.name} · ${action}，还剩 ${count} 处`;
            } else {
                const neededTool = this.tools.find(x => x.id === activeSpots[0].requiredTool);
                this.stageTitleLabel.string = `下一步，换用【${neededTool?.name || '合适工具'}】`;
                if (this.toolDescLabel && neededTool) {
                    this.toolDescLabel.string = neededTool.role;
                }
            }
        }
    }

    private triggerSmartPuzzleHint(): void {
        if (this.finished || this.stroke) return;
        const available = this.targets.filter(t => !t.done && !this.isTargetBlocked(t));
        const target = available.find(t => t.requiredTool === this.selectedTool && t.hp < t.maxHp)
            || available.find(t => t.requiredTool === this.selectedTool) || available[0];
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
            this.illustrated ? `用【${needed.name}】在这里来回滑动！` : `用【${needed.name}】在这里仔细来回擦拭！`,
            this.illustrated ? 240 : undefined,
            true
        );
        this.tipTime = 0;
        this.updateProgressUI();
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
            guideCap,
            this.illustrated ? 240 : undefined,
            true
        );
    }

    private showRateLimitedTip(msg: string, target: PuzzleTarget): void {
        const now = Date.now();
        if (now - this.lastHintTime < 1100) return;
        this.lastHintTime = now;
        AudioManager.instance.playSfx('sfx_btn', 0.6);
        if (this.toolDescLabel) this.toolDescLabel.string = msg;
        this.tipTime = 1.1;
        this.shakeTarget(target);
    }

    private shakeTarget(t: PuzzleTarget): void {
        Tween.stopAllByTarget(t.node);
        tween(t.node)
            .to(0.05, { position: new Vec3(t.x + 8, t.y, 0) })
            .to(0.05, { position: new Vec3(t.x - 8, t.y, 0) })
            .to(0.05, { position: new Vec3(t.x, t.y, 0) })
            .start();
    }

    private showBathGuest(): void {
        const surface = createUINode('SpringWaterline', this.stageLayer);
        surface.setPosition(0, -65, 0);
        ensureUITransform(surface, 300, 255).setAnchorPoint(0.5, 0);
        surface.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
        const guest = createSpriteNode(surface, getSpaCat(this.level).texture, 264, 264, 0, -32);
        tween(guest).to(0.32, { position: new Vec3(0, 46, 0) }, { easing: 'backOut' }).start();
        const ripples = createUINode('Ripples', this.stageLayer).addComponent(Graphics);
        ripples.strokeColor = new Color(255, 255, 244, 211);
        ripples.lineWidth = 4;
        for (const width of [112, 145]) {
            ripples.ellipse(0, -65, width, width * 0.12);
            ripples.stroke();
        }
        createSpriteNode(this.stageLayer, 'textures/a5/yuzu', 86, 86, -68, -81);
    }

    private finishLevel(): void {
        if (this.finished) return;
        this.finished = true;
        this.cancelGesture();

        // Only the first party uses the special win path. Later cakes keep their normal cat rewards.
        if (this.partyCake && this.level.id === PARTY_LEVEL) {
            AudioManager.instance.playSfx('sfx_win');
            this.targetLayer.active = false;
            if (this.toolCursorNode) this.toolCursorNode.active = false;
            tween(this.hudLayer.addComponent(UIOpacity)).to(0.65, { opacity: 0 }).start();
            this.cbs.onWin(12);
            return;
        }

        let bonusMsg = this.level.mode === 'asmr_clean' ? '玻璃擦得亮晶晶！'
            : this.level.mode === 'asmr_garden' ? '星愿花开了！'
            : this.level.mode === 'asmr_onsen' ? '温泉准备好了！'
            : this.level.mode === 'asmr_cake' ? '蛋糕做好啦！' : '每一处都打磨好啦！';
        let adoptedCatId: string | undefined;
        if (this.level.asmr?.rewardCatId) {
            if (SaveManager.instance.unlockCat(this.level.asmr.rewardCatId)) {
                adoptedCatId = this.level.asmr.rewardCatId;
                bonusMsg = '🐱 新猫咪已欢喜入住你的庄园啦！';
            }
        }
        if (stageArt(this.level)?.observatory && this.partyCake) {
            if (this.stageTitleLabel) this.stageTitleLabel.string = '银河庆典蛋糕完成！';
            bonusMsg = adoptedCatId ? '新伙伴星河来参加盛典啦！' : '星河又来分享蛋糕啦！';
            for (const side of [-1, 1]) {
                const star = createSpriteNode(this.partyCake, 'textures/a2/glint', 62, 62, side * 180, 45);
                star.setScale(0, 0, 1);
                tween(star).delay(side < 0 ? 0.1 : 0.3).to(0.18, { scale: Vec3.ONE })
                    .to(0.3, { scale: new Vec3(0, 0, 1) }).call(() => star.destroy()).start();
            }
        } else if (this.illustratedCake) {
            if (this.stageTitleLabel) this.stageTitleLabel.string = '彩虹庆典蛋糕完成！';
            bonusMsg = adoptedCatId ? '薄荷糖来参加庆典啦！' : '彩虹蛋糕做好啦！';
        } else if (this.illustratedBathOrGarden) {
            const bath = this.level.mode === 'asmr_onsen';
            if (bath) this.showBathGuest();
            const guest = bath ? getSpaCat(this.level).name : '';
            bonusMsg = bath ? `${guest}来泡温泉啦！` : '五朵星愿花都开了！';
            const cinema = stageArt(this.level)?.cinema;
            if (cinema) bonusMsg = adoptedCatId ? '新伙伴爆米花来泡温泉啦！' : '爆米花又来看星星啦！';
            if (this.stageTitleLabel) this.stageTitleLabel.string = cinema ? '星空温泉准备好了' : bath ? '樱花温泉准备好了' : '星愿花培育完成';
            if (stageArt(this.level)?.flowerShop) {
                if (this.stageTitleLabel) this.stageTitleLabel.string = '五朵玫瑰星愿花都开了！';
                bonusMsg = adoptedCatId ? '花香引来了新伙伴蔷薇！' : '蔷薇又闻到熟悉的花香啦！';
            }
        }
        if (this.level.mode === 'asmr_spa' && this.mainSubjectNode) {
            const cat = getSpaCat(this.level);
            bonusMsg = `${cat.name}的毛又干净又蓬松！`;
            if (this.stageTitleLabel) this.stageTitleLabel.string = stageArt(this.level)?.music ? '音符准备好登台啦！' : '全部洗护工序已完成';
            tween(this.mainSubjectNode)
                .to(0.12, { scale: new Vec3(1.05, 0.94, 1) })
                .to(0.22, { position: new Vec3(0, 9, 0), scale: new Vec3(0.97, 1.04, 1) }, { easing: 'quadOut' })
                .to(0.25, { position: new Vec3(0, -20, 0), scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
                .start();
        }
        if (this.illustrated && this.level.mode === 'asmr_unbox' && this.mainSubjectNode) {
            this.mainSubjectNode.active = false;
            const prize = createSpriteNode(this.stageLayer, this.archive ? 'textures/a6/library/tome' : 'textures/a2/planter', 370, 370, 0, -24);
            prize.setScale(0.55, 0.55, 1);
            tween(prize).to(0.28, { scale: Vec3.ONE }, { easing: 'backOut' }).start();
            if (this.archive) {
                const reader = createSpriteNode(this.stageLayer, getSpaCat(this.level).texture, 186, 186, 190, -146);
                reader.setScale(0, 0, 1);
                tween(reader).delay(0.18).to(0.26, { scale: Vec3.ONE }, { easing: 'backOut' }).start();
                bonusMsg = adoptedCatId ? '新伙伴墨宝闻着书香来了！' : '墨宝又翻到了最喜欢的那一页。';
            }
        }
        if (this.level.asmr?.rewardFurnitureId) {
            const id = this.level.asmr.rewardFurnitureId;
            const owned = SaveManager.instance.data.ownedFurniture.includes(id);
            SaveManager.instance.grantFurnitureFree(id);
            bonusMsg = owned ? '组装完成！庄园里已经有这件家具啦' : '🎉 新家具已免费送进你的庄园！';
        }

        if (this.level.mode === 'asmr_clean') {
            if (this.studioWindow) {
                const cat = getSpaCat(this.level);
                const painter = createSpriteNode(this.stageLayer, cat.texture, 196, 196, 142, -201);
                painter.setScale(0, 0, 1);
                tween(painter).delay(0.1).to(0.3, { scale: Vec3.ONE }, { easing: 'backOut' }).start();
                if (this.stageTitleLabel) this.stageTitleLabel.string = '阳光又洒进画室啦！';
                bonusMsg = adoptedCatId ? '小画家颜料来报到！' : '颜料又找到了画画的灵感！';
            }
            for (const side of [-1, 1]) {
                const shine = createSpriteNode(this.stageLayer, 'textures/a2/glint', 76, 76, side * 128, side * 92);
                shine.setScale(0, 0, 1);
                tween(shine).delay(side < 0 ? 0.1 : 0.28).to(0.16, { scale: Vec3.ONE })
                    .to(0.27, { scale: new Vec3(0, 0, 1) }).call(() => shine.destroy()).start();
            }
        }
        if (this.toolDescLabel) this.toolDescLabel.string = bonusMsg;
        tween(this.root).delay(0.24).call(() => AudioManager.instance.playSfx('sfx_win', 0.78))
            .delay(0.71).call(() => this.cbs.onWin(12, adoptedCatId)).start();
    }
}
