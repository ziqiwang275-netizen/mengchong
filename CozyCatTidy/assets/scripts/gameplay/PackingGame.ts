import {
    BlockInputEvents,
    Color,
    EventTouch,
    Graphics,
    Label,
    Node,
    Tween,
    tween,
    UITransform,
    Vec2,
    Vec3,
} from 'cc';
import { AudioManager } from '../core/AudioManager';
import { getChapterTheme, openingBackdrop, stageArt, displayGoods } from '../core/GameConfig';
import { SaveManager } from '../core/SaveManager';
import { LevelDef, PackingLevelConfig, PackingPieceDef } from '../core/Types';
import {
    COLORS,
    pin, gestureDistance, showPopup, retirePopup,
    createCozyButton,
    createGuideHand,
    createLabel,
    createSpriteNode,
    createUINode,
    createLevelHeading, createCatNote, drawToolTray, bindButtonPress, touchTarget,
    drawRoundedPanel,
    ensureUITransform,
    spawnFloatText,
    spawnSparkles,
} from '../ui/UIHelper';
import { GameplayCallbacks } from './ShelfSortGame';

const DRAG_LIFT_PX = 21;
const TRAY_Y = -246;
const ROW_OFFSET = 70;
// Zero-based top-row starts that leave a full solution with the first piece unrotated.
const FIRST_GUIDE_COL: Partial<Record<number, number>> = { 28: 2, 38: 2, 43: 4, 53: 1 };

interface PieceState {
    def: PackingPieceDef;
    shape: number[][];
    placed: boolean;
    gridCol: number;
    gridRow: number;
    trayX: number;
    trayY: number;
    slotWidth: number;
    node: Node;
}

export class PackingGame {
    private root: Node;
    private level: LevelDef;
    private readonly illustrated: boolean;
    private readonly boxArt: NonNullable<ReturnType<typeof stageArt>>['box'];
    private cfg: PackingLevelConfig;
    private cbs: GameplayCallbacks;

    private gridLayer: Node;
    private pieceLayer: Node;
    private fxLayer: Node;
    private hudLayer: Node;

    private cellSize = 88;
    private gridOriginX = 0;
    private gridOriginY = 0;
    private previewGfx: Graphics;
    private hintGfx: Graphics;

    private pieces: PieceState[] = [];
    private dragging: PieceState | null = null;
    private touchStartPt = new Vec2();
    private didDragMove = false;
    private touchId: number | null = null;
    private finished = false;
    private inSealCeremony = false;
    private sealCompleted = false;
    private boxW = 0;
    private boxH = 0;
    private readonly BOX_CENTER_Y = 204;
    private displayedSecond = -1;
    private timeLeft = 0;
    private timerLabel: Label | null = null;
    private progressLabel: Label | null = null;
    private packingTip: Label | null = null;
    private guideHandNode: Node | null = null;
    private placedHistory: PieceState[] = [];
    private hintBusy = false;
    private hintTitle: Label;
    private hintCost: Label;

    constructor(parent: Node, level: LevelDef, cbs: GameplayCallbacks) {
        this.level = level;
        const backdrop = openingBackdrop(level);
        this.illustrated = !!backdrop;
        this.boxArt = stageArt(level)?.box;
        this.cfg = level.packing!;
        this.cbs = cbs;
        this.timeLeft = this.cfg.timeLimit;

        this.root = createUINode('PackingGame', parent);
        ensureUITransform(this.root, 720, 1280);

        createSpriteNode(this.root, backdrop || getChapterTheme(level.id).bgTexture, 720, 1280, 0, 0);

        this.gridLayer = createUINode('GridLayer', this.root);
        this.pieceLayer = createUINode('PieceLayer', this.root);
        this.fxLayer = createUINode('FxLayer', this.root);
        this.hudLayer = createUINode('HudLayer', this.root);

        // Keep the landing outline visible over the lifted piece.
        const previewNode = createUINode('PreviewGfx', this.fxLayer);
        this.previewGfx = previewNode.addComponent(Graphics);

        const hintNode = createUINode('HintGfx', this.gridLayer);
        this.hintGfx = hintNode.addComponent(Graphics);

        this.buildHUD();
        this.buildGridAndPieces();
        this.bindTouch();
        this.updateProgressLabel();
        if (this.pieces.length > 0) {
            const first = this.pieces[0];
            // Pick a guaranteed open (non-blocked) target cell near the crate center for the animated finger
            const blockedList = this.cfg.blockedCells || [];
            const isBlk = (rr: number, cc: number) => blockedList.some(([br, bc]) => br === rr && bc === cc);
            let targetR = Math.min(1, this.cfg.gridRows - 1);
            let targetC = Math.min(1, this.cfg.gridCols - 1);
            outer: for (let r = 0; r < this.cfg.gridRows; r++) {
                for (let c = 0; c < this.cfg.gridCols; c++) {
                    if (!isBlk(r, c)) {
                        targetR = r;
                        targetC = c;
                        if (r >= 1 && c >= 1) break outer;
                    }
                }
            }
            let targetX = this.gridOriginX + (targetC + 0.5) * this.cellSize;
            let targetY = this.gridOriginY - (targetR + 0.5) * this.cellSize;
            const firstCol = level.isDailyChallenge ? undefined : FIRST_GUIDE_COL[level.id];
            if (firstCol !== undefined) {
                targetX = this.gridOriginX + (firstCol + first.shape[0].length / 2) * this.cellSize;
                targetY = this.gridOriginY - first.shape.length / 2 * this.cellSize - gestureDistance(DRAG_LIFT_PX);
            }
            this.guideHandNode = createGuideHand(this.fxLayer, first.trayX, first.trayY, targetX, targetY);
        }
    }

    private updateProgressLabel(): void {
        if (!this.progressLabel) return;
        const done = this.pieces.filter(p => p.placed).length;
        this.progressLabel.string = `已装箱 ${done} / ${this.pieces.length} 件`;
    }

    public destroy(): void {
        this.finished = true;
        for (const p of this.pieces) Tween.stopAllByTarget(p.node);
        if (this.root && this.root.isValid) {
            this.root.destroy();
        }
    }

    public revive(): void {
        this.finished = false;
        this.timeLeft = Math.max(this.timeLeft, 0) + 45;
        spawnSparkles(this.fxLayer, 0, this.BOX_CENTER_Y, 20, '#FFD452');
        spawnFloatText(this.fxLayer, '保住连胜 · 加时 45 秒', 0, 320, new Color(218, 92, 46, 255), 23);
    }

