import { _decorator, BlockInputEvents, Camera, director, Game, game, Color, Component, Graphics, Label, Layers, Node, ResolutionPolicy, screen, Tween, tween, UIOpacity, Vec3, view } from 'cc';
import { readLayout } from './ui/MobileLayout';
import { AssetManager } from './core/AssetManager';
import { AudioManager } from './core/AudioManager';
import { CATS, FURNITURE_LIST, getDailyChallengeLevel, getLevelConfig, getSpaCat, openingBackdrop, stageArt, PARTY_CAT_ID, PARTY_LEVEL } from './core/GameConfig';
import { SaveManager } from './core/SaveManager';
import { LevelDef } from './core/Types';
import { AsmrBonusGame } from './gameplay/AsmrBonusGame';
import { BistroRushGame } from './gameplay/BistroRushGame';
import { PackingGame } from './gameplay/PackingGame';
import { GameplayCallbacks, ShelfSortGame } from './gameplay/ShelfSortGame';
import { HomeLocation, ShopHomeView } from './ui/ShopHomeView';
import { renovationHint, residentHint } from './ui/RenovationGoal';
import { showFirstParty } from './ui/CakeParty';
import {
    applyLayout, showPopup, retirePopup,
    cancelButtonPress,
    COLORS,
    createCozyButton,
    createLabel,
    createSpriteNode,
    createUINode,
    drawRoundedPanel,
    drawPaperPanel,
    ensureUITransform,
    onLayout,
    setLayerRecursive,
    spawnFloatText,
    spawnSparkles,
    UI_LAYER,
} from './ui/UIHelper';

const { ccclass } = _decorator;

interface ActiveGameInstance {
    cancelGesture?: () => void;
    destroy: () => void;
    update: (dt: number) => void;
    revive?: () => void;
}

@ccclass('GameApp')
export class GameApp extends Component {
    private page: Node;
    private transition: {
        previous: Node; owner: ShopHomeView | ActiveGameInstance;
        shield: Node; fade: UIOpacity; waiting: number; progress: number;
    } | null = null;
    private contentRoot: Node | null = null;
    private popupRoot: Node | null = null;

    private homeView: ShopHomeView | null = null;
    private returnLocation?: HomeLocation;
    private activeGame: ActiveGameInstance | null = null;
    private session: GameplayCallbacks | null = null;

    protected start(): void {
        screen.on('window-resize', this.refreshLayout, this);
        game.on(Game.EVENT_SHOW, this.refreshLayout, this);
        game.on(Game.EVENT_HIDE, this.cancelGesture, this);
        game.on(Game.EVENT_HIDE, this.hideAudio, this);
        game.on(Game.EVENT_SHOW, this.resumeAudio, this);

        // Give web outer viewport a warm cream backdrop instead of black pillarboxes
        if (typeof document !== 'undefined' && document.body) {
            document.body.style.backgroundColor = '#F3E3CF';
        }


        // Ensure UI camera renders both UI_2D and DEFAULT layers
        const cam = this.node.getComponentInChildren(Camera);
        if (cam) {
            cam.visibility = Layers.BitMask.UI_2D | Layers.BitMask.UI_3D | Layers.BitMask.DEFAULT;
        }

        this.createPage();
        this.refreshLayout();
        AudioManager.instance.init(this.node);

        // Unlock web audio on first pointer interaction
        this.node.once(Node.EventType.TOUCH_START, () => {
            AudioManager.instance.onFirstTouch();
        }, this, true);

        this.showHome();

        // Check offline cat shop earnings
        const offlineFish = SaveManager.instance.claimOfflineEarnings();
        if (offlineFish > 0) {
            this.showOfflineRewardPopup(offlineFish);
        }
    }

    protected onDestroy(): void {
        cancelButtonPress();
        screen.off('window-resize', this.refreshLayout, this);
        game.off(Game.EVENT_SHOW, this.refreshLayout, this);
        game.off(Game.EVENT_HIDE, this.cancelGesture, this);
        game.off(Game.EVENT_HIDE, this.hideAudio, this);
        game.off(Game.EVENT_SHOW, this.resumeAudio, this);
        AudioManager.instance.dispose();
    }

