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
        getComponent: () => null,
        addComponent() { return { node: this, clear: noop, fill: noop, roundRect: noop, stroke: noop, moveTo: noop, lineTo: noop, ellipse: noop, circle: noop }; },
    };
}
function tween(target) {
    const steps = [];
    return {
        delay() { return this; },
        repeatForever() { return this; },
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
    Label: { HorizontalAlign: { LEFT: 0 } },
    Node: { EventType: {} }, Sprite: { SizeMode: {} }, Color: class { static fromHEX() {} },
    Vec2: Vec, Vec3: Vec, tween, Tween: { stopAllByTarget: n => activeTweens.delete(n) },
    sys: { localStorage: { items: new Map(), getItem(k) { return this.items.get(k); },
        setItem(k, v) { this.items.set(k, v); } } },
};
const modules = {
    cc: engine, AudioManager: { AudioManager: { instance: {
        playSfx: noop, playMatchCombo: noop, delayedEffect(name) { return () => this.playSfx(name); },
    } } },
    AssetManager: { AssetManager: { loadSpriteFrame: noop } },
    UIHelper: { showPopup: noop, retirePopup: mask => mask.destroy(), bindButtonPress: (n, fn) => n.on('end', fn),
        COLORS: {}, createUINode: node, createLabel: (_, string) => ({ string, node: node('label') }),
        createCozyButton(_, title, w, h, color, action) { buttons.set(title, action); return node(title); },
        pin: noop, gestureDistance: px => px * 2, drawRoundedPanel: n => n.addComponent(), drawPaperPanel: noop, drawResultFrame: noop,
        createLevelHeading(_, title, back, right) {
            buttons.set('返回', back);
            if (typeof right === 'function') buttons.set('提示', right);
            return { progress: { string: '' }, timer: right === 'timer' ? { string: '' } : null };
        },
        createCatNote: () => ({ note: node('note'), cat: node('cat') }),
        touchTarget: noop, drawToolTray: noop, createPropCount: () => ({ string: '' }),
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
load('core/Language');
const config = load('core/GameConfig');
const { SaveManager } = load('core/SaveManager');
load('ui/ActionGuide');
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
            const snap = game.computeGridSnap(p, x, y);
            // A drag just above the top row can round to -0, the same grid cell as 0.
            assert(snap && snap.col === p.gridCol && snap.row === p.gridRow);
        } else {
            assert.deepEqual([x, y, p.gridCol, p.gridRow], [p.trayX, p.trayY, -1, -1]);
        }
    }
}
function hint(game, conflicts = false) {
    const left = save.data.props.shuffle;
    const time = game.timeLeft;
    const count = game.placedHistory.length;
    game.showHint();
    if (conflicts) buttons.get('确认使用')();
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
    const audio = modules.AudioManager.AudioManager.instance;
    const sounds = [];
    audio.playSfx = name => sounds.push(name);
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
    assert.deepEqual(sounds.splice(0), ['sfx_pickup']);
    assert.equal(JSON.stringify(piece.shape), shape);
    checkBoard(g);
    g.onTouchStart(start);
    g.onTouchEnd(pointer(g, start.x + 6, start.y));
    settle();
    assert.deepEqual(piece.shape, g.rotateMatrix(JSON.parse(shape)));
    assert.deepEqual(sounds.splice(0), ['sfx_pickup','box_turn']);
    const single = g.pieces.find(p => p.shape.length === 1 && p.shape[0].length === 1);
    const cs = g.cellSize, x = g.gridOriginX + cs / 2, y = g.gridOriginY - cs / 2;
    const drag = pointer(g, single.trayX, single.trayY);
    g.onTouchStart(drag);
    g.onTouchEnd(pointer(g, x, y - 42)); // fast release without a move event
    assert.deepEqual(sounds.splice(0), ['sfx_pickup']);
    settle();
    assert.deepEqual(sounds.splice(0), ['box_drop_glass']);
    assert(single.placed);
    assert(single.boardFace.active && !single.trayFace.active);
    const placed = pointer(g, x, y);
    const outside = pointer(g, 0, -365);
    for (const end of ['onTouchCancel', 'onTouchEnd']) {
        g.onTouchStart(placed);
        g.onTouchMove(outside);
        g[end](outside);
        settle();
        assert.deepEqual(sounds.splice(0), end === 'onTouchCancel' ? ['sfx_pickup'] : ['sfx_pickup','box_return']);
        assert.deepEqual([single.gridCol, single.gridRow], [0, 0]);
        checkBoard(g);
    }
    const [br, bc] = g.cfg.blockedCells[0];
    const bx = x + bc * cs, by = y - br * cs;
    assert.match(g.placementIssue(single, bc, br), /隔柱/);
    assert.match(g.placementIssue(single, -1, 0), /箱边/);
    assert.match(g.placementIssue(piece, 0, 0), /物品/);
    assert.equal(g.placementIssue(single, 0, 0), '');
    assert.deepEqual(g.computeGridSnap(single, x - 0.59 * cs, y - 0.47 * cs), { col: 0, row: 0 });
    assert.equal(g.computeGridSnap(single, x - 0.8 * cs, y - 0.47 * cs).col, -1);
    g.packingTip = {};
    // One blocked cell in a domino must not mark both cells as errors.
    const marks = [];
    g.previewGfx.roundRect = (x,y,w) => marks.push([x,y,w]);
    const domino = { shape: [[1,1]] };
    g.updateDropPreview(domino, bx - cs / 2, by);
    assert.deepEqual(marks.filter(m => m[2] === 34), [[bx - 17, by - 17, 34]]);
    assert(!marks.some(m => m[2] === 31));
    marks.length = 0;
    g.updateDropPreview(domino, x + 1.5 * cs, y);
    assert.equal(marks.filter(m => m[2] === 31).length, 1);
    assert.equal(g.placedHistory.length, 1);
    g.updateDropPreview(single, bx, by);
    assert.match(g.packingTip.string, /隔柱/);
    g.updateDropPreview(single, x, y);
    assert.match(g.packingTip.string, /松手/);
    assert.deepEqual(g.computeGridSnap(single, bx, by), { col: bc, row: br });
    assert(!g.canPlace(single, bc, br));
    assert.deepEqual(g.computeGridSnap(single, bx - 0.45 * cs, by), { col: bc - 1, row: br });
    g.undoLast();
    settle();
    assert.deepEqual(sounds.splice(0), ['box_return']);
    checkBoard(g);
    g.timerLabel = { string: '0:01' };
    g.cbs.onLose = () => assert.equal(g.timerLabel.string, '0:00');
    g.onTouchStart(drag);
    g.onTouchMove(pointer(g, x, y - 42));
    g.update(g.timeLeft + 1);
    g.onTouchEnd(pointer(g, x, y - 42));
    settle();
    assert(g.finished && !g.dragging && !single.placed);
    g.revive();
    assert.equal(g.timerLabel.string, '0:45');
    assert.deepEqual(sounds, ['sfx_pickup']);
    audio.playSfx = noop;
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
    const marks = [[], []];
    g.slots.forEach((s, i) => {
        s.highlightGfx.clear = () => marks[i] = [];
        s.highlightGfx.circle = x => marks[i].push(x);
    });
    g.guideHandNode = node('guide');
    g.notice = {};
    g.feedbackTime = 0;
    g.noticeCooldown = new Map();
    for (const key of ['taped', 'pawBlocked', 'lockCount']) {
        g.slots[1][key] = 1;
        tap(src);
        assert.deepEqual(marks, [[], []]);
        g.cancelGesture();
        g.slots[1][key] = 0;
    }
    g.slots[1].layers[0][1] = 'coffee_pot';
    tap(src);
    assert.deepEqual([...new Set(marks[1])], [-60, 60]);
    assert(!g.guideHandNode.active);
    let origin = 0;
    g.slots[0].highlightGfx.roundRect = (x, y, w, h) => { if (h === 7) origin++; };
    g.press = { slot: g.slots[0], moved: true, pos: 1 };
    g.setSlotHighlight(g.slots[1], 0, false, g.slots[0]);
    assert.equal(origin, 1);
    assert.deepEqual([...new Set(marks[1])], [60]);
    g.press = null;
    tap(pointer(g, 60, 0));
    assert(g.selected && !moves.length && g.notice.string.includes('另一格'));
    tap(src);
    assert(!g.selected && g.guideHandNode.active);
    assert.deepEqual(marks, [[], []]);
    g.slots[1].layers[0][1] = null;
    console.log('PASS shelf cues: legal openings only, blocked rows, same shelf retry, cancel and guide');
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
{
    const g = packing(28);
    g.toLocal = e => new Vec(e.x, e.y);
    const bar = g.pieces.find(p => p.shape[0].length === 4);
    const single = g.pieces.find(p => p.shape.length === 1 && p.shape[0].length === 1);
    const cs = g.cellSize, x = g.gridOriginX + cs / 2, y = g.gridOriginY - 3.5 * cs;
    // Pick up the leftmost cell of the scaled tray piece and keep it under the pointer.
    g.onTouchStart(pointer(g, bar.trayX - 1.5 * cs * bar.node.scale.x, bar.trayY));
    g.onTouchEnd(pointer(g, x, y - 42));
    settle();
    assert(bar.placed && bar.gridCol === 0 && bar.gridRow === 3);
    for (const [from, to, col] of [[0, 1, 1], [1, 2, 2], [5, 4, 1]]) {
        g.onTouchStart(pointer(g, x + from * cs, y));
        const end = pointer(g, x + to * cs, y);
        g.onTouchMove(end);
        assert.equal(bar.node.position.x, x + (col + 1.5) * cs);
        assert.equal(bar.node.position.y, y);
        g.onTouchEnd(end);
        settle();
        assert.equal(bar.gridCol, col);
        checkBoard(g);
    }
    g.placePieceOnGrid(single, 3, 1);
    settle();
    const start = pointer(g, x + cs, y);
    g.onTouchStart(start);
    g.onTouchMove(pointer(g, x, y));
    g.onTouchEnd(start);
    settle();
    assert(!g.packingTip.string.includes('位置已调整'));
    assert.deepEqual(g.placedHistory, [bar, single]);
    g.undoLast();
    settle();
    assert(bar.placed && !single.placed);
    checkBoard(g);
}
{
    const g = new ShelfSortGame(node('parent'), config.getLevelConfig(14), {});
    buttons.get('跳过祝福')();
    g.uiPosToLocal = e => new Vec(e.x, e.y);
    const moves = [];
    g.executeMove = (...args) => moves.push(args);
    const [source, upper, lower] = [g.slots[9], g.slots[7], g.slots[10]];
    source.layers[0][1] = 'milk';
    upper.layers[0][1] = lower.layers[0][1] = null;
    const start = pointer(g, source.x, source.y);
    const seam = pointer(g, upper.x, upper.y - 96);
    assert.equal(g.findSlotAt(seam), lower);
    for (const end of [seam, pointer(g, lower.x, lower.y)]) {
        const expected = end === seam ? upper : lower;
        g.onTouchStart(start);
        g.onTouchMove(end);
        assert.equal(g.dragHover.slot, expected);
        assert.equal(g.dragHover.pos, 1);
        assert.equal(g.findSlotAt(g.draggingNode.position), expected);
        g.onTouchEnd(end);
        assert.deepEqual(moves.pop(), [source.index, 1, expected.index, 1]);
    }
    g.onTouchStart(start);
    g.onTouchEnd(seam);
    assert.deepEqual(moves.pop(), [source.index, 1, upper.index, 1]);
}
console.log('PASS L28 bar grip and unchanged undo order, L14 lifted hover and fast release');
{
    const g = packing(28);
    g.toLocal = e => new Vec(e.x, e.y);
    const single = g.pieces.find(p => p.shape.length === 1 && p.shape[0].length === 1);
    const bar = g.pieces.find(p => p.shape[0].length === 4);
    g.placePieceOnGrid(single, 3, 1);
    g.placePieceOnGrid(bar, 0, 3);
    settle();
    const at = p => pointer(g, p.node.position.x, p.node.position.y);
    const tap = e => { g.onTouchStart(e); g.onTouchEnd(e); settle(); };
    const candle = at(single), middle = at(bar);
    tap(candle);
    assert.match(g.packingTip.string, /再点这件，放回托盘/);
    g.update(1.7);
    tap(candle);
    tap(middle);
    assert.match(g.packingTip.string, /旋转并取出/);
    tap(candle);
    g.cancelGesture();
    tap(candle);
    tap(pointer(g, 0, -365));
    tap(candle);
    assert.deepEqual(g.placedHistory, [single, bar]);
    checkBoard(g);
    g.update(1.2);
    tap(candle);
    assert(!single.placed && bar.placed);
    assert.equal(g.packingTip.string, '已放回托盘');
    tap(middle);
    g.onTouchStart(middle);
    const end = pointer(g, middle.x + g.cellSize, middle.y);
    g.onTouchMove(end);
    g.onTouchEnd(end);
    settle();
    assert(bar.gridCol === 1 && bar.placed);
    tap(end);
    assert(bar.placed && bar.shape.length === 1);
    tap(end);
    assert(!bar.placed && bar.shape.length === 4);
    checkBoard(g);
}
{
    const g = new ShelfSortGame(node('parent'), config.getLevelConfig(14), {});
    buttons.get('跳过祝福')();
    g.uiPosToLocal = e => new Vec(e.x, e.y);
    const tap = s => {
        const e = pointer(g, s.x, s.y);
        g.onTouchStart(e);
        g.onTouchEnd(e);
    };
    const [left, center, right] = g.slots, lower = g.slots[9], target = g.slots[10];
    for (const s of [left, center, right, lower, target]) {
        s.layers[0] = ['milk', s === target ? null : 'jam_jar', 'milk'];
        s.mysteryMask = [false, false, false];
        g.renderSlot(s);
    }
    const original = right.layers;
    tap(right);
    for (const next of [left, center]) {
        g.update(8.8);
        assert.equal(next.layers, original);
        assert.deepEqual(g.selected, { slotIdx: next.index, posIdx: 1 });
        assert.equal(g.lifted.node, next.frontNodes[1]);
    }
    tap(target);
    assert.equal(original[0][1], null);
    assert.equal(target.layers[0][1], 'jam_jar');
    assert(!g.selected && g.history.length === 1);
    tap(lower);
    const lifted = g.lifted;
    g.update(8.8);
    assert.equal(g.lifted, lifted);
    assert(!g.history.length && g.selected.slotIdx === lower.index);
    tap(lower);
    assert(!g.selected && !g.lifted);
}
console.log('PASS packing confirmation, expiry and drag, conveyor selection across wrap and fixed rows');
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
assert.equal(config.REWARDED_ADS_ENABLED, false);
ad.refreshHintButton();
assert.equal(ad.hintCost.string, '洗牌已用完');
ad.showHint();
assert(!award && !cancel && !ad.hintBusy && !ad.placedHistory.length);
checkBoard(ad);
config.REWARDED_ADS_ENABLED = true;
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

config.REWARDED_ADS_ENABLED = false;
save.data.props.shuffle = 200;
const levels = config.LEVELS.filter(l => l.packing);
assert.equal(levels.length, 12);
// Exercise the actual tray transforms, including long bars after a quarter turn.
{
    const ui = modules.UIHelper, sprite = ui.createSpriteNode;
    ui.createSpriteNode = (parent, path, width, height, x = 0, y = 0) => {
        const n = sprite(parent, path);
        n.setPosition(x, y, 0);
        n.width = width;
        return n;
    };
    for (const level of levels) {
        const game = packing(level.id);
        game.toLocal = e => new Vec(e.x, e.y);
        const rows = [...new Set(game.pieces.map(p => p.trayY))];
        assert.equal(rows.length, 2);
        for (const y of rows) {
            const row = game.pieces.filter(p => p.trayY === y);
            const half = p => p.trayTile * Math.max(p.shape.length, p.shape[0].length) / 2;
            const left = row[0].trayX - half(row[0]), right = row.at(-1).trayX + half(row.at(-1));
            assert(Math.abs(left + right) < 0.001 && right <= 312);
            for (let i = 1; i < row.length; i++) {
                const prev = row[i - 1], p = row[i];
                assert(p.trayX - half(p) - (prev.trayX + half(prev)) >= 21.99);
            }
        }
        for (const p of game.pieces) {
            for (let turn = 0; turn < 4; turn++) {
                const s = p.node.scale.x, tile = game.cellSize * s;
                assert(p.trayFace.active && !p.boardFace.active);
                assert(tile * p.shape[0].length <= p.trayTile * Math.max(p.def.shape.length, p.def.shape[0].length) + 0.001);
                assert(tile * p.shape.length <= Math.abs(rows[0] - rows[1]) - 20);
                const icon = p.motif, radius = icon.width * icon.scale.x / 2;
                for (const dx of [-1, 1]) for (const dy of [-1, 1]) {
                    const r = Math.floor(p.shape.length / 2 - (icon.position.y + dy * radius) / game.cellSize);
                    const c = Math.floor(p.shape[0].length / 2 + (icon.position.x + dx * radius) / game.cellSize);
                    assert(p.shape[r]?.[c], 'icon must stay on cloth: ' + level.id + '/' + p.def.id);
                }
                const tap = pointer(game, p.trayX + s * icon.position.x, p.trayY + s * icon.position.y);
                game.onTouchStart(tap);
                assert.equal(game.dragging, p);
                game.onTouchEnd(tap);
                settle();
            }
            assert.deepEqual(p.shape, p.def.shape);
        }
    }
    ui.createSpriteNode = sprite;
    console.log('PASS packing tray: centred rows, four rotations, icon clearance and touch ownership');
}
for (const level of levels) {
    const game = packing(level.id);
    for (let i = 1; i <= game.pieces.length; ++i) {
        hint(game);
        assert.equal(game.placedHistory.length, i);
        assert.equal(game.inSealCeremony, i === game.pieces.length);
    }
}
console.log('PASS 12 packing boards through final hint and seal trigger');

// Drive the real closing sequence, including the two possible events on the seam.
{
    const audio = modules.AudioManager.AudioManager.instance;
    const heard = [], wins = [], events = new Map();
    const g = new PackingGame(node('parent'), config.getLevelConfig(4), { onWin: bonus => wins.push(bonus) });
    const ui = modules.UIHelper;
    const { createUINode, createSpriteNode } = ui;
    const eventTypes = engine.Node.EventType;
    engine.Node.EventType = { TOUCH_START: 'start', TOUCH_CANCEL: 'cancel', TOUCH_MOVE: 'move', TOUCH_END: 'end' };
    ui.createUINode = name => {
        const n = node(name);
        if (name === 'TapeSeam') n.on = (event, fn) => events.set(event, fn);
        return n;
    };
    ui.createSpriteNode = (_, texture) => {
        const n = node(texture);
        n.getComponent = () => ({ setAnchorPoint: noop });
        return n;
    };
    audio.playSfx = name => heard.push(name);
    const before = save.data.totalMatches;
    for (let i=0; i<g.pieces.length; i++) { g.showHint(); settle(); }
    assert.deepEqual(heard.splice(0), ['box_drop_tin','box_drop_soft','box_drop_glass','box_drop_soft','box_drop_ceramic','box_fold']);
    assert(!g.tools.active && !g.trayLining.active && g.pieces.every(p => !p.packedMark.active));
    const finger = { getID: () => 1 };
    events.get('start')(finger);
    g.cancelGesture();
    events.get('end')(finger);
    events.get('start')(finger);
    events.get('cancel')(finger);
    events.get('move')(finger);
    events.get('start')(finger);
    events.get('move')({ getID: () => 2 });
    assert.deepEqual(heard, []);
    events.get('move')(finger);
    events.get('end')(finger);
    assert.deepEqual(heard, ['box_tape']);
    assert.deepEqual(wins, [18], 'save the sealed box before the sticker animation');
    settle();
    assert.deepEqual(heard, ['box_tape','box_clasp','sfx_win']);
    assert.deepEqual(wins, [18]);
    assert.equal(save.data.totalMatches, before + 2);
    audio.playSfx = noop;
    engine.Node.EventType = eventTypes;
    Object.assign(ui, { createUINode, createSpriteNode });
    for (const [id, item, material] of [[38,'coffee_pot','tin'], [48,'gift_box','wood'],
        [48,'yarn_ball','wood'], [53,'pudding','paper'], [53,'pink_can','glass'],
        [63,'gift_box','paper'], [63,'yarn_ball','soft'],
        [99,'gift_box','wood'], [99,'yarn_ball','wood'], [105,'pink_can','glass']]) {
        assert.equal(packing(id).landingSound(item), 'box_drop_'+material);
    }
    console.log('PASS 6F-6C: turn, rejection, cancel, six materials, themed/endless, fold, tape, single clasp and settlement');
}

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
    const before = [...conflict.placedHistory], left = save.data.props.shuffle;
    conflict.showHint();
    buttons.get('暂不使用')();
    assert.deepEqual(conflict.placedHistory, before);
    assert.equal(save.data.props.shuffle, left);
    hint(conflict, true);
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

// Reproduce a front row with all but one working space filled after layer promotion.
// Run the real tape, cabinet and mystery placement on that layout.
class TightOpening extends ShelfSortGame {
    breakPreMatchesAllLayers() {
        for (const s of this.slots) s.layers[0] = ['milk', 'jam_jar', 'milk'];
        this.slots[this.cfg.cols].layers[0][1] = null;
    }
}
const daily = ['2026-12-18', '2026-12-19', '2026-12-20'].map(config.getDailyChallengeLevel).find(l => l.shelf);
assert(daily);
for (const level of [config.getLevelConfig(5), config.getLevelConfig(61), daily]) {
    const g = new ShelfSortGame(node('parent'), level, {});
    buttons.get('跳过祝福')();
    g.uiPosToLocal = e => new Vec(e.x, e.y);
    const tape = g.slots.find(s => s.taped);
    const tap = pointer(g, tape.x, tape.y);
    g.onTouchStart(tap);
    g.onTouchCancel(tap);
    assert(tape.taped && !g.hasProgress, 'cancelled peel should not prompt');
    g.onTouchStart(tap);
    g.onTouchEnd(tap);
    assert(!tape.taped);
    assert(g.hasProgress, 'manual tape peel must protect exit in level ' + level.id);
    assert.equal(g.movesCount, 0);
    assert.equal(g.remainingTriples, level.shelf.itemTypes * level.shelf.triplesPerType);
    g.cancelGesture();
    assert(g.hasProgress, 'pausing must preserve exit protection');
}
console.log('PASS tape-only exit protection: fixed, endless and daily');
for (const level of config.LEVELS.filter(l => l.shelf?.hasLockedCabinet)) {
    const g = new TightOpening(node('parent'), level, {});
    const open = g.slots[g.cfg.cols];
    assert.equal(g.dropIndex(open, open.x), 1, 'last opening in level ' + level.id);
    const locks = g.slots.filter(s => s.lockCount);
    assert.equal(locks.length, 1);
    assert(locks[0].index >= g.cfg.cols && !locks[0].taped && locks[0].lockCount === 2);
    assert(!locks[0].mysteryMask.some(Boolean));
}
for (const level of [daily, config.getLevelConfig(62)]) {
    const g = new TightOpening(node('parent'), level, {});
    assert(g.illustrated && g.rotatingArt.backdrop.startsWith('textures/a'));
    for (const item of config.ITEMS) assert.equal(g.displayItem(item.id).texture, 'textures/a5/goods_' + item.id);
    assert.equal(g.slots[g.cfg.cols].lockCount, 0, 'daily/endless cabinet must leave the only opening playable');
    assert.equal(g.slots.filter(s => s.lockCount === 2).length, 1);
}
const fixedShelf = id => config.getLevelConfig(id).shelf;
assert.equal(fixedShelf(5).timeLimit, 170);
assert.equal(config.LEVELS.find(l => l.shelf?.hasCatPaw).id, 10);
assert(fixedShelf(9).hasTape && fixedShelf(9).hasMystery && fixedShelf(9).hasLockedCabinet);
const rush12 = config.getLevelConfig(12).orderRush;
assert.deepEqual([rush12.targetOrders, rush12.timeLimit, rush12.maxIngredientsPerOrder], [9, 65, 3]);
{
    const g = new ShelfSortGame(node('parent'), config.getLevelConfig(14), {});
    assert(!g.cfg.hasTape && !g.cfg.hasCatPaw && g.cfg.hasLockedCabinet && g.cfg.hasConveyor);
    assert(g.slots.slice(0, 3).every(s => !g.blocked(s)));
    buttons.get('跳过祝福')();
    const first = g.slots[0].layers;
    g.update(6.8);
    assert(g.conveyorWarning.active);
    g.update(2);
    assert.equal(g.slots[1].layers, first);
}
console.log('PASS fixed openings, daily/endless isolation, early timers, first paw and first conveyor');

// 6C-2: separate conveyor practice from stationary tape/paw play before the finale.
assert.equal(fixedShelf(16).timeLimit, 190);
assert(fixedShelf(29).hasConveyor && fixedShelf(29).hasLockedCabinet && fixedShelf(29).hasTape && fixedShelf(29).hasCatPaw);
for (const id of [22, 27]) {
    const g = new ShelfSortGame(node('parent'), config.getLevelConfig(id), {});
    assert(g.cfg.hasMystery && g.cfg.hasOrders);
    assert.equal(g.cfg.hasConveyor, id === 22);
    assert.equal(g.cfg.hasCatPaw, id === 27);
    assert.equal(g.slots.some(s => s.taped), id === 27);
    buttons.get('跳过祝福')();
    const first = g.slots[0].layers;
    g.update(6.8);
    if (id === 22) assert(g.conveyorWarning.active);
    g.update(2);
    assert.equal(g.slots[id === 22 ? 1 : 0].layers, first);
}
{
    const { mobileLayout } = load('ui/MobileLayout');
    const { gestureDistance, createGuideHand } = modules.UIHelper;
    for (const [windowWidth, windowHeight] of [[360, 640], [393, 852]]) {
        const { hit } = mobileLayout({ windowWidth, windowHeight });
        modules.UIHelper.gestureDistance = px => px * hit / 44;
        let hand;
        modules.UIHelper.createGuideHand = (_, sx, sy, x, y) => { hand = { sx, sy, x, y }; return null; };
        const firstCols = new Map([[28, 2], [33, 0], [38, 2], [43, 4], [53, 1]]);
        for (const { id } of [...levels, ...Array.from({ length: 9 }, (_, i) => ({ id: 63 + 6 * i }))]) {
            hand = null;
            const g = packing(id);
            g.toLocal = e => new Vec(e.x, e.y);
            const piece = g.pieces[0];
            const end = pointer(g, hand.x, hand.y);
            g.onTouchStart(pointer(g, hand.sx, hand.sy));
            g.onTouchMove(end);
            g.onTouchEnd(end);
            settle();
            assert(piece.placed, 'guide landing ' + id);
            if (firstCols.has(id)) assert(piece.gridRow === 0 && piece.gridCol === firstCols.get(id), 'guide cell ' + id);
            checkBoard(g);
            assert(g.solveBoard(true), 'guide must allow completion without undo in level ' + id);
            save.data.props.shuffle = g.pieces.length - 1;
            for (let i = 1; i < g.pieces.length; i++) hint(g);
            assert(g.inSealCeremony && g.placedHistory[0] === piece);
        }
    }
    Object.assign(modules.UIHelper, { gestureDistance, createGuideHand });
}
console.log('PASS midgame shelf pacing and 12 fixed + 9 endless packing guides through sealing on both layouts');

// 6C-3: bookshop keeps taped mystery goods, music room keeps the lock without tape.
for (const id of [39, 44]) {
    const g = new ShelfSortGame(node('parent'), config.getLevelConfig(id), {});
    assert(g.cfg.hasConveyor && g.cfg.hasCatPaw && g.cfg.hasOrders && g.cfg.hasGoldenItems);
    assert.equal(g.slots.some(s => s.taped), id === 39);
    assert.equal(g.slots.some(s => s.mysteryMask.some(Boolean)), id === 39);
    assert.equal(g.slots.some(s => s.lockCount === 2), id === 44);
    if (id === 44) {
        buttons.get('跳过祝福')();
        const first = g.slots[0].layers;
        g.update(6.8);
        assert(g.conveyorWarning.active);
        g.update(2);
        assert.equal(g.slots[1].layers, first);
    }
}
console.log('PASS distinct bookshop and music room conveyor openings');

// 6C-4: only the cabinet differs between the two 30-group stationary shelves.
assert.deepEqual(fixedShelf(51), { ...fixedShelf(46), hasLockedCabinet: false });
for (const id of [46, 51, 54, 56, 59]) {
    const g = new ShelfSortGame(node('parent'), config.getLevelConfig(id), {});
    assert.equal(g.slots.some(s => s.lockCount === 2), id !== 51);
    assert.equal(g.cfg.hasConveyor, id === 54 || id === 59);
    assert(g.cfg.hasCatPaw && g.slots.some(s => s.taped));
}
console.log('PASS late shelf cabinets and conveyors');

// Each row covers the three shelf levels in a six-level round.
const shelfCycle = [
    [61, 14, 'tape mystery lock'], [62, 15, 'tape paw lock'], [64, 13, 'conveyor mystery'],
    [67, 16, 'tape paw'], [68, 13, 'tape paw lock'], [70, 15, 'paw lock'],
    [73, 14, 'conveyor mystery'], [74, 15, 'tape paw'], [76, 13, 'paw lock'],
    [79, 16, 'tape paw lock'], [80, 13, 'tape paw'], [82, 15, 'conveyor mystery'],
];
const variants = new Set();
for (let id = 61; id <= 1140; id++) {
    const level = config.getLevelConfig(id);
    const expected = shelfCycle.find(([first]) => first === 61 + (id - 61) % 24);
    assert.equal(level.mode === 'shelf', !!expected, 'shelf cadence ' + id);
    if (!expected) continue;
    const [, itemTypes, flags] = expected;
    assert.deepEqual(level.shelf, {
        rows: 4, cols: 3, layers: 3, timeLimit: 200, itemTypes, triplesPerType: 2,
        hasOrders: true, hasGoldenItems: true, hasTape: flags.includes('tape'),
        hasCatPaw: flags.includes('paw'), hasLockedCabinet: flags.includes('lock'),
        hasConveyor: flags.includes('conveyor'), hasMystery: flags.includes('mystery'),
    }, 'shelf configuration ' + id);
    assert.equal(level.rewardFish, 125 + Math.min(35, Math.floor((id - 60) / 3)));
    assert.deepEqual(config.getLevelConfig(id), level);
    variants.add(JSON.stringify(level.shelf));
}
assert.equal(variants.size, 12);
console.log('PASS 540 endless shelves: 12 configurations, stable retries, cadence and rewards');

{
    const original = save.data;
    save.data = save.createDefault();
    const guide = modules.UIHelper.createGuideHand;
    let path;
    modules.UIHelper.createGuideHand = (_, ...points) => { path = points; return node('guide'); };
    const g = new ShelfSortGame(node('parent'), config.getLevelConfig(1), {});
    const rows = g.slots.map(s => s.layers[0]);
    const at = (s, i) => [s.x + (i - 1) * (s.w - 18) / 3, s.y];
    const check = (board, src, dst) => {
        g.clearTutorial();
        board.forEach((r,i) => g.slots[i].layers[0] = r);
        g.spawnTutorialHand();
        assert.deepEqual(path, [...at(g.slots[src],0), ...at(g.slots[dst],2)]);
    };
    check([['a','b','c'],['a','c',null],['a','b',null],['b','c',null]],0,1);
    check([['a','b','c'],['c','b',null],['a','a',null],['b','c',null]],0,2);
    rows.forEach((r,i) => g.slots[i].layers[0] = r);
    g.useShuffle();
    assert(!g.guideHandNode);
    modules.UIHelper.createGuideHand = guide;
    for (const [id, tip] of [[2,'前排'],[5,'胶带'],[9,'盲盒'],[10,'猫爪'],[14,'右移']]) {
        const shelf = new ShelfSortGame(node('parent'), config.getLevelConfig(id), {});
        assert(shelf.openingTip().includes(tip));
        assert(shelf.pausedByBuffModal);
        save.data.completedLevels.push(id);
        assert.equal(shelf.openingTip(), '');
    }
    save.data = original;
    console.log('PASS introductory shelf cues and replay');
}

// Exercise the generated boards before stubbing board creation for the timer-only suite.
for (const [id, itemTypes] of shelfCycle) {
    const g = new ShelfSortGame(node('parent'), config.getLevelConfig(id), {});
    assert.equal(g.remainingTriples, itemTypes * 2);
    assert(g.illustrated && g.rotatingArt.backdrop.startsWith('textures/a'));
    if (id === 61) {
        assert.equal(g.rotatingArt.backdrop, 'textures/a2/cafe');
        assert.equal(g.cubbyTexture, 'textures/a5/walnut');
    }
    for (const item of config.ITEMS) {
        assert.equal(g.displayItem(item.id).name, item.name);
        assert.equal(g.displayItem(item.id).texture, 'textures/a5/goods_' + item.id);
    }
    assert.equal(g.slots.length, 12);
    assert(g.currentOrderItem && g.goldenItemIds.size === 1);
    assert.equal(g.slots.some(s => s.taped), g.cfg.hasTape);
    assert.equal(g.slots.some(s => s.lockCount === 2), g.cfg.hasLockedCabinet);
    assert.equal(g.slots.some(s => s.mysteryMask.some(Boolean)), g.cfg.hasMystery);
    assert.equal(!!g.conveyorWarning, g.cfg.hasConveyor);
    if (id === 80) {
        save.data.winStreak = 3;
        g.applySelectedBuff({ id: 'extra_time', name: 'extra time' });
        const source = g.slots.find(s => !g.blocked(s) && s.layers[0].some(Boolean));
        g.press = { id: 1, slot: source, pos: source.layers[0].findIndex(Boolean) };
        g.draggingNode = node('Lift');
        settle();
        assert(!g.press && !g.draggingNode, 'opening auto-pack changed the board during a drag');
        assert.equal(g.timeLeft, 235);
        assert.equal(g.remainingTriples, itemTypes * 2 - 2);
        save.data.winStreak = 0;
        continue;
    }
    buttons.get('跳过祝福')();
    if (id === 79) {
        assert.equal(g.propLabels.magnet.string, '2');
        const sounds = [];
        const audio = modules.AudioManager.AudioManager.instance;
        audio.playSfx = name => sounds.push(name);
        const tape = g.slots.find(s => s.taped);
        g.tapObstacle(tape);
        assert(!tape.taped);
        assert.deepEqual(sounds, ['shelf_peel']);
        g.spawnCatPawMischief();
        const paw = g.slots.find(s => s.pawBlocked);
        g.tapObstacle(paw);
        assert(!paw.pawBlocked);
        const lock = g.slots.find(s => s.lockCount);
        g.useMagnet();
        assert.equal(lock.lockCount, 1);
        assert.equal(g.propLabels.magnet.string, '1');
        g.update(0.3);
        g.useMagnet();
        assert.equal(lock.lockCount, 0);
        assert.equal(g.propLabels.magnet.string, '0');
        config.REWARDED_ADS_ENABLED = true;
        g.refreshPropBadges();
        assert.equal(g.propLabels.magnet.string, '广告');
        config.REWARDED_ADS_ENABLED = false;
        assert.equal(sounds.at(-1), 'shelf_latch');
        assert(!sounds.includes('sfx_win'));
        audio.playSfx = noop;
    }
    if (!g.cfg.hasConveyor) continue;
    // Control just the top fronts so the same drag and mystery location work on any shuffle.
    const [src, dst, last] = g.slots;
    src.layers[0] = ['milk', 'jam_jar', 'milk'];
    src.mysteryMask = [true, false, false];
    dst.layers[0] = ['milk', null, 'milk'];
    dst.mysteryMask = [false, false, false];
    last.layers[0] = ['jam_jar', 'milk', 'milk'];
    last.mysteryMask = [false, false, false];
    g.uiPosToLocal = e => new Vec(e.x, e.y);
    const from = pointer(g, src.x, src.y), to = pointer(g, dst.x, dst.y);
    const beforeBonus = g.extraBonusFish;
    const before = g.captureSnapshot();
    g.update(6.7);
    assert(!g.conveyorWarning.active);
    g.showNotice('已取消，未使用道具', 4, 'ad-cancel');
    assert(g.noticePanel.active);
    g.update(0.1);
    assert(g.conveyorWarning.active && !g.noticePanel.active);
    g.onTouchStart(from);
    g.onTouchMove(to);
    assert(g.draggingNode);
    g.update(3);
    assert(g.noticeTime > 0 && !g.noticePanel.active);
    assert.deepEqual(g.captureSnapshot(), before);
    assert.equal(g.conveyorTimer, 6.8);
    g.onTouchEnd(to);
    assert.equal(dst.layers[0][1], 'jam_jar');
    assert.equal(g.extraBonusFish, beforeBonus + 2);
    g.useUndo();
    assert.equal(g.extraBonusFish, beforeBonus, 'undo must reverse a mystery reward');
    assert(!g.rewardPill.active);
    assert.deepEqual(g.captureSnapshot(), before);
    g.executeMove(last.index, 0, dst.index, 1);
    assert.equal(g.history.length, 1);
    const ready = g.captureSnapshot();
    g.update(2);
    assert(!g.conveyorWarning.active && !g.history.length && !g.press && !g.draggingNode);
    const after = g.captureSnapshot();
    assert.deepEqual(after.slots.slice(0, 3), [ready.slots[2], ready.slots[0], ready.slots[1]]);
    assert.deepEqual(after.slots.slice(3), ready.slots.slice(3));
}
console.log('PASS generated shelves: obstacles, streak, props, warning, drag pause, undo and mystery rotation');

{
    const previous = save.data;
    save.data = save.createDefault();
    const g = new ShelfSortGame(node('parent'), config.getLevelConfig(10), {});
    g.pausedByBuffModal = false;
    g.cfg = { ...g.cfg, hasOrders: true, hasCatPaw: false };
    g.goldenItemIds.clear();
    g.currentOrderItem = 'milk';
    g.feverEnergy = 50;
    const [a, b] = g.slots;
    a.layers = [['milk', 'milk', 'milk']];
    b.layers = [['jam_jar', null, null]];
    g.checkSlotMatch(a);
    assert.equal(g.feverTimeLeft, 8, 'VIP energy crossing 100 must start fever immediately');
    for (const slot of g.slots) {
        slot.layers = [['milk', null, null]];
        slot.mysteryMask = [false, false, false];
        slot.taped = slot.pawBlocked = false;
        slot.lockCount = 0;
    }
    save.data.props.shuffle = 1;
    g.useShuffle();
    assert.equal(save.data.props.shuffle, 1, 'identical visible items cannot be shuffled');
    b.layers[0][0] = 'jam_jar';
    const random = Math.random;
    try {
        Math.random = () => 0.99999; // Fisher-Yates keeps every product in place.
        g.useShuffle();
        assert.equal(save.data.props.shuffle, 0);
        assert.equal(b.layers[0][0], 'milk', 'a paid shuffle must change the board');
        assert.equal(g.slots.filter(s => s.layers[0][0] === 'jam_jar').length, 1);
        save.data.props.shuffle = 1;
        g.feedbackTime += 1;
        a.layers[0] = ['milk', 'milk', 'jam_jar'];
        g.useShuffle();
        assert.deepEqual(a.layers[0], ['milk', 'jam_jar', 'milk']);
    } finally { Math.random = random; }
    assert.equal(save.data.props.shuffle, 0);
    const assets = modules.AssetManager.AssetManager;
    const originalLoad = assets.loadSpriteFrame;
    const portrait = { isValid: true };
    const pending = [];
    g.mascotCatNode = { isValid: true, getComponent: () => portrait };
    assets.loadSpriteFrame = (path, done) => pending.push({path, done});
    try {
        for (const cat of ['cat_orange', 'cat_calico']) {
            save.data.unlockedCats = [cat];
            g.pickNextOrder();
        }
        const cats = pending.filter(r => r.path.startsWith('textures/cats/'));
        assert.equal(cats.length, 2);
        cats[1].done('current');
        cats[0].done('old');
        assert.equal(portrait.spriteFrame, 'current', 'a delayed VIP portrait must not replace the next customer');
    } finally { assets.loadSpriteFrame = originalLoad; }
    save.data = previous;
}

{
    const previous = save.data;
    save.data = save.createDefault();
    const g = new ShelfSortGame(node('parent'), config.getLevelConfig(14), {});
    g.pausedByBuffModal = false;
    for (const slot of g.slots) {
        slot.layers = [[null, null, null]];
        slot.mysteryMask = [false, false, false];
        slot.taped = slot.pawBlocked = false;
        slot.lockCount = 0;
    }
    const [a, b] = g.slots;
    a.layers = [['milk','milk','jam_jar']];
    b.layers = [['milk','jam_jar','jam_jar']];
    b.lockCount = 1;
    g.checkWinOrDeadlock();
    assert.equal(b.lockCount, 0, 'mixed leftovers cannot unlock the final cabinet');
    b.lockCount = 1;
    a.layers.push(['milk','milk','milk']);
    g.checkWinOrDeadlock();
    assert.equal(b.lockCount, 1, 'reachable deeper layers still count');
    for (const slot of g.slots) slot.layers = [['milk','jam_jar','tuna_can']];
    b.layers[0][0] = null;
    g.checkWinOrDeadlock();
    assert.equal(b.lockCount, 0, 'the last empty space is locked');
    b.layers[0][0] = 'milk';
    g.history = [g.captureSnapshot()];
    const count = save.data.props.shuffle;
    g.useShuffle();
    g.shiftConveyorRow();
    assert.equal(save.data.props.shuffle, count);
    assert.equal(g.history.length, 1, 'keep last undo on a full board');
    save.data = previous;
    console.log('PASS inaccessible triples, locked vacancy and full-board undo');
}
for (const level of config.LEVELS.filter(l => l.packing)) {
    const g = packing(level.id);
    const rotate = g.rotateMatrix.bind(g);
    let rotations = 0;
    g.rotateMatrix = shape => { rotations++; return rotate(shape); };
    assert(g.solveBoard(false));
    assert(rotations <= 4 * g.pieces.length, 'compute rotations once per piece');
}
const shelf = ShelfSortGame.prototype;
for (const fn of ['generateAndBuildBoard','spawnTutorialHand','bindGlobalTouch','applyWinStreakOpeningBoost',
    'checkWinOrDeadlock','updateFeverBar']) shelf[fn] = noop;
{
    const ads = [];
    const g = new ShelfSortGame(node('parent'), config.getLevelConfig(64), {
        onWatchAd: (_, ok, cancel) => ads.push({ ok, cancel }),
    });
    buttons.get('跳过祝福')();
    save.data.props.magnet = 0;
    const before = g.timeLeft;
    let actions = 0;
    const use = () => g.consumeOrAd('magnet', '魔法打包', () => actions++);
    use();
    assert(!ads.length && !g.waitingForAd && !actions);
    assert.equal(save.data.props.magnet, 0);
    config.REWARDED_ADS_ENABLED = true;
    g.propReadyAt.magnet = 0;
    use();
    g.update(60);
    use();
    assert.equal(g.timeLeft, before);
    assert.equal(ads.length, 1);
    ads[0].cancel();
    g.update(0.4);
    use();
    ads[0].ok();
    assert(g.waitingForAd && !actions);
    ads[1].ok();
    ads[1].ok();
    assert.equal(actions, 1);
    assert.equal(save.data.props.magnet, 0);
    assert.equal(g.timeLeft, before - 0.4);
    config.REWARDED_ADS_ENABLED = false;
}
const shelves = [...config.LEVELS.filter(l => l.shelf), daily, ...shelfCycle.map(([id]) => config.getLevelConfig(id))];
for (const level of shelves) {
    const game = new ShelfSortGame(node('parent'), level, { onLose: noop });
    if (!level.shelf.timeLimit) {
        assert.equal(game.timerLabel, null);
        game.update(100);
        assert(!game.finished);
        continue;
    }
    const time = level.shelf.timeLimit;
    const label = t => Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
    assert.equal(game.timerLabel.string, label(time));
    game.currentOrderItem = 'milk';
    game.orderTimeLeft = 28;
    game.update(30);
    assert.deepEqual([game.timeLeft, game.orderTimeLeft, game.conveyorTimer], [time, 28, 0]);
    game.currentOrderItem = null;
    buttons.get('跳过祝福')();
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
