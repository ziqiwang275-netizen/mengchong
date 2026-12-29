import { fmt, tr } from '../core/Language';
import { Color, Graphics, Label, Node, Tween, tween, UIOpacity, Vec3 } from 'cc';
import { AudioManager } from '../core/AudioManager';
import { REWARDED_ADS_ENABLED, CATS, LEVELS, getChapterTheme, openingBackdrop, stageArt, stageTemplateId, displayGoods } from '../core/GameConfig';
import { SaveManager } from '../core/SaveManager';
import { CatDef, LevelDef, OrderRushLevelConfig } from '../core/Types';
import {
    COLORS,
    pin, touchTarget, bindButtonPress,
    createCozyButton,
    createGuideHand,
    createLabel,
    createSpriteNode,
    createUINode,
    drawPaperPanel,
    createLevelHeading, createCatNote, createPropCount, drawHintPaper, drawToolTray, drawIngredientShelf,
    drawRoundedPanel,
    ensureUITransform,
    spawnFloatText,
    spawnSparkles,
} from '../ui/UIHelper';
import { GameplayCallbacks } from './ShelfSortGame';

const STATION_Y = -177;
const STATION_PIN = -0.27;
const ITEM_Y = 16;
const TRAY_X = -144;

// Guide and buttons share the same shelf coordinates on all screen sizes.
function ingredientPosition(index: number) {
    return { x: (index % 3 - 1) * 208, y: 94 - Math.floor(index / 3) * 188 };
}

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
    guestName?: Label;
    checks: { indices: number[]; tick: Node; quantity?: Label }[];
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
    private readonly ingredientHints = new Map<string, Node>();
    private trayVisualNode: Node | null = null;
    private guideHandNode: Node | null = null;

    private servedCount = 0;

    public get hasProgress(): boolean {
        return this.servedCount > 0 || this.trayItems.length > 0;
    }

    public resumeAfterPause(elapsedMs: number): void {
        if (this.lastServeTime) this.lastServeTime += elapsedMs;
        if (this.instantReadyAt) this.instantReadyAt += elapsedMs;
    }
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
        if (this.level.isDailyChallenge) return this.cfg.themeLabel;
        if (this.observatoryService) return '观星阁楼 · 银河夜茶会';
        if (this.cinemaService) return '星空影院 · 首映夜零食吧';
        if (this.studioService) return '奶油画室 · 画展开幕茶歇';
        if (this.musicService) return '音乐琴房 · 午后独奏茶会';
        if (this.libraryService) return '魔法书屋 · 夜读咖啡吧';
        if (this.roseService) return '鲜花暖房 · 玫瑰茶室';
        if (this.level.id > LEVELS.length) {
            if (this.teaService) return '温泉屋 · 樱花茶席';
            if (this.fairService) return '游乐花园 · 派对餐车';
            return stageTemplateId(this.level) === 17 ? '猫咖馆 · 午后甜品台' : '烘焙坊 · 焦糖甜品台';
        }
        return this.illustrated ? this.cfg.themeLabel.split(' · ')[0] : this.cfg.themeLabel;
    }

    private get feverTip(): string {
        return '连续出餐，蓄满暂停耐心消耗';
    }

    private feverLabel: Label | null = null;
    private counterMessage: Label | null = null;
    private receiptTime = 0;
    private rushOpacity: UIOpacity | null = null;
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
        this.refreshClock();
        this.feverTimeLeft = 8.0;
        for (const c of this.customers) {
            if (c.cat) {
                c.patience = c.maxPatience;
                this.drawPatienceBar(c);
            }
        }
        this.updateFeverBar();
        spawnSparkles(this.fxLayer, 0, 220, 22, '#FFD452');
        spawnFloatText(this.fxLayer, '保住连胜 · 加时 35 秒，耐心回满并暂停', 0, 320, new Color(218, 92, 46, 255), 23);
    }

    public update(dt: number): void {
        if (this.finished || this.waitingForAd) return;
        if (this.tipTime > 0 && (this.tipTime -= dt) <= 0) this.updateTrayMessage();

        if (this.counterMessage && this.receiptTime > 0 && (this.receiptTime -= dt) <= 0) {
            this.counterMessage.string = tr(this.counterTitle);
        }

        // Global level timer
        this.timeLeft = Math.max(0, this.timeLeft - dt);
        this.refreshClock();
        if (this.timeLeft === 0) {
            this.finished = true;
            this.cbs.onLose(fmt`还差 ${this.cfg.targetOrders - this.servedCount} 单就能打烊啦！`);
            return;
        }
        // A slow frame can span the end of fever. Charge only its unprotected part.
        const patienceDelta = Math.max(0, dt - this.feverTimeLeft);
        if (this.feverTimeLeft > 0) {
            this.feverTimeLeft -= dt;
            if (this.feverTimeLeft <= 0) {
                this.feverTimeLeft = 0;
                this.feverEnergy = 0;
                if (this.feverLabel) this.feverLabel.string = tr(this.feverTip);
            } else {
                this.feverEnergy = (this.feverTimeLeft / 8.0) * 100;
                if (this.feverLabel) this.feverLabel.string = fmt`耐心暂停 ${Math.ceil(this.feverTimeLeft)} 秒 · 每单 +5 鱼干`;
            }
            this.updateFeverBar();
        }

        let leftName = '';
        let arrived = false;
        for (const c of this.customers) {
            if (!c.cat) {
                if (c.respawnDelay > 0) {
                    c.respawnDelay -= dt;
                    if (c.respawnDelay <= 0) {
                        this.spawnCustomer(c);
                        arrived = true;
                    }
                }
                continue;
            }
            if (patienceDelta > 0) {
                c.patience -= patienceDelta;
                if (c.patience <= 0) {
                    leftName = c.cat.name;
                    c.cat = null;
                    c.recipe = [];
                    c.respawnDelay = 0.7;
                    this.combo = 0;
                    this.renderCustomerSlot(c);
                    if (c.index === 0) this.dismissGuide();
                    continue;
                }
            }
            this.drawPatienceBar(c);
        }
        // Reconcile once against the final set of guests, even if several left together.
        if (leftName) this.reconcileTray();
        if (arrived && this.trayItems.length) {
            const ready = this.exactOrder(this.customers, this.trayItems);
            if (ready) return this.serveCustomer(ready);
        }
        if (leftName) {
            this.renderTray();
            this.trayTip(fmt`${leftName}已离开 · 请查看当前订单`);
        } else if (arrived) this.refreshOrderMatches();
    }

    private refreshClock(): void {
        const sec = Math.ceil(this.timeLeft);
        if (!this.timerLabel || this.displayedSecond === sec) return;
        this.displayedSecond = sec;
        this.timerLabel.string = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
        this.timerLabel.color = sec <= 12 ? new Color(224, 72, 72, 255) : COLORS.textDark;
    }

    private buildHUD(): void {
        const header = createLevelHeading(this.hudLayer, this.level.title, () => {
            if (!this.finished) this.cbs.onBackHome();
        }, 'timer');
        this.progressLabel = header.progress;
        this.timerLabel = header.timer;
        this.refreshClock();

        const note = createUINode('FeverCard', this.hudLayer);
        note.setPosition(0, 428, 0);
        pin(note, 0.24);
        drawHintPaper(note, 640, 102);
        const bell = this.observatoryService ? 'textures/a6/observatory/paw_cup'
            : this.cinemaService ? 'textures/a6/cinema/yarn_ball'
            : this.studioService ? 'textures/a6/studio/gift_box'
            : this.musicService ? 'textures/a6/music/clef' : this.libraryService ? 'textures/a6/library/bell'
            : this.roseService ? 'textures/a6/coffee_pot' : this.fairService ? 'textures/a5/ding'
            : this.teaService ? 'textures/a5/chime' : 'textures/a2/bell';
        createSpriteNode(note, bell, 62, 62, -251, 0);
        this.counterMessage = createLabel(note, this.counterTitle, 27, COLORS.textDark, 30, 18, true, 474);
        this.feverLabel = createLabel(note, this.feverTip, 22, COLORS.textMuted, -60, -17, false, 302);
        const track = createUINode('FeverBg', note);
        track.setPosition(184, -17, 0);
        drawRoundedPanel(track, 164, 12, 6, COLORS.wood, COLORS.seam, 1, false);
        this.feverFillGfx = createUINode('FeverFill', track).addComponent(Graphics);
        this.updateFeverBar();
    }

    private buildCustomerCounter(): void {
        // Keep the themed accents at the corners, clear of the portrait.
        const trim = this.observatoryService ? ['a6/observatory/yarn_ball', 'a6/observatory/bell']
            : this.cinemaService ? ['a6/cinema/book', 'a6/cinema/bell']
            : this.studioService ? ['a6/studio/gift_box', 'a6/studio/yarn_ball']
            : this.musicService ? ['a6/music/clef', 'a6/music/book']
            : this.libraryService ? ['a6/library/book', 'a6/library/quill']
            : this.roseService ? ['a6/rose', 'a6/rose'] : [];
        const xs = [-224, 0, 224];
        for (let i = 0; i < 3; i++) {
            const card = createUINode('CustCard_' + i, this.boardLayer);
            card.setPosition(xs[i], 200, 0);
            if (this.teaService) createSpriteNode(card, 'textures/a5/sakura', 208, 312, 0, 2);
            trim.forEach((path, side) => {
                const decor = createSpriteNode(card, 'textures/' + path, 33, 33, side ? 77 : -77, 94);
                if (this.roseService) decor.angle = side ? -24 : 24;
            });
            const content = createUINode('Content', card);
            const pBarBg = createUINode('PatienceBg', card);
            pBarBg.setPosition(0, -128, 0);
            drawRoundedPanel(pBarBg, 168, 16, 6, COLORS.woodSlot, null, 0, false);
            const pFill = createUINode('PatienceFill', pBarBg);
            const patienceGfx = pFill.addComponent(Graphics);

            const slot: CustomerSlot = {
                index: i,
                x: xs[i],
                y: card.position.y,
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
        const { note } = createCatNote(this.boardLayer, 'TrayNote', true);
        note.setPosition(0, -427, 0);
        pin(note, -0.56);
        this.trayMessage = createLabel(note, '', 26, COLORS.textDark, 60, 0, true, 494);

        const trayPanel = createUINode('AssemblyPanel', this.boardLayer);
        trayPanel.setPosition(0, -555, 0);
        pin(trayPanel, -0.85);
        drawToolTray(trayPanel, 148);
        this.trayVisualNode = createUINode('TraySlots', trayPanel);
        this.trayVisualNode.setPosition(TRAY_X, 0, 0);

        createCozyButton(trayPanel, '清空', 106, 72, COLORS.cream, () => {
            if (this.finished || this.waitingForAd || this.trayItems.length === 0) return;
            this.tipTime = 0;
            this.trayItems = [];
            AudioManager.instance.playSfx('sfx_pickup', 0.7);
            this.renderTray();
        }, 100, 0, 25, COLORS.textDark, false, 86);

        const rushBtn = createCozyButton(trayPanel, '速送', 132, 78, COLORS.gold,
            () => this.useInstantServeProp(), 238, 0, 27, COLORS.textDark, false, 86);
        this.rushOpacity = rushBtn.addComponent(UIOpacity);
        this.rushPropLabel = createPropCount(rushBtn, 54, 34);
    }

    private buildIngredientStation(): void {
        const station = createUINode('IngredientStation', this.boardLayer);
        station.setPosition(0, STATION_Y, 0);
        pin(station, STATION_PIN);
        for (const row of [0, 1]) {
            drawIngredientShelf(station, ingredientPosition(row * 3).y);
        }

        this.cfg.ingredientIds.slice(0, 6).forEach((id, idx) => {
            const def = displayGoods(this.level, id);
            if (!def) return;
            const { x, y } = ingredientPosition(idx);
            const btn = createUINode('IngBtn_' + id, station);
            btn.setPosition(x, y, 0);
            touchTarget(btn, 196, 168);
            // Reuse one marker per ingredient; the original button remains the only touch target.
            const hint = createUINode('Needed', btn);
            hint.setPosition(0, ITEM_Y, 0);
            drawRoundedPanel(hint, 154, 106, 30, new Color(230, 251, 221, 216), COLORS.leafInk, 4, false);
            const plus = createUINode('Plus', hint);
            plus.setPosition(67, 38, 0);
            drawRoundedPanel(plus, 38, 38, 19, COLORS.leafInk, COLORS.cream, 2, false);
            createLabel(plus, '+', 31, COLORS.white, 0, 2, true);
            hint.active = false;
            this.ingredientHints.set(id, hint);
            const shade = createUINode('Shadow', btn).addComponent(Graphics);
            shade.fillColor = COLORS.shadow;
            shade.ellipse(0, -31, 50, 7);
            shade.fill();
            createSpriteNode(btn, def.texture, 98, 98, 0, ITEM_Y);
            const tag = createUINode('MenuTag', btn);
            tag.setPosition(0, -60, 0);
            drawHintPaper(tag, 190, 54);
            createLabel(tag, def.name, 26, COLORS.textDark, 0, 0, true, 176).enableWrapText = false;

            bindButtonPress(btn, () => this.onPickIngredient(id), false);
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
        slot.guestName = undefined;
        slot.bubble = undefined;
        slot.portrait = undefined;
        slot.patienceGfx.node.parent!.active = !!slot.cat;
        slot.patienceGfx.clear();
        slot.patiencePaint = undefined;

        if (slot.cat && slot.isGolden) {
            drawRoundedPanel(slot.cardNode, 208, 308, 24,
                new Color(255, 244, 204), new Color(233, 153, 44), 5, true);
        } else {
            drawPaperPanel(slot.cardNode, 208, 308, 24);
        }

        if (!slot.cat) {
            createLabel(slot.contentNode, '下一位客人\n马上就到', 22, COLORS.textMuted, 0, 0, true);
            return;
        }

        // Reserve the ribbon position for the urgent order bonus.
        if (slot.isGolden) {
            const vipTag = createUINode('VipTag', slot.contentNode);
            vipTag.setPosition(0, 150, 0);
            drawRoundedPanel(vipTag, 180, 44, 21, COLORS.gold, COLORS.binding, 2, false);
            createLabel(vipTag, '急单', 23, COLORS.textDark, -52, 0);
            createSpriteNode(vipTag, 'textures/shopHome/fish', 40, 34, -1, 0);
            createLabel(vipTag, '+15', 24, COLORS.textDark, 49, 0);
        } else if (!this.teaService) {
            createSpriteNode(slot.contentNode, 'textures/a2/bow', 54, 54, 0, 150);
        }

        slot.portrait = createSpriteNode(slot.contentNode, slot.cat.texture, 96, 96, 0, 72);
        slot.guestName = createLabel(slot.contentNode, slot.cat.name, 24, COLORS.textMuted, 0, 6, true, 178);

        const bubble = createUINode('OrderBubble', slot.contentNode);
        bubble.setPosition(0, -63, 0);
        this.paintRecipe(bubble, false);

        slot.bubble = bubble;
        // Group only the painted order. The tray still consumes individual recipe indices.
        const groups = new Map<string, number[]>();
        slot.recipe.forEach((id, i) => {
            if (!groups.has(id)) groups.set(id, []);
            groups.get(id)!.push(i);
        });
        const spacing = groups.size === 3 ? 59 : 86;
        const size = groups.size === 3 ? 56 : 74;
        let x = -(groups.size - 1) * spacing / 2;
        for (const [id, indices] of groups) {
            const repeated = indices.length > 1;
            const ix = x + (groups.size === 1 ? -21 : 0);
            createSpriteNode(bubble, displayGoods(this.level, id).texture, size, size, ix, repeated ? 5 : 1);
            const tick = createUINode('Check', bubble);
            const bx = groups.size === 1 ? 40 : ix + size * 0.22;
            const by = groups.size === 1 ? 0 : -24;
            tick.setPosition(bx, by, 0);
            drawRoundedPanel(tick, 32, 32, 14, new Color(29, 131, 97), COLORS.cream, 2, false);
            createLabel(tick, '✓', 23, COLORS.white);
            tick.active = false;
            let quantity: Label | undefined;
            if (repeated) {
                const badge = createUINode('Quantity', bubble);
                badge.setPosition(bx, by, 0);
                drawRoundedPanel(badge, 54, 32, 14, COLORS.cream, COLORS.seam, 2, false);
                quantity = createLabel(badge, '×' + indices.length, 23, COLORS.textDark);
            }
            slot.checks.push({ indices, tick, quantity });
            x += spacing;
        }

        this.drawPatienceBar(slot);
    }

    private paintRecipe(bubble: Node, matched: boolean): void {
        drawRoundedPanel(bubble, 188, 92, 19,
            matched ? new Color(229, 248, 232) : new Color(255, 235, 202),
            matched ? COLORS.leafInk : COLORS.seam, matched ? 4 : 2, false);
    }

    private drawPatienceBar(slot: CustomerSlot): void {
        const pct = slot.cat ? Math.max(0, Math.min(1, slot.patience / slot.maxPatience)) : 0;
        const w = pct <= 0.01 ? 0 : Math.max(10, Math.round(160 * pct));
        const tone = this.feverTimeLeft > 0 ? 3 : pct < 0.30 ? 2 : pct < 0.58 ? 1 : 0;
        if (slot.cat && slot.guestName) {
            const title = tone === 2 ? slot.cat.name + ' · ' + Math.ceil(slot.patience) + '秒' : slot.cat.name;
            if (slot.guestName.string !== tr(title)) {
                slot.guestName.string = tr(title);
                slot.guestName.color = tone === 2 ? COLORS.cranberry : COLORS.textMuted;
            }
        }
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
            const slotBg = createUINode(`TraySlot_${i}`, this.trayVisualNode);
            slotBg.setPosition((i - 1) * 112, 0, 0);
            touchTarget(slotBg, 100, 88);
            if (this.teaService) {
                createSpriteNode(slotBg, 'textures/a5/lacquer', 100, 86);
            } else {
                createSpriteNode(slotBg, 'textures/a5/saucer', 102, 76, 0, -6);
                const plate = createUINode('Porcelain', slotBg).addComponent(Graphics);
                plate.fillColor = COLORS.cream;
                plate.ellipse(0, -5, 41, 28);
                plate.fill();
                if (!this.trayItems[i]) {
                    const stamp = createSpriteNode(slotBg, 'textures/ui/cat_paw_overlay', 34, 34, 0, -5);
                    stamp.addComponent(UIOpacity).opacity = 78;
                }
            }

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
                xTag.setPosition(35, 28, 0);
                drawRoundedPanel(xTag, 29, 29, 14, COLORS.cranberry, COLORS.cream, 2, false);
                createLabel(xTag, '×', 23, COLORS.white, 0, 0, true);

                const slotIdx = i;
                bindButtonPress(slotBg, () => {
                    if (this.finished || this.waitingForAd || slotBg.parent !== this.trayVisualNode) return;
                    this.tipTime = 0;
                    if (slotIdx < this.trayItems.length) {
                        this.trayItems.splice(slotIdx, 1);
                        AudioManager.instance.playSfx('sfx_pickup', 0.7);
                        this.renderTray();
                    }
                }, false);
            }
        }

        this.refreshOrderMatches();
    }

    private neededIngredients(): Set<string> {
        const needed = new Set<string>();
        if (!this.trayItems.length || this.servedCount >= this.cfg.targetOrders) return needed;
        for (const c of this.customers) {
            if (!c.cat) continue;
            const remaining = this.remainingIndices(c.recipe, this.trayItems);
            if (remaining) for (const i of remaining) needed.add(c.recipe[i]);
        }
        return needed;
    }

    private refreshOrderMatches(): void {
        const needed = this.neededIngredients();
        this.ingredientHints.forEach((hint, id) => { hint.active = needed.has(id); });
        // Only fully compatible orders get ticks. Two identical items consume two entries.
        for (const c of this.customers) {
            if (!c.cat || !c.bubble) continue;
            const remaining = this.remainingIndices(c.recipe, this.trayItems);
            const candidate = this.trayItems.length > 0 && remaining !== null;
            this.updateOrderMarks(c, candidate ? remaining : null);
            this.paintRecipe(c.bubble, candidate);
        }
        if (this.tipTime <= 0) this.updateTrayMessage();
    }

    private updateOrderMarks(slot: CustomerSlot, remaining: number[] | null): void {
        for (const { indices, tick, quantity } of slot.checks) {
            const total = indices.length;
            const filled = remaining ? indices.filter(i => !remaining.includes(i)).length : 0;
            if (quantity) {
                quantity.node.parent!.active = filled < total;
                quantity.string = filled ? filled + '/' + total : '×' + total;
                quantity.color = filled ? COLORS.leafInk : COLORS.textDark;
            }
            if (filled === total && !tick.active) this.tick(tick);
            tick.active = filled === total;
        }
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
        if (!options.length) this.trayMessage.string = tr('下一位客人马上到');
        else if (!this.trayItems.length) this.trayMessage.string = tr('点食材装盘，配齐自动出餐');
        else if (options.length === 1) {
            const order = options[0];
            const needed = this.remainingIndices(order.recipe, this.trayItems)!;
            const names = needed.map(i => displayGoods(this.level, order.recipe[i]).name);
            const items = names.length === 2 && names[0] === names[1] ? names[0] + ' ×2' : names.join('、');
            this.trayMessage.string = fmt`${order.cat!.name}还差 ${items}`;
        } else this.trayMessage.string = fmt`可配 ${options.length} 单 · 点带加号的食材`;
    }

    private trayTip(text: string): void {
        if (this.trayMessage) {
            this.trayMessage.string = tr(text);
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

    private exactOrder(customers: CustomerSlot[], tray: string[]): CustomerSlot | undefined {
        return customers.filter(c => c.cat && c.recipe.length === tray.length
            && this.remainingIndices(c.recipe, tray)).sort((a, b) => a.patience - b.patience)[0];
    }

    private onPickIngredient(id: string): void {
        if (this.finished || this.waitingForAd) return;
        const proposed = [...this.trayItems, id];
        const exact = this.exactOrder(this.customers, proposed);
        if (!exact && !this.customers.some(c => c.cat && this.remainingIndices(c.recipe, proposed))) {
            AudioManager.instance.playSfx('sfx_btn', 0.6);
            if (this.trayVisualNode) {
                Tween.stopAllByTarget(this.trayVisualNode);
                tween(this.trayVisualNode).to(0.045, { position: new Vec3(TRAY_X - 5, 0, 0) })
                    .to(0.065, { position: new Vec3(TRAY_X + 4, 0, 0) })
                    .to(0.05, { position: new Vec3(TRAY_X, 0, 0) }).start();
            }
            this.trayTip(!this.customers.some(c => c.cat) ? '下一位客人马上到'
                : this.trayItems.length ? '已保留盘中食材，试试加号' : '订单里没有这份食材');
            return;
        }
        this.dismissGuide();
        this.tipTime = 0;
        this.trayItems = proposed;
        // The last ingredient skips renderTray(true). Each accepted tap has
        // its own lift and landing, including the one that closes the order.
        AudioManager.instance.playSfx(this.traySound(id), exact ? 0.76 : 1);
        if (exact) this.serveCustomer(exact);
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
                if (this.level.id > LEVELS.length) {
                    if (this.cinemaService && gp.a === 'tuna_can') comboPairName = '三明治汽水套餐';
                    if (this.studioService && gp.a === 'tuna_can') comboPairName = '画室双拼甜点';
                }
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
            propDropTxt = ` · ${propNames[drop]} ×1`;
        }
        // One write includes the instant-serve cost, any golden drop and both task counters.
        SaveManager.instance.recordRushOrderServed(1);

        spawnSparkles(this.fxLayer, slot.x, slot.y + 85, wasGolden || this.feverTimeLeft > 0 ? 12 : 7, '#FFD452');
        const msg = wasGolden
            ? fmt`黄金急单 · +${tip} 鱼干${propDropTxt}`
            : comboPairName
                ? fmt`${comboPairName}！+${tip} 鱼干`
                : this.feverTimeLeft > 0
                    ? fmt`狂欢上菜 x${this.combo}！+${tip} 鱼干`
                    : this.combo >= 2
                        ? fmt`${catName} · 连击 ×${this.combo} (+${tip} 鱼干)`
                        : fmt`${catName}已收到 · 鱼干 +${tip}`;
        // Keep long VIP tips inside the header, clear of neighboring orders.
        if (this.counterMessage) {
            this.counterMessage.string = tr(msg);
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
                    spawnFloatText(this.fxLayer, '狂欢！耐心暂停 · 每单 +5 鱼干', 0, 355, new Color(224, 88, 44, 255), 24);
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
            createLabel(slot.contentNode, '已送达', 22, COLORS.leafInk, 0, -129, true);
            if (slot.guestName) {
                slot.guestName.string = tr(catName);
                slot.guestName.color = COLORS.textMuted;
            }
            this.updateOrderMarks(slot, []);
            this.paintRecipe(slot.bubble, true);
            tween(slot.bubble).to(0.13, { position: new Vec3(0, -57, 0), scale: new Vec3(0.94, 0.94, 1) })
                .to(0.16, { position: new Vec3(0, -63, 0), scale: Vec3.ONE }, { easing: 'quadOut' }).start();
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
                this.trayMessage.string = fmt`全部送达 · 本局小费 +${this.tipBonusFish} 鱼干`;
                this.trayMessage.color = COLORS.leafInk;
            }
            tween(this.root).delay(0.40).call(AudioManager.instance.delayedEffect('sfx_win')).start();
            this.cbs.onWin(this.tipBonusFish, undefined, 0.85);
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
            this.serveCustomer(target, true);
        } else if (!REWARDED_ADS_ENABLED) {
            this.trayTip('速送已用完，按订单配餐吧');
        } else {
            this.waitingForAd = true;
            let settled = false;
            this.cbs.onWatchAd('看广告，立即出餐', () => {
                if (settled || this.finished) return;
                settled = true;
                this.waitingForAd = false;
                this.instantReadyAt = Date.now() + 350;
                this.serveCustomer(target, true);
            }, () => {
                if (settled) return;
                settled = true;
                this.waitingForAd = false;
                if (!this.finished) this.trayTip('已取消，保留当前餐盘');
            });
        }
    }

    private updateProgressUI(): void {
        const count = SaveManager.instance.data.props.magnet;
        if (this.rushPropLabel) this.rushPropLabel.string = count > 0 ? String(count) : REWARDED_ADS_ENABLED ? '广告' : '0';
        if (this.rushOpacity) this.rushOpacity.opacity = count <= 0 && !REWARDED_ADS_ENABLED ? 162 : 255;
        if (this.progressLabel) {
            this.progressLabel.string = fmt`已出餐 ${this.servedCount} / ${this.cfg.targetOrders} 单`;
        }
    }

    private updateFeverBar(): void {
        if (!this.feverFillGfx) return;
        this.feverFillGfx.clear();
        const pct = Math.max(0, Math.min(1, this.feverEnergy / 100));
        if (pct <= 0.01) return;
        const fillW = Math.max(12, 164 * pct);
        this.feverFillGfx.fillColor = this.feverTimeLeft > 0 ? new Color(255, 138, 92, 255) : COLORS.gold;
        this.feverFillGfx.roundRect(-82, -6, fillW, 12, 6);
        this.feverFillGfx.fill();
    }

    private spawnFirstGuideHand(): void {
        const firstCust = this.customers[0];
        if (!firstCust || firstCust.recipe.length === 0) return;
        const ingId = firstCust.recipe[0];
        const idx = this.cfg.ingredientIds.indexOf(ingId);
        if (idx < 0) return;
        const { x, y } = ingredientPosition(idx);
        const iconY = STATION_Y + y + ITEM_Y;
        if (this.trayMessage && this.level.id === 6 && !SaveManager.instance.data.completedLevels.includes(6)) {
            this.trayMessage.string = fmt`试试先点${displayGoods(this.level, ingId).name}，配齐自动出餐`;
        }
        this.guideHandNode = createGuideHand(this.fxLayer, x, iconY, x, iconY);
        pin(this.guideHandNode, STATION_PIN);
    }
}
