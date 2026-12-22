import { Color, EventTouch, Graphics, Label, Node, Tween, tween, UIOpacity, Vec3 } from 'cc';
import { AudioManager } from '../core/AudioManager';
import { CATS, getChapterTheme, openingBackdrop, stageArt, displayGoods } from '../core/GameConfig';
import { SaveManager } from '../core/SaveManager';
import { CatDef, LevelDef, OrderRushLevelConfig } from '../core/Types';
import {
    COLORS,
    pin, touchTarget,
    createCozyButton,
    createGuideHand,
    createLabel,
    createSpriteNode,
    createUINode,
    drawPaperPanel,
    createLevelHeading,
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
    portrait?: Node;
    patiencePaint?: number;
    checks: Node[];
    bubble?: Node;
}

const GOURMET_COMBOS: { a: string; b: string; label: string; bonus: number }[] = [
    { a: 'coffee_pot', b: 'matcha_cake', label: '抹茶拿铁下午茶', bonus: 5 },
    { a: 'milk', b: 'pudding', label: '鲜奶布丁套餐', bonus: 5 },
    { a: 'tuna_can', b: 'pink_can', label: '豪华双拼罐头', bonus: 5 },
    { a: 'matcha_cake', b: 'jam_jar', label: '莓果抹茶', bonus: 5 },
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
    private readonly illustrated: boolean;
    private readonly teaService: boolean;
    private readonly fairService: boolean;
    private readonly roseService: boolean;
    private readonly studioService: boolean;
    private readonly cinemaService: boolean;
    private readonly observatoryService: boolean;
    private readonly musicService: boolean;
    private readonly libraryService: boolean;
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
    private displayedSecond = -1;
    private timeLeft = 0;
    private feverEnergy = 0;
    private feverTimeLeft = 0;
    private finished = false;
    private waitingForAd = false;
    private instantReadyAt = 0;
    private trayMessage: Label | null = null;
    private tipTime = 0;

    private timerLabel: Label | null = null;
    private progressLabel: Label | null = null;
    private feverFillGfx: Graphics | null = null;
    private get counterTitle(): string {
        if (this.observatoryService) return '观星阁楼 · 银河夜茶会';
        if (this.cinemaService) return '星空影院 · 首映夜零食吧';
        if (this.studioService) return '奶油画室 · 画展开幕茶歇';
        if (this.musicService) return '音乐琴房 · 午后独奏茶会';
        if (this.libraryService) return '魔法书屋 · 夜读咖啡吧';
        if (this.roseService) return '鲜花暖房 · 玫瑰茶室';
        return this.illustrated ? this.cfg.themeLabel.split(' · ')[0] : this.cfg.themeLabel;
    }

    private get feverTip(): string {
        return this.illustrated ? '连续出餐，蓄满后耐心暂不减少' : '甜品狂欢：连续出餐蓄满冻结耐心 + 双倍小费！';
    }

    private feverLabel: Label | null = null;
    private counterMessage: Label | null = null;
    private receiptTime = 0;
    private rushPropLabel: Label | null = null;

    constructor(parent: Node, level: LevelDef, cbs: GameplayCallbacks) {
        this.level = level;
        const backdrop = openingBackdrop(level);
        this.illustrated = !!backdrop;
        const service = stageArt(level)?.service;
        this.teaService = service === 'tea';
        this.fairService = service === 'fair';
        this.roseService = service === 'rose';
        this.studioService = service === 'studio';
        this.cinemaService = service === 'cinema';
        this.observatoryService = service === 'observatory';
        this.musicService = service === 'music';
        this.libraryService = service === 'library';
        this.cfg = level.orderRush!;
        this.cbs = cbs;
        this.timeLeft = this.cfg.timeLimit;

        this.root = createUINode('BistroRushGame', parent);
        ensureUITransform(this.root, 720, 1280);

        createSpriteNode(this.root, backdrop || getChapterTheme(level.id).bgTexture, 720, 1280, 0, 0);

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
        this.finished = true;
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
        spawnFloatText(this.fxLayer, '保连胜续关！+35秒 & 全员耐心满格冻结！', 0, 320, new Color(218, 92, 46, 255), 23);
    }

    public update(dt: number): void {
        if (this.finished || this.waitingForAd) return;
        if (this.tipTime > 0 && (this.tipTime -= dt) <= 0) this.updateTrayMessage();

        if (this.counterMessage && this.receiptTime > 0 && (this.receiptTime -= dt) <= 0) {
            this.counterMessage.string = this.counterTitle;
        }

        // Global level timer
        this.timeLeft -= dt;
        if (this.timeLeft <= 0) {
            this.timeLeft = 0;
            this.finished = true;
            this.cbs.onLose(`差 ${this.cfg.targetOrders - this.servedCount} 单就打烊达标啦，再来冲刺一次！`);
            return;
        }
        this.refreshClock();

        // Fever countdown
        if (this.feverTimeLeft > 0) {
            this.feverTimeLeft -= dt;
            if (this.feverTimeLeft <= 0) {
                this.feverTimeLeft = 0;
                this.feverEnergy = 0;
                if (this.feverLabel) this.feverLabel.string = this.feverTip;
            } else {
                this.feverEnergy = (this.feverTimeLeft / 8.0) * 100;
                if (this.feverLabel) this.feverLabel.string = `狂欢冻结中！耐心暂停 · 每单+5 鱼干 (${Math.ceil(this.feverTimeLeft)}s)`;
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
                        this.refreshOrderMatches();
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
                    if (c.index === 0) this.dismissGuide();
                    this.reconcileTray();
                    this.renderTray();
                    this.trayTip(`${leftName}已离开 · 请查看当前订单`);
                    continue;
                }
            }
            this.drawPatienceBar(c);
        }
    }

    private refreshClock(): void {
        const sec = Math.ceil(this.timeLeft);
        if (!this.timerLabel || this.displayedSecond === sec) return;
        this.displayedSecond = sec;
        this.timerLabel.string = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
        this.timerLabel.color = sec <= 12 ? new Color(224, 72, 72, 255) : COLORS.textDark;
    }

    private buildHUD(): void {
        const topPanel = createUINode('TopBar', this.hudLayer);
        topPanel.setPosition(0, 565, 0);
        pin(topPanel, 0.95);
        drawPaperPanel(topPanel, 686, 108);

        createCozyButton(topPanel, '返回', 98, 70, COLORS.pinkSoft, () => {
            if (!this.finished) this.cbs.onBackHome();
        }, -272, 0, 26);
        createLevelHeading(topPanel, this.level.title);
        this.progressLabel = createLabel(topPanel, `已出餐：0 / ${this.cfg.targetOrders} 单`, 26, COLORS.textMuted, -20, -18, true, 356);

        const tBg = createUINode('TimerBadge', topPanel);
        tBg.setPosition(252, 0, 0);
        drawRoundedPanel(tBg, 140, 56, 23, new Color(255, 236, 203), COLORS.woodDark, 2.5, false);
        createSpriteNode(tBg, 'textures/walldecor/wall_clock', 34, 34, -45, 1);
        this.timerLabel = createLabel(tBg, '', 30, COLORS.textDark, 18, 0, true, 94);
        this.refreshClock();

        // Theme + Fever Bar card
        const feverCard = createUINode('FeverCard', this.hudLayer);
        feverCard.setPosition(0, 456, 0);
        pin(feverCard, 0.8);
        drawPaperPanel(feverCard, 676, 94, 26);
        const caption = createLabel(feverCard, this.counterTitle, this.illustrated ? 25 : 21, COLORS.textDark, 0, 20, true, 620);
        this.counterMessage = caption;

        const fBg = createUINode('FeverBg', feverCard);
        fBg.setPosition(0, -16, 0);
        drawRoundedPanel(fBg, 594, 28, 12, COLORS.woodSlot, COLORS.woodDark, 2, false);
        const fFill = createUINode('FeverFill', fBg);
        this.feverFillGfx = fFill.addComponent(Graphics);
        this.feverLabel = createLabel(fBg, this.feverTip, 21, COLORS.textDark, 0, 0, true, 566);
        this.updateFeverBar();
    }

    private buildCustomerCounter(): void {
        // Warm chapter-themed bistro backdrop shelf
        const theme = getChapterTheme(this.level.id);
        const woodCol = new Color();
        Color.fromHEX(woodCol, this.observatoryService ? '#665694' : this.cinemaService ? '#AE4B48' : this.studioService ? '#C69257' : this.musicService ? '#AE7455' : this.libraryService ? '#986441' : this.roseService ? '#96AD83' : this.fairService ? '#79B3AD' : this.teaService ? '#C87A61' : theme.cabinetHex);
        const slotCol = new Color();
        Color.fromHEX(slotCol, this.observatoryService ? '#B9DEDF' : this.cinemaService ? '#F6D9A1' : this.studioService ? '#ACCAB0' : this.musicService ? '#ADC8D8' : this.libraryService ? '#A5B89C' : this.roseService ? '#F7D8C9' : this.fairService ? '#DAEAE1' : this.teaService ? '#FFE1C7' : theme.slotBgHex);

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

            if (this.observatoryService) {
                createSpriteNode(card, 'textures/a6/observatory/yarn_ball', 43, 43, -71, 97);
                createSpriteNode(card, 'textures/a6/observatory/bell', 40, 40, 71, 97);
            } else if (this.cinemaService) {
                createSpriteNode(card, 'textures/a6/cinema/book', 43, 43, -71, 97);
                createSpriteNode(card, 'textures/a6/cinema/bell', 40, 40, 71, 97);
            } else if (this.studioService) {
                createSpriteNode(card, 'textures/a6/studio/gift_box', 43, 43, -71, 97);
                createSpriteNode(card, 'textures/a6/studio/yarn_ball', 40, 40, 71, 97);
            } else if (this.musicService) {
                createSpriteNode(card, 'textures/a6/music/clef', 40, 40, -71, 97);
                createSpriteNode(card, 'textures/a6/music/book', 40, 40, 71, 97);
            } else if (this.libraryService) {
                createSpriteNode(card, 'textures/a6/library/book', 43, 43, -71, 97);
                createSpriteNode(card, 'textures/a6/library/quill', 42, 42, 71, 97);
            } else if (this.roseService) {
                for (const side of [-1, 1]) {
                    const bud = createSpriteNode(card, 'textures/a6/rose', 42, 42, 71 * side, 97);
                    bud.angle = -side * 24;
                }
            } else if (this.teaService) createSpriteNode(card, 'textures/a5/sakura', 190, 318, 0, 2);
            else if (this.illustrated && !this.fairService) createSpriteNode(card, 'textures/a2/order', 198, 324, 0, 2);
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
                checks: [],
            };
            this.customers.push(slot);
        }
    }

    private buildAssemblyTray(): void {
        const trayPanel = createUINode('AssemblyPanel', this.boardLayer);
        trayPanel.setPosition(0, -76, 0);
        drawPaperPanel(trayPanel, 676, 154);

        if (this.illustrated) {
            const bell = this.observatoryService ? 'textures/a6/observatory/paw_cup'
                : this.cinemaService ? 'textures/a6/cinema/yarn_ball'
                : this.studioService ? 'textures/a6/studio/gift_box'
                : this.musicService ? 'textures/a6/music/clef' : this.libraryService ? 'textures/a6/library/bell' : this.roseService ? 'textures/a6/coffee_pot'
                : this.fairService ? 'textures/a5/ding' : this.teaService ? 'textures/a5/chime' : 'textures/a2/bell';
            createSpriteNode(trayPanel, bell, 59, this.teaService ? 53 : 59, -299, 38);
            this.trayMessage = createLabel(trayPanel, '凑齐自动上菜 · 点盘中食材退回', 24, COLORS.textDark, 14, 51, true, 552);
        } else this.trayMessage = createLabel(trayPanel, '', 23, COLORS.textDark, 0, 52, true, 636);

        this.trayVisualNode = createUINode('TraySlots', trayPanel);
        this.trayVisualNode.setPosition(-96, -12, 0);

        createCozyButton(trayPanel, '清空', 112, 70, COLORS.pinkSoft, () => {
            if (this.finished || this.waitingForAd || this.trayItems.length === 0) return;
            this.tipTime = 0;
            this.trayItems = [];
            AudioManager.instance.playSfx('sfx_pickup', 0.7);
            this.renderTray();
        }, 148, -12, 26);

        const rushBtn = createCozyButton(trayPanel, '速送', 114, 70, COLORS.gold, () => this.useInstantServeProp(), 268, -12, 26);
        const badge = createUINode('RushBadge', rushBtn);
        badge.setPosition(44, 32, 0);
        drawRoundedPanel(badge, 44, 34, 16, COLORS.cream, COLORS.binding, 2, false);
        const cnt = SaveManager.instance.data.props.magnet;
        this.rushPropLabel = createLabel(badge, cnt > 0 ? `${cnt}` : 'AD', 22, COLORS.textDark, 0, 0, true);
    }

    private buildIngredientStation(): void {
        const station = createUINode('IngredientStation', this.boardLayer);
        station.setPosition(0, -372, 0);
        pin(station, -0.6);
        drawPaperPanel(station, 676, 404);
        createLabel(station, this.illustrated ? '备餐台' : '点选食材放入托盘', 23, COLORS.textDark, 0, 166, true);

        const ingIds = this.cfg.ingredientIds.slice(0, 6);
        ingIds.forEach((id, idx) => {
            const col = idx % 3;
            const row = Math.floor(idx / 3);
            const bx = -208 + col * 208;
            const by = 52 - row * 164;
            const def = displayGoods(this.level, id);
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
            if (this.illustrated) drawRoundedPanel(btn, 192, 146, 22, cardCol, COLORS.seam, 2, false);
            else drawRoundedPanel(btn, 192, 146, 22, cardCol, COLORS.outline, 3.5, true);
            createSpriteNode(btn, def.texture, 84, 84, 0, 18);
            createLabel(btn, def.name, 25, COLORS.textDark, 0, -46, true, 174);

            btn.on(Node.EventType.TOUCH_START, () => {
                Tween.stopAllByTarget(btn);
                tween(btn).to(0.05, { scale: new Vec3(0.92, 0.92, 1) }).start();
            });
            btn.on(Node.EventType.TOUCH_CANCEL, () => {
                Tween.stopAllByTarget(btn);
                tween(btn).to(0.08, { scale: new Vec3(1, 1, 1) }).start();
            });
            btn.on(Node.EventType.TOUCH_END, () => {
                Tween.stopAllByTarget(btn);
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
        slot.contentNode.destroyAllChildren();
        slot.contentNode.removeAllChildren();
        slot.checks = [];
        slot.bubble = undefined;
        slot.portrait = undefined;
        slot.patienceGfx.node.parent!.active = !!slot.cat;
        slot.patienceGfx.clear();
        slot.patiencePaint = undefined;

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
            createLabel(slot.contentNode, '下一位客人\n马上就到', 22, COLORS.textMuted, 0, 0, true);
            return;
        }

        // Golden VIP crown badge
        if (slot.isGolden) {
            const vipTag = createUINode('VipTag', slot.contentNode);
            vipTag.setPosition(0, 146, 0);
            drawRoundedPanel(vipTag, 168, 30, 12, COLORS.gold, COLORS.outline, 2.2, false);
            createLabel(vipTag, '黄金急单 +15', 20, COLORS.textDark, 0, 0, true);
        }

        // Cat portrait + name
        slot.portrait = createSpriteNode(slot.contentNode, slot.cat.texture, 96, 96, 0, this.illustrated ? 76 : 82);
        createLabel(slot.contentNode, slot.cat.name, 22, COLORS.textDark, 0, 20, true);

        // Order bubble with live green checkmarks for ingredients already on tray!
        const bubble = createUINode('OrderBubble', slot.contentNode);
        bubble.setPosition(0, -56, 0);
        drawRoundedPanel(bubble, 178, 118, 18, COLORS.warmPanel, COLORS.outline, 2.5, false);

        slot.bubble = bubble;
        const count = slot.recipe.length;
        const spacing = count === 2 ? 72 : 56;
        const icoSize = this.illustrated ? (count === 2 ? 64 : 52) : (count === 2 ? 58 : 48);

        slot.recipe.forEach((ingId, idx) => {
            const def = displayGoods(this.level, ingId);
            if (!def) return;
            const ix = -((count - 1) * spacing) / 2 + idx * spacing;
            createSpriteNode(bubble, def.texture, icoSize, icoSize, ix, this.illustrated ? 0 : 12);

            const chk = createUINode('Check', bubble);
            chk.setPosition(ix + icoSize * 0.28, this.illustrated ? -22 : -12, 0);
            drawRoundedPanel(chk, 32, 32, 14, new Color(29, 131, 97), COLORS.cream, 2, false);
            createLabel(chk, '✓', 23, COLORS.white, 0, 0, true);
            chk.active = false;
            slot.checks.push(chk);
        });

        if (!this.illustrated) createLabel(bubble, `需求 ${count} 样美食`, 15, COLORS.textMuted, 0, -40, true);
        this.drawPatienceBar(slot);
    }

    private drawPatienceBar(slot: CustomerSlot): void {
        const pct = slot.cat ? Math.max(0, Math.min(1, slot.patience / slot.maxPatience)) : 0;
        const w = pct <= 0.01 ? 0 : Math.max(10, Math.round(160 * pct));
        const tone = this.feverTimeLeft > 0 ? 3 : pct < 0.30 ? 2 : pct < 0.58 ? 1 : 0;
        const paint = w * 4 + tone;
        if (slot.patiencePaint === paint) return;
        slot.patiencePaint = paint;
        slot.patienceGfx.clear();
        if (!w) return;
        slot.patienceGfx.fillColor = tone === 3 ? COLORS.gold : tone === 2
            ? new Color(236, 92, 92) : tone === 1 ? new Color(252, 188, 76) : COLORS.mint;
        slot.patienceGfx.roundRect(-80, -5, w, 10, 4);
        slot.patienceGfx.fill();
    }

    private renderTray(added = false): void {
        if (!this.trayVisualNode) return;
        this.trayVisualNode.destroyAllChildren();
        this.trayVisualNode.removeAllChildren();

        for (let i = 0; i < 3; i++) {
            const sx = -126 + i * 116;
            const slotBg = createUINode(`TraySlot_${i}`, this.trayVisualNode);
            slotBg.setPosition(sx, 0, 0);
            drawRoundedPanel(slotBg, 98, 86, 18, COLORS.woodSlot, COLORS.outline, 2.5, false);
            touchTarget(slotBg, 98, 86);
            if (this.fairService || this.roseService || this.libraryService || this.musicService || this.studioService || this.cinemaService || this.observatoryService) createSpriteNode(slotBg, 'textures/a5/saucer', 96, 61, 0, -7);
            else if (this.illustrated) createSpriteNode(slotBg, this.teaService ? 'textures/a5/lacquer' : 'textures/a2/cubby', 100, 86);

            const id = this.trayItems[i];
            const item = id && displayGoods(this.level, id);
            if (item) {
                const sp = createSpriteNode(slotBg, item.texture, 72, 72, 0, 0);
                if (added && i === this.trayItems.length - 1) {
                    sp.setScale(0.78, 0.78, 1);
                    sp.setPosition(0, 12, 0);
                    tween(sp).to(0.14, { position: Vec3.ZERO, scale: Vec3.ONE }, { easing: 'backOut' }).start();
                }

                // Tiny remove hint + single-slot tap-to-undo!
                const xTag = createUINode('UndoX', slotBg);
                xTag.setPosition(34, 28, 0);
                drawRoundedPanel(xTag, 22, 22, 9, COLORS.pinkSoft, COLORS.outline, 1.5, false);
                createLabel(xTag, '✕', 13, COLORS.textDark, 0, 0, true);

                const slotIdx = i;
                const doUndoSlot = (e: EventTouch) => {
                    e.propagationStopped = true;
                    if (this.finished || this.waitingForAd || slotBg.parent !== this.trayVisualNode) return;
                    this.tipTime = 0;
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

        this.refreshOrderMatches();
    }

    private refreshOrderMatches(): void {
        // Only fully compatible orders get ticks. Two identical items consume two entries.
        for (const c of this.customers) {
            if (!c.cat || !c.bubble) continue;
            const remaining = this.remainingIndices(c.recipe, this.trayItems);
            const candidate = this.trayItems.length > 0 && remaining !== null;
            c.checks.forEach((check, i) => {
                const matched = candidate && remaining!.indexOf(i) < 0;
                if (matched && !check.active) this.tick(check);
                check.active = matched;
            });
            drawRoundedPanel(c.bubble, 178, 118, 18, candidate ? new Color(229, 248, 232) : COLORS.warmPanel,
                candidate ? new Color(36, 132, 97) : COLORS.outline, candidate ? 4 : 2.5, false);
        }
        if (this.tipTime <= 0) this.updateTrayMessage();
    }

    private tick(check: Node): void {
        Tween.stopAllByTarget(check);
        check.active = true;
        check.setScale(0.55, 0.55, 1);
        tween(check).to(0.15, { scale: Vec3.ONE }, { easing: 'backOut' }).start();
    }

    private remainingIndices(recipe: string[], tray: string[]): number[] | null {
        const indices = recipe.map((_, i) => i);
        for (const item of tray) {
            const index = indices.findIndex(i => recipe[i] === item);
            if (index < 0) return null;
            indices.splice(index, 1);
        }
        return indices;
    }

    private updateTrayMessage(): void {
        if (!this.trayMessage) return;
        this.trayMessage.color = COLORS.textDark;
        const options = this.customers.filter(c => c.cat && this.remainingIndices(c.recipe, this.trayItems));
        if (!options.length) this.trayMessage.string = '稍等，下一位客人马上到';
        else if (!this.trayItems.length) this.trayMessage.string = '凑齐自动上菜 · 点盘中食材退回';
        else if (options.length === 1) {
            const order = options[0];
            const needed = this.remainingIndices(order.recipe, this.trayItems)!;
            const names = needed.map(i => displayGoods(this.level, order.recipe[i]).name);
            this.trayMessage.string = '还差 ' + names.join('、');
        } else this.trayMessage.string = `可配 ${options.length} 单 · 看绿框补齐食材`;
    }

    private trayTip(text: string): void {
        if (this.trayMessage) {
            this.trayMessage.string = text;
            this.trayMessage.color = new Color(164, 63, 30);
            this.tipTime = 1;
        } else spawnFloatText(this.fxLayer, text, 0, -2, COLORS.textDark, 21);
    }

    // A departing customer must not strand an impossible partial tray.
    private reconcileTray(): void {
        if (!this.trayItems.length) return;
        let best: string[] = [];
        for (const c of this.customers) {
            if (!c.cat) continue;
            const keep: string[] = [];
            for (const item of this.trayItems) {
                if (this.remainingIndices(c.recipe, [...keep, item])) keep.push(item);
            }
            if (keep.length > best.length) best = keep;
        }
        this.trayItems = best;
    }

    private traySound(id: string): string {
        // Theme art can turn the same can into a tart, a sandwich or a soda.
        if (id === 'milk' || id === 'jam_jar') return 'tray_bottle';
        if (id === 'coffee_pot' || id === 'paw_cup') return 'tray_cup';
        if (id === 'fish_bag' || (this.cinemaService && id === 'pudding')) return 'tray_paper';
        if (id === 'pink_can' && this.cinemaService) return 'tray_bottle';
        if (id === 'pink_can' && !this.roseService && !this.musicService && !this.studioService) return 'tray_tin';
        if (id === 'tuna_can' && !this.studioService && !this.cinemaService) return 'tray_tin';
        return 'tray_plate';
    }

    private onPickIngredient(id: string): void {
        if (this.finished || this.waitingForAd) return;
        const proposed = [...this.trayItems, id];
        const matches = this.customers.filter(c => c.cat && this.remainingIndices(c.recipe, proposed));
        if (!matches.length) {
            AudioManager.instance.playSfx('sfx_btn', 0.6);
            if (this.trayVisualNode) {
                Tween.stopAllByTarget(this.trayVisualNode);
                tween(this.trayVisualNode).to(0.045, { position: new Vec3(-101, -12, 0) })
                    .to(0.065, { position: new Vec3(-92, -12, 0) })
                    .to(0.05, { position: new Vec3(-96, -12, 0) }).start();
            }
            this.trayTip(!this.customers.some(c => c.cat) ? '下一位客人马上到'
                : this.trayItems.length ? '这份不匹配 · 已保留盘中食材' : '订单里没有这份食材');
            return;
        }
        this.dismissGuide();
        this.tipTime = 0;
        this.trayItems = proposed;
        const exact = matches.filter(c => c.recipe.length === proposed.length)
            .sort((a, b) => a.patience - b.patience);
        // The last ingredient skips renderTray(true). Each accepted tap has
        // its own lift and landing, including the one that closes the order.
        AudioManager.instance.playSfx(this.traySound(id), exact.length ? 0.76 : 1);
        if (exact.length) this.serveCustomer(exact[0]);
        else this.renderTray(true);
    }

    private dismissGuide(): void {
        if (this.guideHandNode?.isValid) this.guideHandNode.destroy();
        this.guideHandNode = null;
    }

    private serveCustomer(slot: CustomerSlot, instant = false): void {
        if (this.finished || !slot.cat) return;
        const catName = slot.cat?.name || '猫咪';
        const servedRecipe = [...slot.recipe];
        const wasGolden = slot.isGolden;
        this.dismissGuide();
        if (!instant) this.trayItems = [];
        this.tipTime = 0;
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
                comboPairName = this.roseService && gp.b === 'jam_jar' ? '花蜜抹茶套餐' : gp.label;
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

        spawnSparkles(this.fxLayer, slot.x, slot.y + 85, wasGolden || this.feverTimeLeft > 0 ? 12 : 7, '#FFD452');
        const msg = wasGolden
            ? `黄金急单 · +${tip} 鱼干${propDropTxt}`
            : comboPairName
                ? `${comboPairName}！+${tip} 鱼干`
                : this.feverTimeLeft > 0
                    ? `狂欢上菜 x${this.combo}！+${tip} 鱼干`
                    : this.combo >= 2
                        ? `${catName} · 连击 ×${this.combo} (+${tip} 鱼干)`
                        : `${catName}的餐点送到啦 · +${tip} 鱼干`;
        // Keep long VIP tips inside the header, clear of neighboring orders.
        if (this.counterMessage) {
            this.counterMessage.string = msg;
            this.receiptTime = 1.3;
        } else {
            spawnFloatText(this.fxLayer, msg, slot.x, slot.y + 115, new Color(218, 96, 46, 255), wasGolden ? 23 : 21);
        }

        let serviceSound = this.combo >= 2 ? 'tray_streak' : 'tray_serve';
        if (this.feverTimeLeft <= 0) {
            this.feverEnergy = Math.min(100, this.feverEnergy + 34);
            this.updateFeverBar();
            if (this.feverEnergy >= 100 && this.servedCount < this.cfg.targetOrders) {
                this.feverTimeLeft = 8.0;
                serviceSound = 'tray_fever';
                spawnSparkles(this.fxLayer, 0, 340, 22, '#FFD452');
                if (!this.illustrated) {
                    spawnFloatText(this.fxLayer, '甜品狂欢！全员耐心冻结 + 每单+5 鱼干！', 0, 355, new Color(224, 88, 44, 255), 24);
                }
                this.updateFeverBar();
            }
        }

        // One counter bell per order, even when a golden order starts fever.
        AudioManager.instance.playMatchCombo(this.combo, 0.55);
        AudioManager.instance.playSfx(wasGolden ? 'tray_gold' : serviceSound);
        slot.cat = null;
        slot.recipe = [];
        slot.respawnDelay = 0.55;
        if (instant) this.reconcileTray();
        // The order is closed. Keep its receipt visible until the next guest arrives.
        if (slot.bubble && slot.portrait) {
            slot.patienceGfx.node.parent!.active = false;
            createLabel(slot.contentNode, '已送达', 21, COLORS.leafInk, 0, -139, true);
            for (const check of slot.checks) if (!check.active) this.tick(check);
            drawRoundedPanel(slot.bubble, 178, 118, 18, new Color(229, 248, 232), COLORS.leafInk, 4, false);
            tween(slot.bubble).to(0.13, { position: new Vec3(0, -47, 0), scale: new Vec3(0.94, 0.94, 1) })
                .to(0.16, { position: new Vec3(0, -56, 0), scale: Vec3.ONE }, { easing: 'quadOut' }).start();
            tween(slot.portrait).delay(0.1).to(0.09, { scale: new Vec3(1.06, 0.9, 1) })
                .to(0.17, { scale: Vec3.ONE }, { easing: 'backOut' }).start();
        }
        this.renderTray();
        this.updateProgressUI();

        if (this.servedCount >= this.cfg.targetOrders) {
            this.finished = true;
            for (const other of this.customers) {
                if (other === slot) continue;
                const opacity = other.cardNode.getComponent(UIOpacity) || other.cardNode.addComponent(UIOpacity);
                tween(opacity).to(0.2, { opacity: 145 }).start();
            }
            if (this.trayMessage) {
                this.trayMessage.string = `全部送达 · 本局小费 +${this.tipBonusFish} 鱼干`;
                this.trayMessage.color = COLORS.leafInk;
            }
            tween(this.root).delay(0.40).call(AudioManager.instance.delayedEffect('sfx_win'))
                .delay(0.45).call(() => this.cbs.onWin(this.tipBonusFish)).start();
        }
    }

    private useInstantServeProp(): void {
        if (this.finished || this.waitingForAd || Date.now() < this.instantReadyAt) return;
        const target = this.customers.filter(c => c.cat).sort((a, b) => a.patience - b.patience)[0];
        if (!target) return;
        this.instantReadyAt = Date.now() + 350;
        const props = SaveManager.instance.data.props;
        if (props.magnet > 0) {
            props.magnet--;
            SaveManager.instance.save();
            this.serveCustomer(target, true);
        } else {
            this.waitingForAd = true;
            this.cbs.onWatchAd('看广告，立即出餐', () => {
                if (!this.waitingForAd || this.finished) return;
                this.waitingForAd = false;
                this.instantReadyAt = Date.now() + 350;
                this.serveCustomer(target, true);
            }, () => { this.waitingForAd = false; });
        }
    }

    private updateProgressUI(): void {
        const count = SaveManager.instance.data.props.magnet;
        if (this.rushPropLabel) this.rushPropLabel.string = count > 0 ? String(count) : 'AD';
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
        this.guideHandNode = createGuideHand(this.fxLayer, bx, by, bx, by, this.illustrated ? '照着订单选食材' : '点选上方猫咪想要的食材，凑齐自动出餐！', this.illustrated ? -201 : undefined);
        pin(this.guideHandNode, -0.6);
    }
}
