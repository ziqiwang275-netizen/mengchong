import { fmt, tr, loadLanguage, setLanguage, isEnglish } from './core/Language';
import { sys, Label, _decorator, BlockInputEvents, Camera, director, Game, game, Color, Component, Graphics, Layers, Node, ResolutionPolicy, screen, Tween, tween, UIOpacity, Vec3, view } from 'cc';
import { readLayout } from './ui/MobileLayout';
import { ActionGuide, guideAction } from './ui/ActionGuide';
import { AssetManager } from './core/AssetManager';
import { BuzzoGame } from './core/BuzzoGame';
import { discardBundleLoads, LEVEL_LOAD_SECONDS, updateBundleLoads } from './core/ResourceLoader';
import { AudioManager } from './core/AudioManager';
import { REWARDED_ADS_ENABLED, CATS, DAILY_CHALLENGE_REWARDS, FURNITURE_LIST, getDailyChallengeLevel, getLevelConfig, getSpaCat, LEVELS, MODE_LABELS, openingBackdrop, stageArt, PARTY_CAT_ID, PARTY_LEVEL } from './core/GameConfig';
import { SaveManager } from './core/SaveManager';
import { LevelDef } from './core/Types';
import { AsmrBonusGame } from './gameplay/AsmrBonusGame';
import { BistroRushGame } from './gameplay/BistroRushGame';
import { PackingGame } from './gameplay/PackingGame';
import { GameplayCallbacks, ShelfSortGame } from './gameplay/ShelfSortGame';
import { HomeLocation, ShopHomeView } from './ui/ShopHomeView';
import { progressHint, renovationHint, residentHint } from './ui/RenovationGoal';
import { drawPayout, drawResultActions } from './ui/LevelResult';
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
    drawResultFrame,
    ensureUITransform,
    onLayout,
    setLayerRecursive,
    spawnFloatText,
    rewardBeat,
    rewardShine,
    UI_LAYER,
} from './ui/UIHelper';

const { ccclass } = _decorator;

interface ActiveGameInstance {
    readonly hasProgress: boolean;
    resumeAfterPause?: (elapsedMs: number) => void;
    cancelGesture?: () => void;
    destroy: () => void;
    update: (dt: number) => void;
    revive?: () => void;
}

@ccclass('GameApp')
export class GameApp extends Component {
    private page: Node;
    private readonly guide = new ActionGuide();
    private transition: {
        previous: Node; owner: ShopHomeView | ActiveGameInstance;
        shield: Node; fade: UIOpacity; waiting: number; progress: number;
    } | null = null;
    private contentRoot: Node | null = null;
    private popupRoot: Node | null = null;

    private homeView: ShopHomeView | null = null;
    private returnLocation?: HomeLocation;
    private readonly rugDraft = { style: 0 };
    private hidden = false;
    private skipHiddenDelta = false;
    private awaitingAd = false;
    private pendingOfflineFish = 0;
    private visitCheck = 0;
    private storageWarned = false;
    private pausedAt: number | null = null;
    private exitPrompt: Node | null = null;
    private activeGame: ActiveGameInstance | null = null;
    private session: GameplayCallbacks | null = null;
    private site?: BuzzoGame;
    private sitePaused = false;

    protected start(): void {
        if (sys.isBrowser) {
            this.site = BuzzoGame.connect({
                start: language => this.startGame(language),
                unlockAudio: () => AudioManager.instance.unlockWebAudio(),
                sync: () => this.syncSite(),
                destroy: () => {
                    if (this.page) this.onHide();
                },
            });
        }
        if (!this.site) this.startGame();
    }

    private startGame(language?: 'en' | 'zh'): void {
        // The host's initial locale is session-only, separate from device preferences.
        loadLanguage(sys.localStorage, language);
        this.node.on(Node.EventType.TOUCH_START, this.guide.hold, this.guide, true);
        this.node.on(Node.EventType.TOUCH_END, this.guide.release, this.guide, true);
        this.node.on(Node.EventType.TOUCH_CANCEL, this.guide.release, this.guide, true);
        screen.on('window-resize', this.refreshLayout, this);
        game.on(Game.EVENT_SHOW, this.refreshLayout, this);
        game.on(Game.EVENT_HIDE, this.onHide, this);
        game.on(Game.EVENT_SHOW, this.onShow, this);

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
        if (this.site) this.syncSite();

        // Unlock web audio on first pointer interaction
        this.node.once(Node.EventType.TOUCH_START, () => {
            AudioManager.instance.onFirstTouch();
        }, this, true);

        this.pendingOfflineFish = SaveManager.instance.claimOfflineEarnings();
        this.showHome();
        this.presentOfflineReward();
    }

    protected onDestroy(): void {
        this.site?.dispose();
        this.session = null;
        this.homeView = null;
        this.activeGame = null;
        this.transition = null;
        this.guide.reset();
        this.node.off(Node.EventType.TOUCH_START, this.guide.hold, this.guide, true);
        this.node.off(Node.EventType.TOUCH_END, this.guide.release, this.guide, true);
        this.node.off(Node.EventType.TOUCH_CANCEL, this.guide.release, this.guide, true);
        cancelButtonPress();
        screen.off('window-resize', this.refreshLayout, this);
        game.off(Game.EVENT_SHOW, this.refreshLayout, this);
        game.off(Game.EVENT_HIDE, this.onHide, this);
        game.off(Game.EVENT_SHOW, this.onShow, this);
        AudioManager.instance.dispose();
        AssetManager.dispose();
        discardBundleLoads();
    }

