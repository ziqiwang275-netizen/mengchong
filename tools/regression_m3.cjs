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
    const packingIds = [18, 23, 28, 33, 38, 43, 48, 53, 58];
    const modes = ['asmr_unbox', 'asmr_spa', 'asmr_clean', 'asmr_cake', 'asmr_onsen', 'asmr_garden'];
    // Two full rotations of the longer pool, including the reward cap at level 165.
    for (let round = 0; round < 18; round++) {
        const pack = getLevelConfig(63 + round * 6);
        const asmr = getLevelConfig(66 + round * 6);
        assert.equal(pack.mode, 'packing');
        assert.deepEqual(pack.packing, getLevelConfig(packingIds[round % packingIds.length]).packing);
        assert.equal(asmr.mode, modes[round % modes.length]);
        assert.deepEqual(Object.keys(asmr.asmr), ['subtitle']);
        for (const [level, first, base] of [[pack, 63, 126], [asmr, 66, 132]]) {
            assert.equal(level.id, first + round * 6);
            assert.equal(level.rewardFish, base + Math.min(35, Math.floor((level.id - 60) / 3)));
            assert.deepEqual(getLevelConfig(level.id), level);
        }
    }
    console.log('PASS endless: 9 packing templates, 6 ASMR modes, no fixed grants, stable retries and rewards');
}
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
    assert.equal(displayGoods(getLevelConfig(36), 'plant').texture, 'textures/a5/goods_plant');
    assert.equal(displayGoods(getLevelConfig(30), 'plant').texture, 'textures/a5/goods_plant');
    console.log('PASS rose conservatory: unique items, matching tea sets, all assets, daily and chapter boundaries');
}
for (const [start, theme, zone, cat, count, extras] of [
    [36, 'library', 'library', 'cat_owl', 8, ['quill', 'parcel', 'tome']],
    [41, 'music', 'music_room', 'cat_melody', 9, ['clef', 'towel']],
    [46, 'studio', 'art_studio', 'cat_palette', 12, ['window', 'paw', 'paint', 'sniff']],
    [51, 'cinema', 'cinema', 'cat_popcorn', 12, ['pool', 'watch', 'rest']],
    [56, 'observatory', 'observatory', 'cat_cosmos', 16, ['cake', 'gaze', 'dream']],
]) {
    const root = path.join(__dirname, '../CozyCatTidy/assets/resources');
    const base = 'textures/a6/' + theme + '/';
    const sprites = new Set(['room', ...extras].map(id => base + id));
    for (let id = start; id < start + 5; id++) {
        const level = getLevelConfig(id), art = stageArt(level);
        assert(art[theme] && openingBackdrop(level) === base + 'stage');
        assert(!art.flowerShop);
        const goods = ITEMS.map(item => displayGoods(level, item.id));
        assert.deepEqual(goods.map(item => item.id), ITEMS.map(item => item.id));
        assert.equal(new Set(goods.map(item => item.texture)).size, 16);
        assert.equal(goods.filter(g => g.texture.startsWith(base)).length, id === 47 ? count - 1 : count);
        if (id === 47) assert.equal(displayGoods(level, 'milk').name, '鲜奶小瓶');
        if (id === 52 || id === 57) {
            for (const ingredient of level.orderRush.ingredientIds) assert(displayGoods(level, ingredient).texture.startsWith(base));
        }
        if (id === 53 || id === 58) {
            for (const piece of level.packing.pieces) assert(displayGoods(level, piece.itemId).texture.startsWith(base));
        }
        if (id === 48) {
            for (const piece of level.packing.pieces) assert(displayGoods(level, piece.itemId).texture.startsWith(base));
            assert.equal(displayGoods(level, 'milk').name, '洗笔瓶');
        }
        for (const item of goods) sprites.add(item.texture);
        for (const asset of [art.backdrop, art.shelf?.cubby, art.box?.lid, art.box?.liner]) if (asset) sprites.add(asset);
        const daily = { ...level, isDailyChallenge: true };
        assert.equal(openingBackdrop(daily), null);
        assert.equal(displayGoods(daily, 'book'), ITEM_MAP.book);
    }
    assert.notEqual(stageArt(getLevelConfig(start)).shelf.cubby, stageArt(getLevelConfig(start + 3)).shelf.cubby);
    assert.equal(stageArt(getLevelConfig(start + 1)).service, theme);
    assert.equal(stageArt(getLevelConfig(start + 2)).box.liner, base + 'liner');
    assert.equal(getLevelConfig(start + 4).asmr.rewardCatId, cat);
    for (const id of [61, 66, 87, 93, 99, 105, 111]) assert.equal(displayGoods(getLevelConfig(id), 'book'), ITEM_MAP.book);
    const furniture = modules.GameConfig.FURNITURE_LIST.filter(f => f.zone === zone);
    assert.equal(furniture.length, 5);
    for (const f of furniture) {
        assert.equal(f.styles.length, 3);
        for (const style of f.styles) sprites.add(style.texture);
    }
    for (const sprite of sprites) {
        const file = path.join(root, sprite + (/\/(room|stage|pool)$/.test(sprite) ? '.jpg' : '.png'));
        assert(fs.existsSync(file), file);
        const meta = JSON.parse(fs.readFileSync(file + '.meta', 'utf8'));
        assert.equal(meta.subMetas.f9941.userData.trimType, 'none', file);
    }
    console.log(`PASS ${theme}: ${start}–${start + 4} assets, consistent item IDs, daily/endless fallback and 15 furniture styles`);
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
    const targets = [13, 15, 14, 15, 14, 12, 14, 15];
    const menus = [
        ['milk', 'pudding', 'pink_can'], ['milk', 'tuna_can', 'pink_can'],
        ['milk', 'pudding', 'paw_cup'], ['fish_bag', 'tuna_can', 'pink_can'],
        ['milk', 'pudding', 'fish_bag'],
    ];
    const variants = new Set();
    let total = 0;
    for (let round = 0; round < 80; round++) {
        const id = 65 + round * 6;
        const level = getLevelConfig(id);
        const cfg = level.orderRush;
        const [second, fourth, sixth] = menus[round % 5];
        assert.equal(level.mode, 'order_rush');
        assert.equal(cfg.targetOrders, targets[round % 8], 'order target ' + id);
        assert.deepEqual(cfg.ingredientIds, ['coffee_pot', second, 'matcha_cake', fourth, 'jam_jar', sixth], 'menu ' + id);
        assert.deepEqual([cfg.timeLimit, cfg.maxIngredientsPerOrder, cfg.goldenChance], [66, 3, 0.45]);
        assert.equal(level.rewardFish, 128 + Math.min(35, Math.floor((id - 60) / 3)));
        assert.deepEqual(getLevelConfig(id), level);
        variants.add([cfg.targetOrders, ...cfg.ingredientIds].join(','));
        total += cfg.targetOrders;
        if (round % 8 === 7) {
            assert.equal(total, 112);
            total = 0;
        }
    }
    assert.equal(variants.size, 20);
    console.log('PASS endless rush: 20 variants over two 40-round rotations, 112 orders per eight rounds');
}
{
    // Use the actual serving path to count hidden bonuses, including duplicate ingredients.
    const resources = path.join(__dirname, '../CozyCatTidy/assets/resources');
    modules.UIHelper.pin = noop;
    modules.UIHelper.createGuideHand = (_, x, y) => ({ x, y });
    for (const id of [65, 71, 77, 83, 89]) {
        const level = getLevelConfig(id);
        const cfg = level.orderRush;
        const ids = cfg.ingredientIds;
        assert.equal(new Set(ids).size, 6);
        function servesCombo(recipe) {
            const g = kitchen();
            g.level = level;
            g.cfg = cfg;
            g.customers = [customer(recipe, 10)];
            for (const item of recipe) g.onPickIngredient(item);
            assert.equal(g.servedCount, 1);
            assert([2, 7].includes(g.tipBonusFish));
            return g.tipBonusFish === 7;
        }
        let pairs = 0, triples = 0;
        for (const [i, a] of ids.entries()) {
            const item = displayGoods(level, a);
            assert.equal(item.id, a);
            assert(fs.existsSync(path.join(resources, item.texture + '.png')), item.texture);
            const g = kitchen();
            g.cfg = cfg;
            g.customers = [customer([a, a], 10)];
            g.spawnFirstGuideHand();
            assert.deepEqual(g.guideHandNode, { x: [-208, 0, 208][i % 3], y: i < 3 ? -320 : -484 });
            for (const b of ids) {
                if (servesCombo([a, b])) pairs++;
                for (const c of ids) if (servesCombo([a, b, c])) triples++;
            }
        }
        assert.deepEqual([pairs, triples], [6, 84]);
    }
    console.log('PASS five rush menus: assets, first guide and +5 hidden bonuses on 6/36 pairs and 84/216 triples');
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
    // Complete one joint rotation using a known combo. Include one golden order per run.
    const savedProps = save.data.props;
    for (let round = 0; round < 40; round++) {
        pending.length = 0;
        const rush = kitchen();
        rush.level = getLevelConfig(65 + round * 6);
        rush.cfg = rush.level.orderRush;
        save.data.props = { undo: 0, shuffle: 0, magnet: 0 };
        const results = [];
        rush.cbs.onWin = tips => results.push(tips);
        const target = rush.cfg.targetOrders;
        for (let n = 1; n <= target; n++) {
            const order = customer(['coffee_pot', 'matcha_cake'], 10);
            order.isGolden = n === 1;
            rush.customers = [order];
            rush.onPickIngredient('matcha_cake');
            rush.onPickIngredient('coffee_pot');
            assert.equal(rush.servedCount, n);
            assert.equal(!!rush.finished, n === target);
            assert.equal(order.respawnDelay, 0.55);
            if (n === 3) assert.equal(rush.feverTimeLeft, 8);
        }
        assert.equal(Object.values(save.data.props).reduce((a, b) => a + b), 1);
        assert.deepEqual(results, []);
        pending.forEach(callback => callback());
        // First two base tips 2, then 4, plus 5 per combo, 15 golden, 5 per order after the third.
        assert.deepEqual(results, [4 + (target - 2) * 4 + target * 5 + 15 + (target - 3) * 5]);
    }
    save.data.props = savedProps;
    delete modules.cc.tween;
    console.log('PASS final order lock, single settlement, 40 rush rounds with golden drops, combos and fever tips');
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
// Only fixed 50/55 move the spots. Each covering shares its own stain's hit area.
const cleaningPositions = level => puzzle(level).targets.map(t => [t.x, t.y]);
const original = cleaningPositions(getLevelConfig(45));
for (const id of [78, 90]) assert.deepEqual(cleaningPositions(getLevelConfig(id)), original);
for (const id of [50, 55]) {
    const level = getLevelConfig(id);
    assert.deepEqual(cleaningPositions({ ...level, isDailyChallenge: true }), original);
    const g = puzzle(level);
    const spots = g.targets.filter(t => t.kind === 'mud');
    assert.equal(spots.length, 7);
    assert.deepEqual(spots.filter(t => g.isTargetBlocked(t)).map(t => t.id), ['mud_0', 'mud_3', 'mud_4']);
    assert.equal(g.targets.reduce((n, t) => n + g.countTargetStages(t), 0), 24);
    assert.deepEqual(g.tools.map(t => t.id), ['brush', 'soap', 'shower', 'dryer']);
    if (id === 50) {
        assert.equal(spots.filter(t => t.x < 0).length, 4);
        assert(spots.every(t => Math.abs(t.x) >= 80), 'leave the window divider clear');
    } else {
        // Keep the water clear inside the elliptical rim and avoid floating above the pool.
        assert(spots.every(t => Math.hypot(t.x / 170, (t.y + 58) / 90) > 1 && t.y <= 60));
    }
    for (const [i, a] of g.targets.entries()) {
        const reach = a.radius + 14;
        assert(Math.abs(a.x) + reach <= 295 && a.y + reach <= 295 && a.y - reach >= -320);
        for (const b of g.targets.slice(i + 1)) {
            if (a.blockedByIds.includes(b.id)) continue;
            assert(Math.hypot(a.x - b.x, a.y - b.y) > reach + b.radius + 14, 'overlap ' + id + ' ' + a.id + '/' + b.id);
        }
    }
}
console.log('PASS split window and pool arc touch areas, stages and daily/endless isolation');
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
for (let id = 1; id <= 96; id++) {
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
