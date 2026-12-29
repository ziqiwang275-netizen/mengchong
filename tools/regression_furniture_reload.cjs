// Save reload and furniture-display contract (headless; no real player save is read).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require(process.env.TYPESCRIPT_PATH ||
    'C:/ProgramData/cocos/editors/Creator/3.8.8/resources/app.asar.unpacked/node_modules/typescript');
let raw, writes = 0;
const modules = {
    cc: { sys: { localStorage: { getItem: () => raw, setItem: (_, s) => { raw = s; writes++; } } } },
    AudioManager: {}, AssetManager: {}, UIHelper: {}, CatAgent: {},
};
function load(file) {
    const source = fs.readFileSync(path.join(__dirname, '../CozyCatTidy/assets/scripts', file + '.ts'), 'utf8');
    const { outputText } = ts.transpileModule(source, {
        compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
    });
    const exports = {};
    new Function('exports', 'require', outputText)(exports, id => {
        const mod = modules[path.basename(id)];
        assert(mod, 'Missing engine double or project module: ' + id);
        return mod;
    });
    return modules[path.basename(file)] = exports;
}
load('core/Language');
const { FURNITURE_LIST } = load('core/GameConfig');
{
    const { MANOR_ZONES, roomScale } = modules.GameConfig;
    assert.equal(MANOR_ZONES.length, 12);
    assert.equal(new Set(FURNITURE_LIST.map(f => f.id)).size, 60);
    for (const f of FURNITURE_LIST) {
        assert.equal(f.styles.length, 3, f.id);
        if (f.zone === 'shop') continue; // Responsive slots are tested separately below.
        const room = MANOR_ZONES.find(z => z.id === f.zone);
        assert(roomScale(f.id) > 0 && f.scale > 0, f.id);
        assert(Math.abs(f.defaultX - room.centerX) + f.width * f.scale / 2 <= 351, f.id);
        assert(Math.abs(f.defaultY - room.centerY) + f.height * f.scale / 2 <= 420, f.id);
    }
    const width = id => { const f = FURNITURE_LIST.find(x => x.id === id); return f.width * f.scale; };
    assert(width('furn_cinema_screen') > width('furn_cinema_sofa'));
    assert(width('furn_grand_piano') > 2 * width('furn_phonograph'));
    assert(width('furn_bakery_case') > 2 * width('furn_cake_stand'));
}
const { SaveManager } = load('core/SaveManager');
const { ManorFloor, furnitureBase, PAWS } = load('gameplay/ManorFloor');
const { layoutShop, ShopEdits, useWideCounter, TREE_STOPS, BOOK_LEDGE } = load('ui/FurnishedShop');
load('ui/ShopMotion');
load('ui/SettingsIcons');
load('ui/ActionGuide');
const { RoomAmbience } = load('ui/RoomAmbience');
const { renovationOptions, renovationHint, progressHint, residentHint } = load('ui/RenovationGoal');
const { ShopHomeView } = load('ui/ShopHomeView');
// Exercise the actual background clock with lightweight render doubles.
{
    const ui = modules.UIHelper, cc = modules.cc;
    const saved = [cc.Color, ui.createUINode, ui.createSpriteNode];
    let updates = 0, created = 0;
    cc.Color = class {};
    ui.createUINode = ui.createSpriteNode = () => {
        created++;
        return {
            active:true, scale:{x:1,y:1},
            addComponent:()=>new Proxy({}, {get:(o,k)=>o[k] ?? (()=>{})}),
            setPosition(x,y) { assert(Number.isFinite(x+y)); updates++; },
            setScale(x,y) { this.scale={x,y}; },
        };
    };
    const fx = new RoomAmbience();
    const bg = {active:true,getComponent:()=>({height:800})};
    let firstPass;
    for (let pass=0; pass<3; pass++) {
        for (const {id} of modules.GameConfig.MANOR_ZONES) {
            const before = updates;
            for (let i=0;i<1200;i++) fx.update(1/60,id,bg,false);
            assert(updates>before && updates-before<=401*5,id);
            assert.equal(fx.layer.scale.y,id==='shop'?800/902:1);
            assert(fx.marks.length<=5 && fx.layer.active);
            assert.equal(fx.pool.filter(m=>m.node.active).length,fx.marks.length);
            const time = fx.elapsed;
            fx.update(1,id,bg,true);
            fx.update(1,id,undefined,false);
            assert(!fx.layer.active && fx.elapsed===time);
        }
        if (!pass) firstPass=created;
        assert.equal(created,firstPass);
    }
    [cc.Color,ui.createUINode,ui.createSpriteNode]=saved;
    console.log('PASS room ambience: 12 zones, three tours, 20 Hz budget, pause, overview and node reuse');
}
const plant = FURNITURE_LIST.find(f => f.id === 'furn_plant');
assert(plant);
const def = { x: plant.defaultX, y: plant.defaultY };
const read = () => ShopHomeView.prototype.getSafeFurnPos(plant);

for (const [saved, expected] of [
    [undefined, def],
    [{ x: -520, y: -1090 }, { x: -520, y: -1090 }],
    [{ x: 0, y: -700 }, def],
]) {
    // Synthetic pre-change-shaped payload; this is not a recorded v6 save.
    raw = JSON.stringify({ ownedFurniture: [plant.id], furniturePos: { [plant.id]: saved } });
    const original = raw;
    for (let i = 0; i < 2; i++) {
        SaveManager._instance = null;
        assert(SaveManager.instance.data.ownedFurniture.includes(plant.id));
        assert.deepEqual(read(), expected);
        assert.equal(raw, original);
    }
}
assert.equal(writes, 0, 'Loading/displaying a position must not overwrite storage');
console.log('PASS furniture reload: missing/default, saved in bounds, out-of-bounds fallback, retained ownership, no storage writes');

// Furniture alone never adopts a resident. Perches follow real unlocks in ShopHomeView.
const shop = FURNITURE_LIST.filter(f => f.zone === 'shop').map(f => f.id);
const profile = { ...SaveManager.instance.data, ownedFurniture: shop, furniturePos: {},
    furnitureStyleIndex: {}, unlockedCats: ['cat_orange', 'cat_ragdoll', 'cat_calico', 'cat_blue'] };
for (let i = 0; i < 32; i++) {
    const ownedFurniture = shop.filter((id, n) => !n || (i & (1 << (n-1))));
    const unlockedCats = ['cat_orange'];
    if (ownedFurniture.includes('furn_rug')) unlockedCats.push('cat_ragdoll');
    if (ownedFurniture.includes('furn_shelf')) unlockedCats.push('cat_blue');
    const state = { ...profile, ownedFurniture, unlockedCats };
    const before = JSON.stringify(state);
    const scene = layoutShop(-360, -469, 804, state);
    assert.equal(useWideCounter(state), !ownedFurniture.includes('furn_cat_tree') && !ownedFurniture.includes('furn_shelf'));
    assert(scene.cat_orange.h > 190);
    assert.equal(JSON.stringify(state), before);
}
const base = layoutShop(-360, -469, 966, profile);
for (const [id, residents] of Object.entries({furn_cat_tree:['cat_calico'], furn_shelf:['cat_blue'],
    furn_rug:['cat_orange','cat_ragdoll','yarn'], furn_plant:[]})) {
    const slot = base[id];
    const dx = id === 'furn_shelf' ? -46 : 40;
    const dy = id === 'furn_rug' ? 44 : -20;
    const furniturePos = { [id]: {x:slot.x + dx, y:slot.y + dy, shopHeight:966} };
    const moved = layoutShop(-360, -469, 966, {...profile, furniturePos});
    for (const key of [...shop,...profile.unlockedCats]) {
        if (key === id || residents.includes(key)) {
            assert(Math.abs(moved[key].x - base[key].x - dx) < 0.01);
            assert(Math.abs(moved[key].y - base[key].y - dy) < 0.01);
        } else assert.deepEqual(moved[key], base[key]);
    }
    const small = layoutShop(-360, -469, 804, {...profile, furniturePos});
    assert(small[id].y - small[id].h / 2 >= -469 - 804);
}
const editor = new ShopEdits();
const custom = { ...profile, furniturePos: {furn_plant: def, furn_oven: {x:2,y:3}}, furnitureStyleIndex: {furn_rug:2} };
const snapshot = JSON.stringify(custom);
editor.remember(custom, ['furn_plant']);
custom.furniturePos.furn_plant = { x: -632, y: -1160, shopHeight: 966 };
editor.remember(custom, ['furn_rug']);
custom.furnitureStyleIndex.furn_rug = 1;
assert(editor.reset(custom));
assert.deepEqual(custom.furniturePos, {furn_oven:{x:2,y:3}});
assert.equal(custom.furnitureStyleIndex.furn_rug, 1);
assert(editor.undo(custom));
assert.equal(custom.furniturePos.furn_plant.x, -632);
assert(editor.undo(custom) && editor.undo(custom));
assert.deepEqual(custom, JSON.parse(snapshot));
assert(!editor.canUndo);
console.log('PASS 32 ownership sets, placement offsets, retained other rooms, reset and undo');
for (const height of [804, 966, 1024, 902]) {
    // All six pieces can be changed independently, including mixed saves.
    for (let i = 0; i < 3 ** shop.length; i++) {
        const styles = Object.fromEntries(shop.map((key, n) => [key, Math.floor(i / 3 ** n) % 3]));
        const overview = height === 902;
        const scene = layoutShop(0, 0, height, { ...profile, furnitureStyleIndex: styles }, overview);
        for (const id of shop) assert(scene[id], id);
        for (const [id, piece] of Object.entries(scene)) {
            if (overview) {
                assert(Math.abs(piece.x) + piece.w / 2 <= 351, id);
                assert(-piece.y + piece.h / 2 <= height, id);
            }
            if (!id.startsWith('cat_')) continue;
            assert(Math.abs(piece.x) + piece.w / 2 <= 351, id);
            assert(-piece.y >= piece.h / 2 && -piece.y + piece.h / 2 < height, id);
        }
        const { cat_blue, furn_shelf, cat_calico, furn_cat_tree, furn_rug } = scene;
        const book = furn_shelf.y + (0.5 - BOOK_LEDGE[styles.furn_shelf]) * furn_shelf.h;
        const perch = furn_cat_tree.y + (0.5 - TREE_STOPS[styles.furn_cat_tree][0][1]) * furn_cat_tree.h;
        assert(Math.abs(cat_blue.y - cat_blue.h / 2 - book) < 1);
        assert(Math.abs(cat_calico.y - cat_calico.h * 0.13 - perch) < 1);
        assert(Math.abs(cat_blue.x - furn_shelf.x) + cat_blue.w / 2 <= furn_shelf.w / 2);
        for (const [x, y] of TREE_STOPS[styles.furn_cat_tree]) {
            assert(Math.abs(furn_cat_tree.x + x * furn_cat_tree.w) + cat_calico.w * 0.4 <= 351);
            assert(y > 0 && y <= 1);
        }
        for (const cat of [scene.cat_orange, scene.cat_ragdoll]) {
            assert(Math.abs(cat.y - cat.h / 2 - furn_rug.y) < furn_rug.h / 4);
        }
    }
}
assert.equal(writes, 0);
console.log('PASS furnished shop: ownership, custom layout, 729 style combinations, cat contacts and panorama bounds');

// Test the actual HUD and focus math with logical insets, without requiring wx.
const { mobileLayout } = load('ui/MobileLayout');
modules.cc.Vec2 = class { constructor(x,y) { this.x = x; this.y = y; } };
for (const [w, h, top, bottom] of [[360,640,0,0], [390,844,0,0], [393,852,0,0], [393,852,99,34], [360,640,64,18],
    [440,707,54,0], [412,923,54,0]]) {
    const m = mobileLayout({ windowWidth: w, windowHeight: h, safeArea: {
        top: 0, left: 0, right: w, bottom: h - bottom,
    } }, top ? { top: top - 36, bottom: top - 4, left: w - 100, right: w - 12 } : undefined);
    const home = Object.create(ShopHomeView.prototype);
    const t = Math.min(1, m.spare / 140);
    Object.assign(home, { safeHalf: 640 + Math.min(170, m.spare), headerHeight: 190 + 36 * t,
        dockHeight: 130 + 41 * t, playHeight: 135 + 38 * t });
    home.guideHeight = 112 + 23 * t;
    const studioZoom = Math.max(home.openingZoom, home.mapHalfHeight * 2 / 902);
    const offset = home.arrivalOffset(studioZoom);
    const cart = FURNITURE_LIST.find(f => f.id === 'furn_paint_cart');
    const studio = modules.GameConfig.MANOR_ZONES.find(z => z.id === cart.zone);
    const base = cart.defaultY - studio.centerY - cart.height * cart.scale / 2;
    assert(offset + (base - 10) * studioZoom > home.openingTop - home.openingHeight);
    assert(offset + 290 * studioZoom < home.openingTop);
    for (const id of ['furn_tent','furn_fountain','furn_tatami','furn_wooden_tub','furn_reading_desk','furn_velvet_chair','furn_birdbath']) {
        const f = FURNITURE_LIST.find(piece=>piece.id===id);
        const zone = modules.GameConfig.MANOR_ZONES.find(z=>z.id===f.zone);
        const depth = zone.centerY - f.defaultY + f.height*f.scale/2;
        home.activeZone = f.zone;
        const focus = home.arrivalOffset(studioZoom);
        assert(focus - (depth+15)*studioZoom > home.openingTop-home.openingHeight,id);
    }
    home.activeZone = 'shop';
    const scale = h / m.height;
    const screenY = y => h / 2 - (m.dy + y) * scale;
    assert(screenY(home.safeHalf) >= top - 0.01);
    assert(screenY(-home.safeHalf) <= h - bottom + 0.01);
    const zoom = 690 / modules.GameConfig.MANOR_WIDTH;
    const pos = home.clampMapPos(200, -300, zoom);
    assert.equal(pos.x, 0);
    assert.equal(pos.y, home.mapCenterY);
    for (const zone of modules.GameConfig.MANOR_ZONES) {
        assert(Math.abs(zone.centerX * zoom) + 352 * zoom < 360);
        assert(Math.abs(zone.centerY * zoom) + 452 * zoom < home.mapHalfHeight);
    }
}
console.log('PASS panorama: twelve rooms, five portrait sizes, simulated capsule and bottom insets');

