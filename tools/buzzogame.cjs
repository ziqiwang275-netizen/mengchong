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
const root = path.resolve(__dirname, '..');
const project = path.join(root, 'CozyCatTidy');
const repository = 'ziqiwang275-netizen/mengchong';
const branch = 'release/buzzogame';
const slug = 'cozy-cat';
const websiteVersion = '0.1.0';
const saveKey = 'cozy_cat_tidy_save_v3';
const webpArgs = ['-quiet', '-lossless', '-exact', '-m', '3'];
const assetName = /^[a-zA-Z0-9_-][a-zA-Z0-9.@_-]*$/;
// Mirror the receiver's portable() check, including on non-Windows builders.
const portable = name => !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\.|$)/i.test(name) && !name.endsWith('.');

function* files(root, prefix = '', runtime = false) {
    assert(fs.lstatSync(path.join(root, prefix)).isDirectory(), '拒绝目录链接 ' + prefix);
    const names = new Set();
    for (const name of fs.readdirSync(path.join(root, prefix)).sort()) {
        const rel = prefix + name;
        const entry = fs.lstatSync(path.join(root, rel));
        if (name === '.DS_Store' && entry.isFile()) continue;
        assert(!names.has(name.toLowerCase()), '大小写冲突 ' + rel);
        names.add(name.toLowerCase());
        if (runtime) assert(assetName.test(name) && portable(name), '非法路径 ' + rel);
        if (entry.isDirectory()) yield* files(root, rel + '/', runtime);
        else {
            assert(entry.isFile() && entry.nlink === 1, '拒绝链接或特殊文件 ' + rel);
            yield rel;
        }
    }
}

function git(...args) {
    const result = spawnSync('git', ['--no-optional-locks', ...args], { cwd: root, encoding: 'utf8' });
    if (result.status !== 0) throw Error('无法核实 Git 来源 ' + args[0]);
    return result.stdout.trim();
}

function inputDigest(dir) {
    const list = [];
    for (const item of ['assets', 'settings', 'package.json', 'tsconfig.json', 'build-config-web.json']) {
        const file = path.join(dir, item);
        if (fs.lstatSync(file).isDirectory()) {
            for (const f of files(file)) list.push([item + '/' + f, hash(fs.readFileSync(path.join(file, f)))]);
        } else {
            assert(fs.lstatSync(file).isFile(), item);
            list.push([item, hash(fs.readFileSync(file))]);
        }
    }
    return hash(JSON.stringify(list));
}

function provenance() {
    assert.equal(fs.realpathSync(git('rev-parse', '--show-toplevel')), fs.realpathSync(root));
    assert.equal(git('branch', '--show-current'), branch, '请在网站分支构建');
    const remote = git('remote', 'get-url', 'origin').replace(/\.git$/, '');
    assert(['https://github.com/', 'git@github.com:', 'ssh://git@github.com/']
        .some(base => remote === base + repository), '请核对猫咪仓库 origin');
    const commit = git('rev-parse', 'HEAD');
    assert.match(commit, /^[0-9a-f]{40}$/);
    // Ignored files inside the copied inputs must not silently enter a clean release.
    const ignored = git('ls-files', '--others', '--ignored', '--exclude-standard', '-z', '--',
        'CozyCatTidy/assets', 'CozyCatTidy/settings', 'tools').split('\0');
    const unchecked = git('ls-files', '-v', '-z', '--', 'CozyCatTidy', 'tools').split('\0')
        .some(entry => entry && !entry.startsWith('H '));
    const dirty = unchecked || !!git('status', '--porcelain', '-uall') || ignored.some(f => f && !f.endsWith('/.DS_Store'));
    const tools = [...files(__dirname)].filter(f => /\.(cjs|py)$/.test(f))
        .map(f => [f, hash(fs.readFileSync(path.join(__dirname, f)))]);
    return { commit, dirty, inputs: inputDigest(project), tools: hash(JSON.stringify(tools)) };
}

