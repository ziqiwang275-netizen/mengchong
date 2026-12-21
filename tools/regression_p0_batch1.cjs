// Run with Node and the TypeScript bundled with Creator 3.8.8 (or set TYPESCRIPT_PATH).
// Real TS game methods with in-memory storage and queued, non-rendering Cocos doubles.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const ts = require(process.env.TYPESCRIPT_PATH ||
    'C:/ProgramData/cocos/editors/Creator/3.8.8/resources/app.asar.unpacked/node_modules/typescript');

const noop = () => {};
const buttons = new Map();
const activeTweens = new Map();
class Vec {
    constructor(x, y, z) { Object.assign(this, { x, y, z }); }
    set(pt) { this.x = pt.x; this.y = pt.y; }
    static distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
}
function node(name) {
    return {
        name, active: true, isValid: true, on: noop, destroyAllChildren: noop, removeAllChildren: noop, children: [], setSiblingIndex: noop,
        destroy() { this.isValid = false; },
        setPosition(x, y, z) { this.position = new Vec(x, y, z); },
        setScale(x, y, z) { this.scale = new Vec(x, y, z); },
        getComponentInChildren() { return { node: node('label') }; },
        addComponent() { return { node: this, clear: noop, fill: noop, roundRect: noop, stroke: noop, moveTo: noop, lineTo: noop }; },
    };
}
function tween(target) {
    const steps = [];
    return {
        to(_, values) { steps.push(() => Object.assign(target, values)); return this; },
        call(fn) { steps.push(fn); return this; },
        start() {
            if (target.name.startsWith('Piece_')) assert(!activeTweens.has(target), 'concurrent piece tweens');
            activeTweens.set(target, steps);
        },
    };
}
function settle() {
    while (activeTweens.size) {
        const [target, steps] = activeTweens.entries().next().value;
        activeTweens.delete(target);
        for (const step of steps) step();
    }
}
const engine = {
    Node: { EventType: {} }, Sprite: { SizeMode: {} }, Color: class { static fromHEX() {} },
    Vec2: Vec, Vec3: Vec, tween, Tween: { stopAllByTarget: n => activeTweens.delete(n) },
    sys: { localStorage: { items: new Map(), getItem(k) { return this.items.get(k); },
        setItem(k, v) { this.items.set(k, v); } } },
};
const modules = {
    cc: engine, AudioManager: { AudioManager: { instance: { playSfx: noop } } },
    UIHelper: {
        COLORS: {}, createUINode: node, createLabel: (_, string) => ({ string }),
        createCozyButton(_, title, w, h, color, action) { buttons.set(title, action); return node(title); },
        pin: noop, gestureDistance: px => px * 2, drawRoundedPanel: noop, drawPaperPanel: noop, createLevelHeading: noop,
        createSpriteNode: (_, texture) => node(texture), ensureUITransform: noop, createGuideHand: () => null,
        spawnSparkles: noop, spawnFloatText: noop,
    },
};
function load(file) {
    const source = fs.readFileSync(path.join(__dirname, '../CozyCatTidy/assets/scripts', file + '.ts'), 'utf8');
    const js = ts.transpileModule(source, {
        compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS },
    }).outputText;
    const exports = {};
    new Function('exports', 'require', js)(exports, id => modules[path.basename(id)]);
    modules[path.basename(file)] = exports;
    return exports;
}
const config = load('core/GameConfig');
const { SaveManager } = load('core/SaveManager');
const { PackingGame } = load('gameplay/PackingGame');
const { ShelfSortGame } = load('gameplay/ShelfSortGame');
const save = SaveManager.instance;
function packing(id) {
    const game = new PackingGame(node('parent'), config.getLevelConfig(id), {});
    game.startSealCeremony = () => {
        assert(![...activeTweens.keys()].some(n => n.name.startsWith('Piece_')));
        assert(!game.inSealCeremony);
        game.inSealCeremony = true;
    };
    return game;
}
function checkBoard(game) {
    assert(!game.hintBusy);
    const placed = game.pieces.filter(p => p.placed);
    assert.deepEqual(new Set(game.placedHistory), new Set(placed));
    assert.equal(game.placedHistory.length, placed.length);
    assert(game.progressLabel.string.includes(placed.length + ' / ' + game.pieces.length));
    for (const p of game.pieces) {
        const { x, y } = p.node.position;
        const scale = p.placed ? 1 : game.getTrayScale(p);
        assert.deepEqual(p.node.scale, new Vec(scale, scale, 1));
        if (p.placed) {
            assert(game.canPlace(p, p.gridCol, p.gridRow));
            assert.deepEqual(game.computeGridSnap(p, x, y), { col: p.gridCol, row: p.gridRow });
        } else {
            assert.deepEqual([x, y, p.gridCol, p.gridRow], [p.trayX, p.trayY, -1, -1]);
        }
    }
}
function hint(game) {
    const left = save.data.props.shuffle;
    const time = game.timeLeft;
    const count = game.placedHistory.length;
    game.showHint();
    assert(game.hintBusy);
    assert(game.placedHistory.length <= count, 'hint counted before landing');
    assert.equal(save.data.props.shuffle, left);
    assert(game.progressLabel.string.includes(game.placedHistory.length + ' / ' + game.pieces.length));
    game.update(1);
    assert.equal(game.timeLeft, time);
    game.showHint();
    game.undoLast();
    game.resetAll();
    game.onTouchStart({});
    settle();
    assert.equal(save.data.props.shuffle, left - 1);
    checkBoard(game);
}
// M2: deliver events through the same handlers used by the board, in design units.
function pointer(game, x, y, id = 1) {
    return { target: game.root, getID: () => id, x, y };
}
{
    const g = packing(28);
    g.toLocal = e => new Vec(e.x, e.y);
    const piece = g.pieces[0];
    const start = pointer(g, piece.trayX, piece.trayY);
    const shape = JSON.stringify(piece.shape);
    g.onTouchStart(start);
    assert.equal(g.dragging, piece);
    g.onTouchEnd(pointer(g, 0, 0, 2));
    assert.equal(g.dragging, piece);
    g.onTouchCancel(start);
    settle();
    assert.equal(JSON.stringify(piece.shape), shape);
    checkBoard(g);
    g.onTouchStart(start);
    g.onTouchEnd(pointer(g, start.x + 6, start.y));
    settle();
    assert.deepEqual(piece.shape, g.rotateMatrix(JSON.parse(shape)));
    const single = g.pieces.find(p => p.shape.length === 1 && p.shape[0].length === 1);
    const cs = g.cellSize, x = g.gridOriginX + cs / 2, y = g.gridOriginY - cs / 2;
    const drag = pointer(g, single.trayX, single.trayY);
    g.onTouchStart(drag);
    g.onTouchEnd(pointer(g, x, y - 42)); // fast release without a move event
    settle();
    assert(single.placed);
    const placed = pointer(g, x, y);
    const outside = pointer(g, 0, -365);
    for (const end of ['onTouchCancel', 'onTouchEnd']) {
        g.onTouchStart(placed);
        g.onTouchMove(outside);
        g[end](outside);
        settle();
        assert.deepEqual([single.gridCol, single.gridRow], [0, 0]);
        checkBoard(g);
    }
    const [br, bc] = g.cfg.blockedCells[0];
    const bx = x + bc * cs, by = y - br * cs;
    assert.deepEqual(g.computeGridSnap(single, bx, by), { col: bc, row: br });
    assert(!g.canPlace(single, bc, br));
    assert.deepEqual(g.computeGridSnap(single, bx - 0.45 * cs, by), { col: bc - 1, row: br });
    g.undoLast();
    settle();
    checkBoard(g);
    g.cbs.onLose = noop;
    g.onTouchStart(drag);
    g.onTouchMove(pointer(g, x, y - 42));
    g.update(g.timeLeft + 1);
    g.onTouchEnd(pointer(g, x, y - 42));
    settle();
    assert(g.finished && !g.dragging && !single.placed);
    checkBoard(g);
}
{
    const g = Object.create(ShelfSortGame.prototype);
    const moves = [];
    g.root = node('Root');
    g.uiPosToLocal = e => new Vec(e.x, e.y);
    g.executeMove = (...args) => moves.push(args);
    g.slots = [0, 1].map(index => ({
        x: index * 220, y: 0, index, w: 198, h: 100, lockCount: 0,
        node: node('slot'), highlightGfx: node('highlight').addComponent(), layers: [[null, index ? null : 'milk', null]],
    }));
    const src = pointer(g, 0, 0), dst = pointer(g, 278, 0);
    const tap = e => { g.onTouchStart(e); g.onTouchEnd(e); };
    tap(src);
    assert(g.selected);
    tap(src);
    assert(!g.selected);
    tap(pointer(g, 60, 0));
    assert(!g.selected);
    tap(src);
    g.onTouchStart(dst);
    assert.equal(moves.length, 0);
    g.onTouchCancel(dst);
    assert(!g.selected);
    g.onTouchStart(src);
    g.onTouchEnd(pointer(g, 278, 0, 2));
    assert.equal(moves.length, 0);
    g.onTouchEnd(dst);
    g.onTouchEnd(dst);
    tap(src);
    tap(dst);
    assert.deepEqual(moves, [[0, 1, 1, 2], [0, 1, 1, 2]]);
    g.propReadyAt = {};
    g.feedbackTime = 0;
    g.refreshPropBadges = noop;
    const before = save.data.props.undo;
    let uses = 0;
    const undo = () => g.consumeOrAd('undo', 'undo', () => uses++);
    g.onTouchStart(src);
    undo();
    assert.equal(uses, 0);
    g.onTouchCancel(src);
    undo();
    undo();
    assert.equal(uses, 1);
    assert.equal(save.data.props.undo, before - 1);
    save.data.props.undo = before;
    save.save();
}
console.log('PASS M2 gesture ownership, cancel, tap, nearest slot, snap, invalid drop and undo');
const first = packing(13);
first.showHint();
first.update(30);
assert.equal(first.timeLeft, 140);
buttons.get('暂不使用')();
checkBoard(first);
assert.equal(save.data.props.shuffle, 3);
assert.equal(save.data.packingHintConfirmed, false);
first.showHint();
buttons.get('确认使用')();
buttons.get('确认使用')();
settle();
checkBoard(first);
assert.equal(save.load().props.shuffle, 2);
assert.equal(save.load().packingHintConfirmed, true);
first.showHint();
first.destroy();
settle();
assert.equal(save.data.props.shuffle, 2);
const invalid = packing(4);
invalid.solveBoard = () => null;
invalid.showHint();
assert.equal(save.data.props.shuffle, 2);
checkBoard(invalid);
const ad = packing(8);
save.data.props.shuffle = 0;
let award, cancel;
ad.cbs.onWatchAd = (_, ok, fail) => { award = ok; cancel = fail; };
ad.showHint();
ad.update(35);
assert.equal(ad.timeLeft, 120);
cancel();
award();
assert.equal(ad.placedHistory.length, 0);
checkBoard(ad);
ad.showHint();
award();
award();
settle();
checkBoard(ad);
assert.equal(ad.placedHistory.length, 1);
assert.equal(save.data.props.shuffle, 0);
console.log('PASS confirm, cancel, persistence, exit, no solution, ad cancel and duplicate callbacks');

