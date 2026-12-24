// 6D-1. node tools/regression_economy.cjs [--quick | --details base [seed]]
// Run the current game modules in memory. No player storage, Cocos runtime or network.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require(process.env.TYPESCRIPT_PATH || (process.platform === 'darwin'
    ? '/Applications/Cocos/Creator/3.8.8/CocosCreator.app/Contents/Resources/app.asar.unpacked/node_modules/typescript'
    : 'C:/ProgramData/cocos/editors/Creator/3.8.8/resources/app.asar.unpacked/node_modules/typescript'));

let now, randomState;
const storage = new Map();
const modules = { cc: { sys: { localStorage: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
} } } };
class SimDate extends Date {
    constructor(...args) { super(...(args.length ? args : [now])); }
    static now() { return now; }
}
// Mulberry32. Only the loaded modules see the simulated clock and seeded random stream.
const math = Object.create(Math);
math.random = () => {
    randomState = (randomState + 0x6D2B79F5) >>> 0;
    let t = Math.imul(randomState ^ (randomState >>> 15), 1 | randomState);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
function load(name) {
    const file = path.join(__dirname, '../CozyCatTidy/assets/scripts/core', name + '.ts');
    const js = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
        target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS,
    } }).outputText;
    const exports = modules[name] = {};
    new Function('exports', 'require', 'Math', 'Date', js)(exports, id => modules[path.basename(id)], math, SimDate);
    return exports;
}
function fresh(seed) {
    storage.clear();
    now = new Date(2026, 0, 1, 12).getTime();
    randomState = seed;
    return new SaveManager();
}
const { getLevelConfig, MANOR_ZONES: zones, FURNITURE_LIST: furniture, CATS, DAILY_TASKS,
    ZONE_STORIES, MILESTONE_CHESTS: chests, CAT_HATS, ROOM_THEMES, PARTY_LEVEL, getSpaCat, WALL_DECORS } = load('GameConfig');
const { SaveManager } = load('SaveManager');

const profiles = {
    pure: { pure: true }, base: {}, low: { noStreak: true }, like: { expensive: true },
    lite: { vip: 12, fever: 1, tip: 4 }, high: { vip: 120, fever: 8, tip: 12, fast: true },
    extra: { extras: true }, visit: { sparse: true }, ad: { double: true },
    farm: { farm: true }, days: { days: true }, replay: { replay: true },
    spin: { spin: true }, side: { farm: true, spin: true },
    full: { days: true, challenge: true, farm: true, spin: true },
};
const checkpoints = [15, 30, 35, 45, 60, 90, 120];
// Assumptions about play, not recorded player behavior. Three VIP orders and four
// fever matches on order shelves, no packing speed bonus. Failed attempts earn nothing.
function estimatedBonus(level, o) {
    if (level.asmr) return 12;
    if (level.packing) return 18 + (level.packing.insulatedCell ? 6 : 0)
        + (o.fast && level.packing.timeLimit > 0 ? 12 : 0);
    if (level.orderRush) return level.orderRush.targetOrders * (o.tip ?? 8);
    const s = level.shelf;
    return (s.hasOrders ? (o.vip ?? 54) + (o.fever ?? 4) * 5 : 0) + (s.hasGoldenItems ? 10 : 0) + (s.hasMystery ? 4 : 0);
}
function recordProgress(save, level) {
    const s = level.shelf;
    if (s) save.recordMatch(Math.min(s.itemTypes * s.triplesPerType,
        Math.max(3, Math.floor((s.rows * s.cols * s.layers * 3 - 4) / 3))));
    if (level.packing) save.recordMatch(2);
    if (level.orderRush) save.recordRushOrderServed(level.orderRush.targetOrders);
}
function cadence(pieces, end) {
    const wins = new Set(pieces.filter(p => p.win > 0 && p.win <= end).map(p => p.win));
    let gap = 0, longest = 0;
    for (let i = 1; i <= end; i++) {
        gap = wins.has(i) ? 0 : gap + 1;
        longest = Math.max(longest, gap);
    }
    return { feedbackWins: wins.size, longest };
}

