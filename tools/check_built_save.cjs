// Run the actual Creator output. Node's TS transpilation handles Set spread differently.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

module.exports = function checkBuiltSave(out, buzzogame = false) {
    let raw;
    const modules = new Map();
    const cc = {
        cclegacy: { _RF: { push() {}, pop() {} } },
        sys: { localStorage: { getItem: () => raw, setItem: (_, value) => { raw = value; } } },
    };
    const System = { register(name, deps, factory) {
        // Creator wraps the shared helpers in an anonymous registration.
        if (Array.isArray(name)) return deps().execute();
        modules.set(path.basename(name), { deps, factory });
    } };
    const context = vm.createContext({ System });
    for (const file of ['src/chunks/bundle.js', 'assets/main/index.js']) {
        vm.runInContext(fs.readFileSync(path.join(out, file), 'utf8'), context, { filename: file });
    }
    function load(name) {
        if (name === 'cc') return cc;
        const mod = modules.get(path.basename(name));
        assert(mod, 'Missing Creator module ' + name);
        if (mod.exports) return mod.exports;
        const values = mod.exports = {};
        const instance = mod.factory((key, value) => typeof key === 'string'
            ? (values[key] = value) : Object.assign(values, key));
        mod.deps.forEach((dep, i) => instance.setters[i](load(dep)));
        instance.execute();
        return values;
    }
    const cfg = load('GameConfig.ts');
    const { SaveManager } = load('SaveManager.ts');
    const ids = rows => Array.from(rows, r => r.id);
    const inventory = {
        ownedFurniture: ids(cfg.FURNITURE_LIST), unlockedCats: ids(cfg.CATS),
        completedLevels: ids(cfg.LEVELS), claimedTasks: ids(cfg.DAILY_TASKS),
        claimedChests: ids(cfg.MILESTONE_CHESTS), ownedHats: ids(cfg.CAT_HATS),
    };
    raw = JSON.stringify({ ...inventory, currentLevel: 61, fish: 3800 });
    for (let pass = 0; pass < 2; pass++) {
        const save = new SaveManager();
        assert.equal(save.data.currentLevel, 61);
        assert.equal(save.data.fish, 3800);
        save.save();
        const stored = JSON.parse(raw);
        for (const key of Object.keys(inventory)) assert.deepEqual(stored[key], inventory[key], key);
    }
    const before = raw;
    const storage = cc.sys.localStorage;
    const { getItem, setItem } = storage;
    storage.getItem = () => { throw Error('read failed'); };
    const protectedSession = new SaveManager();
    storage.getItem = getItem;
    protectedSession.save();
    assert.equal(raw, before);
    const retry = new SaveManager();
    storage.setItem = () => { throw Error('write failed'); };
    retry.addFish(1);
    assert.equal(raw, before);
    assert.equal(retry.storageIssue, 'write');
    storage.setItem = setItem;
    retry.save();
    assert.equal(new SaveManager().data.fish, 3801);
    if (buzzogame) {
        for (const value of ['', '{', 'null', '[]', '{}', '{"futureProfile":{"fish":753}}']) {
            raw = value;
            const blocked = new SaveManager();
            assert.equal(blocked.storageIssue, 'read');
            blocked.addFish(5);
            blocked.save();
            assert.equal(raw, value, '不能覆盖无法识别的存档');
        }
        raw = JSON.stringify({ fish: '75', stars: -1, props: { undo: '2' }, currentLevel: 3 });
        const old = new SaveManager();
        assert.equal(old.data.fish, 75);
        assert.equal(old.data.stars, 0);
        assert.equal(old.data.props.undo, 2);
        assert.equal(old.data.maxUnlockedLevel, 3);
        const fields = {
            ...inventory, currentLevel: 61, maxUnlockedLevel: 61, fish: 310, stars: 5, gems: 22,
            props: { undo: 1, magnet: 0, extraSlot: 3, shuffle: 2 }, catAffection: { cat_orange: 33 },
            furniturePos: { furn_rug: { x: 0, y: -174 } }, furnitureStyleIndex: { furn_counter: 0, furn_rug: 1 },
            roomWallStyle: { shop: 'sweet_pink' }, roomFloorStyle: { shop: 'cream_tile' },
            ownedRoomFinishes: ['shop_wall_sweet_pink', 'shop_floor_cream_tile'], ownedWallDecor: ids(cfg.WALL_DECORS),
            gardenPlots: [{ cropId: 'crop_catnip', progress: 1 }, ...Array.from({ length: 3 }, () => ({ cropId: null, progress: 0 }))],
            checkInDaysClaimed: 2, lastCheckInDate: '2026-12-28',
            winStreak: 3, bestWinStreak: 6, bgmEnabled: false, sfxEnabled: true, asmrPureMode: true,
            packingHintConfirmed: true, firstPartySeen: true, firstRugGuideSkipped: true,
        };
        raw = JSON.stringify(fields);
        new SaveManager().save();
        const data = new SaveManager().data;
        for (const key of Object.keys(fields)) {
            assert.deepEqual(JSON.parse(JSON.stringify(data[key])), fields[key], key);
        }
        console.log('PASS BuzzoGame v3: legacy, invalid, unknown and full inventory saves');
    }
    console.log('PASS Creator save reload: furniture, cats, levels, tasks, chests, hats and storage failures');

    // Run the emitted loader as well, with an isolated fake native queue.
    const queue = [];
    cc.assetManager = { getBundle: () => null, loadBundle: (_, options, done) => queue.push(done) };
    const { bundleIndex } = load('BundleIndex.ts');
    const { updateBundleLoads, discardBundleLoads } = load('ResourceLoader.ts');
    const { AssetManager } = load('AssetManager.ts');
    bundleIndex.testImage = 'testRoom';
    let refs = 0, applied = 0;
    const frame = { isValid: true, addRef() { refs++; }, decRef() { refs--; } };
    AssetManager.beginView();
    AssetManager.loadSpriteFrame('testImage', sf => { assert.equal(sf, frame); applied++; });
    updateBundleLoads(12.1);
    assert(!AssetManager.viewReady);
    AssetManager.updateLoads(1.3);
    assert.equal(queue.length, 2);
    queue.shift()(null, { load: () => assert.fail('stale bundle') });
    queue.shift()(null, { load: (_, type, done) => done(null, frame) });
    assert(AssetManager.viewReady && !AssetManager.viewFailed && refs === 1 && applied === 1);
    AssetManager.beginView();
    bundleIndex.secondImage = 'secondRoom';
    AssetManager.loadSpriteFrame('secondImage', () => assert.fail('retired scene'));
    AssetManager.dispose();
    discardBundleLoads();
    queue.shift()(null, { load: () => assert.fail('retired bundle') });
    assert.equal(refs, 0);
    console.log('PASS Creator loader: timeout, retry, late success and disposal');
};
