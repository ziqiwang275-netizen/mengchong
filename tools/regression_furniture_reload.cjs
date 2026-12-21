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
const { FURNITURE_LIST } = load('core/GameConfig');
const { SaveManager } = load('core/SaveManager');
const { layoutShop, ShopEdits, useWideCounter, TREE_STOPS, BOOK_LEDGE } = load('ui/FurnishedShop');
load('ui/ShopMotion');
const { ShopHomeView } = load('ui/ShopHomeView');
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
for (const [w, h, top, bottom] of [[360,640,0,0], [390,844,0,0], [393,852,0,0], [393,852,99,34], [360,640,64,18]]) {
    const m = mobileLayout({ windowWidth: w, windowHeight: h, safeArea: {
        top: 0, left: 0, right: w, bottom: h - bottom,
    } }, top ? { top: top - 36, bottom: top - 4, left: w - 100, right: w - 12 } : undefined);
    const home = Object.create(ShopHomeView.prototype);
    const t = Math.min(1, m.spare / 140);
    Object.assign(home, { safeHalf: 640 + Math.min(170, m.spare), headerHeight: 190 + 36 * t,
        dockHeight: 130 + 41 * t, playHeight: 135 + 38 * t });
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
console.log('PASS panorama: twelve rooms, three portrait sizes, simulated capsule and bottom insets');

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
        if (r.freeFinish) assert(text.includes('樱粉') && data.roomWallStyle.shop === r.freeFinish.styleId);
        assert.equal(manager.claimTodayCheckIn(), null);
        assert.equal(home.spins, Math.floor(data.stars / 3));
    }
    console.log('PASS stage 7: next actions, out-of-order, level gate, full shop, alerts, seven actual grants');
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
        for (let i=0; i<500; i++) {
            motion.update(1/25, slots);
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
    modules.AudioManager.AudioManager = {instance:{playSfx(){}}};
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

// A late rush track must never replace the shop music after a fast return home.
{
    const queue = new Map();
    modules.cc.resources = {load(path, type, done) {
        assert(!queue.has(path), 'duplicate pending clip ' + path);
        queue.set(path, done);
    }};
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