function simulate(profile, seed = 1) {
    const o = profiles[profile];
    const save = fresh(seed), d = save.data;
    const ledger = { start: d.fish, level: 0, bonus: 0, streak: 0, zone: 0, tasks: 0,
        chest: 0, story: 0, ad: 0, harvest: 0, spin: 0, login: 0, offline: 0,
        challenge: 0, furniture: 0, cosmetics: 0, seeds: 0 };
    let stars = d.stars, gems = d.gems, win = 0, levelId = 0, day = 1, atLogin = false;
    const opened = {}, cats = {}, pieces = [], snapshots = {};
    function account(source, action) {
        const before = d.fish;
        const result = action();
        ledger[source] += d.fish - before;
        return result;
    }
    function observe() {
        for (const id of d.unlockedCats) cats[id] ??= win;
        for (const z of zones) {
            if (d.ownedFurniture.length >= z.unlockFurnitureCount) opened[z.id] ??= win;
        }
        assert.equal(save.getUnlockedZoneCount(), Object.keys(opened).length);
    }
    function acquired(id, source, cost) {
        assert.equal(d.ownedFurniture.at(-1), id);
        pieces.push({ win, levelId, day, atLogin, id, name: furniture.find(f => f.id === id).name, source, cost });
        observe();
    }
    function claim() {
        if (o.pure) return;
        account('tasks', () => DAILY_TASKS.forEach(t => save.claimTask(t.id)));
        account('chest', () => {
            let chest;
            while ((chest = save.getNextClaimableChest())) {
                assert.ok(save.claimMilestoneChest(chest.id));
                assert.equal(save.claimMilestoneChest(chest.id), null);
            }
        });
        account('story', () => {
            for (const story of ZONE_STORIES) {
                if (story.zoneId in opened) save.markZoneStoryViewed(story.zoneId, story.rewardFish);
            }
        });
    }
    function shop() {
        claim();
        // The home UI restricts shopping to open rooms. SaveManager alone does not.
        while (pieces.length < furniture.length) {
            const list = furniture.filter(f => f.zone in opened && !d.ownedFurniture.includes(f.id)
                && (win >= 3 || f.id !== 'furn_plant'));
            if (o.expensive && win > 1) list.sort((a, b) => b.cost - a.cost);
            const next = list[0];
            if (!next || d.fish < next.cost) break;
            assert.ok(save.buyFurniture(next.id).ok);
            ledger.furniture -= next.cost;
            acquired(next.id, 'buy', next.cost);
            claim();
        }
    }
    function dayStart() {
        if (win) {
            day++;
            now += 86400000;
            const cap = save.getOfflineFishCap();
            const offline = account('offline', () => save.claimOfflineEarnings());
            assert.ok(offline > 0 && offline <= cap);
            assert.equal(save.claimOfflineEarnings(), 0);
        }
        const reward = account('login', () => save.claimTodayCheckIn());
        stars += reward.stars;
        gems += reward.gems;
        assert.equal(save.claimTodayCheckIn(), null);
        if (o.challenge) {
            const result = account('challenge', () => save.completeDailyChallenge(80));
            assert.ok(result.firstToday);
            stars += 3;
            gems += 10;
        }
        if (win) shop(); // count purchases before playing as of the last completed win
    }
    function sideActivities() {
        if (o.farm) account('harvest', () => {
            for (let i = 0; i < 2; i++) save.harvestPlot(i);
        });
        if (o.spin) account('spin', () => {
            while (stars >= SaveManager.spinCost) {
                assert.ok(save.spinStarGacha().ok);
                stars -= SaveManager.spinCost;
            }
        });
        if (o.farm) account('seeds', () => {
            for (let i = 0; i < 2; i++) save.plantCrop(i, 'crop_catnip');
        });
        if (o.extras) account('cosmetics', () => {
            if (win >= 7) save.buyHat(CAT_HATS[0].id);
            if (win >= 12) save.buyOrEquipRoomFinish('shop', 'wall', 'sweet_pink');
            if (win >= 16) save.buyOrEquipRoomFinish('shop', 'floor', 'cream_tile');
            if (win >= 23) save.buyOrEquipTheme(ROOM_THEMES[1].id);
        });
    }

    function settle(level, repeat) {
        const gift = level.asmr?.rewardFurnitureId;
        if (gift) {
            const owned = d.ownedFurniture.includes(gift);
            save.grantFurnitureFree(gift);
            if (!owned) acquired(gift, 'gift', 0);
        }
        if (level.asmr?.rewardCatId && level.id !== PARTY_LEVEL) save.unlockCat(level.asmr.rewardCatId);
        recordProgress(save, level);
        const bonus = estimatedBonus(level, o), amount = level.rewardFish + bonus;
        const tier = Math.min(3, d.winStreak);
        const multiplier = 1 + (Object.keys(opened).length - 1) * 0.2;
        const result = save.completeLevel(level.id, amount);
        assert.equal(result.streakBonus, Math.round(amount * tier * 0.1));
        assert.equal(result.zoneBonus, Math.round(amount * (multiplier - 1)));
        assert.equal(result.earnedStars, repeat ? 1 : 2);
        assert.equal(result.earnedGems, !repeat && level.id % 5 === 0 ? 5 : 0);
        assert.equal(d.currentLevel, repeat ? 62 : level.id + 1);
        assert.equal(d.maxUnlockedLevel, d.currentLevel);
        stars += result.earnedStars;
        gems += result.earnedGems;
        ledger.level += level.rewardFish;
        ledger.bonus += bonus;
        ledger.zone += result.zoneBonus;
        ledger.streak += result.streakBonus;
        observe();
        if (o.double && win % 5 === 0) {
            account('ad', () => save.addFish(amount + result.zoneBonus + result.streakBonus));
            // This profile chooses to continue after collecting the extra fish, except for party and spa visits.
            return result.firstParty || (level.mode === 'asmr_spa' && !!getSpaCat(level));
        }
        return !o.sparse || win === 1 || win % 5 === 0;
    }
    function snapshot() {
        return { win, levelId, day, atLogin, furniture: pieces.length, zones: Object.keys(opened).length,
            cats: d.unlockedCats.length, fish: d.fish, stars, gems, ledger: { ...ledger } };
    }
    function check() {
        assert.equal(d.fish, Object.values(ledger).reduce((a, b) => a + b, 0));
        assert.equal(d.stars, stars);
        assert.equal(d.gems, gems);
        assert.ok(d.fish >= 0 && stars >= 0 && gems >= 0);
        assert.equal(d.ownedFurniture.length, pieces.length);
        assert.equal(new Set(d.ownedFurniture).size, pieces.length);
        assert.equal(new Set(d.unlockedCats).size, d.unlockedCats.length);
        assert.equal(new Set(d.ownedWallDecor).size, d.ownedWallDecor.length);
        if (!snapshots.complete && pieces.length === furniture.length) snapshots.complete = snapshot();
    }

    assert.deepEqual(d.ownedFurniture, ['furn_counter']);
    acquired('furn_counter', 'start', 0);
    while (win < 360) {
        if (o.days && win % 5 === 0) {
            atLogin = true;
            dayStart();
            check();
            atLogin = false;
        }
        if (win && (o.noStreak || win % 5 === 0)) save.failLevel();
        save.skipFirstRug();
        win++;
        // After L61, replay L1..60, then resume L62 from home. Snapshots use wins.
        const repeat = o.replay && win > 61 && win <= 121;
        levelId = repeat ? win - 61 : d.currentLevel;
        const home = settle(getLevelConfig(levelId), repeat);
        if (home) {
            sideActivities();
            shop();
        }
        check();
        if (checkpoints.includes(win) || (o.replay && [61, 121, 122].includes(win))) {
            snapshots[win] = snapshot();
            assert.deepEqual(new SaveManager().data, d);
        }
        if (snapshots.complete) {
            const after = win - snapshots.complete.win;
            if (after === 30 || after === 60) snapshots['plus' + after] = snapshot();
            if (after >= 60 && win >= 120) break;
        }
    }
    assert.ok(snapshots.plus60, 'Missing full set or post-completion window');
    assert.equal(Object.keys(opened).length, 12);
    assert.equal(pieces.length, 60);
    assert.equal(ledger.furniture, -64560);
    assert.equal(ledger.cosmetics, o.extras ? -605 : 0);
    assert.equal(Object.keys(cats).length, 20);
    const waits = CATS.map(c => {
        const room = opened[c.zone], arrival = cats[c.id];
        assert.ok(Number.isInteger(room) && Number.isInteger(arrival));
        return { name: c.name, arrival, room, wait: Math.max(0, room - arrival) };
    });
    const finish = snapshots.complete.win;
    // The win-60 checkpoint precedes any next-day login with 60 prior wins.
    const fixedPieces = pieces.slice(0, snapshots[60].furniture);
    return { profile, seed, snapshots, opened, pieces, waits,
        fixed: cadence(fixedPieces, Math.min(60, finish)), overall: cadence(pieces, finish) };
}