    private hideAudio(): void {
        AudioManager.instance.setHidden(true);
    }

    private resumeAudio(): void {
        AudioManager.instance.setHidden(false);
    }

    private cancelGesture(): void {
        cancelButtonPress();
        this.homeView?.cancelGesture();
        this.activeGame?.cancelGesture?.();
    }

    private refreshLayout(): void {
        this.cancelGesture();
        if (!this.page) return;
        const size = screen.windowSize;
        if (!size.width || !size.height) return;
        // The viewport can change while the engine is loading, before its
        // resize listener is attached. Sync the render surface in device pixels.
        const root = director.root;
        const surface = root?.mainWindow;
        if (surface && (surface.width !== size.width || surface.height !== size.height)) {
            root.resize(size.width, size.height);
        }
        const ratio = screen.devicePixelRatio || 1;
        const m = readLayout(size.width / ratio, size.height / ratio);
        view.setDesignResolutionSize(m.width, m.height, ResolutionPolicy.SHOW_ALL);
        const roots = this.transition ? [this.transition.previous, this.page, this.transition.shield] : [this.page];
        for (const root of roots) {
            root.setPosition(m.dx, m.dy, 0);
            applyLayout(root, m);
        }
    }

    protected update(dt: number): void {
        if (this.transition) {
            this.advanceTransition(dt);
            return;
        }
        if (this.homeView) {
            this.homeView.update(dt, !!this.popupRoot?.children.length);
        }
        if (this.activeGame) {
            this.activeGame.update(dt);
        }
    }

    private ensureAllLayers(): void {
        if (this.contentRoot) setLayerRecursive(this.contentRoot, UI_LAYER);
        if (this.popupRoot) setLayerRecursive(this.popupRoot, UI_LAYER);
    }

    private createPage(): void {
        this.page = createUINode('Page', this.node);
        ensureUITransform(this.page, 720, 1280);
        this.contentRoot = createUINode('ContentRoot', this.page);
        this.popupRoot = createUINode('PopupRoot', this.page);
        ensureUITransform(this.contentRoot, 720, 1280);
        ensureUITransform(this.popupRoot, 720, 1280);
    }

    private beginView(): void {
        this.cancelGesture();
        this.session = null;
        this.homeView?.stopPendingReactions();
        AudioManager.instance.clearEffects('view');
        AssetManager.beginView();
        const owner = this.homeView || this.activeGame;
        if (!owner) return;
        // A delayed hint or opening boost on the old board must not spend props
        // or record matches after the player has left it.
        if (this.activeGame) this.contentRoot!.walk(node => Tween.stopAllByTarget(node));
        this.homeView = this.activeGame = null;
        const previous = this.page;
        // The shield gets fresh taps. A finger already down still belongs to its old target.
        const stop = (e: { propagationStopped: boolean }) => { e.propagationStopped = true; };
        previous.on(Node.EventType.TOUCH_END, stop, this, true);
        previous.on(Node.EventType.TOUCH_MOVE, stop, this, true);
        this.createPage();
        this.page.setPosition(previous.position);
        this.page.active = false;
        const fade = this.page.addComponent(UIOpacity);
        fade.opacity = 0;
        const shield = createUINode('TransitionShield', this.node);
        shield.setPosition(previous.position);
        onLayout(shield, m => ensureUITransform(shield, m.fullW, m.fullH));
        shield.addComponent(BlockInputEvents);
        this.transition = { previous, owner, shield, fade, waiting: 0, progress: 0 };
    }

    private advanceTransition(dt: number): void {
        const t = this.transition!;
        // Only wait for the incoming view. A missing resource must never lock navigation.
        if (!this.page.active) {
            t.waiting += dt;
            if (!AssetManager.viewReady && t.waiting < 1.5) {
                if (t.waiting > 0.35 && !t.shield.children.length) {
                    const note = createUINode('Loading', t.shield);
                    drawRoundedPanel(note, 250, 68, 32, COLORS.cream, COLORS.binding, 2);
                    createLabel(note, this.homeView ? '正在回庄园…' : '正在准备关卡…', 25, COLORS.textDark);
                }
                return;
            }
            t.shield.destroyAllChildren();
            this.page.active = true;
        }
        t.progress = Math.min(1, t.progress + Math.min(dt, 0.05) / 0.16);
        t.fade.opacity = Math.round(255 * t.progress * (2 - t.progress));
        if (t.progress < 1) return;
        t.previous.active = t.shield.active = false;
        t.owner.destroy();
        t.previous.destroy();
        t.shield.destroy();
        this.transition = null;
    }

