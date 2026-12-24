// Node logic regression with memory storage and a controllable, non-rendering timeline.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require(process.env.TYPESCRIPT_PATH ||
    'C:/ProgramData/cocos/editors/Creator/3.8.8/resources/app.asar.unpacked/node_modules/typescript');
let raw, writes = 0;
const noop = () => {};
const buttons = new Map(), labels = [], events = [];
const beats = [];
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
    AudioManager: { AudioManager: { instance: { playSfx: noop, clearEffects: noop, updateMix: noop, prepareLevel: noop } } },
    UIHelper: { showPopup: noop, retirePopup: mask => mask.destroy(), drawResultFrame: noop,
        rewardBeat: (_, delay, quick) => beats.push({delay,quick}), rewardShine: noop,
        bindButtonPress: (n, fn) => n.name.startsWith('Btn_') ? buttons.set(n.name.slice(4), fn) : n.on('end', fn),
        COLORS: {}, createUINode: node, drawRoundedPanel: noop, drawPaperPanel: noop, createSpriteNode: () => node('sprite'),
        createLabel: (_, text) => { labels.push(text); return { string: text }; },
        createCozyButton: (parent, text, w, h, c, fn) => { buttons.set(text, fn); return node(text, parent); },
        spawnSparkles: noop, spawnFloatText: (_, msg) => labels.push(msg) },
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
load('core/Language');
const { CATS, FURNITURE_LIST, getLevelConfig, PARTY_CAT_ID } = load('core/GameConfig');
const save = load('core/SaveManager').SaveManager.instance;
const { ActionGuide, guideAction } = load('ui/ActionGuide');
{
    const ui = modules.UIHelper;
    const original = ui.createUINode;
    let nodes = 0, ticks = 0;
    ui.createUINode = (name, parent) => {
        nodes++;
        const n = { name, parent, active:true, isValid:true,
            addComponent:()=>({ roundRect:noop, stroke:noop, moveTo:noop,
                quadraticCurveTo:noop, fill:noop, circle:noop }),
            setScale:noop, setPosition:()=>ticks++, destroy(){ this.isValid=false; }
        };
        parent.child=n;
        return n;
    };
    const guide = new ActionGuide(), page = {}, popup = {};
    const art = () => ({isValid:true, activeInHierarchy:true, getComponent:()=>({width:516,height:121})});
    const first=art(), second=art(), primary=art();
    guideAction(page, first, 130,64);
    guideAction(page, second, 130,64);
    guideAction(popup, primary, 0,0,true);
    function run(frames, scope=page) {
        for (let i=0;i<frames;i++) guide.update(1/60,scope);
    }
    run(108);
    assert.equal(nodes,0);
    run(42);
    assert(first.child.active && !second.child);
    run(60);
    assert(!first.child.active && ticks<=33);
    run(264);
    assert(first.child.active && nodes===2);
    const finger = id=>({getID:()=>id});
    guide.hold(finger(1));
    guide.hold(finger(2));
    guide.release(finger(1));
    run(150);
    assert(!first.child.active);
    guide.release(finger(2));
    run(150,popup);
    assert(primary.child.active && !first.child.active);
    run(1,{});
    assert(!primary.child.active);
    first.isValid=false;
    run(150);
    assert(second.child.active && !first.child.active);
    run(324);
    assert(second.child.active);
    run(324);
    assert(!second.child.active, 'skip the next pulse during prolonged idle');
    run(324*18);
    assert.equal(nodes,6);
    guide.reset();
    assert(!second.child.active);
    assert.equal(writes,0);
    ui.createUINode=original;
    console.log('PASS guide: idle delay, single target, 24Hz, multi-touch, overlays, next claim, reuse and no writes');
}
load('ui/LevelResult');
const { partyGoal, partyGuests, showFirstParty } = load('ui/CakeParty');
load('ui/RenovationGoal');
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