    public update(dt: number): void {
        if (this.finished || this.inSealCeremony || this.hintBusy) return;
        if (this.cfg.timeLimit > 0) {
            this.timeLeft -= dt;
            if (this.timeLeft <= 0) {
                this.timeLeft = 0;
                this.cancelGesture();
                this.finished = true;
                this.cbs.onLose('快递车要出发啦！');
            }
            this.refreshClock();
        }
    }

    private refreshClock(): void {
        const sec = Math.ceil(this.timeLeft);
        if (!this.timerLabel || this.displayedSecond === sec) return;
        this.displayedSecond = sec;
        this.timerLabel.string = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
    }

    private buildHUD(): void {
        const header = createLevelHeading(this.hudLayer, this.level.title, () => {
            if (!this.finished) this.cbs.onBackHome();
        }, this.cfg.timeLimit > 0 ? 'timer' : 'relax');
        this.progressLabel = header.progress;
        this.timerLabel = header.timer;
        if (this.timerLabel) this.refreshClock();

        // Keep the cat below the pieces, out of the drag path even on short screens.
        const { note } = createCatNote(this.hudLayer, 'PackingNote', true);
        note.setPosition(0, -458, 0);
        pin(note, -0.42);
        this.packingTip = createLabel(note, this.boxArt
            ? '避开隔柱，填满保温格 · 轻点旋转 90°'
            : '拖入木箱填满每格 · 轻点旋转 90°', 26, COLORS.textDark, 60, 0, true, 494);

        const bar = createUINode('BottomBar', this.hudLayer);
        bar.setPosition(0, -569, 0);
        pin(bar, -0.85);
        drawToolTray(bar, 132);
        const action = (text: string, icon: string, x: number, run: () => void) => {
            const btn = createUINode('Btn_' + text, bar);
            btn.setPosition(x, 0, 0);
            touchTarget(btn, 180, 86);
            createSpriteNode(btn, 'textures/a5/' + icon, 52, 50, 0, 15);
            createLabel(btn, text, 25, COLORS.textDark, 0, -26);
            bindButtonPress(btn, run);
        };
        action('撤回一件', 'prop_undo', -214, () => this.undoLast());
        action('全部取出', 'prop_extraSlot', 214, () => this.resetAll());
        const hint = createCozyButton(bar, '', 220, 82, COLORS.gold,
            () => this.showHint(), 0, 0, 27, COLORS.textDark, false, 86);
        this.hintTitle = hint.getComponentInChildren(Label)!;
        this.hintTitle.node.setPosition(0, 16, 0);
        this.hintCost = createLabel(hint, '', 22, COLORS.outline, 0, -15, false, 202);
        this.refreshHintButton();
    }

    private refreshHintButton(): void {
        const left = SaveManager.instance.data.props.shuffle;
        this.hintTitle.string = left > 0 ? '智能提示' : '看广告获提示';
        this.hintCost.string = left > 0 ? `洗牌 −1 · 剩余 ${left}` : '洗牌剩余 0';
    }