function inspectSource(creator) {
    const source = provenance();
    const pkg = read(path.join(project, 'package.json'));
    const options = read(path.join(project, 'build-config-web.json'));
    assert.equal(pkg.creator.version, '3.8.8');
    assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
    assert.equal(options.platform, 'web-mobile');
    assert.equal(options.outputName, 'web-mobile');
    assert.equal(options.buildPath, 'project://build');
    const web = options.packages['web-mobile'];
    assert.equal(web.orientation, 'portrait');
    for (const flag of [options.debug, options.sourceMaps, web.embedWebDebugger]) assert.equal(flag, false);
    const encoder = process.env.CWEBP_PATH || path.resolve(path.dirname(creator),
        process.platform === 'darwin' ? '../Resources/tools/libwebp_darwin/bin/cwebp' : 'resources/tools/libwebp_win32/bin/cwebp.exe');
    const check = spawnSync(encoder, ['-version'], { encoding: 'utf8', windowsHide: true });
    const webpVersion = check.stdout?.split(/\r?\n/)[0].trim();
    assert(check.status === 0 && webpVersion === '1.4.0', '网站构建需设置 CWEBP_PATH 指向 cwebp 1.4.0');
    console.log(source.dirty ? '本地未提交候选，commit 仅为基线，不可发布' : '干净来源', source.commit, 'cwebp', webpVersion);
    return { source, encoder, webpVersion, gameVersion: websiteVersion };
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

// Web build copy only. Preserve exact alpha, dimensions and fully transparent RGB.
async function webPixels(png) {
    const sharp = require('sharp')
    assert.equal(sharp.versions.sharp, '0.34.5')
    const { data, info: { width, height } } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject:true })
    const pixels = Buffer.from(data)
    for (let i=0; i<data.length; i+=4) {
        if (!data[i+3]) continue
        for (let j=i; j<i+3; j++) pixels[j] = Math.min(255, (data[j]+2) & ~3)
    }
    const encoded = await sharp(pixels, {raw:{width,height,channels:4}}).png().toBuffer()
    async function check(file) {
        const out = await sharp(file).ensureAlpha().raw().toBuffer({resolveWithObject:true})
        assert.equal(out.info.width,width)
        assert.equal(out.info.height,height)
        assert(out.data.equals(pixels),'Unexpected encoder pixel changes')
        let error=0, count=0
        for (let i=0; i<data.length; i+=4) {
            assert.equal(out.data[i+3],data[i+3])
            if (!data[i+3]) continue
            for (let j=i; j<i+3; j++) {
                const diff = Math.abs(out.data[j]-data[j])
                assert(diff<=2)
                error += diff*diff
                count++
            }
        }
        const psnr = 10*Math.log10(255*255*count/error)
        assert(psnr>=46,'RGB quality check failed')
        console.log('Web RGB',path.basename(png),width,height,'PSNR',psnr.toFixed(2))
    }
    return { encoded, check }
}

async function prepare(copy, { source: origin, encoder }) {
    const build = fs.realpathSync(path.resolve(__dirname, '../CozyCatTidy/build'));
    assert.match(path.relative(build, fs.realpathSync(copy)).split(path.sep).join('/'),
        /^buzzogame-[\w-]+\/CozyCatTidy$/, '只能处理隔离构建副本');
    assert.equal(inputDigest(copy), origin.inputs, '构建副本与来源不一致');
    // The original package.json is also a WeChat build input.
    const manifest = path.join(copy, 'package.json');
    write(manifest, { ...read(manifest), version: websiteVersion });
    assert.equal(read(manifest).version, websiteVersion);
    // Keep the first shop pose stable behind the platform cover. The original
    // loader and retry timers still tick, and all visible art must be ready.
    const app = path.join(copy, 'assets/scripts/GameApp.ts');
    const appCode = fs.readFileSync(app, 'utf8');
    const update = 'this.homeView.update(dt, !!this.popupRoot?.children.length);';
    assert.equal(appCode.split(update).length, 2, '请核对首屏更新路径');
    fs.writeFileSync(app, appCode.replace(update,
        'this.homeView.update(this.site && !this.site.ready ? 0 : dt, !!this.popupRoot?.children.length);'));
    // Only this disposable Web project rejects opaque/future saves. Reuse the
    // existing readBlocked error path, including its player-facing warning.
    const save = path.join(copy, 'assets/scripts/core/SaveManager.ts');
    const code = fs.readFileSync(save, 'utf8');
    const empty = "if (raw == null || raw === '') return this.createDefault();";
    const marker = 'const def = this.createDefault();';
    assert.equal(code.split(empty).length, 2, '请核对存档初始化');
    assert.equal(code.split(marker).length, 2, '请核对旧档兼容逻辑');
    fs.writeFileSync(save, code.replace(empty, 'if (raw == null) return this.createDefault();')
        .replace(marker, marker + '\n            if (!Object.keys(def).some(key => Object.prototype.hasOwnProperty.call(parsed, key))) throw Error("Unknown save");'));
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
            assert(!fs.existsSync(webp), '同名 WebP 已存在 ' + rel);
            const opening = /^textures\/(shopHome\/(counter|play|mission|orangeSit|orangeHi|orangeLook|sign)|cats\/cat_orange|furniture\/furn_rug_s0|a5\/cedar)$/.test(key);
            const rgb = opening ? await webPixels(original) : null;
            const input = rgb ? webp + '.input.png' : original;
            if (rgb) fs.writeFileSync(input, rgb.encoded, {flag:'wx'});
            const result = spawnSync(encoder, [...webpArgs, input, '-o', webp], { windowsHide:true });
            if (rgb) fs.unlinkSync(input);
            assert.equal(result.status, 0, rel + ': ' + result.stderr);
            if (rgb) await rgb.check(webp);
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
    console.log('WebP 转换（含首屏 RGB 量化）', converted, '节省 MiB', mib(saved));
    return groups;
}

