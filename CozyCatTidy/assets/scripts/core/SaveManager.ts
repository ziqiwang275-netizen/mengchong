import { sys } from 'cc';
import {
    CAT_HATS,
    CATS,
    DAILY_CHALLENGE_REWARDS,
    DAILY_TASKS,
    FURNITURE_LIST,
    GARDEN_CROPS,
    getTodayDateKey,
    MANOR_ZONES,
    MILESTONE_CHESTS,
    PARTY_CAT_ID,
    PARTY_LEVEL,
    PROSPERITY_TIERS,
    ROOM_FLOOR_STYLES,
    ROOM_THEMES,
    ROOM_WALL_STYLES,
    SEVEN_DAY_REWARDS,
    WALL_DECORS,
} from './GameConfig';
import { DailyTaskDef, MilestoneChestDef, SaveData, SevenDayRewardDef } from './Types';

const SAVE_KEY = 'cozy_cat_tidy_save_v3';
const AFFECTION_STEP = 20;
const AFFECTION_MAX_LEVEL = 5;
const AFFECTION_CAP = 100;
const OFFLINE_FACTOR = 0.25;

function validLevel(id: number): boolean {
    return Number.isSafeInteger(id) && id > 0;
}

// Old saves may point home at a replay. Keep their unlocked range without
// inventing clears or paying first-clear rewards for gaps in the history.
function unlockedThrough(start: number, completed: number[]): number {
    let frontier = validLevel(start) ? start : 1;
    if (!completed.includes(frontier)) return frontier;
    const cleared = new Set(completed);
    while (cleared.has(frontier) && frontier < Number.MAX_SAFE_INTEGER) frontier++;
    return frontier;
}

function completedFirstStage(levels: number[]): boolean {
    for (let id = 1; id <= PARTY_LEVEL; id++) {
        if (levels.indexOf(id) < 0) return false;
    }
    return true;
}

export class SaveManager {
    public static readonly spinCost = 3;
    private static _instance: SaveManager | null = null;
    public data: SaveData;
    private readBlocked = false;
    private retryAt = 0;
    private retryDelay = 2000;

    public get storageIssue(): 'read' | 'write' | null {
        return this.readBlocked ? 'read' : this.retryAt ? 'write' : null;
    }

    public static get instance(): SaveManager {
        if (!this._instance) {
            this._instance = new SaveManager();
        }
        return this._instance;
    }

    private constructor() {
        this.data = this.load();
    }

    private createDefault(): SaveData {
        return {
            currentLevel: 1,
            maxUnlockedLevel: 1,
            fish: 50, // Calibrated v7 starting balance for smooth 12-zone economy curve
            stars: 0,
            gems: 20,
            winStreak: 0,
            bestWinStreak: 0,
            totalMatches: 0,
            totalPets: 0,
            totalHarvests: 0,
            claimedTasks: [],
            claimedChests: [],
            packingHintConfirmed: false,
            firstRugGuideSkipped: false,
            props: {
                undo: 3,
                magnet: 2,
                extraSlot: 2,
                shuffle: 3,
            },
            unlockedCats: ['cat_orange'],
            ownedFurniture: ['furn_counter'],
            furnitureStyleIndex: { furn_counter: 0 },
            furniturePos: {},
            ownedHats: [],
            catEquippedHat: {},
            ownedThemes: ['theme_morning'],
            activeThemeId: 'theme_morning',
            gardenPlots: [
                { cropId: 'crop_catnip', progress: 0 }, // 1 starter sprout planted to teach Magic Garden!
                { cropId: null, progress: 0 },
                { cropId: null, progress: 0 },
                { cropId: null, progress: 0 },
            ],
            roomWallStyle: {},
            roomFloorStyle: {},
            ownedRoomFinishes: [],
            ownedWallDecor: [],
            catAffection: { cat_orange: 10 },
            totalWishesFulfilled: 0,
            totalGachaSpins: 0,
            viewedZoneStories: [],
            totalRushOrdersServed: 0,
            checkInDaysClaimed: 0,
            lastCheckInDate: '',
            lastDailyChallengeDate: '',
            bgmEnabled: true,
            sfxEnabled: true,
            asmrPureMode: false,
            noAdsPurchased: false,
            lastOnlineTimestamp: Date.now(),
            completedLevels: [],
            firstPartySeen: false,
        };
    }