// Existing v3 claims refer to permanent IDs, including when two rooms open on upgrade.
function legacyMilestones() {
    const old = [4, 9, 14, 19, 24, 29, 34, 39, 44, 49, 54, 60];
    const gates = [4, 9, 14, 19, 23, 28, 31, 34, 37, 41, 45, 60];
    assert.deepEqual(zones.map(z => z.unlockFurnitureCount), [0, ...gates.slice(0, -1)]);
    assert.deepEqual(chests.map(c => c.id), old.map(n => 'chest_' + n));
    assert.deepEqual(chests.map(c => c.requiredFurniture), gates);
    assert.deepEqual(chests.map(c => c.rewardFish), [100, 160, 220, 290, 360, 440, 530, 640, 760, 900, 1100, 1600]);
    for (let n = 0; n <= furniture.length; n++) {
        const d = fresh(1).data;
        d.ownedFurniture = furniture.slice(0, n).map(f => f.id);
        if (n >= 3) {
            d.furnitureStyleIndex.furn_plant = 2;
            d.furniturePos.furn_plant = { x: -520, y: -1090 };
        }
        d.claimedChests = chests.filter((c, i) => old[i] <= n).map(c => c.id);
        d.viewedZoneStories = zones.filter((z, i) => !i || old[i - 1] <= n).map(z => z.id);
        const raw = JSON.stringify(d);
        storage.set('cozy_cat_tidy_save_v3', raw);
        const save = new SaveManager();
        assert.deepEqual(save.data, d);
        assert.equal(storage.get('cozy_cat_tidy_save_v3'), raw);
        assert.equal(save.getUnlockedZoneCount(), 1 + gates.slice(0, -1).filter(g => g <= n).length);
        let fish = d.fish, magnet = d.props.magnet, slot = d.props.extraSlot;
        for (const [i, chest] of chests.entries()) {
            if (gates[i] <= n && n < old[i]) {
                assert.equal(save.getNextClaimableChest().id, chest.id);
                assert.equal(save.claimMilestoneChest(chest.id), chest);
                fish += chest.rewardFish;
                magnet += chest.rewardMagnet;
                slot += chest.rewardExtraSlot;
            }
            assert.equal(save.claimMilestoneChest(chest.id), null);
        }
        for (const story of ZONE_STORIES) {
            const zone = zones.find(z => z.id === story.zoneId);
            if (zone.unlockFurnitureCount > n) continue;
            const newlyOpen = !d.viewedZoneStories.includes(zone.id);
            assert.equal(save.markZoneStoryViewed(zone.id, story.rewardFish), newlyOpen);
            if (newlyOpen) fish += story.rewardFish;
            assert.equal(save.markZoneStoryViewed(zone.id, story.rewardFish), false);
        }
        const reload = new SaveManager();
        assert.equal(reload.getNextClaimableChest(), null);
        assert.deepEqual(reload.data, save.data);
        assert.deepEqual([reload.data.fish, reload.data.props.magnet, reload.data.props.extraSlot], [fish, magnet, slot]);
    }
    // Skip the next catalog item and buy a different style in any open room.
    for (const [i, zone] of zones.entries()) {
        if (i < 5) continue;
        const save = fresh(1), d = save.data, n = zone.unlockFurnitureCount - 1;
        d.ownedFurniture = furniture.slice(0, n).map(f => f.id);
        d.claimedChests = chests.slice(0, i - 1).map(c => c.id);
        const other = furniture.slice(n + 1).find(f => zones.slice(0, i).some(z => z.id === f.zone));
        d.fish = other.cost;
        assert.equal(save.getNextClaimableChest(), null);
        assert.equal(save.buyFurniture(other.id, 2).newlyUnlockedZone, zone.name);
        const reload = new SaveManager();
        assert.equal(reload.data.fish, 0);
        assert.equal(reload.data.furnitureStyleIndex[other.id], 2);
        assert(!reload.data.ownedFurniture.includes(furniture[n].id));
        assert.equal(reload.getNextClaimableChest().id, chests[i - 1].id);
    }
    console.log('[PASS] 6D-3A: 61 legacy inventories, stable IDs, one-time grants and 7 out-of-order unlocks');
}

