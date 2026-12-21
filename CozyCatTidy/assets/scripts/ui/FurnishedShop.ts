import type { FurnitureDef, SaveData } from '../core/Types';

// Each piece is optional. Ownership and cat unlocks are independent.
export const SHOP_SET: Record<string, string> = {
    furn_counter: 'till', furn_rug: 'braid', furn_plant: 'monstera',
    furn_cat_tree: 'tree', furn_lamp: 'pendant', furn_shelf: 'cabinet',
};

// Normalized jump contacts on the original, castle and woodland trees.
// X is relative to the centre, Y is measured down from the top.
export const TREE_STOPS = [
    [[-0.03, 0.104], [0.21, 0.33], [-0.166, 0.532], [0.28, 0.98]],
    [[0, 0.39], [-0.28, 0.525], [0.30, 0.646], [0.23, 0.98]],
    [[0.19, 0.41], [-0.20, 0.566], [0.13, 0.70], [0.23, 0.98]],
];
export const BOOK_LEDGE = [0.552, 0.588, 0.592];

export interface ShopSlot { x: number; y: number; w: number; h: number }

// Units are local to the painted 702-wide shop. Measure from the awning down,
// then convert to world space once. Keep the feet aligned on both phone ratios.
type ShopData = Pick<SaveData, 'furnitureStyleIndex' | 'ownedFurniture' | 'furniturePos' | 'unlockedCats'>;

export function useWideCounter(data: ShopData): boolean {
    return data.ownedFurniture.indexOf('furn_cat_tree') < 0 && data.ownedFurniture.indexOf('furn_shelf') < 0;
}

// Drag and reload use the same limits. Allow a little foliage outside the frame,
// but keep the platforms, rug and the cats that use them in view.
export function shopPosition(id: string, slot: ShopSlot, cx: number, top: number, height: number,
    x: number, y: number): { x: number; y: number } {
    const rug = id === 'furn_rug';
    const plant = id === 'furn_plant';
    const extent = plant ? 303 : Math.min(351 - slot.w / 2, rug ? 73 : 246);
    const low = top - height + slot.h / 2 + (rug ? 6 : 0);
    const high = top - height * (rug ? 0.73 : plant ? 0.63 : 0.59) + (rug ? 0 : slot.h / 2);
    return { x: Math.max(cx - extent, Math.min(cx + extent, x)),
        y: Math.max(low, Math.min(high, y)) };
}