    private load(): SaveData {
        try {
            this.readBlocked = false;
            this.retryAt = 0;
            this.retryDelay = 2000;
            const raw = sys.localStorage.getItem(SAVE_KEY);
            if (raw == null || raw === '') return this.createDefault();
            const parsed = JSON.parse(raw);
            if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw Error('Invalid save');
            const def = this.createDefault();
            // Keep the rest of a returning player's progress if one collection is damaged.
            // Creator's loose spread transform treats a Set as one array element.
            const ids = (value: unknown, fallback: string[] = []): string[] => {
                if (!Array.isArray(value)) return fallback;
                const unique = Array.from(new Set<string>(value.filter(id => typeof id === 'string' && id)));
                return unique.length || !value.length ? unique : fallback;
            };
            const completedLevels: number[] = Array.isArray(parsed.completedLevels)
                ? Array.from(new Set<number>(parsed.completedLevels.filter(validLevel))) : [];
            const gardenPlots = Array.isArray(parsed.gardenPlots) ? def.gardenPlots.map((_, i) => {
                const plot = parsed.gardenPlots[i];
                const crop = GARDEN_CROPS.find(c => c.id === plot?.cropId);
                if (!crop) return { cropId: null, progress: 0 };
                const progress = Number.isSafeInteger(plot.progress) ? plot.progress : 0;
                return { cropId: crop.id, progress: Math.max(0, Math.min(progress, crop.levelsToGrow)) };
            }) : def.gardenPlots;
            const frontier = unlockedThrough(validLevel(parsed.maxUnlockedLevel)
                ? parsed.maxUnlockedLevel : parsed.currentLevel, completedLevels);
            const restored: SaveData = {
                ...def,
                ...parsed,
                currentLevel: frontier,
                maxUnlockedLevel: frontier,
                completedLevels,
                firstPartySeen: parsed.firstPartySeen ?? completedFirstStage(completedLevels),
                // Existing profiles predate this tutorial. Never interrupt a returning player.
                firstRugGuideSkipped: parsed.firstRugGuideSkipped ?? true,
                props: { ...def.props, ...(parsed.props || {}) },
                roomWallStyle: { ...def.roomWallStyle, ...(parsed.roomWallStyle || {}) },
                roomFloorStyle: { ...def.roomFloorStyle, ...(parsed.roomFloorStyle || {}) },
                claimedTasks: ids(parsed.claimedTasks),
                claimedChests: ids(parsed.claimedChests),
                unlockedCats: ids(parsed.unlockedCats, def.unlockedCats),
                ownedFurniture: ids(parsed.ownedFurniture, def.ownedFurniture),
                ownedHats: ids(parsed.ownedHats),
                ownedThemes: ids(parsed.ownedThemes, def.ownedThemes),
                furnitureStyleIndex: { ...def.furnitureStyleIndex, ...parsed.furnitureStyleIndex },
                furniturePos: { ...parsed.furniturePos },
                catEquippedHat: { ...parsed.catEquippedHat },
                ownedRoomFinishes: ids(parsed.ownedRoomFinishes),
                ownedWallDecor: ids(parsed.ownedWallDecor),
                viewedZoneStories: ids(parsed.viewedZoneStories),
                catAffection: { ...def.catAffection, ...(parsed.catAffection || {}) },
                gardenPlots,
            };
            // Recover integer strings from old saves without concatenating future rewards.
            const count = (value: unknown): number => {
                const n = typeof value === 'string' && /^[0-9]+$/.test(value) ? Number(value) : value;
                return typeof n === 'number' && Number.isSafeInteger(n) && n >= 0 ? n : 0;
            };
            for (const key of ['fish', 'stars', 'gems', 'winStreak', 'bestWinStreak', 'totalMatches',
                'totalPets', 'totalHarvests', 'totalWishesFulfilled', 'totalGachaSpins',
                'totalRushOrdersServed', 'checkInDaysClaimed'] as const) {
                restored[key] = count(restored[key]);
            }
            for (const key of ['undo', 'magnet', 'extraSlot', 'shuffle'] as const) {
                restored.props[key] = count(restored.props[key]);
            }
            for (const id of Object.keys(restored.catAffection)) {
                restored.catAffection[id] = count(restored.catAffection[id]);
            }
            restored.lastOnlineTimestamp = count(restored.lastOnlineTimestamp) || def.lastOnlineTimestamp;
            return restored;
        } catch {
            // A fallback session must never overwrite a profile we could not read.
            this.readBlocked = true;
            return this.createDefault();
        }
    }

