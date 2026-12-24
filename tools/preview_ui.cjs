// Local review only. The Cocos Web build and the player's save are left intact.
const fs = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const ts = require(process.env.TYPESCRIPT_PATH || (process.platform === 'darwin'
    ? '/Applications/Cocos/Creator/3.8.8/CocosCreator.app/Contents/Resources/app.asar.unpacked/node_modules/typescript'
    : 'C:/ProgramData/cocos/editors/Creator/3.8.8/resources/app.asar.unpacked/node_modules/typescript'));

const project = path.resolve(__dirname, '../CozyCatTidy');
const root = path.resolve(process.argv[2] || path.join(project, 'build/web-mobile'));
const port = Number(process.argv[3] || 18664);
const index = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
if (!/<head>/i.test(index)) throw Error('请先构建 Web Mobile，并核对 index.html');
const cfg = {};
const source = fs.readFileSync(path.join(project, 'assets/scripts/core/GameConfig.ts'), 'utf8');
new Function('exports', ts.transpile(source, {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020,
}))(cfg);

const ids = items => items.map(item => item.id);
const initial = {
    completedLevels: ids(cfg.LEVELS), maxUnlockedLevel: 60, ownedFurniture: ids(cfg.FURNITURE_LIST),
    unlockedCats: ids(cfg.CATS), ownedHats: ids(cfg.CAT_HATS), fish: 3800, firstRugGuideSkipped: true,
    firstPartySeen: true, viewedZoneStories: ids(cfg.MANOR_ZONES),
};
const cases = [
    [1, '货架分拣'], [6, '甜品出餐'], [4, '空间装箱'], [7, '猫咪洗护'], [11, '深度清洁'],
    [3, '拆箱组装'], [21, '樱花温泉'], [25, '花房种植'], [15, '手作蛋糕'], [14, '营业祝福'],
    [61, '无限货架'],
];

// Inject only into the served iframe, before Creator initializes sys.localStorage.
function seed(initial) {
    const options = new URLSearchParams(location.search);
    const style = Number(options.get('style'));
    const audio = Number(options.get('audio'));
    const key = 'cozy_cat_tidy_save_v3';
    Object.defineProperty(window, 'localStorage', { value: sessionStorage });
    const state = JSON.parse(sessionStorage.getItem(key)) || initial;
    const level = Number(options.get('level')) || 1;
    if (state === initial || sessionStorage.getItem('reviewLevel') !== String(level)) {
        state.currentLevel = state.maxUnlockedLevel = level;
        state.completedLevels = initial.completedLevels.filter(id => id < level);
        sessionStorage.setItem('reviewLevel', String(level));
    }
    Object.assign(state, {
        asmrPureMode: audio === 1, bgmEnabled: audio === 0 || audio === 3,
        sfxEnabled: audio < 3, lastOnlineTimestamp: Date.now(),
    });
    if (state === initial || sessionStorage.getItem('reviewStyle') !== String(style)) {
        state.furnitureStyleIndex = Object.fromEntries(initial.ownedFurniture.map(id => [id, style]));
        state.catEquippedHat = style ? Object.fromEntries(initial.unlockedCats.map((id, i) =>
            [id, initial.ownedHats[(i + style - 1) % initial.ownedHats.length]])) : {};
        sessionStorage.setItem('reviewStyle', style);
    }
    sessionStorage.setItem(key, JSON.stringify(state));
}
const game = index.replace(/<head>/i, () =>
    '<head><script>(' + seed + ')(' + JSON.stringify(initial) + ')</script>');