// Project the room edges into screen coordinates without loading actual sprites.
{
    const ui = modules.UIHelper, cc = modules.cc;
    const {createUINode, createSpriteNode, ensureUITransform} = ui;
    const {Node, Sprite} = cc;
    const assetManager = modules.AssetManager.AssetManager;
    const nodes = new Map(), paths = [];
    ui.createUINode = name => {
        const node = {
            active: true, once() {}, setScale() {}, addComponent: () => ({}),
            setPosition(x, y) { this.y = y; },
        };
        nodes.set(name, node);
        return node;
    };
    ui.createSpriteNode = parent => ({parent});
    ui.ensureUITransform = (n, w, h) => { if (n.parent) n.parent.height = h; };
    cc.Sprite = {SizeMode:{CUSTOM:0}};
    cc.Node = {EventType:{NODE_DESTROYED:0}};
    modules.AssetManager.AssetManager = {loadSpriteFrame(path) { paths.push(path); }};
    const home = Object.assign(Object.create(ShopHomeView.prototype), {
        activeZone:'shop', safeHalf:780, headerHeight:226, dockHeight:171, playHeight:173,
        guideHeight:135, MIN_ZOOM:0.24, shopFloor:{active:true}, nextPiece:()=>undefined,
        mapViewport:{getComponent:()=>({width:720,height:1560})},
    });
    const room = {active:true, position:{x:0,y:0},getComponent:()=>({height:902})};
    home.rooms = new Map([['shop',room],['bakery',room]]);
    home.mapWorld = {position:{x:0,y:home.openingTop-451*home.openingZoom},scale:{x:home.openingZoom}};
    home.buildRoomEdges(home.mapViewport);
    home.fitRoomEdges();
    const floor = nodes.get('Floor');
    assert.equal(floor.parent, room, 'wood must stay behind the rug and yarn');
    const project = y => home.mapWorld.position.y + y * home.openingZoom;
    assert(Math.abs(project(floor.y+floor.height/2)-(project(-451)+1)) < 0.01);
    assert(Math.abs(project(floor.y-floor.height/2)+780) < 0.01);
    home.activeZone = 'bakery';
    home.mapWorld.position.y = home.mapCenterY;
    home.mapWorld.scale.x = home.mapHalfHeight / 451;
    home.fitRoomEdges();
    home.fitRoomEdges();
    assert.equal(floor.parent, nodes.get('RoomEdges'));
    assert.deepEqual(paths.slice(-2), ['textures/a4/bakery','textures/a4/bakery']);
    assert.equal(paths.length,4);
    home.mapWorld.scale.x = home.MIN_ZOOM;
    home.fitRoomEdges();
    assert(!nodes.get('RoomEdges').active);
    Object.assign(ui, {createUINode, createSpriteNode, ensureUITransform});
    Object.assign(cc, {Node, Sprite});
    modules.AssetManager.AssetManager = assetManager;
    console.log('PASS home edges: tall rug clearance, bakery trim, stable frame requests and overview');
}

// A wide input surface must not bring a neighbouring room into the first download.
{
    const zones = modules.GameConfig.MANOR_ZONES;
    const shop = zones[0];
    const home = Object.assign(Object.create(ShopHomeView.prototype), {
        safeHalf:640, headerHeight:190, dockHeight:130, playHeight:135,
        mapViewport:{getComponent:()=>({width:864,height:1390})},
        shopOverview:false, rooms:new Map(zones.map(z=>[z.id,{}])),
        mists:new Map(zones.map(z=>[z.id,{}])), scenery:[], catAgents:[],
    });
    const zoom = home.openingZoom;
    home.mapWorld = {scale:{x:zoom}, position:{
        x:-shop.centerX*zoom, y:home.openingTop-(shop.centerY+451)*zoom,
    }};
    const ui = modules.UIHelper, original = ui.createSpriteNode;
    const requested = [];
    ui.createSpriteNode = (_, path) => { requested.push(path); return {setSiblingIndex(){}}; };
    try {
        home.refreshRooms();
        assert.deepEqual(requested, []);
        assert.deepEqual(zones.filter(z=>home.rooms.get(z.id).active).map(z=>z.id), ['shop']);
        home.mapWorld.position.x += 100;
        home.refreshRooms();
        assert.deepEqual(requested, ['textures/shop/bg_manor_v7']);
        assert(zones.filter(z=>home.rooms.get(z.id).active).length > 1);
    } finally { ui.createSpriteNode = original; }
    console.log('PASS short screen: no adjacent art on entry, panorama loads on drag');
}

// Stage 7: run the same goal actions and reward calculations as the live HUD.
{
    const home = Object.create(ShopHomeView.prototype);
    const manager = SaveManager.instance;
    const d = manager.data = manager.createDefault();
    const { SEVEN_DAY_REWARDS, getTodayDateKey } = modules.GameConfig;
    let action;
    home.cbs = { onPlayLevel: id => action = id };
    home.openQuickRenovateModal = f => action = f.id;
    const goal = () => home.shopGoal();
    assert.match(goal().detail, /50.*80.*30/);
    d.fish = 1000;
    assert(!home.nextPiece('bakery'));
    for (const id of ['furn_rug','furn_plant','furn_cat_tree']) {
        goal().run();
        assert.equal(action, id);
        assert(manager.buyFurniture(id).ok);
        assert(!home.canBuild(FURNITURE_LIST.find(f => f.id === id)));
    }
    assert(home.nextPiece('bakery'));
    assert.equal(goal().key, 'spa');
    for (const n of [4, 7, 12]) {
        d.maxUnlockedLevel = n;
        goal().run();
        assert.equal(action, Math.min(n, 7));
    }
    manager.unlockCat('cat_calico');
    assert.equal(goal().key, 'furn_lamp');
    assert(manager.buyFurniture('furn_shelf').ok);
    assert.equal(goal().key, 'furn_lamp');
    assert(manager.buyFurniture('furn_lamp').ok);
    assert(!goal());
    home.activeZone = 'shop';
    d.unlockedCats = d.unlockedCats.filter(id => id !== 'cat_calico');
    assert.equal(goal().key, 'spa');
    assert(!home.currentGoal(), 'A furnished room stays clear even if adoption is pending');
    home.activeZone = 'bakery';
    assert.equal(home.currentGoal().key, home.nextPiece('bakery').id);
    assert.deepEqual(home.rewardTabs(), ['checkin','tasks','chests']);
    d.lastCheckInDate = getTodayDateKey();
    assert.deepEqual(home.rewardTabs(), ['tasks','chests']);
    manager.claimTask('task_furn_4');
    manager.claimMilestoneChest('chest_4');
    assert.deepEqual(home.rewardTabs(), []);
    for (const r of SEVEN_DAY_REWARDS) {
        const data = manager.data = manager.createDefault();
        data.checkInDaysClaimed = r.day - 1;
        const before = JSON.parse(JSON.stringify(data));
        const got = manager.claimTodayCheckIn();
        assert.equal(got, r);
        const text = home.rewardLines(got).join(' ');
        for (const [key,name] of [['fish','鱼干'],['gems','钻石'],['stars','星星']]) {
            const delta = data[key] - before[key];
            assert.equal(delta, r[key]);
            if (delta) assert(text.includes(name + ' +' + delta));
        }
        if (r.prop) assert(text.includes('×' + (data.props[r.prop] - before.props[r.prop])));
        if (r.freeFinish) {
            assert(text.includes('樱粉') && manager.ownsRoomFinish('shop', 'wall', r.freeFinish.styleId));
            assert.deepEqual(data.roomWallStyle, before.roomWallStyle);
            assert.deepEqual(data.roomFloorStyle, before.roomFloorStyle);
        }
        assert.equal(manager.claimTodayCheckIn(), null);
        assert.equal(home.spins, Math.floor(data.stars / 3));
    }
    for (const days of [1, 8, 15]) {
        const d = manager.data = manager.createDefault();
        d.checkInDaysClaimed = days;
        d.ownedRoomFinishes = ['shop_wall_forest_mint'];
        if (days > 1) d.ownedRoomFinishes.push('shop_wall_sweet_pink');
        d.roomWallStyle.shop = days === 15 ? 'sweet_pink' : 'forest_mint';
        const before = JSON.parse(JSON.stringify(d));
        const gift = manager.claimTodayCheckIn();
        assert.equal(gift.day, 2);
        assert.equal(manager.claimTodayCheckIn(), null);
        const loaded = manager.load();
        assert.deepEqual(loaded.roomWallStyle, before.roomWallStyle);
        assert.deepEqual(loaded.ownedRoomFinishes, ['shop_wall_forest_mint', 'shop_wall_sweet_pink']);
        assert.deepEqual([loaded.fish - before.fish, loaded.gems - before.gems], [120, 10]);
        assert(manager.buyOrEquipRoomFinish('shop', 'wall', 'sweet_pink'));
        assert.equal(d.fish, loaded.fish);
    }
    const day = modules.GameConfig.getTodayDateKey();
    for (const tab of ['checkin','challenge','tasks','chests']) {
        const refreshed = [];
        Object.assign(home, {
            visitDay: '2001-01-01', activityTab: tab, chestPage: 1, modalFrame: { key: '活动中心|656|1100' },
            refreshCurrency() {}, syncGoalCard() {}, openActivityHubModal(active) { refreshed.push(active); },
        });
        home.refreshDay();
        home.refreshDay();
        assert.equal(home.visitDay, day);
        assert.deepEqual(refreshed, [tab]);
        assert.equal(home.chestPage, 1);
    }
    console.log('PASS day 2 unlock only, repeat grants, chosen finish reload and retained activity tab at midnight');
    console.log('PASS stage 7: next actions, out-of-order, level gate, full shop, alerts, seven actual grants');
}

// Follow the first shop through the early unlocks without writing guide flags.
{
    const home = Object.create(ShopHomeView.prototype);
    const d = SaveManager.instance.data = SaveManager.instance.createDefault();
    const before = writes;
    let target;
    Object.assign(home, { activeZone:'shop', mapZoom:1, goalCard:{}, updateGoal:()=>{},
        cbs:{ onPlayLevel:n => target=n }, openQuickRenovateModal:f => target=f.id });
    const goal = () => { home.syncGoalCard(); return home.currentGoal(); };
    assert.match(goal().title, /奶糖/);
    assert.match(goal().detail, /30.*云朵/);
    assert(!home.goalReady);
    d.completedLevels = [1];
    d.currentLevel = d.maxUnlockedLevel = 2;
    d.fish = 92;
    goal().run();
    assert(home.goalReady && target === 'furn_rug');
    d.ownedFurniture.push('furn_rug');
    d.fish -= 80;
    assert.match(goal().detail,/第 3 关免费/);
    assert(!home.goalReady);
    d.ownedFurniture.push('furn_plant');
    d.currentLevel = d.maxUnlockedLevel = 4;
    assert.match(goal().detail,/烘焙坊/);
    d.ownedFurniture.push('furn_cat_tree');
    d.currentLevel = d.maxUnlockedLevel = 6;
    d.fish = 200;
    assert.equal(goal().key, 'furn_lamp');
    assert(home.goalReady);
    assert.match(goal().detail, /两件/);
    d.currentLevel = d.maxUnlockedLevel = 7;
    goal().run();
    assert.equal(target, 7);
    assert(!home.goalReady, 'do not pulse the card when play goes to the same level');
    d.unlockedCats.push('cat_calico');
    d.ownedFurniture.push('furn_lamp');
    assert.match(goal().detail, /这件/);
    const next = n => renovationHint(d, 'shop', modules.GameConfig.LEVELS[n-1]);
    assert.match(next(14), /杂货铺就布置好/);
    assert.match(next(15), /蛋糕.*栗子/);
    d.ownedFurniture.push('furn_shelf');
    assert(!goal() && !home.goalCard.active);
    assert.equal(writes,before);
    console.log('PASS first shop goals, gift, milestones, adoption, single guide and quiet furnished room');
}

// Free furniture is a choice, never an automatic purchase or a second grant.
{
    const home = Object.create(ShopHomeView.prototype);
    const manager = SaveManager.instance;
    const d = manager.data = manager.createDefault();
    const before = writes;
    home.activeZone = 'shop';
    d.maxUnlockedLevel = d.currentLevel = 2;
    d.fish = 157;
    assert.equal(home.currentGoal().key, 'furn_rug');
    d.ownedFurniture.push('furn_rug');
    for (const fish of [12, 105, 134, 135, 157]) {
        d.fish = fish;
        const goal = home.currentGoal();
        const target = fish < 135 ? 'furn_plant' : 'furn_cat_tree';
        assert.equal(goal.key, target);
        assert.match(goal.detail, /第 3 关.*免费/);
        assert.equal(renovationOptions(d, 'shop').piece.id, target);
        if (fish < 135) assert.match(renovationHint(d), /免费获得森系大盆栽/);
        assert.equal(home.canBuild(plant), fish >= 105);
    }
    d.ownedFurniture.push('furn_plant');
    assert.equal(home.currentGoal().key, 'furn_cat_tree');
    assert(!home.currentGoal().detail.includes('免费'));
    assert.equal(writes, before);
    console.log('PASS gift suggestions: rug first, free route, affordable alternatives, owned and no saves');
}