    public toggleSound(channel: 'music' | 'effects' | 'pure'): void {
        const d = this.data;
        const music = d.bgmEnabled && !d.asmrPureMode;
        const pure = d.asmrPureMode && d.sfxEnabled;
        if (channel === 'pure' && !pure) {
            // Keep music as the return preference. Legacy pure + effects off was silent.
            if (d.asmrPureMode) d.bgmEnabled = false;
            if (!d.sfxEnabled) d.restoreSfxOff = true;
            d.sfxEnabled = d.asmrPureMode = true;
        } else {
            if (channel === 'pure') d.sfxEnabled = !d.restoreSfxOff;
            else {
                // Changing one switch keeps the other channel exactly as heard.
                d.bgmEnabled = channel === 'music' ? !music : music;
                if (channel === 'effects') d.sfxEnabled = !d.sfxEnabled;
            }
            delete d.restoreSfxOff;
            d.asmrPureMode = false;
        }
        this.save();
    }

    public flushIfDue(): void {
        if (Date.now() >= (this.retryAt || this.data.lastOnlineTimestamp + 60000)) this.save();
    }

    public save(): void {
        if (this.readBlocked) return;
        const now = Date.now();
        this.data.lastOnlineTimestamp = now;
        try {
            sys.localStorage.setItem(SAVE_KEY, JSON.stringify(this.data));
            this.retryAt = 0;
            this.retryDelay = 2000;
        } catch {
            // Retry the latest state without replaying an award or purchase.
            this.retryAt = now + this.retryDelay;
            this.retryDelay = Math.min(30000, this.retryDelay * 2);
        }
    }

    public addFish(amount: number): void {
        this.data.fish = Math.max(0, this.data.fish + Math.round(amount));
        this.save();
    }

    // Purchases persist the debit and the item together, never a debit alone.
    private debitFish(amount: number): boolean {
        if (this.data.fish < amount) return false;
        this.data.fish -= amount;
        return true;
    }

    public spendFish(amount: number): boolean {
        if (!this.debitFish(amount)) return false;
        this.save();
        return true;
    }

    public addGems(amount: number): void {
        this.data.gems = Math.max(0, this.data.gems + Math.round(amount));
        this.save();
    }

    public spendGems(amount: number): boolean {
        if (this.data.gems < amount) return false;
        this.data.gems -= amount;
        this.save();
        return true;
    }

    public getUnlockedZoneCount(): number {
        const owned = this.data.ownedFurniture.length;
        return Math.max(1, MANOR_ZONES.filter(z => owned >= z.unlockFurnitureCount).length);
    }

    /**
     * Prosperity income multiplier (v7 12-zone calibrated): each newly unlocked zone boosts
     * level fish earnings by +20% (1.00x -> 3.20x across all 12 zones) so pure active play
     * stays smoothly balanced at 1.2 ~ 5.0 levels per furniture piece from Zone 1 to Zone 12!
     */
    public getZoneRewardMultiplier(): number {
        return 1 + (this.getUnlockedZoneCount() - 1) * 0.2;
    }

    public getOfflineFishCap(): number {
        const caps = [160, 260, 400, 580, 800, 1000, 1200, 1400, 1600, 1800, 2000, 2200];
        return caps[Math.min(caps.length - 1, this.getUnlockedZoneCount() - 1)];
    }

