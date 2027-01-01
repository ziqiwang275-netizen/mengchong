// Cross-machine Web Mobile check. --buzzogame exports a standalone package
// instead of running the QA server. Only the ignored build directory is written.
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const buzzogame = process.argv.includes('--buzzogame') ? require('./buzzogame.cjs') : null;
const project = path.join(root, 'CozyCatTidy');
const mac = process.platform === 'darwin';
const creator = process.env.COCOS_CREATOR || (mac
    ? '/Applications/Cocos/Creator/3.8.8/CocosCreator.app/Contents/MacOS/CocosCreator'
    : 'C:/ProgramData/cocos/editors/Creator/3.8.8/CocosCreator.exe');
const ts = process.env.TYPESCRIPT_PATH || path.resolve(path.dirname(creator),
    mac ? '../Resources' : 'resources', 'app.asar.unpacked/node_modules/typescript');
const tsc = path.join(ts, 'bin/tsc');
const python = process.env.PYTHON || (mac ? 'python3' : 'python');
process.env.TYPESCRIPT_PATH = ts;
process.env.PYTHONUTF8 ??= '1';

function check(command, ...args) {
    const result = spawnSync(command, args, { cwd: root, stdio: 'inherit' });
    if (result.error) throw result.error;
    if (result.status !== 0) throw Error(`检查失败 ${command} ${args.join(' ')}`);
}

if (Number(process.versions.node.split('.')[0]) < 18) throw Error('请使用 Node.js 18 或更新版本');
if (!fs.existsSync(creator)) throw Error('请将 COCOS_CREATOR 指向 Cocos Creator 3.8.8 的可执行文件');
if (!fs.existsSync(tsc)) throw Error('请将 TYPESCRIPT_PATH 指向 Creator 自带的 typescript 目录');
const source = buzzogame?.inspectSource(creator);
console.log('Cozy Cat Tidy v' + (source?.gameVersion ?? require('../CozyCatTidy/package.json').version), 'Creator', creator, 'Node', process.version);
check(python, '-c', 'import sys; print(sys.version); sys.exit(0 if sys.version_info[0] == 3 else "Python 3 required")');
for (const file of fs.readdirSync(__dirname).filter(f => /^regression.*\.cjs$/.test(f)).sort()) {
    console.log(file);
    check(process.execPath, path.join(__dirname, file));
}
check(python, path.join(__dirname, 'stress_test_v7.py'));

// A fresh import catches missing metadata and cannot accidentally serve an old build.
const builds = path.join(project, 'build');
fs.mkdirSync(builds, { recursive: true });
const work = fs.mkdtempSync(path.join(builds, buzzogame ? 'buzzogame-' : 'resume-'));
const copy = path.join(work, 'CozyCatTidy');
fs.mkdirSync(copy);
for (const entry of ['assets', 'settings', 'package.json', 'tsconfig.json', 'build-config-web.json']) {
    fs.cpSync(path.join(project, entry), path.join(copy, entry), {
        recursive: true, ...(buzzogame && { filter: file => path.basename(file) !== '.DS_Store' }),
    });
}
// Only the disposable CLI project loads this extension, never the working editor or the game.
if (mac && require(path.join(copy, 'package.json')).creator?.version === '3.8.8') {
    const name = 'cozy-mac-build-exit';
    const dir = path.join(copy, 'extensions', name);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'package.json'), JSON.stringify({
        name, version: '1.0.0', package_version: 2, main: './main.js', contributions: {},
    }));
    fs.copyFileSync(path.join(__dirname, 'creator_mac_exit.cjs'), path.join(dir, 'main.js'));
}
const log = path.join(work, 'creator.log');
const output = path.join(copy, 'build/web-mobile');
if (buzzogame) console.log('BuzzoGame 隔离构建', work);
async function buildWeb() {
const packages = await buzzogame?.prepare(copy, source);
console.log('正在构建 Web Mobile，日志位于', log);
const fd = fs.openSync(log, 'w');
const build = spawnSync(creator, ['--project', copy, '--build', 'configPath=' + path.join(copy, 'build-config-web.json')],
    { cwd: root, stdio: ['ignore', fd, fd] });
fs.closeSync(fd);
if (build.error) throw build.error;
if (![0, 36].includes(build.status) || !/build Task \(web-mobile\) Finished/i.test(fs.readFileSync(log, 'utf8'))
    || !fs.existsSync(path.join(output, 'index.html'))) {
    throw Error(`Web Mobile 构建未确认完成，退出码 ${build.status}，请检查 ${log}`);
}
buzzogame?.checkBuild(output, log);
check(process.execPath, tsc, '-p', copy, '--noEmit', '--skipLibCheck', '--lib', 'es2020,dom');
require('./check_built_save.cjs')(output, !!buzzogame);
// A late helper can still write to the inherited descriptor after the CLI returns.
if (mac && /:ERROR:(mach_port_rendezvous|shared_memory_switch)\.cc\(/.test(fs.readFileSync(log, 'utf8'))) {
    throw Error(`Creator 退出时仍有进程通信错误，请检查 ${log}`);
}
if (buzzogame) buzzogame.exportPackage(output, work, packages, source);
else check(process.execPath, path.join(__dirname, 'preview_ui.cjs'), output);
}
buildWeb().catch(error => { console.error(error); process.exitCode = 1; });