    public showHome(welcomeCatId?: string): void {
        if (this.transition) return;
        this.beginView();
        AudioManager.instance.setBgmTrack(welcomeCatId ? 'welcome' : 'cozy');
        this.homeView = new ShopHomeView(this.contentRoot!, {
            onPlayLevel: (levelId: number) => this.startLevel(levelId),
            onPlayDailyChallenge: () => this.startLevelDef(getDailyChallengeLevel()),
            onWatchAd: (desc, onReward) => this.showSimulatedAdModal(desc, onReward),
        }, welcomeCatId || SaveManager.instance.needsFirstRug ? undefined : this.returnLocation);
        if (welcomeCatId) this.homeView.welcomeCat(welcomeCatId);
        this.ensureAllLayers();
    }

    public startLevel(levelId: number): void {
        this.startLevelDef(getLevelConfig(levelId));
    }

    public startLevelDef(level: LevelDef): void {
        if (this.transition) return;
        if (this.homeView) this.returnLocation = this.homeView.location;
        // Leaving a pending invitation to play is an explicit skip. Closing the shop is not.
        SaveManager.instance.skipFirstRug();
        this.beginView();
        let won = false;
        const cbs: GameplayCallbacks = {
            onWin: (bonusFish: number, adoptedCatId?: string) => {
                if (won || this.session !== cbs) return;
                won = true;
                this.showWinPopup(level, bonusFish, adoptedCatId);
                this.ensureAllLayers();
            },
            onLose: (reason: string) => {
                if (won || this.session !== cbs) return;
                this.showLosePopup(level, reason);
                this.ensureAllLayers();
            },
            onBackHome: () => {
                if (!won && this.session === cbs) this.showHome();
            },
            onWatchAd: (desc, onReward, onCancel) => {
                if (won || this.session !== cbs) return;
                this.showSimulatedAdModal(desc, onReward, onCancel);
                this.ensureAllLayers();
            },
        };

        this.session = cbs;
        if (level.mode === 'shelf') {
            AudioManager.instance.setBgmTrack(level.isDailyChallenge ? 'rush' : 'tidy');
            this.activeGame = new ShelfSortGame(this.contentRoot!, level, cbs);
        } else if (level.mode === 'packing') {
            AudioManager.instance.setBgmTrack('tidy');
            this.activeGame = new PackingGame(this.contentRoot!, level, cbs);
        } else if (level.mode === 'order_rush') {
            AudioManager.instance.setBgmTrack('rush');
            this.activeGame = new BistroRushGame(this.contentRoot!, level, cbs);
        } else {
            AudioManager.instance.setBgmTrack('nap');
            this.activeGame = new AsmrBonusGame(this.contentRoot!, level, cbs);
        }
        this.ensureAllLayers();
    }

