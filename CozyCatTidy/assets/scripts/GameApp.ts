import { _decorator, Camera, Color, Component, Label, Layers, Node, ResolutionPolicy, screen, tween, Vec3, view } from 'cc';
import { AudioManager } from './core/AudioManager';
import { getDailyChallengeLevel, getLevelConfig } from './core/GameConfig';
import { SaveManager } from './core/SaveManager';
import { LevelDef } from './core/Types';
import { AsmrBonusGame } from './gameplay/AsmrBonusGame';
import { BistroRushGame } from './gameplay/BistroRushGame';
import { PackingGame } from './gameplay/PackingGame';
import { GameplayCallbacks, ShelfSortGame } from './gameplay/ShelfSortGame';
import { ShopHomeView } from './ui/ShopHomeView';
import {
    COLORS,
    createCozyButton,
    createLabel,
    createSpriteNode,
    createUINode,
    drawRoundedPanel,
    ensureUITransform,
    setLayerRecursive,
    spawnFloatText,
    spawnSparkles,
    UI_LAYER,
} from './ui/UIHelper';

const { ccclass } = _decorator;

interface ActiveGameInstance {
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
        // Apply SHOW_ALL responsive resolution policy so all HUD/buttons are 100% visible
        // on desktop widescreen, square split-pane, tablet, and tall mobile phones alike!
        const applyAdaptiveResolution = () => {
            view.setDesignResolutionSize(720, 1280, ResolutionPolicy.SHOW_ALL);
        };
        applyAdaptiveResolution();
        screen.on('window-resize', applyAdaptiveResolution, this);

        // Give web outer viewport a warm cream backdrop instead of black pillarboxes
        if (typeof document !== 'undefined' && document.body) {
            document.body.style.backgroundColor = '#F3E3CF';
        }

        ensureUITransform(this.node, 720, 1280);

        // Ensure UI camera renders both UI_2D and DEFAULT layers
        const cam = this.node.getComponentInChildren(Camera);
        if (cam) {
            cam.visibility = Layers.BitMask.UI_2D | Layers.BitMask.UI_3D | Layers.BitMask.DEFAULT;
        }

        this.contentRoot = createUINode('ContentRoot', this.node);
        ensureUITransform(this.contentRoot, 720, 1280);