{
    const home = Object.create(ShopHomeView.prototype);
    const d = SaveManager.instance.data = SaveManager.instance.createDefault();
    const before = writes;
    let cards, activePage, play, next, tabs;
    const ui = modules.UIHelper, original = { ...ui };
    const noop = () => {};
    Object.assign(ui, { COLORS: {}, createSpriteNode: noop, createLabel: noop, touchTarget: noop,
        bindButtonPress: (card, run) => { card.run = run; },
        createCozyButton: (_, name, w, h, color, run) => { if (name === '继续挑战') next = run; } });
    Object.assign(home, {
        cbs: { onPlayLevel: id => play = id },
        createModalFrame() { cards = []; tabs = []; next = activePage = undefined; return {}; },
        manorProgress: noop,
        paperCard(_, name, x, y, w, h, state) {
            const card = { name, state };
            if (name.startsWith('Level_')) cards.push(card);
            return card;
        },
        paperTab(_, label, i, count, y, active, run) { tabs.push(run); if (active) activePage = i; },
    });
    for (const id of [1, 15, 16, 30, 31, 40, 45, 46, 60, 61, 89]) {
        d.maxUnlockedLevel = d.currentLevel = id;
        d.completedLevels = Array.from({length:id-1}, (_,i) => i+1);
        home.openLevelSelectModal();
        assert.equal(activePage, Math.min(3, Math.floor((id - 1) / 15)));
        assert.equal(cards.length, 15);
        if (id > 60) next();
        else {
            assert(!next);
            const current = cards.find(c => c.state === 'ready');
            assert.equal(current.name, 'Level_' + id);
            current.run();
        }
        assert.equal(play, id);
        tabs[0]();
        assert.equal(activePage, 0);
        for (let page = 0; page < 4; page++) {
            tabs[page]();
            for (const [i, card] of cards.entries()) {
                const n = page * 15 + i + 1;
                if (n > id) {
                    assert.equal(card.state, 'muted');
                    assert.equal(card.run, undefined);
                } else {
                    card.run();
                    assert.equal(play, n);
                }
            }
        }
    }
    for (const key of Object.keys(ui)) if (!(key in original)) delete ui[key];
    Object.assign(ui, original);
    assert.equal(writes, before);
    console.log('PASS level picker: page boundaries, replay, manual tabs, endless and no writes');
}

// 6D-2: choices use actual ownership, never a scripted purchase order.
{
    const manager = SaveManager.instance;
    const d = manager.data = manager.createDefault();
    const home = Object.create(ShopHomeView.prototype);
    const initialWrites = writes;
    let preview;
    Object.assign(home, { activeZone: 'bakery', openQuickRenovateModal: f => preview = f.id,
        decorBadgeNode: {}, decorBadgeLabel: {}, updateZoneTabVisuals() {} });
    d.ownedFurniture = ['furn_counter', 'furn_plant', 'furn_shelf', 'furn_lamp'];
    d.fish = 135;
    const before = JSON.stringify(d);
    const goal = home.currentGoal();
    assert.equal(goal.key, 'furn_rug');
    assert.equal(goal.title, '杂货铺 · 猫爪地毯');
    goal.run();
    assert.equal(preview, 'furn_rug');
    assert.equal(JSON.stringify(d), before);
    home.refreshCurrency();
    assert.equal(home.decorBadgeLabel.string, '2件可选');
    d.fish = 210;
    assert.equal(home.currentGoal().key, 'furn_bakery_case');
    assert.match(renovationHint(d, 'bakery'), /烘焙坊.*甜品玻璃柜.*210/);
    d.fish = 79;
    home.refreshCurrency();
    assert(!home.decorBadgeNode.active);
    assert.match(renovationHint(d), /猫爪地毯还差 1 鱼干/);
    home.activeZone = 'flower_shop';
    assert(!home.currentGoal());
    for (let n = 1; n <= 60; n++) {
        d.ownedFurniture = FURNITURE_LIST.slice(0, n).map(f => f.id);
        for (const fish of [0, 80, 500, 1000, 3000]) {
            d.fish = fish;
            const { piece, count } = renovationOptions(d, 'flower_shop');
            const available = FURNITURE_LIST.filter(f => home.canBuild(f));
            assert.equal(count, available.length);
            if (count) assert(available.includes(piece));
            if (n < 60) assert(home.isZoneUnlocked(piece.zone) && !d.ownedFurniture.includes(piece.id));
            else assert(!piece && !renovationHint(d));
        }
        if (n === 23) assert.match(residentHint(d, 'cat_rose'), /再添 5 件开鲜花暖房/);
        if (n === 28) assert.equal(residentHint(d, 'cat_rose'), '');
    }
    assert.match(progressHint(27), /再添 1 件开鲜花暖房/);
    assert.match(progressHint(28), /再添 3 件开魔法书屋/);
    assert.match(progressHint(44), /再添 1 件开观星阁楼/);
    assert.match(progressHint(45), /再添 15 件开庄园大宝箱/);
    assert.match(progressHint(54), /再添 6 件开庄园大宝箱/);
    assert.match(progressHint(60), /已集齐/);
    assert.equal(writes, initialWrites);
    console.log('PASS 6D-2: 300 budgets and inventories, cross-room choice, gap, residents, chest and no writes');
}

// Stage 8: use real motion scheduling and coordinates, with a minimal drawing double.
{
    const { ShopMotion } = modules.ShopMotion;
    const before = writes;
    const point = () => ({
        position: {}, scale: { x: 1 }, active: true,
        setPosition(x,y) { this.position = {x,y}; },
        setScale(x) { this.scale.x = x; },
        getChildByName() { return this.wish; },
        getComponent() { return { height: this.height }; },
    });
    // Only the drawn hearts need tween/graphics methods in this simulation.
    const chain = new Proxy({}, {get: () => () => chain});
    Object.assign(modules.cc, {Color: class {}, Vec3: class {}, tween: () => chain});
    modules.UIHelper.createUINode = () => ({...point(), addComponent: () => chain});
    const actor = id => ({
        id, node: point(), warm() {}, swish() {},
        pose(key,x,y,w,h,angle,flip,airborne) {
            assert([x,y,w,h].every(Number.isFinite));
            this.key = key;
            this.node.setPosition(x,y);
            this.node.height = h;
            if (this.node.wish) this.node.wish.active = !airborne;
        },
    });
    for (const height of [695, 902]) for (const mode of ['solo','left','right','shelf','tree']) {
        const paired = mode !== 'solo';
        const motion = new ShopMotion({});
        const cats = motion.residents;
        cats.cat_orange = actor('cat_orange');
        motion.register = point();
        if (paired) {
            cats.cat_ragdoll = actor('cat_ragdoll');
            motion.spool = point();
            motion.strand = point();
            cats.cat_orange.node.wish = point();
            cats.cat_ragdoll.node.wish = point();
        }
        if (mode === 'left' || mode === 'right') motion.leaves = point();
        if (mode === 'shelf') motion.hasShelf = true;
        if (mode === 'tree') motion.treeStyle = 2;
        const slots = layoutShop(0, 0, height, {
            ownedFurniture: ['furn_counter','furn_rug','furn_plant','furn_shelf','furn_cat_tree'],
            unlockedCats: Object.keys(cats), furnitureStyleIndex: {furn_cat_tree:2},
            furniturePos: mode === 'right' ? {furn_plant:{x:289,y:-height*.81,shopHeight:height}} : {},
        });
        const visitor = mode === 'right' || mode === 'shelf' ? 'cat_ragdoll' : 'cat_orange';
        const expected = {solo:'furn_counter',left:'furn_plant',right:'furn_plant',shelf:'furn_shelf',tree:'furn_cat_tree'};
        let walked = false, answered = false, passed = false, switched = false;
        const counterPoses = [];
        let greetingFrames = 0, counterFeet;
        for (let i=0; i<500; i++) {
            motion.update(1/25, slots);
            if (!paired && motion.clock < 4.7 && cats.cat_orange.key === 'happy') greetingFrames++;
            if (!paired && motion.visit && motion.visit.start < 9 && cats.cat_orange.key.startsWith('orange')) {
                const {key,node} = cats.cat_orange;
                if (key !== counterPoses.at(-1)) counterPoses.push(key);
                const foot = node.position.y - node.height / 2;
                counterFeet ??= foot;
                assert(Math.abs(foot - counterFeet) < 0.01, 'counter greeting must keep supporting paws planted');
            }
            if (motion.visit && motion.visit.start > 9) {
                assert.equal(motion.visit.stop, "furn_counter");
                switched = true;
            } else if (motion.visit) {
                assert.equal(motion.visit.stop,expected[mode]);
                assert.equal(motion.visit.id,visitor);
                walked ||= cats[visitor].key.startsWith('step');
                const partner = visitor === 'cat_orange' ? cats.cat_ragdoll : cats.cat_orange;
                answered ||= !!partner && partner.key.endsWith('Hi');
            }
            if (i===219) {
                assert(!motion.visit);
                assert(Math.abs(cats[visitor].node.position.x-slots[visitor].x)<1);
            }
            if (paired) {
                passed ||= motion.spool.position.x < 0;
                for (const cat of Object.values(cats)) {
                    const n = cat.node;
                    assert(Math.abs(n.position.x+n.wish.position.x) <= 268.01);
                }
            }
        }
        assert(walked && switched);
        if (!paired) {
            assert(greetingFrames >= 15, 'finish the first greeting before walking');
            assert.deepEqual(counterPoses, ['orangeSit','orangeHi','orangeSit']);
        }
        if (paired) assert(answered && passed);
    }
    for (const height of [695,902]) for (const id of ['furn_rug','furn_plant','furn_lamp','furn_shelf','furn_cat_tree']) {
        const motion = new ShopMotion({});
        const cats = motion.residents;
        for (const key of ['cat_orange','cat_ragdoll','cat_blue','cat_calico']) cats[key] = actor(key);
        motion.spool = point(); motion.strand = point();
        motion.leaves = point(); motion.lamp = point(); motion.register = point();
        motion.treeStyle = 1; motion.hasShelf = true;
        const slots = layoutShop(-360,-460,height,{
            ownedFurniture:['furn_counter','furn_rug','furn_plant','furn_shelf','furn_cat_tree','furn_lamp'],
            unlockedCats:Object.keys(cats), furnitureStyleIndex:{furn_cat_tree:1},
            furniturePos:{furn_rug:{x:-405,y:-1250,shopHeight:902}},
        });
        if (id === 'furn_rug') motion.welcomeCloud();
        else motion.furnished(id);
        const keys = new Set();
        let beats = 0;
        for (let i=0; i<220; i++) {
            const last = motion.leafStart;
            motion.update(.04,slots);
            if (motion.leafStart !== last) beats++;
            for (const c of Object.values(cats)) keys.add(c.key);
            if (/^cloud(Press|Lift|Curl)$/.test(cats.cat_ragdoll.key)) {
                const n = cats.cat_ragdoll.node, a = slots.cat_ragdoll;
                assert(Math.abs(n.position.y-n.height/2-(a.y-a.h/2))<.01);
                assert(!motion.visit && !motion.entering);
            }
            if (id==='furn_rug' && i<110) assert(!keys.has('cloudPress'));
            if (id==='furn_rug' && i===189) {
                assert.equal(cats.cat_ragdoll.key,'cloudCurl');
                motion.pet('cat_ragdoll');
            }
        }
        if (id==='furn_rug') {
            for (const k of ['cloudLean','cloudPress','cloudLift','cloudCurl','cloudHi']) assert(keys.has(k),k);
            assert.equal(cats.cat_ragdoll.key,'cloudHi');
        }
        if (id==='furn_plant') assert(keys.has('orangeSniff') && beats===2);
        if (id==='furn_lamp') assert(keys.has('orangeLook'));
        if (id==='furn_shelf') assert(keys.has('bluePeek') && keys.has('yawn') && keys.has('tuck'));
        if (id==='furn_cat_tree') assert(keys.has('reach'));
        assert(Object.values(cats).every(c=>c.node.active));
    }
    console.log('PASS resident responses: rug arrival, kneading, pet interruption, two sniffs, lamp, shelf and tree');
    assert.equal(writes,before,'Idle exploration must not grant rewards or write saves');
    console.log('PASS stage 8: solo, moved plant, shelf, tree, return greeting, yarn relay, wish bounds, no idle writes');
}

// Stage 9: render drafts against a separate style map, including old profiles without a style key.
{
    const { ShopStylePreview } = modules.FurnishedShop;
    const before = writes;
    for (const f of FURNITURE_LIST.filter(f => f.zone === 'shop')) {
        const data = structuredClone(profile);
        data.furniturePos = { furn_plant:{x:-475,y:-1130,shopHeight:830}, furn_rug:{x:-360,y:-1210,shopHeight:830} };
        const original = structuredClone(data);
        const edits = new ShopEdits();
        const draft = new ShopStylePreview(f, data);
        assert(!draft.apply(data, edits));
        for (const index of [1,2,0,2]) {
            draft.index = index;
            const view = draft.layoutData(data);
            assert.equal(view.furnitureStyleIndex[f.id], index);
            for (const height of [695, 902]) {
                const output = layoutShop(-360,-469,height,view);
                assert(Number.isFinite(output[f.id].x));
                assert.deepEqual(data, original);
            }
        }
        assert(!edits.canUndo);
        assert(draft.apply(data, edits));
        assert.equal(data.furnitureStyleIndex[f.id], 2);
        assert(!draft.apply(data, edits));
        assert(edits.reset(data, 'furn_plant'));
        assert(!data.furniturePos.furn_plant);
        assert.deepEqual(data.furniturePos.furn_rug,original.furniturePos.furn_rug);
        assert.equal(data.furnitureStyleIndex[f.id], 2);
        assert(edits.undo(data) && edits.undo(data));
        assert.deepEqual(data, original);
        assert(!edits.canUndo);
        data.ownedFurniture = [];
        assert(!draft.apply(data, edits));
    }
    assert.equal(writes,before);
    console.log('PASS stage 9: six drafts, three styles, no preview writes, apply once, single-piece reset and undo');
}

