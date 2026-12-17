import {
    Color,
    EventTouch,
    Graphics,
    Label,
    Node,
    tween,
    UITransform,
    Vec2,
    Vec3,
} from 'cc';
import { AudioManager } from '../core/AudioManager';
import { getChapterTheme, ITEM_MAP } from '../core/GameConfig';
import { SaveManager } from '../core/SaveManager';
import { LevelDef, PackingLevelConfig, PackingPieceDef } from '../core/Types';
import {
    COLORS,
    createCozyButton,
    createGuideHand,
    createLabel,
    createSpriteNode,
    createUINode,
    drawRoundedPanel,
    ensureUITransform,
    spawnFloatText,
    spawnSparkles,
} from '../ui/UIHelper';
import { GameplayCallbacks } from './ShelfSortGame';

interface PieceState {
    def: PackingPieceDef;
    shape: number[][];
    placed: boolean;
    gridCol: number;
    gridRow: number;
    trayX: number;
    trayY: number;
    node: Node;
}

export class PackingGame {
    private root: Node;
    private level: LevelDef;
    private cfg: PackingLevelConfig;
    private cbs: GameplayCallbacks;

    private gridLayer: Node;
    private pieceLayer: Node;
    private fxLayer: Node;
    private hudLayer: Node;

    private cellSize = 88;
    private trayScale = 0.62;
    private gridOriginX = 0;
    private gridOriginY = 0;
    private previewGfx: Graphics;
    private hintGfx: Graphics;

    private pieces: PieceState[] = [];
    private dragging: PieceState | null = null;
    private touchStartPt = new Vec2();
    private didDragMove = false;
    private finished = false;
    private inSealCeremony = false;
    private sealCompleted = false;
    private boxW = 0;
    private boxH = 0;
    private readonly BOX_CENTER_Y = 215;
    private timeLeft = 0;
    private timerLabel: Label | null = null;
    private progressLabel: Label | null = null;
    private guideHandNode: Node | null = null;
    private placedHistory: PieceState[] = [];

