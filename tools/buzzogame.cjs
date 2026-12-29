// node tools/resume_web.cjs --buzzogame
// Only the disposable Web project is transformed. Nothing here deploys to the site.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { createHash, randomUUID } = require('node:crypto');
const assert = require('node:assert/strict');

const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
const write = (file, data) => fs.writeFileSync(file, JSON.stringify(data));
const hash = data => createHash('sha256').update(data).digest('hex');
const mib = n => (n / 1048576).toFixed(3);
function* files(root, prefix = '') {
    for (const name of fs.readdirSync(path.join(root, prefix)).sort()) {
        const rel = prefix + name;
        const entry = fs.lstatSync(path.join(root, rel));
        if (entry.isDirectory()) yield* files(root, rel + '/');
        else {
            assert(entry.isFile(), rel);
            yield rel;
        }
    }
}

// Keep the shop, first resident, tutorial and title font in the launch bundle.
// Only metadata is merged. Native files remain lazy and individually cacheable.
function group(key) {
    const [kind, dir] = key.split('/');
    if (kind === 'audio') {
        if (dir === 'sfx_btn') return 'resources';
        if (/^(bgm_|scene_)/.test(dir)) return 'music';
        if (dir.startsWith('box_')) return 'boxSounds';
        if (dir.startsWith('tray_')) return 'traySounds';
        if (dir.startsWith('asmr_')) return 'asmrSounds';
        return 'sounds';
    }
    if (kind !== 'textures' || dir === 'shopHome'
        || /^textures\/(a2\/glint|asmr\/build_dust|a5\/(cedar|goods_gift_box)|a3\/cat_orange_step_[ab]|cats\/cat_orange(_happy)?|furniture\/furn_rug_s0)$/.test(key)) return 'resources';
    if (['cats', 'a3', 'a7'].includes(dir)) return 'residents';
    if (['a4', 'a6', 'shop', 'walldecor', 'furniture'].includes(dir)) return 'manor';
    if (['a2', 'a5', 'items', 'asmr'].includes(dir)) return 'games';
    return 'collection';
}

// Gamma can change during import. Browsers can also render identical RGBA
// differently if a PNG's chromaticities disappear. Preserve those PNGs.
function canConvert(file) {
    if (!file.endsWith('.png') || fs.statSync(file).size < 4096) return false;
    const png = fs.readFileSync(file);
    for (let offset = 8; offset + 12 <= png.length; ) {
        const length = png.readUInt32BE(offset);
        const type = png.toString('ascii', offset + 4, offset + 8);
        if (type === 'IDAT') return true;
        if (type === 'iCCP' || type === 'cHRM' ||
            (type === 'gAMA' && png.readUInt32BE(offset + 8) !== 45455)) return false;
        offset += length + 12;
    }
    return false;
}

function prepare(copy, creator) {
    const build = fs.realpathSync(path.resolve(__dirname, '../CozyCatTidy/build'));
    assert.match(path.relative(build, fs.realpathSync(copy)).split(path.sep).join('/'),
        /^buzzogame-[\w-]+\/CozyCatTidy$/, '只能处理隔离构建副本');
    const mac = process.platform === 'darwin';
    const encoder = process.env.CWEBP_PATH || path.resolve(path.dirname(creator),
        mac ? '../Resources/tools/libwebp_darwin/bin/cwebp' : 'resources/tools/libwebp_win32/bin/cwebp.exe');
    const check = spawnSync(encoder, ['-version']);
    assert.equal(check.status, 0, '请用 CWEBP_PATH 指向 Creator 自带的 cwebp');
    const builder = path.join(copy, 'settings/v2/packages/builder.json');
    const settings = read(builder);
    settings.bundleConfig = { custom: { webLazy: {
        displayName: 'webLazy', configs: { web: { preferredOptions: {
            compressionType: 'merge_all_json', isRemote: false,
        } } },
    } } };
    write(builder, settings);
    const assets = path.join(copy, 'assets');
    const source = path.join(assets, 'resources');
    const template = read(source + '.meta');
    const groups = new Map();
    const index = {};
    let converted = 0, saved = 0;
    for (const rel of [...files(source)]) {
        if (rel.endsWith('.meta') || rel === '.DS_Store') continue;
        const key = rel.slice(0, -path.extname(rel).length);
        const name = group(key);
        if (!groups.has(name)) {
            groups.set(name, []);
            write(path.join(assets, name + '.meta'), {
                ...template, uuid: name === 'resources' ? template.uuid : randomUUID(),
                userData: { isBundle: true, priority: 8, bundleName: name, bundleConfigID: 'webLazy' },
            });
        }
        if (name !== 'resources') {
            assert(!Object.hasOwn(index, key), '重复资源路径 ' + key);
            index[key] = name;
        }
        const original = path.join(source, rel);
        // Creator embeds text verbatim. Windows Git checkouts can otherwise
        // change the package digest through CRLF in the bundled font licence.
        if (rel.endsWith('.txt')) {
            const text = fs.readFileSync(original, 'utf8');
            if (text.includes('\r\n')) fs.writeFileSync(original, text.replaceAll('\r\n', '\n'));
        }
        const meta = read(original + '.meta');
        let dest = path.join(assets, name, rel);
        fs.mkdirSync(path.dirname(dest), { recursive: true });
        if (canConvert(original)) {
            const webp = dest.slice(0, -4) + '.webp';
            const result = spawnSync(encoder, ['-quiet', '-lossless', '-exact', '-m', '3', original, '-o', webp]);
            assert.equal(result.status, 0, rel + ': ' + result.stderr);
            const gain = fs.statSync(original).size - fs.statSync(webp).size;
            if (gain > 0) {
                dest = webp;
                converted++;
                saved += gain;
                meta.files = meta.files.map(ext => ext === '.png' ? '.webp' : ext);
                fs.unlinkSync(original);
                fs.unlinkSync(original + '.meta');
                write(dest + '.meta', meta);
            } else fs.unlinkSync(webp);
        }
        if (original !== dest && fs.existsSync(original)) {
            for (const ext of ['', '.meta']) fs.renameSync(original + ext, dest + ext);
        }
        groups.get(name).push({ key, uuid: meta.uuid, dest });
    }
    fs.writeFileSync(path.join(assets, 'scripts/core/BundleIndex.ts'),
        'export const bundleIndex: Record<string,string> = ' + JSON.stringify(index) + ';\n');
    console.log('WebP 无损转换', converted, '节省 MiB', mib(saved));
    return groups;
}

