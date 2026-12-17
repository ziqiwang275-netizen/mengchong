import { Color, EventTouch, Graphics, Label, Node, tween, Vec3 } from 'cc';
import { AudioManager } from '../core/AudioManager';
import { CATS, getChapterTheme, ITEM_MAP } from '../core/GameConfig';
import { SaveManager } from '../core/SaveManager';
import { CatDef, LevelDef, OrderRushLevelConfig } from '../core/Types';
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

interface CustomerSlot {
    index: number;
    x: number;
    y: number;
    cat: CatDef | null;
    recipe: string[];
    isGolden: boolean;
    patience: number;
    maxPatience: number;
    respawnDelay: number;
    cardNode: Node;
    contentNode: Node;
    patienceGfx: Graphics;
}

const GOURMET_COMBOS: { a: string; b: string; label: string; bonus: number }[] = [
    { a: 'coffee_pot', b: 'matcha_cake', label: '☕ 抹茶拿铁下午茶', bonus: 5 },
    { a: 'milk', b: 'pudding', label: '🍮 鲜奶布丁套餐', bonus: 5 },
    { a: 'tuna_can', b: 'pink_can', label: '🐟 豪华双拼罐头', bonus: 5 },
    { a: 'matcha_cake', b: 'jam_jar', label: '🍓 莓果抹茶双绝', bonus: 5 },
];

/**
 * 4th Core Gameplay Mode: High-tempo Cozy Cat Bistro Order Rush!
 * - 3 Cat Customers arrive at the counter with 2~3 item snack/drink orders and patience bars
 * - Tap ingredients from the 2x3 pantry station onto the assembly tray
 * - Exact multiset match auto-serves instantaneously with ascending combo xylophone & tips!
 * - Consecutive serves fill Fever Bar -> 8s Fever Freeze (freezes all patience bars + +5 fish/order!)
 */
export class BistroRushGame {
    private root: Node;
    private level: LevelDef;
    private cfg: OrderRushLevelConfig;
    private cbs: GameplayCallbacks;

    private boardLayer: Node;
    private fxLayer: Node;
    private hudLayer: Node;

    private customers: CustomerSlot[] = [];
    private trayItems: string[] = [];
    private trayVisualNode: Node | null = null;
    private guideHandNode: Node | null = null;

    private servedCount = 0;
    private combo = 0;
    private lastServeTime = 0;
    private tipBonusFish = 0;
    private timeLeft = 0;
    private feverEnergy = 0;
    private feverTimeLeft = 0;
    private finished = false;
    private trayLocked = false;
    private serveCooldownUntil = 0;

    private timerLabel: Label | null = null;
    private progressLabel: Label | null = null;
    private feverFillGfx: Graphics | null = null;
    private feverLabel: Label | null = null;
    private rushPropLabel: Label | null = null;

    constructor(parent: Node, level: LevelDef, cbs: GameplayCallbacks) {
        this.level = level;
        this.cfg = level.orderRush!;
        this.cbs = cbs;
        this.timeLeft = this.cfg.timeLimit;

        this.root = createUINode('BistroRushGame', parent);
        ensureUITransform(this.root, 720, 1280);

        createSpriteNode(this.root, getChapterTheme(level.id).bgTexture, 720, 1280, 0, 0);

        this.boardLayer = createUINode('BoardLayer', this.root);
        this.fxLayer = createUINode('FxLayer', this.root);
        this.hudLayer = createUINode('HudLayer', this.root);

        this.buildHUD();
        this.buildCustomerCounter();
        this.buildAssemblyTray();
        this.buildIngredientStation();

        // Spawn all 3 initial customers right away
        for (let i = 0; i < 3; i++) {
            this.spawnCustomer(this.customers[i], i === 0 ? 2 : undefined);
        }
        this.renderTray();
        this.updateProgressUI();
        this.spawnFirstGuideHand();
    }

    public destroy(): void {
        if (this.root && this.root.isValid) {
            this.root.destroy();
        }
    }

    public revive(): void {
        this.finished = false;
        this.timeLeft = Math.max(this.timeLeft, 0) + 35;
        this.feverTimeLeft = 8.0;
        for (const c of this.customers) {
            if (c.cat) {
                c.patience = c.maxPatience;
                this.drawPatienceBar(c);
            }
        }
        this.updateFeverBar();
        spawnSparkles(this.fxLayer, 0, 220, 22, '#FFD452');
        spawnFloatText(this.fxLayer, '🔥 保连胜续关！+35秒 & 全员耐心满格冻结！', 0, 320, new Color(218, 92, 46, 255), 23);
    }

