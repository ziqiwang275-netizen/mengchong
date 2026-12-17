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
import { CATS, getChapterTheme, ITEM_MAP, ITEMS, LEVEL_BUFFS } from '../core/GameConfig';
import { SaveManager } from '../core/SaveManager';
import { ChapterThemeDef, LevelBuffDef, LevelBuffId, LevelDef, ShelfLevelConfig } from '../core/Types';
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
    onWin: (bonusFish: number) => void;
    onLose: (reason: string) => void;
    onBackHome: () => void;
    onWatchAd: (desc: string, onReward: () => void) => void;
}

export class ShelfSortGame {
    private root: Node;
    private level: LevelDef;
    private cfg: ShelfLevelConfig;
    private theme: ChapterThemeDef;
    private cbs: GameplayCallbacks;

    private boardLayer: Node;
    private dragLayer: Node;
    private fxLayer: Node;
    private hudLayer: Node;

    private slots: SlotData[] = [];
    private history: BoardSnapshot[] = [];
    private selected: { slotIdx: number; posIdx: number } | null = null;
    private draggingNode: Node | null = null;
    private draggingInfo: { slotIdx: number; posIdx: number; itemId: string } | null = null;

    private combo = 0;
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
    private conveyorWarned = false;
    private feverEnergy = 0;
    private feverTimeLeft = 0;
    private feverFillGfx: Graphics | null = null;
    private feverLabel: Label | null = null;
    private orderSprite: Sprite | null = null;
    private orderLabel: Label | null = null;
    private mascotCatNode: Node | null = null;
    private propButtons: Record<string, Node> = {};

    private timerLabel: Label | null = null;
    private progressLabel: Label | null = null;
    private propLabels: Record<string, Label> = {};
    private guideHandNode: Node | null = null;

    constructor(parent: Node, level: LevelDef, cbs: GameplayCallbacks) {
        this.level = level;
        this.cfg = level.shelf!;
        this.theme = getChapterTheme(level.id);
        this.cbs = cbs;

        this.root = createUINode('ShelfSortGame', parent);
        ensureUITransform(this.root, 720, 1280);

        createSpriteNode(this.root, this.theme.bgTexture, 720, 1280, 0, 0);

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
        for (const s of this.slots) {
            if (s.pawBlocked || s.taped || s.lockCount > 0) {
                s.pawBlocked = false;
                s.taped = false;
                s.lockCount = 0;
                this.renderSlot(s);
            }
        }
        if (this.countRemainingItems() >= 3) {
            this.removeExactTriple('#FFD452');
        }
        spawnSparkles(this.fxLayer, 0, 120, 22, '#FFD452');
        spawnFloatText(this.fxLayer, '🔥 保连胜续关成功！+45秒 & 瞬清 1 组！', 0, 260, new Color(218, 92, 46, 255), 24);
        this.checkWinOrDeadlock();
    }

