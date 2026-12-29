// node tools/build_wechat.cjs [--web | --devtools]
// --devtools: isolated loopback test project. Select 测试号 on import.
// Set WECHAT_ASSET_SERVER to a versioned HTTPS directory containing remote/.
// Without it the build is for local verification only. Nothing is uploaded.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
const source = path.join(root, 'CozyCatTidy');
const mac = process.platform === 'darwin';
const creator = process.env.COCOS_CREATOR || (mac
    ? '/Applications/Cocos/Creator/3.8.8/CocosCreator.app/Contents/MacOS/CocosCreator'
    : 'C:/ProgramData/cocos/editors/Creator/3.8.8/CocosCreator.exe');
const ts = process.env.TYPESCRIPT_PATH || path.resolve(path.dirname(creator),
    mac ? '../Resources' : 'resources', 'app.asar.unpacked/node_modules/typescript');
const read = p => JSON.parse(fs.readFileSync(p, 'utf8'));
const write = (p, value) => fs.writeFileSync(p, JSON.stringify(value, null, 2));
const mib = bytes => (bytes / 1048576).toFixed(3);
function* files(dir) {
    for (const f of fs.readdirSync(dir, {withFileTypes:true})) {
        const p = path.join(dir, f.name);
        if (f.isDirectory()) yield* files(p);
        else if (f.isFile()) yield p;
    }
}
function size(dir) {
    let total = 0;
    for (const f of files(dir)) total += fs.statSync(f).size;
    return total;
}

// First shop, the opening music and the first shelf are independently loadable.
const webBuild = process.argv.includes('--web');
const local = new Set(['shopArt', 'shopMusic', 'firstShelf', 'playSounds', 'shopSounds', 'tidyMusic']);
if (webBuild) {
    for (const name of ['touchSounds','ambience','rushMusic','napMusic','nightMusic','arrivalMusic']) local.add(name);
}
function group(key) {
    if (key.startsWith('audio/')) {
        const clip = key.slice(6);
        const music = {bgm_cozy:'shopMusic', bgm_rush:'rushMusic', scene_home:'arrivalMusic',
            scene_stars:'nightMusic', scene_nap:'napMusic', scene_tidy:'tidyMusic'};
        if (music[clip]) return music[clip];
        if (clip === 'sfx_btn') return 'resources';
        if (/^(cat_|amb_room$|room_bell$|sfx_(meow|purr|paper)$)/.test(clip)) return 'shopSounds';
        if (/^(room|amb)_/.test(clip)) return 'ambience';
        if (!webBuild) {
            if (clip.startsWith('box_')) return 'boxSounds';
            if (clip.startsWith('tray_')) return 'traySounds';
            if (clip.startsWith('asmr_') || /^sfx_(water|bubble|dryer|harvest|hammer|tape)$/.test(clip)) return 'asmrSounds';
        }
        return clip.startsWith('asmr_') ? 'touchSounds' : 'playSounds';
    }
    if (!key.startsWith('textures/')) return 'resources';
    const [, dir, name] = key.split('/');
    if (dir === 'shopHome') {
        if (['room','boards','plaster','pill','sign','gear'].includes(name)) return 'resources';
        if (/^(cat|chair|counter|fish|flag|garden|gem|map|mission|play|yarn|orangeHi|orangeSit)$/.test(name)) return 'shopArt';
        return 'shopDetails';
    }
    if (/^textures\/(a2\/glint|asmr\/build_dust|a5\/(cedar|goods_gift_box)|a3\/cat_orange_step_[ab]|cats\/cat_orange(_happy)?|furniture\/furn_rug_s0)$/.test(key)) return 'shopArt';
    if (/^textures\/(a2\/(cubby|store)|a5\/((goods|prop)_\w+)|ui\/cat_paw_overlay)$/.test(key)) return 'firstShelf';
    if (dir === 'furniture') return 'furniture' + (key.match(/_s([0-2])$/)?.[1] || 'Other');
    if (dir === 'a6' && key.split('/').length > 3) return 'room_' + name;
    if (['a3','cats','a7'].includes(dir)) return 'residents';
    if (['a4','shop','walldecor'].includes(dir)) return 'manor';
    if (dir === 'a5' && !/^(goods_|prop_)/.test(name)) return 'activities';
    if (['a2','a5','a6','items','asmr'].includes(dir)) return 'games';
    return 'collection';
}