const shell = `<!doctype html><html lang="zh-CN"><meta charset=utf-8><title>猫咪整理屋 · UI 全局验收</title>
<style>*{box-sizing:border-box}
body{margin:0;background:#f6ecdc;color:#573a30;font:14px system-ui;display:flex;align-items:center;justify-content:center;min-height:100vh;gap:24px}
aside{width:220px;display:grid;gap:4px;padding:8px 0}
strong{font-size:21px}
button,select{background:#fffbf3;color:inherit;border:0;border-radius:9px;text-align:left;padding:0 12px;font:inherit;height:clamp(25px,4vh,38px);cursor:pointer}
button:hover{background:#f6d7bd}
.on{background:#904737!important;color:white}
main{overflow:hidden;border-radius:16px;box-shadow:0 10px 40px #60331626}
iframe{border:0;transform-origin:top left}
small{line-height:1.7;color:#825c45}
#reset{justify-content:center;background:#ead8bf}
button{display:flex;align-items:center;height:clamp(29px,3.9vh,40px);gap:9px}
button b{font-size:13px;opacity:.74}
select{width:100%}
h4{margin:6px 0;color:#855d45;font-weight:500;font-size:13px}
body{min-width:470px}
</style>
<aside><small>猫咪整理屋　/　UI</small><strong>全局验收</strong>
<select aria-label="预览尺寸"><option>393 × 852</option><option>360 × 640</option></select>
<h4>切换选项会返回首页</h4>
<select aria-label="造型"><option>奶油原木 · 原装</option><option>甜心公主 · 戴头饰</option><option>森系星夜 · 换头饰</option></select>
<select aria-label="声音"><option>音乐、环境与拟音</option><option>纯 ASMR · 只听拟音</option><option>仅环境与拟音</option><option>仅音乐</option><option>静音</option></select>
<h4>选关后在游戏里点「开始营业」</h4>
${cases.map(([level, name]) => '<button data-level="' + level + '"><b>' +
    String(level).padStart(2, '0') + '</b>' + name + '</button>').join('\n')}
<button id="reset">重置验收存档</button>
<small>轻点画面开启声音 · 独立临时档<br>在游戏内切换房间和查看弹窗</small></aside><main></main>
<script>
const stage = document.querySelector('main');
const [size, style, sound] = document.querySelectorAll('select');
const buttons = document.querySelectorAll('[data-level]');
let frame, level = '1';
function fit() {
    const [w, h] = size.selectedIndex ? [360, 640] : [393, 852];
    const scale = Math.min(1, Math.max(460, innerHeight - 16) / h, Math.max(206, innerWidth - 260) / w);
    frame.width = w;
    frame.height = h;
    stage.style.width = w * scale + 'px';
    stage.style.height = h * scale + 'px';
    frame.style.transform = 'scale(' + scale + ')';
}
function show() {
    buttons.forEach(b => b.classList.toggle('on', b.dataset.level === level));
    frame = document.createElement('iframe');
    frame.allow = 'autoplay';
    frame.title = '猫咪整理屋';
    fit();
    frame.src = '/index.html?level=' + level + '&style=' + style.selectedIndex + '&audio=' + sound.selectedIndex;
    stage.replaceChildren(frame);
}
buttons.forEach(b => b.onclick = () => { level = b.dataset.level; show(); });
document.querySelector('#reset').onclick = () => {
    sessionStorage.removeItem('cozy_cat_tidy_save_v3');
    show();
};
style.onchange = sound.onchange = show;
size.onchange = window.onresize = fit;
show();
</script></html>`;

// Compact review uses the real first launch defaults. Only the comparison
// pane gets a muted profile. Keep both stores private to their own iframe.
function isolatedProfile() {
    const en = new URLSearchParams(location.search).get('side') === 'en';
    const ram = new Map();
    if (en) {
        ram.set('cozy_cat_tidy_language', 'en');
        ram.set('cozy_cat_tidy_save_v3', JSON.stringify({
            currentLevel: 1, maxUnlockedLevel: 1, firstRugGuideSkipped: false,
            bgmEnabled: false, sfxEnabled: false, asmrPureMode: false,
        }));
    }
    Object.defineProperty(window, 'localStorage', {value: {
        getItem: k => ram.get(k) ?? null, setItem: (k, v) => ram.set(k, String(v)),
        removeItem: k => ram.delete(k), clear: () => ram.clear(),
        key: i => Array.from(ram.keys())[i] ?? null, get length() { return ram.size; },
    }});
}
const isolatedGame = index.replace(/<head>/i, () =>
    '<head><script>(' + isolatedProfile + ')()</script>');