    private onHide(): void {
        if (this.hidden) return;
        this.hidden = true;
        this.site?.background();
        if (this.activeGame && this.pausedAt === null) this.syncPause();
        else this.cancelGesture();
        // Stamp departure even after a long idle period with no purchases or moves.
        SaveManager.instance.save();
        this.popupRoot?.walk(node => Tween.pauseAllByTarget(node));
        AudioManager.instance.setHidden(true);
    }

    private onShow(): void {
        if (!this.hidden) return;
        this.hidden = false;
        this.pendingOfflineFish += SaveManager.instance.claimOfflineEarnings();
        this.homeView?.refreshVisit();
        this.skipHiddenDelta = true;
        this.popupRoot?.walk(node => Tween.resumeAllByTarget(node));
        this.syncPause();
        AudioManager.instance.setHidden(!!this.site?.silent);
    }

    private syncSite(): void {
        if (!this.site || !this.page) return;
        AudioManager.instance.setHidden(this.hidden || this.site.silent);
        // Let the first scene finish loading under a menu. Freeze animations
        // and wall clocks together once the host has a frame to display.
        const pause = this.site.ready && this.site.held;
        if (pause === this.sitePaused) return;
        this.sitePaused = pause;
        if (pause) {
            if (!this.activeGame || this.pausedAt !== null) this.cancelGesture();
            this.syncPause();
            director.pause();
        } else {
            this.skipHiddenDelta = true;
            this.syncPause();
            director.resume();
        }
    }

    // A background interval can overlap an ad or exit prompt. Offset wall clocks only once.
    private syncPause(): void {
        if (!this.activeGame) return;
        this.site?.pauseDialog(!!this.exitPrompt);
        if (this.hidden || this.sitePaused || this.awaitingAd || this.exitPrompt) {
            if (this.pausedAt !== null) return;
            this.pausedAt = Date.now();
            this.cancelGesture();
            this.contentRoot?.walk(node => Tween.pauseAllByTarget(node));
        } else if (this.pausedAt !== null) {
            const elapsed = Math.max(0, Date.now() - this.pausedAt);
            this.pausedAt = null;
            this.activeGame.resumeAfterPause?.(elapsed);
            this.contentRoot?.walk(node => Tween.resumeAllByTarget(node));
        }
    }