// Feed the actual piece and map handlers one pointer stream. Only input, graphics and audio are doubles.
{
    const events = {TOUCH_START:'down', TOUCH_MOVE:'move', TOUCH_END:'up', TOUCH_CANCEL:'cancel', MOUSE_WHEEL:'wheel'};
    const V = class {
        constructor(x=0,y=0) { this.x=x; this.y=y; }
        clone() { return new V(this.x,this.y); }
        set(v) { this.x=v.x; this.y=v.y; }
        subtract(v) { this.x-=v.x; this.y-=v.y; return this; }
        length() { return Math.hypot(this.x,this.y); }
        static distance(a,b) { return a.clone().subtract(b).length(); }
    };
    Object.assign(modules.cc,{Node:{EventType:events}, Tween:{stopAllByTarget(){}}, Vec2:V, Vec3:V});
    modules.AudioManager.AudioManager = {instance:{playSfx(){}, updateManor(){}, manor:{touch(){}}}};
    Object.assign(modules.UIHelper,{gestureDistance:n=>n*2, spawnSparkles(){}});
    const manager = SaveManager.instance;
    const fixed = FURNITURE_LIST.find(f=>f.id==='furn_lamp');
    function simulate(piece, action) {
        manager.data = structuredClone(profile);
        const old = structuredClone(manager.data);
        const count = writes;
        const home = Object.create(ShopHomeView.prototype);
        const emitter = () => ({on(name,fn){this[name]=fn;},isValid:true});
        const slots = layoutShop(-360,-469,810,manager.data);
        const a = slots[piece.id];
        const node = Object.assign(emitter(),{position:new V(a.x,a.y),setPosition(x,y){
            this.position = typeof x==='number' ? new V(x,y) : x.clone();
        }});
        let edit, preview, menu;
        Object.assign(home,{activeTouches:new Map(),panStart:new V(),catAgents:[],mapViewport:emitter(),
            mapWorld:{scale:{x:1}}, mapCatLayer:{active:true},modalLayer:{children:[]},shopSlots:slots,
            safeHalf:644,headerHeight:190,playHeight:135,dockHeight:130,guideHeight:112,
            refreshRooms(){},selectShopPiece(){},showQuickDock(f,held){menu=held?'held':'tap';},
            setDecorEditMode(on,f,history){edit=history;},previewStyle(f){preview=f;}});
        home.bindMapPan();
        home.bindShopPiece(piece,node);
        function send(name,x=0,id=1) {
            const e = {getID:()=>id,getUILocation:()=>new V(x,0)};
            node[name](e);
            if (!e.propagationStopped) home.mapViewport[name](e);
        }
        send('down');
        if(action==='tap') {
            send('up');
            assert.equal(menu,'tap');
        } else {
            for(let i=0;i<10;i++) home.update(.05);
            assert.equal(menu,'held');
            assert(!home.mapCatLayer.active);
            send('move',100);
            if (piece.draggable) assert(node.position.x>a.x);
            else assert.equal(node.position.x,a.x);
            if(action==='interrupt') home.cancelGesture();
            if(action==='pinch') {
                send('down',160,2);
                assert.equal(home.pinchStartDist,60);
            }
            send(action==='cancel'?'cancel':'up',100);
            assert(home.mapCatLayer.active);
        }
        if(action==='drag') {
            assert.equal(writes,count+1);
            assert.equal(manager.data.furniturePos[piece.id].x, Math.round(node.position.x));
            assert(edit.undo(manager.data));
            // A committed move updates the save timestamp. Cancellation must leave it untouched.
            assert(manager.data.lastOnlineTimestamp >= old.lastOnlineTimestamp);
            old.lastOnlineTimestamp = JSON.parse(raw).lastOnlineTimestamp;
        } else {
            assert.equal(writes,count);
            assert(!edit);
            assert.equal(node.position.x,a.x);
            assert.equal(preview,action==='fixed'?piece:undefined);
        }
        assert.deepEqual(manager.data,old);
        assert(!home.shopPress);
    }
    for(const action of ['tap','cancel','interrupt','pinch','drag']) simulate(plant,action);
    simulate(fixed,'fixed');
    console.log('PASS stage 9 input: tap, hold-drag, single save, undo, cancel, interruption, pinch takeover and fixed furniture');
}

// Stage 11: camera changes only affect drawing, never ownership, depth order or rewards.
{
    const count = writes;
    const home = Object.create(ShopHomeView.prototype);
    const loads = [];
    home.scenery = [0, 720, -720].map(x => ({
        x, y: 0, root: {}, marker: x === -720, mount: () => loads.push(x),
    }));
    const roots = home.scenery.map(item => item.root);
    const pan = (center, overview) => {
        home.shopOverview = overview;
        home.nearCamera = x => overview || Math.abs(x - center) < 500;
        home.refreshScenery();
        return roots.map(root => root.active);
    };
    assert.deepEqual(pan(0, false), [true, false, false]);
    assert.deepEqual(loads, [0]);
    assert.deepEqual(pan(0, true), [true, true, false]);
    assert.deepEqual(pan(-720, false), [false, false, true]);
    assert.deepEqual(pan(0, false), [true, false, false]);
    assert.deepEqual(loads, [0, 720, -720]);
    assert.deepEqual(home.scenery.map(item => item.root), roots);
    const { CatAgent } = load('gameplay/CatAgent');
    const visitor = Object.create(CatAgent.prototype);
    const frames = [];
    modules.AssetManager.AssetManager = {loadSpriteFrame: path => frames.push(path)};
    Object.assign(visitor, {node: {position:{x:720,y:0}}, def: modules.GameConfig.CATS[4]});
    home.refreshVisitor(visitor);
    assert(!visitor.node.active && !frames.length);
    pan(720, false);
    home.refreshVisitor(visitor);
    const loaded = frames.length;
    assert(visitor.node.active && loaded > 0);
    pan(0, false);
    home.refreshVisitor(visitor);
    pan(0, true);
    home.refreshVisitor(visitor);
    assert.equal(frames.length, loaded);
    assert.equal(writes, count);
    console.log('PASS stage 11: deferred scenery and visitor frames, panorama, marker visibility, return and no save writes');
}

{
    const home = Object.create(ShopHomeView.prototype);
    const data = SaveManager.instance.data = SaveManager.instance.createDefault();
    const before = writes;
    const { CATS } = modules.GameConfig;
    const replies = new Set();
    for (const cat of CATS) {
        const line = home.petLine(cat, null, false, 1);
        replies.add(line);
        assert.notEqual(home.petLine(cat, null, false, 5), line);
        assert.match(home.petLine(cat, null, true, 2), /呼噜/);
        assert.match(home.petLine(cat, '抱抱我', true, 2), /抱紧/);
        const art = cat.id === 'cat_orange' ? 'cats/cat_orange_happy' : 'a3/' + cat.id + '_happy';
        assert(fs.existsSync(path.join(__dirname, '../CozyCatTidy/assets/resources/textures', art + '.png')));
    }
    assert.equal(replies.size, CATS.length);
    const old = modules.AudioManager.AudioManager;
    modules.AudioManager.AudioManager = { instance: { playSfx() {} } };
    const mint = CATS.find(c => c.id === 'cat_mint');
    const actions = [];
    home.root = {activeInHierarchy:false};
    home.refreshRooms = () => actions.push('preload');
    home.sortWorld = () => {};
    home.updateBuildMarkers = (dt,initial) => assert(initial && dt===0);
    home.catAgents = [{def:mint,setNearCamera(visible){assert(visible);},welcome(x,y){assert(Number.isFinite(x+y));actions.push('welcome');}}];
    home.focusZone = zone => actions.push(zone);
    home.showArrivalRibbon = (cat, visiting) => actions.push([cat.id, visiting]);
    for (const [count, room, visiting] of [[2, 'shop', '杂货铺'],[12, 'bakery', '烘焙坊'],[23, 'playground', undefined]]) {
        data.ownedFurniture = FURNITURE_LIST.slice(0,count).map(f=>f.id);
        home.shopSlots = layoutShop(-360,-469,800,data);
        home.welcomeCat(mint.id);
        assert.deepEqual(actions.splice(0),[room,'preload']);
        home.presentWelcome();
        home.presentWelcome();
        assert.deepEqual(actions.splice(0),['welcome',[mint.id,visiting]]);
    }
    modules.AudioManager.AudioManager = old;
    assert.equal(writes,before);
    console.log('PASS affection replies and portraits for 20 cats, temporary and permanent welcome locations');
}

// A purchase can attract a nearby cat, never one through the wall or across floors.
{
    const {CatAgent} = load('gameplay/CatAgent');
    const before = writes;
    const sofa = FURNITURE_LIST.find(f=>f.id==='furn_sofa');
    const seat = {x:sofa.defaultX,y:sofa.defaultY};
    const visitor = (x,y) => Object.assign(Object.create(CatAgent.prototype),{
        def:{id:'cat_tuxedo'},state:'sit',targetPos:{set(x,y){this.x=x;this.y=y;}},
        node:{position:{x,y},setPosition(x,y){this.position={x,y};}},
    });
    assert(!visitor(-250,-925).noticeFurniture(sofa,seat));
    assert(!visitor(-800,-255).noticeFurniture(sofa,seat));
    assert(!CatAgent.canUseFurniture('furn_vinyl'));
    const cat=visitor(-225,-255);
    assert(cat.noticeFurniture(sofa,seat));
    assert.equal(cat.state,'walk');
    assert.equal(cat.pendingFurnInteract.spec.mode,'lounge');
    assert.equal(cat.targetPos.x,seat.x);
    assert(Math.abs(cat.node.position.x-seat.x)>100);
    assert(!cat.noticeFurniture(sofa,seat));
    const rose=visitor(1050,-1190);
    assert(rose.noticeFurniture(FURNITURE_LIST.find(f=>f.id==='furn_birdbath'),{x:935,y:-1155}));
    assert.equal(rose.pendingFurnInteract.spec.mode,'soak');
    for (const [id, mode, surface] of [['furn_grand_piano','perch',-33], ['furn_velvet_chair','lounge',-18]]) {
        const f = FURNITURE_LIST.find(f => f.id === id);
        const melody = visitor(-1300,605);
        melody.def.id = 'cat_melody';
        assert(melody.noticeFurniture(f, {x:f.defaultX, y:f.defaultY}));
        assert.equal(melody.pendingFurnInteract.spec.mode, mode);
        assert.equal(melody.pendingFurnInteract.spec.surface, surface);
        assert(!visitor(-250,-925).noticeFurniture(f, {x:f.defaultX, y:f.defaultY}));
    }
    for (const [id, mode] of [['furn_art_easel', 'paint'], ['furn_paint_cart', 'sniff']]) {
        const f = FURNITURE_LIST.find(f => f.id === id);
        const pos = { x: f.defaultX, y: f.defaultY };
        const painter = visitor(-308,618);
        painter.def.id = 'cat_palette';
        assert(!visitor(-308,618).noticeFurniture(f, pos));
        assert(painter.noticeFurniture(f, pos));
        assert.equal(painter.pendingFurnInteract.spec.mode, mode);
        assert.equal(painter.currentZone, 'art_studio');
    }
    for (const [id, surface] of [['furn_cinema_sofa', -19], ['furn_star_rug', -10]]) {
        const f = FURNITURE_LIST.find(f => f.id === id);
        const popcorn = visitor(149,628);
        popcorn.def.id = 'cat_popcorn';
        assert(popcorn.noticeFurniture(f, {x:f.defaultX, y:f.defaultY}));
        assert.equal(popcorn.pendingFurnInteract.spec.mode, 'lounge');
        assert.equal(popcorn.pendingFurnInteract.spec.surface, surface);
        assert.equal(popcorn.currentZone, 'cinema');
    }
    assert.equal(CatAgent.telescopeSide(890), 1);
    assert.equal(CatAgent.telescopeSide(1280), -1);
    for (const [id, mode, surface] of [['furn_telescope', 'gaze', -95], ['furn_cloud_bed', 'lounge', -23], ['furn_crystal_pool', 'soak', -5]]) {
        const f = FURNITURE_LIST.find(f => f.id === id);
        const cosmos = visitor(1080,802);
        cosmos.def.id = 'cat_cosmos';
        const pos = { x:f.defaultX, y:f.defaultY };
        if (id === 'furn_telescope') assert(!visitor(1080,802).noticeFurniture(f, pos));
        assert(cosmos.noticeFurniture(f, pos));
        assert.equal(cosmos.pendingFurnInteract.spec.mode, mode);
        assert.equal(cosmos.pendingFurnInteract.spec.surface, surface);
        assert.equal(cosmos.currentZone, 'observatory');
    }
    const guest = visitor(980,-1210);
    Object.assign(guest,{currentZone:'flower_shop',getUnlockedZones:()=>['flower_shop'],
        getOtherCats:()=>[guest,rose],clearThought(){}});
    guest.pickNextDecision();
    assert(Math.hypot(guest.targetPos.x-935,guest.targetPos.y+1155)>=144);
    Object.assign(rose,{getUnlockedZones:()=>['flower_shop'],getOtherCats:()=>[guest,rose],clearThought(){}});
    rose.pickNextDecision();
    assert(!rose.tryingNew);
    assert.equal(writes,before);
    console.log('PASS furniture invitation: local, reachable, single approach, sofa and bath, no save writes');
}