function reviewPage(url) {
    const dual = url.searchParams.get('compare') === '1';
    const settings = url.pathname === '/settings';
    const panes = dual ? ['zh','en'] : ['zh'];
    const switching = dual ? '' : '?compare=1';
    return `<!doctype html><html lang="zh-CN"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>猫咪整理屋 · ${dual ? '中英对照' : '有声试玩'}</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#fbf3e7;color:#714b37;font:14px system-ui;min-height:100vh;display:grid;place-items:center}
main{padding:10px 0}header,section,nav{display:flex;gap:12px;justify-content:center;align-items:center}
header{flex-wrap:wrap;margin-bottom:12px}select,a{font:inherit;color:inherit;border:1px solid #dbc9b3;background:#fffaf3;border-radius:12px;padding:6px 10px;text-decoration:none}
figure{margin:0;overflow:hidden;border-radius:14px;box-shadow:0 8px 28px #6e39231a}iframe{display:block;transform-origin:top left;border:0}
footer{text-align:center;font-size:12px;margin-top:12px;color:#875e46}
@media(max-width:530px){section{flex-direction:column}header{gap:6px;font-size:12px}}
</style><main><header>
<select aria-label="预览尺寸"><option>393 × 852</option><option>360 × 640</option></select>
<a href="${settings ? '/newgame' : '/settings'}${dual ? '?compare=1' : ''}">${settings ? '新档首页' : '设置页'}</a>
<a href="${url.pathname}${switching}">${dual ? '单窗有声' : '中英对照'}</a>
</header><section>${panes.map(side => '<figure><iframe title="'+side+'" allow="autoplay" src="/play.html?side='+side+(settings ? '&settings=1' : '')+'"></iframe></figure>').join('')}</section>
<footer>独立临时档 · ${dual ? '中文有声，英文静音' : '轻点游戏画面开启声音'}</footer></main>
<script>
const size=document.querySelector('select');
size.selectedIndex=location.hash==='#small'?1:0;
function fit(){
    const frames=document.querySelectorAll('iframe'), cols=innerWidth<=530?1:frames.length;
    const [w,h]=size.selectedIndex?[360,640]:[393,852];
    const scale=Math.min(1,Math.max(400,innerHeight-110)/h,(innerWidth-12*(cols+1))/(w*cols));
    for(const f of frames){
        f.width=w;f.height=h;f.style.transform='scale('+scale+')';
        f.parentElement.style.width=w*scale+'px';f.parentElement.style.height=h*scale+'px';
    }
}
size.onchange=()=>{location.hash=size.selectedIndex?'small':'';fit()};
window.onresize=fit;fit();
</script></html>`;
}

const types = {
    '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm',
    '.png': 'image/png', '.jpg': 'image/jpeg', '.wav': 'audio/wav', '.mp3': 'audio/mpeg', '.ttf': 'font/ttf',
};
const server = http.createServer((req, res) => {
    let url, pathname;
    try {
        url = new URL(req.url, 'http://127.0.0.1');
        pathname = decodeURIComponent(url.pathname);
    } catch {
        return res.writeHead(400).end();
    }
    res.setHeader('Cache-Control', 'no-store');
    if (pathname === '/favicon.ico') return res.writeHead(204).end();
    if (['/settings', '/newgame', '/play.html'].includes(pathname)) {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.end(pathname === '/play.html' ? isolatedGame : reviewPage(url));
    }
    if (pathname === '/assets/main/index.js') {
        // Open the existing modal only in the local review response. Do not
        // put preview routes, special launch flags or test saves in the game.
        const code = fs.readFileSync(path.join(root,'assets/main/index.js'), 'utf8');
        const start = 'this.showHome(),this.presentOfflineReward()';
        if (code.split(start).length !== 2) console.warn('启动入口已变化，请手动点击设置');
        res.setHeader('Content-Type','text/javascript');
        return res.end(code.replace(start, start +
            ',location.pathname==="/play.html"&&new URLSearchParams(location.search).has("settings")&&this.homeView.openSettingsToolsModal()'));
    }
    if (pathname === '/' || pathname === '/index.html') {
        res.setHeader('Content-Type', 'text/html; charset=utf-8');
        return res.end(pathname === '/' ? shell : game);
    }
    const file = path.resolve(root, '.' + pathname);
    if (!file.startsWith(root + path.sep) || !fs.statSync(file, { throwIfNoEntry: false })?.isFile()) {
        return res.writeHead(404).end();
    }
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream');
    fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
});
server.once('error', error => {
    if (error.code !== 'EADDRINUSE' || process.argv[3]) throw error;
    console.log('默认端口已占用，改用系统分配的空闲端口');
    server.listen(0, '127.0.0.1');
});
server.once('listening', () => console.log('猫咪整理屋 UI 验收 http://127.0.0.1:' + server.address().port + '/'));
server.listen(port, '127.0.0.1');