    private buildGridAndPieces(): void {
        const { gridCols, gridRows } = this.cfg;
        // Leave room between a five-row crate, the sign and the two-row tray.
        this.cellSize = Math.min(96, Math.floor(470 / gridCols), Math.floor(450 / gridRows));

        const boxW = gridCols * this.cellSize;
        const boxH = gridRows * this.cellSize;
        this.boxW = boxW;
        this.boxH = boxH;
        const boxCenterY = this.BOX_CENTER_Y;

        this.gridOriginX = -boxW / 2;
        this.gridOriginY = boxCenterY + boxH / 2; // Top-left of grid

        // Cozy chapter-themed suitcase frame
        const theme = getChapterTheme(this.level.id);
        const frameCol = new Color();
        Color.fromHEX(frameCol, theme.cabinetHex);
        const slotCol = new Color();
        Color.fromHEX(slotCol, theme.slotBgHex);

        const boxFrame = createUINode('SuitcaseBox', this.gridLayer);
        boxFrame.setPosition(0, boxCenterY, 0);
        drawRoundedPanel(boxFrame, boxW + 52, boxH + 52, 28, frameCol, COLORS.outline, 5, true);
        const inner = createUINode('InnerBox', boxFrame);
        drawRoundedPanel(inner, boxW + 14, boxH + 14, 16, slotCol, COLORS.outline, 3, false);
        if (this.illustrated) {
            createSpriteNode(boxFrame, this.boxArt?.liner ?? 'textures/a2/box', boxW + 82, boxH + 82);
            // Keep the pink fabric rim outside the open slots.
            if (!this.boxArt) {
                const liner = createUINode('Linen', boxFrame);
                drawRoundedPanel(liner, boxW + 10, boxH + 10, 14,
                    new Color(229, 185, 138, 232), new Color(165, 100, 58, 184), 3, false);
            }
        }

        // Draw grid cells (including Fixed Wooden Divider Pillars & Insulated Bonus Cell!)
        const blockedSet = new Set((this.cfg.blockedCells || []).map(([br, bc]) => `${br},${bc}`));
        const insCell = this.cfg.insulatedCell;

        const gNode = createUINode('Cells', this.gridLayer);
        const g = gNode.addComponent(Graphics);
        for (let r = 0; r < gridRows; r++) {
            for (let c = 0; c < gridCols; c++) {
                const cx = this.gridOriginX + c * this.cellSize;
                const cy = this.gridOriginY - (r + 1) * this.cellSize;
                const isBlocked = blockedSet.has(`${r},${c}`);
                const isInsulated = insCell && insCell[0] === r && insCell[1] === c;

                if (this.boxArt && (isBlocked || isInsulated)) {
                    const size = this.cellSize - 6;
                    const x = cx + this.cellSize / 2, y = cy + this.cellSize / 2;
                    createSpriteNode(gNode, isBlocked ? 'textures/a5/pillar' : 'textures/a5/ice', size, size, x, y);
                    if (isBlocked) createLabel(gNode, '隔柱', 20, COLORS.cream, x, y, true);
                    else createLabel(gNode, '保温', 21, new Color(14, 72, 80), x, y - 17, true);
                    continue;
                }
                if (isBlocked) {
                    // Raised dark-oak wooden divider pillar!
                    g.fillColor = COLORS.woodDark;
                    g.roundRect(cx + 4, cy + 4, this.cellSize - 8, this.cellSize - 8, 12);
                    g.fill();
                    g.fillColor = new Color(158, 112, 74, 255);
                    g.roundRect(cx + 12, cy + 12, this.cellSize - 24, this.cellSize - 24, 8);
                    g.fill();
                    g.strokeColor = COLORS.outline;
                    g.lineWidth = 3.5;
                    g.roundRect(cx + 4, cy + 4, this.cellSize - 8, this.cellSize - 8, 12);
                    g.stroke();
                    createLabel(gNode, '隔柱', 21, COLORS.cream, cx + this.cellSize / 2, cy + this.cellSize / 2, true);
                } else {
                    g.fillColor = this.boxArt?.silk
                        ? new Color(255, 245, 235, (r + c) % 2 ? 203 : 116)
                        : this.boxArt
                        ? new Color(239, 252, 255, (r + c) % 2 ? 215 : 132)
                        : this.illustrated
                        ? new Color(255, 246, 220, (r + c) % 2 ? 228 : 175)
                        : isInsulated
                        ? new Color(214, 246, 238, 255)
                        : (r + c) % 2 === 0
                            ? new Color(245, 226, 198, 255)
                            : new Color(238, 218, 188, 255);
                    g.roundRect(cx + 4, cy + 4, this.cellSize - 8, this.cellSize - 8, 10);
                    g.fill();
                    g.strokeColor = this.boxArt?.silk ? new Color(175, 93, 78, 158)
                        : this.boxArt || isInsulated ? new Color(88, 184, 162, 220) : new Color(165, 100, 58, 135);
                    g.lineWidth = isInsulated ? 3 : 2;
                    g.roundRect(cx + 4, cy + 4, this.cellSize - 8, this.cellSize - 8, 10);
                    g.stroke();
                    if (isInsulated) {
                        createLabel(gNode, '保温', 14, new Color(56, 148, 132, 255), cx + this.cellSize / 2, cy + this.cellSize / 2, true);
                    }
                }
            }
        }

        const tray = createUINode('Tray', this.gridLayer);
        tray.setPosition(0, TRAY_Y, 0);
        drawToolTray(tray, 328);

        // Keep the chapter decorations on the seam, clear of all four columns.
        const seam = createUINode('TrayLining', tray).addComponent(Graphics);
        seam.strokeColor = new Color(171, 99, 53, 116);
        seam.lineWidth = 2;
        for (let x = -264; x < 264; x += 24) {
            seam.moveTo(x + 5, 0);
            seam.lineTo(x + 19, 0);
        }
        seam.stroke();
        const art = stageArt(this.level);
        if (this.illustrated) {
            const trim = art?.observatory ? ['a6/observatory/yarn_ball', 'a6/observatory/bell']
                : art?.cinema ? ['a6/cinema/book', 'a6/cinema/yarn_ball']
                : art?.studio ? ['a6/studio/gift_box', 'a6/studio/yarn_ball']
                : art?.music ? ['a6/music/clef', 'a6/music/book']
                : art?.library ? ['a6/library/quill', 'a6/library/book']
                : art?.flowerShop ? ['a6/rose', 'a6/rose']
                : this.boxArt?.silk ? ['a5/petal', 'a5/petal']
                : !this.boxArt ? ['a2/bow', 'a2/bow'] : [];
            trim.forEach((texture, i) => {
                const side = i === 0 ? -1 : 1;
                const deco = createSpriteNode(tray, 'textures/' + texture, 34, 34, 302 * side, 0);
                if (art?.flowerShop) deco.angle = -side * 25;
            });
        }
        // Spawn pieces in neat 2-row tray layout with adaptive scale so wide 4x1 pieces never clip tray edges
        const count = this.cfg.pieces.length;
        const perRow = Math.ceil(count / 2);
        this.cfg.pieces.forEach((pDef, idx) => {
            const row = Math.floor(idx / perRow);
            const col = idx % perRow;
            const colsInThisRow = row === 0 ? perRow : count - perRow;
            const spacingX = 588 / colsInThisRow;
            const tx = -((colsInThisRow - 1) * spacingX) / 2 + col * spacingX;
            const ty = TRAY_Y + (row === 0 ? ROW_OFFSET : -ROW_OFFSET);

            const pNode = createUINode(`Piece_${pDef.id}`, this.pieceLayer);
            pNode.setPosition(tx, ty, 0);

            const state: PieceState = {
                def: pDef,
                shape: pDef.shape.map(r => [...r]),
                placed: false,
                gridCol: -1,
                gridRow: -1,
                trayX: tx,
                trayY: ty,
                slotWidth: spacingX,
                node: pNode,
            };
            this.pieces.push(state);
            this.renderPieceVisual(state, this.getTrayScale(state));
        });
    }

    private getTrayScale(piece: PieceState): number {
        // A four-cell bar must still fit its own slot after rotation or conflict recovery.
        const tileSize = Math.min(62, (piece.slotWidth - 12) / piece.shape[0].length,
            (ROW_OFFSET * 2 - 12) / piece.shape.length);
        return tileSize / this.cellSize;
    }

