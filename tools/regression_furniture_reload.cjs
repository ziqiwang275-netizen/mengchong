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