assert.equal(modules.GameConfig.REWARDED_ADS_ENABLED, false);
for (const skip of [true, false]) {
    modules.GameConfig.REWARDED_ADS_ENABLED = !skip;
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
    assert(['鱼干 +126', '星星 +2', '钻石 +5'].every(l => labels.includes(l)));
    if (skip) {
        assert(!buttons.has('看广告再领 126 鱼干'));
        buttons.get('继续第 16 关')();
        assert.equal(next, 1);
    } else {
        const claim = buttons.get('看广告再领 126 鱼干');
        claim(); claim(); ad(); ad(); claim();
        assert.equal(homes + next, 0);
        assert(labels.includes('已加领 126 鱼干'));
        buttons.get('回庄园看看大家')();
        buttons.get('继续第 16 关')();
        assert.equal(homes, 1);
        assert.equal(save.data.fish - initial.fish, 252);
    }
}
modules.GameConfig.REWARDED_ADS_ENABLED = false;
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

reset();
assert(save.canPlayLevel(1));
for (const n of [0, -1, 1.5, NaN, 2, 60, 61]) assert(!save.canPlayLevel(n));
for (const [progress, expected] of [
    [{currentLevel:2, maxUnlockedLevel:8, completedLevels:[1,7]}, 8],
    [{currentLevel:3, completedLevels:[1,2,3]}, 4],
    [{currentLevel:1, maxUnlockedLevel:2, completedLevels:[1,4]}, 2],
]) {
    const before = writes;
    raw = JSON.stringify(progress);
    reload();
    assert.equal(writes, before);
    assert.equal(save.data.currentLevel, expected);
    assert(save.canPlayLevel(expected) && !save.canPlayLevel(expected + 1));
}
assert(save.canPlayLevel(4));
win(4);
assert(!save.canPlayLevel(3) && !save.canPlayLevel(5));
win(2);
assert(save.canPlayLevel(3) && !save.canPlayLevel(5));
win(3);
assert.equal(save.data.currentLevel, 5);
// Home resumes the furthest unlocked level, even after a replay.
reset();
for (let i = 1; i < 60; i++) win(i);
win(3);
reload();
assert.deepEqual([save.data.currentLevel, save.data.maxUnlockedLevel], [60, 60]);
win(60);
assert.deepEqual([save.data.currentLevel, save.data.maxUnlockedLevel], [61, 61]);
win(3);
assert.equal(save.data.currentLevel, 61);
for (let i = 61; i <= 88; i++) win(i);
const endless = JSON.parse(raw);
for (const id of [3, 7, 8, 15, 60, 61, 88]) {
    const before = writes;
    const reward = win(id);
    assert.equal(writes, before + 1);
    assert.equal(save.data.currentLevel, 89);
    assert.equal(JSON.parse(raw).currentLevel, 89);
    assert.deepEqual([reward.earnedStars, reward.earnedGems, reward.firstParty], [1, 0, false]);
    reload();
    assert.equal(save.data.maxUnlockedLevel, 89);
    assert.deepEqual(save.data.completedLevels, endless.completedLevels);
}
save.failLevel();
save.completeDailyChallenge(0);
reload();
assert.equal(save.data.currentLevel, 89);
win(89);
reload();
assert.deepEqual([save.data.currentLevel, save.data.maxUnlockedLevel], [90, 90]);
for (const currentLevel of [4, 61, 62]) {
    const staleSave = raw = JSON.stringify({ ...endless, currentLevel });
    const before = writes;
    reload();
    assert.deepEqual(save.data, endless);
    assert.equal(writes, before);
    assert.equal(raw, staleSave);
}
console.log('PASS endless home: fixed replays, 60/61 boundary, daily, failure, progression and read-only legacy recovery');