    public update(dt: number): void {
        if (this.finished || this.pausedByBuffModal) return;

        if (this.cfg.timeLimit > 0) {
            this.timeLeft -= dt;
            if (this.timeLeft <= 0) {
                this.timeLeft = 0;
                this.finished = true;
                this.cbs.onLose('营业时间到了，差点就整理完啦！');
            }
            if (this.timerLabel) {
                const sec = Math.ceil(this.timeLeft);
                const mm = Math.floor(sec / 60);
                const ss = sec % 60;
                this.timerLabel.string = `⏱ ${mm}:${ss < 10 ? '0' : ''}${ss}`;
                this.timerLabel.color = sec <= 15 ? new Color(224, 72, 72, 255) : COLORS.textDark;
            }
        }

        // Timed VIP Cat Order countdown bar
        if (this.cfg.hasOrders && this.currentOrderItem) {
            this.orderTimeLeft -= dt;
            this.updateOrderTimerBar();
            if (this.orderTimeLeft <= 0) {
                this.orderStreak = 0;
                spawnFloatText(this.fxLayer, '😺 猫咪顾客换新订单啦~', 0, 385, COLORS.textMuted, 20);
                this.pickNextOrder();
            }
        }

        const feverDur = this.activeBuff === 'fever_master' ? 11.0 : 8.0;
        if (this.feverTimeLeft > 0) {
            this.feverTimeLeft -= dt;
            if (this.feverTimeLeft <= 0) {
                this.feverTimeLeft = 0;
                this.feverEnergy = 0;
                if (this.feverLabel) this.feverLabel.string = '🔥 狂欢能量：连续打包触发额外鱼干奖励！';
            } else {
                this.feverEnergy = (this.feverTimeLeft / feverDur) * 100;
                if (this.feverLabel) this.feverLabel.string = `🔥 喵星狂欢中！打包+5鱼干 (${Math.ceil(this.feverTimeLeft)}s)`;
            }
            this.updateFeverBar();
        } else if (this.feverEnergy > 0 && Date.now() - this.lastMatchTime > 5500) {
            this.feverEnergy = Math.max(0, this.feverEnergy - dt * 10);
            this.updateFeverBar();
        }

        if (this.cfg.hasConveyor && !this.draggingInfo) {
            this.conveyorTimer += dt;
            if (this.conveyorTimer >= 6.8 && !this.conveyorWarned) {
                this.conveyorWarned = true;
                const row0 = this.slots[0];
                if (row0) {
                    spawnFloatText(this.fxLayer, '⚡ 顶排传送带 2 秒后向右移动 →', 0, row0.y + 82, new Color(216, 112, 42, 255), 19);
                }
            }
            if (this.conveyorTimer >= 8.8) {
                this.conveyorTimer = 0;
                this.conveyorWarned = false;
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
        drawRoundedPanel(card, 636, 750, 34, COLORS.cream, COLORS.outline, 5, true);
        card.setScale(0.82, 0.82, 1);
        tween(card).to(0.2, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();

        createLabel(card, '🐾 今日营业猫神祝福（3选1免费加持）', 26, COLORS.textDark, 0, 310, true, 590);
        createLabel(card, `${this.level.title} · 选一张策略卡让本局更爽快！`, 19, COLORS.textMuted, 0, 268, false, 590);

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

            createLabel(row, b.name, 25, COLORS.textDark, 26, 28, true, 360);
            createLabel(row, b.desc, 19, new Color(102, 72, 54, 255), 26, -20, false, 360);

            row.on(Node.EventType.TOUCH_END, () => {
                AudioManager.instance.playSfx('sfx_win', 0.75);
                if (mask.isValid) mask.destroy();
                this.applySelectedBuff(b);
            });
        });

        createCozyButton(card, '直接开局（不选祝福）', 290, 58, COLORS.warmPanel, () => {
            if (mask.isValid) mask.destroy();
            this.pausedByBuffModal = false;
            this.applyWinStreakOpeningBoost();
        }, 0, -310, 20);
    }

    private applySelectedBuff(b: LevelBuffDef): void {
        this.activeBuff = b.id;
        this.pausedByBuffModal = false;
        spawnFloatText(this.fxLayer, `${b.icon} 祝福生效：【${b.name}】！`, 0, 320, new Color(214, 96, 48, 255), 25);

        if (b.id === 'extra_time' && this.cfg.timeLimit > 0) {
            this.timeLeft += 35;
        } else if (b.id === 'golden_feast') {
            this.assignGoldenItems(2);
            this.slots.forEach(s => this.renderSlot(s));
        } else if (b.id === 'open_luck') {
            // Unseal 1 tape/lock & auto-clear 1 triple!
            for (const s of this.slots) {
                if (s.taped || s.lockCount > 0) {
                    s.taped = false;
                    s.lockCount = 0;
                    this.renderSlot(s);
                    break;
                }
            }
            if (this.remainingTriples > 2 && this.removeExactTriple('#FFD452')) {
                AudioManager.instance.playMatchCombo(3);
            }
            this.checkWinOrDeadlock();
        }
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
        const affectedSlots = new Set<SlotData>();

        // PHASE 1: Null out all 3 exact coordinates BEFORE any layer promotion!
        for (const t of targets) {
            t.slot.layers[t.layer][t.pos] = null;
            if (t.layer === 0) t.slot.mysteryMask[t.pos] = false;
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
                spawnFloatText(this.fxLayer, `🔥 ${SaveManager.instance.data.winStreak}连胜祝福！开局瞬清 ${autoClears} 组！`, 0, 290, new Color(224, 96, 48, 255), 24);
                for (let k = 0; k < autoClears; k++) {
                    if (this.remainingTriples <= 2) break;
                    if (this.removeExactTriple('#FFD452')) {
                        AudioManager.instance.playMatchCombo(3);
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
            this.guideHandNode = createGuideHand(this.fxLayer, srcPt.x, srcPt.y, dstPt.x, dstPt.y, caption);
        }
    }

    private buildHUD(): void {
        const topPanel = createUINode('TopBar', this.hudLayer);
        topPanel.setPosition(0, 565, 0);
        drawRoundedPanel(topPanel, 676, 104, 28, COLORS.cream, COLORS.outline, 4, true);

        createCozyButton(topPanel, '返回', 98, 56, COLORS.pinkSoft, () => this.cbs.onBackHome(), -272, 0, 22);
        createLabel(topPanel, this.level.title, 26, COLORS.textDark, -10, 18, true, 390);
        this.progressLabel = createLabel(topPanel, '剩余打包：0 组', 21, COLORS.textMuted, -10, -18, true);

        if (this.cfg.timeLimit > 0) {
            const tBg = createUINode('TimerBadge', topPanel);
            tBg.setPosition(252, 0, 0);
            drawRoundedPanel(tBg, 134, 52, 20, COLORS.warmPanel, COLORS.outline, 3, false);
            this.timerLabel = createLabel(tBg, '⏱ 2:00', 24, COLORS.textDark, 0, 0, true);
        } else {
            const tBg = createUINode('RelaxBadge', topPanel);
            tBg.setPosition(252, 0, 0);
            drawRoundedPanel(tBg, 134, 52, 20, new Color(226, 248, 232, 255), COLORS.outline, 3, false);
            createLabel(tBg, '治愈无限时', 20, COLORS.textDark, 0, 0, true);
        }

        const orderBar = createUINode('OrderBar', this.hudLayer);
        orderBar.setPosition(0, 444, 0);
        drawRoundedPanel(orderBar, 660, 118, 26, new Color(255, 252, 245, 244), COLORS.outline, 3.5, true);

        this.mascotCatNode = createSpriteNode(orderBar, 'textures/cats/cat_orange', 80, 80, -264, 12);
        if (this.cfg.hasOrders) {
            createLabel(orderBar, 'VIP 限时订单（连单奖更高）：', 19, COLORS.textDark, -55, 32, true);
            this.orderLabel = createLabel(orderBar, '优先打包指定商品！', 19, COLORS.textMuted, -55, 6, false);
            const otBg = createUINode('OrderTimeBg', orderBar);
            otBg.setPosition(-55, -14, 0);
            drawRoundedPanel(otBg, 286, 12, 5, COLORS.woodSlot, COLORS.outline, 1.5, false);
            const otFill = createUINode('OrderTimeFill', otBg);
            this.orderTimerGfx = otFill.addComponent(Graphics);

            const iconBg = createUINode('OrderIconBg', orderBar);
            iconBg.setPosition(232, 12, 0);
            drawRoundedPanel(iconBg, 74, 74, 18, COLORS.warmPanel, COLORS.outline, 3, false);
            const iconNode = createUINode('OrderIcon', iconBg);
            ensureUITransform(iconNode, 62, 62);
            this.orderSprite = iconNode.addComponent(Sprite);
            this.orderSprite.sizeMode = Sprite.SizeMode.CUSTOM;
        } else {
            createLabel(orderBar, '奶糖店长：把 3 个相同商品放进同一格即可打包喵~', 21, COLORS.textDark, 42, 26, true, 510);
            createLabel(orderBar, '连续打包蓄满下方能量条，触发【喵星狂欢】双倍爽感！', 18, COLORS.textMuted, 42, -2, false, 510);
        }

        const fBg = createUINode('FeverBg', orderBar);
        fBg.setPosition(0, -37, 0);
        drawRoundedPanel(fBg, 590, 24, 10, COLORS.woodSlot, COLORS.outline, 2, false);
        const fFill = createUINode('FeverFill', fBg);
        this.feverFillGfx = fFill.addComponent(Graphics);
        this.feverLabel = createLabel(fBg, '🔥 狂欢能量：连续打包触发额外鱼干奖励！', 16, COLORS.textDark, 0, 0, true);
        this.updateFeverBar();

        const bar = createUINode('PropBar', this.hudLayer);
        bar.setPosition(0, -545, 0);
        drawRoundedPanel(bar, 676, 126, 30, COLORS.cream, COLORS.outline, 4, true);

        const props: { key: 'undo' | 'magnet' | 'extraSlot' | 'shuffle'; label: string; col: Color; fn: () => void }[] = [
            { key: 'undo', label: '撤销', col: new Color(255, 232, 186, 255), fn: () => this.useUndo() },
            { key: 'magnet', label: '魔法打包', col: new Color(255, 198, 210, 255), fn: () => this.useMagnet() },
            { key: 'extraSlot', label: '加收纳筐', col: new Color(188, 234, 214, 255), fn: () => this.useExtraSlot() },
            { key: 'shuffle', label: '逗猫洗牌', col: new Color(204, 224, 252, 255), fn: () => this.useShuffle() },
        ];

        props.forEach((p, idx) => {
            const px = -240 + idx * 160;
            const btn = createCozyButton(bar, p.label, 144, 78, p.col, p.fn, px, 6, 21);
            this.propButtons[p.key] = btn;
            const badge = createUINode('CountBadge', btn);
            badge.setPosition(52, 30, 0);
            drawRoundedPanel(badge, 46, 32, 14, COLORS.white, COLORS.outline, 2.5, false);
            const cnt = SaveManager.instance.data.props[p.key];
            this.propLabels[p.key] = createLabel(badge, cnt > 0 ? `${cnt}` : 'AD', 18, COLORS.textDark, 0, 0, true);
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
        const cabinetCenterY = 58;

        const cabCol = new Color();
        Color.fromHEX(cabCol, this.theme.cabinetHex);
        const cabInnerCol = new Color();
        Color.fromHEX(cabInnerCol, this.theme.cabinetInnerHex);

        const cabinet = createUINode('WoodenCabinet', this.boardLayer);
        cabinet.setPosition(0, cabinetCenterY, 0);
        drawRoundedPanel(cabinet, cabinetW, cabinetH, 30, cabCol, COLORS.outline, 5, true);

        const inner = createUINode('CabinetInner', cabinet);
        drawRoundedPanel(inner, cabinetW - 24, cabinetH - 24, 22, cabInnerCol, null, 0, false);

        // Chapter theme plaque at top rim of cabinet
        const plaque = createUINode('ChapterPlaque', cabinet);
        plaque.setPosition(0, cabinetH / 2 - 4, 0);
        drawRoundedPanel(plaque, 196, 32, 14, COLORS.cream, COLORS.outline, 2.5, false);
        createLabel(plaque, this.theme.name, 16, COLORS.textDark, 0, 0, true);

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
            drawRoundedPanel(rail, cabinetW - 36, 18, 8, new Color(128, 138, 152, 235), COLORS.outline, 2.5, false);
            createLabel(rail, '▸ ▸ ▸ 传送带轨道 ▸ ▸ ▸', 13, COLORS.white, 0, 0, true);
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
            const lockIdx = this.slots.findIndex((s, i) => i >= cols && !s.taped && s.layers[0].some(x => x !== null));
            if (lockIdx !== -1) {
                this.slots[lockIdx].lockCount = 2;
            }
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
        pg.fillColor = isExtra ? new Color(152, 212, 184, 255) : plankCol;
        pg.roundRect(-w / 2 + 4, -h / 2 + 3, w - 8, 16, 6);
        pg.fill();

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
            slot.lockNode.destroy();
            slot.lockNode = undefined;
        }

        const itemSize = Math.min(slot.w / 3.15, slot.h * 0.72, 86);
        const stepX = (slot.w - 18) / 3;

        if (slot.layers.length > 1) {
            const backRow = slot.layers[1];
            for (let p = 0; p < 3; p++) {
                const id = backRow[p];
                if (!id || !ITEM_MAP[id]) continue;
                const ix = (p - 1) * stepX;
                const bn = createSpriteNode(slot.node, ITEM_MAP[id].texture, itemSize * 0.76, itemSize * 0.76, ix, 18);
                const sp = bn.getComponent(Sprite);
                if (sp) sp.color = new Color(138, 118, 108, 165);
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
            const tex = isMystery ? 'textures/items/mystery_box' : ITEM_MAP[id].texture;

            const holder = createUINode(`ItemHolder_${p}`, slot.node);
            holder.setPosition(ix, -6, 0);

            // Golden Special shimmer halo underneath non-mystery golden items!
            if (!isMystery && this.goldenItemIds.has(id)) {
                const halo = createUINode('GoldHalo', holder);
                const hg = halo.addComponent(Graphics);
                hg.fillColor = new Color(255, 224, 96, 130);
                hg.circle(0, 0, itemSize * 0.48);
                hg.fill();
                hg.strokeColor = new Color(255, 188, 48, 220);
                hg.lineWidth = 3;
                hg.circle(0, 0, itemSize * 0.48);
                hg.stroke();
            }

            createSpriteNode(holder, tex, itemSize, itemSize, 0, 0);
            if (isMystery) {
                createLabel(holder, '?', 24, new Color(128, 86, 198, 255), 0, -4, true);
            } else if (this.goldenItemIds.has(id)) {
                createLabel(holder, '✨', 16, COLORS.gold, itemSize * 0.32, itemSize * 0.34, true);
            }
            slot.frontNodes[p] = holder;
        }

        if (slot.lockCount > 0) {
            const lk = createUINode('LockGlass', slot.node);
            drawRoundedPanel(lk, slot.w - 8, slot.h - 8, 15, new Color(214, 236, 248, 158), new Color(118, 154, 184, 255), 4, false);
            const badge = createUINode('LockBadge', lk);
            drawRoundedPanel(badge, slot.w * 0.78, 42, 16, COLORS.gold, COLORS.outline, 2.5, true);
            createLabel(badge, `🔒 打包${slot.lockCount}组解锁`, 16, COLORS.textDark, 0, 0, true, slot.w * 0.72);
            slot.lockNode = lk;
        }

        if (slot.taped) {
            const tape = createSpriteNode(slot.node, 'textures/asmr/tape_strip', slot.w * 0.92, 34, 0, 0);
            tape.angle = -8;
            createLabel(tape, '点击撕开', 18, COLORS.textDark, 0, 0, true);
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

    private setSlotHighlight(slot: SlotData | null): void {
        for (const s of this.slots) {
            s.highlightGfx.clear();
            if (slot && s === slot) {
                s.highlightGfx.strokeColor = COLORS.gold;
                s.highlightGfx.lineWidth = 5;
                s.highlightGfx.roundRect(-s.w / 2 + 2, -s.h / 2 + 2, s.w - 4, s.h - 4, 16);
                s.highlightGfx.stroke();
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
        for (const s of this.slots) {
            if (Math.abs(pt.x - s.x) <= s.w / 2 + 8 && Math.abs(pt.y - s.y) <= s.h / 2 + 8) {
                return s;
            }
        }
        return null;
    }

    private onTouchStart(e: EventTouch): void {
        if (this.finished || this.pausedByBuffModal) return;
        const pt = this.uiPosToLocal(e);
        const slot = this.findSlotAt(pt);
        if (!slot) return;

        if (slot.lockCount > 0) {
            AudioManager.instance.playSfx('sfx_btn', 0.7);
            spawnFloatText(this.fxLayer, `🔒 玻璃锁柜：再打包 ${slot.lockCount} 组自动弹开！`, slot.x, slot.y + 34, COLORS.textDark, 21);
            tween(slot.node).to(0.05, { position: new Vec3(slot.x + 6, slot.y, 0) }).to(0.05, { position: new Vec3(slot.x - 6, slot.y, 0) }).to(0.05, { position: new Vec3(slot.x, slot.y, 0) }).start();
            return;
        }

        if (slot.pawBlocked) {
            slot.pawBlocked = false;
            AudioManager.instance.playSfx('sfx_purr');
            spawnSparkles(this.fxLayer, slot.x, slot.y, 8, '#FFA8B8');
            if (this.activeBuff === 'gentle_paw') {
                this.extraBonusFish += 5;
                spawnFloatText(this.fxLayer, '呼噜呼噜~ 温柔安抚 +5鱼干！', slot.x, slot.y + 30, new Color(216, 92, 46, 255), 22);
            } else {
                spawnFloatText(this.fxLayer, '呼噜呼噜~ 乖乖松爪！', slot.x, slot.y + 30, COLORS.textDark, 22);
            }
            this.renderSlot(slot);
            return;
        }

        if (slot.taped) {
            slot.taped = false;
            AudioManager.instance.playSfx('sfx_tape');
            spawnSparkles(this.fxLayer, slot.x, slot.y, 8, '#FFE082');
            spawnFloatText(this.fxLayer, '嘶啦~ 解封！', slot.x, slot.y + 30, COLORS.textDark, 24);
            this.renderSlot(slot);
            return;
        }

        const relX = pt.x - slot.x;
        const stepX = (slot.w - 18) / 3;
        let posIdx = Math.round(relX / stepX) + 1;
        posIdx = Math.max(0, Math.min(2, posIdx));

        const clickedItem = slot.layers[0][posIdx];

        if (!clickedItem && this.selected) {
            this.executeMove(this.selected.slotIdx, this.selected.posIdx, slot.index, posIdx);
            this.selected = null;
            this.setSlotHighlight(null);
            return;
        }

        if (!clickedItem) {
            const fallbackPos = slot.layers[0].findIndex(x => x !== null);
            if (fallbackPos === -1) return;
            posIdx = fallbackPos;
        }

        const itemId = slot.layers[0][posIdx];
        if (!itemId) return;

        AudioManager.instance.playSfx('sfx_pickup');
        this.selected = { slotIdx: slot.index, posIdx };
        this.draggingInfo = { slotIdx: slot.index, posIdx, itemId };

        const origNode = slot.frontNodes[posIdx];
        if (origNode) {
            const op = origNode.getComponent(UIOpacity) || origNode.addComponent(UIOpacity);
            op.opacity = 80;
        }

        const dragTex = slot.mysteryMask[posIdx] ? 'textures/items/mystery_box' : ITEM_MAP[itemId].texture;
        this.draggingNode = createSpriteNode(this.dragLayer, dragTex, 98, 98, pt.x, pt.y + 24);
        this.draggingNode.setScale(1.16, 1.16, 1);
        this.setSlotHighlight(slot);
    }

    private onTouchMove(e: EventTouch): void {
        if (!this.draggingNode || !this.draggingInfo) return;
        const pt = this.uiPosToLocal(e);
        this.draggingNode.setPosition(pt.x, pt.y + 28, 0);
        const hover = this.findSlotAt(pt);
        if (hover && !hover.taped && !hover.pawBlocked && hover.lockCount === 0 && hover.layers[0].some(x => x === null)) {
            this.setSlotHighlight(hover);
        } else {
            this.setSlotHighlight(null);
        }
    }

    private onTouchEnd(e: EventTouch): void {
        if (!this.draggingInfo) return;
        const info = this.draggingInfo;
        const pt = this.uiPosToLocal(e);

        if (this.draggingNode && this.draggingNode.isValid) {
            this.draggingNode.destroy();
        }
        this.draggingNode = null;
        this.draggingInfo = null;

        const targetSlot = this.findSlotAt(pt);
        const srcSlot = this.slots[info.slotIdx];

        if (targetSlot && targetSlot.index !== info.slotIdx && !targetSlot.taped && !targetSlot.pawBlocked && targetSlot.lockCount === 0) {
            const emptyPos = targetSlot.layers[0].indexOf(null);
            if (emptyPos !== -1) {
                this.selected = null;
                this.setSlotHighlight(null);
                this.executeMove(info.slotIdx, info.posIdx, targetSlot.index, emptyPos);
                return;
            }
        }

        const origNode = srcSlot.frontNodes[info.posIdx];
        if (origNode && origNode.isValid) {
            const op = origNode.getComponent(UIOpacity);
            if (op) op.opacity = 255;
        }
        this.setSlotHighlight(srcSlot);
    }

    private onTouchCancel(): void {
        if (!this.draggingInfo) return;
        const srcSlot = this.slots[this.draggingInfo.slotIdx];
        const origNode = srcSlot.frontNodes[this.draggingInfo.posIdx];
        if (origNode && origNode.isValid) {
            const op = origNode.getComponent(UIOpacity);
            if (op) op.opacity = 255;
        }
        if (this.draggingNode && this.draggingNode.isValid) {
            this.draggingNode.destroy();
        }
        this.draggingNode = null;
        this.draggingInfo = null;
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
            AudioManager.instance.playSfx('sfx_tape', 0.85);
            spawnSparkles(this.fxLayer, toSlot.x, toSlot.y, 10, '#D0BAF2');
            spawnFloatText(this.fxLayer, `🎁 拆开神秘盲盒！+${bonus}🐟`, toSlot.x, toSlot.y + 42, new Color(138, 82, 206, 255), 22);
        }

        if (this.guideHandNode && this.guideHandNode.isValid) {
            this.guideHandNode.destroy();
            this.guideHandNode = null;
        }

        AudioManager.instance.playSfx('sfx_place');

        this.promoteBackLayersCleanly(fromSlot);
        this.renderSlot(fromSlot);
        this.renderSlot(toSlot);

        const placedNode = toSlot.frontNodes[toPos];
        if (placedNode) {
            placedNode.setScale(0.75, 1.2, 1);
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
        const comboWindow = this.activeBuff === 'extra_time' ? 7000 : 5000;
        if (now - this.lastMatchTime < comboWindow) {
            this.combo = Math.min(6, this.combo + 1);
        } else {
            this.combo = 1;
        }
        this.lastMatchTime = now;
        this.promoteBackLayersCleanly(slot);
        this.renderSlot(slot);

        this.syncRemainingTriples();
        SaveManager.instance.recordMatch(1);

        const isGolden = this.goldenItemIds.has(matchedId);
        this.playBoardMicroShake(this.combo >= 3 || this.feverTimeLeft > 0 || isGolden ? 7 : 4);
        AudioManager.instance.playMatchCombo(this.combo);
        spawnSparkles(this.fxLayer, slot.x, slot.y, isGolden || this.feverTimeLeft > 0 ? 20 : 12, isGolden ? '#FFD452' : (ITEM_MAP[matchedId]?.tintHex || '#FFD452'));

        // Golden Special triple bonus!
        if (isGolden) {
            this.extraBonusFish += 10;
            spawnFloatText(this.fxLayer, '✨ 黄金特供打包！+10小鱼干！', slot.x, slot.y + 62, new Color(218, 134, 24, 255), 25);
        }

        if (this.feverTimeLeft > 0) {
            this.feverBonusFish += 5;
            spawnFloatText(this.fxLayer, `🔥 狂欢打包 x${this.combo}！+5鱼干`, slot.x, slot.y + 30, new Color(224, 96, 48, 255), 25);
        } else {
            const baseGain = this.activeBuff === 'fever_master' ? 50 : 34;
            const goldGain = isGolden ? 20 : 0;
            this.feverEnergy = Math.min(100, this.feverEnergy + baseGain + goldGain);
            this.updateFeverBar();
            if (this.feverEnergy >= 100 && this.remainingTriples > 0) {
                this.triggerFeverTime();
            } else if (!isGolden) {
                const comboMsg = this.combo >= 2 ? `完美打包！Combo x${this.combo}` : '咔哒~ 打包完成！';
                spawnFloatText(this.fxLayer, comboMsg, slot.x, slot.y + 32, COLORS.textDark, this.combo >= 2 ? 26 : 23);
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
            AudioManager.instance.playSfx('sfx_meow');
            const stTxt = this.orderStreak >= 2 ? ` 🔥${this.orderStreak}连单!` : '';
            spawnFloatText(this.fxLayer, `VIP订单达成${stTxt} +${ordReward}小鱼干`, 0, 390, new Color(230, 120, 48, 255), 26);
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
                    AudioManager.instance.playSfx('sfx_win', 0.75);
                    spawnSparkles(this.fxLayer, s.x, s.y, 16, '#BAE4FC');
                    spawnFloatText(this.fxLayer, '🔓 玻璃锁柜弹开啦！', s.x, s.y + 38, new Color(68, 146, 198, 255), 24);
                }
            }
        }

        for (const s of this.slots) {
            if (s.taped && Math.abs(s.x - slot.x) < slot.w * 1.4 && Math.abs(s.y - slot.y) < slot.h * 1.4) {
                s.taped = false;
                AudioManager.instance.playSfx('sfx_tape', 0.7);
                this.renderSlot(s);
                break;
            }
        }
    }

    private updateOrderTimerBar(): void {
        if (!this.orderTimerGfx) return;
        this.orderTimerGfx.clear();
        const pct = Math.max(0, Math.min(1, this.orderTimeLeft / this.ORDER_DURATION));
        if (pct <= 0.01) return;
        const w = Math.max(10, 280 * pct);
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

        const item = ITEM_MAP[this.currentOrderItem];
        if (item && this.orderSprite) {
            AssetManager.loadSpriteFrame(item.texture, sf => {
                if (sf && this.orderSprite && this.orderSprite.isValid) {
                    this.orderSprite.spriteFrame = sf;
                }
            });
        }
        if (item && this.orderLabel) {
            this.orderLabel.string = `${catDef.name}想要：3个【${item.name}】`;
        }
    }

    private spawnCatPawMischief(): void {
        if (this.slots.some(s => s.pawBlocked)) return;
        const candidates = this.slots.filter(s => !s.taped && !s.isExtra && s.lockCount === 0 && s.layers[0].some(x => x !== null));
        if (candidates.length === 0) return;
        const target = candidates[Math.floor(Math.random() * candidates.length)];
        target.pawBlocked = true;
        AudioManager.instance.playSfx('sfx_meow', 0.8);
        spawnFloatText(this.fxLayer, '小猫伸爪捣乱啦！点它摸摸头~', 0, 290, COLORS.textDark, 24);
        this.renderSlot(target);
    }

    private shiftConveyorRow(): void {
        const cols = this.cfg.cols;
        if (cols < 2) return;
        const rowSlots = this.slots.slice(0, cols);
        if (rowSlots.some(s => s.taped || s.pawBlocked || s.lockCount > 0)) return;

        // Clear selection & undo history so indices never desync after conveyor shift
        this.selected = null;
        this.history = [];
        this.setSlotHighlight(null);

        const lastLayers = rowSlots[cols - 1].layers;
        const lastMask = rowSlots[cols - 1].mysteryMask;
        for (let i = cols - 1; i > 0; i--) {
            rowSlots[i].layers = rowSlots[i - 1].layers;
            rowSlots[i].mysteryMask = rowSlots[i - 1].mysteryMask;
        }
        rowSlots[0].layers = lastLayers;
        rowSlots[0].mysteryMask = lastMask;
        rowSlots.forEach(s => this.renderSlot(s));
        spawnFloatText(this.fxLayer, '传送带移动中 →', 0, rowSlots[0].y + 82, COLORS.textMuted, 20);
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
        AudioManager.instance.playSfx('sfx_win', 0.85);
        AudioManager.instance.playSfx('sfx_meow');
        spawnSparkles(this.fxLayer, 0, 320, 22, '#FFD452');
        spawnFloatText(this.fxLayer, '🔥 喵星狂欢 FEVER！打包额外+5鱼干！', 0, 310, new Color(224, 88, 44, 255), 25);

        for (const s of this.slots) {
            if (s.pawBlocked || s.taped || s.lockCount > 0) {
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
        tween(this.boardLayer).stop();
        tween(this.boardLayer)
            .to(0.035, { position: new Vec3(amp, -amp * 0.6, 0) })
            .to(0.035, { position: new Vec3(-amp * 0.8, amp * 0.5, 0) })
            .to(0.035, { position: new Vec3(0, 0, 0) })
            .start();
    }

    private checkWinOrDeadlock(): void {
        if (this.finished) return;
        const leftCount = this.countRemainingItems();
        if (leftCount === 0) {
            this.finished = true;
            AudioManager.instance.playSfx('sfx_win');
            this.cbs.onWin(this.orderBonusFish + this.feverBonusFish + this.extraBonusFish);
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
            spawnFloatText(this.fxLayer, '🔓 剩余锁柜已自动为你开启！', 0, 280, COLORS.textDark, 23);
        }

        const hasAnyEmpty = this.slots.some(s => !s.taped && !s.pawBlocked && s.lockCount === 0 && s.layers[0].some(x => x === null));
        const hasTapRescue = this.slots.some(s => s.taped || s.pawBlocked);
        if (!hasAnyEmpty && !hasTapRescue) {
            spawnFloatText(this.fxLayer, '货架满了！快点下方【魔法打包】或【加收纳筐】~', 0, -340, new Color(220, 76, 76, 255), 23);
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
        if (this.finished) return;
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
            spawnFloatText(this.fxLayer, '还没有可撤销的步骤喵~', 0, -400, COLORS.textMuted, 22);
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
                        this.renderSlot(s);
                    }
                }
                AudioManager.instance.playMatchCombo(4);
                spawnFloatText(this.fxLayer, '魔法打包成功！', 0, 80, COLORS.textDark, 28);
                this.checkWinOrDeadlock();
            }
        });
    }

    private useExtraSlot(): void {
        if (this.extraSlotAdded) {
            spawnFloatText(this.fxLayer, '已经展开临时收纳筐啦~', 0, -400, COLORS.textMuted, 22);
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
            spawnFloatText(this.fxLayer, '临时藤编筐已就位！', 0, -305, COLORS.textDark, 24);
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
            spawnFloatText(this.fxLayer, '场上商品太少，不需要洗牌啦~', 0, -400, COLORS.textMuted, 22);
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
            spawnFloatText(this.fxLayer, '逗猫棒挥舞~ 重新排布并拆开盲盒！', 0, 80, COLORS.textDark, 25);
        });
    }
}