    public update(dt: number): void {
        if (this.finished) return;

        // Global level timer
        this.timeLeft -= dt;
        if (this.timeLeft <= 0) {
            this.timeLeft = 0;
            this.finished = true;
            this.cbs.onLose(`差 ${this.cfg.targetOrders - this.servedCount} 单就打烊达标啦，再来冲刺一次！`);
            return;
        }
        if (this.timerLabel) {
            const sec = Math.ceil(this.timeLeft);
            const mm = Math.floor(sec / 60);
            const ss = sec % 60;
            this.timerLabel.string = `⏱ ${mm}:${ss < 10 ? '0' : ''}${ss}`;
            this.timerLabel.color = sec <= 12 ? new Color(224, 72, 72, 255) : COLORS.textDark;
        }

        // Fever countdown
        if (this.feverTimeLeft > 0) {
            this.feverTimeLeft -= dt;
            if (this.feverTimeLeft <= 0) {
                this.feverTimeLeft = 0;
                this.feverEnergy = 0;
                if (this.feverLabel) this.feverLabel.string = '🔥 甜品狂欢：连续出餐蓄满冻结耐心 + 双倍小费！';
            } else {
                this.feverEnergy = (this.feverTimeLeft / 8.0) * 100;
                if (this.feverLabel) this.feverLabel.string = `🔥 狂欢冻结中！耐心暂停 · 每单+5🐟 (${Math.ceil(this.feverTimeLeft)}s)`;
            }
            this.updateFeverBar();
        }

        // Update customers (patience pauses during Fever Time!)
        for (const c of this.customers) {
            if (!c.cat) {
                if (c.respawnDelay > 0) {
                    c.respawnDelay -= dt;
                    if (c.respawnDelay <= 0) {
                        this.spawnCustomer(c);
                        this.renderTray();
                    }
                }
                continue;
            }
            if (this.feverTimeLeft <= 0) {
                c.patience -= dt;
                if (c.patience <= 0) {
                    const leftName = c.cat.name;
                    c.cat = null;
                    c.recipe = [];
                    c.respawnDelay = 0.7;
                    this.combo = 0;
                    this.renderCustomerSlot(c);
                    spawnFloatText(this.fxLayer, `😺 ${leftName}等不及先走啦~`, c.x, c.y + 80, COLORS.textMuted, 19);
                    continue;
                }
            }
            this.drawPatienceBar(c);
        }
    }

    private buildHUD(): void {
        const topPanel = createUINode('TopBar', this.hudLayer);
        topPanel.setPosition(0, 565, 0);
        drawRoundedPanel(topPanel, 676, 104, 28, COLORS.cream, COLORS.outline, 4, true);

        createCozyButton(topPanel, '返回', 98, 56, COLORS.pinkSoft, () => this.cbs.onBackHome(), -272, 0, 22);
        createLabel(topPanel, this.level.title, 25, COLORS.textDark, -10, 18, true, 390);
        this.progressLabel = createLabel(topPanel, `已出餐：0 / ${this.cfg.targetOrders} 单`, 21, COLORS.textMuted, -10, -18, true);

        const tBg = createUINode('TimerBadge', topPanel);
        tBg.setPosition(252, 0, 0);
        drawRoundedPanel(tBg, 134, 52, 20, COLORS.warmPanel, COLORS.outline, 3, false);
        this.timerLabel = createLabel(tBg, '⏱ 0:55', 24, COLORS.textDark, 0, 0, true);

        // Theme + Fever Bar card
        const feverCard = createUINode('FeverCard', this.hudLayer);
        feverCard.setPosition(0, 456, 0);
        drawRoundedPanel(feverCard, 660, 82, 24, new Color(255, 252, 245, 244), COLORS.outline, 3.5, true);
        createLabel(feverCard, this.cfg.themeLabel, 19, COLORS.textDark, 0, 19, true, 620);

        const fBg = createUINode('FeverBg', feverCard);
        fBg.setPosition(0, -16, 0);
        drawRoundedPanel(fBg, 594, 24, 10, COLORS.woodSlot, COLORS.outline, 2, false);
        const fFill = createUINode('FeverFill', fBg);
        this.feverFillGfx = fFill.addComponent(Graphics);
        this.feverLabel = createLabel(fBg, '🔥 甜品狂欢：连续出餐蓄满冻结耐心 + 双倍小费！', 15, COLORS.textDark, 0, 0, true);
        this.updateFeverBar();
    }