    public getProsperityInfo(): {
        score: number;
        level: number;
        title: string;
        badgeIcon: string;
        nextMinScore: number;
        progressPct: number;
    } {
        const d = this.data;
        let affLevels = 0;
        for (const cid of d.unlockedCats) {
            affLevels += this.getCatAffectionLevel(cid);
        }
        const score =
            d.ownedFurniture.length * 20 +
            d.ownedRoomFinishes.length * 12 +
            d.ownedWallDecor.length * 25 +
            d.unlockedCats.length * 15 +
            affLevels * 6 +
            d.ownedHats.length * 10 +
            Math.max(0, d.ownedThemes.length - 1) * 15;

        let cur = PROSPERITY_TIERS[0];
        let next = PROSPERITY_TIERS[1] || cur;
        for (let i = 0; i < PROSPERITY_TIERS.length; i++) {
            if (score >= PROSPERITY_TIERS[i].minScore) {
                cur = PROSPERITY_TIERS[i];
                next = PROSPERITY_TIERS[i + 1] || PROSPERITY_TIERS[i];
            }
        }
        const span = Math.max(1, next.minScore - cur.minScore);
        const progressPct = next === cur ? 1 : Math.min(1, (score - cur.minScore) / span);
        return {
            score,
            level: cur.level,
            title: cur.title,
            badgeIcon: cur.badgeIcon,
            nextMinScore: next.minScore,
            progressPct,
        };
    }

    // ==================== v6 7-DAY LOGIN CHECK-IN & DAILY CHALLENGE ====================
    public canClaimTodayCheckIn(): boolean {
        return this.data.lastCheckInDate !== getTodayDateKey();
    }

    public getNextCheckInDay(): number {
        return (this.data.checkInDaysClaimed % 7) + 1;
    }

    public claimTodayCheckIn(): SevenDayRewardDef | null {
        const today = getTodayDateKey();
        if (this.data.lastCheckInDate === today) return null;
        const day = this.getNextCheckInDay();
        const reward = SEVEN_DAY_REWARDS.find(r => r.day === day) || SEVEN_DAY_REWARDS[0];

        this.data.lastCheckInDate = today;
        this.data.checkInDaysClaimed += 1;
        this.data.fish += reward.fish;
        this.data.gems += reward.gems;
        this.data.stars += reward.stars;
        if (reward.prop && reward.propCount) {
            this.data.props[reward.prop] += reward.propCount;
        }
        if (reward.freeFinish) {
            const { zoneId, kind, styleId } = reward.freeFinish;
            const key = `${zoneId}_${kind}_${styleId}`;
            if (this.data.ownedRoomFinishes.indexOf(key) === -1) {
                this.data.ownedRoomFinishes.push(key);
            }
        }
        this.save();
        return reward;
    }

    public isDailyChallengeDoneToday(): boolean {
        return this.data.lastDailyChallengeDate === getTodayDateKey();
    }

    public completeDailyChallenge(bonusFish: number): {
        firstToday: boolean;
        totalFish: number;
        earnedStars: number;
        earnedGems: number;
    } {
        const today = getTodayDateKey();
        const firstToday = this.data.lastDailyChallengeDate !== today;
        const { fish: base, stars: earnedStars, gems: earnedGems } = firstToday
            ? DAILY_CHALLENGE_REWARDS.first : DAILY_CHALLENGE_REWARDS.replay;
        const zoneScaled = Math.round((base + bonusFish) * this.getZoneRewardMultiplier());

        this.data.lastDailyChallengeDate = today;
        this.data.fish += zoneScaled;
        this.data.stars += earnedStars;
        this.data.gems += earnedGems;
        this.save();
        return { firstToday, totalFish: zoneScaled, earnedStars, earnedGems };
    }

    public recordMatch(count = 1): void {
        this.data.totalMatches += count;
        this.save();
    }

    public recordPet(catId: string, fulfilledWish: boolean) {
        this.data.totalPets += 1;
        if (fulfilledWish) return this.recordWishFulfilled(catId, 10);
        this.data.fish += 1;
        return this.addCatAffection(catId, 2);
    }

    public getWinStreakTier(): number {
        return Math.min(3, this.data.winStreak);
    }

    public canPlayLevel(id: number): boolean {
        return validLevel(id) && (id <= this.data.maxUnlockedLevel || this.data.completedLevels.includes(id));
    }