export function layoutShop(cx: number, top: number, height: number, data: ShopData, overview = false): Record<string, ShopSlot> {
    const styles = data.furnitureStyleIndex;
    const owned = (id: string) => data.ownedFurniture.indexOf(id) >= 0;
    const paired = data.unlockedCats.indexOf('cat_ragdoll') >= 0;
    const wide = useWideCounter(data);
    const slot = (x: number, down: number, w: number, h: number) =>
        ({ x: cx + x, y: top - down, w, h });
    const scale = Math.min(1, height / 880);
    const tree = TREE_STOPS[styles.furn_cat_tree] ? styles.furn_cat_tree : 0;
    const shelf = BOOK_LEDGE[styles.furn_shelf] ? styles.furn_shelf : 0;
    const treeH = (tree ? 309 : 392) * scale;
    const treeW = treeH * (tree ? 252 / 324 : 419 / 812);
    const treeX = tree ? -225 : -244;
    const [perchX, perchY] = TREE_STOPS[tree][0];
    const shelfH = (shelf ? 293 : 421) * scale;
    const blueW = shelf ? 146 * scale : shelfH * 0.302;
    const treeTop = height * 0.666 - treeH;
    const shelfTop = height * 0.615 - shelfH;
    const tillH = wide ? (styles.furn_counter ? 244 : 236) * Math.min(1, height / 810)
        : (styles.furn_counter ? 148 : 183) * scale;
    const plantH = (overview ? 193 : styles.furn_plant ? 209 : 262) * scale;
    const lampH = 140 * scale;
    const rugW = 570 * scale;
    const rugH = rugW * (styles.furn_rug ? 0.375 : 478 / 1244);
    const rugCenter = height - rugH / 2 - 10;
    const catH = Math.min(241, height * 0.245);
    const pairCenter = rugCenter - rugH * 0.12 - catH * 0.46;
    const slots: Record<string, ShopSlot> = {
        furn_counter: slot(0, wide ? height * (paired ? 0.47 : 0.554) : height * 0.612 - tillH / 2,
            tillH * (styles.furn_counter ? 448 / 238 : wide ? 546 / 236 : 721 / 477), tillH),
        furn_lamp: slot(0, Math.min(902, height) * 0.083 + lampH / 2, lampH * (styles.furn_lamp ? 168 / 180 : 283 / 362), lampH),
        furn_cat_tree: slot(treeX, treeTop + treeH / 2, treeW, treeH),
        furn_shelf: slot(shelf ? 232 : 240, shelfTop + shelfH / 2, shelfH * (shelf ? 228 / 288 : 486 / 931), shelfH),
        furn_rug: slot(7, rugCenter, rugW, rugH),
        furn_plant: slot(overview ? -272 : -303, height * 0.9 - plantH / 2, plantH * (styles.furn_plant ? 150 / 190 : 349 / 507), plantH),
        cat_calico: slot(tree ? treeX + perchX * treeW : -256, treeTop + treeH * (perchY - 0.056),
            treeH * 0.465, treeH * 0.435),
        cat_blue: slot(shelf ? 245 : 261, shelfTop + shelfH * BOOK_LEDGE[shelf] - blueW * 0.31, blueW, blueW * 0.62),
        cat_orange: slot(-catH * 0.43, pairCenter, catH * 0.95, catH),
        cat_ragdoll: slot(catH * 0.52, pairCenter, catH * 0.95, catH),
        yarn: slot(228, height - (overview ? 64 : 56) * scale, 173 * scale, 122 * scale),
    };

    // Old saves contain absolute world coordinates. New saves include the
    // visible shop height so the same placement also works in the overview.
    for (const id of ['furn_rug', 'furn_cat_tree', 'furn_shelf', 'furn_plant']) {
        const p = data.furniturePos[id];
        if (!owned(id) || !p || !Number.isFinite(p.x) || !Number.isFinite(p.y)) continue;
        const reference = p.shopHeight || 902;
        if (Math.abs(p.x - cx) > 320 || p.y > top || p.y < top - reference) continue;
        const original = slots[id];
        const y = p.shopHeight ? top - (top - p.y) * height / reference : p.y;
        const pos = shopPosition(id, original, cx, top, height, p.x, y);
        const dx = pos.x - original.x;
        const dy = pos.y - original.y;
        original.x = pos.x;
        original.y = pos.y;
        const move = (a: ShopSlot) => { a.x += dx; a.y += dy; };
        if (id === 'furn_cat_tree') move(slots.cat_calico);
        if (id === 'furn_shelf') move(slots.cat_blue);
        if (id === 'furn_rug') {
            move(slots.cat_orange);
            move(slots.cat_ragdoll);
            move(slots.yarn);
            slots.yarn.x = Math.min(cx + 243, slots.yarn.x);
        }
    }
    if (!paired) {
        const size = Math.min(2.56, height / 326);
        slots.cat_orange = slot(-15, height - 56 * size - 23, 104 * size, 120 * size);
        slots.yarn = slot(217, height - 87, 147, 106);
    }
    if (!owned('furn_cat_tree')) slots.cat_calico = slot(-217, height * 0.639, 151 * scale, 141 * scale);
    if (!owned('furn_shelf')) slots.cat_blue = slot(225, height * 0.635, 146 * scale, 91 * scale);
    return slots;
}

// A preview owns no save references. Re-layout and unrelated saves see separate style maps.
export class ShopStylePreview {
    index: number;
    constructor(readonly piece: FurnitureDef, data: ShopData) {
        const i = data.furnitureStyleIndex[piece.id];
        this.index = piece.styles[i] ? i : 0;
    }

    layoutData(data: ShopData): ShopData {
        return { ...data, furnitureStyleIndex: { ...data.furnitureStyleIndex, [this.piece.id]: this.index } };
    }

    apply(data: ShopData, edits?: ShopEdits): boolean {
        const { id, styles } = this.piece;
        if (!styles[this.index] || !data.ownedFurniture.includes(id) ||
            (data.furnitureStyleIndex[id] || 0) === this.index) return false;
        edits?.remember(data, [id]);
        data.furnitureStyleIndex[id] = this.index;
        return true;
    }
}

// Snapshots contain only the active room's placement and style, never rewards or unlocks.
type ShopChange = { id: string; pos?: SaveData['furniturePos'][string]; style?: number };
export class ShopEdits {
    private history: ShopChange[][] = [];

    get canUndo(): boolean { return this.history.length > 0; }

    remember(data: ShopData, ids: string[]): void {
        this.history.push(ids.map(id => ({ id, pos: data.furniturePos[id], style: data.furnitureStyleIndex[id] })));
        if (this.history.length > 40) this.history.shift();
    }

    reset(data: ShopData, only?: string): boolean {
        const ids = Object.keys(SHOP_SET).filter(id => (!only || id === only) && data.furniturePos[id] && data.ownedFurniture.indexOf(id) >= 0);
        if (!ids.length) return false;
        this.remember(data, ids);
        for (const id of ids) delete data.furniturePos[id];
        return true;
    }

    undo(data: ShopData): boolean {
        const changes = this.history.pop();
        if (!changes) return false;
        for (const { id, pos, style } of changes) {
            if (pos) data.furniturePos[id] = pos;
            else delete data.furniturePos[id];
            if (style !== undefined) data.furnitureStyleIndex[id] = style;
            else delete data.furnitureStyleIndex[id];
        }
        return true;
    }
}