// Exercise the real settlement callbacks, with a stub board and no renderer.
const blocked = new Set();
Object.assign(modules.cc, {
    Component: class {}, BlockInputEvents: class {}, Node: { EventType: {} }, _decorator: { ccclass: () => cls => cls },
});
modules.AudioManager.AudioManager.instance.setBgmTrack = noop;
load('core/BundleIndex');
load('core/ResourceLoader');
const { AssetManager } = load('core/AssetManager');
const requests = new Map();
modules.cc.resources = { load(path, type, cb) { requests.set(path, cb); } };
Object.assign(modules.UIHelper, { ensureUITransform: noop, cancelButtonPress: noop, onLayout: noop });
modules.AsmrBonusGame = { AsmrBonusGame: class { destroy() {} } };
modules.ShelfSortGame = { ShelfSortGame: class { destroy() {} } };
modules.BistroRushGame = { BistroRushGame: modules.ShelfSortGame.ShelfSortGame };
modules.PackingGame = { PackingGame: modules.ShelfSortGame.ShelfSortGame };
modules.UIHelper.drawRoundedPanel = () => ({});
modules.UIHelper.createUINode = (name, parent) => ({
    ...node(name, parent), active: true, walk: noop, on: noop, children: [], destroyAllChildren: noop,
    addComponent(type) {
        if (type === modules.cc.BlockInputEvents) blocked.add(name);
        return { circle: noop, fill: noop, roundRect: noop, stroke: noop };
    },
});
const { GameApp } = load('GameApp');
const app = new GameApp();
app.createPage();
app.ensureAllLayers = noop;
reset();
const lockedWrites = writes;
app.startLevel(2);
app.startLevelDef(getLevelConfig(60));
app.startLevel(61);
assert(!app.session && !app.activeGame && writes === lockedWrites);
function settleLevel(level, adoptedCatId) {
    beats.length = 0;
    labels.length = events.length = 0;
    if (!level.isDailyChallenge) {
        save.data.currentLevel = save.data.maxUnlockedLevel = Math.max(save.data.maxUnlockedLevel, level.id);
    }
    app.startLevelDef(level);
    const session = app.session;
    if (app.transition) {
        const { previous, shield } = app.transition;
        app.startLevelDef(getLevelConfig(4));
        assert.equal(app.session, session);
        for (let i = 0; i < 4; ++i) app.update(0.05);
        assert(!previous.isValid && !shield.isValid && !app.transition && app.page.active);
    }
    if (level.id === 60 && !level.isDailyChallenge) app.activeGame.finishedCake = node('GalaxyCake');
    session.onWin(0, adoptedCatId);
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
assert(labels.some(l => l.includes('迎接云朵')));
assert(events.some(e => e.target.name === 'WinMask' && e.time === 0.62));
function checkReveal(quick) {
    assert.equal(beats.length,0);
    const before = writes;
    events.find(e => e.target.name === 'WinMask').fn();
    assert(beats.length >= 2 && beats.every((b,i) => b.quick === quick && (!i || b.delay > beats[i-1].delay)));
    assert.equal(writes,before);
}
checkReveal(false);
settleLevel(getLevelConfig(2));
assert(labels.includes('拆箱组装') && labels.some(l => l.includes('免费领森系大盆栽')));
assert(events.some(e => e.target.name === 'WinMask' && e.time >= 0.39 && e.time < 0.62));
checkReveal(true);
save.data.ownedFurniture = ['furn_counter', 'furn_rug', 'furn_plant'];
save.data.fish = 200;
settleLevel(getLevelConfig(4));
assert(labels.some(l => l.includes('梦幻猫爬架') && l.includes('烘焙坊')));
settleLevel(getLevelConfig(6));
assert(labels.includes('猫咪洗护') && labels.some(l => l.includes('花卷在等')));
save.unlockCat('cat_calico');
settleLevel(getLevelConfig(6));
assert(!labels.some(l => l.includes('花卷在等')));
reset();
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
assert(['今日首通', '星星 +3', '钻石 +10'].every(l => labels.includes(l)));
assert.equal(save.data.fish, 230);
settleLevel(daily);
assert(labels.some(l => l.includes('重玩奖励')));
assert(!labels.some(l => /^(星星|钻石) \+/.test(l)));
assert.deepEqual([save.data.fish, save.data.stars, save.data.gems], [275, 3, 30]);
app.showLosePopup(daily, '超时');
app.showOfflineRewardPopup(12);
assert.deepEqual([...blocked], ['WinMask', 'TransitionShield', 'LoseMask', 'OfflineMask']);
console.log('PASS once-only settlement, milestone, daily replay and modal blocker components');

{
    const play = new GameApp();
    play.createPage();
    let ticks = 0, returns = 0, resumed = 0, cancelled = 0;
    play.showHome = () => { play.exitPrompt = null; returns++; };
    play.activeGame = {
        hasProgress: false, update: () => ticks++, cancelGesture: () => cancelled++,
        resumeAfterPause: ms => { assert(ms >= 0); resumed++; },
    };
    const before = writes;
    play.requestExit();
    assert.equal(returns, 1);
    play.activeGame.hasProgress = true;
    play.requestExit();
    const staleExit = buttons.get('返回庄园');
    const resume = buttons.get('继续游戏');
    play.requestExit();
    play.update(10);
    assert(blocked.has('ExitMask'));
    assert.deepEqual([cancelled, ticks, returns], [1, 0, 1]);
    resume();
    resume();
    play.update(0.1);
    play.requestExit();
    staleExit();
    assert.deepEqual([resumed, ticks, returns], [1, 1, 1]);
    buttons.get('返回庄园')();
    buttons.get('返回庄园')();
    assert.equal(returns, 2);
    assert.equal(writes, before);
    console.log('PASS exit guard: untouched, paused, resume, stale callbacks, double exit and no save writes');
}

{
    reset();
    const play = new GameApp();
    play.createPage();
    play.ensureAllLayers = noop;
    play.startLevel(1);
    const requests = [], paused = [], deltas = [];
    let awards = 0, cancels = 0;
    modules.AudioManager.AudioManager.instance.setHidden = noop;
    play.activeGame.update = dt => deltas.push(dt);
    play.activeGame.resumeAfterPause = ms => paused.push(ms);
    play.showSimulatedAdModal('道具', () => assert.fail('unexpected reward'), () => cancels++);
    play.session.onWatchAd('道具', () => assert.fail('unexpected reward'), () => cancels++);
    assert.equal(cancels, 2);
    assert(!play.awaitingAd);
    cancels = 0;
    modules.GameConfig.REWARDED_ADS_ENABLED = true;
    play.showSimulatedAdModal = (_, yes, no) => requests.push({ yes, no });
    const claim = () => play.session.onWatchAd('道具', () => awards++, () => cancels++);
    const realNow = Date.now;
    let now = 1000;
    Date.now = () => now;
    try {
        claim();
        play.update(4);
        now += 700;
        play.onHide();
        play.onHide();
        now += 8000;
        play.update(8);
        play.onShow();
        play.update(8);
        now += 1100;
        requests[0].no();
        assert.deepEqual(paused, [9800]);
        claim();
        requests[0].yes();
        play.update(10);
        assert.deepEqual(deltas, []);
        requests[1].yes();
        requests[1].yes();
        requests[1].no();
        play.onHide();
        now += 12000;
        play.onShow();
        play.update(12);
        play.update(0.1);
        assert.deepEqual(deltas, [0, 0.1]);
        assert.deepEqual(paused, [9800, 0, 12000]);
        claim();
        play.beginView();
        requests[2].yes();
        assert.deepEqual([awards, cancels], [1, 1]);
    } finally { Date.now = realNow; }
    modules.GameConfig.REWARDED_ADS_ENABLED = false;
    console.log('PASS nested pause, hidden delta, cancelled/duplicate/stale prop claims');
}

{
    reset();
    const app = new GameApp();
    app.createPage();
    const realNow = Date.now;
    let now = realNow();
    Date.now = () => now;
    try {
        const before = save.data.fish;
        now += 40 * 60000;
        app.update(1);
        assert.equal(save.load().lastOnlineTimestamp, now);
        app.onHide();
        now += 119999;
        app.onShow();
        assert.equal(save.data.fish, before);
        app.onHide();
        const departure = now;
        now += 5 * 60000;
        app.onHide();
        assert.equal(save.load().lastOnlineTimestamp, departure);
        app.onShow(); app.onShow();
        const earned = save.data.fish - before;
        assert(earned > 0);
        assert.equal(app.pendingOfflineFish, earned);
        assert.equal(save.claimOfflineEarnings(), 0);
        assert.equal(save.load().fish, before + earned);
        const shown = [];
        app.showOfflineRewardPopup = n => shown.push(n);
        app.presentOfflineReward();
        app.homeView = { canShowReturn: false };
        app.presentOfflineReward();
        assert.deepEqual(shown, []);
        app.homeView.canShowReturn = true;
        app.presentOfflineReward(); app.presentOfflineReward();
        assert.deepEqual(shown, [earned]);
        for (const invalid of [0, now + 86400000, null, 'bad']) {
            save.data.lastOnlineTimestamp = invalid;
            assert.equal(save.claimOfflineEarnings(), 0);
            assert.equal(save.data.lastOnlineTimestamp, now);
        }
    } finally { Date.now = realNow; }
    console.log('PASS idle, short visit, single resume credit, deferred receipt and invalid timestamps');
}

// Exercise the dialog callbacks with the real in-memory save and a paused board.
{
    const popup = new GameApp();
    popup.createPage();
    let resumed = 0, retry = 0, returned = 0, ad;
    popup.startLevel = id => retry = id;
    popup.showHome = () => returned++;
    popup.showSimulatedAdModal = (message, reward) => { ad = { message, reward }; };
    const lose = (id, gems, canRevive = true) => {
        reset();
        labels.length = 0;
        buttons.clear();
        save.data.gems = gems;
        save.data.winStreak = 3;
        popup.activeGame = canRevive ? { revive: () => resumed++ } : {};
        popup.showLosePopup(getLevelConfig(id), '时间到了');
    };
    for (const [id, seconds] of [[2, 45], [6, 35], [8, 45]]) {
        modules.GameConfig.REWARDED_ADS_ENABLED = true;
        lose(id, 10);
        assert(labels.includes(`续关加时 ${seconds} 秒`) && labels.includes('保住 3 连胜'));
        const before = resumed, previousRetry = retry;
        buttons.get('看广告续关')();
        assert.equal(resumed, before);
        assert.equal(ad.message, `续关 · +${seconds} 秒`);
        buttons.get('10 钻石续关  ·  现有 10')();
        ad.reward();
        ad.reward();
        assert.deepEqual([resumed, save.data.gems, save.data.winStreak], [before + 1, 10, 3]);
        modules.GameConfig.REWARDED_ADS_ENABLED = false;
        lose(id, 10);
        assert(!buttons.has('看广告续关'));
        buttons.get('10 钻石续关  ·  现有 10')();
        buttons.get('10 钻石续关  ·  现有 10')();
        buttons.get('放弃并重来')();
        assert.equal(retry, previousRetry);
        assert.deepEqual([resumed, save.data.gems, save.data.winStreak], [before + 2, 0, 3]);
        lose(id, 4);
        buttons.get('钻石不足  ·  4 / 10')();
        assert.deepEqual([resumed, save.data.gems, save.data.winStreak], [before + 2, 4, 3]);
        assert(labels.includes('签到或挑战可获钻石'));
        buttons.get('放弃并重来')();
        assert.deepEqual([retry, save.data.winStreak], [id, 0]);
    }
    lose(2, 20, false);
    assert.deepEqual([...buttons.keys()].sort(), ['放弃并重来', '返回庄园'].sort());
    buttons.get('返回庄园')();
    assert.deepEqual([returned, save.data.winStreak], [1, 0]);
}
console.log('PASS result dialogs: ad, diamond threshold, insufficient balance, streak, retry and exit');

// The first return follows the actual grant, including the early bath and rainbow cake.
for (const id of [7, 21, 30, 35, 40, 45, 50, 55, 60]) {
    reset();
    buttons.clear();
    const level = getLevelConfig(id);
    const cat = modules.GameConfig.CATS.find(c => c.id === level.asmr.rewardCatId);
    const title = '带' + cat.name + (level.mode === 'asmr_spa' ? '回庄园' : '回家');
    save.unlockCat(cat.id);
    settleLevel(level, cat.id);
    assert(buttons.has(title), 'first return at ' + id);
    const home = app.showHome, calls = [];
    app.showHome = value => calls.push(value);
    const before = JSON.stringify(save.data);
    const visit = buttons.get(title);
    visit(); visit();
    assert.deepEqual(calls, [cat.id]);
    assert.equal(JSON.stringify(save.data), before);
    app.showHome = home;
    buttons.clear();
    settleLevel(level);
    assert(!buttons.has(title), 'replay at ' + id);
}
console.log('PASS nine adoption returns: grant identity, single welcome, no replay or balance write');

reset();
save.data.ownedFurniture = FURNITURE_LIST.slice(0, 23).map(f => f.id);
save.unlockCat('cat_rose');
settleLevel(getLevelConfig(35), 'cat_rose');
assert(labels.some(l => l.includes('蔷薇已入住') && l.includes('再添 5 件开鲜花暖房')));
assert(buttons.has('带蔷薇回家'));
save.data.fish = 0;
settleLevel(getLevelConfig(36));
const target = FURNITURE_LIST[23];
assert(labels.some(l => l.includes(target.name) && l.includes('还差 ' + (target.cost - save.data.fish))));
save.data.fish = target.cost;
settleLevel(getLevelConfig(37));
assert(labels.some(l => l.includes('可添' + target.name)));
save.data.ownedFurniture = FURNITURE_LIST.map(f => f.id);
settleLevel(getLevelConfig(61));
assert(!labels.some(l => /可添|还差/.test(l)));
console.log('PASS 6D-2 settlement: first rug, resident before room, settled price gap, affordable and complete');

reset();
save.data.ownedFurniture = FURNITURE_LIST.slice(0, 25).map(f => f.id);
save.unlockCat('cat_owl');
settleLevel(getLevelConfig(40), 'cat_owl');
assert(labels.some(l => l.includes('墨宝已入住') && l.includes('再添 6 件开魔法书屋')));
assert(buttons.has('带墨宝回家'));
buttons.delete('带墨宝回家');
settleLevel(getLevelConfig(40));
assert(!buttons.has('带墨宝回家'));
assert(labels.some(l => l.includes('墨宝又翻到')));
console.log('PASS library settlement: locked room guidance, first invitation only');

reset();
save.data.ownedFurniture = FURNITURE_LIST.slice(0, 31).map(f => f.id);
save.unlockCat('cat_melody');
settleLevel(getLevelConfig(45), 'cat_melody');
assert(labels.some(l => l.includes('音符已入住') && l.includes('再添 3 件开音乐琴房')));
assert(buttons.has('带音符回庄园'));
buttons.delete('带音符回庄园');
settleLevel(getLevelConfig(45));
assert(!buttons.has('带音符回庄园'));
assert(labels.some(l => l.includes('喵呜圆舞曲')));
console.log('PASS music settlement: locked room guidance, first invitation only');

reset();
save.data.ownedFurniture = FURNITURE_LIST.slice(0, 34).map(f => f.id);
save.unlockCat('cat_palette');
settleLevel(getLevelConfig(50), 'cat_palette');
assert(labels.some(l => l.includes('颜料已入住') && l.includes('再添 3 件开奶油画室')));
assert(buttons.has('带颜料回家'));
buttons.delete('带颜料回家');
settleLevel(getLevelConfig(50));
assert(!buttons.has('带颜料回家'));
assert(labels.some(l => l.includes('一缕阳光')));
console.log('PASS studio settlement: locked room guidance and one invitation');

reset();
save.data.ownedFurniture = FURNITURE_LIST.slice(0, 37).map(f => f.id);
save.unlockCat('cat_popcorn');
settleLevel(getLevelConfig(55), 'cat_popcorn');
assert(labels.some(l => l.includes('爆米花已入住') && l.includes('再添 4 件开星空影院')));
assert(buttons.has('带爆米花回家'));
buttons.delete('带爆米花回家');
settleLevel(getLevelConfig(55));
assert(!buttons.has('带爆米花回家'));
assert(labels.some(l => l.includes('星空温泉准备好了')));
assert(labels.some(l => l.includes('爆米花泡完汤')));
console.log('PASS cinema settlement: locked room guidance and one invitation');

reset();
save.data.ownedFurniture = FURNITURE_LIST.slice(0, 41).map(f => f.id);
save.unlockCat('cat_cosmos');
settleLevel(getLevelConfig(60), 'cat_cosmos');
assert(labels.some(l => l.includes('星河已入住') && l.includes('再添 4 件开观星阁楼')));
assert(buttons.has('带星河回家'));
assert(buttons.has('继续第 61 关'));
assert(labels.includes('无限模式 · 货架分拣'));
buttons.delete('带星河回家');
settleLevel(getLevelConfig(60));
assert(!buttons.has('带星河回家'));
assert(labels.includes('银河庆典蛋糕完成！'));
assert(labels.some(l => l.includes('最甜的一颗星')));
console.log('PASS observatory settlement: locked attic, first welcome and endless continuation');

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


// Split-build simulation. Use the actual view and bundle queues, but no network,
// player storage, or real time. A stalled first visit must not spend level time.
{
    const routes = modules.BundleIndex.bundleIndex;
    routes.one = routes.two = 'room';
    const pending = [], results = [];
    modules.cc.assetManager = {
        getBundle: () => null,
        loadBundle(name, options, done) {
            assert.equal(name, 'room');
            assert.equal(options.maxRetryCount, 1);
            pending.push(done);
        },
    };
    const { withBundle } = modules.ResourceLoader;
    try {
        withBundle('one', b => results.push(b));
        withBundle('two', b => results.push(b));
        assert.equal(pending.length, 1);
        pending.shift()(Error('offline'));
        assert.equal(pending.length, 0);
        assert.deepEqual(results, [null, null]);
        withBundle('one', b => results.push(b));
        const recovered = {};
        pending.shift()(null, recovered);
        assert.equal(results[2], recovered);
        AssetManager.beginView();
        AssetManager.loadSpriteFrame('one', () => assert.fail('stale view'));
        AssetManager.beginView();
        pending.shift()(null, { load: () => assert.fail('retired view downloaded an image') });
        assert(AssetManager.viewReady && !AssetManager.viewFailed);
        AssetManager.splitBuild = true;
        const simulated = new GameApp();
        simulated.createPage();
        simulated.ensureAllLayers = noop;
        let released = 0;
        AssetManager.loadSpriteFrame('outgoing', noop);
        requests.get('outgoing/spriteFrame')(null, {isValid:true, addRef:noop, decRef(){ released++; }});
        simulated.activeGame = {destroy:noop};
        simulated.startLevel(1);
        let returned = 0;
        simulated.showHome = () => { AssetManager.beginView(); returned++; };
        simulated.activeGame.update = () => assert.fail('timer before art');
        const initialWrites = writes;
        AssetManager.loadSpriteFrame('two', noop);
        for (let n=0; n<40; n++) simulated.update(0.05);
        assert(simulated.transition && !simulated.page.active);
        pending.shift()(Error('offline'));
        for (let n=0; n<4; n++) simulated.update(0.05);
        assert.equal(returned, 1);
        assert.equal(released, 0);
        AssetManager.beginView();
        assert.equal(released, 1);
        assert(!simulated.transition && !simulated.session && !simulated.activeGame);
        assert.equal(writes, initialWrites);
    } finally {
        delete routes.one;
        delete routes.two;
        delete modules.cc.assetManager;
        AssetManager.splitBuild = false;
    }
    console.log('PASS split loading: coalescing, retry, stale view, slow board, safe return and no charges');
}

// Replay navigation follows the level just played, independently of the saved home level.
raw = JSON.stringify(endless);
reload();
const replayApp = new GameApp();
replayApp.createPage();
replayApp.ensureAllLayers = noop;
const destinations = [];
replayApp.startLevel = id => destinations.push(id);
replayApp.showHome = () => destinations.push(save.data.currentLevel);
replayApp.showSimulatedAdModal = (_, reward) => reward();
for (const enabled of [false, true]) for (const id of [3, 4, 6, 7, 11, 15, 21, 25, 60]) {
    modules.GameConfig.REWARDED_ADS_ENABLED = enabled;
    const next = id === 7 ? '继续营业' : `继续第 ${id + 1} 关`;
    buttons.clear();
    labels.length = 0;
    const before = save.data.fish;
    replayApp.showWinPopup(getLevelConfig(id), 12);
    const earned = save.data.fish - before;
    assert(earned > 0 && labels.includes(`鱼干 +${earned}`), 'settled fish on level ' + id);
    assert.equal(buttons.has(`看广告再领 ${earned} 鱼干`), enabled);
    buttons.get(next)();
    buttons.get(next)();
    assert.deepEqual(destinations.splice(0), [id + 1]);
    replayApp.showWinPopup(getLevelConfig(id), 12);
    buttons.get(id === 7 ? '回庄园' : '回庄园翻新')();
    assert.deepEqual(destinations.splice(0), [89]);
}
buttons.clear();
const fishBeforeReplay = save.data.fish;
replayApp.showWinPopup(getLevelConfig(5), 0);
const replayFish = save.data.fish - fishBeforeReplay;
assert(replayFish > 0 && labels.includes(`鱼干 +${replayFish}`));
const take = buttons.get(`看广告再领 ${replayFish} 鱼干`);
take(); take();
assert(labels.includes(`已加领 ${replayFish} 鱼干`));
assert.deepEqual(destinations, []);
buttons.get('继续第 6 关')();
assert.equal(save.data.fish, fishBeforeReplay + 2 * replayFish);
assert.deepEqual(destinations, [6]);
reload();
assert.equal(save.data.currentLevel, 89);
assert.deepEqual(destinations.splice(0), [6]);
for (const level of [getLevelConfig(1), getLevelConfig(7), getLevelConfig(61), daily]) {
    buttons.clear();
    let grant;
    replayApp.showSimulatedAdModal = (_, fn) => { grant = fn; };
    const before = save.data.fish;
    replayApp.showWinPopup(level, 0);
    const earned = save.data.fish - before;
    const take = buttons.get(`看广告再领 ${earned} 鱼干`);
    take();
    buttons.get('回庄园')();
    assert.deepEqual(destinations, []);
    grant(); grant(); take();
    assert.equal(save.data.fish, before + earned * 2);
    assert.deepEqual(destinations, []);
    buttons.get('回庄园')();
    assert.deepEqual(destinations.splice(0), [89]);
}
modules.GameConfig.REWARDED_ADS_ENABLED = false;
console.log('PASS replay settlement, daily and endless: one extra payout, then explicit home or continue');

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
modules.cc.Node.EventType = { TOUCH_START: 'down', TOUCH_MOVE: 'move', TOUCH_CANCEL: 'cancel', TOUCH_END: 'up' };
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
button.getComponent = () => ({width:120,height:92,convertToNodeSpaceAR:()=>({x:104,y:0})});
button.down(finger(6));
button.move({...finger(6),getUILocation:()=>({x:104,y:0})});
button.up(finger(6));
assert.equal(taps, 2);
button.down(finger(7));
button.up(finger(7));
assert.equal(taps, 3);
console.log('PASS button ownership, duplicate releases, interrupted touch and retry');

// Actual one-shot art tweens, including a cake whose original scale is not one.
{
    const {rewardBeat, rewardShine} = modules.UIHelper;
    const cc = modules.cc;
    const ends = [];
    cc.Node = class {
        getComponent() { return null; }
        addComponent() { return { setContentSize:noop }; }
        setPosition() {}
        setScale() {}
        destroy() { this.dead = true; }
    };
    cc.Sprite = {SizeMode:{CUSTOM:0}};
    cc.Vec3 = class { constructor(x,y,z) { Object.assign(this,{x,y,z}); } };
    const timeline = cc.tween;
    cc.tween = target => Object.assign(timeline(target), {
        to(seconds, state) { ends.push(state.scale); return this.delay(seconds); }
    });
    AssetManager.loadSpriteFrame = noop;
    const before = writes;
    for (const quick of [false,true]) {
        events.length = 0;
        const children = [];
        rewardBeat({scale:{x:0.34,y:0.34}},0.1,quick);
        assert.equal(ends.at(-1).x,0.34);
        rewardShine({addChild:n=>children.push(n)},0,325,186,quick);
        assert.equal(children.length,quick ? 2 : 4);
        assert(events.every(e=>e.time <= (quick ? 0.4 : 0.76)));
        events.forEach(e=>e.fn());
        assert(children.every(n=>n.dead));
    }
    assert.equal(writes,before);
    console.log('PASS result art: delayed shelf reveal, replay timing, original scale, cleanup and no writes');
}

// The outgoing and incoming cards can share an already packed texture during a fade.
{
    const cc = modules.cc;
    const slices = [];
    cc.Node = class {
        static EventType = {NODE_DESTROYED: 'destroy'};
        isValid = true;
        getComponent() { return null; }
        addComponent() { return {isValid: true, setContentSize: noop}; }
        setScale() {}
        setPosition() {}
        once(event, cb) { this[event] = cb; }
    };
    cc.Sprite = {SizeMode: {CUSTOM: 0}, Type: {SLICED: 1}};
    const source = {
        packable: true, original: {texture: 'shared'},
        clone() {
            const slice = {...this, destroy() { this.destroyed = true; }};
            slices.push(slice);
            return slice;
        },
    };
    AssetManager.loadSpriteFrame = (_, ready) => ready(source);
    const cards = [];
    for (let i = 0; i < 2; i++) modules.UIHelper.drawHintPaper({addChild: n => cards.push(n)}, 640, 102);
    cards[0].destroy();
    assert(source.packable && !source.destroyed);
    assert(slices[0].destroyed && !slices[1].destroyed);
    assert(slices.every(s => s.original === source.original && !s.packable));
    console.log('PASS shared HUD art: disposable slices never own the source atlas entry');
}