    private renderPieceVisual(piece: PieceState, scaleFactor: number): void {
        piece.node.destroyAllChildren();
        piece.node.removeAllChildren();
        const rows = piece.shape.length;
        const cols = piece.shape[0].length;
        const cs = this.cellSize;
        const totalW = cols * cs;
        const totalH = rows * cs;
        ensureUITransform(piece.node, totalW, totalH);

        const gNode = createUINode('ShapeGfx', piece.node);
        const g = gNode.addComponent(Graphics);
        const fillCol = new Color();
        Color.fromHEX(fillCol, piece.def.colorHex);
        const edge = new Color(fillCol.r * 0.36 + 56, fillCol.g * 0.36 + 29, fillCol.b * 0.36 + 18);
        const thread = new Color(255, 251, 222, 240);
        fillCol.r = fillCol.r * 0.88 + 30;
        fillCol.g = fillCol.g * 0.88 + 25;
        fillCol.b = fillCol.b * 0.88 + 19;

        let sumX = 0;
        let sumY = 0;
        let cellCount = 0;
        const occupied: [number, number][] = [];

        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                if (piece.shape[r][c] !== 1) continue;
                const x = -totalW / 2 + c * cs;
                const y = totalH / 2 - (r + 1) * cs;
                sumX += x + cs / 2;
                sumY += y + cs / 2;
                cellCount++;
                if (this.illustrated) occupied.push([x + cs / 2, y + cs / 2]);

                // Join adjacent cells into one padded parcel. Only its outside edges
                // get thread, so a turn never changes which cells look connected.
                const left = piece.shape[r][c - 1], right = piece.shape[r][c + 1];
                const above = piece.shape[r - 1]?.[c], below = piece.shape[r + 1]?.[c];
                const x0 = x + (left ? 0 : 4), x1 = x + cs - (right ? 0 : 4);
                const y0 = y + (below ? 0 : 4), y1 = y + cs - (above ? 0 : 4);
                const radius = cs * 0.15;
                g.fillColor = COLORS.shadow;
                g.roundRect(x0, y0 - 4, x1 - x0, y1 - y0, radius);
                g.fill();
                g.fillColor = fillCol;
                g.roundRect(x0, y0, x1 - x0, y1 - y0, radius);
                g.fill();
                g.strokeColor = edge;
                g.lineWidth = 3.6;
                g.roundRect(x0, y0, x1 - x0, y1 - y0, radius);
                g.stroke();

                g.strokeColor = thread;
                g.lineWidth = 3;
                for (let i = 0; i < 4; ++i) {
                    const a = cs * (0.19 + 0.17 * i), b = a + cs * 0.11;
                    if (!above) { g.moveTo(x + a, y1 - 8); g.lineTo(x + b, y1 - 8); }
                    if (!below) { g.moveTo(x + a, y0 + 8); g.lineTo(x + b, y0 + 8); }
                    if (!left) { g.moveTo(x0 + 8, y + a); g.lineTo(x0 + 8, y + b); }
                    if (!right) { g.moveTo(x1 - 8, y + a); g.lineTo(x1 - 8, y + b); }
                }
                g.stroke();
            }
        }

        // Item icon centered on piece centroid
        const item = displayGoods(this.level, piece.def.itemId);
        if (item && cellCount > 0) {
            const cx = sumX / cellCount, cy = sumY / cellCount;
            if (this.illustrated) {
                // Keep the icon inside a real cell even for concave pieces.
                const distance = ([x, y]: [number, number]) => (x - cx) ** 2 + (y - cy) ** 2;
                const [x, y] = occupied.reduce((a, b) => distance(a) <= distance(b) ? a : b);
                createSpriteNode(piece.node, item.texture, cs * 0.85, cs * 0.85, x, y);
            } else {
                createSpriteNode(piece.node, item.texture, cs * 0.78, cs * 0.78, cx, cy);
            }
        }

        piece.node.setScale(scaleFactor, scaleFactor, 1);
    }

    private rotateMatrix(mat: number[][]): number[][] {
        const rows = mat.length;
        const cols = mat[0].length;
        const res: number[][] = [];
        for (let c = 0; c < cols; c++) {
            const nr: number[] = [];
            for (let r = rows - 1; r >= 0; r--) {
                nr.push(mat[r][c]);
            }
            res.push(nr);
        }
        return res;
    }

    private bindTouch(): void {
        this.root.on(Node.EventType.TOUCH_START, this.onTouchStart, this);
        this.root.on(Node.EventType.TOUCH_MOVE, this.onTouchMove, this);
        this.root.on(Node.EventType.TOUCH_END, this.onTouchEnd, this);
        this.root.on(Node.EventType.TOUCH_CANCEL, this.onTouchCancel, this);
    }

    private toLocal(e: EventTouch): Vec2 {
        const uiLoc = e.getUILocation();
        const tf = this.root.getComponent(UITransform)!;
        const p = tf.convertToNodeSpaceAR(new Vec3(uiLoc.x, uiLoc.y, 0));
        return new Vec2(p.x, p.y);
    }

    private hitTestPiece(pt: Vec2): PieceState | null {
        // Score solid cells, not the empty corners of L/T shapes. An actual
        // cell always wins over another piece's padded touch rectangle.
        let best: PieceState | null = null;
        let nearest = Infinity;
        for (const p of this.pieces) {
            const pos = p.node.position;
            const cw = this.cellSize * p.node.scale.x;
            const ch = this.cellSize * p.node.scale.y;
            const pad = p.placed ? 0 : Math.max(8, (gestureDistance(44) - Math.min(cw, ch)) / 2);
            for (let r = 0; r < p.shape.length; r++) {
                for (let c = 0; c < p.shape[r].length; c++) {
                    if (!p.shape[r][c]) continue;
                    const x = pos.x + (c + 0.5 - p.shape[0].length / 2) * cw;
                    const y = pos.y - (r + 0.5 - p.shape.length / 2) * ch;
                    const dx = Math.max(0, Math.abs(pt.x - x) - cw / 2);
                    const dy = Math.max(0, Math.abs(pt.y - y) - ch / 2);
                    const d = dx * dx + dy * dy;
                    if (dx > pad || dy > pad || d >= nearest) continue;
                    best = p;
                    nearest = d;
                }
            }
        }
        return best;
    }

    private onTouchStart(e: EventTouch): void {
        if (this.finished || this.inSealCeremony || this.hintBusy || this.dragging || e.target !== this.root) return;
        const pt = this.toLocal(e);
        const hit = this.hitTestPiece(pt);
        if (!hit) return;

        if (this.guideHandNode && this.guideHandNode.isValid) {
            this.guideHandNode.destroy();
            this.guideHandNode = null;
        }

        this.hintGfx.clear();
        this.dragging = hit;
        this.touchId = e.getID();
        this.touchStartPt.set(pt);
        this.didDragMove = false;

        // Bring to front
        Tween.stopAllByTarget(hit.node);
        hit.node.setSiblingIndex(this.pieceLayer.children.length - 1);
        // Keep placement and undo history intact until a valid release.
        AudioManager.instance.playSfx('sfx_pickup', 0.58);
    }

    private onTouchMove(e: EventTouch): void {
        if (!this.dragging || e.getID() !== this.touchId) return;
        const pt = this.toLocal(e);
        if (!this.didDragMove && Vec2.distance(pt, this.touchStartPt) < gestureDistance(7)) return;
        this.didDragMove = true;
        const y = pt.y + gestureDistance(DRAG_LIFT_PX);
        this.dragging.node.setScale(1, 1, 1);
        this.dragging.node.setPosition(pt.x, y, 0);
        this.updateDropPreview(this.dragging, pt.x, y);
    }

    private onTouchCancel(e: EventTouch): void {
        if (this.touchId === e.getID()) this.cancelGesture();
    }

    public cancelGesture(): void {
        const piece = this.dragging;
        if (!piece) return;
        this.dragging = null;
        this.touchId = null;
        this.previewGfx.clear();
        this.restorePiece(piece);
    }

    private restorePiece(piece: PieceState): void {
        if (!piece.placed) {
            this.returnToTray(piece);
            return;
        }
        const x = this.gridOriginX + (piece.gridCol + piece.shape[0].length / 2) * this.cellSize;
        const y = this.gridOriginY - (piece.gridRow + piece.shape.length / 2) * this.cellSize;
        tween(piece.node).to(0.14, { position: new Vec3(x, y, 0), scale: new Vec3(1, 1, 1) },
            { easing: 'quadOut' }).start();
    }

    private onTouchEnd(e: EventTouch): void {
        if (!this.dragging || e.getID() !== this.touchId) return;
        const pt = this.toLocal(e);
        const piece = this.dragging;
        this.dragging = null;
        this.touchId = null;
        this.previewGfx.clear();

        if (!this.didDragMove && Vec2.distance(pt, this.touchStartPt) < gestureDistance(7)) {
            if (piece.placed) {
                piece.placed = false;
                piece.gridCol = piece.gridRow = -1;
                this.placedHistory = this.placedHistory.filter(p => p !== piece);
            }
            // Short tap -> Rotate 90 degrees & neatly return to tray
            piece.shape = this.rotateMatrix(piece.shape);
            AudioManager.instance.playSfx('box_turn');
            const scale = this.getTrayScale(piece);
            this.renderPieceVisual(piece, scale);
            piece.node.setPosition(piece.trayX, piece.trayY, 0);
            piece.node.setScale(scale * 0.85, scale * 1.12, 1);
            tween(piece.node).to(0.14, { scale: new Vec3(scale, scale, 1) }, { easing: 'backOut' }).start();
            this.updateProgressLabel();
            return;
        }

        const snap = this.computeGridSnap(piece, pt.x, pt.y + gestureDistance(DRAG_LIFT_PX));
        if (snap && this.canPlace(piece, snap.col, snap.row)) {
            this.placePieceOnGrid(piece, snap.col, snap.row);
        } else {
            AudioManager.instance.playSfx('box_return');
            this.restorePiece(piece);
        }
    }

    private computeGridSnap(piece: PieceState, cx: number, cy: number): { col: number; row: number } | null {
        const rows = piece.shape.length;
        const cols = piece.shape[0].length;
        const topLeftX = cx - (cols * this.cellSize) / 2;
        const topLeftY = cy + (rows * this.cellSize) / 2;
        const gx = (topLeftX - this.gridOriginX) / this.cellSize;
        const gy = (this.gridOriginY - topLeftY) / this.cellSize;
        const col = Math.round(gx), row = Math.round(gy);
        if (col < -1 || row < -1 || col > this.cfg.gridCols || row > this.cfg.gridRows) return null;
        // Assist a near miss at a seam, never jump across an occupied cell.
        if (!this.canPlace(piece, col, row)) {
            const dx = gx - col, dy = gy - row;
            const edge = 0.35;
            if (Math.abs(dx) >= edge && Math.abs(dx) > Math.abs(dy)
                && this.canPlace(piece, col + Math.sign(dx), row)) return { col: col + Math.sign(dx), row };
            if (Math.abs(dy) >= edge && Math.abs(dy) > Math.abs(dx)
                && this.canPlace(piece, col, row + Math.sign(dy))) return { col, row: row + Math.sign(dy) };
        }
        return { col, row };
    }

    private canPlace(piece: PieceState, col: number, row: number): boolean {
        const rows = piece.shape.length;
        const cols = piece.shape[0].length;
        if (col < 0 || row < 0 || col + cols > this.cfg.gridCols || row + rows > this.cfg.gridRows) {
            return false;
        }
        const occ = this.buildOccupiedGrid(piece);
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                if (piece.shape[r][c] === 1 && occ[row + r][col + c]) {
                    return false;
                }
            }
        }
        return true;
    }

    private buildOccupiedGrid(exclude?: PieceState): boolean[][] {
        const grid: boolean[][] = [];
        for (let r = 0; r < this.cfg.gridRows; r++) {
            grid.push(new Array(this.cfg.gridCols).fill(false));
        }
        // Mark fixed wooden divider pillars as permanently occupied!
        if (this.cfg.blockedCells) {
            for (const [br, bc] of this.cfg.blockedCells) {
                if (br >= 0 && br < this.cfg.gridRows && bc >= 0 && bc < this.cfg.gridCols) {
                    grid[br][bc] = true;
                }
            }
        }
        for (const p of this.pieces) {
            if (!p.placed || p === exclude) continue;
            for (let r = 0; r < p.shape.length; r++) {
                for (let c = 0; c < p.shape[0].length; c++) {
                    if (p.shape[r][c] === 1) {
                        grid[p.gridRow + r][p.gridCol + c] = true;
                    }
                }
            }
        }
        return grid;
    }

    private updateDropPreview(piece: PieceState, cx: number, cy: number): void {
        this.previewGfx.clear();
        const snap = this.computeGridSnap(piece, cx, cy);
        if (!snap) return;
        const ok = this.canPlace(piece, snap.col, snap.row);
        this.previewGfx.strokeColor = ok ? new Color(27, 132, 96) : new Color(190, 50, 44);
        this.previewGfx.lineWidth = 5;
        this.previewGfx.fillColor = ok ? new Color(138, 218, 168, 104) : new Color(242, 118, 118, 88);

        for (let r = 0; r < piece.shape.length; r++) {
            for (let c = 0; c < piece.shape[0].length; c++) {
                if (piece.shape[r][c] !== 1) continue;
                const gc = snap.col + c;
                const gr = snap.row + r;
                if (gc < 0 || gr < 0 || gc >= this.cfg.gridCols || gr >= this.cfg.gridRows) continue;
                const x = this.gridOriginX + gc * this.cellSize;
                const y = this.gridOriginY - (gr + 1) * this.cellSize;
                this.previewGfx.roundRect(x + 5, y + 5, this.cellSize - 10, this.cellSize - 10, 10);
                this.previewGfx.fill();
                this.previewGfx.stroke();
                if (ok) {
                    const mx = x + this.cellSize / 2, my = y + this.cellSize / 2;
                    this.previewGfx.moveTo(mx - 11, my);
                    this.previewGfx.lineTo(mx - 3, my - 8);
                    this.previewGfx.lineTo(mx + 12, my + 9);
                    this.previewGfx.stroke();
                } else {
                    const mx = x + this.cellSize / 2, my = y + this.cellSize / 2;
                    this.previewGfx.moveTo(mx - 10, my - 10);
                    this.previewGfx.lineTo(mx + 10, my + 10);
                    this.previewGfx.moveTo(mx + 10, my - 10);
                    this.previewGfx.lineTo(mx - 10, my + 10);
                    this.previewGfx.stroke();
                }
            }
        }
    }

    private landingSound(id: string): string {
        // Match the visible icon. Endless levels reuse the shapes but show the base goods.
        const art = stageArt(this.level);
        if (art?.studio && (id === 'gift_box' || id === 'yarn_ball')) return 'box_drop_wood';
        if (art?.library && (id === 'candle' || id === 'coffee_pot')) return 'box_drop_tin';
        if (art?.cinema && id === 'pink_can') return 'box_drop_glass';
        if (art?.cinema && (id === 'pudding' || id === 'cushion')) return 'box_drop_paper';
        switch (id) {
            case 'milk': case 'jam_jar': case 'candle': return 'box_drop_glass';
            case 'plant': case 'paw_cup': case 'coffee_pot': return 'box_drop_ceramic';
            case 'tuna_can': case 'pink_can': case 'bell': return 'box_drop_tin';
            case 'book': case 'gift_box': case 'fish_bag': return 'box_drop_paper';
            default: return 'box_drop_soft';
        }
    }

    private placePieceOnGrid(piece: PieceState, col: number, row: number, onSettled?: () => void): void {
        Tween.stopAllByTarget(piece.node);
        const rows = piece.shape.length;
        const cols = piece.shape[0].length;
        const targetX = this.gridOriginX + (col + cols / 2) * this.cellSize;
        const targetY = this.gridOriginY - (row + rows / 2) * this.cellSize;

        const land = () => {
            if (this.finished) return;
            piece.placed = true;
            piece.gridCol = col;
            piece.gridRow = row;
            this.placedHistory = this.placedHistory.filter(p => p !== piece);
            this.placedHistory.push(piece);
            this.updateProgressLabel();
        };
        // A manual drop reserves its cells immediately. A hint is input-locked until it lands.
        if (!onSettled) land();
        const playLanding = AudioManager.instance.delayedEffect(this.landingSound(piece.def.itemId));
        tween(piece.node)
            .to(onSettled ? 0.24 : 0.1, { position: new Vec3(targetX, targetY, 0), scale: new Vec3(1.035, 0.96, 1) }, { easing: 'quadIn' })
            .call(() => {
                if (this.finished) return;
                if (onSettled) land();
                playLanding();
                spawnSparkles(this.fxLayer, targetX, targetY, 5, piece.def.colorHex);
            })
            .to(onSettled ? 0.16 : 0.1, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
            .call(() => onSettled?.())
            .start();

        // Check win -> launch tactile ASMR Tape-Seal & Cat-Sticker Ceremony!
        if (!onSettled && this.pieces.every(p => p.placed)) {
            this.startSealCeremony();
        }
    }

    /**
     * Tactile ASMR Packing Finale Ceremony:
     * Closes the cozy cardboard flaps over the seamlessly packed box, invites the player to swipe/tap
     * to roll golden sealing tape across the seam, and stamps an adorable Cat-Paw Seal Sticker!
     */
    private startSealCeremony(): void {
        if (this.inSealCeremony || this.finished) return;
        this.inSealCeremony = true;
        this.sealCompleted = false;
        if (this.guideHandNode && this.guideHandNode.isValid) {
            this.guideHandNode.destroy();
            this.guideHandNode = null;
        }
        this.previewGfx.clear();
        this.hintGfx.clear();

        if (this.progressLabel) this.progressLabel.string = '全部装好啦！';
        if (this.packingTip) this.packingTip.string = '最后一步，贴好封箱胶带';
        // The timer has stopped. Let the final piece settle before covering the grid.
        const playFold = AudioManager.instance.delayedEffect('box_fold');
        tween(this.root).delay(0.38).call(() => {
            if (this.finished) return;
            playFold();
            this.foldFlaps();
        }).start();
    }

    private foldFlaps(): void {
        if (this.progressLabel) this.progressLabel.string = '准备封箱';

        const overlay = createUINode('SealCeremony', this.fxLayer);
        overlay.setPosition(0, this.BOX_CENTER_Y, 0);

        const flapW = this.boxW + 34;
        const flapH = this.boxH / 2 + 12;

        // Top & bottom cardboard flaps fold shut smoothly!
        const topFlap = createUINode('TopFlap', overlay);
        topFlap.setPosition(0, flapH * 0.925 - 2, 0);
        drawRoundedPanel(topFlap, flapW, flapH, 16, new Color(236, 198, 152, 230), COLORS.outline, 4, false);
        topFlap.setScale(1, 0.15, 1);
        tween(topFlap).to(0.28, { position: new Vec3(0, flapH / 2 - 2, 0), scale: new Vec3(1, 1, 1) }, { easing: 'quadOut' }).start();

        const botFlap = createUINode('BotFlap', overlay);
        botFlap.setPosition(0, -flapH * 0.925 + 2, 0);
        drawRoundedPanel(botFlap, flapW, flapH, 16, new Color(228, 188, 142, 230), COLORS.outline, 4, false);
        botFlap.setScale(1, 0.15, 1);
        tween(botFlap).to(0.28, { position: new Vec3(0, -flapH / 2 + 2, 0), scale: new Vec3(1, 1, 1) }, { easing: 'quadOut' }).start();

        // Interactive golden tape seam button across center of box!
        const seam = createUINode('TapeSeam', overlay);
        // Request the lid while the flaps close so the stamp and lid appear together.
        const lid = this.boxArt ? createSpriteNode(overlay, this.boxArt.lid, this.boxW + 80, this.boxH + 80) : null;
        if (lid) lid.active = false;
        drawRoundedPanel(seam, flapW + 18, 66, 22, COLORS.gold, COLORS.outline, 4, true);
        createLabel(seam, this.illustrated ? '轻划或点击胶带封箱' : '轻划或点击封箱胶带 · 贴猫爪认证！', 21, COLORS.textDark, 0, 1, true, flapW);
        tween(seam)
            .repeatForever(tween().to(0.5, { scale: new Vec3(1.04, 1.04, 1) }).to(0.5, { scale: new Vec3(0.97, 0.97, 1) }))
            .start();

        const completeSeal = () => {
            if (this.sealCompleted) return;
            this.sealCompleted = true;
            this.finished = true;
            if (seam.isValid) seam.destroy();

            AudioManager.instance.playSfx('box_tape');
            const playClasp = AudioManager.instance.delayedEffect('box_clasp');
            const playWin = AudioManager.instance.delayedEffect('sfx_win');
            if (this.progressLabel) this.progressLabel.string = '封箱完成';
            if (this.packingTip) this.packingTip.string = '包裹准备好啦！';

            // Roll golden sealing tape strip cleanly across box!
            const tape = createSpriteNode(overlay, 'textures/asmr/tape_strip', flapW + 24, 54, 0, 0);
            tape.getComponent(UITransform)!.setAnchorPoint(0, 0.5);
            tape.setPosition(-(flapW + 24) / 2, 0, 0);
            tape.setScale(0.05, 1, 1);
            tween(tape).to(0.24, { scale: new Vec3(1, 1, 1) }, { easing: 'quadOut' }).start();

            // Stamp adorable Cat-Paw Certified Seal Sticker!
            tween(overlay)
                .delay(0.24)
                .call(() => {
                    if (lid) {
                        tape.active = false;
                        lid.active = true;
                    } else if (this.illustrated) {
                        createSpriteNode(overlay, 'textures/a2/gift', this.boxW + 80, this.boxH + 80);
                    }
                    const sticker = createUINode('CatSealSticker', overlay);
                    if (this.illustrated) sticker.setPosition(this.boxW * 0.30, -this.boxH * 0.27, 0);
                    drawRoundedPanel(sticker, 156, 156, 70, COLORS.cream, COLORS.pink, 6, true);
                    createSpriteNode(sticker, 'textures/cats/cat_orange_happy', 102, 102, 0, 14);
                    createLabel(sticker, '完美封箱 ✓', 18, COLORS.textDark, 0, -48, true);
                    sticker.setScale(1.52, 1.52, 1);
                    tween(sticker).to(0.13, { scale: new Vec3(0.94, 0.94, 1) }, { easing: 'quadIn' })
                        .call(() => {
                            playClasp();
                            spawnSparkles(overlay, sticker.position.x, sticker.position.y, 12, '#FFD452');
                        })
                        .to(0.12, { scale: Vec3.ONE }, { easing: 'quadOut' }).start();
                    SaveManager.instance.recordMatch(2);

                    const speedBonus = this.cfg.timeLimit > 0 && this.timeLeft > this.cfg.timeLimit * 0.45 ? 12 : 0;
                    const insBonus = this.cfg.insulatedCell ? 6 : 0;
                    const sealBonus = 8;
                    const totalBonus = 10 + sealBonus + speedBonus + insBonus;
                    spawnFloatText(
                        this.fxLayer,
                        `猫爪封箱 · 额外 +${sealBonus + speedBonus + insBonus} 鱼干`,
                        0,
                        this.boxArt?.silk ? -180 : this.BOX_CENTER_Y + this.boxH / 2 + 54,
                        new Color(216, 92, 46, 255),
                        23
                    );
                    tween(this.root).delay(0.29).call(playWin)
                        .delay(0.66).call(() => this.cbs.onWin(totalBonus)).start();
                })
                .start();
        };

        seam.on(Node.EventType.TOUCH_END, completeSeal);
        seam.on(Node.EventType.TOUCH_MOVE, completeSeal);
    }

    private returnToTray(piece: PieceState, onReturned?: () => void): void {
        Tween.stopAllByTarget(piece.node);
        piece.placed = false;
        piece.gridCol = piece.gridRow = -1;
        const scale = this.getTrayScale(piece);
        tween(piece.node)
            .to(0.18, { position: new Vec3(piece.trayX, piece.trayY, 0), scale: new Vec3(scale, scale, 1) }, { easing: 'quadOut' })
            .call(() => onReturned?.())
            .start();
    }

    private undoLast(): void {
        if (this.inSealCeremony || this.finished || this.hintBusy || this.dragging) return;
        const last = this.placedHistory.pop();
        if (!last) {
            spawnFloatText(this.fxLayer, '箱子还是空的喵', 0, -430, COLORS.textMuted, 22);
            return;
        }
        AudioManager.instance.playSfx('box_return');
        this.returnToTray(last);
        this.updateProgressLabel();
    }

    private resetAll(): void {
        if (this.inSealCeremony || this.finished || this.hintBusy || this.dragging) return;
        this.hintGfx.clear();
        if (this.placedHistory.length) AudioManager.instance.playSfx('box_return');
        this.placedHistory = [];
        for (const p of this.pieces) this.returnToTray(p);
        this.updateProgressLabel();
    }

    private confirmHint(left: number, decide: (accepted: boolean) => void): void {
        const mask = createUINode('HintMask', this.hudLayer);
        drawRoundedPanel(mask, 720, 1280, 0, new Color(40, 26, 18, 160), null, 0, false);
        mask.addComponent(BlockInputEvents);
        const card = createUINode('HintConfirm', mask);
        showPopup(mask, card);
        drawRoundedPanel(card, 596, 376, 32, COLORS.cream, COLORS.outline, 4);
        createLabel(card, '使用智能提示？', 33, COLORS.textDark, 0, 124);
        createLabel(card, '自动放入 1 件，冲突拼块会退回', 24, COLORS.textDark, 0, 52, false, 540);
        createLabel(card, '消耗 1 次逗猫洗牌（与货架共用）', 25, COLORS.textDark, 0, 6, true, 540);
        createLabel(card, `现有 ${left} 次`, 23, COLORS.textMuted, 0, -39);
        let decided = false;
        const close = (accepted: boolean) => {
            if (decided) return;
            decided = true;
            retirePopup(mask);
            decide(accepted);
        };
        createCozyButton(card, '暂不使用', 226, 72, COLORS.warmPanel, () => close(false), -130, -113, 25);
        createCozyButton(card, '确认使用', 226, 72, COLORS.mint, () => close(true), 130, -113, 25);
    }

    private showHint(): void {
        if (this.finished || this.inSealCeremony || this.hintBusy || this.dragging) return;
        const solution = this.solveBoard(true) || this.solveBoard(false);
        if (!solution) {
            spawnFloatText(this.fxLayer, '暂时找不到解法，未消耗洗牌', 0, -430, COLORS.textDark, 22);
            return;
        }

        // Plan without changing the board. Cancelled prompts must leave even an unsolvable layout intact.
        const conflicts = this.placedHistory.filter(p => {
            const s = solution.get(p.def.id)!;
            return p.gridCol !== s.col || p.gridRow !== s.row || JSON.stringify(p.shape) !== JSON.stringify(s.shape);
        });
        const target = this.pieces.find(p => !p.placed || conflicts.indexOf(p) !== -1);
        if (!target) return;
        const placement = solution.get(target.def.id)!;
        const save = SaveManager.instance;
        const left = save.data.props.shuffle;
        const useShuffle = left > 0;
        this.hintBusy = true;
        let decided = false;
        const decide = (accepted: boolean) => {
            if (decided || this.finished) return;
            decided = true;
            if (!accepted || (useShuffle && save.data.props.shuffle <= 0)) {
                this.hintBusy = false;
                this.refreshHintButton();
                return;
            }

            this.guideHandNode?.destroy();
            this.guideHandNode = null;
            const place = () => {
                if (this.finished) return;
                target.shape = placement.shape.map(row => row.slice());
                this.renderPieceVisual(target, this.getTrayScale(target));
                this.placePieceOnGrid(target, placement.col, placement.row, () => {
                    if (this.finished) return;
                    if (useShuffle) {
                        save.data.props.shuffle--;
                        save.data.packingHintConfirmed = true;
                        save.save();
                        this.refreshHintButton();
                    }
                    this.hintBusy = false;
                    if (this.pieces.every(p => p.placed)) this.startSealCeremony();
                });
            };

            if (conflicts.length === 0) {
                place();
                return;
            }
            // The target may itself be returning. Wait for every return before moving it again.
            spawnFloatText(this.fxLayer, '调整冲突位置，再帮你放入 1 件', 0, 445, COLORS.textDark, 22);
            this.placedHistory = this.placedHistory.filter(p => conflicts.indexOf(p) === -1);
            AudioManager.instance.playSfx('box_return', 0.8);
            let pending = conflicts.length;
            for (const p of conflicts) {
                this.returnToTray(p, () => {
                    if (--pending === 0) place();
                });
            }
            this.updateProgressLabel();
        };

        if (!useShuffle) {
            this.cbs.onWatchAd('智能装箱提示 · 自动放入 1 件', () => decide(true), () => decide(false));
        } else if (!save.data.packingHintConfirmed) {
            this.confirmHint(left, decide);
        } else {
            decide(true);
        }
    }

    private solveBoard(keepPlaced: boolean): Map<string, { col: number; row: number; shape: number[][] }> | null {
        const grid: boolean[][] = [];
        for (let r = 0; r < this.cfg.gridRows; r++) {
            grid.push(new Array(this.cfg.gridCols).fill(false));
        }
        // Respect wooden divider pillars during backtracking!
        if (this.cfg.blockedCells) {
            for (const [br, bc] of this.cfg.blockedCells) {
                if (br >= 0 && br < this.cfg.gridRows && bc >= 0 && bc < this.cfg.gridCols) {
                    grid[br][bc] = true;
                }
            }
        }

        const res = new Map<string, { col: number; row: number; shape: number[][] }>();
        const toSolve: PieceState[] = [];

        for (const p of this.pieces) {
            if (keepPlaced && p.placed) {
                for (let r = 0; r < p.shape.length; r++) {
                    for (let c = 0; c < p.shape[0].length; c++) {
                        if (p.shape[r][c] === 1) {
                            if (p.gridRow + r < 0 || p.gridCol + c < 0 || p.gridRow + r >= this.cfg.gridRows || p.gridCol + c >= this.cfg.gridCols) {
                                return null;
                            }
                            if (grid[p.gridRow + r][p.gridCol + c]) return null;
                            grid[p.gridRow + r][p.gridCol + c] = true;
                        }
                    }
                }
                res.set(p.def.id, { col: p.gridCol, row: p.gridRow, shape: p.shape.map(r => [...r]) });
            } else {
                toSolve.push(p);
            }
        }

        const sorted = toSolve.sort((a, b) => this.pieceArea(b.def.shape) - this.pieceArea(a.def.shape));

        const uniqueRotations = (shape: number[][]): number[][][] => {
            const list: number[][][] = [];
            const seen = new Set<string>();
            let cur = shape.map(r => [...r]);
            for (let i = 0; i < 4; i++) {
                const key = JSON.stringify(cur);
                if (!seen.has(key)) {
                    seen.add(key);
                    list.push(cur);
                }
                cur = this.rotateMatrix(cur);
            }
            return list;
        };

        const backtrack = (idx: number): boolean => {
            if (idx >= sorted.length) return true;
            const piece = sorted[idx];
            for (const rot of uniqueRotations(piece.def.shape)) {
                const rh = rot.length;
                const rw = rot[0].length;
                for (let r = 0; r <= this.cfg.gridRows - rh; r++) {
                    for (let c = 0; c <= this.cfg.gridCols - rw; c++) {
                        let ok = true;
                        for (let pr = 0; pr < rh && ok; pr++) {
                            for (let pc = 0; pc < rw; pc++) {
                                if (rot[pr][pc] === 1 && grid[r + pr][c + pc]) {
                                    ok = false;
                                    break;
                                }
                            }
                        }
                        if (!ok) continue;
                        for (let pr = 0; pr < rh; pr++) {
                            for (let pc = 0; pc < rw; pc++) {
                                if (rot[pr][pc] === 1) grid[r + pr][c + pc] = true;
                            }
                        }
                        res.set(piece.def.id, { col: c, row: r, shape: rot });
                        if (backtrack(idx + 1)) return true;
                        for (let pr = 0; pr < rh; pr++) {
                            for (let pc = 0; pc < rw; pc++) {
                                if (rot[pr][pc] === 1) grid[r + pr][c + pc] = false;
                            }
                        }
                        res.delete(piece.def.id);
                    }
                }
            }
            return false;
        };

        return backtrack(0) ? res : null;
    }

    private pieceArea(shape: number[][]): number {
        let sum = 0;
        for (const r of shape) for (const v of r) sum += v;
        return sum;
    }
}