    private buildCustomerCounter(): void {
        // Warm chapter-themed bistro backdrop shelf
        const theme = getChapterTheme(this.level.id);
        const woodCol = new Color();
        Color.fromHEX(woodCol, theme.cabinetHex);
        const slotCol = new Color();
        Color.fromHEX(slotCol, theme.slotBgHex);

        const counterBg = createUINode('CounterBackdrop', this.boardLayer);
        counterBg.setPosition(0, 205, 0);
        drawRoundedPanel(counterBg, 672, 368, 28, woodCol, COLORS.outline, 4.5, true);
        const inner = createUINode('CounterInner', counterBg);
        drawRoundedPanel(inner, 648, 344, 22, slotCol, null, 0, false);

        const xs = [-212, 0, 212];
        for (let i = 0; i < 3; i++) {
            const card = createUINode(`CustCard_${i}`, this.boardLayer);
            card.setPosition(xs[i], 205, 0);
            drawRoundedPanel(card, 198, 326, 22, COLORS.cream, COLORS.outline, 3.5, true);

            const content = createUINode('Content', card);
            const pBarBg = createUINode('PatienceBg', card);
            pBarBg.setPosition(0, -142, 0);
            drawRoundedPanel(pBarBg, 168, 16, 6, COLORS.woodSlot, COLORS.outline, 2, false);
            const pFill = createUINode('PatienceFill', pBarBg);
            const patienceGfx = pFill.addComponent(Graphics);

            const slot: CustomerSlot = {
                index: i,
                x: xs[i],
                y: 205,
                cat: null,
                recipe: [],
                isGolden: false,
                patience: 0,
                maxPatience: 22,
                respawnDelay: 0,
                cardNode: card,
                contentNode: content,
                patienceGfx,
            };
            this.customers.push(slot);
        }
    }

    private buildAssemblyTray(): void {
        const trayPanel = createUINode('AssemblyPanel', this.boardLayer);
        trayPanel.setPosition(0, -76, 0);
        drawRoundedPanel(trayPanel, 668, 150, 26, new Color(255, 248, 232, 248), COLORS.outline, 4, true);

        createLabel(trayPanel, '🍽️ 出餐托盘（点食材配菜自动上菜 · 点托盘单格可单独退回！）', 16, COLORS.textMuted, 0, 52, true, 636);

        this.trayVisualNode = createUINode('TraySlots', trayPanel);
        this.trayVisualNode.setPosition(-96, -12, 0);

        createCozyButton(trayPanel, '🗑️ 清空', 112, 54, COLORS.pinkSoft, () => {
            if (this.trayItems.length === 0) return;
            this.trayItems = [];
            AudioManager.instance.playSfx('sfx_pickup', 0.7);
            this.renderTray();
        }, 148, -12, 18);

        const rushBtn = createCozyButton(trayPanel, '⚡速送', 114, 54, COLORS.gold, () => this.useInstantServeProp(), 268, -12, 18);
        const badge = createUINode('RushBadge', rushBtn);
        badge.setPosition(44, 22, 0);
        drawRoundedPanel(badge, 40, 26, 11, COLORS.white, COLORS.outline, 2, false);
        const cnt = SaveManager.instance.data.props.magnet;
        this.rushPropLabel = createLabel(badge, cnt > 0 ? `${cnt}` : 'AD', 15, COLORS.textDark, 0, 0, true);
    }