function stage(copy) {
    for (const file of ['assets','settings','package.json','tsconfig.json']) {
        fs.cpSync(path.join(source,file), path.join(copy,file), { recursive: true });
    }
    if (mac) {
        const name = 'cozy-mac-build-exit';
        const dir = path.join(copy, 'extensions', name);
        fs.mkdirSync(dir, { recursive: true });
        write(path.join(dir,'package.json'), {name, version:'1.0.0', package_version:2, main:'./main.js', contributions:{}});
        fs.copyFileSync(path.join(__dirname,'creator_mac_exit.cjs'), path.join(dir,'main.js'));
    }
    const builder = path.join(copy,'settings/v2/packages/builder.json');
    const settings = read(builder);
    const custom = {};
    for (const id of ['cozyLocal','cozyRemote']) {
        const isRemote = id === 'cozyRemote';
        const web = {compressionType:'merge_all_json', isRemote};
        const wx = {compressionType:isRemote ? 'merge_all_json' : 'subpackage', isRemote};
        custom[id] = {displayName:id, configs:{
            miniGame:{configMode:'overwrite', overwriteSettings:{wechatgame:wx}, fallbackOptions:web},
            web:{preferredOptions:web}, native:{preferredOptions:web},
        }};
    }
    settings.bundleConfig = {custom};
    write(builder, settings);
    const assets = path.join(copy,'assets');
    const res = path.join(assets,'resources');
    const index = {};
    const groups = new Map();
    const template = read(res+'.meta');
    for (const f of files(res)) {
        if (f.endsWith('.meta')) continue;
        const rel = path.relative(res,f).split(path.sep).join('/');
        const key = rel.slice(0, -path.extname(rel).length);
        const name = group(key);
        if (!groups.has(name)) {
            groups.set(name, []);
            if (name !== 'resources') {
                write(path.join(assets,name+'.meta'), {...template, uuid:randomUUID(), userData:{
                    isBundle:true, priority:8, bundleName:name,
                    bundleConfigID:local.has(name) ? 'cozyLocal' : 'cozyRemote',
                }});
            }
        }
        groups.get(name).push({key,rel,uuid:read(f+'.meta').uuid});
        if (name === 'resources') continue;
        assert(!index[key], '重复资源路径 '+key);
        index[key] = name;
        const dest = path.join(assets,name,rel);
        fs.mkdirSync(path.dirname(dest), {recursive:true});
        for (const ext of ['', '.meta']) fs.renameSync(f+ext, dest+ext);
    }
    fs.writeFileSync(path.join(assets,'scripts/core/BundleIndex.ts'),
        'export const bundleIndex: Record<string,string> = '+JSON.stringify(index)+';\n');
    return groups;
}

function verify(out, groups, wx) {
    const cfg = read(path.join(out,'src/settings.json')).assets;
    const remote = [...groups.keys()].filter(n => n !== 'resources' && !local.has(n));
    const sorted = list => [...list].sort();
    assert.deepEqual(sorted(cfg.preloadBundles.map(x=>x.bundle)), ['main','resources']);
    assert.deepEqual(sorted(cfg.remoteBundles), sorted(remote));
    assert.deepEqual(sorted(cfg.projectBundles), sorted(['internal','main',...groups.keys()]));
    if (wx) {
        const game = read(path.join(out,'game.json'));
        assert.deepEqual(sorted(cfg.subpackages),sorted(local));
        assert.deepEqual(sorted(game.subpackages.map(p=>p.root)),sorted([...local].map(n=>'subpackages/'+n+'/')));
    }
    let count = 0;
    for (const [name,entries] of groups) {
        const sub = wx && local.has(name);
        const dir = path.join(out, sub ? 'subpackages' : remote.includes(name) ? 'remote' : 'assets', name);
        const config = read(path.join(dir,'config.json'));
        const keys = new Set(Object.values(config.paths).map(x=>x[0]));
        assert.equal(config.name,name);
        assert.deepEqual(config.deps,[]);
        if (sub) assert(fs.existsSync(path.join(dir,'game.js')));
        if (wx && remote.includes(name)) assert(fs.existsSync(path.join(out,'src/bundle-scripts',name,'index.js')));
        const native = new Map([...files(path.join(dir,'native'))].map(f=>[
            f.endsWith('.ttf') ? path.basename(path.dirname(f)) : path.parse(f).name, f]));
        for (const {key,rel,uuid} of entries) {
            assert(keys.has(key),name+' 缺少 '+key);
            if (key.startsWith('textures/')) assert(keys.has(key+'/spriteFrame'),key);
            if (rel.endsWith('.txt')) continue;
            assert(native.has(uuid),rel);
            assert(fs.readFileSync(native.get(uuid)).equals(fs.readFileSync(path.join(source,'assets/resources',rel))),rel);
            count++;
        }
        assert.equal(native.size,entries.filter(e=>!e.rel.endsWith('.txt')).length);
        if (sub) {
            console.log('分包',name,mib(size(dir)));
            assert(size(dir)<4*1048576, name+' 超出分包预算');
        }
    }
    console.log('已验证原文件',count,'远程组',remote.length);
    if (!wx) return;
    // The resource server directory must never be imported as part of the game.
    const external = path.resolve(out,'../../../remote');
    fs.renameSync(path.join(out,'remote'),external);
    const sub = size(path.join(out,'subpackages')), installed = size(out);
    console.log('MiB 主包',mib(installed-sub),'分包',mib(sub),'本地合计',mib(installed),'远程',mib(size(external)));
    assert(installed-sub<4*1048576 && installed<20*1048576, '超出本项目微信包体预算');
    console.log('资源目录',external);
}