function prepareEntry(output, groups) {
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
    // Fetch the parser-blocking loader and engine before the shop images.
    for (const file of ['src/polyfills.bundle.js', 'src/system.bundle.js', 'cocos-js/cc.js']) {
        assert(fs.existsSync(path.join(output, file)));
        hints.push('<link rel="preload" href="' + file + '" as="script" fetchpriority="high">');
    }
    for (const file of ['index.js', 'application.js', 'src/chunks/bundle.js']) preload(file, 'script', false);
    for (const file of ['src/import-map.json', 'src/settings.json', 'src/effect.bin']) preload(file, 'fetch', true);
    for (const name of ['internal', 'resources', 'main']) {
        preload('assets/' + name + '/index.js', 'script', true);
        preload('assets/' + name + '/config.json', 'fetch', true);
    }
    // Let the browser fetch the shared shop art during engine initialization
    // and splash. No game session, sounds or future levels are prefetched.
    for (const item of groups.get('resources')) {
        if (!/^textures\/shopHome\/(room|counter|play|mission|pill|boards|orangeSit)$/.test(item.key)) continue;
        const {uuid, dest} = item;
        preload('assets/resources/native/' + uuid.slice(0, 2) + '/' + uuid + path.extname(dest), 'image', true);
    }
    const page = path.join(output, 'index.html');
    const html = fs.readFileSync(page, 'utf8')
        .replace(',minimal-ui=true', '')
        .replace(/<title>.*?<\/title>/, '<title>Cozy Cat Tidy</title>')
        .replace('</head>', hints.join('\n') + '\n</head>');
    assert(html.includes(hints[0]) && !/localhost|127\.0\.0\.1|sessionStorage|preview_ui/.test(html));
    fs.writeFileSync(page, html);
}

function packageIndex(output) {
    const entries = [];
    let totalBytes = 0;
    for (const f of files(output, '', true)) {
        assert(f === 'index.html' || /\.(js|mjs|css|json|bin|wasm|png|jpe?g|webp|gif|mp3|wav|ogg|ttf|woff2?)$/.test(f), f);
        assert(!/(^|\/)(release|files|package|project\.config|project\.private\.config|save)\.json$/i.test(f), f);
        const data = fs.readFileSync(path.join(output, f));
        entries.push({ path: f, bytes: data.length, sha256: hash(data) });
        totalBytes += data.length;
    }
    assert(entries.some(f => f.path === 'index.html' && f.bytes), '缺少 index.html');
    const sha256 = hash(JSON.stringify(entries.map(f => [f.path, f.sha256])));
    return { entries, sha256, version: sha256.slice(0, 12), totalBytes };
}