    public completeLevel(levelId: number, rewardFish: number) {
        // Balanced win streak bonus: +10% per tier (up to +30%) + Manor Zone Prosperity bonus (+20% per extra zone, up to +220%!)
        const streakBonus = Math.round(rewardFish * this.getWinStreakTier() * 0.1);
        const zoneBonus = Math.round(rewardFish * (this.getZoneRewardMultiplier() - 1));
        const total = rewardFish + streakBonus + zoneBonus;
        const firstClear = this.data.completedLevels.indexOf(levelId) === -1;
        const earnedStars = firstClear ? 2 : 1;

        this.data.fish += total;
        this.data.stars += earnedStars;
        const earnedGems = firstClear && levelId % 5 === 0 ? 5 : 0;
        this.data.gems += earnedGems;
        this.data.winStreak += 1;
        if (this.data.winStreak > this.data.bestWinStreak) {
            this.data.bestWinStreak = this.data.winStreak;
        }
        if (firstClear) {
            this.data.completedLevels.push(levelId);
        }
        // Persist the cat, milestone and rewards in one write before any skippable animation.
        const newPartyCat = levelId === PARTY_LEVEL && this.data.unlockedCats.indexOf(PARTY_CAT_ID) < 0;
        if (newPartyCat) this.data.unlockedCats.push(PARTY_CAT_ID);
        const firstParty = firstClear && levelId >= 1 && levelId <= PARTY_LEVEL
            && !this.data.firstPartySeen && completedFirstStage(this.data.completedLevels);
        if (firstParty) this.data.firstPartySeen = true;
        if (firstClear && levelId >= this.data.maxUnlockedLevel) {
            this.data.maxUnlockedLevel = unlockedThrough(Math.min(levelId + 1, Number.MAX_SAFE_INTEGER), this.data.completedLevels);
        }
        this.data.currentLevel = this.data.maxUnlockedLevel;

        // Every completed level advances all planted Magic Garden crops by +1!
        let gardenMatured = 0;
        for (const plot of this.data.gardenPlots) {
            if (!plot.cropId) continue;
            const crop = GARDEN_CROPS.find(c => c.id === plot.cropId);
            if (!crop) continue;
            if (plot.progress < crop.levelsToGrow) {
                plot.progress = Math.min(crop.levelsToGrow, plot.progress + 1);
                if (plot.progress >= crop.levelsToGrow) gardenMatured++;
            }
        }

        this.save();
        return { streakBonus, zoneBonus, gardenMatured, earnedStars, earnedGems, firstParty, newPartyCat };
    }

    public get needsFirstRug(): boolean {
        const d = this.data;
        return !d.firstRugGuideSkipped && d.completedLevels.length === 1 && d.completedLevels[0] === 1
            && d.ownedFurniture.indexOf('furn_rug') === -1 && d.unlockedCats.indexOf('cat_ragdoll') === -1;
    }

    public skipFirstRug(): void {
        if (!this.needsFirstRug) return;
        this.data.firstRugGuideSkipped = true;
        this.save();
    }

    public failLevel(): void {
        this.data.winStreak = 0;
        this.save();
    }

    private addCat(catId: string): boolean {
        if (this.data.unlockedCats.includes(catId)) return false;
        this.data.unlockedCats.push(catId);
        return true;
    }

    public unlockCat(catId: string): boolean {
        if (!this.addCat(catId)) return false;
        this.save();
        return true;
    }

    public buyFurniture(furnId: string, styleIdx = 0): { ok: boolean; unlockedCat?: string; newlyUnlockedZone?: string } {
        const def = FURNITURE_LIST.find(f => f.id === furnId);
        if (!def) return { ok: false };
        if (this.data.ownedFurniture.indexOf(furnId) !== -1) return { ok: true };
        // Store payment together with ownership and style, even if the game closes during construction.
        if (!this.debitFish(def.cost)) return { ok: false };

        const prevCount = this.data.ownedFurniture.length;
        this.data.ownedFurniture.push(furnId);
        this.data.furnitureStyleIndex[furnId] = styleIdx;
        const newCount = this.data.ownedFurniture.length;

        let unlockedCat: string | undefined;
        if (def.attractCatId && this.addCat(def.attractCatId)) {
            unlockedCat = def.attractCatId;
        }

        let newlyUnlockedZone: string | undefined;
        for (const z of MANOR_ZONES) {
            if (z.unlockFurnitureCount > 0 && prevCount < z.unlockFurnitureCount && newCount >= z.unlockFurnitureCount) {
                newlyUnlockedZone = z.name;
                break;
            }
        }

        this.save();
        return { ok: true, unlockedCat, newlyUnlockedZone };
    }

