// Verify real UI copy and template parameters without opening or modifying any player save.
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const ts = require(process.env.TYPESCRIPT_PATH || 'typescript');
const root = path.join(__dirname, '../CozyCatTidy/assets/scripts');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
function load(file, modules = {}) {
    const out = {};
    const code = ts.transpileModule(read(file), {compilerOptions: {
        target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS,
    }}).outputText;
    new Function('exports', 'require', code)(out, id => modules[id]);
    return out;
}
const { tr, fmt, isEnglish, loadLanguage, setLanguage } = load('core/Language.ts');
const config = load('core/GameConfig.ts');
const data = new Map([['cozy_cat_tidy_save_v3', '{"currentLevel":42}']]);
const store = {getItem: k => data.get(k), setItem: (k,v) => data.set(k,v)};
loadLanguage(store);
assert.equal(isEnglish(), false);
assert.equal(fmt`已装箱 ${2} / ${5} 件`, '已装箱 2 / 5 件');
setLanguage('en', store);
loadLanguage(store, 'zh');
assert(!isEnglish());
assert.equal(data.get('cozy_cat_tidy_language'), 'en', 'site launch must not replace device preference');
loadLanguage(store);
assert(isEnglish());
assert.equal(data.size, 2);
assert.equal(data.get('cozy_cat_tidy_save_v3'), '{"currentLevel":42}');
loadLanguage({getItem() { throw Error('offline'); }});
assert(!isEnglish());
loadLanguage(store);
assert(isEnglish());
assert.equal(tr('设置'), 'Settings');
assert.equal(tr('看故事'), 'Read');
assert.notEqual(tr('看故事'), tr('看广告'));
assert.equal(fmt`已装箱 ${2} / ${5} 件`, 'Packed 2/5');
assert.equal(fmt`${55} 秒内完成 ${7} 单`, 'Serve 7 in 55s');
assert.equal(fmt`${'云朵'}还差 ${'鲜奶小瓶、蜂蜜果酱'}`, 'Cloud needs Milk, Honey Jam');
assert.equal(tr('魔法打包 ×1'), 'Auto Pack ×1');
assert.equal(tr('云朵 · 5秒'), 'Cloud · 5s');
assert.equal(tr('鱼干礼袋 · +95 鱼干'), 'Fish bag · +95 fish');
assert.equal(tr('限定挂饰 · 星月捕梦网'), 'Rare ornament · Dreamcatcher');
assert.equal(config.REWARDED_ADS_ENABLED, false);
assert.equal(fmt`${'魔法打包'}已用完，可在活动中获取`, 'Auto Pack · None left. Check Events.');
assert.equal(fmt`黄金急单 · +${17} 鱼干${' · 洗牌 ×1'}`, 'Rush order · +17 fish · Shuffle ×1');
assert.match(tr('连续出餐，蓄满暂停耐心消耗'), /wait timers/);

const han = /[\u3400-\u9fff]/;
const missing = new Set();
let staticCount = 0, dynamicCount = 0;
function check(s) {
    if (!han.test(s)) return;
    if (/^第\d+关 · /.test(s)) {
        const [badge, title] = s.split(' · ');
        check(badge);
        check(title.replace('ASMR', '').replace('SPA', ''));
        return;
    }
    if (han.test(tr(s))) missing.add(s);
    staticCount++;
}
for (let i=1; i<=120; ++i) check(config.getLevelConfig(i).title);
for (const day of ['2026-07-10','2026-07-11']) check(config.getDailyChallengeLevel(day).title);
function inspect(node) {
    // Button node IDs and modal lookup keys are deliberately language-independent.
    if (ts.isStringLiteralLike(node) && !['简体中文', 'Btn_返回', '活动中心|'].includes(node.text)) check(node.text);
    if (ts.isTaggedTemplateExpression(node) && node.tag.getText() === 'fmt') {
        const t = node.template;
        const parts = [t.head.text, ...t.templateSpans.map(s => s.literal.text)];
        const markers = t.templateSpans.map((_, i) => '@'+i+'@');
        const en = fmt(parts, ...markers);
        if (han.test(en)) missing.add(en);
        for (const m of markers) assert.equal(en.split(m).length, 2, en);
        dynamicCount++;
    }
    ts.forEachChild(node, inspect);
}
for (const dir of ['.', 'core', 'gameplay', 'ui']) {
    for (const file of fs.readdirSync(path.join(root,dir))) {
        if (!file.endsWith('.ts') || file === 'Language.ts') continue;
        inspect(ts.createSourceFile(file, read(path.join(dir,file)), ts.ScriptTarget.Latest, true));
    }
}
assert.deepEqual([...missing], []);
setLanguage('zh',store);
loadLanguage(store);
assert.equal(tr('设置'), '设置');
assert.equal(tr('奶糖'), '奶糖');
assert.equal(config.getLevelConfig(4).rewardFish,46);
console.log('PASS bilingual labels, dynamic parameters and save isolation', staticCount, dynamicCount);

