// Node logic regression with memory storage and a controllable, non-rendering timeline.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require(process.env.TYPESCRIPT_PATH ||
    'C:/ProgramData/cocos/editors/Creator/3.8.8/resources/app.asar.unpacked/node_modules/typescript');
let raw, writes = 0;
const noop = () => {};
const buttons = new Map(), labels = [], events = [];
function node(name, parent) {
    return { name, parent, isValid: true, addComponent: () => ({}), setScale: noop, setPosition: noop,
        setParent(p) { this.parent = p; }, destroy() { this.isValid = false; } };
}
const modules = {
    cc: {
        sys: { localStorage: { getItem: () => raw, setItem: (_, s) => { raw = s; writes++; } } },
        Color: class {}, Vec3: class {},
        Tween: { stopAllByTarget(target) { for (const ev of events) if (ev.target === target) ev.stopped = true; } },
        tween: target => ({
            elapsed: 0, delay(s) { this.elapsed += s; return this; },
            to(s) { return this.delay(s); }, by(s) { return this.delay(s); },
            call(fn) { events.push({ target, fn, time: this.elapsed }); return this; }, start: noop,
        }),
    },
    AudioManager: { AudioManager: { instance: { playSfx: noop } } },
    UIHelper: { COLORS: {}, createUINode: node, drawRoundedPanel: noop, drawPaperPanel: noop, createSpriteNode: () => node('sprite'),
        createLabel: (_, text) => labels.push(text), createCozyButton: (_, text, w, h, c, fn) => buttons.set(text, fn),
        spawnSparkles: noop },
};
function load(file) {
    const tsSource = fs.readFileSync(path.join(__dirname, '../CozyCatTidy/assets/scripts', file + '.ts'), 'utf8');
    const compiled = ts.transpileModule(tsSource, {
        compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
    });
    const exports = {};
    new Function('exports', 'require', compiled.outputText)(exports, id => modules[path.basename(id)]);
    return modules[path.basename(file)] = exports;
}
const { CATS, FURNITURE_LIST, getLevelConfig, PARTY_CAT_ID } = load('core/GameConfig');
const save = load('core/SaveManager').SaveManager.instance;
const { partyGoal, partyGuests, showFirstParty } = load('ui/CakeParty');
const reload = () => { save.data = save.load(); };
const reset = () => { raw = undefined; reload(); };
const win = n => save.completeLevel(n, getLevelConfig(n).rewardFish + (n === 15 ? 12 : 0));
const fill = (except = 15) => {
    for (let i = 1; i <= 15; i++) if (i !== except) assert(!win(i).firstParty);
};
reset();
fill();
save.buyFurniture('furn_rug');
save.grantFurnitureFree('furn_plant');
save.buyFurniture('furn_lamp');
assert.equal(save.getUnlockedZoneCount(), 2);
const initial = { ...save.data }, prevWrites = writes;
const result = win(15);
assert(result.firstParty && result.newPartyCat);
assert.equal(writes - prevWrites, 1);
reload(); // quit during the first frame
assert(save.data.firstPartySeen);
assert.equal(save.data.fish - initial.fish, 126);
assert.equal(save.data.gems - initial.gems, 5);
assert.equal(save.data.stars - initial.stars, 2);
assert.equal(save.data.winStreak, 15);
assert.equal(save.data.currentLevel, 16);
assert.equal(save.data.maxUnlockedLevel, 16);
assert.equal(save.data.unlockedCats.filter(id => id === PARTY_CAT_ID).length, 1);
assert.match(partyGoal(save.data), /原木展示架/);
assert.match(partyGoal({ ...save.data, fish: 0 }), /再添 5 件家具/);
assert.match(partyGoal({ ...save.data, ownedFurniture: FURNITURE_LIST.map(f => f.id) }), /16/);
assert.deepEqual(partyGuests(save.data.unlockedCats).map(c => c.id), ['cat_orange', 'cat_ragdoll']);
assert.equal(partyGuests(CATS.map(c => c.id)).length, 4);
assert.deepEqual(partyGuests(['cat_orange', 'cat_tabby', 'cat_calico', 'cat_orange'], 'cat_calico')
    .map(c => c.id), ['cat_orange', 'cat_tabby']);