    public grantFurnitureFree(furnId: string): string | undefined {
        const def = FURNITURE_LIST.find(f => f.id === furnId);
        if (!def) return undefined;
        if (this.data.ownedFurniture.indexOf(furnId) === -1) {
            this.data.ownedFurniture.push(furnId);
            this.data.furnitureStyleIndex[furnId] = 0;
        }
        let unlockedCat: string | undefined;
        if (def.attractCatId && this.addCat(def.attractCatId)) {
            unlockedCat = def.attractCatId;
        }
        this.save();
        return unlockedCat;
    }

    public cycleFurnitureStyle(furnId: string): number {
        const def = FURNITURE_LIST.find(f => f.id === furnId);
        if (!def || def.styles.length === 0) return 0;
        const cur = this.data.furnitureStyleIndex[furnId] || 0;
        const next = (cur + 1) % def.styles.length;
        this.data.furnitureStyleIndex[furnId] = next;
        this.save();
        return next;
    }

    public setFurniturePos(furnId: string, x: number, y: number, shopHeight?: number): void {
        this.data.furniturePos[furnId] = { x: Math.round(x), y: Math.round(y), shopHeight };
        this.save();
    }

    // ==================== CAT WARDROBE ====================
    public buyHat(hatId: string): boolean {
        const def = CAT_HATS.find(h => h.id === hatId);
        if (!def) return false;
        if (this.data.ownedHats.indexOf(hatId) !== -1) return true;
        if (!this.debitFish(def.cost)) return false;
        this.data.ownedHats.push(hatId);
        this.save();
        return true;
    }

    public equipHat(catId: string, hatId: string | null): void {
        if (!hatId) {
            delete this.data.catEquippedHat[catId];
        } else {
            this.data.catEquippedHat[catId] = hatId;
        }
        this.save();
    }

    // ==================== ROOM ATMOSPHERE THEMES ====================
    public buyOrEquipTheme(themeId: string): boolean {
        const def = ROOM_THEMES.find(t => t.id === themeId);
        if (!def) return false;
        if (this.data.ownedThemes.indexOf(themeId) === -1) {
            if (!this.debitFish(def.cost)) return false;
            this.data.ownedThemes.push(themeId);
        }
        this.data.activeThemeId = themeId;
        this.save();
        return true;
    }

    // ==================== MAGIC GARDEN ====================
    public plantCrop(plotIndex: number, cropId: string): boolean {
        const plot = this.data.gardenPlots[plotIndex];
        const crop = GARDEN_CROPS.find(c => c.id === cropId);
        if (!plot || !crop || plot.cropId !== null) return false;
        if (!this.debitFish(crop.seedCost)) return false;
        plot.cropId = cropId;
        plot.progress = 0;
        this.save();
        return true;
    }

    public harvestPlot(plotIndex: number): { fish: number; prop?: string; cropName: string } | null {
        const plot = this.data.gardenPlots[plotIndex];
        if (!plot || !plot.cropId) return null;
        const crop = GARDEN_CROPS.find(c => c.id === plot.cropId);
        if (!crop || plot.progress < crop.levelsToGrow) return null;

        this.data.fish += crop.rewardFish;
        if (crop.rewardProp) {
            this.data.props[crop.rewardProp] += 1;
        }
        this.data.totalHarvests += 1;
        plot.cropId = null;
        plot.progress = 0;
        this.save();
        return { fish: crop.rewardFish, prop: crop.rewardProp, cropName: crop.name };
    }

    public getReadyGardenCount(): number {
        let cnt = 0;
        for (const plot of this.data.gardenPlots) {
            if (!plot.cropId) continue;
            const crop = GARDEN_CROPS.find(c => c.id === plot.cropId);
            if (crop && plot.progress >= crop.levelsToGrow) cnt++;
        }
        return cnt;
    }