// 6D-3B: exercise the real v3 load and claim path, including the furniture count
// on either side of every cap change. A cap limits the payout, never the balance.
function offlineEarnings() {
    const cat = CATS.find(c => c.id === 'cat_orange');
    const pet = fresh(1);
    for (const [xp, level, remaining, fraction, rate] of [
        [0, 1, 20, 0, 0.5], [10, 1, 10, 0.5, 0.5], [19, 1, 1, 0.95, 0.5],
        [20, 2, 20, 0, 0.58], [40, 3, 20, 0, 0.65], [60, 4, 20, 0, 0.73],
        [79, 4, 1, 0.95, 0.73], [80, 5, 0, 1, 0.8], [100, 5, 0, 1, 0.8],
    ]) {
        pet.data.catAffection[cat.id] = xp;
        assert.deepEqual(pet.catGrowth(cat), { level, remaining, fraction, rate, maxLevel: xp >= 80, full: xp === 100 });
    }
    pet.data.catAffection[cat.id] = 18;
    assert.deepEqual(pet.addCatAffection(cat.id, 2), {level: 2, leveledUp: true});
    pet.data.catAffection[cat.id] = 74;
    assert.deepEqual(pet.recordWishFulfilled(cat.id, 10), {level: 5, leveledUp: true});
    assert.equal(pet.data.catAffection[cat.id], 84);
    pet.data.catAffection[cat.id] = 99;
    assert.equal(pet.recordWishFulfilled(cat.id, 10).leveledUp, false);
    assert.equal(new SaveManager().data.catAffection[cat.id], 100);
    pet.data.catEquippedHat[cat.id] = 'hat_beret';
    assert.equal(pet.catGrowth(cat).rate, 0.96);
    console.log('[PASS] Album: affection tiers, pet, wish, level cap vs XP cap, v3 reload and hat');
    const caps = [160, 260, 400, 580, 800, 1000, 1200, 1400, 1600, 1800, 2000, 2200];
    assert.deepEqual(CATS.map(c => c.fishPerMin), [2, 3, 4, 4, 5, 6, 7, 7, 8, 9, 10, 11, 12, 14, 15, 16, 17, 18, 19, 20]);
    for (let n = 0; n <= furniture.length; n++) {
        const d = fresh(1).data;
        d.fish = 5000;
        d.ownedFurniture = furniture.slice(0, n).map(f => f.id);
        d.unlockedCats = CATS.map(c => c.id);
        d.ownedHats = ['hat_beret'];
        d.catEquippedHat.cat_orange = 'hat_beret';
        d.catAffection.cat_orange = 80;
        d.lastOnlineTimestamp = now - 24 * 60 * 60000;
        storage.set('cozy_cat_tidy_save_v3', JSON.stringify(d));
        const save = new SaveManager();
        const cap = caps[zones.filter(z => n >= z.unlockFurnitureCount).length - 1];
        assert.deepEqual(save.data, d);
        assert.equal(save.getOfflineFishCap(), cap);
        assert.equal(save.claimOfflineEarnings(), cap);
        assert.equal(save.claimOfflineEarnings(), 0);
        const reload = new SaveManager();
        assert.equal(reload.claimOfflineEarnings(), 0);
        assert.deepEqual(reload.data, { ...d, fish: d.fish + cap, lastOnlineTimestamp: now });
    }
    // One cat stays below even the shop cap. Pin time, XP tiers, stacking and rounding.
    for (const [seconds, xp, hat, expected] of [
        [119, 0, false, 0], [120, 0, false, 1], [7199, 0, false, 59],
        [7200, 0, false, 60], [86400, 0, false, 60], [7200, 0, true, 72],
        [7200, 19, false, 60], [7200, 20, false, 69], [7200, 40, false, 78],
        [7200, 60, false, 87], [7200, 80, false, 96], [7200, 100, true, 115],
    ]) {
        const save = fresh(1);
        if (hat) {
            save.addFish(140);
            assert.ok(save.buyHat('hat_beret'));
            save.equipHat('cat_orange', 'hat_beret');
        }
        save.addCatAffection('cat_orange', xp - save.data.catAffection.cat_orange);
        const before = save.data.fish;
        now += seconds * 1000;
        const reload = new SaveManager();
        assert.equal(reload.claimOfflineEarnings(), expected);
        assert.equal(reload.data.fish, before + expected);
    }
    const manor = fresh(1);
    manor.data.unlockedCats = CATS.map(c => c.id);
    manor.data.ownedFurniture = furniture.slice(0, 45).map(f => f.id);
    now += 42 * 60000;
    assert.equal(manor.claimOfflineEarnings(), 2173);
    now += 43 * 60000;
    assert.equal(manor.claimOfflineEarnings(), 2200);
    console.log('[PASS] 6D-3B: 12 caps, 61 v3 inventories, elapsed time, hats, affection and duplicate claims');
}

