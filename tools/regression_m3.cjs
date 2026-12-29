// Run the actual M3 handlers with in-memory state and no rendering.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require(process.env.TYPESCRIPT_PATH ||
    'C:/ProgramData/cocos/editors/Creator/3.8.8/resources/app.asar.unpacked/node_modules/typescript');
const noop = () => {};
const save = { data: { props: { magnet: 2 } }, recordRushOrderServed: noop, save: noop };
const modules = {
    cc: { Color: class {}, Vec2: { distance: (a, b) => Math.hypot(b.x - a.x, b.y - a.y) },
        Tween: { stopAllByTarget: noop } },
    AudioManager: { AudioManager: { instance: {
        playSfx: noop, playMatchCombo: noop, delayedEffect(name) { return () => this.playSfx(name); },
        playStroke: noop, updateStroke: noop,
    } } },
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
load('core/Language');
const { getDailyChallengeLevel, getLevelConfig, displayGoods, openingBackdrop, stageArt, stageTemplateId, ITEMS, ITEM_MAP } = load('core/GameConfig');
{
    const packingIds = [18, 23, 28, 33, 38, 43, 48, 53, 58];
    const modes = ['asmr_unbox', 'asmr_spa', 'asmr_clean', 'asmr_cake', 'asmr_onsen', 'asmr_garden'];
    // Two full rotations of the longer pool, including the reward cap at level 165.
    for (let round = 0; round < 18; round++) {
        const pack = getLevelConfig(63 + round * 6);
        const asmr = getLevelConfig(66 + round * 6);
        assert.equal(pack.mode, 'packing');
        const source = getLevelConfig(packingIds[round % packingIds.length]);
        assert.deepEqual(pack.packing, source.packing);
        assert.equal(stageTemplateId(pack), source.id);
        assert.equal(stageArt(pack).box, stageArt(source).box);
        assert.equal(openingBackdrop(pack), openingBackdrop(source));
        for (const { itemId } of pack.packing.pieces) {
            assert.deepEqual(displayGoods(pack, itemId), displayGoods(source, itemId));
        }
        assert.equal(asmr.mode, modes[round % modes.length]);
        const original = getLevelConfig([3, 7, 11, 15, 21, 25][round % modes.length]);
        assert.equal(stageTemplateId(asmr), original.id);
        assert.equal(openingBackdrop(asmr), openingBackdrop(original));
        assert.equal(asmr.asmr.subtitle, original.asmr.subtitle);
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
    const dates = ['2026-12-18', '2026-12-19', '2026-12-20'];
    const daily = dates.map(getDailyChallengeLevel);
    const rush = daily.find(l => l.orderRush), shelf = daily.find(l => l.shelf);
    assert.equal(rush.id, 9001);
    assert.equal(shelf.id, 9002);
    assert.equal(stageArt(shelf), undefined); // Daily shelves use rotatingShelfArt.
    assert.equal(openingBackdrop(rush), openingBackdrop(getLevelConfig(47)));
    assert.equal(stageArt(rush).service, 'studio');
    assert.equal(displayGoods(rush, 'milk').name, '鲜奶小瓶');
    for (const item of rush.orderRush.ingredientIds) {
        assert.deepEqual(displayGoods(rush, item), displayGoods(getLevelConfig(47), item));
    }
    console.log('PASS daily: painted tea counter, edible order art and independent shelf rotation');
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
    assert.equal(displayGoods(getLevelConfig(61), 'book'), ITEM_MAP.book);
    for (const id of [66, 87, 93, 99, 105, 111]) {
        const level = getLevelConfig(id);
        assert.equal(displayGoods(level, 'book'), displayGoods(getLevelConfig(stageTemplateId(level)), 'book'));
    }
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
    const g = kitchen();
    g.timerLabel = { string: '0:01' };
    g.timeLeft = 0.02;
    g.cbs.onLose = () => assert.equal(g.timerLabel.string, '0:00');
    g.update(0.04);
    assert(g.finished);
    g.updateFeverBar = noop;
    g.revive();
    assert.equal(g.timerLabel.string, '0:35');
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
        const scene = openingBackdrop(level);
        assert(scene && fs.existsSync(path.join(__dirname, '../CozyCatTidy/assets/resources', scene + '.jpg')));
        const goods = cfg.ingredientIds.map(id => displayGoods(level, id));
        assert.deepEqual(goods.map(g => g.id), cfg.ingredientIds);
        assert.equal(new Set(goods.map(g => g.texture)).size, 6);
        for (const g of goods) {
            assert.doesNotMatch(g.name, /颜料|洗笔|镜筒|水晶|薰衣草/);
            assert(fs.existsSync(path.join(__dirname, '../CozyCatTidy/assets/resources', g.texture + '.png')));
        }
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
            // The paw points at the ingredient illustration, above its shelf label.
            assert.deepEqual(g.guideHandNode, { x: [-208, 0, 208][i % 3], y: i < 3 ? -67 : -255 });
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
    const tick = { active: false }, quantity = { node: { parent: {} } };
    const slot = { checks: [{ indices: [0, 2], tick, quantity }] };
    g.tick = check => { check.active = true; };
    for (const [rest, label, checked] of [[null, '×2', false], [[1,2], '1/2', false], [[1], '2/2', true], [null, '×2', false]]) {
        g.updateOrderMarks(slot, rest);
        assert.equal(quantity.string, label);
        assert.equal(quantity.node.parent.active, !checked);
        assert.equal(tick.active, checked);
    }
    Object.assign(slot, {cat: {name: '栗子'}, guestName: {}, patience: 5.7, maxPatience: 26,
        patienceGfx: { clear: noop, roundRect: noop, fill: noop }});
    for (const [fever, title] of [[0, '栗子 · 6秒'], [5, '栗子'], [0, '栗子 · 6秒']]) {
        g.feverTimeLeft = fever;
        BistroRushGame.prototype.drawPatienceBar.call(g, slot);
        assert.equal(slot.guestName.string, title);
        assert.equal(slot.patience, 5.7);
    }
}
{
    const g = kitchen();
    g.ingredientHints = new Map(['milk','pudding','tuna_can','jam_jar'].map(id => [id, {}]));
    g.trayMessage = {};
    g.tipTime = 0;
    const marked = () => {
        g.refreshOrderMatches();
        return [...g.ingredientHints].filter(([, node]) => node.active).map(([id]) => id);
    };
    assert.deepEqual(marked(), []);
    g.onPickIngredient('milk');
    assert.deepEqual(marked(), ['milk','pudding','tuna_can']);
    g.onPickIngredient('jam_jar');
    assert.deepEqual(marked(), ['milk','pudding','tuna_can']);
    assert.deepEqual(g.trayItems, ['milk']);
    g.customers[2].cat = null;
    assert.deepEqual(marked(), ['milk']);
    g.customers = [customer(['milk','pudding','pudding'], 10)];
    g.tipTime = 0;
    assert.deepEqual(marked(), ['pudding']);
    assert.match(g.trayMessage.string, /×2/);
    g.onPickIngredient('pudding');
    assert.deepEqual(marked(), ['pudding']);
    g.onPickIngredient('pudding');
    assert.deepEqual(marked(), []);
    console.log('PASS rush cues: partial tray, alternatives, mismatch, departure, duplicate and delivery');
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
    g.rushPropLabel = {};
    g.updateProgressUI();
    assert.equal(g.rushPropLabel.string, '0');
    g.cbs.onWatchAd = () => assert.fail('unexpected ad');
    g.useInstantServeProp();
    assert(!g.waitingForAd && g.servedCount === 1);
    assert.deepEqual(g.trayItems, ['milk']);
    g.instantReadyAt = 0;
    modules.GameConfig.REWARDED_ADS_ENABLED = true;
    let oldCancel, oldReward;
    g.cbs.onWatchAd = (_, win, cancel) => { oldCancel = cancel; oldReward = win; cancel(); win(); };
    g.useInstantServeProp();
    assert.equal(g.servedCount, 1);
    g.instantReadyAt = 0;
    g.cbs.onWatchAd = (_, win) => {
        const before = [g.timeLeft, ...g.customers.map(c => c.patience)];
        oldReward();
        oldCancel();
        assert(g.waitingForAd);
        g.update(40);
        assert.deepEqual([g.timeLeft, ...g.customers.map(c => c.patience)], before);
        win(); win();
    };
    g.useInstantServeProp();
    assert.equal(g.servedCount, 2);
    modules.GameConfig.REWARDED_ADS_ENABLED = false;
}
console.log('PASS order multiplicity, wrong pick, consecutive serve, expiry, rush and ad callbacks');
{
    const g = kitchen();
    const before = { ...save };
    const writes = [];
    save.data = { props: { undo: 0, shuffle: 0, magnet: 1 }, served: 0 };
    save.save = () => writes.push(JSON.stringify(save.data));
    save.recordRushOrderServed = n => { save.data.served += n; save.save(); };
    g.customers[1].isGolden = true;
    g.useInstantServeProp();
    assert.equal(writes.length, 1, 'save instant delivery, golden drop and order count together');
    const result = JSON.parse(writes[0]);
    assert.equal(result.served, 1);
    assert.equal(Object.values(result.props).reduce((a,b) => a+b), 1);
    Object.assign(save, before);
}
{
    const g = kitchen();
    g.onPickIngredient('tuna_can');
    g.onPickIngredient('milk');
    g.customers[0] = { cat: null, recipe: [], respawnDelay: 0.1 };
    g.spawnCustomer = slot => Object.assign(slot, customer(['milk', 'tuna_can'], 26));
    g.ingredientHints = new Map();
    g.update(0.2);
    assert.equal(g.servedCount, 1, 'a new order already complete on the tray must be served');
    assert.deepEqual(g.trayItems, []);
    assert(!g.customers[0].cat);
    g.update(0.1);
    assert.equal(g.servedCount, 1);
}
{
    const g = kitchen();
    g.customers = [customer(['milk', 'pudding', 'tuna_can'], 0.1),
        customer(['milk', 'milk'], 0.1), customer(['pudding', 'pudding'], 10)];
    g.onPickIngredient('milk');
    g.onPickIngredient('pudding');
    g.update(0.2);
    assert.deepEqual(g.trayItems, ['pudding'], 'simultaneous departures must retain usable ingredients');
    g.feverTimeLeft = 0.15;
    g.update(0.2);
    assert(Math.abs(g.customers[2].patience - 9.75) < 1e-6, 'only time outside fever costs patience');
}
{
    const audio = modules.AudioManager.AudioManager.instance;
    const heard = [];
    audio.playSfx = name => heard.push(name);
    audio.playMatchCombo = n => heard.push('combo'+n);
    const g = kitchen();
    for (const [id, item, sound] of [
        [6,'milk','bottle'], [6,'pink_can','tin'], [12,'paw_cup','cup'], [19,'coffee_pot','cup'],
        [26,'fish_bag','paper'], [34,'pink_can','plate'], [37,'jam_jar','bottle'], [42,'pink_can','plate'],
        [47,'tuna_can','plate'], [52,'pink_can','bottle'], [52,'pudding','paper'], [52,'tuna_can','plate'],
        [57,'matcha_cake','plate'], [65,'pink_can','tin'],
    ]) {
        const level = getLevelConfig(id);
        assert(level.orderRush.ingredientIds.includes(item));
        const game = kitchen();
        const service = stageArt(level)?.service;
        if (service) game[service+'Service'] = true;
        game.customers = [customer([item,item],10)];
        game.onPickIngredient(item);
        assert.deepEqual(heard.splice(0), ['tray_'+sound]);
    }
    g.onPickIngredient('jam_jar');
    assert.deepEqual(heard.splice(0), ['sfx_btn']);
    const savedProps = save.data.props;
    save.data.props = { undo:0, shuffle:0, magnet:0 };
    for (const [i, expected] of ['serve','streak','fever','gold'].entries()) {
        g.customers = [{...customer(['milk','pudding'],10), isGolden:i===3}];
        g.onPickIngredient('milk');
        g.onPickIngredient('pudding');
        assert.deepEqual(heard.splice(0), ['tray_bottle','tray_plate','combo'+(i+1),'tray_'+expected]);
    }
    g.feverTimeLeft = 0;
    g.feverEnergy = 68;
    g.customers = [{...customer(['milk','milk'],10), isGolden:true}];
    g.serveCustomer(g.customers[0], true);
    assert.equal(g.feverTimeLeft, 8);
    assert.deepEqual(heard.splice(0), ['combo5','tray_gold']);
    save.data.props = savedProps;
    audio.playSfx = audio.playMatchCombo = noop;
    console.log('PASS 6F-6B: tray materials, wrong pick, order bells, instant and golden/fever priority');
}
{
    const pending = [], wins = [];
    const audio = modules.AudioManager.AudioManager.instance;
    const sounds = [];
    audio.playSfx = name => sounds.push(name);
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
    assert.deepEqual(wins, [2], 'save the final order before the receipt fades');
    assert.deepEqual(sounds, ['tray_bottle','tray_bottle','tray_serve']);
    pending.forEach(callback => callback());
    assert.deepEqual(sounds.slice(3), ['sfx_win']);
    audio.playSfx = noop;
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
        assert.equal(results.length, 1);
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
for (const id of [3, 7, 11, 15, 21, 25]) {
    const g = puzzle(getLevelConfig(id));
    const gfx = { moveTo: noop, lineTo: noop, stroke: noop, fill: noop, close: noop, circle: noop,
        ellipse: noop, clear: noop, arc: noop, quadraticCurveTo: noop };
    for (const kind of ({3:['tape','screw'],7:['mud','fur','water'],11:['mud','foam'],15:['cream','petal'],21:['water','foam'],25:['fur','mud','foam','water']})[id]) {
        const target = { kind, ringGfx: gfx, overlay: { setScale: noop, setPosition: noop },
            material: { setScale: noop, setPosition: noop, getComponent: () => ({}) },
            x: 13, y: -20, hp: 65, maxHp: 100, contactX: 3, contactY: -5 };
        AsmrBonusGame.prototype.drawWorkProgress.call(g, target);
        assert.deepEqual([target.hp, target.x, target.y, target.ringGfx], [65, 13, -20, gfx]);
    }
    let prev;
    g.toolCursorNode = { isValid: true, setPosition(x, y) {
        assert(Math.abs(x) <= 314 && y >= 45);
        if (prev) assert(x > prev.x && Math.hypot(x - prev.x, y - prev.y) <= 1.01);
        prev = { x, y };
    }};
    for (let x = -295; x <= 295; x++) g.positionTool({x, y: 0});
    assert(g.toolCursorNode.active);
    g.positionTool({x: 296, y: 0});
    assert(!g.toolCursorNode.active);
    g.stroke = { worked: true, id: 3 };
    const before = g.targets.map(t => t.hp);
    g.cancelGesture();
    g.cancelGesture();
    assert(!g.stroke && !g.toolCursorNode.active);
    assert.deepEqual(g.targets.map(t => t.hp), before);
    g.selectedTool = g.tools[0].id;
    let hints = 0;
    g.showGesture = () => { hints++; };
    g.triggerSmartPuzzleHint();
    g.triggerSmartPuzzleHint();
    assert.equal(hints, 1);
}
// Wash spots frame the face. The window and pool arcs apply only to fixed 50/55.
const cleaningPositions = level => puzzle(level).targets.map(t => [t.x, t.y]);
const original = [[-120,125],[-128,133],[115,118],[-130,-22],[12,8],[20,16],[125,-35],[117,-27],[-95,-165],[95,-160]];
for (const id of [11, 21, 78, 90]) assert.deepEqual(cleaningPositions(getLevelConfig(id)), original);
const wash = cleaningPositions(getLevelConfig(7));
for (const id of [45, 72]) assert.deepEqual(cleaningPositions(getLevelConfig(id)), wash);
for (const id of [7, 45, 50, 55]) {
    const level = getLevelConfig(id);
    const spa = level.mode === 'asmr_spa';
    assert.deepEqual(cleaningPositions({ ...level, isDailyChallenge: true }), spa ? wash : original);
    const g = puzzle(level);
    const spots = g.targets.filter(t => t.kind === 'mud');
    assert.equal(spots.length, 7);
    assert.deepEqual(spots.filter(t => g.isTargetBlocked(t)).map(t => t.id), ['mud_0', 'mud_3', 'mud_4']);
    assert.equal(g.targets.reduce((n, t) => n + g.countTargetStages(t), 0), 24);
    assert.deepEqual(g.tools.map(t => t.id), ['brush', 'soap', 'shower', 'dryer']);
    if (spa) {
        assert(g.targets.every(t => Math.abs(t.x) > 100 || t.y <= -60), 'leave the eyes clear');
    } else if (id === 50) {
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
{
    const g = puzzle(getLevelConfig(15));
    g.selectedTool = 'soap';
    const t = g.targets[0];
    for (const side of [-1, 1]) {
        g.stroke = { worked: false };
        const a = { x: t.x + side * 60, y: t.y };
        g.scrubAt(a.x, a.y, 10);
        g.scrubSegment(a, {x: t.x + side * 10, y: t.y + 8});
        g.cancelGesture();
    }
    assert.equal(t.icingTrail.filter(p => p.start).length, 2);
    assert(t.icingTrail.every(p => Math.hypot(p.x, p.y) <= 36.001));
    let x, lines = 0;
    g.drawIcingTrail(t, {moveTo(px) { x = px; }, lineTo(px) {
        assert(x * px > 0, 'do not bridge separate strokes');
        lines++;
    }, stroke: noop, circle: noop, fill: noop}, 0.7);
    assert(lines > 0);
    assert(Math.abs(t.hp - (80 - 1.1 * Math.hypot(50, 8))) < 0.001);
    for (const id of [3, 7, 11, 15, 21, 25]) {
        const game = puzzle(getLevelConfig(id));
        const spot = game.targets.find(a => !game.isTargetBlocked(a));
        game.selectedTool = spot.requiredTool;
        for (let i = 0; i < 10; i++) {
            game.stroke = { worked: false };
            game.scrubAt(spot.x, spot.y, 10);
            game.cancelGesture();
            assert.equal(game.completedWorkUnits, i === 9 ? 1 : 0);
        }
    }
    console.log('PASS continuous ASMR cursor, separate icing strokes, six tap fallbacks');
}
const foley = modules.AudioManager.AudioManager.instance;
const heard = [];
foley.playStroke = x => heard.push(x);
foley.playSfx = x => heard.push(x);
const byMode = {
    asmr_spa: ['comb','suds','rinse','air'],
    asmr_clean: ['comb','wipe','asmr_clear','rinse','air'],
    asmr_unbox: ['slice','asmr_peel','asmr_knock','asmr_lock','wax','buff'],
    asmr_onsen: ['comb','suds','ripple','asmr_drop','air'],
    asmr_garden: ['spade','soil','sprinkle','sun','asmr_bloom'],
    asmr_cake: ['pipe','smooth','asmr_berry','bake','satin','asmr_knot'],
};
{
    const g = puzzle(getLevelConfig(3));
    const [first,second] = g.targets;
    g.selectedTool = 'brush';
    g.scrubAt(second.x, second.y, 10);
    g.scrubAt(-290, -310, 10);
    g.scrubSegment(first, first);
    g.selectedTool = 'dryer';
    g.scrubAt(first.x, first.y, 10);
    assert.deepEqual(heard, []);
    g.selectedTool = 'brush';
    g.scrubAt(first.x, first.y, 10);
    assert.deepEqual(heard, ['slice']);
    g.cancelGesture();
    g.scrubAt(first.x, first.y, 100);
    assert.deepEqual(heard, ['slice']);
}
for (let id = 1; id <= 96; id++) {
    const level = getLevelConfig(id);
    if (!level.mode.startsWith('asmr')) continue;
    heard.length = 0;
    const g = puzzle(level);
    g.lastSfxTime = 0;
    const expected = g.targets.reduce((n, t) => n + g.countTargetStages(t), 0);
    g.totalWorkUnits = expected;
    g.toolCounts = new Map(g.tools.map(t => [t.id, { node: { parent: {} } }]));
    g.stageTitleLabel = {};
    g.toolDescLabel = {};
    for (const tool of g.tools) {
        g.selectedTool = tool.id;
        for (let step = 0; step < expected; step++) {
            const t = g.targets.find(t => !t.done && !g.isTargetBlocked(t) && t.requiredTool === tool.id);
            if (!t) break;
            const available = g.targets.filter(s => !s.done && !g.isTargetBlocked(s));
            for (const s of available) s.focus = {};
            AsmrBonusGame.prototype.updateProgressUI.call(g);
            for (const [id, label] of g.toolCounts) {
                const count = available.filter(s => s.requiredTool === id).length;
                assert.equal(label.node.parent.active, id !== tool.id && count > 0);
                assert.equal(label.string, String(count));
            }
            assert(g.stageTitleLabel.string && g.toolDescLabel.string.includes(tool.name));
            for (const s of available) assert.equal(s.focus.active, s.requiredTool === tool.id);
            if (t.kind === 'tape') assert(g.stageTitleLabel.string.includes(String(t.orderBadge)));
            g.stroke = { worked: false };
            const a = { x: t.x - 43, y: t.y }, b = { x: t.x + 43, y: t.y };
            g.scrubAt(a.x, a.y, 10);
            g.scrubSegment(a, b);
            g.scrubSegment(b, a);
        }
    }
    assert(g.finished && g.completedWorkUnits === expected, 'stage ' + id);
    if (byMode[level.mode]) {
        assert.deepEqual([...new Set(heard)], byMode[level.mode], 'foley ' + id);
        const counts = {asmr_clear:7, asmr_peel:4, asmr_lock:4, asmr_drop:7, asmr_bloom:5, asmr_berry:5, asmr_knot:1};
        for (const [cue, n] of Object.entries(counts)) {
            if (heard.includes(cue)) assert.equal(heard.filter(x => x === cue).length, n, cue);
        }
    } else assert(heard.length && heard.every(x => x.startsWith('sfx_')));
    AsmrBonusGame.prototype.updateProgressUI.call(g);
    for (const label of g.toolCounts.values()) assert(!label.node.parent.active);
    assert.match(g.stageTitleLabel.string, /完成/);
    assert.equal(g.toolDescLabel.string, '');
    console.log('PASS interaction', id, expected);
}