for (const skip of [true, false]) {
    reload();
    buttons.clear();
    events.length = labels.length = 0;
    let homes = 0, next = 0, ad;
    const before = raw, cake = node('cake');
    showFirstParty(node('parent'), {
        cake, newCatId: PARTY_CAT_ID, fish: 126, stars: 2, gems: result.earnedGems,
        home: () => homes++, next: () => next++, double: cb => { assert(!ad); ad = cb; },
    });
    const finish = events.find(e => e.time > 4);
    assert(finish.time <= 6);
    if (skip) buttons.get('跳过')();
    for (const e of events) if (!e.stopped) e.fn();
    buttons.get('跳过')();
    assert.equal(labels.filter(l => l === '已完成前 15 个营业关卡').length, 1);
    assert.equal(cake.parent.name, 'PartySummary');
    assert.equal(raw, before);
    assert(labels.some(l => l.includes('新伙伴 · 栗子')));
    assert(labels.some(l => l.includes('+126 小鱼干') && l.includes('钻石 +5')));
    if (skip) {
        buttons.get('继续第 16 关')();
        assert.equal(next, 1);
    } else {
        const claim = buttons.get('广告双倍 · 再领 126');
        claim(); claim(); ad(); ad();
        assert.equal(homes, 1);
        assert.equal(save.data.fish - initial.fish, 252);
    }
}
console.log('PASS ordered 1-15, single save, interruption, goals, guests, skip, timeline, one ad reward');
reload();
const legacy = JSON.parse(raw);
delete legacy.firstPartySeen;
raw = JSON.stringify(legacy);
reload();
assert(save.data.firstPartySeen);
const replay = win(15);
assert(!replay.firstParty && !replay.newPartyCat);
assert.equal(replay.earnedStars, 1);
assert(!win(16).firstParty);
for (const gap of [1, 7, 13, 14]) {
    reset();
    const direct = win(15);
    assert(!direct.firstParty && direct.newPartyCat);
    win(61);
    save.completeDailyChallenge(5);
    for (let i = 1; i < 15; i++) if (i !== gap) assert(!win(i).firstParty);
    const old = JSON.parse(raw);
    delete old.firstPartySeen;
    raw = JSON.stringify(old);
    reload();
    assert(!save.data.firstPartySeen);
    assert(!win(15).firstParty);
    assert(win(gap).firstParty);
    reload();
    assert(!win(gap).firstParty && !win(15).firstParty);
}
reset();
save.grantFurnitureFree('furn_fountain');
fill();
const early = win(15);
assert(early.firstParty && !early.newPartyCat);
assert.equal(save.data.unlockedCats.filter(id => id === PARTY_CAT_ID).length, 1);
console.log('PASS migration, direct 15, daily, endless, missing levels, replay, early fountain, entry to 16');

// Exercise the real settlement callbacks, with a stub board and no renderer.
const blocked = new Set();
Object.assign(modules.cc, {
    Component: class {}, BlockInputEvents: class {}, Node: { EventType: {} }, _decorator: { ccclass: () => cls => cls },
});
modules.AudioManager.AudioManager.instance.setBgmTrack = noop;
const { AssetManager } = load('core/AssetManager');
const requests = new Map();
modules.cc.resources = { load(path, type, cb) { requests.set(path, cb); } };
Object.assign(modules.UIHelper, { ensureUITransform: noop, cancelButtonPress: noop, onLayout: noop });
modules.AsmrBonusGame = { AsmrBonusGame: class {} };
modules.ShelfSortGame = { ShelfSortGame: class { destroy() {} } };
modules.BistroRushGame = { BistroRushGame: modules.ShelfSortGame.ShelfSortGame };
modules.UIHelper.drawRoundedPanel = () => ({});
modules.UIHelper.createUINode = (name, parent) => ({
    ...node(name, parent), active: true, walk: noop, on: noop, children: [], destroyAllChildren: noop,
    addComponent(type) {
        if (type === modules.cc.BlockInputEvents) blocked.add(name);
        return { circle: noop, fill: noop, roundRect: noop, stroke: noop };
    },
});
const app = new (load('GameApp').GameApp)();
app.createPage();
app.ensureAllLayers = noop;
function settleLevel(level) {
    labels.length = events.length = 0;
    app.startLevelDef(level);
    const session = app.session;
    if (app.transition) {
        const { previous, shield } = app.transition;
        app.startLevelDef(getLevelConfig(4));
        assert.equal(app.session, session);
        for (let i = 0; i < 4; ++i) app.update(0.05);
        assert(!previous.isValid && !shield.isValid && !app.transition && app.page.active);
    }
    session.onWin(0);
    const after = raw;
    session.onWin(0);
    assert.equal(raw, after);
    return session;
}
reset();
const first = settleLevel(getLevelConfig(1));
assert.equal(save.data.fish, 92);
assert(events.some(e => e.time > 0 && e.target.name === 'WinMask'));
assert(buttons.has('回杂货铺选地毯'));
settleLevel(getLevelConfig(5));
assert(labels.some(l => l.includes('钻石 +5')));
assert.equal(save.data.gems, 25);
settleLevel(getLevelConfig(5));
first.onWin(0);
assert(!labels.some(l => l.includes('钻石 +5')));
assert.equal(save.data.gems, 25);
reset();
const daily = modules.GameConfig.getDailyChallengeLevel();
settleLevel(daily);
assert(labels.some(l => /今日首通.*星星 \+3.*钻石 \+10/.test(l)));
assert.equal(save.data.fish, 230);
settleLevel(daily);
assert(labels.some(l => l.includes('重玩奖励')));
assert.deepEqual([save.data.fish, save.data.stars, save.data.gems], [275, 3, 30]);
app.showLosePopup(daily, '超时');
app.showOfflineRewardPopup(12);
assert.deepEqual([...blocked], ['WinMask', 'TransitionShield', 'LoseMask', 'OfflineMask']);
console.log('PASS once-only settlement, milestone, daily replay and modal blocker components');

