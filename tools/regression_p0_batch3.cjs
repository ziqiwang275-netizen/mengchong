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
        cake, newCatId: PARTY_CAT_ID, fish: 126, stars: 2,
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
    assert(labels.some(l => l.includes('+126 小鱼干')));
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