// Price hints yield to visible cats without intercepting pets or cancelling a press.
{
    const { CatAgent } = modules.CatAgent;
    const before = writes;
    const visitor = x => Object.assign(Object.create(CatAgent.prototype), {
        def: {zone:'onsen'}, node:{active:true, position:{x,y:-22},scale:{y:1}},
        visualNode:{position:{x:0,y:0},scale:{x:-1}},
    });
    const hint = x => ({
        crate:{activeInHierarchy:true, position:{x,y:0}, enabled:true,
            toggles:0,
            pauseSystemEvents(){this.toggles++;this.enabled=false;},resumeSystemEvents(){this.toggles++;this.enabled=true;}},
        opacity:{opacity:255}, visibility:1, occluded:false,
    });
    const cat = visitor(200), other = visitor(300);
    const marker = hint(0), adjacent = hint(-260);
    const home = Object.assign(Object.create(ShopHomeView.prototype), {
        catAgents:[cat,other], activeTouches:new Map(), buildMarkers:new Map([['tub',marker],['tray',adjacent]]),
    });
    const tick = (n=1) => { for (let i=0;i<n;i++) home.updateBuildMarkers(.03); };
    cat.node.position.x = 0;
    home.updateBuildMarkers(0, true);
    assert(!marker.crate.enabled && marker.opacity.opacity === 0);
    assert(adjacent.crate.enabled && adjacent.opacity.opacity === 255);
    tick(600);
    assert.equal(marker.crate.toggles,1);
    assert.equal(adjacent.crate.toggles,1);
    cat.node.position.x = 200;
    tick(12);
    tick();
    assert.equal(marker.opacity.opacity,255);
    home.activeTouches.set(1,true);
    cat.node.position.x=120;
    tick(4);
    assert(marker.opacity.opacity>0 && marker.opacity.opacity<255 && marker.crate.enabled);
    home.activeTouches.clear();
    cat.node.position.x=126; // small movements at the boundary should not restart the fade
    tick(3);
    assert.equal(marker.opacity.opacity,0);
    assert(!marker.crate.enabled);
    other.node.position.x=0;
    cat.node.position.x=200;
    tick(12);
    assert.equal(marker.opacity.opacity,0);
    assert.equal(adjacent.opacity.opacity,255);
    other.node.active=false;
    tick(3);
    const returning=marker.opacity.opacity;
    assert(returning>0 && returning<255);
    cat.visualNode.position.x=-200; // a jump can put the portrait over the marker before landing
    tick();
    assert(marker.opacity.opacity<returning);
    cat.visualNode.position.x=0;
    tick(12);
    assert.equal(marker.opacity.opacity,255);
    assert(marker.crate.enabled);
    marker.crate.activeInHierarchy=false;
    cat.node.position.x=0;
    tick(10);
    assert(!marker.crate.activeInHierarchy && marker.opacity.opacity===255);
    assert.equal(writes,before);
    console.log('PASS build markers: soft hide, two visitors, edge jitter, reversal, touch release, inactive sites and no writes');
}

// Simulate the actual walking controller, including obstacle corners, first
// invitations, old placements, blocked routes and lazy scenery stacking.
{
    const { MANOR_ZONES, CATS } = modules.GameConfig;
    const { CatAgent } = modules.CatAgent;
    const before = writes;
    const pos = f => ({ x: f.defaultX, y: f.defaultY });
    const room = id => MANOR_ZONES.find(r => r.id === id);
    const flower = room('flower_shop');
    const cart = FURNITURE_LIST.find(f => f.id === 'furn_flower_cart');
    const layout = { x: flower.centerX, y: flower.centerY - 217 };
    const floor = new ManorFloor([flower], [cart], () => layout);
    const a = {x:layout.x - 244, y:layout.y}, b = {x:layout.x + 244, y:layout.y};
    assert(!floor.clear(a,b));
    assert(!floor.clear(layout,layout));
    const safe = floor.fit(layout, flower);
    assert(safe && floor.clear(safe,safe));
    assert.deepEqual(layout, {x:flower.centerX,y:flower.centerY-217});
    const actor = (p, field) => Object.assign(Object.create(CatAgent.prototype), {
        floor: field, currentZone: field.rooms[0].id, def:{id:'cat_rose'}, state:'sit',
        node:{isValid:true,position:p,setPosition(x,y){this.position={x,y};}},
        targetPos:{set(x,y){this.x=x;this.y=y;}},walkSpeed:70,walkCycle:0,
        noticeTime:0,footstepCooldown:500,greetCooldown:500,wishCooldown:500,
        resetArt(){},showPose(){},visualNode:{setPosition(){},setScale(){}},
        arriveAtDestination(){this.state='sit';this.arrived=true;},
    });
    const walker = actor(a,floor);
    assert(walker.beginWalk(b.x,b.y) && walker.waypoints.length >= 2);
    for (let step=0;step<500 && !walker.arrived;step++) {
        const prev=walker.node.position;
        walker.update(.05);
        assert(floor.clear(prev, walker.node.position));
        assert(Math.abs(walker.node.position.x-layout.x)>70 || Math.abs(walker.node.position.y-layout.y)>22);
    }
    assert(walker.arrived);
    assert.deepEqual(walker.node.position,b);
    const barrier = new ManorFloor([flower], [{...cart,width:1000}],()=>layout);
    const blocked = actor({x:layout.x,y:flower.centerY-345},barrier);
    assert(!blocked.beginWalk(layout.x,flower.centerY-90));
    assert.equal(blocked.state,'sit');
    assert(!blocked.pendingFurnInteract);
    let paths=0, detours=0, invitations=0;
    for (const z of MANOR_ZONES.slice(1)) {
        const pieces = FURNITURE_LIST.filter(f => f.zone === z.id);
        for (let variant=0;variant<3;variant++) {
            const point = f => variant === 0 ? pos(f) :
                { x:z.centerX+(variant===1?1:-1)*(f.defaultX-z.centerX)*.85, y:f.defaultY-26 };
            const field = new ManorFloor([z],pieces,point);
            for (let i=0;i<60;i++) {
                const spot = n => field.fit({x:z.centerX-255+(n*97)%510,y:z.centerY-120-(n*53)%235},z);
                let prev = spot(i);
                const end = spot(i+13);
                assert(prev && end);
                const route = field.route(prev,end);
                if (!route) continue;
                paths++;
                if (route.length>1) detours++;
                for (const q of route) {
                    assert(field.clear(prev,q));
                    assert(Math.abs(q.x-z.centerX)<=312 && q.y>=z.centerY-355 && q.y<=z.centerY-70);
                    prev=q;
                }
                assert.deepEqual(prev,end);
            }
            for (const f of pieces.filter(f=>CatAgent.canUseFurniture(f.id))) {
                const p=point(f);
                const visitor=actor(field.fit(p,z),field);
                visitor.def = CATS.find(c=>c.id===f.attractCatId) || CATS.find(c=>c.zone===z.id);
                if (f.id==='furn_fountain') visitor.def={id:'cat_tabby'};
                assert(visitor.noticeFurniture(f,p), f.id+' approach '+variant);
                let prev=visitor.node.position;
                for (const q of [visitor.targetPos,...visitor.waypoints]) {
                    assert(field.clear(prev,q), f.id);
                    prev=q;
                }
                invitations++;
            }
        }
    }
    assert(paths>1500 && detours>250);
    const row = ['terrace','cafe','onsen','library'].map(room);
    const across = new ManorFloor(row,FURNITURE_LIST,pos);
    const cross = across.route(across.fit({x:-1300,y:-330},row[0]),across.fit({x:1290,y:-310},row[3]));
    assert(cross && cross.length>1);
    const order = [];
    let depthReads = 0;
    const node = y => {
        const n={position:{x:0,y},getSiblingIndex:()=>{depthReads++; return order.indexOf(n);},
            setSiblingIndex(i){order.splice(order.indexOf(n),1);order.splice(i,0,n);}};
        order.push(n);return n;
    };
    const shelf=node(0), kitty=node(0);
    const cat={node:kitty, def:{id:'cat_rose'}};
    const base=furnitureBase(cart,layout);
    const home=Object.assign(Object.create(ShopHomeView.prototype),{
        depths:[{node:shelf,base,piece:cart},{node:kitty,base:0,cat}],bases:new Map([[cart.id,base]])});
    kitty.position.y=base+PAWS+100;
    home.sortWorld();
    assert.deepEqual(order,[kitty,shelf]);
    depthReads = 0;
    for (let i=0; i<600; i++) {
        kitty.position.y=base+PAWS+100-i/10;
        home.sortWorld();
    }
    assert.equal(depthReads,0, 'no sibling lookups until the cat crosses furniture');
    kitty.position.y=base+PAWS-20;
    home.sortWorld();
    assert.deepEqual(order,[shelf,kitty]);
    assert.equal(writes,before);
    console.log('PASS manor routes:',paths,'paths,',detours,'detours,',invitations,'approaches, aisle, blocked fallback, depth and no writes');
}

// Exercise resident art through the normal invitation, mount and interruption paths.
{
    const { CatAgent } = modules.CatAgent;
    const { CATS, MANOR_ZONES } = modules.GameConfig;
    const before = writes, previous = SaveManager._instance;
    const assets = modules.AssetManager.AssetManager, tween = modules.cc.tween;
    const save = { ownedFurniture: [], furniturePos: {} };
    SaveManager._instance = { data: save };
    modules.cc.tween = () => ({to(){return this;}, call(){return this;}, start(){}});
    const ui = modules.UIHelper;
    const createNode = ui.createUINode, ensureTransform = ui.ensureUITransform, mask = modules.cc.Mask;
    const effect = new Proxy({}, {get: () => () => effect});
    modules.cc.Mask = {Type:{GRAPHICS_RECT:0,GRAPHICS_STENCIL:2}};
    ui.createUINode = () => ({
        addComponent:()=>effect, getComponent:()=>effect, setSiblingIndex(){}, setScale(x,y){this.sx=x;this.sy=y;},
        setPosition(x,y){this.position={x,y};},
    });
    ui.ensureUITransform = () => effect;
    function exercise(id, catId, expected, moved = false, poses = expected) {
        const f = FURNITURE_LIST.find(f => f.id === id);
        const def = CATS.find(c => c.id === catId);
        const room = MANOR_ZONES.find(z => z.id === f.zone);
        const pos = { x: moved ? room.centerX + (id === 'furn_coffee_bar' || id === 'furn_fountain' ? -190 : 190) : f.defaultX, y:f.defaultY };
        const node = () => ({isValid:true, position:{x:moved ? pos.x : def.defaultX,y:moved ? pos.y : def.defaultY},
            setSiblingIndex(){},setParent(parent){this.parent=parent;},
            setPosition(x,y){this.position={x,y};},setScale(x,y){this.sx=x;this.sy=y;}});
        const cat = Object.assign(Object.create(CatAgent.prototype), {
            def, frames:{}, portrait:{isValid:true}, state:'sit', node:node(), shadow:node(), visualNode:node(), targetPos:{set(){}},
            getOtherCats:()=>[], walkCycle:0, slideElapsed:0, wishCooldown:30, showMiniBubble(line){this.line=line;}, clearThought(){},
        });
        assert(CatAgent.canUseFurniture(id));
        const counter = ['furn_bakery_case','furn_tea_table','furn_coffee_bar'].includes(id);
        if (counter || ['furn_fountain','furn_reading_desk','furn_fireplace','furn_rose_arch'].includes(id)) {
            assert(!cat.noticeFurniture.call({...cat,def:{id:'cat_tuxedo'}}, f, pos));
        }
        const art = [];
        modules.AssetManager.AssetManager = {loadSpriteFrame(p,done){
            if(p.startsWith('textures/a7/')) art.push(p.slice(12));
            done(p);
        }};
        cat.loadActionArt(false);
        if (catId === f.attractCatId) {
            assert.deepEqual(art,poses);
            for (const name of art) {
                const file = path.join(__dirname,'../CozyCatTidy/assets/resources/textures/a7',name+'.png');
                const png = fs.readFileSync(file);
                assert.deepEqual([png.readUInt32BE(16),png.readUInt32BE(20)],[240,240]);
                assert(JSON.parse(fs.readFileSync(file+'.meta')).subMetas.f9941.uuid);
            }
        }
        cat.floor = new ManorFloor([room], [f], () => pos);
        cat.targetPos.set = function (x,y) {this.x=x;this.y=y;};
        cat.settleOnFloor();
        assert(cat.noticeFurniture(f,pos), id);
        assert(!cat.noticeFurniture(f,pos));
        const approach = cat.waypoints.at(-1) || cat.targetPos;
        cat.node.setPosition(approach.x, approach.y);
        cat.arriveAtDestination();
        assert.equal(cat.occupiedFurnId,id);
        if (counter || id === 'furn_fountain') {
            const facing = id === 'furn_coffee_bar' || id === 'furn_fountain' ? 1 : -1;
            assert.equal(cat.facingSign,moved ? -facing : facing);
        }
        const sounds = [];
        cat.onMotionSound = (node,name) => {assert.equal(node,cat.node); sounds.push(name);};
        const seen = new Set(), keys = new Set(), turns = new Set(), sway = new Set();
        let petalCaught = false;
        let rings = 0, retracted = false;
        for (let i=0;i<45;i++) {
            cat.update(0.1);
            if (cat.pose !== 'jump' && cat.pose !== 'sit' && cat.pose !== 'happy') {
                seen.add(cat.pose);
                if (cat.pose !== 'nap') assert.equal(cat.portrait.spriteFrame,'textures/a7/'+cat.pose);
            }
            if (cat.petal?.active && cat.pose==='catchPetal') petalCaught = true;
            if (cat.page?.active) turns.add(Math.sign(cat.page.sx));
            if (cat.carouselTilt) sway.add(Math.sign(cat.carouselTilt));
            if (cat.pressedKey?.active) {
                assert.equal(cat.pose,'keys');
                assert.equal(Math.sign(cat.pressedKey.position.x),cat.facingSign);
                keys.add(cat.facingSign);
            }
            if (cat.pose==='pounce') assert.equal(cat.visualNode.position.x,-32);
            if (cat.pawRipple?.active) {
                assert(seen.has('dip'));
                assert.equal(cat.pawRipple.position.x,49*cat.facingSign);
                rings++;
            }
            if (cat.pose==='koi' && seen.has('dip')) retracted = true;
            if (cat.pose==='sky' || cat.pose==='nest') assert(cat.tentClip.active && cat.visualNode.parent===cat.tentClip);
            if (cat.activeInteractMode==='soak' && !cat.mountTime) {
                assert(cat.bathClip.active && cat.visualNode.parent===cat.bathClip);
                assert(cat.waterline.active && !cat.shadow.active);
            }
            if (counter && cat.mountTime === 0) {
                const feet = cat.visualNode.position.y - 57 * cat.visualNode.sy;
                assert(Math.abs(feet - cat.shadow.position.y) < 0.01);
            }
        }
        assert.deepEqual([...seen],expected,id);
        if (seen.has('catchPetal')) assert(petalCaught);
        const expectedSound = {furn_reading_desk:'room_page',furn_rose_arch:'room_leaves',furn_grand_piano:'room_keys',
            furn_coffee_bar:'room_coffee',furn_fountain:'room_ripple',furn_tea_table:'cat_breath',furn_carousel_bed:catId==='cat_mint'?'room_horse':'cat_breath'}[id];
        if (expectedSound) assert(sounds.includes(expectedSound),id);
        if (id==='furn_carousel_bed' && catId!=='cat_mint') assert(!sounds.includes('room_horse'));
        if (seen.has('read')) assert(turns.has(1) && turns.has(-1));
        if (seen.has('keys')) assert(keys.has(1) && keys.has(-1));
        if (seen.has('ride')) assert(sway.has(-1) && sway.has(1) && !cat.carouselTilt);
        if (seen.has('scout')) assert.equal(cat.facingSign,moved ? -1 : 1);
        if (seen.has('hearth') || seen.has('read')) assert.equal(cat.facingSign,moved ? 1 : -1);
        if (id==='furn_fountain') assert(rings>0 && retracted && !cat.pawRipple.active);
        cat.reactToPet();
        assert.equal(cat.node.position.x,approach.x);
        assert.equal(cat.node.position.y,approach.y);
        assert(cat.floor.clear(cat.node.position,cat.node.position));
        assert(!cat.landing);
        assert(!cat.petal?.active && !cat.page?.active && !cat.pressedKey?.active);
        assert(!cat.tentClip?.active && !cat.bathClip?.active && !cat.waterline?.active && !cat.pawRipple?.active);
        if (cat.tentClip || cat.bathClip) assert.equal(cat.visualNode.parent,cat.node);
        assert.equal(cat.occupiedFurnId,null);
        assert.equal(cat.pose,'happy');
        assert.equal(cat.visualNode.angle,0);
        return cat;
    }
    for (const moved of [false,true]) {
        exercise('furn_bakery_case','cat_caramel',['peek','bliss'],moved);
        exercise('furn_tea_table','cat_matcha',['aroma','loaf'],moved);
        exercise('furn_coffee_bar','cat_latte',['follow','reach'],moved);
    }
    const sofa = () => exercise('furn_sofa','cat_tuxedo',['listen','doze']);
    assert(!sofa().line.includes('曲子'));
    save.ownedFurniture.push('furn_vinyl');
    assert.equal(sofa().facingSign,-1);
    save.furniturePos.furn_vinyl = {x:-135,y:-235};
    assert.equal(sofa().facingSign,1);
    assert(sofa().line.includes('曲子'));
    save.furniturePos.furn_vinyl.x = 1200;
    assert.equal(sofa().facingSign,-1);
    exercise('furn_sofa','cat_latte',['nap']);
    for (const moved of [false,true]) {
        exercise('furn_fountain','cat_tabby',['koi','dip'],moved);
        exercise('furn_tent','cat_starlight',['sky','nest'],moved);
        exercise('furn_onsen_pool','cat_sakura',['soothe','sigh'],moved);
        exercise('furn_tatami','cat_shiba_cat',['milk','belly'],moved);
    }
    exercise('furn_wooden_tub','cat_sakura',['soothe','sigh']);
    exercise('furn_swing','cat_starlight',[]);
    exercise('furn_tent','cat_tabby',['nap']);
    exercise('furn_tatami','cat_sakura',['nap']);
    const yuzu = exercise('furn_onsen_pool','cat_shiba_cat',[]);
    yuzu.getUnlockedZones = () => ['onsen'];
    yuzu.pickNextDecision(true);
    assert(!yuzu.pendingFurnInteract);
    save.ownedFurniture.push('furn_tatami');
    save.furniturePos.furn_tatami={x:261,y:-264};
    yuzu.getOtherCats=()=>[{occupiedFurnId:'furn_tatami',node:{isValid:false}}];
    yuzu.pickNextDecision(true);
    assert(!yuzu.pendingFurnInteract);
    yuzu.getOtherCats=()=>[];
    yuzu.occupiedFurnId='furn_wooden_tub';
    Object.assign(yuzu,{state:'interact',activeInteractMode:'soak',stateTimer:0.08});
    yuzu.update(0.1);
    assert.equal(yuzu.pendingFurnInteract.id,'furn_tatami');
    assert.equal(yuzu.pendingFurnInteract.x,261);
    assert(!yuzu.waterline.active && !yuzu.bathClip.active);
    for (const moved of [false,true]) {
        exercise('furn_ferris_tower','cat_golden',['scout'],moved,['scout','pounce']);
        exercise('furn_rainbow_slide','cat_golden',['pounce'],moved);
        exercise('furn_carousel_bed','cat_mint',['ride','snooze'],moved);
        exercise('furn_rose_arch','cat_rose',['bloom','catchPetal'],moved);
        exercise('furn_birdbath','cat_rose',[],moved);
        exercise('furn_fireplace','cat_owl',['hearth'],moved,['hearth','read']);
        exercise('furn_reading_desk','cat_owl',['read'],moved);
        exercise('furn_grand_piano','cat_melody',['keys'],moved,['keys','listenIn']);
        exercise('furn_velvet_chair','cat_melody',['listenIn'],moved);
    }
    exercise('furn_carousel_bed','cat_golden',['nap']);
    exercise('furn_ferris_tower','cat_mint',[],true);
    const owl = exercise('furn_fireplace','cat_owl',['hearth'],false,['hearth','read']);
    const hearth = FURNITURE_LIST.find(f=>f.id==='furn_fireplace');
    owl.welcome(1280,-290,false,hearth);
    owl.update(3.9);
    assert.equal(owl.state,'happy');
    owl.update(0.2);
    assert.equal(owl.pendingFurnInteract.id,hearth.id);
    owl.welcome(1280,-290,false,hearth);
    owl.reactToPet();
    assert(!owl.welcomePiece && !owl.pendingFurnInteract);
    modules.cc.Mask = mask;
    ui.createUINode = createNode;
    ui.ensureUITransform = ensureTransform;
    SaveManager._instance = previous;
    modules.cc.tween = tween;
    modules.AssetManager.AssetManager = assets;
    assert.equal(writes,before);
    console.log('PASS 6F-3: 10 poses, 9 pieces, moved furniture, visitors, petals, keys, page turn, welcome and pet interrupts');
    console.log('PASS 6F-2: eight poses, paw contact and withdrawal, tent and bath clipping, guests, swing, free and occupied mat');
    console.log('PASS 6F-1: eight resident poses, moved counters, vinyl direction, guest nap, pet interrupts and no save writes');
}