save.data.props.shuffle = 200;
const levels = config.LEVELS.filter(l => l.packing);
assert.equal(levels.length, 12);
for (const level of levels) {
    const game = packing(level.id);
    for (let i = 1; i <= game.pieces.length; ++i) {
        hint(game);
        assert.equal(game.placedHistory.length, i);
        assert.equal(game.inSealCeremony, i === game.pieces.length);
    }
}
console.log('PASS 12 packing boards through final hint and seal trigger');

// Enumerate distinct legal partial boards which cannot be completed without a rollback.
const conflict = packing(13);
let cases = 0;
function place(index, col, row) {
    const piece = conflict.pieces[index];
    if (!conflict.canPlace(piece, col, row)) return false;
    conflict.placePieceOnGrid(piece, col, row);
    return true;
}
function recover() {
    settle();
    assert.equal(conflict.solveBoard(true), null);
    hint(conflict);
    assert(conflict.solveBoard(true));
    const last = conflict.placedHistory.at(-1);
    conflict.undoLast();
    settle();
    assert(!last.placed);
    checkBoard(conflict);
    conflict.resetAll();
    settle();
    checkBoard(conflict);
    cases++;
}
for (const args of [[0,0,0],[1,2,0],[2,0,4],[5,3,3],[3,0,2]]) assert(place(...args));
recover();
outer: for (let a = 0; a < 25; a++) {
    for (let b = 0; b < 25; b++) {
        conflict.resetAll();
        settle();
        if (!place(0, a % 5, Math.floor(a / 5)) || !place(1, b % 5, Math.floor(b / 5))) continue;
        if (conflict.solveBoard(true)) continue;
        recover();
        if (cases === 31) break outer;
    }
}
assert.equal(cases, 31);
console.log('PASS level 13 original layout + 30 distinct conflicts, repeated input, undo and reset');

