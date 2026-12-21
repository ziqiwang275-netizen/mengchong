// Node logic regression. Supply the previous ShelfSortGame.ts as argv[2] for an A/B replay.
// Exercises project TS with memory-only storage and non-rendering engine doubles.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require(process.env.TYPESCRIPT_PATH ||
    'C:/ProgramData/cocos/editors/Creator/3.8.8/resources/app.asar.unpacked/node_modules/typescript');
const noop = () => {};
const storage = new Map();
const engine = {
    Color: class {}, Vec3: class {},
    sys: { localStorage: { getItem: key => storage.get(key), setItem: (key, data) => storage.set(key, data) } },
    tween: () => ({ to() { return this; }, delay() { return this; }, call(fn) { fn(); return this; }, start: noop }),
};
const modules = {
    cc: engine,
    AudioManager: { AudioManager: { instance: { playSfx: noop, playMatchCombo: noop } } },
    UIHelper: { COLORS: {}, createUINode: () => ({ setPosition: noop }), spawnFloatText: noop, spawnSparkles: noop },
};
function load(file) {
    const filename = path.isAbsolute(file) ? file : path.join(__dirname, '../CozyCatTidy/assets/scripts', file + '.ts');
    const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
        compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
    });
    const exports = {};
    new Function('exports', 'require', compiled.outputText)(exports, id => modules[path.basename(id)]);
    modules[path.basename(filename, '.ts')] = exports;
    return exports;
}
const { getLevelConfig, getSpaCat, FURNITURE_LIST } = load('core/GameConfig');
const save = load('core/SaveManager').SaveManager.instance;
const { ShelfSortGame } = load('gameplay/ShelfSortGame');
const { AsmrBonusGame } = load('gameplay/AsmrBonusGame');
function reset() {
    storage.clear();
    save.data = save.load();
}
function reload() { save.data = save.load(); }
function firstWin() {
    reset();
    assert(!save.needsFirstRug);
    save.completeLevel(1, getLevelConfig(1).rewardFish);
    reload();
    assert(save.needsFirstRug);
    assert.equal(save.data.fish, 92);
}
for (const style of [0, 1, 2]) {
    firstWin();
    assert.equal(save.buyFurniture('furn_rug', style).unlockedCat, 'cat_ragdoll');
    reload();
    assert(!save.needsFirstRug);
    assert.equal(save.buyFurniture('furn_rug', style).unlockedCat, undefined);
    assert.equal(save.data.fish, 12);
    assert.equal(save.data.furnitureStyleIndex.furn_rug, style);
    assert.deepEqual(save.data.unlockedCats, ['cat_orange', 'cat_ragdoll']);
}
firstWin();
save.skipFirstRug();
reload();
assert(!save.needsFirstRug);
assert.equal(save.data.fish, 92);
firstWin();
save.addFish(42);
reload();
assert(save.needsFirstRug && save.buyFurniture('furn_rug', 2).ok);
assert.equal(save.data.fish, 54);
firstWin();
save.spendFish(20);
assert(!save.buyFurniture('furn_rug').ok);
assert.equal(save.data.fish, 72);
assert(save.needsFirstRug);
save.unlockCat('cat_ragdoll');
assert(!save.needsFirstRug);
firstWin();
delete save.data.firstRugGuideSkipped;
save.save();
reload();
assert(!save.needsFirstRug && save.data.fish === 92);
console.log('PASS first rug: three styles, skip, reload, doubled balance, insufficient funds, existing cat, legacy save');