// Level rewards and furnishing can happen in either order in a v3 save.
{
    const {LEVELS} = modules.GameConfig;
    const original = raw;
    for (const [level, id] of [[15,'furn_fountain'],[21,'furn_tatami'],[30,'furn_carousel_bed'],
        [35,'furn_rose_arch'],[40,'furn_fireplace'],[45,'furn_grand_piano']]) {
        const cat = LEVELS.find(l=>l.id===level).asmr.rewardCatId;
        const f = FURNITURE_LIST.find(piece=>piece.id===id);
        assert.equal(f.attractCatId,cat);
        for (const early of [true,false]) for (const style of [0,1,2]) {
            raw = undefined;
            const m = new SaveManager();
            m.data.fish = 4500;
            if (early) assert(m.unlockCat(cat));
            const purchase = m.buyFurniture(id,style);
            assert(purchase.ok);
            assert.equal(purchase.unlockedCat,early ? undefined : cat);
            m.setFurniturePos(id,f.defaultX-25,f.defaultY+18);
            const restored = new SaveManager();
            assert(!restored.unlockCat(cat));
            assert(!restored.buyFurniture(id).unlockedCat);
            assert.equal(restored.data.unlockedCats.filter(c=>c===cat).length,1);
            assert.equal(restored.data.fish,4500-f.cost);
            assert.equal(restored.data.furnitureStyleIndex[id],style);
            assert.equal(restored.data.furniturePos[id].x,f.defaultX-25);
        }
    }
    raw = original;
    console.log('PASS 6F-2/6F-3: v3 reward before/after furniture, three styles, moved positions and single debit');
}

// A late rush track must never replace the shop music after a fast return home.
{
    const queue = new Map();
    modules.cc.resources = {load(path, type, done) {
        assert(!queue.has(path), 'duplicate pending clip ' + path);
        queue.set(path, done);
    }};
    load('core/BundleIndex');
    load('core/ResourceLoader');
    load('core/ManorAudio');
    const { AudioManager } = load('core/AudioManager');
    const music = new AudioManager();
    const source = {play(){this.playing = true;},stop(){this.playing = false;}};
    music._bgmSource = source;
    const prefs = SaveManager.instance.data;
    prefs.asmrPureMode = false;
    prefs.bgmEnabled = true;
    music.preloadHomeAudio();
    music.setBgmTrack('cozy');
    assert(!queue.has('audio/bgm_rush'));
    queue.get('audio/bgm_cozy')(null, 'home');
    music.setBgmTrack('rush');
    music.setBgmTrack('rush');
    music.setBgmTrack('cozy');
    queue.get('audio/bgm_rush')(null, 'rush');
    assert.equal(source.clip, 'home');
    music.setBgmTrack('rush');
    assert.equal(source.clip, 'rush');
    prefs.asmrPureMode = true;
    music.refreshBgm();
    assert(!source.playing);
    console.log('PASS stage 11: lazy rush music, no duplicate loads, late completion, track switch and pure ASMR');
}

// A browser may display the home page for a long time before the first gesture.
{
    const previous = SaveManager.instance.data;
    const resources = modules.cc.resources;
    try {
        SaveManager.instance.data = { ...previous, bgmEnabled:true, asmrPureMode:false, sfxEnabled:true };
        const requested = [];
        modules.cc.resources = { load(path, type, done) { requested.push(path); } };
        const music = new modules.AudioManager.AudioManager();
        const unlocks = [];
        music._bgmSource = { playOneShot(clip, gain) { unlocks.push([clip, gain]); } };
        music.waitingForGesture = true;
        music.preloadHomeAudio();
        music.setBgmTrack('cozy');
        music.setHidden(true);
        music.setHidden(false);
        music._clips.set('sfx_btn', 'button');
        music.unlockWebAudio();
        music.onFirstTouch();
        assert.deepEqual(unlocks, [['button', 0]]);
        music.updateMix(0.1);
        assert.deepEqual(requested, ['audio/sfx_btn']);
        music.setBgmTrack('rush');
        music.updateMix(0.5);
        music.refreshBgm();
        assert.deepEqual(requested, ['audio/sfx_btn', 'audio/bgm_rush']);
        music.dispose();
        const stay = new modules.AudioManager.AudioManager();
        stay._bgmSource = {};
        stay.waitingForGesture = true;
        stay.onFirstTouch();
        stay.updateMix(0.3);
        assert.deepEqual(requested, ['audio/sfx_btn', 'audio/bgm_rush', 'audio/bgm_cozy']);
        stay.dispose();
    } finally {
        modules.cc.resources = resources;
        SaveManager.instance.data = previous;
    }
    console.log('PASS browser startup: defer music until interaction and load only the current track');
}

// The first touch can precede a failed music download. No second tap is guaranteed.
{
    const previous = SaveManager.instance.data;
    const prefs = SaveManager.instance.data = { ...previous, bgmEnabled:true, asmrPureMode:false, sfxEnabled:true };
    const requests = [];
    modules.cc.resources = { load(path, type, done) { requests.push({path, done}); } };
    const music = new modules.AudioManager.AudioManager();
    const source = music._bgmSource = {volume:0, play(){this.playing=true;},stop(){this.playing=false;}};
    const advance = () => { for (let i=0; i<100; i++) music.updateMix(0.05); };
    const fail = () => requests.at(-1).done(Error('temporary music load failure'));
    music.setBgmTrack('cozy');
    music.onFirstTouch();
    assert.equal(requests.length, 1);
    fail();
    music.updateMix(0.05);
    assert.equal(requests.length, 1);
    advance();
    assert.deepEqual(requests.map(r=>r.path), ['audio/bgm_cozy','audio/bgm_cozy']);
    fail(); advance();
    assert.equal(requests.length, 2, 'no endless retries');
    music.setBgmTrack('rush');
    fail();
    music.setBgmTrack('tidy');
    fail();
    prefs.asmrPureMode = true;
    music.refreshBgm();
    advance();
    assert.equal(requests.length, 4);
    prefs.asmrPureMode = false;
    music.refreshBgm();
    fail();
    music.setHidden(true); advance();
    assert.equal(requests.length, 5);
    music.setHidden(false);
    fail(); advance();
    assert.equal(requests.length, 7);
    assert.equal(requests.at(-1).path, 'audio/scene_tidy');
    requests.at(-1).done(null, 'tidy');
    advance();
    assert(source.playing && source.clip === 'tidy' && source.volume > 0.2);
    SaveManager.instance.data = previous;
    console.log('PASS music recovery: late failure, one retry, retarget, pure mode, hide and resume');
}

// A bundle can be ready even when an individual audio file never calls back.
{
    const previous = SaveManager.instance.data;
    SaveManager.instance.data = { ...previous, bgmEnabled: true, asmrPureMode: false, sfxEnabled: true };
    const requests = [];
    modules.cc.resources = { load(path, type, done) { requests.push({path, done}); } };
    const music = new modules.AudioManager.AudioManager();
    const source = music._bgmSource = {volume:0, play(){this.playing=true;}, stop(){this.playing=false;}};
    music.setBgmTrack('rush');
    for (let i = 0; i < 280; i++) music.updateMix(0.05);
    assert.equal(requests.length, 2, 'a stuck music file should retry once');
    requests[0].done(null, 'stale');
    assert(!source.clip);
    requests[1].done(null, 'fresh');
    assert.equal(source.clip, 'fresh');
    music.loadClip('tray_gold');
    for (let i = 0; i < 260; i++) music.updateMix(0.05);
    music.loadClip('tray_gold');
    assert.equal(requests.length, 4);
    requests[3].done(null, 'latest bell');
    requests[2].done(null, 'late bell');
    assert.equal(music._clips.get('tray_gold'), 'latest bell');
    music.setBgmTrack('nap');
    music.dispose();
    assert.equal(music._clips.size, 0);
    requests[4].done(null, 'old scene');
    assert(!music._clips.has('scene_nap'));
    SaveManager.instance.data = previous;
}

