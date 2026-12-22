import {
    Color,
    EventTouch,
    Graphics,
    Label,
    Node,
    Sprite,
    Tween,
    tween,
    UIOpacity,
    UITransform,
    Vec2,
    Vec3,
} from 'cc';
import { AssetManager } from '../core/AssetManager';
import { AudioManager } from '../core/AudioManager';
import { CATS, getChapterTheme, openingBackdrop, stageArt, displayGoods, ITEM_MAP, ITEMS, LEVEL_BUFFS, LEVELS } from '../core/GameConfig';
import { SaveManager } from '../core/SaveManager';
import { ChapterThemeDef, LevelBuffDef, LevelBuffId, LevelDef, ShelfLevelConfig } from '../core/Types';
import {
    COLORS,
    pin, gestureDistance,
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

type Material = 'glass' | 'ceramic' | 'wood' | 'paper' | 'soft' | 'tin';
const MATERIALS: Record<string, Material> = {
    tuna_can: 'tin', pink_can: 'tin', yarn_ball: 'soft', milk: 'glass',
    paw_cup: 'ceramic', fish_bag: 'paper', matcha_cake: 'soft', plant: 'ceramic',
    bell: 'tin', cushion: 'soft', jam_jar: 'glass', coffee_pot: 'ceramic',
    candle: 'glass', book: 'paper', pudding: 'soft', gift_box: 'paper',
};
// The same item ID can be a teapot in one room and a wooden pail in another.
const SKIN_MATERIALS: Record<string, Material> = {
    'textures/a5/pail': 'wood', 'textures/a5/basket': 'wood', 'textures/a5/windmill': 'paper',
    'textures/a5/balloon': 'soft', 'textures/a5/carrot': 'soft',
    'textures/a6/tart': 'soft', 'textures/a6/lavender': 'soft',
    'textures/a6/library/candle': 'tin', 'textures/a6/library/coffee_pot': 'tin',
    'textures/a6/music/pink_can': 'soft', 'textures/a6/music/yarn_ball': 'tin',
    'textures/a6/studio/gift_box': 'wood', 'textures/a6/studio/yarn_ball': 'wood',
    'textures/a6/studio/tuna_can': 'soft', 'textures/a6/studio/pink_can': 'soft',
    'textures/a6/cinema/pudding': 'paper', 'textures/a6/cinema/pink_can': 'glass',
    'textures/a6/cinema/tuna_can': 'soft', 'textures/a6/cinema/paw_cup': 'glass',
    'textures/a6/cinema/cushion': 'paper', 'textures/a6/cinema/yarn_ball': 'tin',
    'textures/a6/cinema/bell': 'wood', 'textures/a6/cinema/gift_box': 'soft',
    'textures/a6/observatory/pink_can': 'glass', 'textures/a6/observatory/yarn_ball': 'glass',
    'textures/a6/observatory/fish_bag': 'soft',
};

const GOODS_BOTTOM_PADDING: Record<string, number> = {
    tuna_can: 25, yarn_ball: 15, paw_cup: 17, matcha_cake: 6, cushion: 19,
    jam_jar: 9, coffee_pot: 14, pudding: 23,
};

interface SlotData {
    index: number;
    layers: (string | null)[][]; // layers[0] is front row (3 slots), layers[1..] are back rows
    mysteryMask: boolean[]; // front row mystery gift wrapper flags
    taped: boolean;
    pawBlocked: boolean;
    lockCount: number; // >0 means glass cabinet locked until N matches completed
    isExtra: boolean;
    x: number;
    y: number;
    w: number;
    h: number;
    node: Node;
    highlightGfx: Graphics;
    tapeNode?: Node;
    pawNode?: Node;
    lockNode?: Node;
    frontNodes: (Node | null)[];
    backNodes: (Node | null)[];
}

interface BoardSnapshot {
    slots: {
        layers: (string | null)[][];
        mysteryMask: boolean[];
        taped: boolean;
        pawBlocked: boolean;
        lockCount: number;
    }[];
    movesCount: number;
}

export interface GameplayCallbacks {
    onWin: (bonusFish: number, adoptedCatId?: string) => void;
    onLose: (reason: string) => void;
    onBackHome: () => void;
    onWatchAd: (desc: string, onReward: () => void, onCancel?: () => void) => void;
}

export class ShelfSortGame {
    private root: Node;
    private level: LevelDef;
    private readonly illustrated: boolean;
    private cfg: ShelfLevelConfig;
    private theme: ChapterThemeDef;
    private readonly cubbyTexture: string;
    private cbs: GameplayCallbacks;

    private boardLayer: Node;
    private dragLayer: Node;
    private fxLayer: Node;
    private hudLayer: Node;

    private slots: SlotData[] = [];
    private history: BoardSnapshot[] = [];
    private selected: { slotIdx: number; posIdx: number } | null = null;
    private draggingNode: Node | null = null;
    private lifted?: { node: Node; y: number };
    private press: { id: number; start: Vec2; slot: SlotData; pos: number; moved: boolean } | null = null;

    private combo = 0;
    // A move and all exposed triples resolve synchronously. Keep one cue per voice.
    private landing?: Material;
    private packTone = 0;
    private opening?: 'shelf_latch' | 'shelf_peel';
    private lastMatchTime = 0;
    private remainingTriples = 0;
    private totalTriples = 0;
    private timeLeft = 0;
    private movesCount = 0;
    private finished = false;
    private extraSlotAdded = false;
    private conveyorTimer = 0;

    private currentOrderItem: string | null = null;
    private orderTimeLeft = 0;
    private readonly ORDER_DURATION = 28;
    private orderStreak = 0;
    private orderTimerGfx: Graphics | null = null;
    private orderBonusFish = 0;
    private feverBonusFish = 0;
    private extraBonusFish = 0;
    private goldenItemIds: Set<string> = new Set();
    private activeBuff: LevelBuffId | null = null;
    private pausedByBuffModal = false;
    private readonly extraSeconds = 35;
    private conveyorWarned = false;
    private feverEnergy = 0;
    private feverTimeLeft = 0;
    private feverFillGfx: Graphics | null = null;
    private feverLabel: Label | null = null;
    private orderSprite: Sprite | null = null;
    private orderLabel: Label | null = null;
    private mascotCatNode: Node | null = null;
    private propButtons: Record<string, Node> = {};
    private propReadyAt: Record<string, number> = {};

    private timerLabel: Label | null = null;
    private progressLabel: Label | null = null;
    private propLabels: Record<string, Label> = {};
    private guideHandNode: Node | null = null;
    private notice: Label;
    private noticePriority = 0;
    private noticeTime = 0;
    private feedbackTime = 0;
    private noticeCooldown = new Map<string, number>();
    private pawExplained = false;
    private readonly pawTip = '点一下猫爪，让小猫松开货架';
    private comboLabel: Label;
    private vipCheck: Label | null = null;
    private vipCheckTime = 0;
    private conveyorWarning: Node | null = null;
    private rewardPill: Node;
    private rewardLabel: Label;
    private rewardTime = 0;
    private mergeUntil = 0;
    private rewardSum = 0;

    constructor(parent: Node, level: LevelDef, cbs: GameplayCallbacks) {
        this.level = level;
        const backdrop = openingBackdrop(level);
        this.illustrated = !!backdrop;
        this.cfg = level.shelf!;
        const shelf = stageArt(level)?.shelf;
        const theme = getChapterTheme(level.id);
        this.cubbyTexture = shelf?.cubby ?? 'textures/a2/cubby';
        this.theme = shelf ? { ...theme, name: shelf.name, cabinetHex: shelf.frame, cabinetInnerHex: shelf.inset } : theme;
        this.cbs = cbs;

        this.root = createUINode('ShelfSortGame', parent);
        ensureUITransform(this.root, 720, 1280);

        createSpriteNode(this.root, backdrop || this.theme.bgTexture, 720, 1280, 0, 0);

        this.boardLayer = createUINode('BoardLayer', this.root);
        this.dragLayer = createUINode('DragLayer', this.root);
        this.fxLayer = createUINode('FxLayer', this.root);
        this.hudLayer = createUINode('HudLayer', this.root);

        this.timeLeft = this.cfg.timeLimit;

        this.buildHUD();
        this.generateAndBuildBoard();
        this.bindGlobalTouch();
        if (this.level.id === 1) {
            this.spawnTutorialHand();
            this.applyWinStreakOpeningBoost();
        } else {
            this.showPreLevelBuffPicker();
        }
    }

    public destroy(): void {
        if (this.root && this.root.isValid) {
            this.root.destroy();
        }
    }

    public revive(): void {
        this.finished = false;
        this.timeLeft = Math.max(this.timeLeft, 0) + 45;
        this.refreshTimer();
        for (const s of this.slots) {
            if (s.pawBlocked || s.taped || s.lockCount > 0) {
                this.noteOpening(s);
                s.pawBlocked = false;
                s.taped = false;
                s.lockCount = 0;
                this.renderSlot(s);
            }
        }
        if (this.countRemainingItems() >= 3 && this.removeExactTriple('#FFD452')) {
            this.packTone = this.packTone || 1;
        }
        spawnSparkles(this.fxLayer, 0, 120, 22, '#FFD452');
        this.showNotice('续关成功，加时 45 秒，清除 1 组', 3);
        this.checkWinOrDeadlock();
    }

    private formatTime(seconds: number): string {
        const sec = Math.max(0, Math.ceil(seconds));
        const ss = sec % 60;
        return `${Math.floor(sec / 60)}:${ss < 10 ? '0' : ''}${ss}`;
    }

    private displayedSecond = -1;
    private refreshTimer(): void {
        if (!this.timerLabel || this.displayedSecond === Math.ceil(this.timeLeft)) return;
        this.displayedSecond = Math.ceil(this.timeLeft);
        this.timerLabel.string = `⏱ ${this.formatTime(this.timeLeft)}`;
        this.timerLabel.color = this.timeLeft <= 15 ? new Color(224, 72, 72, 255) : COLORS.textDark;
    }

    // The HUD has one non-interactive line. Rescue > obstacle > tutorial > status.
    private showNotice(message: string, priority = 1, key = message): void {
        if (this.noticeTime > 0 && priority < this.noticePriority) return;
        if ((this.noticeCooldown.get(key) || 0) > this.feedbackTime) return;
        this.noticeCooldown.set(key, this.feedbackTime + 3);
        this.noticePriority = priority;
        this.noticeTime = priority >= 3 ? 1.8 : 1.3;
        this.notice.string = message;
        this.notice.color = priority >= 3 ? new Color(181, 66, 35, 255) : COLORS.textDark;
    }

    // Presentation only. The level settlement still reads the original three bonus counters.
    private showReward(amount: number): void {
        if (this.feedbackTime >= this.mergeUntil) {
            this.rewardSum = 0;
            this.mergeUntil = this.feedbackTime + 0.35;
        }
        this.rewardSum += amount;
        this.rewardLabel.string = `+${this.rewardSum} 小鱼干`;
        this.rewardTime = 0.75;
        this.rewardPill.active = true;
    }

    private updateFeedback(dt: number): void {
        this.feedbackTime += dt;
        if (this.noticeTime > 0 && (this.noticeTime -= dt) <= 0) this.notice.string = '';
        if (this.rewardTime > 0 && (this.rewardTime -= dt) <= 0) this.rewardPill.active = false;
        if (this.vipCheck && this.vipCheckTime > 0 && (this.vipCheckTime -= dt) <= 0) this.vipCheck.string = '';
        if (this.comboLabel.string && Date.now() - this.lastMatchTime >= this.comboWindow) this.comboLabel.string = '';
    }

    private get comboWindow(): number {
        return this.activeBuff === 'extra_time' ? 7000 : 5000;
    }

    private clearFeedback(): void {
        this.rewardPill.active = false;
        this.rewardTime = this.mergeUntil = this.noticeTime = this.vipCheckTime = 0;
        this.notice.string = this.comboLabel.string = '';
        if (this.vipCheck) this.vipCheck.string = '';
        if (this.conveyorWarning) this.conveyorWarning.active = false;
    }

    public update(dt: number): void {
        if (this.finished || this.pausedByBuffModal) return;
        this.updateFeedback(dt);

        if (this.cfg.timeLimit > 0) {
            this.timeLeft = Math.max(0, this.timeLeft - dt);
            this.refreshTimer();
            if (this.timeLeft <= 0) {
                this.cancelGesture();
                this.finished = true;
                this.clearFeedback();
                this.cbs.onLose('营业时间到了，差点就整理完啦！');
                return;
            }
        }

        // Timed VIP Cat Order countdown bar
        if (this.cfg.hasOrders && this.currentOrderItem) {
            this.orderTimeLeft -= dt;
            this.updateOrderTimerBar();
            if (this.orderTimeLeft <= 0) {
                this.orderStreak = 0;
                this.showNotice('VIP 订单已更新');
                this.pickNextOrder();
            }
        }

        const feverDur = this.activeBuff === 'fever_master' ? 11.0 : 8.0;
        if (this.feverTimeLeft > 0) {
            this.feverTimeLeft -= dt;
            if (this.feverTimeLeft <= 0) {
                this.feverTimeLeft = 0;
                this.feverEnergy = 0;
                if (this.feverLabel) this.feverLabel.string = '连续打包，蓄满开启狂欢';
            } else {
                this.feverEnergy = (this.feverTimeLeft / feverDur) * 100;
                if (this.feverLabel) this.feverLabel.string = `狂欢中 · 每组多得 5 鱼干 · ${Math.ceil(this.feverTimeLeft)} 秒`;
            }
            this.updateFeverBar();
        } else if (this.feverEnergy > 0 && Date.now() - this.lastMatchTime > 5500) {
            this.feverEnergy = Math.max(0, this.feverEnergy - dt * 10);
            this.updateFeverBar();
        }

        if (this.cfg.hasConveyor && !this.press) {
            this.conveyorTimer += dt;
            if (this.conveyorTimer >= 6.8 && !this.conveyorWarned) {
                this.conveyorWarned = true;
                if (this.conveyorWarning) this.conveyorWarning.active = true;
            }
            if (this.conveyorTimer >= 8.8) {
                this.conveyorTimer = 0;
                this.conveyorWarned = false;
                if (this.conveyorWarning) this.conveyorWarning.active = false;
                this.shiftConveyorRow();
            }
        }
    }

    // ==================== CORE INTEGRITY HELPERS ====================
    private captureSnapshot(): BoardSnapshot {
        return {
            slots: this.slots.map(s => ({
                layers: s.layers.map(row => [...row]),
                mysteryMask: [...s.mysteryMask],
                taped: s.taped,
                pawBlocked: s.pawBlocked,
                lockCount: s.lockCount,
            })),
            movesCount: this.movesCount,
        };
    }

    /**
     * Pre-level 3-choose-1 Tactical Buff Picker so every run has strategic variety!
     */
    private showPreLevelBuffPicker(): void {
        this.pausedByBuffModal = true;
        const pool = LEVEL_BUFFS.filter(b => {
            if (b.id === 'vip_gold' && !this.cfg.hasOrders) return false;
            if (b.id === 'gentle_paw' && !this.cfg.hasCatPaw) return false;
            if (b.id === 'extra_time' && this.cfg.timeLimit <= 0) return false;
            return true;
        });
        const choices: LevelBuffDef[] = [...pool].sort(() => Math.random() - 0.5).slice(0, 3);

        const mask = createUINode('BuffMask', this.hudLayer);
        drawRoundedPanel(mask, 720, 1280, 0, new Color(36, 24, 18, 165), null, 0, false);
        mask.on(Node.EventType.TOUCH_START, (e: EventTouch) => { e.propagationStopped = true; });

        const card = createUINode('BuffPanel', mask);
        drawPaperPanel(card, 636, 750, 32);
        card.setScale(0.82, 0.82, 1);
        tween(card).to(0.2, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();

        createLabel(card, '今日营业祝福', 38, COLORS.textDark, 0, 310, true, 590);
        createLabel(card, `${this.level.title}  ·  免费选一张`, 24, COLORS.textMuted, 0, 268, false, 590);

        choices.forEach((b, idx) => {
            const cy = 148 - idx * 168;
            const row = createUINode(`BuffChoice_${b.id}`, card);
            row.setPosition(0, cy, 0);
            const bgCol = new Color();
            Color.fromHEX(bgCol, b.colorHex);
            drawRoundedPanel(row, 566, 142, 24, bgCol, COLORS.outline, 3.5, true);

            const icoBg = createUINode('IconBg', row);
            icoBg.setPosition(-212, 0, 0);
            drawRoundedPanel(icoBg, 88, 88, 22, COLORS.cream, COLORS.outline, 3, false);
            createLabel(icoBg, b.icon, 42, COLORS.textDark, 0, -2, false);

            createLabel(row, b.name, 29, COLORS.textDark, 26, 28, true, 360);
            const desc = b.id === 'extra_time'
                ? `${this.formatTime(this.timeLeft)} → ${this.formatTime(this.timeLeft + this.extraSeconds)}（+${this.extraSeconds}秒），连击判定更宽松`
                : b.desc;
            createLabel(row, desc, 23, new Color(102, 72, 54, 255), 42, -20, false, 400);

            row.on(Node.EventType.TOUCH_END, () => {
                if (!this.pausedByBuffModal) return;
                AudioManager.instance.playSfx('sfx_btn', 0.7);
                if (mask.isValid) mask.destroy();
                this.applySelectedBuff(b);
            });
        });

        createCozyButton(card, '直接开局（不选祝福）', 326, 68, COLORS.warmPanel, () => {
            if (!this.pausedByBuffModal) return;
            if (mask.isValid) mask.destroy();
            this.pausedByBuffModal = false;
            this.refreshTimer();
            this.applyWinStreakOpeningBoost();
        }, 0, -310, 20);
    }

    private applySelectedBuff(b: LevelBuffDef): void {
        this.activeBuff = b.id;
        this.pausedByBuffModal = false;
        this.showNotice(`${b.name}已生效`);

        if (b.id === 'extra_time' && this.cfg.timeLimit > 0) {
            this.timeLeft += this.extraSeconds;
        } else if (b.id === 'golden_feast') {
            this.assignGoldenItems(2);
            this.slots.forEach(s => this.renderSlot(s));
        } else if (b.id === 'open_luck') {
            // Unseal 1 tape/lock & auto-clear 1 triple!
            for (const s of this.slots) {
                if (s.taped || s.lockCount > 0) {
                    this.noteOpening(s);
                    s.taped = false;
                    s.lockCount = 0;
                    this.renderSlot(s);
                    break;
                }
            }
            if (this.remainingTriples > 2 && this.removeExactTriple('#FFD452')) {
                this.packTone = 3;
            }
            this.checkWinOrDeadlock();
        }
        this.refreshTimer();
        this.applyWinStreakOpeningBoost();
    }

    private assignGoldenItems(extraCount = 1): void {
        const present = new Set<string>();
        for (const s of this.slots) {
            for (const l of s.layers) {
                for (const id of l) {
                    if (id && !this.goldenItemIds.has(id)) present.add(id);
                }
            }
        }
        const candidates = Array.from(present).sort(() => Math.random() - 0.5);
        for (let i = 0; i < Math.min(extraCount, candidates.length); i++) {
            this.goldenItemIds.add(candidates[i]);
        }
    }

    private countRemainingItems(): number {
        let total = 0;
        for (const s of this.slots) {
            for (const l of s.layers) {
                for (const id of l) {
                    if (id) total++;
                }
            }
        }
        return total;
    }

    private syncRemainingTriples(): void {
        const totalItems = this.countRemainingItems();
        this.remainingTriples = Math.ceil(totalItems / 3);
        this.updateProgressUI();
    }

    /**
     * Safely removes exactly 3 instances of an item type WITHOUT shifting layers mid-loop!
     * Fixes the root cause where promoting a back layer inside the removal loop shifted
     * indices for subsequent targets in the same slot and left orphan items behind.
     */
    private removeExactTriple(sparkleColor: string): boolean {
        const counts: Record<string, { slot: SlotData; layer: number; pos: number }[]> = {};
        for (const s of this.slots) {
            for (let l = 0; l < s.layers.length; l++) {
                for (let p = 0; p < 3; p++) {
                    const id = s.layers[l][p];
                    if (!id) continue;
                    if (!counts[id]) counts[id] = [];
                    counts[id].push({ slot: s, layer: l, pos: p });
                }
            }
        }

        // Prefer picking the current VIP order item if available, else any item with >= 3 copies
        let pickId: string | undefined;
        if (this.currentOrderItem && counts[this.currentOrderItem] && counts[this.currentOrderItem].length >= 3) {
            pickId = this.currentOrderItem;
        } else {
            pickId = Object.keys(counts).find(id => counts[id].length >= 3);
        }
        if (!pickId) return false;

        const targets = counts[pickId].slice(0, 3);
        const last = this.countRemainingItems() === 3;
        const affectedSlots = new Set<SlotData>();

        // PHASE 1: Null out all 3 exact coordinates BEFORE any layer promotion!
        for (const t of targets) {
            t.slot.layers[t.layer][t.pos] = null;
            if (t.layer === 0) {
                t.slot.mysteryMask[t.pos] = false;
                const item = t.slot.frontNodes?.[t.pos];
                if (item) {
                    t.slot.frontNodes[t.pos] = null;
                    this.packItem(item, last);
                }
            }
            affectedSlots.add(t.slot);
            spawnSparkles(this.fxLayer, t.slot.x, t.slot.y, 8, sparkleColor);
        }

        // PHASE 2: Promote back layers cleanly & re-render affected slots
        affectedSlots.forEach(slot => {
            this.promoteBackLayersCleanly(slot);
            this.renderSlot(slot);
        });

        // Clear undo history and selection since board mutated non-locally
        this.history = [];
        this.selected = null;
        this.setSlotHighlight(null);

        // PHASE 3: Handle any chain auto-matches exposed after promotion
        this.resolveAutoExposedMatches();

        // PHASE 4: Refresh VIP order if its target no longer exists in >=3 copies
        this.ensureValidOrder();
        this.syncRemainingTriples();
        return true;
    }

    /**
     * Compacts back layers forward whenever layers[0] is completely empty,
     * even across 3+ layers when middle layer is empty (fixes trapped deep items).
     */
    private promoteBackLayersCleanly(slot: SlotData): void {
        if (slot.layers.length <= 1) return;
        let guard = 0;
        while (slot.layers[0].every(x => x === null) && guard < slot.layers.length) {
            const hasAnyBehind = slot.layers.slice(1).some(row => row.some(x => x !== null));
            if (!hasAnyBehind) break;
            slot.layers.shift();
            slot.layers.push([null, null, null]);
            slot.mysteryMask = [false, false, false];
            guard++;
        }
        // Also compact middle empty gaps so layers[1] always accurately previews the next non-empty layer
        for (let l = 1; l < slot.layers.length - 1; l++) {
            if (slot.layers[l].every(x => x === null)) {
                const nextNonEmpty = slot.layers.findIndex((r, idx) => idx > l && r.some(x => x !== null));
                if (nextNonEmpty !== -1) {
                    slot.layers[l] = slot.layers[nextNonEmpty];
                    slot.layers[nextNonEmpty] = [null, null, null];
                }
            }
        }
    }

    private resolveAutoExposedMatches(): void {
        let matchedAny = true;
        let safety = 0;
        while (matchedAny && safety < 20) {
            matchedAny = false;
            safety++;
            for (const s of this.slots) {
                const row = s.layers[0];
                if (row[0] && row[0] === row[1] && row[1] === row[2]) {
                    this.checkSlotMatch(s);
                    matchedAny = true;
                }
            }
        }
    }

    private ensureValidOrder(): void {
        if (!this.cfg.hasOrders) return;
        if (!this.currentOrderItem) {
            this.pickNextOrder();
            return;
        }
        let cnt = 0;
        for (const s of this.slots) {
            for (const l of s.layers) {
                for (const id of l) {
                    if (id === this.currentOrderItem) cnt++;
                }
            }
        }
        if (cnt < 3) {
            this.pickNextOrder();
        }
    }

    private applyWinStreakOpeningBoost(): void {
        const tier = SaveManager.instance.getWinStreakTier();
        if (tier < 2 || this.remainingTriples <= 3) return;
        const autoClears = tier >= 3 && this.remainingTriples >= 5 ? 2 : 1;
        tween(this.root)
            .delay(0.45)
            .call(() => {
                if (this.finished) return;
                this.showNotice(`${SaveManager.instance.data.winStreak} 连胜，开局清除 ${autoClears} 组`);
                for (let k = 0; k < autoClears; k++) {
                    if (this.remainingTriples <= 2) break;
                    if (this.removeExactTriple('#FFD452')) {
                        this.packTone = 3;
                    }
                }
                this.checkWinOrDeadlock();
            })
            .start();
    }

    private spawnTutorialHand(): void {
        let srcPt: Vec2 | null = null;
        let dstPt: Vec2 | null = null;
        let caption = '拖动或点击商品，把3个同款放同一格打包！';

        for (const dst of this.slots) {
            const row = dst.layers[0];
            const emptyIdx = row.indexOf(null);
            if (emptyIdx === -1) continue;
            const nonNulls = row.filter(x => x !== null) as string[];
            if (nonNulls.length === 2 && nonNulls[0] === nonNulls[1]) {
                const targetId = nonNulls[0];
                for (const src of this.slots) {
                    if (src === dst) continue;
                    const pIdx = src.layers[0].indexOf(targetId);
                    if (pIdx !== -1) {
                        const stepX = (src.w - 18) / 3;
                        const dStepX = (dst.w - 18) / 3;
                        srcPt = new Vec2(src.x + (pIdx - 1) * stepX, src.y);
                        dstPt = new Vec2(dst.x + (emptyIdx - 1) * dStepX, dst.y);
                        caption = '拖到这里凑齐 3 个同款，立即打包消除！';
                        break;
                    }
                }
            }
            if (srcPt && dstPt) break;
        }

        if (!srcPt || !dstPt) {
            const dst = this.slots.find(s => s.layers[0].indexOf(null) !== -1);
            const src = this.slots.find(s => s !== dst && s.layers[0].some(x => x !== null));
            if (src && dst) {
                const pIdx = src.layers[0].findIndex(x => x !== null);
                const eIdx = dst.layers[0].indexOf(null);
                srcPt = new Vec2(src.x + (pIdx - 1) * ((src.w - 18) / 3), src.y);
                dstPt = new Vec2(dst.x + (eIdx - 1) * ((dst.w - 18) / 3), dst.y);
            }
        }

        if (srcPt && dstPt) {
            this.guideHandNode = createGuideHand(this.fxLayer, srcPt.x, srcPt.y, dstPt.x, dstPt.y);
            this.notice.string = this.illustrated ? '拖动商品，或点选后再点空位' : caption;
        }
    }

    private buildHUD(): void {
        const topPanel = createUINode('TopBar', this.hudLayer);
        topPanel.setPosition(0, 565, 0);
        pin(topPanel, 0.95);
        drawPaperPanel(topPanel, 686, 108);

        createCozyButton(topPanel, '返回', 98, 70, COLORS.pinkSoft, () => this.cbs.onBackHome(), -272, 0, 26);
        createLevelHeading(topPanel, this.level.title);
        this.progressLabel = createLabel(topPanel, '剩余打包：0 组', 26, COLORS.textMuted, -20, -18, true, 356);

        if (this.cfg.timeLimit > 0) {
            const tBg = createUINode('TimerBadge', topPanel);
            tBg.setPosition(252, 0, 0);
            drawRoundedPanel(tBg, 140, 56, 23, new Color(255, 236, 203), COLORS.woodDark, 2.5, false);
            this.timerLabel = createLabel(tBg, '', 30, COLORS.textDark, 0, 0, true);
            this.refreshTimer();
        } else {
            const tBg = createUINode('RelaxBadge', topPanel);
            tBg.setPosition(252, 0, 0);
            drawRoundedPanel(tBg, 134, 52, 20, new Color(226, 248, 232, 255), COLORS.outline, 3, false);
            createLabel(tBg, '治愈无限时', 20, COLORS.textDark, 0, 0, true);
        }

        const orderBar = createUINode('OrderBar', this.hudLayer);
        orderBar.setPosition(0, 439, 0);
        pin(orderBar, 0.8);
        drawPaperPanel(orderBar, 676, 132);

        this.mascotCatNode = createSpriteNode(orderBar, 'textures/cats/cat_orange', 98, 98, -269, 14);
        if (this.cfg.hasOrders) {
            createLabel(orderBar, this.illustrated ? 'VIP 限时单 · 连单加奖' : 'VIP 限时订单 · 连单奖更高', this.illustrated ? 26 : 20, COLORS.textDark, -49, 40, true, 325);
            this.vipCheck = createLabel(orderBar, '', 21, COLORS.leafInk, 153, 37, true, 107);
            this.orderLabel = createLabel(orderBar, '优先打包指定商品！', this.illustrated ? 24 : 20, COLORS.textMuted, -49, 10, true, 355);
            const otBg = createUINode('OrderTimeBg', orderBar);
            otBg.setPosition(-49, -13, 0);
            drawRoundedPanel(otBg, 286, 12, 5, COLORS.woodSlot, COLORS.outline, 1.5, false);
            const otFill = createUINode('OrderTimeFill', otBg);
            this.orderTimerGfx = otFill.addComponent(Graphics);

            const iconBg = createUINode('OrderIconBg', orderBar);
            iconBg.setPosition(260, 15, 0);
            drawRoundedPanel(iconBg, 86, 86, 21, COLORS.warmPanel, COLORS.woodDark, 2.5, false);
            const iconNode = createUINode('OrderIcon', iconBg);
            ensureUITransform(iconNode, 76, 76);
            this.orderSprite = iconNode.addComponent(Sprite);
            this.orderSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        } else if (this.illustrated) {
            createLabel(orderBar, '同一格凑齐 3 件相同商品即可打包', 26, COLORS.textDark, 42, 14, true, 510);
        } else {
            createLabel(orderBar, '奶糖店长：把 3 个相同商品放进同一格即可打包喵~', 21, COLORS.textDark, 42, 26, true, 510);
            createLabel(orderBar, '连续打包蓄满下方能量条，触发【喵星狂欢】双倍爽感！', 18, COLORS.textMuted, 42, -2, false, 510);
        }

        const fBg = createUINode('FeverBg', orderBar);
        fBg.setPosition(0, -39, 0);
        drawRoundedPanel(fBg, 590, 28, 12, COLORS.woodSlot, COLORS.woodDark, 2, false);
        const fFill = createUINode('FeverFill', fBg);
        this.feverFillGfx = fFill.addComponent(Graphics);
        this.feverLabel = createLabel(fBg, '连续打包，蓄满开启狂欢', 22, COLORS.textDark, -55, 0, true, 400);
        this.comboLabel = createLabel(fBg, '', 21, new Color(135, 49, 25, 255), 222, 0, true, 126);
        this.updateFeverBar();

        this.notice = createLabel(this.hudLayer, '', 22, COLORS.textDark, 0, 358, true, 640);
        if (this.illustrated) {
            this.notice.enableOutline = true;
            this.notice.outlineWidth = 4;
            this.notice.outlineColor = COLORS.cream;
        }
        this.rewardPill = createUINode('MatchReward', this.hudLayer);
        this.rewardPill.setPosition(0, -372, 0);
        drawRoundedPanel(this.rewardPill, 184, 52, 24, COLORS.gold, COLORS.outline, 3, false);
        this.rewardLabel = createLabel(this.rewardPill, '', 24, COLORS.textDark, 0, 0, true, 166);
        this.rewardPill.active = false;

        const bar = createUINode('PropBar', this.hudLayer);
        bar.setPosition(0, -545, 0);
        pin(bar, -0.85);
        drawPaperPanel(bar, 688, 146, 30);

        const props: { key: 'undo' | 'magnet' | 'extraSlot' | 'shuffle'; label: string; col: Color; fn: () => void }[] = [
            { key: 'undo', label: '撤销', col: new Color(255, 232, 186, 255), fn: () => this.useUndo() },
            { key: 'magnet', label: '魔法打包', col: new Color(255, 198, 210, 255), fn: () => this.useMagnet() },
            { key: 'extraSlot', label: '加收纳筐', col: new Color(188, 234, 214, 255), fn: () => this.useExtraSlot() },
            { key: 'shuffle', label: '逗猫洗牌', col: new Color(204, 224, 252, 255), fn: () => this.useShuffle() },
        ];

        props.forEach((p, idx) => {
            const px = -240 + idx * 160;
            const btn = createCozyButton(bar, p.label, 148, 104, p.col, p.fn, px, -3, this.illustrated ? 26 : 22, COLORS.textDark, this.illustrated);
            if (this.illustrated) {
                btn.getComponentInChildren(Label)?.node.setPosition(0, -23, 0);
                createSpriteNode(btn, 'textures/a5/prop_' + p.key, 61, 61, -5, 21);
            }
            this.propButtons[p.key] = btn;
            const badge = createUINode('CountBadge', btn);
            badge.setPosition(52, 48, 0);
            drawRoundedPanel(badge, 46, 38, 18, COLORS.cream, COLORS.binding, 2.5, false);
            const cnt = SaveManager.instance.data.props[p.key];
            this.propLabels[p.key] = createLabel(badge, cnt > 0 ? `${cnt}` : 'AD', 24, COLORS.textDark, 0, 0, true);
        });
    }

    private refreshPropBadges(): void {
        const p = SaveManager.instance.data.props;
        (['undo', 'magnet', 'extraSlot', 'shuffle'] as const).forEach(k => {
            if (this.propLabels[k]) {
                this.propLabels[k].string = p[k] > 0 ? `${p[k]}` : 'AD';
            }
        });
    }

    private generateAndBuildBoard(): void {
        const { rows, cols, itemTypes, triplesPerType, layers } = this.cfg;
        const totalSlots = rows * cols;
        const maxCapacity = totalSlots * layers * 3;

        const targetTriples = Math.min(
            itemTypes * triplesPerType,
            Math.max(3, Math.floor((maxCapacity - 4) / 3))
        );
        this.totalTriples = targetTriples;
        this.remainingTriples = targetTriples;

        const shuffledItems = [...ITEMS].sort(() => Math.random() - 0.5);
        const chosenTypes = shuffledItems.slice(0, Math.min(itemTypes, ITEMS.length)).map(i => i.id);

        const pool: string[] = [];
        for (let i = 0; i < targetTriples; i++) {
            const id = chosenTypes[i % chosenTypes.length];
            pool.push(id, id, id);
        }
        for (let i = pool.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [pool[i], pool[j]] = [pool[j], pool[i]];
        }

        const cabinetW = 668;
        const rowH = rows >= 4 ? 148 : 172;
        const cabinetH = rows * rowH + 44;
        // Leave a line under the order HUD without shrinking the touch targets.
        const cabinetCenterY = Math.min(58, 326 - cabinetH / 2);

        const cabCol = new Color();
        Color.fromHEX(cabCol, this.theme.cabinetHex);
        const cabInnerCol = new Color();
        Color.fromHEX(cabInnerCol, this.theme.cabinetInnerHex);

        const cabinet = createUINode('WoodenCabinet', this.boardLayer);
        cabinet.setPosition(0, cabinetCenterY, 0);
        drawRoundedPanel(cabinet, cabinetW, cabinetH, 30, cabCol, COLORS.outline, 5, true);

        const inner = createUINode('CabinetInner', cabinet);
        drawRoundedPanel(inner, cabinetW - 24, cabinetH - 24, 22, cabInnerCol,
            this.illustrated ? new Color(255, 251, 242, 145) : null, this.illustrated ? 2 : 0, false);

        // Chapter theme plaque at top rim of cabinet
        const plaque = createUINode('ChapterPlaque', cabinet);
        plaque.setPosition(0, cabinetH / 2 - 9, 0);
        drawRoundedPanel(plaque, 230, 36, 16, COLORS.cream, COLORS.binding, 2.5, false);
        createLabel(plaque, this.illustrated ? this.theme.name.replace(/^\S+\s+/, '') : this.theme.name, this.illustrated ? 22 : 18, COLORS.textDark, 0, 0, true, 186);
        const art = stageArt(this.level);
        if (art?.flowerShop || art?.library || art?.music || art?.studio || art?.cinema || art?.observatory) {
            for (const side of [-1, 1]) {
                const icon = art.observatory ? 'textures/a6/observatory/yarn_ball'
                    : art.cinema ? 'textures/a6/cinema/book'
                    : art.studio ? 'textures/a6/studio/gift_box' : art.music ? 'textures/a6/music/clef'
                    : art.library ? 'textures/a6/library/quill' : 'textures/a6/rose';
                const motif = createSpriteNode(plaque, icon, 40, 40, 100 * side, 3);
                motif.angle = -18 * side;
            }
        }
        if (this.cfg.hasConveyor) {
            this.conveyorWarning = createUINode('ConveyorWarning', cabinet);
            this.conveyorWarning.setPosition(0, cabinetH / 2 - 9, 0);
            drawRoundedPanel(this.conveyorWarning, 580, 34, 15, COLORS.gold, COLORS.outline, 2, false);
            createLabel(this.conveyorWarning, this.illustrated ? '顶排即将右移 →' : '→   →   →     顶排即将右移     →   →   →', 21, COLORS.textDark);
            this.conveyorWarning.active = false;
        }

        const slotGapX = 14;
        const slotGapY = 14;
        const slotW = (cabinetW - 44 - (cols - 1) * slotGapX) / cols;
        const slotH = rowH - slotGapY;

        this.slots = [];
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const idx = r * cols + c;
                const sx = -((cols - 1) * (slotW + slotGapX)) / 2 + c * (slotW + slotGapX);
                const sy = cabinetCenterY + ((rows - 1) * rowH) / 2 - r * rowH;

                const slotLayers: (string | null)[][] = [];
                for (let l = 0; l < layers; l++) {
                    slotLayers.push([null, null, null]);
                }

                const slotData = this.createSlotVisual(idx, sx, sy, slotW, slotH, slotLayers, false);
                this.slots.push(slotData);
            }
        }

        // Distribute items across layers, keeping at least 3 empty working spaces on front row
        const frontPositions: { slotIdx: number; posIdx: number }[] = [];
        const backPositions: { slotIdx: number; layerIdx: number; posIdx: number }[] = [];
        for (let sIdx = 0; sIdx < this.slots.length; sIdx++) {
            for (let p = 0; p < 3; p++) {
                frontPositions.push({ slotIdx: sIdx, posIdx: p });
            }
            for (let l = 1; l < layers; l++) {
                for (let p = 0; p < 3; p++) {
                    backPositions.push({ slotIdx: sIdx, layerIdx: l, posIdx: p });
                }
            }
        }
        frontPositions.sort(() => Math.random() - 0.5);
        backPositions.sort(() => Math.random() - 0.5);

        const keepEmptyFront = Math.min(4, Math.max(2, totalSlots - 1));
        const usableFront = frontPositions.slice(0, Math.max(3, frontPositions.length - keepEmptyFront));

        let cursor = 0;
        for (const fp of usableFront) {
            if (cursor >= pool.length) break;
            this.slots[fp.slotIdx].layers[0][fp.posIdx] = pool[cursor++];
        }
        for (const bp of backPositions) {
            if (cursor >= pool.length) break;
            this.slots[bp.slotIdx].layers[bp.layerIdx][bp.posIdx] = pool[cursor++];
        }
        for (let i = usableFront.length; i < frontPositions.length && cursor < pool.length; i++) {
            const fp = frontPositions[i];
            this.slots[fp.slotIdx].layers[0][fp.posIdx] = pool[cursor++];
        }

        // Ensure every slot with back-layer items has a non-empty front row
        for (const slot of this.slots) {
            this.promoteBackLayersCleanly(slot);
        }

        // Break accidental pre-matches across ALL layers (front & back!)
        this.breakPreMatchesAllLayers();

        // Assign Golden Special item type (shimmering gold halo -> +10 fish & +45% fever!)
        if (this.cfg.hasGoldenItems) {
            this.assignGoldenItems(1);
        }

        // Visual Conveyor Rail track behind top row
        if (this.cfg.hasConveyor && this.slots.length >= cols) {
            const railY = this.slots[0].y;
            const rail = createUINode('ConveyorRail', this.boardLayer);
            rail.setPosition(0, railY - this.slots[0].h / 2 - 4, 0);
            if (this.illustrated) {
                const g = drawRoundedPanel(rail, cabinetW - 36, 20, 8, COLORS.outline, COLORS.woodDark, 2, false);
                for (let x = -300; x <= 300; x += 30) {
                    g.fillColor = Math.abs(x) === 300 ? COLORS.gold : COLORS.wood;
                    g.circle(x, 0, 5);
                    g.fill();
                }
                for (const x of [-204, 0, 204]) {
                    const arrows = createUINode('Direction', rail);
                    arrows.setPosition(x, 0, 0);
                    drawRoundedPanel(arrows, 86, 18, 6, COLORS.outline, null, 0, false);
                    createLabel(arrows, '›  ›  ›', 20, COLORS.gold);
                }
            } else {
                drawRoundedPanel(rail, cabinetW - 36, 18, 8, new Color(128, 138, 152, 235), COLORS.outline, 2.5, false);
                createLabel(rail, '▸ ▸ ▸ 传送带轨道 ▸ ▸ ▸', 13, COLORS.white, 0, 0, true);
            }
        }

        if (this.cfg.hasTape && this.slots.length >= 6) {
            const tapedIndices = [1, this.slots.length - 2];
            for (const ti of tapedIndices) {
                if (this.slots[ti] && this.slots[ti].layers[0].some(x => x !== null)) {
                    this.slots[ti].taped = true;
                }
            }
        }

        // Locked Glass Cabinet slots (unlock automatically after completing N matches!)
        if (this.cfg.hasLockedCabinet && this.slots.length >= 6) {
            // Layer promotion can leave just one untaped cubby with room for a move.
            let reserved: SlotData | undefined;
            if (!this.level.isDailyChallenge && this.level.id >= 1 && this.level.id <= LEVELS.length) {
                const open = this.slots.filter(s => !s.taped && s.layers[0].includes(null));
                if (open.length === 1) reserved = open[0];
            }
            const cabinet = this.slots.find(s =>
                s.index >= cols && !s.taped && s !== reserved && s.layers[0].some(x => x !== null));
            if (cabinet) cabinet.lockCount = 2;
        }

        // Mystery Cat-Paw Gift Boxes (unwrap with +2 fish bonus when moved or slot disturbed!)
        if (this.cfg.hasMystery) {
            const frontFilled: { slot: SlotData; pos: number }[] = [];
            for (const s of this.slots) {
                if (s.taped || s.lockCount > 0) continue;
                for (let p = 0; p < 3; p++) {
                    if (s.layers[0][p]) frontFilled.push({ slot: s, pos: p });
                }
            }
            frontFilled.sort(() => Math.random() - 0.5);
            const mysteryCount = Math.min(4, Math.floor(frontFilled.length / 4));
            for (let i = 0; i < mysteryCount; i++) {
                frontFilled[i].slot.mysteryMask[frontFilled[i].pos] = true;
            }
        }

        for (const slot of this.slots) {
            this.renderSlot(slot);
        }

        this.syncRemainingTriples();
        if (this.cfg.hasOrders) {
            this.pickNextOrder();
        }
    }

    private breakPreMatchesAllLayers(frontOnlyUnlocked = false): void {
        const wouldMakeTriple = (row: (string | null)[], idx: number, val: string): boolean => {
            const copy = [...row];
            copy[idx] = val;
            return !!(copy[0] && copy[0] === copy[1] && copy[1] === copy[2]);
        };

        for (const slot of this.slots) {
            if (frontOnlyUnlocked && (slot.taped || slot.pawBlocked || slot.lockCount > 0)) continue;
            const maxLayer = frontOnlyUnlocked ? 1 : slot.layers.length;
            for (let l = 0; l < maxLayer; l++) {
                const row = slot.layers[l];
                if (row[0] && row[0] === row[1] && row[1] === row[2]) {
                    let swapped = false;
                    for (const other of this.slots) {
                        if (other === slot) continue;
                        if (frontOnlyUnlocked && (other.taped || other.pawBlocked || other.lockCount > 0)) continue;
                        const oMaxLayer = frontOnlyUnlocked ? 1 : other.layers.length;
                        for (let ol = 0; ol < oMaxLayer && !swapped; ol++) {
                            const oRow = other.layers[ol];
                            for (let p = 0; p < 3; p++) {
                                const cand = oRow[p];
                                if (cand && cand !== row[2] && !wouldMakeTriple(oRow, p, row[2])) {
                                    oRow[p] = row[2];
                                    row[2] = cand;
                                    swapped = true;
                                    break;
                                }
                            }
                        }
                        if (swapped) break;
                    }
                }
            }
        }
    }

    private createSlotVisual(
        index: number,
        x: number,
        y: number,
        w: number,
        h: number,
        layers: (string | null)[][],
        isExtra: boolean
    ): SlotData {
        const node = createUINode(`Slot_${index}`, this.boardLayer);
        node.setPosition(x, y, 0);

        const slotBgCol = new Color();
        Color.fromHEX(slotBgCol, this.theme.slotBgHex);
        const plankCol = new Color();
        Color.fromHEX(plankCol, this.theme.plankHex);

        const bgCol = isExtra ? new Color(224, 246, 232, 255) : slotBgCol;
        drawRoundedPanel(node, w, h, 18, bgCol, COLORS.outline, 3.5, false);

        const plank = createUINode('Plank', node);
        const pg = plank.addComponent(Graphics);
        // Recessed wood and a light-catching lip, kept clear of the touch targets.
        pg.fillColor = new Color(103, 57, 29, 34);
        pg.roundRect(-w / 2 + 2, -h / 2 + 8, w - 4, h - 10, 16);
        pg.fill();
        pg.fillColor = bgCol;
        pg.roundRect(-w / 2 + 7, -h / 2 + 12, w - 14, h - 25, 13);
        pg.fill();
        pg.fillColor = isExtra ? new Color(152, 212, 184, 255) : plankCol;
        pg.roundRect(-w / 2 + 4, -h / 2 + 3, w - 8, 16, 6);
        pg.fill();
        pg.fillColor = new Color(255, 248, 217, 175);
        pg.roundRect(-w / 2 + 6, -h / 2 + 14, w - 12, 5, 2);
        pg.fill();

        if (this.illustrated && !isExtra) {
            const cubby = createSpriteNode(node, this.cubbyTexture, w + 2, h + 2);
            const frame = cubby.getComponent(Sprite);
            if (frame) frame.color = new Color(252, 250, 255, 222);
        }
        const hlNode = createUINode('Highlight', node);
        const highlightGfx = hlNode.addComponent(Graphics);

        return {
            index,
            layers,
            mysteryMask: [false, false, false],
            taped: false,
            pawBlocked: false,
            lockCount: 0,
            isExtra,
            x,
            y,
            w,
            h,
            node,
            highlightGfx,
            frontNodes: [null, null, null],
            backNodes: [null, null, null],
        };
    }

    // Keep the same product identity in the rack, drag ghost and VIP request.
    private displayItem(id: string) {
        return stageArt(this.level)?.shelf?.goods?.[id] ?? displayGoods(this.level, id);
    }

    private renderSlot(slot: SlotData): void {
        slot.frontNodes.forEach(n => { if (n && n.isValid) n.destroy(); });
        slot.backNodes.forEach(n => { if (n && n.isValid) n.destroy(); });
        slot.frontNodes = [null, null, null];
        slot.backNodes = [null, null, null];
        if (slot.tapeNode && slot.tapeNode.isValid) {
            slot.tapeNode.destroy();
            slot.tapeNode = undefined;
        }
        if (slot.pawNode && slot.pawNode.isValid) {
            slot.pawNode.destroy();
            slot.pawNode = undefined;
        }
        if (slot.lockNode && slot.lockNode.isValid) {
            const glass = slot.lockNode;
            if (slot.lockCount === 0) {
                tween(glass).to(0.18, { scale: new Vec3(0.02, 1, 1) })
                    .call(() => glass.destroy()).start();
            } else glass.destroy();
            slot.lockNode = undefined;
        }

        const itemSize = Math.min(slot.w / 3.15, slot.h * 0.72, 86);
        const stepX = (slot.w - 18) / 3;
        // Leave the next row visible above tall cans, even when both rows use the same column.
        const deepShelf = this.illustrated && slot.layers.length > 1;

        if (slot.layers.length > 1) {
            const backRow = slot.layers[1];
            const size = itemSize * (deepShelf ? 0.64 : 0.76);
            for (let p = 0; p < 3; p++) {
                const id = backRow[p];
                if (!id || !ITEM_MAP[id]) continue;
                const ix = (p - 1) * stepX;
                const bn = createSpriteNode(slot.node, this.displayItem(id).texture, size, size, ix, deepShelf ? 30 : 18);
                const sp = bn.getComponent(Sprite);
                if (sp) sp.color = deepShelf ? new Color(185, 175, 176, 152) : new Color(138, 118, 108, 165);
                slot.backNodes[p] = bn;
            }
        }

        const frontRow = slot.layers[0];
        for (let p = 0; p < 3; p++) {
            const id = frontRow[p];
            if (!id || !ITEM_MAP[id]) {
                slot.mysteryMask[p] = false;
                continue;
            }
            const ix = (p - 1) * stepX;
            const isMystery = slot.mysteryMask[p];
            const tex = isMystery ? 'textures/items/mystery_box' : this.displayItem(id).texture;

            const holder = createUINode(`ItemHolder_${p}`, slot.node);
            // Short tins and saucers rest on the same shelf as bottles. Keep the
            // parent and pick coordinates fixed while aligning the painted feet.
            holder.setPosition(ix, deepShelf ? -12 : -6, 0);
            const foot = this.illustrated ? -slot.h / 2 + 18 - holder.position.y : 0;
            const inset = tex.startsWith('textures/a6/observatory/') || tex.startsWith('textures/a6/cinema/')
                || tex.startsWith('textures/a6/library/') || tex.startsWith('textures/a6/music/') || tex.startsWith('textures/a6/studio/') ? 5
                : tex.startsWith('textures/a6/') ? (id === 'paw_cup' ? 23 : id === 'coffee_pot' ? 16 : 5)
                : tex.startsWith('textures/a5/goods_') ? GOODS_BOTTOM_PADDING[id] ?? 5 : 5;
            const centerY = this.illustrated ? foot + itemSize * (0.5 - inset / 160) : 0;

            if (this.illustrated) {
                const shadow = holder.addComponent(Graphics);
                shadow.fillColor = COLORS.shadow;
                shadow.ellipse(0, foot + 2, itemSize * 0.39, itemSize * 0.085);
                shadow.fill();
            }
            // Golden Special shimmer halo underneath non-mystery golden items!
            if (!isMystery && this.goldenItemIds.has(id)) {
                const halo = createUINode('GoldHalo', holder);
                halo.setPosition(0, centerY, 0);
                const hg = halo.addComponent(Graphics);
                hg.fillColor = new Color(255, 224, 96, 130);
                hg.circle(0, 0, itemSize * 0.48);
                hg.fill();
                hg.strokeColor = new Color(255, 188, 48, 220);
                hg.lineWidth = 3;
                hg.circle(0, 0, itemSize * 0.48);
                hg.stroke();
            }

            createSpriteNode(holder, tex, itemSize, itemSize, 0, centerY);
            if (!isMystery && this.goldenItemIds.has(id)) {
                createLabel(holder, '✨', 16, COLORS.gold, itemSize * 0.32, centerY + itemSize * 0.34, true);
            }
            slot.frontNodes[p] = holder;
        }

        if (slot.lockCount > 0) {
            const lk = createUINode('LockGlass', slot.node);
            drawRoundedPanel(lk, slot.w - 8, slot.h - 8, 15, new Color(214, 236, 248, 158), new Color(118, 154, 184, 255), 4, false);
            const badge = createUINode('LockBadge', lk);
            if (this.illustrated) {
                const w = slot.w - 22;
                drawRoundedPanel(badge, w, 44, 14, COLORS.cream, COLORS.woodDark, 3, true);
                createSpriteNode(badge, 'textures/a2/lock', 43, 43, -w / 2 + 23, 3);
                createLabel(badge, `打包${slot.lockCount}组解锁`, 21, COLORS.textDark, 19, 0, true, w - 51);
            } else {
                drawRoundedPanel(badge, slot.w * 0.78, 42, 16, COLORS.gold, COLORS.outline, 2.5, true);
                createLabel(badge, `🔒 打包${slot.lockCount}组解锁`, 16, COLORS.textDark, 0, 0, true, slot.w * 0.72);
            }
            slot.lockNode = lk;
        }

        if (slot.taped) {
            const tape = createSpriteNode(slot.node, 'textures/asmr/tape_strip', slot.w * 0.92, 34, 0, 0);
            tape.angle = -8;
            if (this.illustrated) {
                const half = slot.w * 0.46;
                for (const sign of [-1, 1]) {
                    const stamp = createUINode('TapeStitches', tape);
                    const g = stamp.addComponent(Graphics);
                    g.lineWidth = 5;
                    g.strokeColor = new Color(190, 79, 62, 185);
                    for (let d = 13; d < Math.min(40, half - 43); d += 10) {
                        g.moveTo(sign * (half - d), 11);
                        g.lineTo(sign * (half - d - 8), -11);
                    }
                    g.stroke();
                }
            }
            createLabel(tape, '点击撕开', 21, COLORS.textDark, 0, 0, true);
            slot.tapeNode = tape;
        }

        if (slot.pawBlocked) {
            const paw = createSpriteNode(slot.node, 'textures/ui/cat_paw_overlay', 92, 92, 0, 4);
            createLabel(paw, '摸摸头', 18, COLORS.white, 0, -34, true);
            tween(paw)
                .repeatForever(tween().to(0.45, { angle: 6 }).to(0.45, { angle: -6 }))
                .start();
            slot.pawNode = paw;
        }
    }

    private setSlotHighlight(slot: SlotData | null, pos = -1, invalid = false): void {
        for (const s of this.slots) {
            s.highlightGfx.clear();
            if (slot && s === slot) {
                const g = s.highlightGfx;
                const step = (s.w - 18) / 3;
                const x = pos < 0 ? 0 : (pos - 1) * step;
                const width = pos < 0 ? s.w - 6 : step;
                const height = pos < 0 ? s.h - 6 : Math.min(s.h - 14, step + 10);
                const y = pos < 0 ? -height / 2 : -s.h / 2 + 9;
                g.lineWidth = 5;
                g.node.setSiblingIndex(s.node.children.length - 1);
                g.strokeColor = invalid ? new Color(188, 57, 43) : new Color(31, 134, 109);
                g.roundRect(x - width / 2, y, width, height, 12);
                g.stroke();
                if (invalid) {
                    g.moveTo(-14, -14); g.lineTo(14, 14);
                    g.moveTo(-14, 14); g.lineTo(14, -14);
                    g.stroke();
                } else if (pos >= 0 && !s.layers[0][pos]) {
                    g.fillColor = new Color(133, 226, 174, 86);
                    g.roundRect(x - width / 2, y, width, height, 12);
                    g.fill();
                    g.moveTo(x - 12, y + height / 2); g.lineTo(x + 12, y + height / 2);
                    g.moveTo(x, y + height / 2 - 12); g.lineTo(x, y + height / 2 + 12);
                    g.stroke();
                }
            }
        }
    }

    private bindGlobalTouch(): void {
        this.root.on(Node.EventType.TOUCH_START, this.onTouchStart, this);
        this.root.on(Node.EventType.TOUCH_MOVE, this.onTouchMove, this);
        this.root.on(Node.EventType.TOUCH_END, this.onTouchEnd, this);
        this.root.on(Node.EventType.TOUCH_CANCEL, this.onTouchCancel, this);
    }

    private uiPosToLocal(e: EventTouch): Vec2 {
        const uiLoc = e.getUILocation();
        const tf = this.root.getComponent(UITransform)!;
        const local = tf.convertToNodeSpaceAR(new Vec3(uiLoc.x, uiLoc.y, 0));
        return new Vec2(local.x, local.y);
    }

    private findSlotAt(pt: Vec2): SlotData | null {
        let nearest: SlotData | null = null;
        let distance = Infinity;
        for (const s of this.slots) {
            const dx = Math.abs(pt.x - s.x), dy = Math.abs(pt.y - s.y);
            if (dx > s.w / 2 + 8 || dy > s.h / 2 + 8) continue;
            const d = dx * dx + dy * dy;
            if (d < distance) { nearest = s; distance = d; }
        }
        return nearest;
    }

    private blocked(slot: SlotData): boolean {
        return slot.taped || slot.pawBlocked || slot.lockCount > 0;
    }

    private dropIndex(slot: SlotData, x: number): number {
        if (this.blocked(slot)) return -1;
        let best = -1, distance = Infinity;
        for (let i = 0; i < 3; i++) {
            const d = Math.abs(x - slot.x - (i - 1) * (slot.w - 18) / 3);
            if (slot.layers[0][i] === null && d < distance) { best = i; distance = d; }
        }
        return best;
    }

    private tapObstacle(slot: SlotData): void {
        if (slot.lockCount > 0) {
            AudioManager.instance.playSfx('sfx_btn', 0.7);
            this.showNotice(`再打包 ${slot.lockCount} 组，即可打开玻璃柜`, 3);
            tween(slot.node).to(0.05, { position: new Vec3(slot.x + 6, slot.y, 0) }).to(0.05, { position: new Vec3(slot.x - 6, slot.y, 0) }).to(0.05, { position: new Vec3(slot.x, slot.y, 0) }).start();
            return;
        }

        if (slot.pawBlocked) {
            slot.pawBlocked = false;
            AudioManager.instance.playSfx('sfx_purr');
            spawnSparkles(this.fxLayer, slot.x, slot.y, 8, '#FFA8B8');
            if (this.activeBuff === 'gentle_paw') {
                this.extraBonusFish += 5;
                this.showReward(5);
            }
            if (this.notice.string === this.pawTip) this.notice.string = '';
            this.renderSlot(slot);
            return;
        }

        if (slot.taped) {
            slot.taped = false;
            AudioManager.instance.playSfx('shelf_peel');
            spawnSparkles(this.fxLayer, slot.x, slot.y, 8, '#FFE082');
            this.renderSlot(slot);
        }
    }

    private onTouchStart(e: EventTouch): void {
        if (this.finished || this.pausedByBuffModal || this.press || e.target !== this.root) return;
        const start = this.uiPosToLocal(e);
        const slot = this.findSlotAt(start);
        if (!slot) { this.cancelGesture(); return; }
        const pos = Math.max(0, Math.min(2, Math.round((start.x - slot.x) * 3 / (slot.w - 18)) + 1));
        this.press = { id: e.getID(), start, slot, pos, moved: false };
        if (this.blocked(slot) || !slot.layers[0][pos]) return;
        AudioManager.instance.playSfx('sfx_pickup', 0.72);
        this.setSlotHighlight(slot, pos);
    }

    private onTouchMove(e: EventTouch): void {
        const press = this.press;
        if (!press || e.getID() !== press.id) return;
        const pt = this.uiPosToLocal(e);
        if (!press.moved && Vec2.distance(pt, press.start) < gestureDistance(7)) return;
        press.moved = true;
        const { slot, pos } = press;
        const id = slot.layers[0][pos];
        if (!id || this.blocked(slot)) return;
        if (!this.draggingNode) {
            const orig = slot.frontNodes[pos];
            if (orig) (orig.getComponent(UIOpacity) || orig.addComponent(UIOpacity)).opacity = 80;
            const texture = slot.mysteryMask[pos] ? 'textures/items/mystery_box' : this.displayItem(id).texture;
            const size = Math.min(106, slot.w * 0.42);
            this.draggingNode = createUINode('Lift', this.dragLayer);
            const shadow = this.draggingNode.addComponent(Graphics);
            shadow.fillColor = COLORS.shadow;
            shadow.ellipse(0, -size * 0.51, size * 0.32, size * 0.065);
            shadow.fill();
            const goods = createSpriteNode(this.draggingNode, texture, size, size);
            goods.setScale(0.86, 0.86, 1);
            tween(goods).to(0.1, { scale: new Vec3(1, 1, 1) }, { easing: 'quadOut' }).start();
        }
        this.draggingNode.setPosition(pt.x, pt.y + gestureDistance(38), 0);
        const hover = this.findSlotAt(pt);
        if (!hover || hover === slot) this.setSlotHighlight(null);
        else {
            const index = this.dropIndex(hover, pt.x);
            this.setSlotHighlight(hover, index, index < 0);
        }
    }

    private onTouchEnd(e: EventTouch): void {
        const press = this.press;
        if (!press || e.getID() !== press.id) return;
        const pt = this.uiPosToLocal(e);
        const { slot, pos } = press;
        const selected = this.selected;
        this.cancelGesture();
        if (this.finished || this.pausedByBuffModal) return;
        const moved = press.moved || Vec2.distance(pt, press.start) >= gestureDistance(7);
        if (this.blocked(slot)) {
            if (!moved) this.tapObstacle(slot);
            return;
        }
        if (!slot.layers[0][pos]) {
            if (!moved && selected) this.executeMove(selected.slotIdx, selected.posIdx, slot.index, pos);
            return;
        }
        if (!moved) {
            if (selected?.slotIdx === slot.index && selected.posIdx === pos) return;
            this.selected = { slotIdx: slot.index, posIdx: pos };
            const holder = slot.frontNodes?.[pos];
            if (holder) {
                const y = holder.position.y;
                this.lifted = { node: holder, y };
                Tween.stopAllByTarget(holder);
                holder.setScale(1, 1, 1);
                tween(holder).to(0.11, { position: new Vec3(holder.position.x, y + 9, 0) }, { easing: 'quadOut' }).start();
            }
            this.setSlotHighlight(slot, pos);
            return;
        }
        const target = this.findSlotAt(pt);
        if (!target || target === slot) return;
        const index = this.dropIndex(target, pt.x);
        if (index < 0) {
            this.showNotice(target.taped ? '先点开胶带' : target.pawBlocked ? '先点猫爪'
                : target.lockCount ? '玻璃柜尚未解锁' : '这格已满，换个空位', 2);
            return;
        }
        this.executeMove(slot.index, pos, target.index, index);
    }

    private onTouchCancel(e: EventTouch): void {
        if (this.press?.id === e.getID()) this.cancelGesture();
    }

    public cancelGesture(): void {
        if (this.lifted) {
            const { node, y } = this.lifted;
            this.lifted = undefined;
            if (node.isValid) {
                Tween.stopAllByTarget(node);
                node.setPosition(node.position.x, y, 0);
            }
        }
        if (!this.press && !this.selected && !this.draggingNode) return;
        if (this.press && this.draggingNode) {
            const orig = this.press.slot.frontNodes[this.press.pos];
            const opacity = orig?.isValid && orig.getComponent(UIOpacity);
            if (opacity) opacity.opacity = 255;
        }
        if (this.draggingNode?.isValid) this.draggingNode.destroy();
        this.draggingNode = null;
        this.press = null;
        this.selected = null;
        this.setSlotHighlight(null);
    }

    private executeMove(fromSlotIdx: number, fromPos: number, toSlotIdx: number, toPos: number): void {
        if (fromSlotIdx === toSlotIdx) return;
        const fromSlot = this.slots[fromSlotIdx];
        const toSlot = this.slots[toSlotIdx];
        if (!fromSlot || !toSlot || fromSlot.taped || fromSlot.pawBlocked || fromSlot.lockCount > 0 || toSlot.taped || toSlot.pawBlocked || toSlot.lockCount > 0) return;
        const itemId = fromSlot.layers[0][fromPos];
        if (!itemId || toSlot.layers[0][toPos] !== null) return;

        // Save full board snapshot BEFORE mutating so Undo is 100% lossless!
        this.history.push(this.captureSnapshot());
        if (this.history.length > 20) this.history.shift();

        const wasMystery = fromSlot.mysteryMask[fromPos];
        fromSlot.layers[0][fromPos] = null;
        fromSlot.mysteryMask[fromPos] = false;
        toSlot.layers[0][toPos] = itemId;
        toSlot.mysteryMask[toPos] = false;
        this.movesCount++;

        // Unwrap mystery box on move (or any sibling mystery in the source slot!)
        let unwrappedCount = wasMystery ? 1 : 0;
        for (let p = 0; p < 3; p++) {
            if (fromSlot.mysteryMask[p]) {
                fromSlot.mysteryMask[p] = false;
                unwrappedCount++;
            }
        }
        if (unwrappedCount > 0) {
            const bonus = unwrappedCount * 2;
            this.extraBonusFish += bonus;
            this.opening = 'shelf_peel';
            spawnSparkles(this.fxLayer, toSlot.x, toSlot.y, 10, '#D0BAF2');
            this.showReward(bonus);
        }

        if (this.guideHandNode && this.guideHandNode.isValid) {
            this.guideHandNode.destroy();
            this.guideHandNode = null;
            if (this.noticeTime <= 0) this.notice.string = '';
        }

        this.landing = SKIN_MATERIALS[this.displayItem(itemId).texture] ?? MATERIALS[itemId];

        this.promoteBackLayersCleanly(fromSlot);
        this.renderSlot(fromSlot);
        this.renderSlot(toSlot);

        const placedNode = toSlot.frontNodes[toPos];
        if (placedNode) {
            placedNode.setScale(1.09, 0.88, 1);
            tween(placedNode).to(0.16, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
        }

        // Check match-3 in target slot and any newly exposed back-layer triple in source slot
        this.checkSlotMatch(toSlot);
        this.resolveAutoExposedMatches();

        const pawInterval = this.activeBuff === 'gentle_paw' ? 12 : 6;
        if (this.cfg.hasCatPaw && this.movesCount > 0 && this.movesCount % pawInterval === 0 && !this.finished) {
            this.spawnCatPawMischief();
        }

        this.checkWinOrDeadlock();
    }

    private packItem(item: Node, last: boolean): void {
        Tween.stopAllByTarget(item);
        tween(item).to(last ? 0.14 : 0.07, { scale: new Vec3(1, 1, 1) })
            .delay(last ? 0.09 : 0)
            .to(last ? 0.19 : 0.11, { position: new Vec3(0, 22, 0), scale: new Vec3(0.08, 0.08, 1) }, { easing: 'quadIn' })
            .call(() => item.destroy()).start();
    }

    private checkSlotMatch(slot: SlotData): void {
        const row = slot.layers[0];
        if (!row[0] || row[0] !== row[1] || row[1] !== row[2]) return;

        const matchedId = row[0];
        row[0] = null;
        row[1] = null;
        row[2] = null;
        slot.mysteryMask = [false, false, false];
        this.history = []; // Cannot undo across a cleared match

        const now = Date.now();
        if (now - this.lastMatchTime < this.comboWindow) {
            this.combo = Math.min(6, this.combo + 1);
        } else {
            this.combo = 1;
        }
        this.lastMatchTime = now;
        this.comboLabel.string = this.combo > 1 ? `连击 ×${this.combo}` : '';
        this.promoteBackLayersCleanly(slot);
        this.syncRemainingTriples();
        // The old trio is visual only. New stock is immediately playable.
        const packed = slot.frontNodes;
        slot.frontNodes = [null, null, null];
        this.renderSlot(slot);
        for (const item of packed) if (item) this.packItem(item, !this.remainingTriples);
        for (const item of slot.frontNodes) {
            if (!item) continue;
            item.setScale(0.68, 0.68, 1);
            tween(item).to(0.21, { scale: new Vec3(1, 1, 1) }, { easing: 'quadInOut' }).start();
        }
        SaveManager.instance.recordMatch(1);

        const isGolden = this.goldenItemIds.has(matchedId);
        if (this.illustrated) {
            const stamp = createSpriteNode(this.fxLayer, 'textures/a2/ticket', 46, 46, slot.x, slot.y + 29);
            tween(stamp).to(0.22, { position: new Vec3(slot.x, slot.y + 44, 0), scale: new Vec3(0.1, 0.1, 1) })
                .call(() => stamp.destroy()).start();
        }
        this.playBoardMicroShake(this.combo >= 3 || this.feverTimeLeft > 0 || isGolden ? 4 : 2);
        this.packTone = this.combo;
        spawnSparkles(this.fxLayer, slot.x, slot.y, isGolden || this.feverTimeLeft > 0 ? 20 : 12, isGolden ? '#FFD452' : (ITEM_MAP[matchedId]?.tintHex || '#FFD452'));

        // Golden Special triple bonus!
        if (isGolden) {
            this.extraBonusFish += 10;
            this.showReward(10);
        }

        if (this.feverTimeLeft > 0) {
            this.feverBonusFish += 5;
            this.showReward(5);
        } else {
            const baseGain = this.activeBuff === 'fever_master' ? 50 : 34;
            const goldGain = isGolden ? 20 : 0;
            this.feverEnergy = Math.min(100, this.feverEnergy + baseGain + goldGain);
            this.updateFeverBar();
            if (this.feverEnergy >= 100 && this.remainingTriples > 0) {
                this.triggerFeverTime();
            }
        }

        if (this.mascotCatNode && this.mascotCatNode.isValid) {
            tween(this.mascotCatNode)
                .to(0.1, { scale: new Vec3(1.15, 0.9, 1) })
                .to(0.14, { scale: new Vec3(0.95, 1.12, 1) })
                .to(0.1, { scale: new Vec3(1, 1, 1) })
                .start();
        }

        if (this.cfg.hasOrders && this.currentOrderItem === matchedId) {
            this.orderStreak += 1;
            const baseOrd = this.activeBuff === 'vip_gold' ? 24 : 12;
            const streakAdd = (this.orderStreak - 1) * 6;
            const ordReward = baseOrd + streakAdd;
            this.orderBonusFish += ordReward;
            if (this.feverTimeLeft <= 0) {
                this.feverEnergy = Math.min(100, this.feverEnergy + 20);
                this.updateFeverBar();
            }
            this.showReward(ordReward);
            if (this.vipCheck) {
                this.vipCheck.string = this.orderStreak > 1 ? `✓ ${this.orderStreak} 连单` : '✓ 已送达';
                this.vipCheckTime = 1.2;
            }
            this.pickNextOrder();
        } else {
            this.ensureValidOrder();
        }

        // Decrement all Locked Glass Cabinets!
        for (const s of this.slots) {
            if (s.lockCount > 0) {
                s.lockCount -= 1;
                this.renderSlot(s);
                if (s.lockCount === 0) {
                    this.opening = 'shelf_latch';
                    spawnSparkles(this.fxLayer, s.x, s.y, 16, '#BAE4FC');
                }
            }
        }

        for (const s of this.slots) {
            if (s.taped && Math.abs(s.x - slot.x) < slot.w * 1.4 && Math.abs(s.y - slot.y) < slot.h * 1.4) {
                this.noteOpening(s);
                s.taped = false;
                this.renderSlot(s);
                break;
            }
        }
    }

    private orderPaint = -1;
    private updateOrderTimerBar(): void {
        if (!this.orderTimerGfx) return;
        const pct = Math.max(0, Math.min(1, this.orderTimeLeft / this.ORDER_DURATION));
        const w = pct <= 0.01 ? 0 : Math.max(10, Math.round(280 * pct));
        const paint = pct < 0.28 ? -w : w;
        if (paint === this.orderPaint) return;
        this.orderPaint = paint;
        this.orderTimerGfx.clear();
        if (!w) return;
        this.orderTimerGfx.fillColor = pct < 0.28 ? new Color(236, 98, 92, 255) : COLORS.mint;
        this.orderTimerGfx.roundRect(-140, -4, w, 8, 3);
        this.orderTimerGfx.fill();
    }

    private pickNextOrder(): void {
        if (!this.cfg.hasOrders) return;
        const counts: Record<string, number> = {};
        for (const s of this.slots) {
            for (const l of s.layers) {
                for (const id of l) {
                    if (id) counts[id] = (counts[id] || 0) + 1;
                }
            }
        }
        const available = Object.keys(counts).filter(id => counts[id] >= 3);
        if (available.length === 0) {
            this.currentOrderItem = null;
            this.orderTimeLeft = 0;
            this.updateOrderTimerBar();
            if (this.orderLabel) this.orderLabel.string = '全部 VIP 订单已完成喵~';
            return;
        }
        this.currentOrderItem = available[Math.floor(Math.random() * available.length)];
        this.orderTimeLeft = this.ORDER_DURATION;
        this.updateOrderTimerBar();

        // Rotate VIP Cat Customer from unlocked manor cats!
        const unlocked = SaveManager.instance.data.unlockedCats;
        const catId = unlocked[Math.floor(Math.random() * unlocked.length)] || 'cat_orange';
        const catDef = CATS.find(c => c.id === catId) || CATS[0];
        if (this.mascotCatNode && this.mascotCatNode.isValid) {
            const sp = this.mascotCatNode.getComponent(Sprite);
            AssetManager.loadSpriteFrame(catDef.texture, sf => {
                if (sf && sp && sp.isValid) sp.spriteFrame = sf;
            });
        }

        const requestedId = this.currentOrderItem;
        const item = this.displayItem(requestedId);
        if (item && this.orderSprite) {
            AssetManager.loadSpriteFrame(item.texture, sf => {
                if (sf && this.currentOrderItem === requestedId && this.orderSprite && this.orderSprite.isValid) {
                    this.orderSprite.spriteFrame = sf;
                }
            });
        }
        if (item && this.orderLabel) {
            this.orderLabel.string = this.illustrated ? `${catDef.name} · ${item.name} × 3` : `${catDef.name}想要：3个【${item.name}】`;
        }
    }

    private spawnCatPawMischief(): void {
        if (this.slots.some(s => s.pawBlocked)) return;
        const candidates = this.slots.filter(s => !s.taped && !s.isExtra && s.lockCount === 0 && s.layers[0].some(x => x !== null));
        if (candidates.length === 0) return;
        const target = candidates[Math.floor(Math.random() * candidates.length)];
        target.pawBlocked = true;
        if (!this.packTone && !this.opening) AudioManager.instance.playSfx('sfx_meow', 0.68);
        if (!this.pawExplained) {
            this.showNotice(this.pawTip, 2);
            this.pawExplained = this.notice.string === this.pawTip;
        }
        this.renderSlot(target);
    }

    private shiftConveyorRow(): void {
        const cols = this.cfg.cols;
        if (cols < 2) return;
        const rowSlots = this.slots.slice(0, cols);
        if (rowSlots.some(s => s.taped || s.pawBlocked || s.lockCount > 0)) return;

        // Clear selection & undo history so indices never desync after conveyor shift
        this.cancelGesture();
        this.history = [];

        const lastLayers = rowSlots[cols - 1].layers;
        const lastMask = rowSlots[cols - 1].mysteryMask;
        for (let i = cols - 1; i > 0; i--) {
            rowSlots[i].layers = rowSlots[i - 1].layers;
            rowSlots[i].mysteryMask = rowSlots[i - 1].mysteryMask;
        }
        rowSlots[0].layers = lastLayers;
        rowSlots[0].mysteryMask = lastMask;
        rowSlots.forEach(s => this.renderSlot(s));
    }

    private updateProgressUI(): void {
        if (this.progressLabel) {
            this.progressLabel.string = `剩余打包：${this.remainingTriples} / ${this.totalTriples} 组`;
        }
    }

    private updateFeverBar(): void {
        if (!this.feverFillGfx) return;
        this.feverFillGfx.clear();
        const pct = Math.max(0, Math.min(1, this.feverEnergy / 100));
        if (pct <= 0.01) return;
        const fillW = Math.max(18, 582 * pct);
        this.feverFillGfx.fillColor = this.feverTimeLeft > 0 ? new Color(255, 138, 92, 255) : COLORS.gold;
        this.feverFillGfx.roundRect(-291, -9, fillW, 18, 7);
        this.feverFillGfx.fill();
    }

    private triggerFeverTime(): void {
        this.feverTimeLeft = this.activeBuff === 'fever_master' ? 11.0 : 8.0;
        spawnSparkles(this.fxLayer, 0, 407, 12, '#FFD452');

        for (const s of this.slots) {
            if (s.pawBlocked || s.taped || s.lockCount > 0) {
                this.noteOpening(s);
                s.pawBlocked = false;
                s.taped = false;
                s.lockCount = 0;
                this.renderSlot(s);
                spawnSparkles(this.fxLayer, s.x, s.y, 10, '#FFE082');
                break;
            }
        }
        this.updateFeverBar();
    }

    private playBoardMicroShake(amp = 5): void {
        if (!this.boardLayer || !this.boardLayer.isValid) return;
        Tween.stopAllByTarget(this.boardLayer);
        tween(this.boardLayer)
            .to(0.035, { position: new Vec3(amp, -amp * 0.6, 0) })
            .to(0.035, { position: new Vec3(-amp * 0.8, amp * 0.5, 0) })
            .to(0.035, { position: new Vec3(0, 0, 0) })
            .start();
    }

    private noteOpening(slot: SlotData): void {
        if (slot.lockCount > 0) this.opening = 'shelf_latch';
        else if (slot.taped && !this.opening) this.opening = 'shelf_peel';
    }

    private playShelfSounds(): void {
        const audio = AudioManager.instance;
        if (this.landing) audio.playSfx('shelf_' + this.landing, this.packTone ? 0.72 : 1);
        if (this.packTone) audio.playMatchCombo(this.packTone);
        if (this.opening) audio.playSfx(this.opening);
        else if (this.packTone) audio.playSfx('shelf_pack');
        this.opening = undefined;
        this.landing = undefined;
        this.packTone = 0;
    }

    private checkWinOrDeadlock(): void {
        if (this.finished) return;
        const leftCount = this.countRemainingItems();
        if (leftCount === 0) {
            this.finished = true;
            this.clearFeedback();
            if (this.notice) {
                this.notice.string = '全部打包好啦！';
                this.notice.color = COLORS.leafInk;
            }
            this.cbs.onWin(this.orderBonusFish + this.feverBonusFish + this.extraBonusFish);
            // The popup clears old voices. Play the last trio after that clear,
            // and cancel the chime if the player leaves or backgrounds the game.
            this.playShelfSounds();
            tween(this.root).delay(0.39).call(AudioManager.instance.delayedEffect('sfx_win')).start();
            return;
        }

        // Anti-softlock safety: if unlocked slots hold < 3 items, auto-pop any remaining locked cabinets!
        let unlockedItems = 0;
        for (const s of this.slots) {
            if (s.lockCount > 0) continue;
            for (const l of s.layers) {
                for (const id of l) if (id) unlockedItems++;
            }
        }
        if (unlockedItems < 3 && this.slots.some(s => s.lockCount > 0)) {
            for (const s of this.slots) {
                if (s.lockCount > 0) {
                    s.lockCount = 0;
                    this.renderSlot(s);
                    spawnSparkles(this.fxLayer, s.x, s.y, 14, '#BAE4FC');
                }
            }
            this.showNotice('剩余玻璃柜已自动打开');
            this.opening = 'shelf_latch';
        }
        this.playShelfSounds();

        const hasAnyEmpty = this.slots.some(s => !s.taped && !s.pawBlocked && s.lockCount === 0 && s.layers[0].some(x => x === null));
        const hasTapRescue = this.slots.some(s => s.taped || s.pawBlocked);
        if (!hasAnyEmpty && !hasTapRescue) {
            this.showNotice(this.extraSlotAdded ? '货架已满，试试魔法打包' : '货架已满，试试魔法打包或加收纳筐', 4, 'full');
            const rescueKey = this.extraSlotAdded ? 'magnet' : 'extraSlot';
            const rescueBtn = this.propButtons[rescueKey];
            if (rescueBtn && rescueBtn.isValid) {
                tween(rescueBtn)
                    .to(0.15, { scale: new Vec3(1.12, 1.12, 1) })
                    .to(0.15, { scale: new Vec3(1, 1, 1) })
                    .to(0.15, { scale: new Vec3(1.12, 1.12, 1) })
                    .to(0.15, { scale: new Vec3(1, 1, 1) })
                    .start();
            }
        }
    }

    // ==================== PROP ACTIONS ====================
    private consumeOrAd(key: 'undo' | 'magnet' | 'extraSlot' | 'shuffle', name: string, action: () => void): void {
        if (this.finished || this.press || this.pausedByBuffModal) return;
        if (this.feedbackTime < (this.propReadyAt[key] || 0)) return;
        this.propReadyAt[key] = this.feedbackTime + 0.22;
        this.cancelGesture();
        const props = SaveManager.instance.data.props;
        if (props[key] > 0) {
            props[key]--;
            SaveManager.instance.save();
            this.refreshPropBadges();
            action();
        } else {
            this.cbs.onWatchAd(`免费获取 1 个【${name}】`, () => {
                action();
            });
        }
    }

    private useUndo(): void {
        if (this.history.length === 0) {
            this.showNotice('还没有可撤销的步骤');
            return;
        }
        this.consumeOrAd('undo', '撤销', () => {
            const snap = this.history.pop()!;
            this.selected = null;
            this.setSlotHighlight(null);
            for (let i = 0; i < Math.min(this.slots.length, snap.slots.length); i++) {
                this.slots[i].layers = snap.slots[i].layers.map(r => [...r]);
                this.slots[i].mysteryMask = [...snap.slots[i].mysteryMask];
                this.slots[i].taped = snap.slots[i].taped;
                this.slots[i].pawBlocked = snap.slots[i].pawBlocked;
                this.slots[i].lockCount = snap.slots[i].lockCount;
                this.renderSlot(this.slots[i]);
            }
            this.movesCount = snap.movesCount;
            AudioManager.instance.playSfx('sfx_pickup');
            this.syncRemainingTriples();
        });
    }

    private useMagnet(): void {
        if (this.countRemainingItems() < 3) return;
        this.consumeOrAd('magnet', '魔法打包', () => {
            if (this.removeExactTriple('#FFA8B8')) {
                SaveManager.instance.recordMatch(1);
                for (const s of this.slots) {
                    if (s.lockCount > 0) {
                        s.lockCount -= 1;
                        if (!s.lockCount) this.opening = 'shelf_latch';
                        this.renderSlot(s);
                    }
                }
                this.packTone = 4;
                this.showNotice('魔法打包成功');
                this.checkWinOrDeadlock();
            }
        });
    }

    private useExtraSlot(): void {
        if (this.extraSlotAdded) {
            this.showNotice('收纳筐已展开');
            return;
        }
        this.consumeOrAd('extraSlot', '加收纳筐', () => {
            this.extraSlotAdded = true;
            this.history = [];
            const extra = this.createSlotVisual(this.slots.length, 0, -372, 240, 120, [[null, null, null]], true);
            this.slots.push(extra);
            this.renderSlot(extra);
            extra.node.setScale(0.3, 0.3, 1);
            tween(extra.node).to(0.25, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
            AudioManager.instance.playSfx('sfx_place');
            this.rewardPill.setPosition(230, -372, 0);
            this.showNotice('临时收纳筐已就位');
        });
    }

    private useShuffle(): void {
        const coords: { slot: SlotData; pos: number }[] = [];
        const items: string[] = [];
        for (const s of this.slots) {
            if (s.taped || s.pawBlocked || s.lockCount > 0) continue;
            for (let p = 0; p < 3; p++) {
                if (s.layers[0][p]) {
                    items.push(s.layers[0][p]!);
                    coords.push({ slot: s, pos: p });
                }
            }
        }
        if (items.length < 2) {
            this.showNotice('商品太少，暂时无需洗牌');
            return;
        }
        this.consumeOrAd('shuffle', '逗猫洗牌', () => {
            this.history = [];
            this.selected = null;
            this.setSlotHighlight(null);
            for (let i = items.length - 1; i > 0; i--) {
                const j = Math.floor(Math.random() * (i + 1));
                [items[i], items[j]] = [items[j], items[i]];
            }
            coords.forEach((c, idx) => {
                c.slot.layers[0][c.pos] = items[idx];
                c.slot.mysteryMask[c.pos] = false; // Shuffle reveals mysteries as a nice tactical perk!
            });
            this.breakPreMatchesAllLayers(true);
            this.slots.forEach(s => this.renderSlot(s));
            AudioManager.instance.playSfx('sfx_meow');
            this.showNotice('已重新排布并拆开盲盒');
        });
    }
}