    // ==================== TASKS & CHESTS ====================
    // ==================== v4 ROOM HARD-RENOVATION (WALLPAPER & FLOOR) ====================
    public buyOrEquipRoomFinish(zoneId: string, kind: 'wall' | 'floor', styleId: string): boolean {
        const list = kind === 'wall' ? ROOM_WALL_STYLES : ROOM_FLOOR_STYLES;
        const def = list.find(x => x.id === styleId);
        if (!def) return false;
        const key = `${zoneId}_${kind}_${styleId}`;
        if (styleId !== 'default' && this.data.ownedRoomFinishes.indexOf(key) === -1) {
            if (!this.debitFish(def.cost)) return false;
            this.data.ownedRoomFinishes.push(key);
        }
        if (kind === 'wall') {
            this.data.roomWallStyle[zoneId] = styleId;
        } else {
            this.data.roomFloorStyle[zoneId] = styleId;
        }
        this.save();
        return true;
    }

    public ownsRoomFinish(zoneId: string, kind: 'wall' | 'floor', styleId: string): boolean {
        if (styleId === 'default') return true;
        return this.data.ownedRoomFinishes.indexOf(`${zoneId}_${kind}_${styleId}`) !== -1;
    }

    // ==================== v4 CAT AFFECTION & WISHES ====================
    public getCatAffectionLevel(catId: string): number {
        const xp = this.data.catAffection[catId] || 0;
        return Math.min(AFFECTION_MAX_LEVEL, 1 + Math.floor(xp / AFFECTION_STEP));
    }

    private catRate(cat: typeof CATS[number], level: number): number {
        const hatBoost = this.data.catEquippedHat[cat.id] ? 1.2 : 1.0;
        return cat.fishPerMin * hatBoost * (1 + (level - 1) * 0.15);
    }

    public catGrowth(cat: typeof CATS[number]) {
        const xp = this.data.catAffection[cat.id] || 0;
        const level = this.getCatAffectionLevel(cat.id);
        const maxLevel = level === AFFECTION_MAX_LEVEL;
        const remaining = maxLevel ? 0 : level * AFFECTION_STEP - xp;
        // Per-cat estimate only. Settlement rounds down after pooling all cats.
        const rate = Math.round((this.catRate(cat, level) * OFFLINE_FACTOR + Number.EPSILON) * 100) / 100;
        return { level, remaining, rate, maxLevel, full: xp >= AFFECTION_CAP,
            fraction: maxLevel ? 1 : 1 - remaining / AFFECTION_STEP };
    }

    public addCatAffection(catId: string, delta: number): { level: number; leveledUp: boolean } {
        const prevLv = this.getCatAffectionLevel(catId);
        const cur = this.data.catAffection[catId] || 0;
        this.data.catAffection[catId] = Math.min(AFFECTION_CAP, cur + delta);
        const nextLv = this.getCatAffectionLevel(catId);
        this.save();
        return { level: nextLv, leveledUp: nextLv > prevLv };
    }

    public recordWishFulfilled(catId: string, bonusFish: number): { level: number; leveledUp: boolean } {
        this.data.totalWishesFulfilled += 1;
        this.data.fish += bonusFish;
        return this.addCatAffection(catId, 10);
    }

    public recordRushOrderServed(count = 1): void {
        this.data.totalRushOrdersServed += count;
        this.data.totalMatches += count;
        this.save();
    }

    public markZoneStoryViewed(zoneId: string, rewardFish: number): boolean {
        if (this.data.viewedZoneStories.indexOf(zoneId) !== -1) return false;
        this.data.viewedZoneStories.push(zoneId);
        this.data.fish += rewardFish;
        this.save();
        return true;
    }