    private buildIngredientStation(): void {
        const station = createUINode('IngredientStation', this.boardLayer);
        station.setPosition(0, -372, 0);
        drawRoundedPanel(station, 668, 396, 30, COLORS.cream, COLORS.outline, 4, true);
        createLabel(station, '🧑‍🍳 美味餐台（点击食材加入托盘）', 20, COLORS.textDark, 0, 166, true);

        const ingIds = this.cfg.ingredientIds.slice(0, 6);
        ingIds.forEach((id, idx) => {
            const col = idx % 3;
            const row = Math.floor(idx / 3);
            const bx = -208 + col * 208;
            const by = 52 - row * 164;
            const def = ITEM_MAP[id];
            if (!def) return;

            const btn = createUINode(`IngBtn_${id}`, station);
            btn.setPosition(bx, by, 0);
            const tint = new Color();
            Color.fromHEX(tint, def.tintHex);
            // Soft pastel card background blended toward cream
            const cardCol = new Color(
                Math.min(255, Math.round(tint.r * 0.35 + 255 * 0.65)),
                Math.min(255, Math.round(tint.g * 0.35 + 255 * 0.65)),
                Math.min(255, Math.round(tint.b * 0.35 + 255 * 0.65)),
                255
            );
            drawRoundedPanel(btn, 192, 146, 22, cardCol, COLORS.outline, 3.5, true);
            createSpriteNode(btn, def.texture, 84, 84, 0, 18);
            createLabel(btn, def.name, 19, COLORS.textDark, 0, -46, true, 174);

            btn.on(Node.EventType.TOUCH_START, () => {
                tween(btn).stop();
                tween(btn).to(0.05, { scale: new Vec3(0.92, 0.92, 1) }).start();
            });
            btn.on(Node.EventType.TOUCH_CANCEL, () => {
                tween(btn).to(0.08, { scale: new Vec3(1, 1, 1) }).start();
            });
            btn.on(Node.EventType.TOUCH_END, () => {
                tween(btn)
                    .to(0.07, { scale: new Vec3(1.06, 1.06, 1) })
                    .to(0.08, { scale: new Vec3(1, 1, 1) })
                    .start();
                this.onPickIngredient(id);
            });
        });
    }