// Only the fish bag multiplier is capped. Feed exact rolls to the game module
// so reward boundaries and reloads do not depend on the simulation seed.
function gachaRewards() {
    const walls = WALL_DECORS.map(w => w.id);
    assert.equal(walls.length, 6);
    assert.equal(SaveManager.spinCost, 3);
    function spin(save, ...rolls) {
        const random = math.random;
        try {
            math.random = () => {
                assert.ok(rolls.length, 'Unexpected gacha roll');
                return rolls.shift();
            };
            const result = save.spinStarGacha();
            assert.equal(rolls.length, 0);
            return result;
        } finally {
            math.random = random;
        }
    }
    for (const [i, zone] of zones.entries()) {
        const d = fresh(1).data;
        d.ownedFurniture = furniture.slice(0, Math.max(1, zone.unlockFurnitureCount)).map(f => f.id);
        d.ownedWallDecor = walls.slice(0, 5);
        d.totalGachaSpins = 41;
        d.fish = 10000;
        d.stars = 5;
        const raw = JSON.stringify(d);
        const multiplier = [1, 1.2, 1.4, 1.6, 1.8, 2, 2, 2, 2, 2, 2, 2][i];
        for (let base = 95; base <= 159; base++) {
            storage.set('cozy_cat_tidy_save_v3', raw);
            const save = new SaveManager();
            assert.deepEqual(save.data, d);
            const result = spin(save, base === 95 ? 0.55 : 0.799999, (base - 95 + 0.5) / 65);
            const award = Math.round(base * multiplier);
            assert.equal(result.kind, 'fish_bag');
            assert.ok(result.title.includes('+' + award + ' '));
            assert.deepEqual(save.data, { ...d, stars: 2, totalGachaSpins: 42, fish: d.fish + award });
            const reload = new SaveManager();
            assert.deepEqual(spin(reload), { ok: false });
            assert.deepEqual(reload.data, save.data);
        }
    }
    const save = fresh(1);
    const d = save.data, before = d.fish, props = { ...d.props };
    d.ownedFurniture = furniture.map(f => f.id);
    d.ownedWallDecor = walls.slice(0, 5);
    d.stars = 9;
    assert.equal(spin(save, 0.549999, 0).wallDecorId, walls[5]);
    assert.deepEqual(d.ownedWallDecor, walls);
    assert.equal(spin(save, 0, 0).kind, 'fish_bag');
    assert.equal(spin(save, 0.8).kind, 'prop_pack');
    assert.deepEqual(d.props, { ...props, magnet: props.magnet + 1, extraSlot: props.extraSlot + 1 });
    assert.deepEqual([d.stars, d.totalGachaSpins, d.fish], [0, 3, before + 190]);
    assert.deepEqual(new SaveManager().data, d);
    assert.equal(save.completeDailyChallenge(80).totalFish, 832);
    assert.equal(save.completeLevel(1, 100).zoneBonus, 220);
    console.log('[PASS] 6D-3C: 12 zones x 65 bag values, v3 reloads, roll thresholds, props, walls and star cost');
}