// A failed ASMR loop must not trigger a new download for every touch sample.
{
    const prefs = SaveManager.instance.data;
    const enabled = prefs.sfxEnabled;
    prefs.sfxEnabled = true;
    const music = new modules.AudioManager.AudioManager();
    music._bgmSource = {};
    music.voices.set('detail', {source:{}});
    let attempts = 0;
    modules.cc.resources = {load(path, type, done) {
        attempts++;
        done(Error('offline'));
    }};
    for (let i=0; i<120; i++) {
        music.playStroke('wipe');
        music.updateMix(1/120);
    }
    assert.equal(attempts, 1);
    music.updateMix(0.3);
    music.playStroke('wipe');
    assert.equal(attempts, 2);
    music.dispose();
    prefs.sfxEnabled = enabled;
    console.log('PASS bounded ASMR requests during continuous offline strokes');
}

// Exercise the production mixer with a manual clock and out-of-order Cocos loads.
{
    const { AudioManager } = modules.AudioManager;
    const previous = SaveManager.instance.data;
    const before = writes;
    const prefs = SaveManager.instance.data = { ...previous, bgmEnabled: true, asmrPureMode: false, sfxEnabled: true };
    const realNow = Date.now;
    const queue = new Map(), played = [], nodes = [];
    let now = 1000;
    const cc = modules.cc;
    cc.resources = { load(path, type, done) {
        const key = path.slice('audio/'.length);
        assert(!queue.has(key), 'duplicate in flight ' + key);
        queue.set(key, done);
    }};
    cc.Node = class {
        constructor(name) { this.name = name; }
        addComponent() {
            return this.source = {
                play() { this.playing = true; played.push([this.clip, this.volume]); },
                stop() { this.playing = false; },
                pause() { this.playing = false; },
            };
        }
    };
    const finish = (name, fail = false) => {
        const done = queue.get(name);
        assert(done, 'expected load ' + name);
        queue.delete(name);
        done(fail ? Error('test load failure') : null, fail ? undefined : name);
    };
    const a = new AudioManager();
    const count = key => played.filter(([name]) => name === key).length;
    try {
        Date.now = () => now;
        a.init({ addChild: node => nodes.push(node) });
        assert.deepEqual([...queue.keys()].sort(), ['bgm_cozy','sfx_btn']);
        assert.equal(nodes.length, 5);
        assert(nodes.every(node => !node.source.playOnAwake));
        const bgm = nodes[0].source;
        finish('bgm_cozy');
        a.setBgmTrack('cozy');
        a.refreshBgm();
        assert.equal(count('bgm_cozy'), 1);
        for (let i=0; i<50; i++) a.playSfx('sfx_btn');
        finish('sfx_btn');
        a.playSfx('sfx_btn');
        assert.equal(count('sfx_btn'), 1);
        now += 90;
        a.playSfx('sfx_btn');
        assert.equal(count('sfx_btn'), 2);
        a.playSfx('sfx_pickup');
        a.playSfx('sfx_place');
        finish('sfx_place');
        finish('sfx_pickup');
        assert.equal(count('sfx_pickup'), 0);
        assert.equal(count('sfx_place'), 1);
        a.playSfx('sfx_paper');
        a.clearEffects('popup');
        finish('sfx_paper');
        assert.equal(count('sfx_paper'), 0);
        a.playSfx('sfx_meow');
        a.playSfx('sfx_paper');
        finish('sfx_meow');
        assert.equal(count('sfx_meow'), 1);
        a.playSfx('sfx_purr');
        assert(!queue.has('sfx_purr'));
        const oldGreeting = a.delayedEffect('sfx_meow');
        a.playSfx('sfx_water');
        a.clearEffects('view');
        finish('sfx_water');
        assert.equal(count('sfx_water'), 0);
        now += 800;
        oldGreeting();
        assert.equal(count('sfx_meow'), 1);
        a.playSfx('sfx_dryer');
        now += 250;
        finish('sfx_dryer');
        assert.equal(count('sfx_dryer'), 0);
        a.playSfx('sfx_tape');
        finish('sfx_tape', true);
        a.playSfx('sfx_tape');
        finish('sfx_tape');
        assert.equal(count('sfx_tape'), 1);
        a.playSfx('sfx_bubble');
        prefs.sfxEnabled = false;
        finish('sfx_bubble');
        a.refreshBgm();
        a.playSfx('sfx_purr');
        assert.equal(count('sfx_bubble'), 0);
        assert(!queue.size && bgm.playing);
        assert(nodes.slice(1).every(n => !n.source.playing));
        console.log('PASS 6F-4: lazy clips, load coalescing, cooldown, priority, stale taps, late mute and retry');

        prefs.sfxEnabled = true;
        prefs.asmrPureMode = true;
        a.refreshBgm();
        assert(!bgm.playing);
        for (let i=1; i<=6; i++) {
            now += 150;
            a.playMatchCombo(i);
            finish('sfx_match_'+i);
            assert.equal(count('sfx_match_'+i), 1);
        }
        a.playSfx('sfx_win');
        a.playMatchCombo(1);
        a.clearEffects('popup');
        finish('sfx_win');
        a.playSfx('sfx_win');
        a.playSfx('sfx_meow');
        assert.equal(count('sfx_win'), 1);
        assert.equal(count('sfx_match_1'), 1);
        assert(played.at(-1)[1] < 0.5);
        assert(!bgm.playing);
        now += 600;
        for (let i=0; i<3; i++) {
            a.playSfx('sfx_hammer');
            if (!i) finish('sfx_hammer');
            now += 300;
        }
        assert.equal(count('sfx_hammer'), 3);
        prefs.asmrPureMode = false;
        a.setBgmTrack('rush');
        a.playSfx('sfx_purr');
        a.setHidden(true);
        a.setHidden(true);
        finish('sfx_purr');
        finish('bgm_rush');
        a.playSfx('sfx_btn');
        assert.equal(count('sfx_btn'), 2);
        assert.equal(count('sfx_purr'), 0);
        assert(nodes.every(n => !n.source.playing));
        a.setHidden(false);
        a.setHidden(false);
        assert.equal(count('bgm_rush'), 1);
        assert.equal(bgm.clip, 'bgm_rush');
        assert(nodes.slice(1).every(n => !n.source.playing));
        a.setBgmTrack('tidy');
        a.setBgmTrack('nap');
        finish('scene_tidy');
        assert.equal(bgm.clip,'bgm_rush');
        finish('scene_nap');
        assert.equal(bgm.clip,'scene_nap');
        a.setBgmTrack('tidy');
        assert.equal(bgm.clip,'scene_tidy');
        a.setBgmTrack('cozy');
        prefs.sfxEnabled = false;
        for (let i=0; i<3; i++) a.updateManor(.1,'library',false);
        a.updateManor(.1,'shop',false);
        assert(!queue.has('scene_stars'));
        for (let i=0; i<6; i++) a.updateManor(.1,'observatory',false);
        finish('scene_stars');
        assert.equal(bgm.clip,'scene_stars');
        a.setBgmTrack('welcome');
        finish('scene_home');
        assert.equal(bgm.clip,'scene_home');
        assert.equal(bgm.loop,false);
        a.finishWelcome();
        assert.equal(bgm.clip,'scene_stars');
        assert.equal(bgm.loop,true);
        a.setBgmTrack('welcome');
        a.setBgmTrack('rush');
        a.finishWelcome();
        assert.equal(bgm.clip,'bgm_rush');
        prefs.sfxEnabled = true;
        console.log('PASS Poto: lazy scene tracks, stale callbacks, music-only room change, one-shot welcome and return');
        a.setHidden(true);
        prefs.bgmEnabled = false;
        a.setHidden(false);
        assert(!bgm.playing);
        a.playSfx('shelf_wood');
        a.playSfx('shelf_pack');
        a.playMatchCombo(1);
        finish('shelf_pack');
        finish('shelf_wood');
        assert.deepEqual(nodes.slice(1,4).map(n => n.source.clip), ['shelf_wood','sfx_match_1','shelf_pack']);
        const oldWin = a.delayedEffect('sfx_win');
        a.clearEffects('view');
        oldWin();
        assert(!queue.size);
        assert(nodes.slice(1).every(n => !n.source.playing));
        console.log('PASS 6F-6A: parallel landing, combo and pack, obsolete victory cancelled');
        for (const bell of ['tray_serve','tray_streak','tray_fever','tray_gold']) {
            now += 420;
            a.playSfx('tray_cup');
            a.playMatchCombo(3, 0.55);
            a.playSfx(bell);
            finish(bell);
            if (bell === 'tray_serve') finish('tray_cup');
            assert.deepEqual(nodes.slice(1,4).map(n => n.source.clip), ['tray_cup','sfx_match_3',bell]);
            assert.equal(nodes[2].source.volume, 0.85 * 0.55);
        }
        const rushWin = a.delayedEffect('sfx_win');
        a.setHidden(true);
        a.setHidden(false);
        rushWin();
        assert(nodes.every(n => !n.source.playing));
        console.log('PASS 6F-6B: order cues coexist with tray and combo, no stale victory on resume');
        a.playSfx('box_drop_soft');
        a.playSfx('sfx_pickup');
        finish('box_drop_soft');
        assert.equal(nodes[1].source.clip, 'sfx_pickup');
        assert.equal(nodes[3].source.clip, 'box_drop_soft');
        a.playSfx('box_fold');
        a.playSfx('box_tape');
        finish('box_tape');
        finish('box_fold');
        assert.equal(nodes[1].source.clip, 'box_tape');
        assert.equal(nodes[3].source.clip, 'box_fold');
        const oldClasp = a.delayedEffect('box_clasp');
        a.setHidden(true);
        a.setHidden(false);
        oldClasp();
        assert(!queue.size && nodes.every(n => !n.source.playing));
        console.log('PASS 6F-6C: independent pickup/landing and fold/tape, cancelled stale clasp');
        const rub = nodes[3].source;
        prefs.asmrPureMode = true;
        a.playStroke('comb');
        finish('asmr_loop_comb');
        const full = rub.volume;
        for (let i=0; i<100; i++) {
            now += 25;
            a.playStroke('comb');
            a.updateStroke();
        }
        assert(rub.loop && rub.playing && full === rub.volume);
        assert.equal(count('asmr_loop_comb'), 1);
        now += 95;
        a.updateStroke();
        assert(rub.volume > 0 && rub.volume < full);
        now += 70;
        a.updateStroke();
        assert(!rub.playing && !rub.loop);
        a.playStroke('comb');
        a.updateStroke(true);
        now += 110;
        a.updateStroke();
        assert(!rub.playing && !rub.loop);
        a.playStroke('wax');
        a.updateStroke(true);
        now += 120;
        finish('asmr_loop_wax');
        assert.equal(count('asmr_loop_wax'), 0);
        a.playStroke('slice');
        a.playStroke('wipe');
        finish('asmr_loop_slice');
        finish('asmr_loop_wipe');
        assert.equal(count('asmr_loop_slice'), 0);
        a.playSfx('asmr_clear');
        finish('asmr_clear');
        assert(rub.playing && nodes[2].source.clip === 'asmr_clear');
        a.setHidden(true);
        a.setHidden(false);
        assert(!rub.loop && !rub.playing);
        a.playStroke('air');
        a.clearEffects('view');
        finish('asmr_loop_air');
        assert.equal(count('asmr_loop_air'), 0);
        a.playStroke('comb');
        prefs.sfxEnabled = false;
        a.refreshBgm();
        assert(!rub.loop && !rub.playing);
        prefs.sfxEnabled = true;
        a.playSfx('box_fold');
        assert(!rub.loop && rub.playing);
        console.log('PASS 6F-6D1: uninterrupted contact, fade, release, stale loads, layering, hide, mute and reuse');
        a.clearEffects('view');
        for (const [texture,accent] of [['ripple','drop'],['sun','bloom'],['smooth','berry']]) {
            a.playStroke(texture);
            finish('asmr_loop_' + texture);
            a.updateStroke(true);
            a.playSfx('asmr_' + accent);
            finish('asmr_' + accent);
            assert.equal(nodes[2].source.clip, 'asmr_' + accent);
            assert(rub.loop && rub.playing);
            now += 180;
            a.updateStroke();
            assert(!rub.playing);
        }
        a.playStroke('satin');
        finish('asmr_loop_satin');
        a.playSfx('asmr_knot');
        a.playSfx('sfx_win');
        a.clearEffects('popup');
        finish('asmr_knot');
        assert.deepEqual(nodes.slice(1,4).map(n => n.source.clip), ['asmr_knot','sfx_win',null]);
        assert(!rub.loop && !rub.playing);
        a.clearEffects('view');
        console.log('PASS 6F-6D2: water, petals, berry and independent ribbon/party win');
        const tickMix = frames => {
            for (let i=0; i<frames; i++) {
                now += 20;
                a.updateMix(0.02);
            }
        };
        prefs.bgmEnabled = true;
        prefs.asmrPureMode = false;
        // Integrated LUFS measured on the current v0.0.5 MP3s before linear gain.
        for (const [track, clip, master] of [
            ['rush','bgm_rush',-25.9], ['nap','scene_nap',-29.2],
            ['welcome','scene_home',-25.2], ['stars','scene_stars',-26.9],
            ['tidy','scene_tidy',-26.3], ['cozy','bgm_cozy',-26.5],
        ]) {
            a.setBgmTrack(track);
            tickMix(8);
            assert.equal(bgm.clip, clip, 'switch within 160 ms');
            tickMix(34);
            const level = master + 20 * Math.log10(bgm.volume);
            const [min, max] = track === 'nap' ? [-33.8,-32.8] : [-30,-27.8];
            assert(bgm.playing && level >= min && level <= max, clip + ' estimated LUFS ' + level);
            const settled = bgm.volume;
            tickMix(10);
            assert.equal(bgm.volume, settled, 'fade should be complete');
        }
        const homeVolume = bgm.volume;
        assert(homeVolume >= 0.81 && homeVolume <= 0.85);
        a.setBgmTrack('nap');
        tickMix(3);
        assert(bgm.volume < homeVolume && bgm.clip === 'bgm_cozy');
        a.setBgmTrack('tidy');
        tickMix(50);
        const tidyVolume = bgm.volume;
        assert(bgm.clip === 'scene_tidy' && tidyVolume < homeVolume);
        a.prepareLevel('shelf');
        assert(!queue.size);
        for (const tone of [6,5,6,4]) {
            a.playMatchCombo(6);
            tickMix(4);
            assert.equal(nodes[2].source.clip, 'sfx_match_'+tone);
            assert(Math.abs(bgm.volume / tidyVolume - 0.90) < 0.001);
            tickMix(12);
        }
        tickMix(160);
        assert.equal(bgm.volume, tidyVolume);
        a.playMatchCombo(6);
        assert.equal(nodes[2].source.clip, 'sfx_match_6');
        a.playSfx('sfx_btn');
        const normalTap = nodes[1].source.volume;
        tickMix(5);
        a.playSfx('sfx_btn');
        assert(nodes[1].source.volume < normalTap);
        a.playSfx('sfx_win');
        a.clearEffects('popup');
        tickMix(15);
        assert(Math.abs(bgm.volume / tidyVolume - 0.78) < 0.001);
        tickMix(34);
        assert.equal(bgm.volume, tidyVolume, 'win duck releases within one second');
        a.setHidden(true);
        tickMix(50);
        assert(nodes.every(n => !n.source.playing));
        a.setHidden(false);
        tickMix(50);
        assert.equal(bgm.volume, tidyVolume);
        console.log('PASS audio mix: retarget, capped phrase, rapid taps, win ducking and clean resume');
        a.playSfx('sfx_harvest');
        a.dispose();
        finish('sfx_harvest');
        assert.equal(count('sfx_harvest'), 0);
        assert(!queue.size);
        assert.equal(writes, before);
        assert(played.every(([,gain]) => gain > 0 && gain <= 1));
        console.log('PASS 6F-4: six combos, popup win, construction rhythm, pure ASMR, hide/show, disposal and no save writes');
    } finally {
        Date.now = realNow;
        SaveManager.instance.data = previous;
    }
}