    constructor(parent: Node, level: LevelDef, cbs: GameplayCallbacks) {
        this.level = level;
        this.cfg = level.packing!;
        this.cbs = cbs;
        this.timeLeft = this.cfg.timeLimit;

        this.root = createUINode('PackingGame', parent);
        ensureUITransform(this.root, 720, 1280);

        createSpriteNode(this.root, getChapterTheme(level.id).bgTexture, 720, 1280, 0, 0);

        this.gridLayer = createUINode('GridLayer', this.root);
        this.pieceLayer = createUINode('PieceLayer', this.root);
        this.fxLayer = createUINode('FxLayer', this.root);
        this.hudLayer = createUINode('HudLayer', this.root);

        const previewNode = createUINode('PreviewGfx', this.gridLayer);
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
            const gridW = this.cfg.gridCols * this.cellSize;
            const gridH = this.cfg.gridRows * this.cellSize;
            const targetX = -gridW / 2 + (targetC + 0.5) * this.cellSize;
            const targetY = this.BOX_CENTER_Y + gridH / 2 - (targetR + 0.5) * this.cellSize;
            // Float the tutorial caption cleanly above the wooden crate rim & below the top HUD card!
            const crateRimTopY = this.BOX_CENTER_Y + gridH / 2 + 24;
            const captionY = Math.min(476, crateRimTopY + 34);
            this.guideHandNode = createGuideHand(
                this.fxLayer,
                first.trayX,
                first.trayY,
                targetX,
                targetY,
                '轻点旋转 90°，拖进木箱严丝合缝拼满！',
                captionY
            );
        }
    }

    private updateProgressLabel(): void {
        if (!this.progressLabel) return;
        const done = this.pieces.filter(p => p.placed).length;
        this.progressLabel.string = `已装入：${done} / ${this.pieces.length} 件 · 轻点旋转 90°`;
    }

    public destroy(): void {
        if (this.root && this.root.isValid) {
            this.root.destroy();
        }
    }

    public revive(): void {
        this.finished = false;
        this.timeLeft = Math.max(this.timeLeft, 0) + 45;
        spawnSparkles(this.fxLayer, 0, this.BOX_CENTER_Y, 20, '#FFD452');
        spawnFloatText(this.fxLayer, '🔥 保连胜续关成功！+45秒继续拼满木箱！', 0, 320, new Color(218, 92, 46, 255), 23);
    }

    public update(dt: number): void {
        if (this.finished || this.inSealCeremony) return;
        if (this.cfg.timeLimit > 0) {
            this.timeLeft -= dt;
            if (this.timeLeft <= 0) {
                this.timeLeft = 0;
                this.finished = true;
                this.cbs.onLose('快递车要发车啦，再来整理一次吧~');
            }
            if (this.timerLabel) {
                const sec = Math.ceil(this.timeLeft);
                const mm = Math.floor(sec / 60);
                const ss = sec % 60;
                this.timerLabel.string = `⏱ ${mm}:${ss < 10 ? '0' : ''}${ss}`;
            }
        }
    }

    private buildHUD(): void {
        const topPanel = createUINode('TopBar', this.hudLayer);
        topPanel.setPosition(0, 565, 0);
        drawRoundedPanel(topPanel, 676, 104, 28, COLORS.cream, COLORS.outline, 4, true);

        createCozyButton(topPanel, '返回', 98, 56, COLORS.pinkSoft, () => this.cbs.onBackHome(), -272, 0, 22);
        createLabel(topPanel, this.level.title, 26, COLORS.textDark, -10, 18, true, 390);
        this.progressLabel = createLabel(topPanel, '已装入：0 / 5 件 · 轻点旋转 90°', 20, COLORS.textMuted, -10, -18, true);

        if (this.cfg.timeLimit > 0) {
            const tBg = createUINode('Timer', topPanel);
            tBg.setPosition(252, 0, 0);
            drawRoundedPanel(tBg, 134, 52, 20, COLORS.warmPanel, COLORS.outline, 3, false);
            this.timerLabel = createLabel(tBg, '⏱ 2:00', 24, COLORS.textDark, 0, 0, true);
        } else {
            const tBg = createUINode('Relax', topPanel);
            tBg.setPosition(252, 0, 0);
            drawRoundedPanel(tBg, 134, 52, 20, new Color(226, 248, 232, 255), COLORS.outline, 3, false);
            createLabel(tBg, 'ASMR解压', 20, COLORS.textDark, 0, 0, true);
        }

        // Bottom controls
        const bar = createUINode('BottomBar', this.hudLayer);
        bar.setPosition(0, -555, 0);
        drawRoundedPanel(bar, 676, 114, 28, COLORS.cream, COLORS.outline, 4, true);

        createCozyButton(bar, '撤回一件', 180, 72, new Color(255, 232, 186, 255), () => this.undoLast(), -210, 0, 23);
        createCozyButton(bar, '智能提示', 180, 72, new Color(188, 234, 214, 255), () => this.showHint(), 0, 0, 23);
        createCozyButton(bar, '全部取出', 180, 72, new Color(255, 206, 216, 255), () => this.resetAll(), 210, 0, 23);
    }

    private buildGridAndPieces(): void {
        const { gridCols, gridRows } = this.cfg;
        this.cellSize = Math.min(96, Math.floor(470 / Math.max(gridCols, gridRows)));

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
                    createLabel(gNode, '隔柱', 17, COLORS.cream, cx + this.cellSize / 2, cy + this.cellSize / 2, true);
                } else {
                    g.fillColor = isInsulated
                        ? new Color(214, 246, 238, 255)
                        : (r + c) % 2 === 0
                            ? new Color(245, 226, 198, 255)
                            : new Color(238, 218, 188, 255);
                    g.roundRect(cx + 4, cy + 4, this.cellSize - 8, this.cellSize - 8, 10);
                    g.fill();
                    g.strokeColor = isInsulated ? new Color(88, 184, 162, 220) : new Color(188, 148, 110, 120);
                    g.lineWidth = isInsulated ? 3 : 2;
                    g.roundRect(cx + 4, cy + 4, this.cellSize - 8, this.cellSize - 8, 10);
                    g.stroke();
                    if (isInsulated) {
                        createLabel(gNode, '❄️保温', 14, new Color(56, 148, 132, 255), cx + this.cellSize / 2, cy + this.cellSize / 2, true);
                    }
                }
            }
        }

        // Tray backdrop at bottom
        const tray = createUINode('Tray', this.gridLayer);
        tray.setPosition(0, -265, 0);
        drawRoundedPanel(tray, 668, 390, 28, new Color(255, 250, 240, 230), COLORS.outline, 3.5, true);

        // Spawn pieces in neat 2-row tray layout with adaptive scale so wide 4x1 pieces never clip tray edges
        const count = this.cfg.pieces.length;
        this.trayScale = count >= 7 ? 0.50 : 0.60;
        const perRow = Math.ceil(count / 2);
        this.cfg.pieces.forEach((pDef, idx) => {
            const row = Math.floor(idx / perRow);
            const col = idx % perRow;
            const colsInThisRow = row === 0 ? perRow : count - perRow;
            const spacingX = 560 / Math.max(1, colsInThisRow);
            const tx = -((colsInThisRow - 1) * spacingX) / 2 + col * spacingX;
            const ty = row === 0 ? -170 : -355;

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
                node: pNode,
            };
            this.pieces.push(state);
            this.renderPieceVisual(state, this.trayScale);
        });
    }

    private renderPieceVisual(piece: PieceState, scaleFactor: number): void {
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

        let sumX = 0;
        let sumY = 0;
        let cellCount = 0;

        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                if (piece.shape[r][c] !== 1) continue;
                const x = -totalW / 2 + c * cs;
                const y = totalH / 2 - (r + 1) * cs;
                sumX += x + cs / 2;
                sumY += y + cs / 2;
                cellCount++;

                // Soft shadow
                g.fillColor = COLORS.shadow;
                g.roundRect(x + 4, y, cs - 8, cs - 8, 14);
                g.fill();
                // Main rounded cozy block
                g.fillColor = fillCol;
                g.roundRect(x + 4, y + 4, cs - 8, cs - 8, 14);
                g.fill();
                // Highlight
                g.fillColor = new Color(255, 255, 255, 95);
                g.roundRect(x + 12, y + cs - 22, cs - 24, 10, 5);
                g.fill();
                // Outline
                g.strokeColor = COLORS.outline;
                g.lineWidth = 4;
                g.roundRect(x + 4, y + 4, cs - 8, cs - 8, 14);
                g.stroke();
            }
        }

        // Item icon centered on piece centroid
        const item = ITEM_MAP[piece.def.itemId];
        if (item && cellCount > 0) {
            createSpriteNode(piece.node, item.texture, cs * 0.78, cs * 0.78, sumX / cellCount, sumY / cellCount);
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
        this.root.on(Node.EventType.TOUCH_CANCEL, this.onTouchEnd, this);
    }

    private toLocal(e: EventTouch): Vec2 {
        const uiLoc = e.getUILocation();
        const tf = this.root.getComponent(UITransform)!;
        const p = tf.convertToNodeSpaceAR(new Vec3(uiLoc.x, uiLoc.y, 0));
        return new Vec2(p.x, p.y);
    }

    private hitTestPiece(pt: Vec2): PieceState | null {
        // Check in reverse child order (topmost first)
        for (let i = this.pieces.length - 1; i >= 0; i--) {
            const p = this.pieces[i];
            const pos = p.node.position;
            const sc = p.node.scale.x;
            const halfW = (p.shape[0].length * this.cellSize * sc) / 2 + 16;
            const halfH = (p.shape.length * this.cellSize * sc) / 2 + 16;
            if (Math.abs(pt.x - pos.x) <= halfW && Math.abs(pt.y - pos.y) <= halfH) {
                return p;
            }
        }
        return null;
    }

    private onTouchStart(e: EventTouch): void {
        if (this.finished || this.inSealCeremony) return;
        const pt = this.toLocal(e);
        const hit = this.hitTestPiece(pt);
        if (!hit) return;

        if (this.guideHandNode && this.guideHandNode.isValid) {
            this.guideHandNode.destroy();
            this.guideHandNode = null;
        }

        this.hintGfx.clear();
        this.dragging = hit;
        this.touchStartPt.set(pt);
        this.didDragMove = false;

        // Bring to front
        hit.node.setSiblingIndex(this.pieceLayer.children.length - 1);
        if (hit.placed) {
            hit.placed = false;
            hit.gridCol = -1;
            hit.gridRow = -1;
            this.placedHistory = this.placedHistory.filter(p => p !== hit);
            this.updateProgressLabel();
        }
        AudioManager.instance.playSfx('sfx_pickup');
        tween(hit.node).to(0.08, { scale: new Vec3(1.03, 1.03, 1) }).start();
    }

    private onTouchMove(e: EventTouch): void {
        if (!this.dragging) return;
        const pt = this.toLocal(e);
        if (!this.didDragMove && Vec2.distance(pt, this.touchStartPt) > 12) {
            this.didDragMove = true;
        }
        if (this.didDragMove) {
            this.dragging.node.setPosition(pt.x, pt.y + 42, 0);
            this.updateDropPreview(this.dragging, pt.x, pt.y + 42);
        }
    }

    private onTouchEnd(e: EventTouch): void {
        if (!this.dragging) return;
        const piece = this.dragging;
        this.dragging = null;
        this.previewGfx.clear();

        if (!this.didDragMove) {
            // Short tap -> Rotate 90 degrees & neatly return to tray
            piece.shape = this.rotateMatrix(piece.shape);
            AudioManager.instance.playSfx('sfx_btn');
            this.renderPieceVisual(piece, this.trayScale);
            piece.node.setPosition(piece.trayX, piece.trayY, 0);
            piece.node.setScale(this.trayScale * 0.85, this.trayScale * 1.12, 1);
            tween(piece.node).to(0.14, { scale: new Vec3(this.trayScale, this.trayScale, 1) }, { easing: 'backOut' }).start();
            this.updateProgressLabel();
            return;
        }

        const pos = piece.node.position;
        const snap = this.computeGridSnap(piece, pos.x, pos.y);
        if (snap && this.canPlace(piece, snap.col, snap.row)) {
            this.placePieceOnGrid(piece, snap.col, snap.row);
        } else {
            // Return smoothly to tray
            tween(piece.node)
                .to(0.18, { position: new Vec3(piece.trayX, piece.trayY, 0), scale: new Vec3(this.trayScale, this.trayScale, 1) }, { easing: 'quadOut' })
                .start();
        }
    }

    private computeGridSnap(piece: PieceState, cx: number, cy: number): { col: number; row: number } | null {
        const rows = piece.shape.length;
        const cols = piece.shape[0].length;
        const topLeftX = cx - (cols * this.cellSize) / 2;
        const topLeftY = cy + (rows * this.cellSize) / 2;
        const col = Math.round((topLeftX - this.gridOriginX) / this.cellSize);
        const row = Math.round((this.gridOriginY - topLeftY) / this.cellSize);
        if (col < -1 || row < -1 || col > this.cfg.gridCols || row > this.cfg.gridRows) return null;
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
        const col = ok ? new Color(138, 218, 168, 145) : new Color(242, 118, 118, 145);
        this.previewGfx.fillColor = col;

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
            }
        }
    }

    private placePieceOnGrid(piece: PieceState, col: number, row: number): void {
        piece.placed = true;
        piece.gridCol = col;
        piece.gridRow = row;
        this.placedHistory = this.placedHistory.filter(p => p !== piece);
        this.placedHistory.push(piece);

        const rows = piece.shape.length;
        const cols = piece.shape[0].length;
        const targetX = this.gridOriginX + (col + cols / 2) * this.cellSize;
        const targetY = this.gridOriginY - (row + rows / 2) * this.cellSize;

        AudioManager.instance.playSfx('sfx_place');
        tween(piece.node)
            .to(0.1, { position: new Vec3(targetX, targetY, 0), scale: new Vec3(0.92, 1.08, 1) })
            .to(0.1, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
            .start();

        // Tactile board settle nudge
        tween(this.gridLayer)
            .to(0.04, { position: new Vec3(0, -4, 0) })
            .to(0.06, { position: new Vec3(0, 0, 0) })
            .start();

        spawnSparkles(this.fxLayer, targetX, targetY, 8, piece.def.colorHex);
        this.updateProgressLabel();

        // Check win -> launch tactile ASMR Tape-Seal & Cat-Sticker Ceremony!
        if (this.pieces.every(p => p.placed)) {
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

        AudioManager.instance.playSfx('sfx_win', 0.65);
        spawnSparkles(this.fxLayer, 0, this.BOX_CENTER_Y, 20, '#FFD452');
        spawnFloatText(this.fxLayer, '✨ 严丝合缝！快滑动或点击封箱贴贴纸！', 0, this.BOX_CENTER_Y + this.boxH / 2 + 60, COLORS.textDark, 23);

        const overlay = createUINode('SealCeremony', this.fxLayer);
        overlay.setPosition(0, this.BOX_CENTER_Y, 0);

        const flapW = this.boxW + 34;
        const flapH = this.boxH / 2 + 12;

        // Top & bottom cardboard flaps fold shut smoothly!
        const topFlap = createUINode('TopFlap', overlay);
        topFlap.setPosition(0, flapH / 2 + 24, 0);
        drawRoundedPanel(topFlap, flapW, flapH, 16, new Color(236, 198, 152, 230), COLORS.outline, 4, false);
        topFlap.setScale(1, 0.15, 1);
        tween(topFlap).to(0.28, { position: new Vec3(0, flapH / 2 - 2, 0), scale: new Vec3(1, 1, 1) }, { easing: 'quadOut' }).start();

        const botFlap = createUINode('BotFlap', overlay);
        botFlap.setPosition(0, -flapH / 2 - 24, 0);
        drawRoundedPanel(botFlap, flapW, flapH, 16, new Color(228, 188, 142, 230), COLORS.outline, 4, false);
        botFlap.setScale(1, 0.15, 1);
        tween(botFlap).to(0.28, { position: new Vec3(0, -flapH / 2 + 2, 0), scale: new Vec3(1, 1, 1) }, { easing: 'quadOut' }).start();

        // Interactive golden tape seam button across center of box!
        const seam = createUINode('TapeSeam', overlay);
        drawRoundedPanel(seam, flapW + 18, 66, 22, COLORS.gold, COLORS.outline, 4, true);
        createLabel(seam, '👉 轻划或点击封箱胶带 · 贴猫爪认证！', 21, COLORS.textDark, 0, 1, true, flapW);
        tween(seam)
            .repeatForever(tween().to(0.5, { scale: new Vec3(1.04, 1.04, 1) }).to(0.5, { scale: new Vec3(0.97, 0.97, 1) }))
            .start();

        const completeSeal = () => {
            if (this.sealCompleted) return;
            this.sealCompleted = true;
            this.finished = true;
            if (seam.isValid) seam.destroy();

            AudioManager.instance.playSfx('sfx_tape');

            // Roll golden sealing tape strip cleanly across box!
            const tape = createSpriteNode(overlay, 'textures/asmr/tape_strip', flapW + 24, 54, 0, 0);
            tape.setScale(0.05, 1, 1);
            tween(tape).to(0.24, { scale: new Vec3(1, 1, 1) }, { easing: 'quadOut' }).start();

            // Stamp adorable Cat-Paw Certified Seal Sticker!
            tween(overlay)
                .delay(0.22)
                .call(() => {
                    AudioManager.instance.playSfx('sfx_place');
                    AudioManager.instance.playSfx('sfx_meow');
                    AudioManager.instance.playSfx('sfx_win');
                    const sticker = createUINode('CatSealSticker', overlay);
                    drawRoundedPanel(sticker, 156, 156, 70, COLORS.cream, COLORS.pink, 6, true);
                    createSpriteNode(sticker, 'textures/cats/cat_orange_happy', 102, 102, 0, 14);
                    createLabel(sticker, '完美封箱 ✓', 18, COLORS.textDark, 0, -48, true);
                    sticker.setScale(2.1, 2.1, 1);
                    tween(sticker).to(0.22, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();

                    spawnSparkles(this.fxLayer, 0, this.BOX_CENTER_Y, 28, '#FFD452');
                    SaveManager.instance.recordMatch(2);

                    const speedBonus = this.cfg.timeLimit > 0 && this.timeLeft > this.cfg.timeLimit * 0.45 ? 12 : 0;
                    const insBonus = this.cfg.insulatedCell ? 6 : 0;
                    const sealBonus = 8;
                    const totalBonus = 10 + sealBonus + speedBonus + insBonus;
                    spawnFloatText(
                        this.fxLayer,
                        `🎀 猫爪认证封箱完成！额外 +${sealBonus + speedBonus + insBonus}🐟！`,
                        0,
                        this.BOX_CENTER_Y + this.boxH / 2 + 54,
                        new Color(216, 92, 46, 255),
                        23
                    );
                    tween(this.root).delay(0.95).call(() => this.cbs.onWin(totalBonus)).start();
                })
                .start();
        };

        seam.on(Node.EventType.TOUCH_END, completeSeal);
        seam.on(Node.EventType.TOUCH_MOVE, completeSeal);
    }

    private undoLast(): void {
        if (this.inSealCeremony || this.finished) return;
        const last = this.placedHistory.pop();
        if (!last) {
            spawnFloatText(this.fxLayer, '箱子里还没有物品喵~', 0, -430, COLORS.textMuted, 22);
            return;
        }
        last.placed = false;
        last.gridCol = -1;
        last.gridRow = -1;
        AudioManager.instance.playSfx('sfx_pickup');
        tween(last.node)
            .to(0.18, { position: new Vec3(last.trayX, last.trayY, 0), scale: new Vec3(this.trayScale, this.trayScale, 1) })
            .start();
        this.updateProgressLabel();
    }

    private resetAll(): void {
        if (this.inSealCeremony || this.finished) return;
        this.hintGfx.clear();
        this.placedHistory = [];
        for (const p of this.pieces) {
            p.placed = false;
            p.gridCol = -1;
            p.gridRow = -1;
            tween(p.node)
                .to(0.2, { position: new Vec3(p.trayX, p.trayY, 0), scale: new Vec3(this.trayScale, this.trayScale, 1) })
                .start();
        }
        this.updateProgressLabel();
        AudioManager.instance.playSfx('sfx_btn');
    }

    private showHint(): void {
        if (this.finished || this.inSealCeremony) return;
        const doSolve = () => {
            // First try solving ONLY remaining unplaced pieces around the player's current placements
            let solution = this.solveBoard(true);
            let clearedConflicts = false;

            // If player's current placements created an unsolvable state, solve from empty board
            if (!solution) {
                solution = this.solveBoard(false);
                clearedConflicts = true;
            }
            if (!solution) {
                spawnFloatText(this.fxLayer, '提示：请先点【全部取出】再尝试~', 0, -430, COLORS.textDark, 22);
                return;
            }

            if (clearedConflicts) {
                // Return misaligned placed pieces cleanly back to tray so board becomes solvable again
                this.placedHistory = [];
                for (const p of this.pieces) {
                    if (!p.placed) continue;
                    const s = solution.get(p.def.id);
                    const matchesSol = s && p.gridCol === s.col && p.gridRow === s.row && JSON.stringify(p.shape) === JSON.stringify(s.shape);
                    if (!matchesSol) {
                        p.placed = false;
                        p.gridCol = -1;
                        p.gridRow = -1;
                        tween(p.node).to(0.16, { position: new Vec3(p.trayX, p.trayY, 0), scale: new Vec3(this.trayScale, this.trayScale, 1) }).start();
                    } else {
                        this.placedHistory.push(p);
                    }
                }
            }

            const target = this.pieces.find(p => !p.placed);
            if (!target) return;
            const sol = solution.get(target.def.id);
            if (!sol) return;

            target.shape = sol.shape.map(r => [...r]);
            this.renderPieceVisual(target, 1.0);
            this.placePieceOnGrid(target, sol.col, sol.row);
            spawnFloatText(
                this.fxLayer,
                clearedConflicts ? '已清理冲突并帮你精准放入 1 件商品！' : '已帮你精准放入 1 件商品！',
                0,
                410,
                COLORS.textDark,
                23
            );
        };

        if (SaveManager.instance.data.props.shuffle > 0) {
            SaveManager.instance.data.props.shuffle--;
            SaveManager.instance.save();
            doSolve();
        } else {
            this.cbs.onWatchAd('免费使用【智能装箱提示】', doSolve);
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