const shelf = ShelfSortGame.prototype;
for (const fn of ['generateAndBuildBoard','spawnTutorialHand','bindGlobalTouch','applyWinStreakOpeningBoost',
    'checkWinOrDeadlock','updateFeverBar']) shelf[fn] = noop;
const daily = ['2026-12-18', '2026-12-19', '2026-12-20'].map(config.getDailyChallengeLevel).find(l => l.shelf);
assert(daily);
const shelves = [...config.LEVELS.filter(l => l.shelf), daily, config.getLevelConfig(61)];
for (const level of shelves) {
    const game = new ShelfSortGame(node('parent'), level, { onLose: noop });
    if (!level.shelf.timeLimit) {
        assert.equal(game.timerLabel, null);
        game.update(100);
        assert(!game.finished);
        continue;
    }
    const time = level.shelf.timeLimit;
    const label = t => '⏱ ' + Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
    assert.equal(game.timerLabel.string, label(time));
    game.currentOrderItem = 'milk';
    game.orderTimeLeft = 28;
    game.update(30);
    assert.deepEqual([game.timeLeft, game.orderTimeLeft, game.conveyorTimer], [time, 28, 0]);
    game.currentOrderItem = null;
    buttons.get('直接开局（不选祝福）')();
    assert.equal(game.timerLabel.string, label(time));
    game.update(1);
    assert.equal(game.timerLabel.string, label(time - 1));
    game.update(time);
    assert.equal(game.timerLabel.string, label(0));
    game.revive();
    assert.equal(game.timerLabel.string, label(45));
    for (const buff of ['extra_time', 'fever_master']) {
        const test = new ShelfSortGame(node('parent'), level, {});
        test.applySelectedBuff({ id: buff });
        assert.equal(test.timerLabel.string, label(time + (buff === 'extra_time' ? 35 : 0)));
    }
}
console.log('PASS ' + shelves.length + ' shelf timers including daily/endless, pause, skip, buffs, timeout, revive');