function checkBuild(output, log) {
    const text = fs.readFileSync(log, 'utf8');
    assert(/Build with Cocos Creator 3\.8\.8\b/.test(text) && !/ - error:|build Task \(web-mobile\) Failed/i.test(text),
        '请检查 Creator 版本及构建日志');
    // Check links before reading, executing or postprocessing any generated code.
    const paths = new Set(files(output, '', true));
    const entry = fs.readFileSync(path.join(output, 'index.html'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
    assert(entry.includes('GameCanvas') && entry.includes("System.import('./index.js')") && !/vconsole/i.test(entry));
    for (const [, src] of entry.matchAll(/\b(?:src|href)=["']([^"']+)["']/g)) {
        assert(paths.has(src.replace(/^\.\//, '')), '缺少本地入口资源 ' + src);
    }
    for (const f of paths) {
        assert(!f.endsWith('.map'), f);
        if (!/\.(m?js|json|css|html)$/.test(f)) continue;
        const code = fs.readFileSync(path.join(output, f), 'utf8');
        assert(!/cat-assets\.buzzogame\.com|sourceMappingURL=|wx[a-f0-9]{16}\b/i.test(code), f);
    }
    const main = fs.readFileSync(path.join(output, 'assets/main/index.js'), 'utf8');
    for (const key of [saveKey, 'https://cozy-cat.buzzogame.com', 'https://preview-cozy-cat.buzzogame.com',
        'BRIDGE_READY', 'GAME_READY', 'FIRST_INTERACTION', 'GAME_START', 'GAME_END', 'GAME_PAUSED', 'GAME_RESUMED',
        'INIT', 'PAUSE', 'RESUME', 'SET_MUTED', 'RESIZE', 'DESTROY', 'SET_ACTIVITY', 'PLAYER_POINTER', 'ACK', 'NACK']) {
        assert(main.includes(key), '网站运行包缺少 ' + key);
    }
}

function exportPackage(output, work, groups, build) {
    const settings = path.join(output, 'src/settings.json');
    const cfg = read(settings);
    assert.equal(cfg.CocosEngine, '3.8.8');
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
            const id = f.endsWith('.ttf') ? path.basename(path.dirname(f)) : path.parse(f).name;
            assert(!native.has(id), '原资源 UUID 冲突 ' + f);
            native.set(id, f);
        }
        for (const { key, uuid, dest } of entries) {
            assert(keys.has(key), name + ': ' + key);
            if (key.startsWith('textures/')) assert(keys.has(key + '/spriteFrame'), key);
            if (dest.endsWith('.txt')) continue;
            const file = native.get(uuid);
            assert(file && path.extname(file) === path.extname(dest), dest);
            assert(fs.readFileSync(path.join(dir, 'native', file)).equals(fs.readFileSync(dest)), dest);
            native.delete(uuid);
            count++;
        }
        assert.equal(native.size, 0, name + ' 有未登记原资源');
    }
    // Keep Creator branding, but don't hold the first scene for two seconds.
    cfg.splashScreen.totalTime = 400;
    write(settings, cfg);
    prepareEntry(output, groups);
    // Match the site's packageIndex traversal and digest. Keep metadata outside the served directory.
    const { entries, sha256, version, totalBytes } = packageIndex(output);
    const { source, webpVersion } = build;
    const gameVersion = read(path.join(work, 'CozyCatTidy', 'package.json')).version;
    assert.equal(gameVersion, websiteVersion, '网站工程版本在构建期间发生变化');
    assert.deepEqual(provenance(), source, '构建过程中来源改变，请重新构建');
    const release = {
        schemaVersion: 1, slug, repository, branch, commit: source.commit, gameVersion,
        creatorVersion: cfg.CocosEngine, nodeVersion: process.versions.node, webpVersion, webpArgs,
        platform: cfg.engine.platform, entryPath: 'index.html', bridgeVersion: '1.0', saveKey,
        sha256, version, fileCount: entries.length, totalBytes,
    };
    // No version is shared between build jobs. Publish the three siblings together
    // only after verifying the staged bytes. Never rename over an existing release.
    const target = path.join(work, source.dirty ? 'LOCAL-UNCOMMITTED' : 'delivery');
    assert(!fs.existsSync(target), '交付目录已存在，拒绝覆盖');
    const staging = fs.mkdtempSync(path.join(work, '.staging-'));
    const dir = path.join(staging, 'game-assets', slug, version);
    fs.mkdirSync(path.dirname(dir), { recursive: true });
    fs.renameSync(output, dir);
    write(path.join(staging, 'files.json'), entries);
    write(path.join(staging, 'release.json'), release);
    assert.deepEqual(read(path.join(staging, 'release.json')), release);
    assert.deepEqual(packageIndex(dir), { entries: read(path.join(staging, 'files.json')), sha256, version, totalBytes });
    fs.renameSync(staging, target);
    console.log('BuzzoGame 已校验原资源', count, '文件', entries.length, 'MiB', mib(totalBytes));
    console.log(JSON.stringify({ slug, version, sha256, totalBytes }));
    console.log(source.dirty ? '本地未提交候选（禁止发布，commit 仅为基线）' : '交付目录', target);
}

module.exports = { inspectSource, prepare, checkBuild, exportPackage, packageIndex };