for (const bought of [false, true]) {
    reset();
    if (bought) {
        save.addFish(105);
        assert(save.buyFurniture('furn_plant', 2).ok);
    }
    const calls = [];
    const game = Object.assign(Object.create(AsmrBonusGame.prototype), {
        level: getLevelConfig(3), cbs: { onWin: bonus => calls.push(bonus) }, cancelGesture: noop,
        toolDescLabel: { string: '' },
    });
    game.finishLevel();
    game.finishLevel();
    reload();
    assert.deepEqual(calls, [12]);
    assert.match(game.toolDescLabel.string, bought ? /已经有/ : /新家具/);
    assert.equal(save.data.ownedFurniture.filter(id => id === 'furn_plant').length, 1);
    assert.equal(save.data.furnitureStyleIndex.furn_plant, bought ? 2 : 0);
    assert.equal(save.data.fish, 50);
}
console.log('PASS level 3 unboxing: new vs owned, retained style, no second grant');

for (const archFirst of [false, true]) {
    reset();
    save.data.ownedFurniture = FURNITURE_LIST.slice(0, 29).map(f => f.id);
    save.addFish(1200);
    if (archFirst) assert(save.buyFurniture('furn_rose_arch', 2).ok);
    const balance = save.data.fish;
    const calls = [];
    for (const first of [true, false]) {
        const game = Object.assign(Object.create(AsmrBonusGame.prototype), {
            level: getLevelConfig(35), illustrated: true, stageTitleLabel: {}, toolDescLabel: {},
            cbs: { onWin: (...args) => calls.push(args) },
        });
        game.finishLevel();
        game.finishLevel();
        reload();
        assert.match(game.toolDescLabel.string, first && !archFirst ? /新伙伴蔷薇/ : /熟悉的花香/);
        assert.equal(save.data.fish, balance);
        assert.equal(save.data.unlockedCats.filter(id => id === 'cat_rose').length, 1);
    }
    assert.deepEqual(calls, [[12, archFirst ? undefined : 'cat_rose'], [12, undefined]]);
}
console.log('PASS rose cat: first bloom, existing arch, replay, reload, no duplicate adoption');

function spa(level, expectedId, newCat) {
    const cat = getSpaCat(level);
    assert.equal(cat.id, expectedId);
    assert(fs.existsSync(path.join(__dirname, '../CozyCatTidy/assets/resources', cat.texture + '.png')));
    const calls = [];
    const game = Object.assign(Object.create(AsmrBonusGame.prototype), {
        level, targets: [], completedWorkUnits: 0, cbs: { onWin: (...args) => calls.push(args) },
        renderTargetVisual: noop, updateProgressUI: noop,
    });
    game.setupToolsForMode();
    game.buildLayeredCleaningPuzzle('spa');
    const counts = [];
    for (const tool of game.tools) {
        const active = game.targets.filter(t => !t.done && t.requiredTool === tool.id && !game.isTargetBlocked(t));
        counts.push(active.length);
        for (const t of active) game.advanceTargetStage(t);
    }
    game.finishLevel(); // duplicate completion
    assert.deepEqual(counts, [3, 7, 7, 7]);
    assert.equal(game.completedWorkUnits, 24);
    assert.deepEqual(calls, [[12, newCat ? expectedId : undefined]]);
    assert.equal(save.data.unlockedCats.filter(id => id === expectedId).length, 1);
}
for (const [level, id] of [[7, 'cat_calico'], [45, 'cat_melody']]) {
    reset();
    spa(getLevelConfig(level), id, true);
    reload();
    const income = () => {
        save.data.lastOnlineTimestamp = Date.now() - 10 * 60000;
        return save.claimOfflineEarnings();
    };
    const before = income();
    spa(getLevelConfig(level), id, false);
    assert.equal(income(), before);
    assert.equal(save.data.unlockedCats.length, 2);
}
reset();
const piano = FURNITURE_LIST.find(f => f.attractCatId === 'cat_melody');
save.addFish(piano.cost);
assert.equal(save.buyFurniture(piano.id).unlockedCat, 'cat_melody');
spa(getLevelConfig(45), 'cat_melody', false);
reset();
spa({ ...getLevelConfig(7), id: 66, asmr: {} }, 'cat_orange', false);
assert.deepEqual(save.data.unlockedCats, ['cat_orange']);
console.log('PASS spa: 7, 45, repeated care and offline income, piano, synthetic no-reward fallback, 24 stages each');