    // ==================== v4 STAR GACHA MACHINE (3 STARS / SPIN) ====================
    public spinStarGacha(): {
        ok: boolean;
        kind?: 'wall_decor' | 'fish_bag' | 'prop_pack';
        title?: string;
        desc?: string;
        wallDecorId?: string;
    } {
        if (this.data.stars < SaveManager.spinCost) return { ok: false };
        this.data.stars -= SaveManager.spinCost;
        this.data.totalGachaSpins += 1;

        const unownedWall = WALL_DECORS.filter(w => this.data.ownedWallDecor.indexOf(w.id) === -1);
        const roll = Math.random();

        if (unownedWall.length > 0 && roll < 0.55) {
            const pick = unownedWall[Math.floor(Math.random() * unownedWall.length)];
            this.data.ownedWallDecor.push(pick.id);
            this.save();
            return {
                ok: true,
                kind: 'wall_decor',
                title: `限定挂饰 · ${pick.name}`,
                desc: pick.desc,
                wallDecorId: pick.id,
            };
        }

        if (roll < 0.80) {
            const fishBonus = Math.round((95 + Math.floor(Math.random() * 65)) * Math.min(2, this.getZoneRewardMultiplier()));
            this.data.fish += fishBonus;
            this.save();
            return {
                ok: true,
                kind: 'fish_bag',
                title: `鱼干礼袋 · +${fishBonus} 鱼干`,
                desc: '鱼干已收好',
            };
        }

        this.data.props.magnet += 1;
        this.data.props.extraSlot += 1;
        this.save();
        return {
            ok: true,
            kind: 'prop_pack',
            title: '营业道具礼盒',
            desc: '魔法打包 ×1 · 加收纳筐 ×1',
        };
    }

    public getTaskProgress(task: DailyTaskDef): number {
        switch (task.metric) {
            case 'pets': return this.data.totalPets;
            case 'matches': return this.data.totalMatches;
            case 'furniture': return this.data.ownedFurniture.length;
            case 'levels': return this.data.completedLevels.length;
            case 'harvests': return this.data.totalHarvests;
            case 'hats': return this.data.ownedHats.length;
            case 'wishes': return this.data.totalWishesFulfilled;
            case 'gacha': return this.data.totalGachaSpins;
        }
    }

    public getClaimableTaskCount(): number {
        let cnt = 0;
        for (const t of DAILY_TASKS) {
            if (this.data.claimedTasks.indexOf(t.id) === -1 && this.getTaskProgress(t) >= t.target) {
                cnt++;
            }
        }
        return cnt;
    }

    public claimTask(taskId: string): DailyTaskDef | null {
        const task = DAILY_TASKS.find(t => t.id === taskId);
        if (!task) return null;
        if (this.data.claimedTasks.indexOf(taskId) !== -1) return null;
        if (this.getTaskProgress(task) < task.target) return null;

        this.data.claimedTasks.push(taskId);
        this.data.fish += task.rewardFish;
        if (task.rewardProp) {
            this.data.props[task.rewardProp] += 1;
        }
        this.save();
        return task;
    }

    public getNextClaimableChest(): MilestoneChestDef | null {
        const owned = this.data.ownedFurniture.length;
        for (const ch of MILESTONE_CHESTS) {
            if (this.data.claimedChests.indexOf(ch.id) === -1 && owned >= ch.requiredFurniture) {
                return ch;
            }
        }
        return null;
    }

    public claimMilestoneChest(chestId: string): MilestoneChestDef | null {
        const ch = MILESTONE_CHESTS.find(c => c.id === chestId);
        if (!ch) return null;
        if (this.data.claimedChests.indexOf(chestId) !== -1) return null;
        if (this.data.ownedFurniture.length < ch.requiredFurniture) return null;

        this.data.claimedChests.push(chestId);
        this.data.fish += ch.rewardFish;
        this.data.props.magnet += ch.rewardMagnet;
        this.data.props.extraSlot += ch.rewardExtraSlot;
        this.save();
        return ch;
    }

    public claimOfflineEarnings(): number {
        const now = Date.now();
        const last = this.data.lastOnlineTimestamp;
        const elapsedMin = Number.isFinite(last) && last > 0
            ? Math.min(120, Math.floor((now - last) / 60000)) : 0;
        // Close even a short visit. It must not accrue minutes while the game is open.
        if (elapsedMin < 2) {
            if (last !== now) this.save();
            return 0;
        }
        let rate = 0;
        for (const catId of this.data.unlockedCats) {
            const c = CATS.find(x => x.id === catId);
            if (!c) continue;
            rate += this.catRate(c, this.getCatAffectionLevel(catId));
        }
        const cap = this.getOfflineFishCap();
        const earned = Math.min(cap, Math.floor(elapsedMin * rate * OFFLINE_FACTOR));
        this.addFish(earned);
        return earned;
    }
}