let stale = 0, applied = 0, ticks = 0;
AssetManager.loadSpriteFrame('shared', () => stale++);
AssetManager.loadSpriteFrame('old', () => stale++);
app.startLevel(1);
app.activeGame.update = () => ticks++;
AssetManager.loadSpriteFrame('shared', () => applied++);
const outgoing = app.transition.previous;
app.update(0.4);
assert(outgoing.active && !app.page.active && !ticks);
requests.get('shared/spriteFrame')(null, { addRef: noop });
assert(AssetManager.viewReady && applied === 1 && !stale);
for (let i = 0; i < 4; ++i) app.update(0.05);
assert(!outgoing.isValid && !app.transition && !ticks);
app.update(0.05);
assert.equal(ticks, 1);
requests.get('old/spriteFrame')(null, { addRef: noop });
assert.equal(stale, 0);
app.startLevel(5);
AssetManager.loadSpriteFrame('slow', () => applied++);
for (let i = 0; i < 35 && app.transition; ++i) app.update(0.05);
assert(!app.transition && app.page.active);
requests.get('slow/spriteFrame')(null, { addRef: noop });
assert.equal(applied, 2);
console.log('PASS navigation: single entry, delayed assets, old callbacks, timer pause, timeout and cleanup');

let refs = 0;
for (let i = 0; i < 30; ++i) {
    AssetManager.beginView();
    const path = 'room' + i;
    AssetManager.loadSpriteFrame(path, noop);
    requests.get(path + '/spriteFrame')(null, {
        isValid: true, addRef() { refs++; }, decRef() { refs--; },
    });
    assert.equal(refs, Math.min(2, i + 1));
}
assert.equal(AssetManager.pending.size, 0);
console.log('PASS 30 simulated views: only the current and adjacent frames retained');

modules.cc.Layers = { Enum: { UI_2D: 1 } };
modules.cc.Node.EventType = { TOUCH_START: 'down', TOUCH_CANCEL: 'cancel', TOUCH_END: 'up' };
load('ui/MobileLayout');
const { bindButtonPress, cancelButtonPress } = load('ui/UIHelper');
let taps = 0;
const button = { ...node('action'), activeInHierarchy: true, on(type, cb) { this[type] = cb; } };
bindButtonPress(button, () => taps++);
const finger = id => ({ getID: () => id });
button.down(finger(1));
button.down(finger(2));
button.up(finger(2));
assert.equal(taps, 0);
button.up(finger(1));
button.up(finger(1));
assert.equal(taps, 1);
button.down(finger(3));
cancelButtonPress();
button.up(finger(3));
button.down(finger(4));
button.cancel(finger(4));
button.up(finger(4));
assert.equal(taps, 1);
button.down(finger(5));
button.up(finger(5));
assert.equal(taps, 2);
console.log('PASS button ownership, duplicate releases, interrupted touch and retry');