    private showWinPopup(level: LevelDef, bonusFish: number, adoptedCatId?: string): void {
        if (!this.popupRoot) return;
        AudioManager.instance.clearEffects('popup');
        let totalFish = 0;
        let streakBonus = 0;
        let zoneBonus = 0;
        let gardenMatured = 0;
        let earnedStars = 0;
        let earnedGems = 0;
        let firstToday = false;
        const cake = this.activeGame instanceof AsmrBonusGame ? this.activeGame.finishedCake : undefined;

        if (level.isDailyChallenge) {
            const dc = SaveManager.instance.completeDailyChallenge(bonusFish);
            firstToday = dc.firstToday;
            totalFish = dc.totalFish;
            earnedStars = dc.earnedStars;
            earnedGems = dc.earnedGems;
        } else {
            const baseAndBonus = level.rewardFish + bonusFish;
            const res = SaveManager.instance.completeLevel(level.id, baseAndBonus);
            streakBonus = res.streakBonus;
            zoneBonus = res.zoneBonus;
            gardenMatured = res.gardenMatured;
            earnedStars = res.earnedStars;
            earnedGems = res.earnedGems;
            totalFish = baseAndBonus + streakBonus + zoneBonus;
            if (res.newPartyCat) adoptedCatId = PARTY_CAT_ID;
            if (res.firstParty) {
                showFirstParty(this.popupRoot, {
                    cake, newCatId: adoptedCatId, fish: totalFish, stars: earnedStars, gems: earnedGems,
                    home: () => this.showHome(adoptedCatId || PARTY_CAT_ID),
                    next: () => this.startLevel(PARTY_LEVEL + 1),
                    double: onReward => this.showSimulatedAdModal(`双倍领取 +${totalFish} 小鱼干`, onReward),
                });
                return;
            }
        }
        const curStreak = SaveManager.instance.data.winStreak;
        const firstRug = !level.isDailyChallenge && level.id === 1 && SaveManager.instance.needsFirstRug;
        const spaCat = level.mode === 'asmr_spa' ? getSpaCat(level) : null;
        const art = stageArt(level);
        const bathCat = art && level.mode === 'asmr_onsen' ? getSpaCat(level) : null;
        const flowers = art && level.mode === 'asmr_garden';
        const roseCat = flowers && art.flowerShop ? CATS.find(c => c.id === level.asmr?.rewardCatId) : undefined;
        const reader = art?.library && level.mode === 'asmr_unbox' ? getSpaCat(level) : undefined;
        const painter = art?.studio && level.mode === 'asmr_clean' ? getSpaCat(level) : undefined;
        const astronomer = art?.observatory && level.mode === 'asmr_cake' ? getSpaCat(level) : undefined;
        const resident = astronomer || painter || reader || roseCat || (art?.cinema ? bathCat : undefined);
        const newResident = resident && resident.id === adoptedCatId ? resident : undefined;
        const adopted = spaCat && spaCat.id === adoptedCatId;

        const mask = createUINode('WinMask', this.popupRoot);
        const shade = drawRoundedPanel(mask, 720, 1280, 0, new Color(40, 26, 18, 165), null, 0, false);
        mask.addComponent(BlockInputEvents);

        const card = createUINode('WinCard', mask);
        drawPaperPanel(card, 580, 720, 36);
        const illustrated = !!openingBackdrop(level);
        if (illustrated) {
            const halo = createUINode('PortraitMat', card).addComponent(Graphics);
            halo.fillColor = new Color(255, 231, 185, 196);
            halo.circle(0, 235, 92);
            halo.fill();
            halo.strokeColor = new Color(236, 185, 117, 175);
            halo.lineWidth = 2;
            halo.circle(0, 235, 99);
            halo.stroke();
            const trim = createUINode('KeepsakeBorder', card).addComponent(Graphics);
            trim.strokeColor = COLORS.wood;
            trim.lineWidth = 3;
            trim.roundRect(-276, -345, 552, 690, 27);
            trim.stroke();
            for (const sign of (cake && adoptedCatId ? [-1] : [-1, 1])) {
                createSpriteNode(card, 'textures/a2/glint', 61, 61, sign * 155, 258);
                createSpriteNode(card, 'textures/ui/icon_star', 40, 40, sign * 120, 206);
            }
            const badge = firstRug ? 'bow' : level.mode === 'packing' ? 'gift'
                : level.mode === 'order_rush' ? 'bell' : level.mode === 'asmr_unbox' ? 'planter' : 'ticket';
            if (art?.box) createSpriteNode(card, art.box.lid, 100, art.box.silk || art.library || art.studio || art.observatory ? 100 : 72, -234, 313);
            else if (art?.observatory) {
                const icon = astronomer ? 'yarn_ball' : art.service ? 'coffee_pot' : 'bell';
                createSpriteNode(card, 'textures/a6/observatory/' + icon, 94, 94, -234, 313);
            } else if (art?.cinema) {
                const icon = bathCat ? 'book' : art.service ? 'pudding' : 'yarn_ball';
                createSpriteNode(card, 'textures/a6/cinema/' + icon, 94, 94, -234, 313);
            } else if (art?.studio) {
                const icon = painter ? 'paw' : art.service ? 'tuna_can' : 'gift_box';
                createSpriteNode(card, 'textures/a6/studio/' + icon, 94, 94, -234, 313);
            }
            else if (art?.music) {
                const icon = spaCat ? 'clef' : art.service ? 'pink_can' : 'book';
                createSpriteNode(card, 'textures/a6/music/' + icon, 94, 94, -234, 313);
            }
            else if (art?.library) {
                const icon = reader ? 'tome' : art.service ? 'coffee_pot' : 'book';
                createSpriteNode(card, 'textures/a6/library/' + icon, 94, 94, -234, 313);
            }
            else if (bathCat) createSpriteNode(card, 'textures/a5/petal', 90, 90, -234, 313);
            else if (art?.service === 'rose') createSpriteNode(card, 'textures/a6/paw_cup', 94, 94, -234, 313);
            else if (art?.flowerShop) createSpriteNode(card, 'textures/a6/rose', 92, 92, -234, 313);
            else if (flowers) createSpriteNode(card, 'textures/a5/can', 94, 94, -234, 313);
            else if (art?.service === 'tea') createSpriteNode(card, 'textures/a5/chime', 97, 87, -234, 313);
            else if (art?.service === 'fair') createSpriteNode(card, 'textures/a5/ding', 86, 86, -234, 313);
            else if (art?.rainbowCake) createSpriteNode(card, 'textures/a5/knot', 88, 88, -234, 313);
            else createSpriteNode(card, 'textures/a2/' + badge, 97, 97, -234, 313);
        }
        card.setScale(0.75, 0.75, 1);
        const reveal = () => {
            shade.enabled = card.active = true;
            tween(card).to(0.24, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
            spawnSparkles(mask, 0, 180, 20, '#FFD452');
        };
        // The win is already saved. Block input immediately, leaving the last trio visible.
        if (level.mode === 'shelf') {
            shade.enabled = card.active = false;
            tween(mask).delay(0.62).call(reveal).start();
        } else {
            reveal();
        }
        if (cake) {
            cake.setParent(card);
            cake.setScale(0.34, 0.34, 1);
            cake.setPosition(0, 236, 0);
        } else {
            const portrait = firstRug ? 'textures/cats/cat_ragdoll'
                : resident ? resident.texture : flowers ? 'textures/a5/starflower'
                : bathCat?.texture || spaCat?.texture || 'textures/cats/cat_orange_happy';
            createSpriteNode(card, portrait, 164, 164, 0, 232);
        }
        let title = level.isDailyChallenge ? '今日限定挑战通关！'
            : level.mode === 'order_rush' ? '出餐完成！'
            : level.mode === 'packing' ? '装箱完成！'
            : level.mode === 'asmr_clean' ? '清洁完成！'
            : level.mode === 'asmr_unbox' ? '组装完成！'
            : level.mode === 'asmr_garden' ? '星愿花开了！'
            : level.mode === 'asmr_onsen' ? '温泉准备好了！'
            : level.mode === 'asmr_cake' ? '庆典蛋糕完成！'
            : '整理大成功！';
        let subInfo = level.isDailyChallenge
            ? (firstToday ? `今日首通  ·  星星 +${earnedStars}  ·  钻石 +${earnedGems}` : '重玩奖励  ·  今日首通奖励已领取')
            : `第 ${level.id} 关完成  ·  ${curStreak} 连胜  ·  星星 +${earnedStars}`;

        let hint = SaveManager.instance.data.stars >= 3
            ? `攒了 ${SaveManager.instance.data.stars} 颗星，回庄园抽星愿扭蛋吧！`
            : gardenMatured > 0
                ? `花圃有 ${gardenMatured} 株植物成熟啦，回庄园采摘吧！`
                : `再集 ${Math.max(0, 3 - SaveManager.instance.data.stars)} 颗星，就能免费抽星愿扭蛋！`;
        if (firstRug) {
            const rug = FURNITURE_LIST.find(f => f.id === 'furn_rug')!;
            title = '第一次营业成功！';
            subInfo = `现在有 ${SaveManager.instance.data.fish} 小鱼干  ·  星星 +${earnedStars}`;
            hint = `花 ${rug.cost} 小鱼干铺上猫爪地毯，迎接云朵吧！`;
        } else if (bathCat) {
            title = art?.cinema ? '星空温泉准备好了！' : '樱花温泉准备好了！';
            hint = adoptedCatId === bathCat.id ? `新伙伴 · ${bathCat.name}，欢迎回家！` : `${bathCat.name}泡完汤，舒舒服服地睡着了。`;
        } else if (painter) {
            title = '画室天窗亮起来了！';
            hint = newResident ? '新伙伴 · 颜料，欢迎回家！' : '颜料把一缕阳光也画进了画里。';
        } else if (reader) {
            title = '典藏绘本焕然一新！';
            hint = newResident ? '新伙伴 · 墨宝，欢迎回家！' : '墨宝又翻到了最喜欢的那一页。';
        } else if (roseCat) {
            title = '玫瑰星愿花开了！';
            hint = newResident ? `新伙伴 · ${roseCat.name}，欢迎回家！` : `${roseCat.name}把鼻尖凑近花朵，打了个小喷嚏。`;
        } else if (flowers) {
            title = '星愿花开了！';
        } else if (spaCat) {
            title = adopted ? '欢迎回家！' : '洗护完成！';
            subInfo = `${spaCat.name}  ·  ${spaCat.breed}   |   ${curStreak} 连胜  ·  星星 +${earnedStars}`;
            hint = art?.music ? '毛毛梳好啦，下一首《喵呜圆舞曲》送给你！'
                : adopted ? '谢谢你帮我洗香香，以后我就住在这里啦！' : '谢谢你，毛毛又变得软乎乎啦！';
        } else if (cake) {
            title = astronomer ? '银河庆典蛋糕完成！' : art?.rainbowCake ? '彩虹庆典蛋糕完成！' : '猫爪蛋糕完成！';
            if (astronomer) hint = '星河把最甜的一颗星留给了你。';
            if (adoptedCatId) {
                const cat = CATS.find(c => c.id === adoptedCatId)!;
                createSpriteNode(card, cat.texture, 124, 124, 157, 220);
                hint = `新伙伴 · ${cat.name}  已入住庄园！`;
            }
        }
        // Use the settled balance. Preserve the rug invitation, party, and special ASMR scenes.
        if (!level.isDailyChallenge && !firstRug) {
            const data = SaveManager.instance.data;
            if (adoptedCatId) {
                const cat = CATS.find(c => c.id === adoptedCatId);
                const room = residentHint(data, adoptedCatId);
                if (room) hint = room;
                else if (cat && !bathCat && !resident && !spaCat && !cake) hint = `新伙伴 · ${cat.name}，欢迎回家！`;
            } else if (!level.asmr) {
                hint = renovationHint(data, this.returnLocation?.zone) || hint;
            }
        }
        if (!level.isDailyChallenge && earnedGems) subInfo += `  ·  钻石 +${earnedGems}`;
        createLabel(card, title, 40, COLORS.textDark, 0, 114, true);
        createLabel(card, subInfo, 24, COLORS.cranberry, 0, 68, true, 530);
        createLabel(card, hint, 24, COLORS.leafInk, 0, 28, true, 520);

        // Reward pill (spacious so icon never overlaps "+")
        const rewBox = createUINode('RewardBox', card);
        rewBox.setPosition(0, -34, 0);
        drawRoundedPanel(rewBox, 480, 82, 24, COLORS.warmPanel, COLORS.binding, 2, false);
        createSpriteNode(rewBox, 'textures/ui/icon_fish', 50, 50, -184, 0);
        const extraTags: string[] = [];
        if (streakBonus > 0) extraTags.push(`连胜+${streakBonus}`);
        if (zoneBonus > 0) extraTags.push(`庄园+${zoneBonus}`);
        createLabel(rewBox, `+${totalFish} 小鱼干`, 29, COLORS.textDark, 22, extraTags.length ? 15 : 0, true, 376);
        if (extraTags.length) createLabel(rewBox, extraTags.join('  ·  '), 21, COLORS.textMuted, 22, -18, true, 376);

        if (firstRug || spaCat) {
            const home = () => {
                this.showHome(adopted ? adoptedCatId : undefined);
                if (firstRug) this.homeView?.offerFirstRug();
            };
            const homeText = firstRug ? '回杂货铺选地毯' : adopted ? `带${spaCat!.name}回庄园` : '回庄园';
            createCozyButton(card, homeText, 480, 86, COLORS.mint, home, 0, -144, 28);
            createCozyButton(card, '继续营业', 212, 68, COLORS.pinkSoft,
                () => this.startLevel(level.id + 1), -134, -248, 23);
            let claiming = false;
            createCozyButton(card, `广告双倍 · 再领 ${totalFish}`, 248, 68, COLORS.warmPanel, () => {
                if (claiming) return;
                claiming = true;
                this.showSimulatedAdModal(`双倍领取 +${totalFish} 小鱼干`, () => {
                    if (!claiming) return;
                    claiming = false;
                    SaveManager.instance.addFish(totalFish);
                    home();
                });
            }, 116, -248, 21);
            return;
        }

        // Double reward AD button
        createCozyButton(
            card,
            `看广告双倍领取 · 再领 ${totalFish} 鱼干`,
            450,
            76,
            COLORS.warmPanel,
            () => {
                this.showSimulatedAdModal(`双倍领取 +${totalFish} 小鱼干`, () => {
                    SaveManager.instance.addFish(totalFish);
                    if (level.isDailyChallenge) this.showHome();
                    else this.startLevel(level.id + 1);
                });
            },
            0,
            -142,
            24
        );

        createCozyButton(
            card,
            level.isDailyChallenge ? '再来重温挑战' : `继续第 ${level.id + 1} 关`,
            234,
            74,
            COLORS.pink,
            () => {
                if (level.isDailyChallenge) this.startLevelDef(getDailyChallengeLevel());
                else this.startLevel(level.id + 1);
            },
            118,
            -252,
            28,
            COLORS.textDark
        );

        createCozyButton(
            card,
            newResident ? `带${newResident.name}回家` : '回庄园翻新',
            204,
            74,
            COLORS.mint,
            () => this.showHome(newResident?.id),
            -120,
            -252,
            26
        );
    }

    private showLosePopup(level: LevelDef, reason: string): void {
        if (!this.popupRoot) return;
        AudioManager.instance.clearEffects('popup');
        const hadStreak = SaveManager.instance.data.winStreak;
        const gems = SaveManager.instance.data.gems;
        const canRevive = !!(this.activeGame && this.activeGame.revive);
        const reviveSeconds = level.mode === 'order_rush' ? 35 : 45;

        const mask = createUINode('LoseMask', this.popupRoot);
        drawRoundedPanel(mask, 720, 1280, 0, new Color(40, 26, 18, 175), null, 0, false);
        mask.addComponent(BlockInputEvents);

        const card = createUINode('LoseCard', mask);
        drawPaperPanel(card, 576, canRevive ? 670 : 520, 34);
        card.setScale(0.8, 0.8, 1);
        tween(card).to(0.2, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();

        const topOff = canRevive ? 70 : 0;
        createSpriteNode(card, 'textures/cats/cat_orange', 144, 144, 0, 145 + topOff);
        createLabel(card, '差一点就完成了', 36, COLORS.textDark, 0, 42 + topOff, true);
        const loseMsg = hadStreak > 0
            ? `${reason}\n续关即可保住当前 ${hadStreak} 连胜！`
            : reason;
        createLabel(card, loseMsg, 24, COLORS.cranberry, 0, -18 + topOff, true, 500);

        if (canRevive) {
            createCozyButton(
                card,
                `看广告续关 · +${reviveSeconds} 秒`,
                466,
                74,
                COLORS.gold,
                () => {
                    this.showSimulatedAdModal(`续关 · +${reviveSeconds} 秒`, () => {
                        if (mask.isValid) retirePopup(mask);
                        if (this.activeGame && this.activeGame.revive) {
                            this.activeGame.revive();
                        }
                    });
                },
                0,
                -42,
                22
            );

            const hasEnoughGems = gems >= 10;
            createCozyButton(
                card,
                `10 钻石续关 · 现有 ${gems}`,
                466,
                68,
                hasEnoughGems ? new Color(188, 224, 252, 255) : new Color(216, 208, 200, 255),
                () => {
                    if (!SaveManager.instance.spendGems(10)) {
                        spawnFloatText(this.popupRoot!, '钻石不足，签到或挑战可获得', 0, 180, COLORS.textDark, 20);
                        return;
                    }
                    if (mask.isValid) retirePopup(mask);
                    AudioManager.instance.playSfx('sfx_win', 0.8);
                    if (this.activeGame && this.activeGame.revive) {
                        this.activeGame.revive();
                    }
                },
                0,
                -132,
                21
            );
        }

        const btnY = canRevive ? -246 : -158;
        createCozyButton(card, '放弃并重来', 220, 68, COLORS.pink, () => {
            if (!level.isDailyChallenge) SaveManager.instance.failLevel();
            if (level.isDailyChallenge) this.startLevelDef(getDailyChallengeLevel());
            else this.startLevel(level.id);
        }, 122, btnY, 22, COLORS.white);

        createCozyButton(card, '返回庄园', 200, 68, COLORS.warmPanel, () => {
            if (!level.isDailyChallenge) SaveManager.instance.failLevel();
            this.showHome();
        }, -122, btnY, 22);
    }

    private showOfflineRewardPopup(fish: number): void {
        if (!this.popupRoot) return;
        AudioManager.instance.clearEffects('popup');
        const mask = createUINode('OfflineMask', this.popupRoot);
        drawRoundedPanel(mask, 720, 1280, 0, new Color(40, 26, 18, 145), null, 0, false);
        mask.addComponent(BlockInputEvents);

        const card = createUINode('OfflineCard', mask);
        drawPaperPanel(card, 540, 440, 32);
        showPopup(mask, card);

        createSpriteNode(card, 'textures/cats/cat_orange_happy', 140, 140, 0, 115);
        createLabel(card, '欢迎店长回来！', 36, COLORS.textDark, 0, 16, true);
        createLabel(card, `猫咪看店赚了 ${fish} 鱼干`, 24, COLORS.textMuted, 0, -34, true);
        createCozyButton(card, '开心收下', 240, 72, COLORS.gold, () => {
            retirePopup(mask);
            if (this.homeView) this.homeView.refreshCurrency();
            spawnFloatText(this.popupRoot!, `+${fish} 小鱼干！`, 0, 120, COLORS.textDark, 28);
        }, 0, -135, 25);
    }

    /**
     * Built-in rewarded ad simulation for preview/Web testing.
     * For WeChat/Douyin MiniGame release, replace this block with wx.createRewardedVideoAd / tt.createRewardedVideoAd.
     */
    private showSimulatedAdModal(desc: string, onReward: () => void, onCancel?: () => void): void {
        if (!this.popupRoot) {
            onCancel?.();
            return;
        }
        if (this.transition || this.popupRoot.getChildByName('AdSimMask')) return;
        AudioManager.instance.clearEffects('popup');
        const mask = createUINode('AdSimMask', this.popupRoot);
        drawRoundedPanel(mask, 720, 1280, 0, new Color(25, 20, 18, 195), null, 0, false);
        mask.addComponent(BlockInputEvents);

        const card = createUINode('AdCard', mask);
        drawPaperPanel(card, 540, 390, 30);
        showPopup(mask, card);

        createLabel(card, '激励广告演示', 32, COLORS.textDark, 0, 116, true);
        createLabel(card, desc, 28, COLORS.textDark, 0, 44, true, 480);
        const cdLbl: Label = createLabel(card, '正在发放奖励：2 秒...', 24, new Color(224, 126, 52, 255), 0, -28, true);

        const countdown = tween(card)
            .delay(0.9)
            .call(() => { if (cdLbl.isValid) cdLbl.string = '正在发放奖励：1 秒...'; })
            .delay(0.9)
            .call(() => {
                if (mask.isValid) retirePopup(mask);
                AudioManager.instance.playSfx('sfx_win', 0.7);
                onReward();
            })
            .start();
        if (onCancel) {
            createCozyButton(card, '取消观看', 216, 66, COLORS.warmPanel, () => {
                countdown.stop();
                retirePopup(mask);
                onCancel();
            }, 0, -116, 23);
        }
    }
}
