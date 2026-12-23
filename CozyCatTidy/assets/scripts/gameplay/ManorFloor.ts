import type { FurnitureDef, ManorZoneDef } from '../core/Types';

export interface Point { x: number; y: number }
export interface Box { left: number; right: number; low: number; high: number }
export const VISITOR_SCALE = 1.09;
export const PAWS = 54 * VISITOR_SCALE;
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

// Coordinates are cat centres. Shift floor geometry once, rather than using
// animated portrait height (ears, a hat or a jump must never change a path).
export function furnitureBase(f: FurnitureDef, p: Point): number {
    return p.y - f.height * f.scale / 2 + 2;
}

export function intersects(a: Point, b: Point, box: Box): boolean {
    const dx = b.x - a.x, dy = b.y - a.y;
    if (!dx && (a.x < box.left || a.x > box.right)) return false;
    if (!dy && (a.y < box.low || a.y > box.high)) return false;
    const x1 = dx ? (box.left - a.x) / dx : -Infinity;
    const x2 = dx ? (box.right - a.x) / dx : Infinity;
    const y1 = dy ? (box.low - a.y) / dy : -Infinity;
    const y2 = dy ? (box.high - a.y) / dy : Infinity;
    return Math.max(0, Math.min(x1, x2), Math.min(y1, y2)) <= Math.min(1, Math.max(x1, x2), Math.max(y1, y2));
}

// A connected run of unlocked rooms. The graph is shared by its visitors,
// rebuilt with the furniture, never serialized and never searched per frame.
export class ManorFloor {
    private boxes: Box[] = [];
    private corners: Point[] = [];
    private links: number[][] = [];

    constructor(readonly rooms: ManorZoneDef[], pieces: FurnitureDef[], position: (f: FurnitureDef) => Point) {
        const y = rooms[0].centerY;
        const left = rooms[0].centerX - 312, right = rooms[rooms.length - 1].centerX + 312;
        for (const f of pieces) {
            if (!rooms.some(r => r.id === f.zone) || !f.draggable || f.id.includes('rug')) continue;
            const p = position(f), w = f.width * f.scale, h = f.height * f.scale;
            const base = furnitureBase(f, p) + PAWS;
            if (f.id === 'furn_tatami') {
                // The left half is a mat, only the tea service is solid.
                this.block(p.x + 0.27 * w, base + 19, 0.16 * w + 18, 56);
                continue;
            }
            // Only the posts of the arch touch the floor. Leave the opening usable.
            if (f.id === 'furn_rose_arch') {
                for (const side of [-1, 1]) this.block(p.x + side * w * 0.34, base, w * 0.12 + 23, 35);
                continue;
            }
            const slim = ['furn_cello_stand', 'furn_cake_stand', 'furn_globe_stand', 'furn_cat_statue', 'furn_bonsai'].includes(f.id);
            const deep = /pool|tub|fountain|bed|sofa|tent|birdbath|chair|cart|table/.test(f.id);
            this.block(p.x, base, w * (slim ? 0.25 : 0.4) + 23 * VISITOR_SCALE, h * (deep ? 0.57 : 0.32) + 10);
        }
        // Cross the seam between neighbours through the aisle, not the back wall.
        for (const room of rooms.slice(1)) {
            const x = room.centerX - 360;
            this.boxes.push({ left: x - 8, right: x + 8, low: y - 180, high: y });
        }
        for (const b of this.boxes) {
            for (const x of [b.left - 2, b.right + 2]) {
                for (const v of [b.low - 2, b.high + 2]) {
                    const p = { x, y: v };
                    if (x >= left && x <= right && v >= y - 355 && v <= y - 70 && this.clear(p, p)) this.corners.push(p);
                }
            }
        }
        this.links = this.corners.map(() => []);
        this.corners.forEach((a, i) => {
            for (let j = 0; j < i; j++) if (this.clear(a, this.corners[j])) {
                this.links[i].push(j);
                this.links[j].push(i);
            }
        });
    }

    private block(x: number, base: number, radius: number, depth: number): void {
        this.boxes.push({ left: x - radius, right: x + radius, low: base - 15, high: base + depth });
    }

    clear(a: Point, b: Point): boolean {
        return !this.boxes.some(box => intersects(a, b, box));
    }

    // Reuse valid positions. For a blocked spawn, moved piece or approach,
    // try the nearest free edge including the corners of overlapping footprints.
    fit(p: Point, room: ManorZoneDef): Point | undefined {
        const x = clamp(p.x, room.centerX - 305, room.centerX + 305);
        const y = clamp(p.y, room.centerY - 355, room.centerY - 70);
        if (this.clear({x, y}, {x, y})) return {x, y};
        let best: Point | undefined, cost = Infinity;
        const consider = (q: Point) => {
            const d = distance(q, p);
            if (d < cost && Math.abs(q.x - room.centerX) <= 305 &&
                q.y >= room.centerY - 355 && q.y <= room.centerY - 70 && this.clear(q, q)) {
                best = q;
                cost = d;
            }
        };
        for (const b of this.boxes) {
            consider({x, y: b.low - 2});
            consider({x, y: b.high + 2});
            consider({x: b.left - 2, y});
            consider({x: b.right + 2, y});
        }
        this.corners.forEach(consider);
        return best;
    }

    route(start: Point, end: Point): Point[] | undefined {
        if (this.clear(start, end)) return [end];
        const costs = this.corners.map(p => this.clear(start, p) ? distance(start, p) : Infinity);
        const prev = costs.map(() => -1);
        const closed = new Set<number>();
        while (true) {
            let next = -1, score = Infinity;
            for (let i = 0; i < costs.length; i++) {
                if (closed.has(i) || !Number.isFinite(costs[i])) continue;
                const f = costs[i] + distance(this.corners[i], end);
                if (f < score) { score = f; next = i; }
            }
            if (next < 0) return undefined;
            const p = this.corners[next];
            if (this.clear(p, end)) {
                const path = [end];
                for (let i = next; i >= 0; i = prev[i]) path.unshift(this.corners[i]);
                return path;
            }
            closed.add(next);
            for (const j of this.links[next]) {
                const d = costs[next] + distance(p, this.corners[j]);
                if (d < costs[j]) { costs[j] = d; prev[j] = next; }
            }
        }
    }
}
