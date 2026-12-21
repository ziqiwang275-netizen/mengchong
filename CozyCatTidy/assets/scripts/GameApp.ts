import { _decorator, BlockInputEvents, Camera, director, Game, game, Color, Component, Graphics, Label, Layers, Node, ResolutionPolicy, screen, tween, Vec3, view } from 'cc';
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
import { ShopHomeView } from './ui/ShopHomeView';
import { showFirstParty } from './ui/CakeParty';
import {
    applyLayout,
    COLORS,
    createCozyButton,
    createLabel,
    createSpriteNode,
    createUINode,
    drawRoundedPanel,
    drawPaperPanel,
    ensureUITransform,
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
    private contentRoot: Node | null = null;
    private popupRoot: Node | null = null;

    private homeView: ShopHomeView | null = null;
    private activeGame: ActiveGameInstance | null = null;
    private currentLevel: LevelDef | null = null;

    protected start(): void {
        screen.on('window-resize', this.refreshLayout, this);
        game.on(Game.EVENT_SHOW, this.refreshLayout, this);
        game.on(Game.EVENT_HIDE, this.cancelGesture, this);

        // Give web outer viewport a warm cream backdrop instead of black pillarboxes
        if (typeof document !== 'undefined' && document.body) {
            document.body.style.backgroundColor = '#F3E3CF';
        }


        // Ensure UI camera renders both UI_2D and DEFAULT layers
        const cam = this.node.getComponentInChildren(Camera);
        if (cam) {
            cam.visibility = Layers.BitMask.UI_2D | Layers.BitMask.UI_3D | Layers.BitMask.DEFAULT;
        }

        this.contentRoot = createUINode('ContentRoot', this.node);
        ensureUITransform(this.contentRoot, 720, 1280);

        this.popupRoot = createUINode('PopupRoot', this.node);
        ensureUITransform(this.popupRoot, 720, 1280);

        this.refreshLayout();
        AudioManager.instance.init(this.node);

        // Unlock web audio on first pointer interaction
        this.node.once(Node.EventType.TOUCH_START, () => {
            AudioManager.instance.refreshBgm();
        });

        this.showHome();

        // Check offline cat shop earnings
        const offlineFish = SaveManager.instance.claimOfflineEarnings();
        if (offlineFish > 0) {
            this.showOfflineRewardPopup(offlineFish);
        }
    }

    protected onDestroy(): void {
        screen.off('window-resize', this.refreshLayout, this);
        game.off(Game.EVENT_SHOW, this.refreshLayout, this);
        game.off(Game.EVENT_HIDE, this.cancelGesture, this);
    }

    private cancelGesture(): void {
        this.homeView?.cancelGesture();
        this.activeGame?.cancelGesture?.();
    }

    private refreshLayout(): void {
        this.cancelGesture();
        if (!this.contentRoot || !this.popupRoot) return;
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
        for (const root of [this.contentRoot, this.popupRoot]) {
            root.setPosition(m.dx, m.dy, 0);
            applyLayout(root, m);
        }
    }

    protected update(dt: number): void {
        if (this.homeView) {
            this.homeView.update(dt);
        }
        if (this.activeGame) {
            this.activeGame.update(dt);
        }
    }

    private ensureAllLayers(): void {
        if (this.contentRoot) setLayerRecursive(this.contentRoot, UI_LAYER);
        if (this.popupRoot) setLayerRecursive(this.popupRoot, UI_LAYER);
    }

    private clearActiveView(): void {
        if (this.homeView) {
            this.homeView.destroy();
            this.homeView = null;
        }
        if (this.activeGame) {
            this.activeGame.destroy();
            this.activeGame = null;
        }
        if (this.popupRoot) {
            this.popupRoot.destroyAllChildren();
            this.popupRoot.removeAllChildren();
        }
        AssetManager.beginView();
    }

    public showHome(welcomeCatId?: string): void {
        this.clearActiveView();
        AudioManager.instance.setBgmTrack('cozy');
        this.homeView = new ShopHomeView(this.contentRoot!, {
            onPlayLevel: (levelId: number) => this.startLevel(levelId),
            onPlayDailyChallenge: () => this.startLevelDef(getDailyChallengeLevel()),
            onWatchAd: (desc, onReward) => this.showSimulatedAdModal(desc, onReward),
        });
        if (welcomeCatId) this.homeView.welcomeCat(welcomeCatId);
        this.ensureAllLayers();
    }

    public startLevel(levelId: number): void {
        this.startLevelDef(getLevelConfig(levelId));
    }

    public startLevelDef(level: LevelDef): void {
        // Leaving a pending invitation to play is an explicit skip. Closing the shop is not.
        SaveManager.instance.skipFirstRug();
        this.clearActiveView();
        this.currentLevel = level;

        const cbs: GameplayCallbacks = {
            onWin: (bonusFish: number, adoptedCatId?: string) => {
                this.showWinPopup(level, bonusFish, adoptedCatId);
                this.ensureAllLayers();
            },
            onLose: (reason: string) => {
                this.showLosePopup(level, reason);
                this.ensureAllLayers();
            },
            onBackHome: () => this.showHome(),
            onWatchAd: (desc, onReward, onCancel) => {
                this.showSimulatedAdModal(desc, onReward, onCancel);
                this.ensureAllLayers();
            },
        };

        if (level.mode === 'shelf') {
            AudioManager.instance.setBgmTrack(level.isDailyChallenge ? 'rush' : 'cozy');
            this.activeGame = new ShelfSortGame(this.contentRoot!, level, cbs);
        } else if (level.mode === 'packing') {
            AudioManager.instance.setBgmTrack('cozy');
            this.activeGame = new PackingGame(this.contentRoot!, level, cbs);
        } else if (level.mode === 'order_rush') {
            AudioManager.instance.setBgmTrack('rush');
            this.activeGame = new BistroRushGame(this.contentRoot!, level, cbs);
        } else {
            AudioManager.instance.setBgmTrack('cozy');
            this.activeGame = new AsmrBonusGame(this.contentRoot!, level, cbs);
        }
        this.ensureAllLayers();
    }

    private showWinPopup(level: LevelDef, bonusFish: number, adoptedCatId?: string): void {
        if (!this.popupRoot) return;
        let totalFish = 0;
        let streakBonus = 0;
        let zoneBonus = 0;
        let gardenMatured = 0;
        let earnedStars = 0;
        let earnedGems = 0;
        const cake = this.activeGame instanceof AsmrBonusGame ? this.activeGame.finishedCake : undefined;

        if (level.isDailyChallenge) {
            const dc = SaveManager.instance.completeDailyChallenge(bonusFish);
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
            totalFish = baseAndBonus + streakBonus + zoneBonus;
            if (res.newPartyCat) adoptedCatId = PARTY_CAT_ID;
            if (res.firstParty) {
                showFirstParty(this.popupRoot, {
                    cake, newCatId: adoptedCatId, fish: totalFish, stars: earnedStars,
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
        const adopted = spaCat && spaCat.id === adoptedCatId;

        const mask = createUINode('WinMask', this.popupRoot);
        drawRoundedPanel(mask, 720, 1280, 0, new Color(40, 26, 18, 165), null, 0, false);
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
            if (art?.box) createSpriteNode(card, art.box.lid, 100, art.box.silk ? 100 : 72, -234, 313);
            else if (bathCat) createSpriteNode(card, 'textures/a5/petal', 90, 90, -234, 313);
            else if (flowers) createSpriteNode(card, 'textures/a5/can', 94, 94, -234, 313);
            else if (art?.service === 'tea') createSpriteNode(card, 'textures/a5/chime', 97, 87, -234, 313);
            else if (art?.service === 'fair') createSpriteNode(card, 'textures/a5/ding', 86, 86, -234, 313);
            else if (art?.rainbowCake) createSpriteNode(card, 'textures/a5/knot', 88, 88, -234, 313);
            else createSpriteNode(card, 'textures/a2/' + badge, 97, 97, -234, 313);
        }
        card.setScale(0.75, 0.75, 1);
        tween(card).to(0.24, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();

        spawnSparkles(mask, 0, 180, 20, '#FFD452');
        if (cake) {
            cake.setParent(card);
            cake.setScale(0.34, 0.34, 1);
            cake.setPosition(0, 236, 0);
        } else {
            const portrait = flowers ? 'textures/a5/starflower' : bathCat?.texture || spaCat?.texture || 'textures/cats/cat_orange_happy';
            createSpriteNode(card, portrait, 164, 164, 0, 232);
        }
        let title = level.isDailyChallenge ? '今日限定挑战通关！'
            : level.mode === 'order_rush' ? '出餐完成！'
            : level.mode === 'packing' ? '装箱完成！'
            : '整理大成功！';
        let subInfo = level.isDailyChallenge
            ? `首通奖励  ·  星星 +${earnedStars}  ·  钻石 +${earnedGems}`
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
            title = '樱花温泉准备好了！';
            hint = adoptedCatId === bathCat.id ? `新伙伴 · ${bathCat.name}，欢迎回家！` : `${bathCat.name}泡完汤，舒舒服服地睡着了。`;
        } else if (flowers) {
            title = '星愿花开了！';
        } else if (spaCat) {
            title = adopted ? '欢迎回家！' : '洗护完成！';
            subInfo = `${spaCat.name}  ·  ${spaCat.breed}   |   ${curStreak} 连胜  ·  星星 +${earnedStars}`;
            hint = adopted ? '谢谢你帮我洗香香，以后我就住在这里啦！' : '谢谢你，毛毛又变得软乎乎啦！';
        } else if (cake) {
            title = art?.rainbowCake ? '彩虹庆典蛋糕完成！' : '猫爪蛋糕完成！';
            if (adoptedCatId) {
                const cat = CATS.find(c => c.id === adoptedCatId)!;
                createSpriteNode(card, cat.texture, 124, 124, 157, 220);
                hint = `新伙伴 · ${cat.name}  已入住庄园！`;
            }
        }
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
            const home = () => this.showHome(adopted ? adoptedCatId : undefined);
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
            '回庄园翻新',
            204,
            74,
            COLORS.mint,
            () => this.showHome(),
            -120,
            -252,
            26
        );
    }

    private showLosePopup(level: LevelDef, reason: string): void {
        if (!this.popupRoot) return;
        const hadStreak = SaveManager.instance.data.winStreak;
        const gems = SaveManager.instance.data.gems;
        const canRevive = !!(this.activeGame && this.activeGame.revive);

        const mask = createUINode('LoseMask', this.popupRoot);
        drawRoundedPanel(mask, 720, 1280, 0, new Color(40, 26, 18, 175), null, 0, false);

        const card = createUINode('LoseCard', mask);
        drawPaperPanel(card, 576, canRevive ? 670 : 520, 34);
        card.setScale(0.8, 0.8, 1);
        tween(card).to(0.2, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();

        const topOff = canRevive ? 70 : 0;
        createSpriteNode(card, 'textures/cats/cat_orange', 144, 144, 0, 145 + topOff);
        createLabel(card, '差一点点就整理好啦~', 36, COLORS.textDark, 0, 42 + topOff, true);
        const loseMsg = hadStreak > 0
            ? `${reason}\n续关即可保住当前 ${hadStreak} 连胜！`
            : reason;
        createLabel(card, loseMsg, 24, COLORS.cranberry, 0, -18 + topOff, true, 500);

        if (canRevive) {
            createCozyButton(
                card,
                `🎬 看广告保连胜续关 (+45秒)`,
                466,
                74,
                COLORS.gold,
                () => {
                    this.showSimulatedAdModal('🔥 保住连胜续关 (+45秒)', () => {
                        if (mask.isValid) mask.destroy();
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
                `💎 花 10 钻石续关（当前持有 ${gems}💎）`,
                466,
                68,
                hasEnoughGems ? new Color(188, 224, 252, 255) : new Color(216, 208, 200, 255),
                () => {
                    if (!SaveManager.instance.spendGems(10)) {
                        spawnFloatText(this.popupRoot!, '钻石不足 10 颗！可通过七日签到/今日挑战免费领💎~', 0, 180, COLORS.textDark, 20);
                        return;
                    }
                    if (mask.isValid) mask.destroy();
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
        const mask = createUINode('OfflineMask', this.popupRoot);
        drawRoundedPanel(mask, 720, 1280, 0, new Color(40, 26, 18, 145), null, 0, false);

        const card = createUINode('OfflineCard', mask);
        drawPaperPanel(card, 540, 440, 32);

        createSpriteNode(card, 'textures/cats/cat_orange_happy', 140, 140, 0, 115);
        createLabel(card, '欢迎店长回来！', 36, COLORS.textDark, 0, 16, true);
        createLabel(card, `猫咪们乖乖看店赚了 +${fish} 小鱼干~`, 24, COLORS.textMuted, 0, -34, true);
        createCozyButton(card, '开心收下', 240, 72, COLORS.gold, () => {
            mask.destroy();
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
        const mask = createUINode('AdSimMask', this.popupRoot);
        drawRoundedPanel(mask, 720, 1280, 0, new Color(25, 20, 18, 195), null, 0, false);
        mask.addComponent(BlockInputEvents);

        const card = createUINode('AdCard', mask);
        drawPaperPanel(card, 540, 390, 30);

        createLabel(card, '激励广告演示', 32, COLORS.textDark, 0, 116, true);
        createLabel(card, desc, 28, COLORS.textDark, 0, 44, true, 480);
        const cdLbl: Label = createLabel(card, '正在发放奖励：2 秒...', 24, new Color(224, 126, 52, 255), 0, -28, true);

        const countdown = tween(card)
            .delay(0.9)
            .call(() => { if (cdLbl.isValid) cdLbl.string = '正在发放奖励：1 秒...'; })
            .delay(0.9)
            .call(() => {
                if (mask.isValid) mask.destroy();
                AudioManager.instance.playSfx('sfx_win', 0.7);
                onReward();
            })
            .start();
        if (onCancel) {
            createCozyButton(card, '取消观看', 216, 66, COLORS.warmPanel, () => {
                countdown.stop();
                mask.destroy();
                onCancel();
            }, 0, -116, 23);
        }
    }
}
