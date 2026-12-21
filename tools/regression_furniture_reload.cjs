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
