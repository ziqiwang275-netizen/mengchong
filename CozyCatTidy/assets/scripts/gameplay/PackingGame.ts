import { fmt, tr, isEnglish } from '../core/Language';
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
    UIOpacity,
    Vec2,
    Vec3,
} from 'cc';
import { AudioManager } from '../core/AudioManager';
import { REWARDED_ADS_ENABLED, getChapterTheme, openingBackdrop, stageArt, stageTemplateId, displayGoods } from '../core/GameConfig';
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
    drawResultFrame,
    ensureUITransform,
    spawnFloatText,
    spawnSparkles,
} from '../ui/UIHelper';
import { guideAction } from '../ui/ActionGuide';
import { GameplayCallbacks } from './ShelfSortGame';

const DRAG_LIFT_PX = 21;
const REMOVE_CONFIRM_SECONDS = 1.6;
const TRAY_Y = -246;
const ROW_OFFSET = 67;
const TRAY_WIDTH = 624;
const TRAY_TILE = 56;
const TRAY_GAP = 22;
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
    trayTile: number;
    trayFace?: Node;
    boardFace?: Node;
    node: Node;
    packedMark: Node;
    motif?: Node;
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
    private tools: Node;
    private trayLining: Node;

    private cellSize = 88;
    private gridOriginX = 0;
    private gridOriginY = 0;
    private previewGfx: Graphics;
    private hintGfx: Graphics;

    private pieces: PieceState[] = [];
    private dragging: PieceState | null = null;
    private touchStartPt = new Vec2();
    private dragOffset = new Vec2();
    private didDragMove = false;
    private touchId: number | null = null;
    private finished = false;
    private inSealCeremony = false;
    private readonly returnActions: UIOpacity[] = [];
    private sealTouch: number | null = null;
    private sealCompleted = false;
    private boxW = 0;
    private boxH = 0;
    private readonly BOX_CENTER_Y = 204;
    private displayedSecond = -1;
    private timeLeft = 0;
    private timerLabel: Label | null = null;
    private progressLabel: Label | null = null;
    private packingTip: Label | null = null;
    private tipRemaining = 0;
    private pendingRemoval: PieceState | null = null;

    private showPackingTip(message?: string, seconds = 0): void {
        // Confirmation is valid only while its prompt is still visible.
        this.pendingRemoval = null;
        this.tipRemaining = seconds;
        if (this.packingTip) this.packingTip.string = tr(message || (this.boxArt
            ? '拖入空格，避开隔柱 · 轻点托盘物品旋转'
            : '拖进木箱填满空格 · 轻点托盘物品旋转'));
    }
    private guideHandNode: Node | null = null;
    private placedHistory: PieceState[] = [];
    private changedBoard = false;

    public get hasProgress(): boolean {
        return this.changedBoard || this.hintBusy || this.inSealCeremony;
    }
    private hintBusy = false;
    private hintTitle: Label;
    private hintOpacity: UIOpacity;
    private hintCost: Label;

    constructor(private readonly parent: Node, level: LevelDef, cbs: GameplayCallbacks) {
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

        this.buildHUD();
        this.buildGridAndPieces();
        this.bindTouch();
        this.hintGfx = createUINode('HintGfx', this.gridLayer).addComponent(Graphics);
        this.updateProgressLabel();
        if (this.pieces.length > 0) {
            const first = this.pieces[0];
            const col = FIRST_GUIDE_COL[stageTemplateId(level) ?? 0] ?? 0;
            const targetX = this.gridOriginX + (col + first.shape[0].length / 2) * this.cellSize;
            const targetY = this.gridOriginY - first.shape.length / 2 * this.cellSize - gestureDistance(DRAG_LIFT_PX);
            // Draw the parcel's actual footprint, above the lining but below the pieces.
            this.hintGfx.strokeColor = new Color(60, 147, 110, 166);
            this.hintGfx.lineWidth = 4;
            first.shape.forEach((row, r) => row.forEach((filled, c) => {
                if (!filled) return;
                this.hintGfx.roundRect(this.gridOriginX + (col + c) * this.cellSize + 8,
                    this.gridOriginY - (r + 1) * this.cellSize + 8, this.cellSize - 16, this.cellSize - 16, 10);
                this.hintGfx.stroke();
            }));
            this.guideHandNode = createGuideHand(this.fxLayer, first.trayX, first.trayY, targetX, targetY,
                '', undefined, false, ROW_OFFSET);
        }
    }

    private updateProgressLabel(): void {
        if (!this.progressLabel) return;
        let done = 0;
        for (const piece of this.pieces) {
            piece.packedMark.active = piece.placed;
            if (piece.placed) done++;
        }
        for (const action of this.returnActions) action.opacity = done ? 255 : 145;
        this.progressLabel.string = fmt`已装箱 ${done} / ${this.pieces.length} 件`;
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
        this.refreshClock();
        spawnSparkles(this.fxLayer, 0, this.BOX_CENTER_Y, 20, '#FFD452');
        spawnFloatText(this.fxLayer, '保住连胜 · 加时 45 秒', 0, 320, new Color(218, 92, 46, 255), 23);
    }

    public update(dt: number): void {
        if (this.finished || this.inSealCeremony || this.hintBusy) return;
        if (this.tipRemaining > 0 && (this.tipRemaining -= dt) <= 0) this.showPackingTip();
        if (this.cfg.timeLimit > 0) {
            this.timeLeft = Math.max(0, this.timeLeft - dt);
            this.refreshClock();
            if (this.timeLeft === 0) {
                this.cancelGesture();
                this.finished = true;
                this.cbs.onLose('快递车要出发啦！');
            }
        }
    }

    private refreshClock(): void {
        const sec = Math.ceil(this.timeLeft);
        if (!this.timerLabel || this.displayedSecond === sec) return;
        this.displayedSecond = sec;
        this.timerLabel.color = sec <= 12 ? COLORS.cranberry : COLORS.textDark;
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
        pin(note, -0.38);
        this.packingTip = createLabel(note, '', 26, COLORS.textDark, 60, 0, true, 494);
        const firstBox = this.level.id === 4 && !SaveManager.instance.data.completedLevels.includes(4);
        this.showPackingTip(firstBox ? '拖到绿框里试试 · 轻点物品可旋转' : undefined);

        const bar = this.tools = createUINode('BottomBar', this.hudLayer);
        bar.setPosition(0, -569, 0);
        pin(bar, -0.85);
        drawToolTray(bar, 136);
        const action = (text: string, icon: string, x: number, run: () => void) => {
            const btn = createUINode('Btn_' + text, bar);
            btn.setPosition(x, 0, 0);
            this.returnActions.push(btn.addComponent(UIOpacity));
            touchTarget(btn, 184, 94);
            createSpriteNode(btn, 'textures/a5/' + icon, 50, 48, 0, 19);
            createLabel(btn, text, 25, COLORS.textDark, 0, -25, true, 174);
            bindButtonPress(btn, run);
        };
        action('撤回一件', 'prop_undo', -214, () => this.undoLast());
        action('全部取出', 'prop_extraSlot', 214, () => this.resetAll());
        const hint = createCozyButton(bar, '', 232, 88, COLORS.gold,
            () => this.showHint(), 0, 0, 27, COLORS.textDark, false, 86);
        this.hintOpacity = hint.addComponent(UIOpacity);
        this.hintTitle = hint.getComponentInChildren(Label)!;
        this.hintTitle.node.setPosition(0, 17, 0);
        this.hintCost = createLabel(hint, '', 22, COLORS.outline, 0, -17, false, 214);
        this.refreshHintButton();
    }

    private refreshHintButton(): void {
        const left = SaveManager.instance.data.props.shuffle;
        const empty = left <= 0 && !REWARDED_ADS_ENABLED;
        this.hintOpacity.opacity = empty ? 162 : 255;
        this.hintTitle.string = tr(left > 0 || empty ? '智能提示' : '看广告提示');
        this.hintCost.string = tr(left > 0 ? fmt`洗牌 −1 · 剩余 ${left}` : empty ? '洗牌已用完' : '免费放入 1 件');
    }

    private buildGridAndPieces(): void {
        const { gridCols, gridRows } = this.cfg;
        // Leave room between a five-row crate, the sign and the two-row tray.
        this.cellSize = Math.min(108, Math.floor(552 / gridCols), Math.floor(440 / gridRows));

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

        // Keep the order, splitting odd sets where the two rows need similar widths.
        // Reserve the longest side so turning one parcel never moves a neighbour.
        const spans = this.cfg.pieces.map(p => Math.max(p.shape.length, p.shape[0].length));
        const width = (row: number[]) => row.reduce((sum, n) => sum + n, 0);
        const capacity = (row: number[]) => (TRAY_WIDTH - TRAY_GAP * row.length) / width(row);
        const fit = (n: number) => Math.min(capacity(spans.slice(0, n)), capacity(spans.slice(n)));
        const half = spans.length / 2;
        const split = fit(Math.floor(half)) > fit(Math.ceil(half)) ? Math.floor(half) : Math.ceil(half);
        const trayTile = Math.min(TRAY_TILE, Math.floor(fit(split)));
        this.trayLining = createUINode('TrayLining', tray);
        const lining = this.trayLining.addComponent(Graphics);
        // A single stitched runner leaves the silhouettes free of card outlines.
        lining.fillColor = new Color(255, 245, 213, 92);
        lining.roundRect(-320, -134, 640, 268, 18);
        lining.fill();
        lining.strokeColor = new Color(175, 100, 49, 150);
        lining.lineWidth = 2;
        for (let x = -304; x < 304; x += 19) {
            lining.moveTo(x, 0);
            lining.lineTo(x + 10, 0);
        }
        lining.stroke();

        const positions: number[] = [];
        for (const row of [spans.slice(0, split), spans.slice(split)]) {
            const occupied = width(row) * trayTile;
            const gap = Math.min(86, (TRAY_WIDTH - occupied) / row.length);
            let x = -(occupied + (row.length - 1) * gap) / 2;
            for (const span of row) {
                positions.push(x + span * trayTile / 2);
                x += span * trayTile + gap;
            }
        }
        this.cfg.pieces.forEach((pDef, idx) => {
            const tx = positions[idx];
            const ty = TRAY_Y + (idx < split ? ROW_OFFSET : -ROW_OFFSET);
            const pNode = createUINode(`Piece_${pDef.id}`, this.pieceLayer);
            pNode.setPosition(tx, ty, 0);
            // Preserve the other pieces' tap positions as the tray empties.
            const packedMark = createUINode('Packed_' + pDef.id, tray);
            packedMark.setPosition(tx, ty - TRAY_Y, 0);
            packedMark.active = false;
            const stamp = packedMark.addComponent(Graphics);
            stamp.strokeColor = new Color(109, 148, 101, 155);
            stamp.lineWidth = 2;
            stamp.circle(0, 0, 32);
            stamp.stroke();
            stamp.strokeColor = new Color(79, 132, 91, 225);
            stamp.lineWidth = 5;
            stamp.moveTo(-14, 0);
            stamp.lineTo(-4, -10);
            stamp.lineTo(14, 11);
            stamp.stroke();

            const state: PieceState = {
                def: pDef,
                shape: pDef.shape.map(r => [...r]),
                placed: false,
                gridCol: -1,
                gridRow: -1,
                trayX: tx,
                trayY: ty,
                trayTile,
                node: pNode,
                packedMark,
            };
            this.pieces.push(state);
            this.renderPieceVisual(state, this.getTrayScale(state));
        });
    }

    private getTrayScale(piece: PieceState): number {
        // A four-cell bar must still fit its own slot after rotation or conflict recovery.
        return Math.min(piece.trayTile, TRAY_TILE * 2 / piece.shape.length) / this.cellSize;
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
        piece.boardFace = gNode;
        const g = gNode.addComponent(Graphics);
        const fillCol = new Color();
        Color.fromHEX(fillCol, piece.def.colorHex);
        const edge = new Color(fillCol.r * 0.52 + 43, fillCol.g * 0.48 + 25, fillCol.b * 0.45 + 21);
        const face = new Color(fillCol.r * 0.73 + 68, fillCol.g * 0.73 + 65, fillCol.b * 0.73 + 58);
        // Unite the occupied cells before drawing the seams. A rectangle spans
        // each shared edge, including the junction in a solid two-by-two block.
        const blocks: number[][] = [];
        const cells: number[][] = [];
        let sumX = 0, sumY = 0;
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                if (!piece.shape[r][c]) continue;
                const x = -totalW / 2 + c * cs;
                const y = totalH / 2 - (r + 1) * cs;
                cells.push([x, y, r, c]);
                sumX += x + cs / 2;
                sumY += y + cs / 2;
                const right = piece.shape[r][c + 1], above = piece.shape[r - 1]?.[c];
                blocks.push([x, y, cs, cs]);
                if (right) blocks.push([x, y, cs * 2, cs]);
                if (above) blocks.push([x, y, cs, cs * 2]);
                if (right && above && piece.shape[r - 1][c + 1]) blocks.push([x, y, cs * 2, cs * 2]);
            }
        }
        const silhouette = (gfx: Graphics, color: Color, inset: number, lift: number) => {
            gfx.fillColor = color;
            for (const [x, y, w, h] of blocks) {
                gfx.roundRect(x + inset, y + inset + lift, w - inset * 2, h - inset * 2, cs * 0.19 - inset / 2);
                gfx.fill();
            }
        };
        silhouette(g, edge, 2, -2);
        silhouette(g, fillCol, 5, -2);
        silhouette(g, face, 5, 2);
        g.lineWidth = 3;
        g.strokeColor = new Color(edge.r, edge.g, edge.b, 145);
        for (const [x, y, r, c] of cells) {
            if (piece.shape[r][c + 1]) { g.moveTo(x + cs, y + 9); g.lineTo(x + cs, y + cs - 9); }
            if (piece.shape[r - 1]?.[c]) { g.moveTo(x + 9, y + cs); g.lineTo(x + cs - 9, y + cs); }
        }
        if (cells.length > 1) g.stroke();
        g.strokeColor = new Color(255, 253, 234, 240);
        g.lineWidth = 3;
        for (const [x, y, r, c] of cells) {
            for (let i = 0; i < 4; ++i) {
                const a = cs * (0.19 + 0.17 * i), b = a + cs * 0.11;
                if (!piece.shape[r - 1]?.[c]) { g.moveTo(x + a, y + cs - 11); g.lineTo(x + b, y + cs - 11); }
                if (!piece.shape[r + 1]?.[c]) { g.moveTo(x + a, y + 14); g.lineTo(x + b, y + 14); }
                if (!piece.shape[r][c - 1]) { g.moveTo(x + 12, y + a); g.lineTo(x + 12, y + b); }
                if (!piece.shape[r][c + 1]) { g.moveTo(x + cs - 12, y + a); g.lineTo(x + cs - 12, y + b); }
            }
        }
        g.stroke();

        // One continuous outline groups the raised squares into a single draggable object.
        // Keep the full-size stitched fabric for the box and the drop preview.
        piece.trayFace = createUINode('TrayTiles', piece.node);
        const tiles = piece.trayFace.addComponent(Graphics);
        const groove = new Color(fillCol.r * 0.85, fillCol.g * 0.78, fillCol.b * 0.74);
        const glaze = new Color(fillCol.r * 0.86 + 35, fillCol.g * 0.86 + 34, fillCol.b * 0.86 + 30);
        const highlight = new Color(255, 244, 205);
        silhouette(tiles, edge, cs * 0.008, -cs * 0.018);
        silhouette(tiles, groove, cs * 0.054, -cs * 0.012);
        for (const [x, y] of cells) {
            tiles.fillColor = highlight;
            tiles.roundRect(x + cs * 0.054, y + cs * 0.115, cs * 0.892, cs * 0.809, cs * 0.155);
            tiles.fill();
            tiles.fillColor = glaze;
            tiles.roundRect(x + cs * 0.054, y + cs * 0.095, cs * 0.892, cs * 0.775, cs * 0.15);
            tiles.fill();
        }

        const item = displayGoods(this.level, piece.def.itemId);
        if (item && cells.length) {
            const cx = sumX / cells.length, cy = sumY / cells.length;
            // Centre the motif on solid parcels. On an L or T, stay inside
            // the fabric instead of covering a neighbouring empty slot.
            const solid = cells.length === rows * cols;
            // A zigzag's centre lies on the shared edge of its two middle squares.
            const centred = solid || blocks.some(([x, y, w, h]) =>
                cx >= x + cs / 2 && cx <= x + w - cs / 2 && cy >= y + cs / 2 && cy <= y + h - cs / 2);
            const distance = ([x, y]: number[]) => (x + cs / 2 - cx) ** 2 + (y + cs / 2 - cy) ** 2;
            const [x, y] = cells.reduce((a, b) => distance(a) <= distance(b) ? a : b);
            const size = cs * (solid && Math.min(rows, cols) > 1 ? 1.12 : 0.96);
            piece.motif = createSpriteNode(piece.node, item.texture, size, size,
                centred ? cx : x + cs / 2, (centred ? cy : y + cs / 2) + 2);
        }

        piece.node.setScale(scaleFactor, scaleFactor, 1);
        this.setTrayAppearance(piece, true);
    }

    private setTrayAppearance(piece: PieceState, inTray: boolean): void {
        if (piece.trayFace) piece.trayFace.active = inTray;
        if (piece.boardFace) piece.boardFace.active = !inTray;
        const square = piece.shape.length > 1 && piece.shape[0].length > 1 &&
            piece.shape.every(row => row.every(Boolean));
        const zoom = inTray ? (square ? 1.22 : 0.88) : 1;
        piece.motif?.setScale(zoom, zoom, 1);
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
        if (!hit) {
            if (this.pendingRemoval) this.showPackingTip();
            return;
        }

        if (this.guideHandNode && this.guideHandNode.isValid) {
            this.guideHandNode.destroy();
            this.guideHandNode = null;
        }

        this.hintGfx.clear();
        this.dragging = hit;
        if (hit !== this.pendingRemoval) {
            this.showPackingTip(hit.placed ? '拖动换位置 · 连点两次取出' : '拖进箱内 · 轻点旋转 90°');
        }
        this.touchId = e.getID();
        this.touchStartPt.set(pt);
        this.didDragMove = false;
        // Keep the grabbed point fixed when repositioning. In the tray, convert
        // the miniature to board units without magnifying its padded hit area.
        const { position, scale } = hit.node;
        const offset = (delta: number, zoom: number, cells: number) => {
            if (hit.placed) return delta;
            const limit = (cells - 1) * this.cellSize / 2;
            return Math.max(-limit, Math.min(limit, delta / zoom));
        };
        this.dragOffset.x = offset(position.x - pt.x, scale.x, hit.shape[0].length);
        this.dragOffset.y = offset(position.y - pt.y, scale.y, hit.shape.length)
            + (hit.placed ? 0 : gestureDistance(DRAG_LIFT_PX));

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
        if (!this.didDragMove) this.setTrayAppearance(this.dragging, false);
        this.didDragMove = true;
        const x = pt.x + this.dragOffset.x, y = pt.y + this.dragOffset.y;
        this.dragging.node.setScale(1, 1, 1);
        this.dragging.node.setPosition(x, y, 0);
        this.updateDropPreview(this.dragging, x, y);
    }

    private onTouchCancel(e: EventTouch): void {
        if (this.touchId === e.getID()) this.cancelGesture();
    }

    public cancelGesture(): void {
        this.sealTouch = null;
        if (this.pendingRemoval) this.showPackingTip();
        const piece = this.dragging;
        if (!piece) return;
        this.dragging = null;
        this.touchId = null;
        this.previewGfx.clear();
        this.showPackingTip();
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
            const rotated = this.rotateMatrix(piece.shape);
            if (piece.placed) {
                const turns = rotated.length !== piece.shape.length ||
                    rotated.some((row, r) => row.some((cell, c) => cell !== piece.shape[r][c]));
                if (this.pendingRemoval !== piece) {
                    this.restorePiece(piece);
                    this.showPackingTip(turns ? '再点这件，旋转并取出' : '再点这件，放回托盘', REMOVE_CONFIRM_SECONDS);
                    this.pendingRemoval = piece;
                    return;
                }
                this.showPackingTip(turns ? '顺时针转了 90°，已放回托盘' : '已放回托盘', 1.4);
                piece.placed = false;
                piece.gridCol = piece.gridRow = -1;
                this.placedHistory = this.placedHistory.filter(p => p !== piece);
            } else {
                this.showPackingTip('顺时针转了 90° · 拖进箱内试试', 1.4);
            }
            piece.shape = rotated;
            this.changedBoard = true;
            AudioManager.instance.playSfx('box_turn');
            const scale = this.getTrayScale(piece);
            this.renderPieceVisual(piece, scale);
            piece.node.setPosition(piece.trayX, piece.trayY, 0);
            piece.node.setScale(scale * 0.92, scale * 0.92, 1);
            tween(piece.node).to(0.14, { scale: new Vec3(scale, scale, 1) }, { easing: 'sineOut' }).start();
            this.updateProgressLabel();
            return;
        }

        const snap = this.computeGridSnap(piece, pt.x + this.dragOffset.x, pt.y + this.dragOffset.y);
        if (snap && piece.placed && snap.col === piece.gridCol && snap.row === piece.gridRow) {
            this.showPackingTip();
            this.restorePiece(piece);
            return;
        }
        const issue = snap ? this.placementIssue(piece, snap.col, snap.row) : '请把物品拖进箱内';
        if (snap && !issue) {
            this.showPackingTip(piece.placed ? '位置已调整' : '放好啦，继续装下一件', 1.2);
            this.placePieceOnGrid(piece, snap.col, snap.row);
        } else {
            this.showPackingTip(issue, 1.6);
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
            const horizontal = { col: col + Math.sign(dx), row, distance: Math.abs(dx) };
            const vertical = { col, row: row + Math.sign(dy), distance: Math.abs(dy) };
            const sides = horizontal.distance >= vertical.distance ? [horizontal, vertical] : [vertical, horizontal];
            for (const side of sides) {
                if (side.distance >= edge && this.canPlace(piece, side.col, side.row)) {
                    return { col: side.col, row: side.row };
                }
            }
        }
        return { col, row };
    }

    private canPlace(piece: PieceState, col: number, row: number): boolean {
        return !this.placementIssue(piece, col, row);
    }

    private placementIssue(piece: PieceState, col: number, row: number, occupied?: boolean[][]): string {
        const rows = piece.shape.length;
        const cols = piece.shape[0].length;
        if (col < 0 || row < 0 || col + cols > this.cfg.gridCols || row + rows > this.cfg.gridRows) {
            return '超出箱边啦，往里挪一点';
        }
        const occ = occupied || this.buildOccupiedGrid(piece);
        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                if (piece.shape[r][c] === 1 && occ[row + r][col + c]) {
                    return this.cfg.blockedCells?.some(([br, bc]) => br === row + r && bc === col + c)
                        ? '碰到隔柱啦，换个位置试试' : '这里有物品，挪到空格试试';
                }
            }
        }
        return '';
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
        const g = this.previewGfx;
        g.clear();
        const snap = this.computeGridSnap(piece, cx, cy);
        if (!snap) {
            this.showPackingTip('请把物品拖进箱内');
            return;
        }
        const occupied = this.buildOccupiedGrid(piece);
        const issue = this.placementIssue(piece, snap.col, snap.row, occupied);
        const size = this.cellSize;
        const shape = piece.shape;
        const border = issue ? new Color(154, 94, 49, 208) : new Color(27, 132, 96);
        const blocked = new Color(177, 54, 42);
        let checked = false;
        let insulated = false;
        for (let r = 0; r < shape.length; r++) {
            for (let c = 0; c < shape[r].length; c++) {
                if (!shape[r][c]) continue;
                const col = snap.col + c, row = snap.row + r;
                const outside = row < 0 || col < 0 || row >= this.cfg.gridRows || col >= this.cfg.gridCols;
                const conflict = outside || occupied[row][col];
                const x = this.gridOriginX + col * size;
                const y = this.gridOriginY - (row + 1) * size;
                const mx = x + size / 2, my = y + size / 2;
                if (conflict) {
                    // Keep the cross on the actual obstruction, including a lifted corner just outside the box.
                    if (outside && (Math.abs(mx) > 338 || my > this.gridOriginY + 28 || my < this.gridOriginY - this.boxH - size)) continue;
                    g.fillColor = new Color(255, 237, 214, 236);
                    g.roundRect(mx - 17, my - 17, 34, 34, 16);
                    g.fill();
                    g.strokeColor = blocked;
                    g.lineWidth = 5;
                    g.moveTo(mx - 9, my - 9); g.lineTo(mx + 9, my + 9);
                    g.moveTo(mx + 9, my - 9); g.lineTo(mx - 9, my + 9);
                    g.stroke();
                    if (outside) continue;
                    g.roundRect(x + 4, y + 4, size - 8, size - 8, 9);
                    g.stroke();
                    continue;
                }
                // Draw one silhouette over the lifted piece. Keep its illustration readable.
                g.strokeColor = border;
                g.lineWidth = 5;
                if (!shape[r - 1]?.[c]) { g.moveTo(x, y + size); g.lineTo(x + size, y + size); }
                if (!shape[r + 1]?.[c]) { g.moveTo(x, y); g.lineTo(x + size, y); }
                if (!shape[r][c - 1]) { g.moveTo(x, y); g.lineTo(x, y + size); }
                if (!shape[r][c + 1]) { g.moveTo(x + size, y); g.lineTo(x + size, y + size); }
                g.stroke();
                if (issue) continue;
                const ice = this.cfg.insulatedCell;
                if (ice && ice[0] === row && ice[1] === col) insulated = true;
                if (!checked) {
                    checked = true;
                    g.fillColor = border;
                    g.roundRect(x + 3, y + size - 34, 31, 31, 14);
                    g.fill();
                    g.strokeColor = COLORS.cream;
                    g.lineWidth = 4;
                    g.moveTo(x + 10, y + size - 18);
                    g.lineTo(x + 16, y + size - 24);
                    g.lineTo(x + 27, y + size - 12);
                    g.stroke();
                }
            }
        }
        this.showPackingTip(issue || (insulated ? '盖住保温格啦，松手放下' : '位置合适，松手放下'));
    }

    private landingSound(id: string): string {
        // Match the visible material in both fixed and rotating crates.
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
        this.setTrayAppearance(piece, false);
        const rows = piece.shape.length;
        const cols = piece.shape[0].length;
        const targetX = this.gridOriginX + (col + cols / 2) * this.cellSize;
        const targetY = this.gridOriginY - (row + rows / 2) * this.cellSize;

        const land = () => {
            if (this.finished) return;
            piece.placed = true;
            this.changedBoard = true;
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

        if (this.progressLabel) this.progressLabel.string = tr('全部装好啦！');
        this.showPackingTip('轻点或滑过红色封条，完成封箱');
        this.tools.active = false;
        // The timer has stopped. Let the final piece settle before covering the grid.
        const playFold = AudioManager.instance.delayedEffect('box_fold');
        tween(this.root).delay(0.38).call(() => {
            if (this.finished) return;
            playFold();
            this.foldFlaps();
        }).start();
    }

    private showPackedTray(): void {
        this.trayLining.active = false;
        const list = createUINode('PackedList', this.gridLayer);
        list.setPosition(0, TRAY_Y, 0);
        const count = this.pieces.length;
        const spacing = Math.min(110, 566 / count);
        const size = spacing * 0.84;
        const heading = createSpriteNode(list, 'textures/shopHome/pill', 326, 82, 0, 72);
        createLabel(heading, fmt`已装好 ${count} 件物品`, 28, COLORS.leafInk, 0, 1, true, 266);
        for (const sign of [-1, 1]) {
            createSpriteNode(list, 'textures/a2/bow', 46, 46, sign * 190, 72);
        }
        this.pieces.forEach((piece, i) => {
            piece.packedMark.active = false;
            const x = (i - (count - 1) / 2) * spacing;
            const spot = createUINode('PackedItem', list);
            spot.setPosition(x, -43, 0);
            drawRoundedPanel(spot, size, size, size / 2, COLORS.cream, COLORS.binding, 2, true);
            createSpriteNode(spot, displayGoods(this.level, piece.def.itemId).texture, size * 0.8, size * 0.8);
        });
    }

    private foldFlaps(): void {
        if (this.progressLabel) this.progressLabel.string = tr('准备封箱');
        this.showPackedTray();

        const overlay = createUINode('SealCeremony', this.fxLayer);
        overlay.setPosition(0, this.BOX_CENTER_Y, 0);

        const flapW = this.boxW + 34;
        const flapH = this.boxH / 2 + 12;

        // Top & bottom cardboard flaps fold shut smoothly!
        const topFlap = createUINode('TopFlap', overlay);
        topFlap.setPosition(0, flapH * 0.925 - 2, 0);
        drawRoundedPanel(topFlap, flapW, flapH, 16, new Color(244, 208, 163), COLORS.binding, 4, false);
        createSpriteNode(topFlap, 'textures/ui/cat_paw_overlay', 76, 76, 0, 12);
        topFlap.setScale(1, 0.15, 1);
        tween(topFlap).to(0.28, { position: new Vec3(0, flapH / 2 - 2, 0), scale: new Vec3(1, 1, 1) }, { easing: 'quadOut' }).start();

        const botFlap = createUINode('BotFlap', overlay);
        botFlap.setPosition(0, -flapH * 0.925 + 2, 0);
        drawRoundedPanel(botFlap, flapW, flapH, 16, new Color(237, 194, 146), COLORS.binding, 4, false);
        for (const flap of [topFlap, botFlap]) {
            const seamEdge = createUINode('LidStitch', flap).addComponent(Graphics);
            seamEdge.strokeColor = new Color(166, 91, 40, 118);
            seamEdge.lineWidth = 2;
            const y = (flap === topFlap ? 1 : -1) * (flapH / 2 - 15);
            for (let x = -flapW / 2 + 18; x < flapW / 2 - 23; x += 18) {
                seamEdge.moveTo(x, y);
                seamEdge.lineTo(x + 10, y);
            }
            seamEdge.stroke();
        }
        botFlap.setScale(1, 0.15, 1);
        tween(botFlap).to(0.28, { position: new Vec3(0, -flapH / 2 + 2, 0), scale: new Vec3(1, 1, 1) }, { easing: 'quadOut' }).start();

        // Keep the whole seam touchable, even beyond the painted label.
        const seam = createUINode('TapeSeam', overlay);
        // Request the lid while the flaps close so the stamp and lid appear together.
        const lid = this.boxArt ? createSpriteNode(overlay, this.boxArt.lid, this.boxW + 80, this.boxH + 80) : null;
        if (lid) lid.active = false;
        ensureUITransform(seam, flapW + 18, 102);
        const band = Math.min(384, flapW - 8);
        createSpriteNode(seam, 'textures/asmr/tape_strip', flapW + 24, 62);
        const seal = createSpriteNode(seam, 'textures/shopHome/play', band, 92);
        createLabel(seal, '贴好封条', 30, COLORS.cream, band * 0.048, 3, true, band * 0.49);
        guideAction(this.parent, seal, band, 92, true);

        seam.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
            if (!this.finished && this.sealTouch === null) this.sealTouch = e.getID();
        });
        seam.on(Node.EventType.TOUCH_CANCEL, (e: EventTouch) => {
            if (this.sealTouch === e.getID()) this.sealTouch = null;
        });
        const completeSeal = (e: EventTouch) => {
            if (this.finished || this.sealCompleted || this.sealTouch !== e.getID()) return;
            this.sealTouch = null;
            this.sealCompleted = true;
            this.finished = true;
            const speedBonus = this.cfg.timeLimit > 0 && this.timeLeft > this.cfg.timeLimit * 0.45 ? 12 : 0;
            const insBonus = this.cfg.insulatedCell ? 6 : 0;
            const sealBonus = 8;
            SaveManager.instance.recordMatch(2);
            this.cbs.onWin(10 + sealBonus + speedBonus + insBonus, undefined, 1.19);
            if (seam.isValid) seam.destroy();

            AudioManager.instance.playSfx('box_tape');
            const playClasp = AudioManager.instance.delayedEffect('box_clasp');
            const playWin = AudioManager.instance.delayedEffect('sfx_win');
            if (this.progressLabel) this.progressLabel.string = tr('封箱完成');
            if (this.packingTip) this.packingTip.string = tr('包裹准备好啦！');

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
                    this.showPackingTip(fmt`猫爪封箱 · 额外 +${sealBonus + speedBonus + insBonus} 鱼干`);
                    tween(this.root).delay(0.29).call(playWin).start();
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
        this.setTrayAppearance(piece, true);
        tween(piece.node)
            .to(0.18, { position: new Vec3(piece.trayX, piece.trayY, 0), scale: new Vec3(scale, scale, 1) }, { easing: 'quadOut' })
            .call(() => onReturned?.())
            .start();
    }

    private undoLast(): void {
        if (this.inSealCeremony || this.finished || this.hintBusy || this.dragging) return;
        const last = this.placedHistory.pop();
        if (!last) {
            this.showPackingTip('箱子还是空的，先拖入一件吧', 1.4);
            return;
        }
        this.showPackingTip('已撤回 1 件，放回原来的托盘位置', 1.4);
        AudioManager.instance.playSfx('box_return');
        this.returnToTray(last);
        this.updateProgressLabel();
    }

    private resetAll(): void {
        if (this.inSealCeremony || this.finished || this.hintBusy || this.dragging) return;
        if (!this.placedHistory.length) {
            this.showPackingTip('箱子还是空的，先拖入一件吧', 1.4);
            return;
        }
        this.showPackingTip(fmt`已取出 ${this.placedHistory.length} 件，放回托盘`, 1.4);
        this.hintGfx.clear();
        AudioManager.instance.playSfx('box_return');
        this.placedHistory = [];
        for (const p of this.pieces) this.returnToTray(p);
        this.updateProgressLabel();
    }

    private confirmHint(left: number, count: number, decide: (accepted: boolean) => void, items = ''): void {
        const mask = createUINode('HintMask', this.hudLayer);
        drawRoundedPanel(mask, 720, 1280, 0, new Color(40, 26, 18, 160), null, 0, false);
        mask.addComponent(BlockInputEvents);
        const card = createUINode('HintConfirm', mask);
        showPopup(mask, card);
        drawResultFrame(card, 434, 596);
        createSpriteNode(card, 'textures/shopHome/mission', 384, 78, 0, 138);
        createLabel(card, '使用智能提示？', 35, COLORS.textDark, 0, 139);
        if (count) {
            createLabel(card, fmt`退回 ${count} 件后，再自动放入 1 件`, 25, COLORS.textDark, 0, 79, true, 530);
            createLabel(card, items, 23, COLORS.binding, 0, 43, true, 510);
        } else {
            createLabel(card, '帮你放入 1 件，已装物品保持原位', 25, COLORS.textMuted, 0, 59, false, 530);
        }
        createLabel(card, '消耗 1 次逗猫洗牌（与货架共用）', 26, COLORS.textDark, 0, -1, true, 530);
        createLabel(card, fmt`现有 ${left} 次`, 24, COLORS.leafInk, 0, -39);
        let decided = false;
        const close = (accepted: boolean) => {
            if (decided) return;
            decided = true;
            retirePopup(mask);
            decide(accepted);
        };
        createCozyButton(card, '暂不使用', 232, 86, COLORS.woodSlot, () => close(false), -130, -127, 27);
        createCozyButton(card, '确认使用', 232, 86, COLORS.cranberry, () => close(true), 130, -127, 28, COLORS.cream);
    }

    private showHint(): void {
        if (this.finished || this.inSealCeremony || this.hintBusy || this.dragging) return;
        if (!REWARDED_ADS_ENABLED && SaveManager.instance.data.props.shuffle <= 0) {
            this.showPackingTip('洗牌已用完，可在活动中获取', 1.6);
            return;
        }
        this.showPackingTip();
        const solution = this.solveBoard(true) || this.solveBoard(false);
        if (!solution) {
            this.showPackingTip('暂时找不到解法，未消耗洗牌', 1.6);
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
                this.showPackingTip('未使用提示，物品保持原位', 1.4);
                this.refreshHintButton();
                return;
            }

            this.hintGfx.clear();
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
                    this.showPackingTip('已帮你放好 1 件', 1.4);
                    if (this.pieces.every(p => p.placed)) this.startSealCeremony();
                });
            };

            if (conflicts.length === 0) {
                place();
                return;
            }
            // The target may itself be returning. Wait for every return before moving it again.
            this.showPackingTip(fmt`正在退回 ${conflicts.length} 件冲突物品`);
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
            const desc = conflicts.length ? fmt`退回 ${conflicts.length} 件冲突物品，再放入 1 件` : '智能装箱提示 · 自动放入 1 件';
            this.cbs.onWatchAd(desc, () => decide(true), () => decide(false));
        } else if (!save.data.packingHintConfirmed || conflicts.length) {
            const names = conflicts.slice(0, 3).map(p => displayGoods(this.level, p.def.itemId).name);
            this.confirmHint(left, conflicts.length, decide, names.map(tr).join(isEnglish() ? ', ' : '、') + (conflicts.length > 3 ? tr('等') : ''));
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

        // A piece's orientations are identical across all search branches.
        const rotations = sorted.map(piece => uniqueRotations(piece.def.shape));
        const backtrack = (idx: number): boolean => {
            if (idx >= sorted.length) return true;
            const piece = sorted[idx];
            for (const rot of rotations[idx]) {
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