function replay(Shelf, verifyHUD) {
    reset();
    const level = getLevelConfig(10);
    const wins = [];
    const game = Object.assign(Object.create(Shelf.prototype), {
        level, cfg: { ...level.shelf, hasCatPaw: false }, history: [], movesCount: 0,
        cbs: { onWin: amount => wins.push(amount) }, slots: [], currentOrderItem: 'milk',
        orderStreak: 0, activeBuff: 'vip_gold', goldenItemIds: new Set(['milk']),
        extraBonusFish: 0, feverBonusFish: 0, orderBonusFish: 0, feverTimeLeft: 8,
        combo: 0, lastMatchTime: 0, totalTriples: 6, renderSlot: noop, playBoardMicroShake: noop,
        pickNextOrder() { this.currentOrderItem = 'milk'; },
        feedbackTime: 0, mergeUntil: 0, rewardTime: 0, noticeTime: 0, noticeCooldown: new Map(),
        rewardPill: {}, rewardLabel: {}, comboLabel: {}, vipCheck: {}, notice: {},
    });
    const slot = row => ({ layers: [row], mysteryMask: [false, false, false], frontNodes: [], lockCount: 0 });
    for (let i = 0; i < 6; i++) {
        game.slots.push(slot(['milk', null, null]), slot(['milk', 'milk', null]));
    }
    game.slots[0].mysteryMask[0] = true;
    game.slots[6].lockCount = 2;
    if (verifyHUD) {
        // Capture the final match before settlement hides the three feedback widgets.
        const clear = game.clearFeedback.bind(game);
        game.clearFeedback = () => {
            assert.equal(game.comboLabel.string, '连击 ×6');
            assert.equal(game.vipCheck.string, '✓ 6 连单');
            clear();
        };
    }
    for (let i = 0; i < 6; ++i) {
        game.executeMove(i * 2, 0, i * 2 + 1, 2);
        if (!verifyHUD) continue;
        assert.equal(game.rewardSum, 10 + 5 + 24 + i * 6 + (i === 0 ? 2 : 0));
        if (i === 0) assert.equal(game.rewardLabel.string, '+41 小鱼干');
        if (i === 1) assert.equal(game.slots[6].lockCount, 0);
        game.updateFeedback(0.4);
        assert.equal(game.rewardPill.active, i !== 5);
    }
    if (verifyHUD) {
        assert(!game.rewardPill.active);
        assert.equal(game.notice.string, '全部打包好啦！');
        game.updateFeedback(1);
        assert(!game.rewardPill.active);
        game.showReward(2);
        game.updateFeedback(0.34);
        game.showReward(5);
        assert.equal(game.rewardSum, 7);
        game.updateFeedback(0.02);
        game.showReward(10);
        assert.equal(game.rewardSum, 10);
        game.showNotice('normal');
        game.showNotice('full', 4);
        game.showNotice('lower', 2);
        assert.equal(game.notice.string, 'full');
        game.updateFeedback(2);
        game.showNotice('full', 4);
        assert.equal(game.notice.string, '');
        game.updateFeedback(1.1);
        game.showNotice('full', 4);
        assert.equal(game.notice.string, 'full');
    }
    assert.deepEqual(wins, [326]); // 2 for the box + 60 gold + 30 fever + 234 VIP
    save.completeLevel(10, level.rewardFish + wins[0]);
    return [wins[0], save.data.fish, save.data.stars, save.data.totalMatches];
}
const result = replay(ShelfSortGame, true);
if (process.argv[2]) {
    assert.deepEqual(replay(load(process.argv[2]).ShelfSortGame, false), result);
    console.log('PASS previous and current six-match settlement identical:', result);
}
console.log('PASS six matches, +41 merge, VIP, lock, combo, priority, cooldown');