// Creator 3.8.8 calls mkdirSync even for a cached bundle. The WeChat
// simulator rejects an existing directory. Keep the original path for
// missing folders, files in place of folders and all real I/O failures.
function reuseBundleFolders(cc) {
    const cache = cc.assetManager.cacheManager;
    if (!cache || typeof cache.makeBundleFolder !== 'function') return;
    const make = cache.makeBundleFolder;
    const fs = wx.getFileSystemManager();
    cache.makeBundleFolder = function(name) {
        try {
            if (fs.statSync(this.cacheDir + '/' + name).isDirectory()) return;
        } catch { /* Not cached yet. */ }
        return make.call(this, name);
    };
}

function prepareWechat(out, devtools) {
    const entry = path.join(out, 'game.js');
    const js = fs.readFileSync(entry, 'utf8');
    const adapter = "require('./engine-adapter');";
    assert.equal(js.split(adapter).length, 2, '请核对微信适配器初始化位置');
    fs.writeFileSync(entry, js.replace(adapter, () => adapter + '\n        (' + reuseBundleFolders + ')(cc);'));
    if (!devtools) return;
    const project = path.join(out, 'project.config.json');
    const config = read(project);
    // The current IDE rejects touristappid. Never bake a user's test ID into source.
    config.appid = '';
    write(project, config);
    write(path.join(out, 'project.private.config.json'), { setting: { urlCheck: false } });
    console.log('仅供本机开发者工具测试，导入时选择测试号。请勿上传此目录。');
}

function build(web) {
    const devtools = process.argv.includes('--devtools');
    assert(!(web && devtools), '--devtools 仅用于微信小游戏');
    const target = web ? 'web-mobile' : 'wechatgame';
    const base = path.join(source,'build');
    fs.mkdirSync(base,{recursive:true});
    const work = fs.mkdtempSync(path.join(base,web?'split-web-':'split-wx-'));
    const copy = path.join(work,'CozyCatTidy');
    console.log('隔离构建',work);
    const groups = stage(copy);
    const options = read(path.join(source,'build-config-web.json'));
    if (web) options.server = './';
    else {
        const server = process.env.WECHAT_ASSET_SERVER || 'http://127.0.0.1:18672/';
        const url = new URL(server);
        if (devtools) assert(url.hostname === '127.0.0.1', '本机调试配置仅限回环地址');
        assert((url.protocol==='https:' || url.hostname==='127.0.0.1' && url.protocol==='http:')
            && !url.username && !url.password && !url.search && !url.hash, '请使用无凭据的 HTTPS 资源目录');
        if (url.hostname==='127.0.0.1') console.log('仅限本地验证，尚未配置线上资源地址');
        Object.assign(options,{platform:target,outputName:target,server:url.href.replace(/\/?$/,'/'),
            moveRemoteBundleScript:true,packages:{wechatgame:{appid:'touristappid',orientation:'portrait'}}});
    }
    const file = path.join(copy,'build-config-'+target+'.json');
    write(file,options);
    const log = path.join(work,'creator.log'), fd = fs.openSync(log,'w');
    const result = spawnSync(creator,['--project',copy,'--build','configPath='+file],
        {cwd:root,stdio:['ignore',fd,fd]});
    fs.closeSync(fd);
    if (result.error) throw result.error;
    const text = fs.readFileSync(log,'utf8');
    assert([0,36].includes(result.status) && text.includes('build Task ('+target+') Finished')
        && !/Invalid Bundle config ID| - error:|:ERROR:(mach_port_rendezvous|shared_memory_switch)/i.test(text),log);
    const scenes = read(path.join(copy,'build',target,'assets/main/config.json')).scenes;
    assert(Object.hasOwn(scenes, options.scenes[0].url),
        'Creator 没有导入启动场景，检查 '+log);
    const check = spawnSync(process.execPath,[path.join(ts,'bin/tsc'),'-p',copy,'--noEmit','--skipLibCheck','--lib','es2020,dom'],{stdio:'inherit'});
    assert.equal(check.status,0,'TypeScript 检查失败');
    const out = path.join(copy,'build',target);
    require('./check_built_save.cjs')(out);
    if (!web) prepareWechat(out, devtools);
    verify(out,groups,!web);
    console.log('完成',out);
}
build(webBuild);