function regression(runs) {
    legacyMilestones();
    offlineEarnings();
    gachaRewards();
    const base = runs.base, s = base.snapshots;
    assert.deepEqual(checkpoints.map(n => {
        const t = s[n];
        return [t.furniture, t.zones, t.cats, t.fish, t.stars, t.gems];
    }), [
        [13, 3, 8, 215, 30, 35], [21, 5, 12, 324, 60, 50], [24, 6, 14, 197, 70, 55],
        [28, 7, 17, 926, 90, 65], [36, 9, 20, 832, 120, 80],
        [51, 12, 20, 46, 180, 110], [60, 12, 20, 2462, 240, 140],
    ]);
    assert.deepEqual(base.pieces.slice(1, 3).map(p => [p.id, p.win, p.cost]),
        [['furn_rug', 1, 80], ['furn_plant', 3, 0]]);
    assert.equal(Math.max(...base.waits.filter(c => c.room === 0).map(c => c.arrival)), 7);
    assert.deepEqual(Object.values(base.opened), [0, 3, 9, 16, 26, 34, 44, 50, 56, 61, 69, 77]);
    assert.deepEqual(base.fixed, { feedbackWins: 32, longest: 2 });
    assert.equal(base.overall.longest, 3);
    assert.deepEqual([s.complete.win, s.complete.fish, s.plus30.fish, s.plus60.fish], [119, 1888, 24034, 47184]);
    assert.equal(runs.low.snapshots[60].ledger.streak, 0);
    assert.equal(runs.visit.fixed.longest, 4);
    assert.equal(runs.pure.snapshots.complete.win, 133);
    assert.equal(runs.like.snapshots.complete.win, 123);
    assert.equal(runs.like.snapshots[60].cats, 20);
    assert.equal(runs.ad.snapshots[60].ledger.ad, 3444);
    const day = runs.days.snapshots[60].ledger, farm = runs.farm.snapshots[60].ledger;
    assert.deepEqual([day.login, day.offline, farm.harvest, farm.seeds], [1950, 13040, 6545, -2400]);
    const daily = runs.days.snapshots;
    assert.deepEqual([daily[60].day, daily[60].furniture, daily.complete.day, daily.complete.win,
        daily.complete.atLogin], [12, 50, 16, 77, false]);
    assert.equal(daily.plus60.fish - daily.complete.fish, 71330);
    const replay = runs.replay.snapshots;
    assert.deepEqual([replay[121].stars - replay[61].stars, replay[121].gems - replay[61].gems,
        replay[122].levelId, replay.complete.win], [60, 0, 62, 139]);
    assert.equal(runs.full.snapshots[60].ledger.challenge, 7748);
    assert.equal(runs.full.snapshots[60].ledger.offline, 17780);
    assert.deepEqual([runs.spin, runs.side, runs.full].map(r => r.snapshots[60].ledger.spin), [6439, 6634, 10732]);
    assert.deepEqual(simulate('side'), runs.side);
    // Already purchased before the ASMR gift, insufficient funds, repeated daily claims.
    const save = fresh(1);
    assert.equal(save.buyFurniture('furn_plant').ok, false);
    save.addFish(55);
    assert.ok(save.buyFurniture('furn_plant').ok);
    save.grantFurnitureFree('furn_plant');
    assert.deepEqual(save.data.ownedFurniture, ['furn_counter', 'furn_plant']);
    assert.equal(save.data.fish, 0);
    save.completeDailyChallenge(80);
    const retry = save.completeDailyChallenge(80);
    assert.deepEqual([retry.firstToday, retry.totalFish, retry.earnedStars, retry.earnedGems], [false, 125, 0, 0]);
    assert.equal(save.spinStarGacha().ok, true);
    assert.equal(save.spinStarGacha().ok, false);
}