function prepareEntry(output) {
    // Creator 3.8.8 cancels every touch. In a cross-origin WebKit frame the
    // first native tap must finish for Web Audio to receive user activation.
    // Change only this export's touch handler. Fail closed on engine changes.
    const engine = path.join(output, 'cocos-js/cc.js');
    const code = fs.readFileSync(engine, 'utf8');
    const touch = /([\w$]+)\.preventDefault\(\),"touch-start"===/g;
    assert.equal(code.match(touch)?.length, 1, '请核对 Creator Web 触摸事件处理');
    fs.writeFileSync(engine, code.replace(touch, (match, event) =>
        '(' + event + '.type==="touchmove"||!' + event + '.target.hasAttribute("data-native-tap"))&&' + match));

    // These files are requested on every boot. Match SystemJS and Creator's
    // request modes so the browser can reuse them instead of downloading twice.
    const hints = [];
    function preload(href, as, cors) {
        assert(fs.existsSync(path.join(output, href)), href);
        hints.push('<link rel="preload" href="' + href + '" as="' + as + '"' + (cors ? ' crossorigin' : '') + '>');
    }
    for (const file of ['index.js', 'application.js', 'cocos-js/cc.js']) preload(file, 'script', false);
    for (const file of ['src/settings.json', 'src/effect.bin']) preload(file, 'fetch', true);
    for (const name of ['internal', 'resources', 'main']) {
        preload('assets/' + name + '/index.js', 'script', true);
        preload('assets/' + name + '/config.json', 'fetch', true);
    }
    const page = path.join(output, 'index.html');
    const html = fs.readFileSync(page, 'utf8')
        .replace(',minimal-ui=true', '')
        .replace(/<title>.*?<\/title>/, '<title>Cozy Cat Tidy</title>')
        .replace('</head>', hints.join('\n') + '\n</head>');
    assert(html.includes(hints[0]) && !/localhost|127\.0\.0\.1|sessionStorage|preview_ui/.test(html));
    fs.writeFileSync(page, html);
}

function exportPackage(output, work, groups) {
    const settings = path.join(output, 'src/settings.json');
    const cfg = read(settings);
    assert.equal(cfg.engine.platform, 'web-mobile');
    assert.equal(cfg.engine.debug, false);
    assert(!cfg.assets.server && !cfg.assets.remoteBundles.length && !cfg.assets.subpackages.length);
    assert.deepEqual(cfg.assets.preloadBundles.map(b => b.bundle).sort(), ['main', 'resources']);
    assert.deepEqual([...cfg.assets.projectBundles].sort(), ['main', 'internal', ...groups.keys()].sort());
    let count = 0;
    for (const [name, entries] of groups) {
        const dir = path.join(output, 'assets', name);
        const config = read(path.join(dir, 'config.json'));
        assert.equal(config.name, name);
        assert.deepEqual(config.deps, []);
        assert.equal(Object.keys(config.packs).length, 1, name + ' 未合并导入数据');
        const keys = new Set(Object.values(config.paths).map(p => p[0]));
        const native = new Map();
        for (const f of files(path.join(dir, 'native'))) {
            native.set(f.endsWith('.ttf') ? path.basename(path.dirname(f)) : path.parse(f).name, f);
        }
        for (const { key, uuid, dest } of entries) {
            assert(keys.has(key), name + ': ' + key);
            if (key.startsWith('textures/')) assert(keys.has(key + '/spriteFrame'), key);
            if (dest.endsWith('.txt')) continue;
            const file = native.get(uuid);
            assert(file && path.extname(file) === path.extname(dest), dest);
            assert(fs.readFileSync(path.join(dir, 'native', file)).equals(fs.readFileSync(dest)), dest);
            count++;
        }
    }
    // Keep Creator branding, but don't hold the first scene for two seconds.
    cfg.splashScreen.totalTime = 400;
    write(settings, cfg);
    prepareEntry(output);
    // Match the site's packageIndex traversal and digest. Keep metadata outside the served directory.
    let bytes = 0;
    const entries = [...files(output)].map(f => {
        assert(f.split('/').every(s => /^[a-zA-Z0-9_-][a-zA-Z0-9.@_-]*$/.test(s)), f);
        assert(f === 'index.html' || /\.(js|css|json|bin|wasm|png|jpe?g|webp|mp3|wav|ttf)$/.test(f), f);
        const data = fs.readFileSync(path.join(output, f));
        bytes += data.length;
        return [f, hash(data)];
    });
    const sha256 = hash(JSON.stringify(entries));
    const slug = 'cozy-cat', version = sha256.slice(0, 12);
    const target = path.join(work, 'game-assets', slug, version);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.renameSync(output, target);
    console.log('BuzzoGame 已校验原资源', count, '文件', entries.length, 'MiB', mib(bytes));
    console.log(JSON.stringify({ slug, version, sha256 }));
    console.log('本地独立版本目录', target);
}

module.exports = { prepare, exportPackage };