        this.popupRoot = createUINode('PopupRoot', this.node);
        ensureUITransform(this.popupRoot, 720, 1280);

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
            this.popupRoot.removeAllChildren();
        }
    }

    public showHome(): void {
        this.clearActiveView();
        AudioManager.instance.setBgmTrack('cozy');
        this.homeView = new ShopHomeView(this.contentRoot!, {
            onPlayLevel: (levelId: number) => this.startLevel(levelId),
            onPlayDailyChallenge: () => this.startLevelDef(getDailyChallengeLevel()),
            onWatchAd: (desc, onReward) => this.showSimulatedAdModal(desc, onReward),
        });
        this.ensureAllLayers();
    }

    public startLevel(levelId: number): void {
        this.startLevelDef(getLevelConfig(levelId));
    }

    public startLevelDef(level: LevelDef): void {
        this.clearActiveView();
        this.currentLevel = level;

        const cbs: GameplayCallbacks = {
            onWin: (bonusFish: number) => {
                this.showWinPopup(level, bonusFish);
                this.ensureAllLayers();
            },
            onLose: (reason: string) => {
                this.showLosePopup(level, reason);
                this.ensureAllLayers();
            },
            onBackHome: () => this.showHome(),
            onWatchAd: (desc, onReward) => {
                this.showSimulatedAdModal(desc, onReward);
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

    private showWinPopup(level: LevelDef, bonusFish: number): void {
        if (!this.popupRoot) return;
        let totalFish = 0;
        let streakBonus = 0;
        let zoneBonus = 0;
        let gardenMatured = 0;
        let earnedStars = 0;
        let earnedGems = 0;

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
        }
        const curStreak = SaveManager.instance.data.winStreak;

        const mask = createUINode('WinMask', this.popupRoot);
        drawRoundedPanel(mask, 720, 1280, 0, new Color(40, 26, 18, 165), null, 0, false);

        const card = createUINode('WinCard', mask);
        drawRoundedPanel(card, 580, 720, 36, COLORS.cream, COLORS.outline, 5, true);
        card.setScale(0.75, 0.75, 1);
        tween(card).to(0.24, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();

        spawnSparkles(mask, 0, 180, 20, '#FFD452');
        createSpriteNode(card, 'textures/cats/cat_orange_happy', 164, 164, 0, 232);
        createLabel(card, level.isDailyChallenge ? '⭐ 今日限定挑战通关！' : '✨ 整理大成功！', 34, COLORS.textDark, 0, 114, true);
        const subInfo = level.isDailyChallenge
            ? `首通狂享：⭐+${earnedStars}星 · 💎+${earnedGems}钻石`
            : `${level.title} 通关 · 🔥 ${curStreak}连胜 · ⭐+${earnedStars}星`;
        createLabel(card, subInfo, 20, new Color(216, 92, 46, 255), 0, 68, true, 530);

        const gachaHint = SaveManager.instance.data.stars >= 3
            ? `🌟 已攒够 ${SaveManager.instance.data.stars} 颗星！可回庄园抽【星愿扭蛋】~`
            : gardenMatured > 0
                ? `🌱 花圃有 ${gardenMatured} 株植物成熟啦！回庄园采摘吧~`
                : `⭐ 再集 ${Math.max(0, 3 - SaveManager.instance.data.stars)} 颗星即可免费抽【星愿扭蛋】墙面挂饰！`;
        createLabel(card, gachaHint, 18, new Color(68, 146, 94, 255), 0, 28, true, 520);

        // Reward pill (spacious so icon never overlaps "+")
        const rewBox = createUINode('RewardBox', card);
        rewBox.setPosition(0, -34, 0);
        drawRoundedPanel(rewBox, 480, 82, 24, COLORS.warmPanel, COLORS.outline, 3.5, false);
        createSpriteNode(rewBox, 'textures/ui/icon_fish', 50, 50, -184, 0);
        const extraTags: string[] = [];
        if (streakBonus > 0) extraTags.push(`连胜+${streakBonus}`);
        if (zoneBonus > 0) extraTags.push(`庄园+${zoneBonus}`);
        const tagStr = extraTags.length > 0 ? ` (${extraTags.join('/')})` : '';
        createLabel(rewBox, `+${totalFish} 小鱼干${tagStr}`, 23, COLORS.textDark, 22, 0, true, 360);

        // Double reward AD button
        createCozyButton(
            card,
            `看广告双倍领取 (+${totalFish} 鱼干)`,
            450,
            76,
            COLORS.gold,
            () => {
                this.showSimulatedAdModal(`双倍领取 +${totalFish} 小鱼干`, () => {
                    SaveManager.instance.addFish(totalFish);
                    if (level.isDailyChallenge) this.showHome();
                    else this.startLevel(level.id + 1);
                });
            },
            0,
            -142,
            23
        );

        createCozyButton(
            card,
            level.isDailyChallenge ? '再来重温挑战' : `下一关 (第${level.id + 1}关)`,
            234,
            74,
            COLORS.pink,
            () => {
                if (level.isDailyChallenge) this.startLevelDef(getDailyChallengeLevel());
                else this.startLevel(level.id + 1);
            },
            118,
            -252,
            24,
            COLORS.white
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
            24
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
        drawRoundedPanel(card, 576, canRevive ? 670 : 520, 34, COLORS.cream, COLORS.outline, 5, true);
        card.setScale(0.8, 0.8, 1);
        tween(card).to(0.2, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();

        const topOff = canRevive ? 70 : 0;
        createSpriteNode(card, 'textures/cats/cat_orange', 144, 144, 0, 145 + topOff);
        createLabel(card, '差一点点就整理好啦~', 31, COLORS.textDark, 0, 42 + topOff, true);
        const loseMsg = hadStreak > 0
            ? `${reason}\n🔥 当前 ${hadStreak} 连胜危急！立刻续关即可保住连胜！`
            : reason;
        createLabel(card, loseMsg, 20, new Color(206, 86, 46, 255), 0, -18 + topOff, true, 500);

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
        drawRoundedPanel(card, 540, 440, 32, COLORS.cream, COLORS.outline, 5, true);

        createSpriteNode(card, 'textures/cats/cat_orange_happy', 140, 140, 0, 115);
        createLabel(card, '欢迎店长回来！', 32, COLORS.textDark, 0, 16, true);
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
    private showSimulatedAdModal(desc: string, onReward: () => void): void {
        if (!this.popupRoot) return;
        const mask = createUINode('AdSimMask', this.popupRoot);
        drawRoundedPanel(mask, 720, 1280, 0, new Color(25, 20, 18, 195), null, 0, false);

        const card = createUINode('AdCard', mask);
        drawRoundedPanel(card, 540, 390, 30, COLORS.cream, COLORS.outline, 4.5, true);

        createLabel(card, '🎬 激励广告演示（可对接微信/抖音SDK）', 23, COLORS.textMuted, 0, 116, true);
        createLabel(card, desc, 28, COLORS.textDark, 0, 44, true, 480);
        const cdLbl: Label = createLabel(card, '正在发放奖励：2 秒...', 24, new Color(224, 126, 52, 255), 0, -28, true);

        tween(card)
            .delay(0.9)
            .call(() => { if (cdLbl.isValid) cdLbl.string = '正在发放奖励：1 秒...'; })
            .delay(0.9)
            .call(() => {
                if (mask.isValid) mask.destroy();
                AudioManager.instance.playSfx('sfx_win', 0.7);
                onReward();
            })
            .start();
    }
}