function summary(run) {
    const s = run.snapshots;
    return { profile: run.profile, pieces35: s[35].furniture, pieces60: s[60].furniture,
        zones60: s[60].zones, feedback60: run.fixed.feedbackWins, gap60: run.fixed.longest,
        lastZone: run.opened[zones.at(-1).id], complete: s.complete.win, gapAll: run.overall.longest,
        netFish30: s.plus30.fish - s.complete.fish, netFish60: s.plus60.fish - s.complete.fish };
}
function distribution(first) {
    const rows = [summary(first)];
    for (let seed = 2; seed <= 300; seed++) rows.push(summary(simulate(first.profile, seed)));
    const result = { profile: first.profile };
    for (const key of ['pieces60', 'zones60', 'lastZone', 'complete', 'netFish60']) {
        const sorted = rows.map(r => r[key]).sort((a, b) => a - b);
        result[key] = [0.1, 0.5, 0.9].map(p => sorted[Math.ceil(rows.length * p) - 1]).join('/');
    }
    return result;
}
function details(run) {
    for (const t of Object.values(run.snapshots)) {
        const entries = Object.entries(t.ledger).filter(([k, v]) => k !== 'start' && v);
        const income = entries.reduce((a, [, v]) => a + Math.max(v, 0), 0);
        const spend = entries.reduce((a, [, v]) => a - Math.min(v, 0), 0);
        t.sharePct = Object.fromEntries(entries.map(([k, v]) =>
            [k, +(100 * Math.abs(v) / (v > 0 ? income : spend)).toFixed(2)]));
    }
    console.log(JSON.stringify(run, null, 2));
}
const [mode, profile, seedArg = '1'] = process.argv.slice(2);
if (mode === '--details') {
    assert.ok(Object.hasOwn(profiles, profile), 'Profile: ' + Object.keys(profiles).join(', '));
    const seed = Number(seedArg);
    assert.ok(Number.isInteger(seed) && seed >= 1 && seed <= 0xffffffff, 'Expected a positive uint32 seed');
    details(simulate(profile, seed));
} else {
    assert.ok(!mode || mode === '--quick', 'Usage: node tools/regression_economy.cjs [--quick | --details base [seed]]');
    const runs = Object.fromEntries(Object.keys(profiles).map(name => [name, simulate(name)]));
    regression(runs);
    if (!mode) {
        console.log('Successful wins, seed 1. Gameplay bonuses estimated. Daily purchases use wins completed at login.');
        console.table(Object.values(runs).map(summary));
        console.log('Base checkpoints (complete, then 30 and 60 more wins)');
        console.table(Object.values(runs.base.snapshots).map(({ ledger, ...row }) => row));
        console.log('P10/P50/P90, seeds 1..300 (nearest rank)');
        console.table(Object.values(runs).filter(r => profiles[r.profile].spin).map(distribution));
    }
    console.log('[PASS] Economy: ' + Object.keys(runs).length + ' profiles, ' +
        (mode ? 'seed 1' : '300 seeds per gacha profile') + ', 12 zones, 60 pieces, replay and post-completion');
}