// Real 6F-5 routing, virtual time and deferred resources. No device audio or real save.
{
    const { AudioManager } = modules.AudioManager;
    const { MANOR_ZONES } = modules.GameConfig;
    const old = SaveManager.instance.data, before = writes;
    const prefs = SaveManager.instance.data = {...old, asmrPureMode:false, sfxEnabled:true, bgmEnabled:true};
    let now = 10000;
    const clock = Date.now, pending = new Map(), events = [], sources = {};
    const m = new AudioManager();
    const previous = AudioManager._instance;
    const audioPath = path.join(__dirname,'../CozyCatTidy/assets/resources/audio');
    const uuids = new Set();
    for (const file of fs.readdirSync(audioPath).filter(f => /^(cat|room|amb)_.*\.wav$/.test(f))) {
        const bytes = fs.readFileSync(path.join(audioPath,file));
        assert.equal(bytes.toString('ascii',0,4),'RIFF');
        assert.equal(bytes.readUInt16LE(22),1);
        assert.equal(bytes.readUInt16LE(34),16);
        assert.equal(bytes.readUInt32LE(40),bytes.length-44);
        const meta = JSON.parse(fs.readFileSync(path.join(audioPath,file+'.meta')));
        assert.equal(meta.importer,'audio-clip');
        assert(meta.uuid && !uuids.has(meta.uuid));
        uuids.add(meta.uuid);
    }
    assert.equal(uuids.size,36);
    const musicFiles = new Set(['bgm_cozy','bgm_rush','scene_tidy','scene_nap','scene_stars','scene_home']);
    for (const name of musicFiles) {
        const file=path.join(audioPath,name+'.mp3');
        const meta=JSON.parse(fs.readFileSync(file+'.meta','utf8'));
        assert(fs.statSync(file).size>0 && !fs.existsSync(path.join(audioPath,name+'.wav')));
        assert.equal(meta.importer,'audio-clip');
        assert(meta.files.includes('.mp3') && meta.uuid && !uuids.has(meta.uuid));
        uuids.add(meta.uuid);
    }
    modules.cc.resources = {load(key, type, done) {
        const name = key.slice(6);
        assert(fs.existsSync(path.join(audioPath,name+(musicFiles.has(name)?'.mp3':'.wav'))), name);
        assert(!pending.has(name));
        pending.set(name,done);
    }};
    function flush() {
        for (const [name,done] of pending) {pending.delete(name);done(null,name);}
    }
    function advance(zone,frames,quiet=false,resolve=true) {
        for(let i=0;i<frames;i++) {
            now+=50;
            m.updateManor(.05,zone,quiet);
            if (resolve) flush();
        }
    }
    try {
        Date.now=()=>now;
        AudioManager._instance=m;
        m.init({addChild(node) {
            node.addComponent = () => sources[node.name] = {
                play() {
                    if(this.loop) assert(!this.playing);
                    this.playing=true;
                    events.push([this.clip,now]);
                },
                stop(){this.playing=false;},pause(){this.playing=false;}
            };
        }});
        assert.deepEqual([...pending.keys()].sort(),['bgm_cozy','sfx_btn']);
        flush();
        const bed=sources.AudioManor;
        assert(bed.loop && !bed.playing);
        sources.AudioBGM.playing=false;
        m.waitingForGesture=true;
        advance('library',100);
        m.manor.motion('cat_paws');
        assert(!pending.size && !bed.playing && !events.some(([key])=>key!=='bgm_cozy'));
        m.onFirstTouch();
        sources.AudioBGM.playing=true;
        advance('library',7,false,false);
        assert(pending.has('amb_fire'));
        advance('cinema',7,false,false);
        flush();
        advance('cinema',14);
        assert.equal(bed.clip,'amb_reel');
        assert(!events.some(([key])=>key==='amb_fire'));
        const full=bed.volume;
        advance('onsen',5);
        assert(bed.volume < full && bed.volume > 0 && bed.clip==='amb_reel');
        advance('onsen',18);
        assert.equal(bed.clip,'amb_water');
        assert.equal(bed.volume,full);
        const beds = new Set(), accents = new Set();
        for(const z of MANOR_ZONES) {
            m.clearEffects('view');
            m.manor.leave();
            events.length=0;
            advance(z.id,50);
            assert(bed.playing && bed.clip.startsWith('amb_'));
            beds.add(bed.clip);
            const short = events.filter(([key])=>key.startsWith('room_'));
            assert.equal(short.length,1,z.id);
            accents.add(short[0][0]);
            advance(z.id,10,true);
            assert(bed.volume < full);
            advance(null,12);
            assert(!bed.playing && !bed.clip);
        }
        assert.equal(beds.size,6);
        assert.equal(accents.size,12);
        assert.equal(Object.values(sources).filter(s=>s.loop).length,2);
        console.log('PASS 6F-5: 36 WAV/meta pairs, 12 room accents, 6 shared beds, fades, stale load, modal and overview');

        prefs.asmrPureMode=true;
        m.refreshBgm();
        m.clearEffects('view');
        events.length=0;
        advance('shop',100);
        assert(!bed.playing && !sources.AudioBGM.playing && !events.length);
        const RealHome = load('ui/ShopHomeView').ShopHomeView;
        const home=Object.assign(Object.create(RealHome.prototype),{
            activeZone:'shop',safeHalf:640,headerHeight:190,playHeight:135,dockHeight:130,
            mapWorld:{position:{x:360,y:960},scale:{x:1}},guideHeight:110
        });
        const cat={activeInHierarchy:true,position:{x:-360,y:-920}};
        const emit=()=>{home.motionSound(cat,'cat_yawn');flush();};
        cat.position.x=-750;emit();cat.position.x=-360;
        cat.position.y=-1365;emit();cat.position.y=-920;
        cat.activeInHierarchy=false;emit();cat.activeInHierarchy=true;
        home.mapWorld.scale.x=.65;emit();home.mapWorld.scale.x=1;
        home.activeZone='bakery';emit();home.activeZone='shop';
        advance('shop',1,true);emit();advance('shop',1);
        assert(!events.length);
        for(let i=0;i<920;i++){emit();advance('shop',1);}
        assert(events.length>=4);
        for(let i=1;i<events.length;i++) {
            const dt=events[i][1]-events[i-1][1];
            assert(dt>=8000 && dt<=15000);
        }
        assert(events.every(([name])=>name==='cat_yawn'));
        m.manor.pet(true,false);flush();
        assert.equal(events.at(-1)[0],'cat_sleepy');
        advance('shop',16);
        m.manor.pet(false,true);flush();
        assert.equal(events.at(-1)[0],'cat_chirp');
        for(const [id,sound] of [['furn_reading_desk','room_page'],['furn_grand_piano','room_keys'],
            ['furn_telescope','room_brass'],['furn_vinyl','room_needle'],['furn_art_easel','room_brush']]){
            m.manor.touch(id);flush();assert.equal(events.at(-1)[0],sound);
        }
        prefs.asmrPureMode=false;
        m.refreshBgm();advance('library',30);
        assert(bed.playing);
        m.setHidden(true);
        assert(!bed.playing);
        m.setHidden(false);
        advance('library',30);
        assert.equal(bed.clip,'amb_fire');
        prefs.sfxEnabled=false;m.refreshBgm();
        assert.equal(sources.AudioBGM.clip,'scene_stars');
        const total=events.length;
        advance('cinema',500);m.manor.touch('furn_cinema_screen');flush();
        assert(!bed.playing && sources.AudioBGM.playing);
        assert.deepEqual(events.slice(total).map(([name])=>name),['bgm_cozy'],
            'leaving the library with effects off must only switch the music');
        prefs.sfxEnabled=true;
        advance('cafe',25);assert(bed.playing);
        home.root={};home.stopPendingReactions();
        assert(!bed.playing && !bed.clip);
        assert.equal(writes,before);
        console.log('PASS 6F-5: on-screen motion gates, 8-15s spacing, pet priority, ASMR, hide/show, old prefs, exit and no writes');
    } finally {
        Date.now=clock;
        SaveManager.instance.data=old;
        AudioManager._instance=previous;
    }
}


// Use the real v3 serializer, including older combinations made in the Web preview.
{
    const manager = SaveManager.instance;
    const audible = () => {
        const d = manager.data;
        return [d.bgmEnabled && !d.asmrPureMode, d.sfxEnabled, d.sfxEnabled && d.asmrPureMode];
    };
    const press = key => {
        const before = writes;
        manager.toggleSound(key);
        manager.data = manager.load();
        assert.equal(writes, before + 1);
    };
    for (const bgmEnabled of [false, true]) for (const sfxEnabled of [false, true]) {
        const d = manager.data = { ...manager.createDefault(), bgmEnabled, sfxEnabled };
        press('pure');
        assert.deepEqual(audible(), [false, true, true]);
        press('pure');
        assert.deepEqual(audible(), [bgmEnabled, sfxEnabled, false]);
        assert(!('restoreSfxOff' in manager.data));
        press('music');
        assert.deepEqual(audible(), [!bgmEnabled, sfxEnabled, false]);
        press('effects');
        assert.deepEqual(audible(), [!bgmEnabled, !sfxEnabled, false]);
        press('pure');
        press('effects');
        assert.deepEqual(audible(), [false,false,false]);
        press('pure');
        press('music');
        assert.deepEqual(audible(), [true,true,false]);
        assert.equal(manager.data.fish,d.fish);
        assert.deepEqual(manager.data.props,d.props);
    }
    manager.data = { ...manager.createDefault(), asmrPureMode:true, sfxEnabled:false };
    press('pure'); press('pure');
    assert.deepEqual(audible(), [false,false,false]);
    console.log('PASS sound settings: channel isolation, pure mode, silent restore and v3 reload');
}

// An old pointer or a double tap must not buy for the next auto-selected plot.
{
    const manager = SaveManager.instance;
    const d = manager.data = manager.createDefault();
    d.fish = 1000;
    const costs = modules.GameConfig.GARDEN_CROPS.map(c => c.seedCost);
    const noop = () => {};
    const fake = () => ({ setPosition: noop });
    const ui = modules.UIHelper;
    const old = {...ui}, now = Date.now, sound = modules.AudioManager.AudioManager;
    const clock = { time: 1000 };
    let actions;
    const view = Object.assign(Object.create(ShopHomeView.prototype), {
        gardenPlot: -1, gardenArt: fake, refreshCurrency: noop, paperCard: fake,
        funPanel() {
            actions = [];
            this.modalFrame = { body:{}, closing:false };
            return this.modalFrame.body;
        },
    });
    const oldTween = modules.cc.tween, oldTweenClass = modules.cc.Tween;
    try {
        Date.now = () => clock.time;
        modules.AudioManager.AudioManager = {instance:{playSfx:noop}};
        modules.cc.Tween = {stopAllByTarget:noop};
        modules.cc.tween = () => ({delay(){return this},call(){return this},start:noop});
        Object.assign(ui, { COLORS:{}, createUINode:fake, createLabel:()=>({node:{}}), createSpriteNode:fake,
            createCozyButton:noop, drawRoundedPanel:noop, drawModalTray:noop, drawButtonFace:noop,
            touchTarget:noop, bindButtonPress:(_, fn)=>actions.push(fn) });
        view.openMagicGardenModal();
        const stale = actions[0];
        stale();
        clock.time += 120;
        actions[0]();
        stale();
        assert.equal(d.fish, 1000-costs[0]);
        assert.equal(d.gardenPlots[1].cropId, modules.GameConfig.GARDEN_CROPS[0].id);
        assert.equal(d.gardenPlots[2].cropId,null);
        clock.time += 300;
        stale();
        assert.equal(d.gardenPlots[2].cropId,null);
        actions[0]();
        assert.equal(d.fish, 1000-2*costs[0]);
        view.modalFrame.closing = true;
        actions[1]();
        assert.equal(d.gardenPlots[3].cropId,null);
        console.log('PASS seed purchase: double tap, retired panel, deliberate repeat and closing');
    } finally {
        Date.now = now;
        modules.cc.tween = oldTween;
        modules.cc.Tween = oldTweenClass;
        modules.AudioManager.AudioManager = sound;
        Object.assign(ui, old);
    }
}
