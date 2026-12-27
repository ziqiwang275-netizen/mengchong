import { fmt, tr } from '../core/Language';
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
import { getChapterTheme, openingBackdrop, getSpaCat, PARTY_LEVEL, stageArt, stageTemplateId } from '../core/GameConfig';
import { CAKE_SPOTS, createPartyCake, decorateCake } from '../ui/CakeParty';
import { SaveManager } from '../core/SaveManager';
import { LevelDef } from '../core/Types';
import {
    COLORS,
    pin, touchTarget, bindButtonPress,
    createGuideHand,
    createLabel,
    createSpriteNode,
    createUINode,
    drawToolTray, drawWorkMat, drawHintPaper,
    createLevelHeading, createCatNote,
    drawRoundedPanel,
    ensureUITransform,
    spawnSparkles,
} from '../ui/UIHelper';
import { GameplayCallbacks } from './ShelfSortGame';

type ToolId = 'brush' | 'soap' | 'shower' | 'dryer';

const GARDEN_STEPS = {
    fur: 'weed', mud: 'hole', foam: 'seed', water: 'shoot',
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
    material?: Node;
    overlay?: Node;
    contactX?: number;
    contactY?: number;
    peelFromRight?: boolean;
    icingTrail?: { x: number; y: number; start: boolean }[];
    focus?: Node;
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
    private toolCounts = new Map<ToolId, Label>();
    private selectedFrame: Node;
    private targets: PuzzleTarget[] = [];
    private totalWorkUnits = 0;
    private completedWorkUnits = 0;

    public get hasProgress(): boolean {
        return this.completedWorkUnits > 0 || this.targets.some(t => t.hp < t.maxHp);
    }

    private lastSfxTime = 0;
    private lastFinishSound = 0;
    private lastHintTime = 0;
    private hintReadyAt = 0;
    private stroke: { id: number; point: Vec2; worked: boolean; piping?: PuzzleTarget } | null = null;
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
        this.illustratedCake = this.illustrated && level.mode === 'asmr_cake' && stageTemplateId(level) !== PARTY_LEVEL;
        this.cbs = cbs;

        this.root = createUINode('AsmrBonusGame', parent);
        ensureUITransform(this.root, 720, 1280);

        createSpriteNode(this.root, backdrop || getChapterTheme(level.id).bgTexture, 720, 1280, 0, 0);

        this.stageLayer = createUINode('StageLayer', this.root);
        this.targetLayer = createUINode('TargetLayer', this.root);
        this.fxLayer = createUINode('FxLayer', this.root);
        this.hudLayer = createUINode('HudLayer', this.root);

        this.setupToolsForMode();
        const accents: Partial<Record<LevelDef['mode'], string[]>> = {
            asmr_unbox: ['peel', 'knock', 'lock'], asmr_clean: ['clear'],
            asmr_onsen: ['drop'], asmr_garden: ['bloom'], asmr_cake: ['berry', 'knot'],
        };
        AudioManager.instance.prepareTouchSounds(Object.values(STROKES[level.mode] ?? {}), accents[level.mode] ?? []);
        this.buildHUD();
        this.buildStageAndPuzzleTargets();
        this.selectTool(this.tools[0].id, false);
        this.updateProgressUI();
        this.bindTouch();
        this.spawnFirstHintHand();
    }

    public destroy(): void {
        this.finished = true;
        this.cancelGesture();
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
                { id: 'brush', name: '拆箱刀', role: '按编号横划胶带', icon: 'textures/asmr/tool_cutter', sfx: 'sfx_tape' },
                { id: 'dryer', name: '拧紧锤', role: this.archive ? '敲紧典藏匣的四角卡扣' : '轻敲四角的卡扣', icon: 'textures/asmr/build_hammer', sfx: 'sfx_hammer' },
                { id: 'soap', name: '养护蜡', role: '来回涂抹养护蜡', icon: this.illustrated ? 'textures/a2/tin' : 'textures/asmr/tool_soap', sfx: 'sfx_bubble' },
                { id: 'shower', name: '抛光巾', role: '来回擦亮木面', icon: 'textures/asmr/tool_cloth', sfx: 'sfx_pickup' },
            ];
        } else if (this.level.mode === 'asmr_cake') {
            this.tools = [
                { id: 'soap', name: '奶油袋', role: '在爪印上打圈挤奶油', icon: 'textures/asmr/tool_piping', sfx: 'sfx_bubble' },
                { id: 'brush', name: '裱花勺', role: '抹平奶油，放上草莓', icon: 'textures/asmr/tool_spoon', sfx: 'sfx_place' },
                { id: 'dryer', name: '烘焙灯', role: '扫过草莓，烤至定型', icon: 'textures/asmr/tool_lamp', sfx: 'sfx_dryer' },
                { id: 'shower', name: '丝带盒', role: '横划系好蝴蝶结', icon: 'textures/asmr/tool_ribbon', sfx: 'sfx_tape' },
            ];
        } else if (this.level.mode === 'asmr_garden') {
            this.tools = [
                { id: 'brush', name: '小花铲', role: '来回铲掉杂草', icon: 'textures/asmr/tool_brush', sfx: 'sfx_place' },
                { id: 'soap', name: '营养土', role: '把营养土填进土坑', icon: 'textures/asmr/tool_soap', sfx: 'sfx_bubble' },
                { id: 'shower', name: '小花洒', role: '来回浇透种子', icon: 'textures/asmr/tool_shower', sfx: 'sfx_water' },
                { id: 'dryer', name: '暖阳灯', role: '扫过花芽，让花儿开放', icon: 'textures/asmr/tool_dryer', sfx: 'sfx_harvest' },
            ];
        } else {
            // Default 4-tool puzzle cleaning kit for Furniture Deep Clean, Cat Wash Spa, and Onsen!
            this.tools = [
                { id: 'brush', name: '粘毛梳', role: this.level.mode === 'asmr_onsen' ? '来回梳走落叶' : '来回梳开毛团', icon: 'textures/asmr/tool_brush', sfx: 'sfx_pickup' },
                { id: 'soap', name: '清洁泡', role: '在污渍上抹出泡沫', icon: 'textures/asmr/tool_soap', sfx: 'sfx_bubble' },
                { id: 'shower', name: '温花洒', role: '把泡沫冲干净', icon: 'textures/asmr/tool_shower', sfx: 'sfx_water' },
                { id: 'dryer', name: '暖风干', role: '吹干剩下的水珠', icon: 'textures/asmr/tool_dryer', sfx: 'sfx_dryer' },
            ];
        }
        if (this.level.mode === 'asmr_cake') {
            const icons = { soap: 'piping', brush: 'spoon', dryer: 'heat', shower: 'ribbon_case' };
            for (const tool of this.tools) tool.icon = 'textures/a5/' + icons[tool.id];
        } else if (this.level.mode !== 'asmr_unbox') {
            const icons = this.level.mode === 'asmr_garden'
                ? { brush: 'spade', soap: 'compost', shower: 'can', dryer: 'sunlamp' }
                : { brush: 'comb', soap: 'suds', shower: 'rinse', dryer: 'warm_air' };
            for (const tool of this.tools) tool.icon = 'textures/a5/' + icons[tool.id];
            if (this.studioWindow) {
                this.tools[0].role = '梳走爪印上的毛团';
                this.tools[1].role = '轻擦爪印，抹出泡沫';
            }
        }
    }

    private buildHUD(): void {
        const header = createLevelHeading(this.hudLayer, this.level.title, () => {
            if (!this.finished) this.cbs.onBackHome();
        }, () => this.triggerSmartPuzzleHint());
        this.progressLabel = header.progress;

        const { note } = createCatNote(this.hudLayer, 'InfoCard');
        this.stageTitleLabel = createLabel(note, '', 32, COLORS.textDark, 60, 25, true, 452);
        this.toolDescLabel = createLabel(note, '', 25, COLORS.textMuted, 60, -14, false, 448);
        const track = createUINode('ProgressBg', note);
        track.setPosition(60, -39, 0);
        drawRoundedPanel(track, 444, 12, 6, COLORS.wood, COLORS.seam, 1, false);
        this.progressFillGfx = createUINode('ProgressFill', track).addComponent(Graphics);

        // Bottom Interactive 4-Tool Selector Dock
        const dock = createUINode('ToolDock', this.hudLayer);
        dock.setPosition(0, -515, 0);
        pin(dock, -0.85);
        const rail = createUINode('ToolRail', dock);
        rail.setPosition(0, 14, 0);
        drawToolTray(rail, 196, 156);
        // A shared highlight follows the selected tool without resizing its touch bounds.
        this.selectedFrame = createUINode('ToolSelection', rail);
        drawRoundedPanel(this.selectedFrame, 140, 132, 26, new Color(255, 226, 148), new Color(183, 107, 38), 3, true);
        const check = createUINode('SelectedTick', this.selectedFrame);
        check.setPosition(53, 47, 0);
        drawRoundedPanel(check, 35, 35, 17, COLORS.leafInk, COLORS.cream, 3, false);
        createLabel(check, '✓', 23, COLORS.white);

        this.tools.forEach((t, idx) => {
            const tx = -234 + idx * 156;
            const slot = createUINode(`ToolBtn_${t.id}`, dock);
            slot.setPosition(tx, 14, 0);
            createSpriteNode(slot, t.icon, 74, 74, 0, 20);
            createLabel(slot, t.name, 26, COLORS.textDark, 0, -39, true, 144);
            const badge = createUINode('AvailableSpots', slot);
            badge.setPosition(53, 47, 0);
            drawRoundedPanel(badge, 36, 36, 18, COLORS.leafInk, COLORS.cream, 3, false);
            this.toolCounts.set(t.id, createLabel(badge, '', 24, COLORS.white, 0, 0, true));
            badge.active = false;

            touchTarget(slot, 144, 134);
            bindButtonPress(slot, () => {
                if (this.finished || this.stroke) return;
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
            if (active) this.selectedFrame.setPosition(node.position.x, 0, 0);
            Tween.stopAllByTarget(node);
            tween(node).to(0.1, { scale: active ? new Vec3(1.04, 1.04, 1) : new Vec3(1, 1, 1) }).start();
        });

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
        // Seedbeds, stone pools and the studio window already have painted borders.
        if (!this.illustratedBathOrGarden && !this.studioWindow) drawWorkMat(this.stageLayer);

        if (this.level.mode === 'asmr_spa') {
            const cat = getSpaCat(this.level);
            if (this.illustrated) {
                const music = stageArt(this.level)?.music;
                createSpriteNode(this.stageLayer, music ? 'textures/a6/music/towel' : 'textures/a2/towel', 574, 565, 0, -22);
                if (music) createSpriteNode(this.stageLayer, 'textures/a6/music/clef', 50, 50, -187, 290);
            }
            const tag = createUINode('NamePlate', this.stageLayer);
            tag.setPosition(0, 290, 0);
            drawHintPaper(tag, 334, 66);
            createLabel(tag, `${cat.name}  ·  ${cat.breed}`, 25, COLORS.textDark, 0, 0, true, 298);
            // The puzzle's fur, mud, soap and water layers reveal this same cat throughout.
            this.mainSubjectNode = createSpriteNode(this.stageLayer, cat.texture, 390, 390, 0, -20);
            this.buildLayeredCleaningPuzzle('spa');
        } else if (this.level.mode === 'asmr_unbox') {
            this.mainSubjectNode = this.archive
                ? createSpriteNode(this.stageLayer, 'textures/a6/library/parcel', 486, 478, 0, -8)
                : createSpriteNode(this.stageLayer, 'textures/asmr/cardboard_box', 556, 478, 0, -12);
            this.buildUnboxingOrderPuzzle();
        } else if (this.level.mode === 'asmr_onsen') {
            this.mainSubjectNode = this.illustrated
                ? createSpriteNode(this.stageLayer, stageArt(this.level)?.cinema ? 'textures/a6/cinema/pool' : 'textures/a5/stone_pool', 608, 608, 0, -15)
                : createSpriteNode(this.stageLayer, 'textures/furniture/furn_onsen_pool_s0', 430, 300, 0, -25);
            this.buildLayeredCleaningPuzzle('onsen');
        } else if (this.level.mode === 'asmr_garden') {
            this.mainSubjectNode = this.illustrated
                ? createSpriteNode(this.stageLayer, 'textures/a5/seedbed', 608, 608, 0, -15)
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
            } else if (stageTemplateId(this.level) === PARTY_LEVEL) {
                this.partyCake = createPartyCake(this.stageLayer);
            } else {
                this.mainSubjectNode = createSpriteNode(this.stageLayer, 'textures/items/item_matcha_cake', 360, 360, 0, -20);
            }
            this.buildCakeRecipePuzzle();
        } else {
            this.mainSubjectNode = this.studioWindow
                ? createSpriteNode(this.stageLayer, 'textures/a6/studio/window', 566, 574, 0, -15)
                : this.illustrated
                ? createSpriteNode(this.stageLayer, 'textures/a2/cabinet', 488, 504, 0, -18)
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
        } else if (theme === 'spa') {
            // Keep all four layers on the chest and paws, clear of the eyes and nose.
            coords = [[-120, 125], [115, 118], [-143, -26], [-4, -68], [143, -32], [-106, -171], [106, -168]];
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
        if (t.kind === 'mud' && t.blockedByIds.length) return;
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
                position: new Vec3(t.x + (strip ? (t.peelFromRight ? -68 : 68) : 0), t.y + 14, 0),
                scale: strip ? new Vec3(0.48, 0.95, 1) : new Vec3(0.55, 0.55, 1),
            }, { easing: 'quadOut' }).call(() => t.node.destroyAllChildren()).start();
            return;
        }
        t.node.destroyAllChildren();
        t.node.removeAllChildren();
        t.ringGfx = undefined;
        t.material = t.overlay = undefined;
        t.contactX = t.contactY = t.peelFromRight = undefined;
        t.icingTrail = undefined;

        const blocked = this.isTargetBlocked(t);
        t.focus = undefined;
        if (blocked && t.kind !== 'tape') return;

        if (t.kind === 'tape') {
            // Keep both ends clear of the animated swipe through the centre.
            const strip = createUINode('Seal', t.node);
            drawRoundedPanel(strip, 336, 56, 16, blocked ? new Color(245, 221, 178) : new Color(255, 225, 127),
                blocked ? COLORS.woodDark : COLORS.binding, 3, true);
            const number = createUINode('Number', strip);
            number.setPosition(-138, 0, 0);
            drawRoundedPanel(number, 42, 42, 20, blocked ? COLORS.cream : COLORS.woodDark, null, 0, false);
            createLabel(number, String(t.orderBadge), 27, COLORS.textDark);
            createSpriteNode(strip, blocked ? 'textures/a2/lock' : 'textures/asmr/tool_cutter', 42, 42, 137, 0);
            const seam = createUINode('Perforation', strip).addComponent(Graphics);
            seam.strokeColor = blocked ? COLORS.seam : COLORS.binding;
            seam.lineWidth = 3;
            for (let x = -102; x < 102; x += 24) {
                seam.moveTo(x, 0);
                seam.lineTo(x + 12, 0);
            }
            seam.stroke();
            return;
        }
        if (t.kind === 'ribbon') {
            const tag = createUINode('RibbonStep', t.node);
            drawHintPaper(tag, 166, 72);
            createSpriteNode(tag, 'textures/a2/bow', 45, 45, -48, 0);
            createLabel(tag, '系丝带', 24, COLORS.textDark, 23, 0, true, 94);
            return;
        }

        // Quiet markers stay behind the illustration. Work progress draws above it.
        const focus = createUINode('SpotLight', t.node);
        t.focus = focus;
        focus.active = t.requiredTool === this.selectedTool;
        const glow = focus.addComponent(Graphics);
        glow.fillColor = new Color(255, 228, 141, 86);
        glow.circle(0, 0, 48);
        glow.fill();
        glow.strokeColor = new Color(183, 104, 32, 190);
        glow.lineWidth = 6;
        glow.circle(0, 0, 47);
        glow.stroke();
        glow.strokeColor = new Color(255, 241, 162);
        glow.lineWidth = 3;
        glow.circle(0, 0, 47);
        glow.stroke();

        if (this.level.mode === 'asmr_cake') {
            if (t.kind === 'cream') {
                const mark = createUINode('PipingSpot', t.node);
                drawRoundedPanel(mark, 72, 72, 34, COLORS.cream, COLORS.woodDark, 2, false);
                createSpriteNode(mark, 'textures/ui/cat_paw_overlay', 52, 52);
                t.material = mark;
            } else {
                // Keep the rosette and strawberry visible while the next action changes.
                const tag = createUINode('Step', t.node);
                tag.setPosition(0, -39, 0);
                drawHintPaper(tag, 96, 46);
                createLabel(tag, t.kind === 'petal' ? '放草莓' : '烘烤', 21, COLORS.textDark, 0, 0, true, 85);
            }
            return;
        }

        const garden = this.level.mode === 'asmr_garden' ? GARDEN_STEPS[t.kind as keyof typeof GARDEN_STEPS] : undefined;
        const tangle = this.level.mode === 'asmr_onsen' && t.kind === 'fur';
        const art = t.kind === 'polish' ? 'wax' : t.kind === 'shine' ? 'glint' : t.kind;
        const paint = this.studioWindow && t.kind === 'mud';
        const path = paint ? 'textures/a6/studio/paw'
            : garden ? 'textures/a5/' + garden : tangle ? 'textures/a5/tangle' : 'textures/a2/' + art;
        const size = garden || t.kind === 'foam' ? 94 : 80;
        const material = createSpriteNode(t.node, path, size, size);
        t.material = material;
        if (paint) material.angle = t.x < 0 ? -22 : 18;
        material.setScale(0.78, 0.78, 1);
        tween(material).to(0.16, { scale: Vec3.ONE }, { easing: 'backOut' }).start();
    }

    // Keep changes local to the illustration. Neither the hit area nor the tool path moves.
    private paintMaterial(t: PuzzleTarget, g: Graphics, f: number): void {
        const mode = this.level.mode;
        const sprite = t.material;
        const x = Math.max(-32, Math.min(32, t.contactX ?? 0));
        const y = Math.max(-32, Math.min(32, t.contactY ?? 0));
        const garden = mode === 'asmr_garden';
        const cake = mode === 'asmr_cake';
        if (sprite) {
            Tween.stopAllByTarget(sprite);
            if (garden && t.kind === 'water') {
                sprite.setScale(0.9 + 0.24 * f, 0.86 + 0.34 * f, 1);
                sprite.setPosition(0, 9 * f, 0);
            } else if (t.kind === 'fur') {
                // Pull the covering with the comb, but leave the hit area on the mat.
                const size = 1 - 0.56 * f;
                sprite.setScale(size * (1 + Math.abs(x) / 180), size, 1);
                sprite.angle = garden ? -x * 0.6 : -x * 0.42;
                sprite.setPosition(x * 0.38, y * 0.16 + (garden ? 28 : 15) * f, 0);
                const opacity = sprite.getComponent(UIOpacity) || sprite.addComponent(UIOpacity);
                opacity.opacity = Math.round(255 - 206 * f);
                this.drawLooseFibres(g, x, f, garden);
            } else if (t.kind === 'screw') {
                sprite.angle = -125 * f;
                sprite.setScale(1 - f * 0.15, 1 - f * 0.15, 1);
            } else {
                const size = 1 - f * 0.24;
                sprite.setScale(size, size, 1);
                const opacity = sprite.getComponent(UIOpacity) || sprite.addComponent(UIOpacity);
                opacity.opacity = Math.round(255 - 166 * f);
            }
        }
        if (t.kind === 'tape') {
            const direction = t.peelFromRight ? -1 : 1;
            const start = -105 * direction;
            const end = start + 210 * direction * f;
            // The two edges part behind the blade. Never cover the number or cutter.
            const gap = 4 + 8 * f;
            g.fillColor = new Color(132, 74, 38, 218);
            g.moveTo(start, gap); g.lineTo(end, 0); g.lineTo(start, -gap);
            g.close(); g.fill();
            g.lineWidth = 3;
            g.strokeColor = new Color(255, 250, 211);
            g.moveTo(start, -gap); g.lineTo(end, 0); g.stroke();
            const fold = end - direction * Math.min(28, f * 210);
            g.fillColor = new Color(193, 120, 53, 130);
            g.moveTo(end, 0); g.lineTo(fold, 4); g.lineTo(end, 19); g.close(); g.fill();
            g.fillColor = COLORS.cream;
            g.moveTo(end, 0); g.lineTo(fold, 9); g.lineTo(end, 19); g.close(); g.fill();
        } else if (cake && (t.kind === 'cream' || t.kind === 'petal')) {
            const cream = t.kind === 'cream';
            if (!t.overlay) {
                const path = cream ? (this.illustratedCake ? 'a5/icing' : 'a2/cream')
                    : (this.illustratedCake ? 'a5/strawberry' : 'a2/berry');
                const size = cream ? (this.illustratedCake ? 103 : 122) : 66;
                t.overlay = createSpriteNode(t.node, 'textures/' + path, size, size);
                g.node.setSiblingIndex(t.node.children.length - 1);
            }
            const size = 0.28 + 0.72 * f;
            t.overlay.setScale(size, size * (0.78 + f * 0.22), 1);
            t.overlay.setPosition(0, cream ? 8 : 29 + 10 * (1 - f), 0);
            if (cream) this.drawIcingTrail(t, g, f);
        } else if (mode === 'asmr_onsen' && (t.kind === 'foam' || t.kind === 'water')) {
            const width = 14 + f * 32;
            g.strokeColor = new Color(230, 255, 255, 210);
            g.lineWidth = 3;
            g.ellipse(x * 0.45, y * 0.45, width, width * 0.48);
            g.stroke();
            g.strokeColor = new Color(125, 212, 228, 180);
            g.ellipse(x * 0.45, y * 0.45, width * 0.66, width * 0.31);
            g.stroke();
        } else if (garden && t.kind === 'foam') {
            g.fillColor = new Color(141, 218, 250, 215);
            for (const side of [-1, 0, 1]) {
                g.ellipse(x + side * 12, y + Math.abs(side) * 9, 4, 7);
                g.fill();
            }
        } else if (garden && t.kind === 'mud') {
            // New soil fills the hole from the bottom up.
            g.fillColor = new Color(147, 92, 55, 216);
            g.ellipse(0, -16 + 12 * f, 13 + 20 * f, 4 + 13 * f);
            g.fill();
            g.fillColor = new Color(229, 173, 104);
            for (const side of [-1, 0, 1]) {
                g.circle(x * 0.28 + side * 10, -16 + 16 * f - Math.abs(side) * 4, 2.6);
                g.fill();
            }
        } else if (mode === 'asmr_clean' && t.kind === 'mud') {
            g.strokeColor = new Color(255, 251, 221, 207);
            g.lineWidth = 4;
            for (const offset of [-5, 5]) {
                const cy = y * 0.6 + offset;
                g.moveTo(x * 0.55 - 16, cy);
                g.quadraticCurveTo(x * 0.55, cy + 9, x * 0.55 + 16, cy);
            }
            g.stroke();
        } else if (!garden && t.kind === 'water') {
            g.strokeColor = new Color(255, 254, 230, 204);
            g.lineWidth = 3;
            for (const side of [-1, 1]) {
                const px = x * 0.4 + side * 12;
                g.moveTo(px, y * 0.35);
                g.quadraticCurveTo(px + 11, 10 + f * 12, px - 2, 21 + f * 16);
            }
            g.stroke();
        } else if (!garden && (t.kind === 'mud' || t.kind === 'foam')) {
            const radius = t.kind === 'mud' ? 5 + f * 6 : 11 - f * 6;
            g.fillColor = new Color(247, 253, 255, 195);
            for (const side of [-1, 0, 1]) {
                g.circle(x + side * 13, y + (side ? -6 : 5), radius - Math.abs(side) * 2);
                g.fill();
            }
        }
    }

    private drawLooseFibres(g: Graphics, x: number, f: number, garden: boolean): void {
        const fade = Math.round(220 * Math.sin(Math.PI * f));
        if (garden) {
            g.fillColor = new Color(146, 87, 45, fade);
            for (const side of [-1, 0, 1]) {
                g.circle(side * (8 + 20 * f), -6 - (side ? 16 : 26) * f, 4 - f * 2);
                g.fill();
            }
            return;
        }
        g.lineWidth = 3;
        g.strokeColor = new Color(255, 242, 197, fade);
        for (const side of [-1, 0, 1]) {
            const px = x * 0.62 + side * (8 + 10 * f);
            const py = 10 + f * 24 - Math.abs(side) * 8;
            g.moveTo(px - 6, py);
            g.quadraticCurveTo(px, py + 9, px + 6, py + side * 3);
        }
        g.stroke();
    }

    private drawIcingTrail(t: PuzzleTarget, g: Graphics, f: number): void {
        const trail = t.icingTrail;
        if (!trail?.length) return;
        // Let the hand-painted rosette take over as the last coil settles.
        const alpha = Math.round(240 * Math.min(1, (1 - f) * 3));
        for (const width of [14, 9]) {
            const ink = width === 14 ? new Color(220, 165, 113, alpha) : new Color(255, 252, 227, alpha);
            g.lineWidth = width;
            g.strokeColor = ink;
            let connected = false;
            for (let i = 1; i < trail.length; i++) {
                const p = trail[i], prev = trail[i - 1];
                if (p.start) continue;
                if (prev.start) g.moveTo(prev.x, prev.y);
                g.lineTo(p.x, p.y);
                connected = true;
            }
            if (connected) g.stroke();
            const last = trail[trail.length - 1];
            g.fillColor = ink;
            g.circle(last.x, last.y, width / 2);
            g.fill();
        }
    }

    private drawWorkProgress(t: PuzzleTarget): void {
        // Reuse the sprite, label and ring while the material stays the same.
        if (!t.ringGfx) t.ringGfx = createUINode('ProgressRing', t.node).addComponent(Graphics);
        const ring = t.ringGfx;
        const fraction = 1 - t.hp / t.maxHp;
        const strip = t.kind === 'tape' || t.kind === 'ribbon';
        ring.clear();
        this.paintMaterial(t, ring, fraction);
        const ink = strip ? new Color(166, 82, 39) : t.kind === 'foam' || t.kind === 'water'
            ? new Color(37, 126, 165) : new Color(28, 133, 102);
        ring.strokeColor = ink;
        ring.lineWidth = 7;
        let x: number, y: number;
        if (strip) {
            const width = t.kind === 'tape' ? 316 : 128;
            const dir = t.peelFromRight ? -1 : 1;
            x = dir * width * (fraction - 0.5);
            y = t.kind === 'tape' ? -26 : -41;
            ring.moveTo(-dir * width / 2, y);
            ring.lineTo(x, y);
        } else {
            // Leave space below the progress arc for cake decorations.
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
        } else this.positionTool(pt);
    }

    private positionTool(pt: Vec2): void {
        const tool = this.toolCursorNode;
        if (!tool?.isValid) return;
        tool.active = Math.abs(pt.x) <= 295 && pt.y <= 295 && pt.y >= -320;
        if (!tool.active) return;
        // Move above the finger near the right edge instead of flipping sides.
        const edge = Math.max(0, (pt.x - 115) / 180);
        tool.setPosition(pt.x + 58 * (1 - edge), pt.y + 50 + 26 * edge, 0);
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
            // Prefer the selected tool only along the shared edge of two spots.
            const score = d + (this.isTargetBlocked(t) ? 500 : t.requiredTool === this.selectedTool ? 0 : 12);
            if (score < best) { target = t; best = score; }
        }
        if (target?.kind !== 'cream') this.stroke.piping = undefined;
        if (!target) return;
        const blocked = this.isTargetBlocked(target);
        if (blocked || target.requiredTool !== this.selectedTool) {
            // A completed spot can transform under the finger mid-stroke.
            if (this.stroke.worked) return;
            const next = blocked ? this.targets.find(t => target!.blockedByIds.indexOf(t.id) >= 0
                && !t.done && !this.isTargetBlocked(t)) || this.targets.find(t => !t.done && !this.isTargetBlocked(t)) : target;
            const tool = this.tools.find(s => s.id === next?.requiredTool);
            const tip = next?.kind === 'tape' ? fmt`用拆箱刀横划 ${next.orderBadge} 号胶带`
                : blocked && target.kind === 'ribbon' && tool ? fmt`先用${tool.name}完成装饰`
                : `${tr(blocked ? '请先用' : '这里需要')}${tr(tool?.name || '合适工具')}`;
            this.showRateLimitedTip(tip, next || target);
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
        target.contactX = x - target.x;
        target.contactY = y - target.y;
        if (target.kind === 'cream') {
            // Keep the real stroke inside this paw print. Store points by distance,
            // not frame count, and never join two separate finger strokes.
            const trail = target.icingTrail ??= [];
            const scale = Math.min(1, 36 / Math.max(1, Math.hypot(target.contactX, target.contactY)));
            const px = target.contactX * scale, py = target.contactY * scale;
            const last = trail[trail.length - 1];
            const start = !last || this.stroke.piping !== target;
            if (start || Math.hypot(px - last.x, py - last.y) >= 6) {
                trail.push({ x: px, y: py, start });
                if (trail.length > 32) {
                    trail.shift();
                    trail[0].start = true;
                }
            }
            this.stroke.piping = target;
        }
        if (target.kind === 'tape' && target.peelFromRight === undefined) target.peelFromRight = x > target.x;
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
                if (target.kind === 'shine') spawnSparkles(this.fxLayer, x, y, 2, '#FFE082');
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
        spawnSparkles(this.fxLayer, t.x, t.y, t.nextStage ? 2 : 4, '#FFD452');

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
                    const petal = createSpriteNode(this.stageLayer, stageArt(this.level)?.cinema ? 'textures/a2/glint' : 'textures/a5/petal', 46, 46, t.x - 7, t.y + 9);
                    petal.setScale(0.6, 0.6, 1);
                    tween(petal).to(0.36, { position: new Vec3(t.x, t.y, 0), scale: Vec3.ONE }, { easing: 'quadOut' }).start();
                }
            }

            // Re-render any targets that were blocked by this target (unlocks them visually!)
            for (const other of this.targets) {
                if (!other.done && other.blockedByIds.indexOf(t.id) !== -1) {
                    this.renderTargetVisual(other);
                    spawnSparkles(this.fxLayer, other.x, other.y, 2, '#94CE86');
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
            this.progressLabel.string = fmt`进度 ${this.completedWorkUnits} / ${this.totalWorkUnits}`;
        }
        if (this.progressFillGfx) {
            this.progressFillGfx.clear();
            const w = Math.max(12, 444 * pct);
            if (pct > 0.01) {
                this.progressFillGfx.fillColor = COLORS.mint;
                this.progressFillGfx.roundRect(-222, -6, w, 12, 6);
                this.progressFillGfx.fill();
            }
        }

        const activeSpots = this.targets.filter(t => !t.done && !this.isTargetBlocked(t));
        const matching = activeSpots.filter(t => t.requiredTool === this.selectedTool);
        // The selected tool already has a checkmark and a count in the note.
        this.toolCounts.forEach((label, id) => {
            const count = activeSpots.filter(t => t.requiredTool === id).length;
            label.node.parent!.active = count > 0 && id !== this.selectedTool;
            label.string = String(count);
        });
        for (const t of activeSpots) {
            if (t.focus) t.focus.active = t.requiredTool === this.selectedTool;
        }
        if (!this.stageTitleLabel) return;
        if (this.totalWorkUnits > 0 && this.completedWorkUnits === this.totalWorkUnits) {
            this.stageTitleLabel.string = tr(this.archive ? '典藏匣养护完成！'
                : this.level.mode === 'asmr_unbox' ? '家具组装完成！'
                : this.level.mode === 'asmr_cake' ? '庆典蛋糕完成！' : '所有工序已完成！');
            if (this.toolDescLabel) this.toolDescLabel.string = '';
            return;
        }

        const next = matching.find(t => t.hp < t.maxHp) || matching[0] || activeSpots[0];
        if (!next) return;
        const tool = this.tools.find(s => s.id === next.requiredTool)!;
        const tape = next.kind === 'tape';
        const action = tape ? fmt`横划 ${next.orderBadge} 号胶带` : tool.role;
        this.stageTitleLabel.string = tr(matching.length ? action : fmt`换用${tool.name}`);
        if (this.toolDescLabel) {
            this.toolDescLabel.string = tr(!matching.length ? action
                : tape ? fmt`${tool.name} · 按 1 至 4 的顺序拆封`
                : next.kind === 'ribbon' ? '丝带盒 · 最后一步'
                : fmt`${tool.name} · 还剩 ${matching.length} 处`);
        }
    }

    private triggerSmartPuzzleHint(): void {
        const now = Date.now();
        if (this.finished || this.stroke || now < this.hintReadyAt) return;
        const available = this.targets.filter(t => !t.done && !this.isTargetBlocked(t));
        const target = available.find(t => t.requiredTool === this.selectedTool && t.hp < t.maxHp)
            || available.find(t => t.requiredTool === this.selectedTool) || available[0];
        if (!target) return;
        this.hintReadyAt = now + 300;

        if (this.selectedTool !== target.requiredTool) {
            this.selectTool(target.requiredTool, false);
        }
        if (this.guideHandNode && this.guideHandNode.isValid) {
            this.guideHandNode.destroy();
        }
        this.guideHandNode = this.showGesture(target);
        this.tipTime = 0;
        this.updateProgressUI();
    }

    private spawnFirstHintHand(): void {
        const first = this.targets.find(t => !t.done && !this.isTargetBlocked(t) && t.requiredTool === this.selectedTool)
            || this.targets.find(t => !t.done && !this.isTargetBlocked(t));
        if (first) this.guideHandNode = this.showGesture(first);
    }

    private showGesture(target: PuzzleTarget): Node {
        const strip = target.kind === 'tape' || target.kind === 'ribbon';
        const scrub = target.kind === 'fur' || (target.kind === 'mud' && this.level.mode === 'asmr_clean');
        const reach = target.kind === 'tape' ? 79 : strip ? 48 : 32;
        return createGuideHand(this.fxLayer, target.x - reach, target.y, target.x + reach, target.y,
            '', undefined, strip ? 'strip' : target.kind === 'cream' ? 'circle' : scrub ? 'scrub' : true);
    }

    private showRateLimitedTip(msg: string, target: PuzzleTarget): void {
        const now = Date.now();
        if (now - this.lastHintTime < 1100) return;
        this.lastHintTime = now;
        AudioManager.instance.playSfx('sfx_btn', 0.6);
        if (this.stageTitleLabel) this.stageTitleLabel.string = tr(msg);
        const tool = this.tools.find(s => s.id === target.requiredTool);
        if (this.toolDescLabel && tool) this.toolDescLabel.string = tr(tool.role);
        this.tipTime = 1.6;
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
                bonusMsg = '新伙伴入住了';
            }
        }
        if (stageArt(this.level)?.observatory && this.partyCake) {
            if (this.stageTitleLabel) this.stageTitleLabel.string = tr('银河庆典蛋糕完成！');
            bonusMsg = adoptedCatId ? '新伙伴星河来参加盛典啦！' : '星河又来分享蛋糕啦！';
            for (const side of [-1, 1]) {
                const star = createSpriteNode(this.partyCake, 'textures/a2/glint', 62, 62, side * 180, 45);
                star.setScale(0, 0, 1);
                tween(star).delay(side < 0 ? 0.1 : 0.3).to(0.18, { scale: Vec3.ONE })
                    .to(0.3, { scale: new Vec3(0, 0, 1) }).call(() => star.destroy()).start();
            }
        } else if (this.illustratedCake) {
            if (this.stageTitleLabel) this.stageTitleLabel.string = tr('彩虹庆典蛋糕完成！');
            bonusMsg = adoptedCatId ? '薄荷糖来参加庆典啦！' : '彩虹蛋糕做好啦！';
        } else if (this.illustratedBathOrGarden) {
            const bath = this.level.mode === 'asmr_onsen';
            if (bath) this.showBathGuest();
            const guest = bath ? getSpaCat(this.level).name : '';
            bonusMsg = bath ? fmt`${guest}来泡温泉啦！` : '五朵星愿花都开了！';
            const cinema = stageArt(this.level)?.cinema;
            if (cinema) bonusMsg = adoptedCatId ? '新伙伴爆米花来泡温泉啦！' : '爆米花又来看星星啦！';
            if (this.stageTitleLabel) this.stageTitleLabel.string = tr(cinema ? '星空温泉准备好了' : bath ? '樱花温泉准备好了' : '星愿花培育完成');
            if (stageArt(this.level)?.flowerShop) {
                if (this.stageTitleLabel) this.stageTitleLabel.string = tr('五朵玫瑰星愿花都开了！');
                bonusMsg = adoptedCatId ? '花香引来了新伙伴蔷薇！' : '蔷薇又闻到熟悉的花香啦！';
            }
        }
        if (this.level.mode === 'asmr_spa' && this.mainSubjectNode) {
            const cat = getSpaCat(this.level);
            bonusMsg = fmt`${cat.name}的毛又干净又蓬松！`;
            if (this.stageTitleLabel) this.stageTitleLabel.string = tr(stageArt(this.level)?.music ? '音符准备好登台啦！' : '全部洗护工序已完成');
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
            bonusMsg = owned ? '组装完成！庄园里已经有这件家具啦' : '新家具送到庄园了';
        }

        if (this.level.mode === 'asmr_clean') {
            if (this.studioWindow) {
                const cat = getSpaCat(this.level);
                const painter = createSpriteNode(this.stageLayer, cat.texture, 196, 196, 142, -201);
                painter.setScale(0, 0, 1);
                tween(painter).delay(0.1).to(0.3, { scale: Vec3.ONE }, { easing: 'backOut' }).start();
                if (this.stageTitleLabel) this.stageTitleLabel.string = tr('阳光又洒进画室啦！');
                bonusMsg = adoptedCatId ? '小画家颜料来报到！' : '颜料又找到了画画的灵感！';
            }
            for (const side of [-1, 1]) {
                const shine = createSpriteNode(this.stageLayer, 'textures/a2/glint', 76, 76, side * 128, side * 92);
                shine.setScale(0, 0, 1);
                tween(shine).delay(side < 0 ? 0.1 : 0.28).to(0.16, { scale: Vec3.ONE })
                    .to(0.27, { scale: new Vec3(0, 0, 1) }).call(() => shine.destroy()).start();
            }
        }
        if (this.toolDescLabel) this.toolDescLabel.string = tr(bonusMsg);
        tween(this.root).delay(0.24).call(() => AudioManager.instance.playSfx('sfx_win', 0.78))
            .delay(0.71).call(() => this.cbs.onWin(12, adoptedCatId)).start();
    }
}