    private cancelGesture(): void {
        this.guide.reset();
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
        if (this.hidden || this.sitePaused || (this.site && !this.page)) return;
        if (this.site && !this.site.ready && AssetManager.viewReady) {
            this.site.loaded(AssetManager.viewFailed);
            if (this.hidden || this.sitePaused) return;
        }
        if (this.skipHiddenDelta) {
            this.skipHiddenDelta = false;
            dt = 0;
        }
        // Bound stale online time if the process is killed without a hide event.
        this.visitCheck -= dt;
        if (this.visitCheck <= 0) {
            this.visitCheck = 1;
            const save = SaveManager.instance;
            save.flushIfDue();
            const issue = save.storageIssue;
            if (!issue) this.storageWarned = false;
            else if (!this.storageWarned && !this.transition && this.page) {
                this.storageWarned = true;
                if (issue === 'read') {
                    spawnFloatText(this.page, '存档读取失败，请重新进入', 0, 90, COLORS.textDark, 26, '本次进度暂不保存');
                } else {
                    spawnFloatText(this.page, '进度未保存，正在重试', 0, 90);
                }
            }
            this.homeView?.refreshDay();
        }
        AssetManager.updateLoads(dt);
        updateBundleLoads(dt);
        AudioManager.instance.updateMix(dt);
        if (this.transition) {
            this.advanceTransition(dt);
            return;
        }
        if (this.homeView) {
            this.presentOfflineReward();
            this.homeView.update(dt, !!this.popupRoot?.children.length);
        }
        if (this.activeGame && this.pausedAt === null) {
            this.activeGame.update(dt);
        }
        const overlays = this.popupRoot?.children;
        const page = overlays?.length ? overlays[overlays.length - 1]
            : this.homeView ? this.homeView.guidePage : this.contentRoot;
        this.guide.update(dt, page ?? undefined);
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
        this.site?.end('abandoned');
        this.exitPrompt = null;
        this.pausedAt = null;
        this.awaitingAd = false;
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
            if (this.activeGame && (AssetManager.viewFailed || (!AssetManager.viewReady && t.waiting >= LEVEL_LOAD_SECONDS))) {
                // The incoming board has never been active. Retire it without a
                // loss, a timer tick or a second transition over the old page.
                this.session = null;
                AssetManager.discardPendingView();
                this.activeGame.destroy();
                this.activeGame = null;
                this.page.destroy();
                this.createPage();
                this.page.setPosition(t.previous.position);
                this.transition = null;
                AssetManager.keepOutgoingView();
                this.showHome();
                spawnFloatText(this.page, '关卡加载失败，请稍后重试', 0, 20);
                t.fade = this.page.addComponent(UIOpacity);
                t.fade.opacity = 0;
                this.transition = t;
            } else if (!AssetManager.viewReady && t.waiting < (this.activeGame ? LEVEL_LOAD_SECONDS : 1.5)) {
                if (t.waiting > 0.35 && !t.shield.children.length) {
                    const note = createUINode('Loading', t.shield);
                    drawRoundedPanel(note, 250, 68, 32, COLORS.cream, COLORS.binding, 2);
                    createLabel(note, this.homeView ? '正在回庄园…' : '正在准备关卡…', 25, COLORS.textDark, 0, 0, true, 224);
                }
                return;
            }
            t.shield.destroyAllChildren();
            this.page.active = true;
            // Failed downloads must not dismiss the first-rug invitation.
            if (this.activeGame) SaveManager.instance.skipFirstRug();
            this.homeView?.presentWelcome();
        }
        t.progress = Math.min(1, t.progress + Math.min(dt, 0.05) / 0.16);
        t.fade.opacity = Math.round(255 * t.progress * (2 - t.progress));
        if (t.progress < 1) return;
        t.previous.active = t.shield.active = false;
        t.owner.destroy();
        t.previous.destroy();
        t.shield.destroy();
        this.transition = null;
        if (this.activeGame) this.site?.begin();
    }

    public showHome(welcomeCatId?: string): void {
        if (this.transition) return;
        this.beginView();
        AudioManager.instance.setBgmTrack(welcomeCatId ? 'welcome' : 'cozy');
        const page = this.page;
        const canUseHome = () => this.page === page && !!this.homeView && !this.transition && !this.hidden;
        this.homeView = new ShopHomeView(this.contentRoot!, {
            onSwitchLanguage: () => {
                if (!canUseHome() || !this.homeView) return;
                this.returnLocation = this.homeView.location;
                setLanguage(isEnglish() ? 'zh' : 'en', sys.localStorage);
                this.showHome();
                this.homeView.openSettingsToolsModal();
            },
            onPlayLevel: (levelId: number) => {
                if (canUseHome()) this.startLevel(levelId);
            },
            onPlayDailyChallenge: () => {
                if (canUseHome()) this.startLevelDef(getDailyChallengeLevel());
            },
            onWatchAd: (desc, onReward) => {
                if (canUseHome()) this.showSimulatedAdModal(desc, () => {
                    if (canUseHome()) onReward();
                });
            },
        }, welcomeCatId || SaveManager.instance.needsFirstRug ? undefined : this.returnLocation, this.rugDraft);
        if (welcomeCatId) this.homeView.welcomeCat(welcomeCatId);
        this.ensureAllLayers();
    }

    public startLevel(levelId: number): void {
        if (!SaveManager.instance.canPlayLevel(levelId)) return;
        this.startLevelDef(getLevelConfig(levelId));
    }

    public startLevelDef(level: LevelDef): void {
        if (this.transition || (!level.isDailyChallenge && !SaveManager.instance.canPlayLevel(level.id))) return;
        if (this.homeView) this.returnLocation = this.homeView.location;
        this.beginView();
        if (!this.transition) SaveManager.instance.skipFirstRug();
        let won = false;
        let lost = false;
        const cbs: GameplayCallbacks = {
            onWin: (bonusFish, adoptedCatId, delay) => {
                if (won || lost || this.session !== cbs) return;
                won = true;
                this.showWinPopup(level, bonusFish, adoptedCatId, delay);
                this.site?.end('win');
            },
            onLose: (reason: string) => {
                if (won || lost || this.session !== cbs) return;
                lost = true;
                this.site?.end('lose');
                this.showLosePopup(level, reason, () => {
                    lost = false;
                    this.site?.begin();
                });
                this.ensureAllLayers();
            },
            onBackHome: () => {
                if (!won && !lost && this.session === cbs) this.requestExit();
            },
            onWatchAd: (desc, onReward, onCancel) => {
                if (won || lost || this.session !== cbs) return;
                if (!REWARDED_ADS_ENABLED || this.awaitingAd || this.hidden || this.exitPrompt || this.transition) {
                    onCancel?.();
                    return;
                }
                this.awaitingAd = true;
                this.syncPause();
                let settled = false;
                const finish = (rewarded: boolean) => {
                    if (settled || this.session !== cbs) return;
                    settled = true;
                    this.awaitingAd = false;
                    this.syncPause();
                    if (won || lost) return;
                    if (rewarded) onReward();
                    else onCancel?.();
                };
                this.showSimulatedAdModal(desc, () => finish(true), onCancel && (() => finish(false)));
                this.ensureAllLayers();
            },
        };

        this.session = cbs;
        AudioManager.instance.prepareLevel(level.mode);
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
        if (!this.transition) this.site?.begin();
        this.ensureAllLayers();
    }

    private showWinPopup(level: LevelDef, bonusFish: number, adoptedCatId?: string, delay = 0): void {
        // Persist on the winning action. Only the visual reveal waits for the board animation.
        const session = this.session;
        const result = this.settleWin(level, bonusFish, adoptedCatId);
        const present = () => {
            if (session !== this.session) return;
            this.drawWinPopup(level, bonusFish, result);
            this.ensureAllLayers();
        };
        if (delay > 0 && this.contentRoot) tween(this.contentRoot).delay(delay).call(present).start();
        else present();
    }

    private settleWin(level: LevelDef, bonusFish: number, adoptedCatId?: string) {
        let totalFish = 0;
        let streakBonus = 0;
        let zoneBonus = 0;
        let gardenMatured = 0;
        let earnedStars = 0;
        let earnedGems = 0;
        let firstToday = false;
        let firstParty = false;
        const replay = !level.isDailyChallenge && SaveManager.instance.data.completedLevels.includes(level.id);

        if (level.isDailyChallenge) {
            const dc = SaveManager.instance.completeDailyChallenge(bonusFish);
            firstToday = dc.firstToday;
            totalFish = dc.totalFish;
            const base = (firstToday ? DAILY_CHALLENGE_REWARDS.first : DAILY_CHALLENGE_REWARDS.replay).fish;
            zoneBonus = totalFish - base - bonusFish;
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
            firstParty = res.firstParty;
        }
        return { totalFish, streakBonus, zoneBonus, gardenMatured, earnedStars, earnedGems,
            firstToday, firstParty, replay, adoptedCatId };
    }

    private drawWinPopup(level: LevelDef, bonusFish: number, payout: ReturnType<GameApp['settleWin']>): void {
        if (!this.popupRoot) return;
        AudioManager.instance.clearEffects('popup');
        const { totalFish, streakBonus, zoneBonus, gardenMatured, earnedStars, earnedGems,
            firstToday, firstParty, replay, adoptedCatId } = payout;
        const cake = this.activeGame instanceof AsmrBonusGame ? this.activeGame.finishedCake : undefined;
        if (firstParty) {
            showFirstParty(this.popupRoot, {
                cake, newCatId: adoptedCatId, fish: totalFish, stars: earnedStars, gems: earnedGems,
                home: () => this.showHome(adoptedCatId),
                next: () => this.startLevel(PARTY_LEVEL + 1),
                double: onReward => this.showSimulatedAdModal(fmt`再领 ${totalFish} 鱼干`, onReward),
            });
            return;
        }
        const curStreak = SaveManager.instance.data.winStreak;
        const firstRug = !level.isDailyChallenge && level.id === 1 && SaveManager.instance.needsFirstRug;
        const nextId = SaveManager.instance.canPlayLevel(level.id + 1) ? level.id + 1 : SaveManager.instance.data.currentLevel;
        const upcoming = level.isDailyChallenge ? undefined : getLevelConfig(nextId);
        const quickResult = !firstRug && !adoptedCatId && !level.isDailyChallenge &&
            (replay || (curStreak > 1 && !level.asmr));
        const spaCat = level.mode === 'asmr_spa' ? getSpaCat(level) : null;
        const art = stageArt(level);
        const bathCat = art && level.mode === 'asmr_onsen' ? getSpaCat(level) : null;
        const flowers = art && level.mode === 'asmr_garden';
        const roseCat = flowers && art.flowerShop ? CATS.find(c => c.id === level.asmr?.rewardCatId) : undefined;
        const reader = art?.library && level.mode === 'asmr_unbox' ? getSpaCat(level) : undefined;
        const painter = art?.studio && level.mode === 'asmr_clean' ? getSpaCat(level) : undefined;
        const astronomer = art?.observatory && level.mode === 'asmr_cake' ? getSpaCat(level) : undefined;
        const resident = astronomer || painter || reader || roseCat || (art?.cinema ? bathCat : undefined);
        // The grant identifies the newcomer even when a stage has no dedicated portrait.
        const newResident = adoptedCatId ? CATS.find(c => c.id === adoptedCatId) : undefined;
        const adopted = spaCat && spaCat.id === adoptedCatId;

        const mask = createUINode('WinMask', this.popupRoot);
        const shade = drawRoundedPanel(mask, 720, 1280, 0, new Color(40, 26, 18, 165), null, 0, false);
        mask.addComponent(BlockInputEvents);

        const card = createUINode('WinCard', mask);
        drawResultFrame(card, 924);
        const portraitY = 325;
        const halo = createUINode('PortraitMat', card).addComponent(Graphics);
        halo.fillColor = new Color(255, 232, 181, 192);
        halo.circle(0, portraitY, 98);
        halo.fill();
        for (const sign of (cake && adoptedCatId ? [-1] : [-1, 1])) {
            createSpriteNode(card, 'textures/a2/glint', 55, 55, sign * 164, portraitY + 38);
            createSpriteNode(card, 'textures/ui/icon_star', 44, 44, sign * (level.isDailyChallenge ? 166 : 130), portraitY - 21);
        }
        if (level.isDailyChallenge) {
            const icon = level.orderRush ? 'textures/a5/goods_matcha_cake' : 'textures/items/mystery_box';
            createSpriteNode(card, icon, 76, 76, -98, portraitY - 61);
        } else if (openingBackdrop(level)) {
            // Attach the keepsake to the edge of the portrait.
            const keepsake = createUINode('Keepsake', card);
            keepsake.setPosition(-88, portraitY - 66, 0);
            keepsake.setScale(0.68, 0.68, 1);
            const badge = firstRug ? 'bow' : level.mode === 'packing' ? 'gift'
                : level.mode === 'order_rush' ? 'bell' : level.mode === 'asmr_unbox' ? 'planter' : 'ticket';
            if (art?.box) createSpriteNode(keepsake, art.box.lid, 100, art.box.silk || art.library || art.studio || art.observatory ? 100 : 72);
            else if (art?.observatory) {
                const icon = astronomer ? 'yarn_ball' : art.service ? 'coffee_pot' : 'bell';
                createSpriteNode(keepsake, 'textures/a6/observatory/' + icon, 94, 94);
            } else if (art?.cinema) {
                const icon = bathCat ? 'book' : art.service ? 'pudding' : 'yarn_ball';
                createSpriteNode(keepsake, 'textures/a6/cinema/' + icon, 94, 94);
            } else if (art?.studio) {
                const icon = painter ? 'paw' : art.service ? 'tuna_can' : 'gift_box';
                createSpriteNode(keepsake, 'textures/a6/studio/' + icon, 94, 94);
            }
            else if (art?.music) {
                const icon = spaCat ? 'clef' : art.service ? 'pink_can' : 'book';
                createSpriteNode(keepsake, 'textures/a6/music/' + icon, 94, 94);
            }
            else if (art?.library) {
                const icon = reader ? 'tome' : art.service ? 'coffee_pot' : 'book';
                createSpriteNode(keepsake, 'textures/a6/library/' + icon, 94, 94);
            }
            else if (bathCat) createSpriteNode(keepsake, 'textures/a5/petal', 90, 90);
            else if (art?.service === 'rose') createSpriteNode(keepsake, 'textures/a6/paw_cup', 94, 94);
            else if (art?.flowerShop) createSpriteNode(keepsake, 'textures/a6/rose', 92, 92);
            else if (flowers) createSpriteNode(keepsake, 'textures/a5/can', 94, 94);
            else if (art?.service === 'tea') createSpriteNode(keepsake, 'textures/a5/chime', 97, 87);
            else if (art?.service === 'fair') createSpriteNode(keepsake, 'textures/a5/ding', 86, 86);
            else if (art?.rainbowCake) createSpriteNode(keepsake, 'textures/a5/knot', 88, 88);
            else if (firstRug || level.mode !== 'shelf') createSpriteNode(keepsake, 'textures/a2/' + badge, 97, 97);
        }
        let hero: Node;
        if (cake) {
            hero = cake;
            cake.setParent(card);
            cake.setScale(0.34, 0.34, 1);
            cake.setPosition(0, portraitY + 1, 0);
        } else {
            const portrait = firstRug ? 'textures/cats/cat_ragdoll'
                : newResident ? newResident.texture : resident ? resident.texture : flowers ? 'textures/a5/starflower'
                : bathCat?.texture || spaCat?.texture || 'textures/cats/cat_orange_happy';
            hero = createSpriteNode(card, portrait, 178, 178, 0, portraitY - 3);
        }
        let title = level.isDailyChallenge ? '今日挑战完成！'
            : level.mode === 'order_rush' ? '出餐完成！'
            : level.mode === 'packing' ? '装箱完成！'
            : level.mode === 'asmr_clean' ? '清洁完成！'
            : level.mode === 'asmr_unbox' ? '组装完成！'
            : level.mode === 'asmr_garden' ? '星愿花开了！'
            : level.mode === 'asmr_onsen' ? '温泉准备好了！'
            : level.mode === 'asmr_cake' ? '庆典蛋糕完成！'
            : '整理大成功！';
        let subInfo = level.isDailyChallenge
            ? (firstToday ? '今日首通' : '重玩奖励')
            : fmt`第 ${level.id} 关`;

        let hint = SaveManager.instance.data.stars >= 3
            ? fmt`已有 ${SaveManager.instance.data.stars} 颗星，回庄园扭蛋吧！`
            : gardenMatured > 0
                ? fmt`花圃有 ${gardenMatured} 盆成熟啦，回去收获吧！`
                : fmt`再攒 ${Math.max(0, 3 - SaveManager.instance.data.stars)} 颗星就能扭蛋啦！`;
        if (firstRug) {
            const rug = FURNITURE_LIST.find(f => f.id === 'furn_rug')!;
            title = '第一次营业成功！';
            subInfo = fmt`现有 ${SaveManager.instance.data.fish} 鱼干`;
            hint = fmt`花 ${rug.cost} 鱼干铺地毯，迎接云朵吧！`;
        } else if (bathCat) {
            title = art?.cinema ? '星空温泉准备好了！' : '樱花温泉准备好了！';
            hint = adoptedCatId === bathCat.id ? fmt`新伙伴 · ${bathCat.name}，欢迎回家！` : fmt`${bathCat.name}泡完汤，舒舒服服地睡着了。`;
        } else if (painter) {
            title = '画室天窗亮起来了！';
            hint = newResident ? '新伙伴 · 颜料，欢迎回家！' : '颜料把一缕阳光也画进了画里。';
        } else if (reader) {
            title = '典藏绘本焕然一新！';
            hint = newResident ? '新伙伴 · 墨宝，欢迎回家！' : '墨宝又翻到了最喜欢的那一页。';
        } else if (roseCat) {
            title = '玫瑰星愿花开了！';
            hint = newResident ? fmt`新伙伴 · ${roseCat.name}，欢迎回家！` : fmt`${roseCat.name}把鼻尖凑近花朵，打了个小喷嚏。`;
        } else if (flowers) {
            title = '星愿花开了！';
        } else if (spaCat) {
            title = adopted ? fmt`欢迎${spaCat.name}回家！` : '洗护完成！';
            subInfo = adopted ? fmt`${spaCat.breed} · 第 ${level.id} 关` : `${spaCat.name} · ${spaCat.breed}`;
            hint = art?.music ? '毛毛梳好啦，下一首《喵呜圆舞曲》送给你！'
                : adopted ? '谢谢你帮我洗香香，以后我就住在这里啦！' : '谢谢你，毛毛又变得软乎乎啦！';
        } else if (cake) {
            title = astronomer ? '银河庆典蛋糕完成！' : art?.rainbowCake ? '彩虹庆典蛋糕完成！' : '猫爪蛋糕完成！';
            if (astronomer) hint = '星河把最甜的一颗星留给了你。';
            if (newResident) {
                createSpriteNode(card, newResident.texture, 124, 124, 157, portraitY - 15);
                hint = fmt`新伙伴 · ${newResident.name}，欢迎回家！`;
            }
        }
        const furnishing = FURNITURE_LIST.find(f => f.id === level.asmr?.rewardFurnitureId);
        const guideRenovation = !level.isDailyChallenge && !firstRug && !adoptedCatId
            && (!level.asmr || (level.id === 11 && !replay));
        // Use the settled balance. Preserve the rug invitation, party, and special ASMR scenes.
        if (!level.isDailyChallenge && !firstRug) {
            const data = SaveManager.instance.data;
            if (newResident) {
                const room = residentHint(data, newResident.id);
                if (room) hint = room;
                else if (!bathCat && !resident && !spaCat && !cake) hint = fmt`新伙伴 · ${newResident.name}，欢迎回家！`;
            } else if (furnishing && !replay && data.ownedFurniture.includes(furnishing.id)) {
                // It may have been purchased before this level. Confirm its location only.
                hint = fmt`${furnishing.name}已在杂货铺 · ${progressHint(data.ownedFurniture.length)}`;
            } else if (guideRenovation) {
                hint = renovationHint(data, this.returnLocation?.zone, upcoming) || hint;
            }
        }
        const extraTags: string[] = [];
        if (level.isDailyChallenge) {
            if (bonusFish > 0) extraTags.push(fmt`局内+${bonusFish}`);
            hint = firstToday ? '首通奖励已到账，回庄园扭蛋吧！' : '鱼干已到账，明天再领首通奖励';
        }
        if (streakBonus > 0) extraTags.push(fmt`连胜+${streakBonus}`);
        if (zoneBonus > 0) extraTags.push(fmt`庄园+${zoneBonus}`);
        const result = !level.isDailyChallenge && !firstRug && curStreak > 1
            ? fmt`${subInfo}  ·  ${curStreak} 连胜` : subInfo;
        createLabel(card, title, 42, COLORS.textDark, 0, 182, true, 514);
        let balanceLabel: ReturnType<typeof createLabel> | undefined;
        const welcome = adoptedCatId && !firstRug;
        if (level.isDailyChallenge) {
            const ribbon = createSpriteNode(card, 'textures/shopHome/mission', 258, 64, 0, 121);
            createSpriteNode(ribbon, 'textures/ui/cat_paw_overlay', 37, 37, -69, 0);
            createLabel(ribbon, result, 26, COLORS.leafInk, 22, 1, true, 148);
        } else {
            const width = welcome || spaCat ? 510 : Math.min(510, Math.max(280, result.length * 21 + 56));
            const ribbon = createSpriteNode(card, 'textures/shopHome/mission', width, 62, 0, 121);
            balanceLabel = createLabel(ribbon, result, 26, COLORS.textDark, 0, 1, true, width - 44);
        }
        const presentPayout = drawPayout(card, -6, totalFish, earnedStars, earnedGems, extraTags);
        const hintLabel = createLabel(card, hint, 26, COLORS.leafInk, 0, -134, false, 530);
        if (isEnglish()) {
            hintLabel.enableWrapText = true;
            ensureUITransform(hintLabel.node, 530, 70);
        }

        const startScale = quickResult ? 0.96 : 0.89;
        card.setScale(startScale, startScale, 1);
        const reveal = () => {
            shade.enabled = card.active = true;
            tween(card).to(quickResult ? 0.15 : 0.24, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
            rewardBeat(hero, quickResult ? 0.04 : 0.11, quickResult);
            rewardShine(card, 0, portraitY, 186, quickResult);
            presentPayout(quickResult);
        };
        // Preserve the final shelf match and its original input shield.
        if (level.mode === 'shelf') {
            shade.enabled = card.active = false;
            tween(mask).delay(quickResult ? 0.44 : 0.62).call(reveal).start();
        } else reveal();

        const home = () => {
            this.showHome(newResident?.id);
            if (firstRug) this.homeView?.offerFirstRug();
        };
        const next = () => {
            if (level.isDailyChallenge) this.startLevelDef(getDailyChallengeLevel());
            else this.startLevel(nextId);
        };
        const visitFirst = firstRug || !!spaCat;
        const homeText = level.isDailyChallenge ? '回庄园' : firstRug ? '回杂货铺选地毯' : adopted ? fmt`带${spaCat!.name}回庄园`
            : newResident ? fmt`带${newResident.name}回家` : spaCat || level.mode === 'shelf' ? '回庄园' : '回庄园翻新';
        const nextText = visitFirst ? '继续营业' : level.isDailyChallenge ? '再挑战一次' : fmt`继续第 ${nextId} 关`;
        const watch = (onReward: () => void) =>
            this.showSimulatedAdModal(fmt`再领 ${totalFish} 鱼干`, onReward);
        const refreshHint = () => {
            const data = SaveManager.instance.data;
            if (firstRug && balanceLabel) balanceLabel.string = fmt`现有 ${data.fish} 鱼干`;
            else if (guideRenovation) {
                hintLabel.string = tr(renovationHint(data, this.returnLocation?.zone, upcoming) || hint);
            }
        };
        const preview = !visitFirst && upcoming
            ? (upcoming.id > LEVELS.length ? '无限模式 · ' : '') + MODE_LABELS[upcoming.mode].full : undefined;
        drawResultActions(card, -239, visitFirst ? homeText : nextText, visitFirst ? home : next,
            visitFirst ? nextText : homeText, visitFirst ? next : home, totalFish, watch, preview, refreshHint);
    }

    private showLosePopup(level: LevelDef, reason: string, onResume?: () => void): void {
        if (!this.popupRoot) return;
        AudioManager.instance.clearEffects('popup');
        const board = this.activeGame;
        let resolved = false;
        let watching = false;
        const available = () => !resolved && !watching && board === this.activeGame;
        const hadStreak = SaveManager.instance.data.winStreak;
        const gems = SaveManager.instance.data.gems;
        const canRevive = !!(this.activeGame && this.activeGame.revive);
        const reviveSeconds = level.mode === 'order_rush' ? 35 : 45;

        const mask = createUINode('LoseMask', this.popupRoot);
        drawRoundedPanel(mask, 720, 1280, 0, new Color(40, 26, 18, 175), null, 0, false);
        mask.addComponent(BlockInputEvents);

        const card = createUINode('LoseCard', mask);
        const inset = canRevive && !REWARDED_ADS_ENABLED ? 54 : 0;
        drawResultFrame(card, canRevive ? 876 - inset * 2 : 590);
        showPopup(mask, card);

        const portraitY = canRevive ? 305 - inset : 159;
        createSpriteNode(card, 'textures/shopHome/orangeLook', 140, 168, -30, portraitY);
        createSpriteNode(card, 'textures/walldecor/wall_clock', 84, 84, 82, portraitY + 30);
        createSpriteNode(card, 'textures/shopHome/mission', 410, 76, 0, portraitY - 132);
        createLabel(card, '差一点就完成了', 38, COLORS.textDark, 0, portraitY - 131, true, 360);
        createLabel(card, reason, 27, COLORS.textMuted, 0, portraitY - 199, false, 510);

        if (canRevive) {
            const offer = createUINode('ExtraTime', card);
            offer.setPosition(0, 8 - inset, 0);
            drawRoundedPanel(offer, 516, 122, 26, COLORS.warmPanel, COLORS.seam, 2, false);
            createLabel(offer, fmt`续关加时 ${reviveSeconds} 秒`, 35, COLORS.cranberry, 0, 21);
            const benefit = hadStreak && !level.isDailyChallenge ? fmt`保住 ${hadStreak} 连胜`
                : level.mode === 'order_rush' ? '顾客耐心回满'
                : level.mode === 'shelf' ? '解除封锁，帮你打包一组' : '保留已装好的物品';
            createLabel(offer, benefit, 25, COLORS.textMuted, 0, -26, false, 484);

            const resume = () => {
                if (resolved || board !== this.activeGame) return;
                resolved = true;
                if (mask.isValid) retirePopup(mask);
                onResume?.();
                board?.revive?.();
            };
            if (REWARDED_ADS_ENABLED) createCozyButton(card, '看广告续关', 516, 88, COLORS.gold, () => {
                if (!available() || this.transition) return;
                watching = true;
                this.showSimulatedAdModal(fmt`续关 · +${reviveSeconds} 秒`, resume);
            }, 0, -121, 30);

            const enough = gems >= 10;
            const price = enough ? fmt`10 钻石续关  ·  现有 ${gems}` : fmt`钻石不足  ·  ${gems} / 10`;
            const gemButton = createCozyButton(card, price, 516, 86, enough ? COLORS.mint : COLORS.oat, () => {
                if (!available()) return;
                if (!SaveManager.instance.spendGems(10)) {
                    spawnFloatText(mask, '签到或挑战可获钻石', 0, 483, COLORS.textDark, 25);
                    return;
                }
                AudioManager.instance.playSfx('sfx_win', 0.8);
                resume();
            }, 0, -228 + inset, 26, enough ? COLORS.textDark : COLORS.textMuted);
            if (isEnglish()) {
                const amount = gemButton.getComponentInChildren(Label)!;
                amount.node.setPosition(24, 2, 0);
                ensureUITransform(amount.node, 396, 40);
            }
            createSpriteNode(gemButton, 'textures/shopHome/gem', 50, 44, -204, 3);
        }

        const btnY = canRevive ? -343 + inset : -185;
        const preferRetry = !canRevive || (!REWARDED_ADS_ENABLED && gems < 10);
        const retry = createCozyButton(card, '放弃并重来', 248, 82, preferRetry ? COLORS.gold : COLORS.woodSlot, () => {
            if (!available()) return;
            resolved = true;
            if (!level.isDailyChallenge) SaveManager.instance.failLevel();
            if (level.isDailyChallenge) this.startLevelDef(getDailyChallengeLevel());
            else this.startLevel(level.id);
        }, 134, btnY, 26);
        if (preferRetry) guideAction(mask, retry, 248, 82);

        createCozyButton(card, '返回庄园', 248, 82, COLORS.woodSlot, () => {
            if (!available()) return;
            resolved = true;
            if (!level.isDailyChallenge) SaveManager.instance.failLevel();
            this.showHome();
        }, -134, btnY, 26);
    }

    private requestExit(): void {
        const board = this.activeGame;
        if (!board || this.hidden || this.awaitingAd || this.transition || this.exitPrompt || !this.popupRoot || this.popupRoot.children.length) return;
        if (!board.hasProgress) {
            this.showHome();
            return;
        }
        const mask = this.exitPrompt = createUINode('ExitMask', this.popupRoot);
        this.syncPause();
        drawRoundedPanel(mask, 720, 1280, 0, new Color(40, 26, 18, 155), null, 0, false);
        mask.addComponent(BlockInputEvents);
        const card = createUINode('ExitCard', mask);
        drawResultFrame(card, 524);
        showPopup(mask, card);
        createSpriteNode(card, 'textures/shopHome/orangeOffer', 126, 132, 0, 161);
        createSpriteNode(card, 'textures/shopHome/mission', 404, 80, 0, 49);
        createLabel(card, '要先回庄园吗？', 37, COLORS.textDark, 0, 50, true);
        createLabel(card, '退出后，本关需要重新开始', 27, COLORS.textMuted, 0, -27, true, 500);
        createCozyButton(card, '返回庄园', 224, 94, COLORS.woodSlot, () => {
            if (this.exitPrompt === mask) this.showHome();
        }, -140, -132, 28);
        const keepPlaying = createCozyButton(card, '继续游戏', 254, 94, COLORS.cranberry, () => {
            if (this.exitPrompt !== mask) return;
            this.exitPrompt = null;
            this.syncPause();
            retirePopup(mask);
        }, 121, -132, 31, COLORS.cream);
        guideAction(mask, keepPlaying, 254, 94);
    }

    // Credit on return, but never cover a live round, a result or an open activity sheet.
    private presentOfflineReward(): void {
        if (!this.pendingOfflineFish || !this.homeView?.canShowReturn || this.transition
            || !this.popupRoot || this.popupRoot.children.length) return;
        const fish = this.pendingOfflineFish;
        this.pendingOfflineFish = 0;
        this.showOfflineRewardPopup(fish);
    }

    private showOfflineRewardPopup(fish: number): void {
        if (!this.popupRoot) return;
        AudioManager.instance.clearEffects('popup');
        const mask = createUINode('OfflineMask', this.popupRoot);
        drawRoundedPanel(mask, 720, 1280, 0, new Color(40, 26, 18, 145), null, 0, false);
        mask.addComponent(BlockInputEvents);

        const card = createUINode('OfflineCard', mask);
        drawResultFrame(card, 700);
        showPopup(mask, card);

        rewardBeat(createSpriteNode(card, 'textures/shopHome/orangeOffer', 174, 182, 0, 206));
        for (const side of [-1, 1]) {
            createSpriteNode(card, 'textures/a2/glint', 56, 56, 125 * side, 206 + 25 * side);
        }
        createSpriteNode(card, 'textures/shopHome/mission', 404, 80, 0, 67);
        createLabel(card, '欢迎店长回来！', 38, COLORS.textDark, 0, 68, true);
        createLabel(card, '猫咪看店赚的鱼干已到账', 26, COLORS.textMuted, 0, -4, false, 520);
        const income = createSpriteNode(card, 'textures/shopHome/pill', 420, 112, 0, -88);
        rewardBeat(createSpriteNode(income, 'textures/shopHome/fish', 78, 62, -127, 0), 0.25);
        rewardShine(income, -127, 0, 49);
        createLabel(income, fmt`+${fish} 鱼干`, 44, COLORS.cranberry, 46, 0, true, 264);
        let closed = false;
        const collect = createCozyButton(card, '知道啦', 420, 86, COLORS.cranberry, () => {
            if (closed) return;
            closed = true;
            retirePopup(mask);
            if (this.homeView) this.homeView.refreshCurrency();
        }, 0, -228, 30, COLORS.cream);
        guideAction(mask, collect, 420, 86);
    }

    /**
     * Built-in rewarded ad simulation for preview/Web testing.
     * For WeChat/Douyin MiniGame release, replace this block with wx.createRewardedVideoAd / tt.createRewardedVideoAd.
     */
    private showSimulatedAdModal(desc: string, onReward: () => void, onCancel?: () => void): void {
        if (!REWARDED_ADS_ENABLED || !this.popupRoot) {
            onCancel?.();
            return;
        }
        if (this.transition || this.popupRoot.getChildByName('AdSimMask')) {
            onCancel?.();
            return;
        }
        AudioManager.instance.clearEffects('popup');
        const mask = createUINode('AdSimMask', this.popupRoot);
        drawRoundedPanel(mask, 720, 1280, 0, new Color(25, 20, 18, 195), null, 0, false);
        mask.addComponent(BlockInputEvents);

        const card = createUINode('AdCard', mask);
        drawResultFrame(card, onCancel ? 540 : 440);
        showPopup(mask, card);

        const y = onCancel ? 50 : 0;
        createSpriteNode(card, 'textures/shopHome/gift', 110, 110, 0, y + 102);
        for (const side of [-1, 1]) createSpriteNode(card, 'textures/a2/glint', 42, 42, side * 101, y + 98);
        createSpriteNode(card, 'textures/shopHome/mission', 346, 70, 0, y + 6);
        createLabel(card, '激励广告演示', 32, COLORS.textDark, 0, y + 7, true);
        createLabel(card, desc, 30, COLORS.textDark, 0, y - 64, true, 498);
        const cdLbl = createLabel(card, '2 秒后发放奖励', 25, COLORS.leafInk, 0, y - 126);

        let settled = false;
        const finish = (rewarded: boolean) => {
            if (settled || !mask.isValid || mask.parent !== this.popupRoot) return;
            settled = true;
            retirePopup(mask);
            if (rewarded) {
                AudioManager.instance.playSfx('sfx_win', 0.7);
                onReward();
            } else onCancel?.();
        };
        const countdown = tween(card)
            .delay(0.9)
            .call(() => { if (cdLbl.isValid) cdLbl.string = tr('1 秒后发放奖励'); })
            .delay(0.9)
            .call(() => finish(true))
            .start();
        if (onCancel) {
            createCozyButton(card, '取消观看', 288, 74, COLORS.woodSlot, () => {
                countdown.stop();
                finish(false);
            }, 0, -166, 26);
        }
    }
}