// Use the production migration and reward paths against disposable storage.
const { SaveManager } = load('core/SaveManager.ts', { cc: {sys: {localStorage: store}}, './GameConfig': config });
const saveKey = 'cozy_cat_tidy_save_v3';
const langKey = 'cozy_cat_tidy_language';
function reloadIn(lang) {
    const raw = data.get(saveKey);
    setLanguage(lang, store);
    assert.equal(data.get(saveKey), raw);
    loadLanguage(store);
    assert.equal(isEnglish(), lang === 'en');
    const profile = new SaveManager();
    assert.equal(data.get(saveKey), raw);
    return profile;
}
data.clear();
loadLanguage(store);
assert(!isEnglish());
const fresh = reloadIn('en');
fresh.completeLevel(1, config.getLevelConfig(1).rewardFish);
assert(reloadIn('zh').needsFirstRug);
assert.deepEqual(reloadIn('en').data, fresh.data);

const legacy = {
    currentLevel: 4, completedLevels: [1, 2, 3, 4], fish: 530, stars: 7, gems: 4,
    unlockedCats: ['cat_orange', 'cat_ragdoll'], catAffection: {cat_orange: 30, cat_ragdoll: 18},
    ownedFurniture: ['furn_counter', 'furn_rug'], furnitureStyleIndex: {furn_counter: 0, furn_rug: 2},
    props: {magnet: 0, shuffle: 0}, bgmEnabled: false, sfxEnabled: true,
};
function play(lang) {
    data.clear();
    data.set(saveKey, JSON.stringify(legacy));
    loadLanguage(store);
    assert(!isEnglish());
    const profile = reloadIn(lang);
    assert.equal(profile.data.maxUnlockedLevel, 5);
    assert(profile.data.firstRugGuideSkipped);
    assert.equal(profile.data.props.magnet, 0);
    assert.equal(profile.data.props.shuffle, 0);
    assert.deepEqual(profile.data.furnitureStyleIndex, legacy.furnitureStyleIndex);
    assert.deepEqual(profile.data.catAffection, legacy.catAffection);
    const first = profile.completeLevel(5, config.getLevelConfig(5).rewardFish);
    const daily = profile.completeDailyChallenge(15);
    const next = reloadIn(lang === 'zh' ? 'en' : 'zh');
    assert.deepEqual(next.data, profile.data);
    const replay = next.completeLevel(5, config.getLevelConfig(5).rewardFish);
    const again = next.completeDailyChallenge(0);
    assert(daily.firstToday && !again.firstToday);
    assert.equal(next.data.maxUnlockedLevel, 6);
    assert.equal(next.data.gems, legacy.gems + 5 + daily.earnedGems + again.earnedGems);
    const {lastOnlineTimestamp, ...progress} = reloadIn(lang).data;
    return {first, replay, daily, again, progress};
}
assert.deepEqual(play('zh'), play('en'));
data.set(langKey, 'unknown');
loadLanguage(store);
assert(!isEnglish());
console.log('PASS fresh and legacy saves, language round trips, first clear and daily reward parity');