    private spawnCustomer(slot: CustomerSlot, fixedSize?: number): void {
        const unlocked = SaveManager.instance.data.unlockedCats;
        const poolCats = CATS.filter(c => unlocked.indexOf(c.id) !== -1);
        const catPool = poolCats.length > 0 ? poolCats : CATS.slice(0, 4);
        const usedIds = this.customers.filter(c => c !== slot && c.cat).map(c => c.cat!.id);
        const freshCats = catPool.filter(c => usedIds.indexOf(c.id) === -1);
        const pickCat = (freshCats.length > 0 ? freshCats : catPool)[Math.floor(Math.random() * (freshCats.length > 0 ? freshCats.length : catPool.length))];

        const maxIng = this.cfg.maxIngredientsPerOrder;
        const orderLen = fixedSize || (maxIng <= 2 ? 2 : (Math.random() < 0.45 ? 2 : 3));
        const recipe: string[] = [];
        for (let i = 0; i < orderLen; i++) {
            const ing = this.cfg.ingredientIds[Math.floor(Math.random() * this.cfg.ingredientIds.length)];
            recipe.push(ing);
        }

        const goldenChance = this.cfg.goldenChance ?? 0.28;
        const alreadyHasGolden = this.customers.some(c => c !== slot && c.cat && c.isGolden);
        slot.cat = pickCat;
        slot.recipe = recipe;
        slot.isGolden = !alreadyHasGolden && Math.random() < goldenChance;
        slot.maxPatience = 18 + orderLen * 4;
        slot.patience = slot.maxPatience;
        slot.respawnDelay = 0;
        this.renderCustomerSlot(slot);

        slot.cardNode.setScale(0.84, 0.84, 1);
        tween(slot.cardNode).to(0.22, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
    }

    private renderCustomerSlot(slot: CustomerSlot): void {
        slot.contentNode.removeAllChildren();
        slot.patienceGfx.clear();

        // Highlight Golden VIP Rush Customer cards with warm gold border!
        drawRoundedPanel(
            slot.cardNode,
            198,
            326,
            22,
            slot.cat && slot.isGolden ? new Color(255, 245, 206, 255) : COLORS.cream,
            slot.cat && slot.isGolden ? COLORS.gold : COLORS.outline,
            slot.cat && slot.isGolden ? 5 : 3.5,
            true
        );

        if (!slot.cat) {
            createLabel(slot.contentNode, '🐾\n下一位客人\n马上就到...', 18, COLORS.textMuted, 0, 0, true);
            return;
        }

        // Golden VIP crown badge
        if (slot.isGolden) {
            const vipTag = createUINode('VipTag', slot.contentNode);
            vipTag.setPosition(0, 146, 0);
            drawRoundedPanel(vipTag, 168, 30, 12, COLORS.gold, COLORS.outline, 2.2, false);
            createLabel(vipTag, '👑 黄金急单 +15🐟', 14, COLORS.textDark, 0, 0, true);
        }

        // Cat portrait + name
        createSpriteNode(slot.contentNode, slot.cat.texture, 102, 102, 0, 82);
        createLabel(slot.contentNode, slot.cat.name, 20, COLORS.textDark, 0, 20, true);

        // Order bubble with live green checkmarks for ingredients already on tray!
        const bubble = createUINode('OrderBubble', slot.contentNode);
        bubble.setPosition(0, -56, 0);
        drawRoundedPanel(bubble, 178, 118, 18, COLORS.warmPanel, COLORS.outline, 2.5, false);

        const remainingTray = [...this.trayItems];
        const count = slot.recipe.length;
        const spacing = count === 2 ? 72 : 56;
        const icoSize = count === 2 ? 58 : 48;

        slot.recipe.forEach((ingId, idx) => {
            const def = ITEM_MAP[ingId];
            if (!def) return;
            const ix = -((count - 1) * spacing) / 2 + idx * spacing;
            createSpriteNode(bubble, def.texture, icoSize, icoSize, ix, 12);

            // Check if current tray contains this ingredient
            const matchIdx = remainingTray.indexOf(ingId);
            if (matchIdx !== -1) {
                remainingTray.splice(matchIdx, 1);
                const chk = createUINode('Check', bubble);
                chk.setPosition(ix + icoSize * 0.28, -12, 0);
                drawRoundedPanel(chk, 24, 24, 10, COLORS.mint, COLORS.outline, 2, false);
                createLabel(chk, '✓', 15, COLORS.white, 0, 0, true);
            }
        });

        createLabel(bubble, `需求 ${count} 样美食`, 15, COLORS.textMuted, 0, -40, true);
        this.drawPatienceBar(slot);
    }

    private drawPatienceBar(slot: CustomerSlot): void {
        slot.patienceGfx.clear();
        if (!slot.cat) return;
        const pct = Math.max(0, Math.min(1, slot.patience / slot.maxPatience));
        if (pct <= 0.01) return;
        const w = Math.max(10, 160 * pct);
        slot.patienceGfx.fillColor = this.feverTimeLeft > 0
            ? COLORS.gold
            : pct < 0.30
                ? new Color(236, 92, 92, 255)
                : pct < 0.58
                    ? new Color(252, 188, 76, 255)
                    : COLORS.mint;
        slot.patienceGfx.roundRect(-80, -5, w, 10, 4);
        slot.patienceGfx.fill();
    }

    private renderTray(): void {
        if (!this.trayVisualNode) return;
        this.trayVisualNode.removeAllChildren();

        for (let i = 0; i < 3; i++) {
            const sx = -126 + i * 116;
            const slotBg = createUINode(`TraySlot_${i}`, this.trayVisualNode);
            slotBg.setPosition(sx, 0, 0);
            drawRoundedPanel(slotBg, 98, 86, 18, COLORS.woodSlot, COLORS.outline, 2.5, false);

            const id = this.trayItems[i];
            if (id && ITEM_MAP[id]) {
                const sp = createSpriteNode(slotBg, ITEM_MAP[id].texture, 72, 72, 0, 0);
                sp.setScale(0.7, 0.7, 1);
                tween(sp).to(0.12, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();

                // Tiny remove hint + single-slot tap-to-undo!
                const xTag = createUINode('UndoX', slotBg);
                xTag.setPosition(34, 28, 0);
                drawRoundedPanel(xTag, 22, 22, 9, COLORS.pinkSoft, COLORS.outline, 1.5, false);
                createLabel(xTag, '✕', 13, COLORS.textDark, 0, 0, true);

                const slotIdx = i;
                const doUndoSlot = (e: EventTouch) => {
                    e.propagationStopped = true;
                    if (this.finished || this.trayLocked) return;
                    if (slotIdx < this.trayItems.length) {
                        this.trayItems.splice(slotIdx, 1);
                        AudioManager.instance.playSfx('sfx_pickup', 0.7);
                        this.renderTray();
                    }
                };
                slotBg.on(Node.EventType.TOUCH_END, doUndoSlot);
                sp.on(Node.EventType.TOUCH_END, doUndoSlot);
                xTag.on(Node.EventType.TOUCH_END, doUndoSlot);
            }
        }

        // Refresh customer checkmarks live!
        for (const c of this.customers) {
            if (c.cat) this.renderCustomerSlot(c);
        }
    }

    private multisetMatches(a: string[], b: string[]): boolean {
        if (a.length !== b.length) return false;
        const sa = [...a].sort();
        const sb = [...b].sort();
        for (let i = 0; i < sa.length; i++) {
            if (sa[i] !== sb[i]) return false;
        }
        return true;
    }

    private onPickIngredient(id: string): void {
        if (this.finished || this.trayLocked || Date.now() < this.serveCooldownUntil) return;
        if (this.guideHandNode && this.guideHandNode.isValid) {
            this.guideHandNode.destroy();
            this.guideHandNode = null;
        }
        if (this.trayItems.length >= 3) return;

        AudioManager.instance.playSfx('sfx_pickup', 0.85);
        this.trayItems.push(id);
        this.renderTray();

        // Check if current tray matches ANY waiting customer (prefer most impatient matching customer!)
        const matching = this.customers
            .filter(c => c.cat && this.multisetMatches(this.trayItems, c.recipe))
            .sort((a, b) => a.patience - b.patience);

        if (matching.length > 0) {
            this.serveCustomer(matching[0]);
            return;
        }

        // Check if tray is full (or cannot be a subset of any active order) -> gentle auto-clear!
        const couldStillMatch = this.customers.some(c => {
            if (!c.cat || c.recipe.length < this.trayItems.length) return false;
            const pool = [...c.recipe];
            for (const t of this.trayItems) {
                const idx = pool.indexOf(t);
                if (idx === -1) return false;
                pool.splice(idx, 1);
            }
            return true;
        });

        if (!couldStillMatch || this.trayItems.length >= this.cfg.maxIngredientsPerOrder) {
            this.trayLocked = true;
            AudioManager.instance.playSfx('sfx_btn', 0.6);
            spawnFloatText(this.fxLayer, '配错啦~ 托盘已自动清空！', 0, -2, new Color(216, 86, 46, 255), 21);
            tween(this.root)
                .delay(0.32)
                .call(() => {
                    this.trayItems = [];
                    this.trayLocked = false;
                    this.renderTray();
                })
                .start();
        }
    }

    private serveCustomer(slot: CustomerSlot): void {
        const catName = slot.cat?.name || '猫咪';
        const servedRecipe = [...slot.recipe];
        const wasGolden = slot.isGolden;
        this.serveCooldownUntil = Date.now() + 200; // Prevent accidental double-tap leaking into next tray!
        this.trayItems = [];
        this.servedCount += 1;
        SaveManager.instance.recordRushOrderServed(1);

        const now = Date.now();
        if (now - this.lastServeTime < 6500) {
            this.combo = Math.min(6, this.combo + 1);
        } else {
            this.combo = 1;
        }
        this.lastServeTime = now;

        const baseTip = this.combo >= 3 ? 4 : 2;
        const feverTip = this.feverTimeLeft > 0 ? 5 : 0;
        const goldenTip = wasGolden ? 15 : 0;

        // Check Hidden Gourmet Afternoon Tea Combo Pairing!
        let comboPairBonus = 0;
        let comboPairName = '';
        for (const gp of GOURMET_COMBOS) {
            if (servedRecipe.indexOf(gp.a) !== -1 && servedRecipe.indexOf(gp.b) !== -1) {
                comboPairBonus = gp.bonus;
                comboPairName = gp.label;
                break;
            }
        }

        const tip = baseTip + feverTip + goldenTip + comboPairBonus;
        this.tipBonusFish += tip;

        // Golden VIP customer also drops 1 free random prop!
        let propDropTxt = '';
        if (wasGolden) {
            const propPool: ('undo' | 'shuffle' | 'magnet')[] = ['undo', 'shuffle', 'magnet'];
            const propNames: Record<string, string> = { undo: '撤销', shuffle: '洗牌', magnet: '魔法打包' };
            const drop = propPool[Math.floor(Math.random() * propPool.length)];
            SaveManager.instance.data.props[drop] += 1;
            SaveManager.instance.save();
            propDropTxt = ` + 送【${propNames[drop]}】x1`;
        }

        AudioManager.instance.playMatchCombo(this.combo);
        if (this.combo >= 3 || wasGolden) AudioManager.instance.playSfx('sfx_meow', 0.8);
        spawnSparkles(this.fxLayer, slot.x, slot.y + 40, wasGolden || this.feverTimeLeft > 0 ? 22 : 12, '#FFD452');

        const msg = wasGolden
            ? `👑 黄金急单达成！+${tip}🐟${propDropTxt}`
            : comboPairName
                ? `${comboPairName}！+${tip}🐟`
                : this.feverTimeLeft > 0
                    ? `🔥 狂欢上菜 x${this.combo}！+${tip}🐟`
                    : this.combo >= 2
                        ? `✨ ${catName}超满意！Combo x${this.combo} (+${tip}🐟)`
                        : `✨ ${catName}吃得超开心！+${tip}🐟`;
        spawnFloatText(this.fxLayer, msg, slot.x, slot.y + 115, new Color(218, 96, 46, 255), wasGolden ? 23 : 21);

        if (this.feverTimeLeft <= 0) {
            this.feverEnergy = Math.min(100, this.feverEnergy + 34);
            this.updateFeverBar();
            if (this.feverEnergy >= 100 && this.servedCount < this.cfg.targetOrders) {
                this.feverTimeLeft = 8.0;
                AudioManager.instance.playSfx('sfx_win', 0.8);
                spawnSparkles(this.fxLayer, 0, 340, 22, '#FFD452');
                spawnFloatText(this.fxLayer, '🔥 甜品狂欢！全员耐心冻结 + 每单+5🐟！', 0, 355, new Color(224, 88, 44, 255), 24);
                this.updateFeverBar();
            }
        }

        slot.cat = null;
        slot.recipe = [];
        slot.respawnDelay = 0.55;
        this.renderCustomerSlot(slot);
        this.renderTray();
        this.updateProgressUI();

        if (this.servedCount >= this.cfg.targetOrders) {
            this.finished = true;
            AudioManager.instance.playSfx('sfx_win');
            AudioManager.instance.playSfx('sfx_meow');
            spawnSparkles(this.fxLayer, 0, 180, 26, '#FFD452');
            spawnFloatText(this.fxLayer, `🎉 极速出餐大成功！收获小费 +${this.tipBonusFish}🐟！`, 0, 230, COLORS.textDark, 25);
            tween(this.root).delay(0.85).call(() => this.cbs.onWin(this.tipBonusFish)).start();
        }
    }

    private useInstantServeProp(): void {
        if (this.finished) return;
        const active = this.customers.filter(c => c.cat !== null).sort((a, b) => a.patience - b.patience);
        if (active.length === 0) return;

        const doServe = () => {
            const target = this.customers.filter(c => c.cat !== null).sort((a, b) => a.patience - b.patience)[0];
            if (target) this.serveCustomer(target);
        };

        const props = SaveManager.instance.data.props;
        if (props.magnet > 0) {
            props.magnet -= 1;
            SaveManager.instance.save();
            if (this.rushPropLabel) this.rushPropLabel.string = props.magnet > 0 ? `${props.magnet}` : 'AD';
            doServe();
        } else {
            this.cbs.onWatchAd('免费使用【⚡极速出餐】直达上菜', doServe);
        }
    }

    private updateProgressUI(): void {
        if (this.progressLabel) {
            this.progressLabel.string = `已出餐：${this.servedCount} / ${this.cfg.targetOrders} 单`;
        }
    }

    private updateFeverBar(): void {
        if (!this.feverFillGfx) return;
        this.feverFillGfx.clear();
        const pct = Math.max(0, Math.min(1, this.feverEnergy / 100));
        if (pct <= 0.01) return;
        const fillW = Math.max(18, 586 * pct);
        this.feverFillGfx.fillColor = this.feverTimeLeft > 0 ? new Color(255, 138, 92, 255) : COLORS.gold;
        this.feverFillGfx.roundRect(-293, -9, fillW, 18, 7);
        this.feverFillGfx.fill();
    }

    private spawnFirstGuideHand(): void {
        const firstCust = this.customers[0];
        if (!firstCust || firstCust.recipe.length === 0) return;
        const ingId = firstCust.recipe[0];
        const idx = this.cfg.ingredientIds.indexOf(ingId);
        if (idx < 0) return;
        const col = idx % 3;
        const row = Math.floor(idx / 3);
        const bx = -208 + col * 208;
        const by = -372 + 52 - row * 164;
        this.guideHandNode = createGuideHand(this.fxLayer, bx, by, bx, by, '点选上方猫咪想要的食材，凑齐自动出餐！');
    }
}
