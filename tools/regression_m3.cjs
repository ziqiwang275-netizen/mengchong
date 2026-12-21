// Run the actual M3 handlers with in-memory state and no rendering.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require(process.env.TYPESCRIPT_PATH ||
    'C:/ProgramData/cocos/editors/Creator/3.8.8/resources/app.asar.unpacked/node_modules/typescript');
const noop = () => {};
const save = { data: { props: { magnet: 2 } }, recordRushOrderServed: noop, save: noop };
const modules = {
    cc: { Color: class {}, Vec2: { distance: (a, b) => Math.hypot(b.x - a.x, b.y - a.y) } },
    AudioManager: { AudioManager: { instance: { playSfx: noop, playMatchCombo: noop } } },
    SaveManager: { SaveManager: { instance: save } },
    UIHelper: { COLORS: {}, createUINode: () => ({ setPosition: noop }), spawnFloatText: noop, spawnSparkles: noop },
};
function load(file) {
    const src = fs.readFileSync(path.join(__dirname, '../CozyCatTidy/assets/scripts', file + '.ts'), 'utf8');
    const js = ts.transpileModule(src, { compilerOptions: {
        target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS,
    } }).outputText;
    const exports = {};
    new Function('exports', 'require', js)(exports, id => modules[path.basename(id)]);
    modules[path.basename(file)] = exports;
    return exports;
}
const { getLevelConfig, displayGoods, openingBackdrop, stageArt, ITEMS, ITEM_MAP } = load('core/GameConfig');
{
    const resources = path.join(__dirname, '../CozyCatTidy/assets/resources');
    for (const id of [31, 32, 33, 34, 35]) {
        const level = getLevelConfig(id);
        const art = stageArt(level);
        assert(art.flowerShop && openingBackdrop(level) === 'textures/a6/stage');
        assert(fs.existsSync(path.join(resources, art.backdrop + '.jpg')));
        const goods = ITEMS.map(item => displayGoods(level, item.id));
        assert.deepEqual(goods.map(item => item.id), ITEMS.map(item => item.id));
        assert.equal(new Set(goods.map(item => item.texture)).size, ITEMS.length);
        const sprites = [...goods.map(item => item.texture), art.shelf?.cubby, art.box?.liner, art.box?.lid, 'textures/a6/rose'];
        for (const sprite of sprites.filter(Boolean)) assert(fs.existsSync(path.join(resources, sprite + '.png')), sprite);
        const daily = { ...level, isDailyChallenge: true };
        assert.equal(openingBackdrop(daily), null);
        assert.equal(displayGoods(daily, 'plant'), ITEM_MAP.plant);
    }
    assert.equal(displayGoods(getLevelConfig(33), 'paw_cup').texture, displayGoods(getLevelConfig(34), 'paw_cup').texture);
    assert.equal(displayGoods(getLevelConfig(36), 'plant'), ITEM_MAP.plant);
    assert.equal(displayGoods(getLevelConfig(30), 'plant').texture, 'textures/a5/goods_plant');
    console.log('PASS rose conservatory: unique items, matching tea sets, all assets, daily and chapter boundaries');
}
load('ui/CakeParty');
const { BistroRushGame } = load('gameplay/BistroRushGame');
const { AsmrBonusGame } = load('gameplay/AsmrBonusGame');
const customer = (recipe, patience) => ({ recipe, patience, cat: {name: '猫'} });
function kitchen() {
    return Object.assign(Object.create(BistroRushGame.prototype), {
        level: getLevelConfig(6), cfg: { targetOrders: 12 }, customers: [
            customer(['milk', 'milk'], 10), customer(['milk', 'milk'], 3),
            customer(['pudding', 'tuna_can', 'milk'], 20),
        ], trayItems: [], tipBonusFish: 0, servedCount: 0, combo: 0, feverTimeLeft: 0, feverEnergy: 0,
        renderTray: noop, renderCustomerSlot: noop, drawPatienceBar: noop, counterMessage: {},
        timeLeft: 45, instantReadyAt: 0, cbs: {},
    });
}
{
    const g = kitchen();
    const pick = id => g.onPickIngredient(id);
    pick('milk');
    pick('jam_jar');
    assert.deepEqual(g.trayItems, ['milk']);
    pick('milk');
    assert(!g.customers[1].cat);
    pick('tuna_can');
    pick('milk');
    pick('pudding');
    assert.equal(g.servedCount, 2);
    assert.deepEqual(g.trayItems, []);
}
{
    const g = kitchen();
    g.onPickIngredient('tuna_can');
    g.onPickIngredient('milk');
    g.customers[2].patience = 0.1;
    g.update(0.2);
    assert.deepEqual(g.trayItems, ['milk']);
    g.useInstantServeProp();
    g.useInstantServeProp();
    assert.equal(save.data.props.magnet, 1);
    assert.equal(g.servedCount, 1);
    assert.deepEqual(g.trayItems, ['milk']);
    save.data.props.magnet = 0;
    g.instantReadyAt = 0;
    g.cbs.onWatchAd = (_, win, cancel) => { cancel(); win(); };
    g.useInstantServeProp();
    assert.equal(g.servedCount, 1);
    g.instantReadyAt = 0;
    g.cbs.onWatchAd = (_, win) => { win(); win(); };
    g.useInstantServeProp();
    assert.equal(g.servedCount, 2);
}
console.log('PASS order multiplicity, wrong pick, consecutive serve, expiry, rush and ad callbacks');
{
    const pending = [], wins = [];
    const g = kitchen();
    g.cfg.targetOrders = 1;
    g.trayMessage = {};
    g.cbs.onWin = value => wins.push(value);
    modules.cc.tween = () => ({
        to() { return this; }, delay() { return this; },
        call(fn) { pending.push(fn); return this; }, start: noop,
    });
    for (const c of g.customers) c.cardNode = { getComponent: () => ({}) };
    g.onPickIngredient('milk');
    g.onPickIngredient('milk');
    assert.equal(g.customers[1].respawnDelay, 0.55);
    assert.equal(g.finished, true);
    assert.match(g.trayMessage.string, /全部送达.*\+2/);
    g.update(1);
    g.onPickIngredient('milk');
    g.serveCustomer(g.customers[0], true);
    assert.equal(g.servedCount, 1);
    assert.deepEqual(wins, []);
    pending.forEach(callback => callback());
    assert.deepEqual(wins, [2]);
    delete modules.cc.tween;
    console.log('PASS final order locks input before delivery, single settlement with exact tip');
}
for (let id = 1; id <= 60; id++) {
    const cfg = getLevelConfig(id).orderRush;
    if (!cfg) continue;
    const g = kitchen();
    g.cfg = cfg;
    const [a, b, c, wrong] = cfg.ingredientIds;
    const recipe = cfg.maxIngredientsPerOrder === 3 ? [a, b, b] : [a, b];
    g.customers = [customer(recipe, 10), customer([b, c], 10)];
    g.onPickIngredient(b);
    g.onPickIngredient(wrong);
    assert.deepEqual(g.trayItems, [b]);
    if (recipe.length === 3) g.onPickIngredient(b);
    g.onPickIngredient(a);
    g.onPickIngredient(c);
    g.onPickIngredient(b);
    assert.equal(g.servedCount, 2);
    assert.equal(g.combo, 2);
    console.log('PASS consecutive orders', id);
}
function puzzle(level) {
    const g = Object.assign(Object.create(AsmrBonusGame.prototype), {
        level, targets: [], completedWorkUnits: 0, stroke: { worked: false },
        drawWorkProgress: noop, renderTargetVisual: noop, updateProgressUI: noop,
        showRateLimitedTip: noop, updateSubjectVisualMilestone: noop, finishLevel() { this.finished = true; },
    });
    g.setupToolsForMode();
    if (level.mode === 'asmr_cake') g.buildCakeRecipePuzzle();
    else if (level.mode === 'asmr_unbox') g.buildUnboxingOrderPuzzle();
    else if (level.mode === 'asmr_garden') g.buildGardenPuzzle();
    else g.buildLayeredCleaningPuzzle(level.mode === 'asmr_clean' ? 'furniture' : level.mode === 'asmr_onsen' ? 'onsen' : 'spa');
    return g;
}
function runStroke(samples) {
    const g = puzzle(getLevelConfig(7));
    const t = g.targets.find(t => t.kind === 'fur');
    g.selectedTool = 'dryer';
    g.scrubAt(t.x, t.y, 10);
    assert.equal(t.hp, 100);
    g.selectedTool = t.requiredTool;
    const pt = i => ({ x: t.x - 40 + 80 * i / samples, y: t.y });
    for (let i = 0; i < samples; i++) g.scrubSegment(pt(i), pt(i + 1));
    assert(Math.abs(t.hp - 56) < 0.001);
    g.cancelGesture();
    g.scrubAt(t.x, t.y, 10);
    assert(Math.abs(t.hp - 56) < 0.001);
}
for (const samples of [1, 6, 30, 60, 120]) runStroke(samples);
for (let id = 1; id <= 60; id++) {
    const level = getLevelConfig(id);
    if (!level.mode.startsWith('asmr')) continue;
    const g = puzzle(level);
    const expected = g.targets.reduce((n, t) => n + g.countTargetStages(t), 0);
    for (const tool of g.tools) {
        g.selectedTool = tool.id;
        for (let step = 0; step < expected; step++) {
            const t = g.targets.find(t => !t.done && !g.isTargetBlocked(t) && t.requiredTool === tool.id);
            if (!t) break;
            g.stroke = { worked: false };
            const a = { x: t.x - 43, y: t.y }, b = { x: t.x + 43, y: t.y };
            g.scrubAt(a.x, a.y, 10);
            g.scrubSegment(a, b);
            g.scrubSegment(b, a);
        }
    }
    assert(g.finished && g.completedWorkUnits === expected, 'stage ' + id);
    g.totalWorkUnits = expected;
    g.stageTitleLabel = { string: '还剩 1 处' };
    g.toolDescLabel = { string: '操作中' };
    AsmrBonusGame.prototype.updateProgressUI.call(g);
    assert.match(g.stageTitleLabel.string, /完成/);
    assert.equal(g.toolDescLabel.string, '');
    console.log('PASS interaction', id, expected);
}
