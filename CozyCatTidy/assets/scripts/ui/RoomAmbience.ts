import { Color, Graphics, Node, UIOpacity, UITransform } from 'cc';
import type { ManorZoneId } from '../core/Types';
import { createSpriteNode, createUINode } from './UIHelper';

type Kind = 'cloud' | 'ray' | 'glint' | 'water' | 'steam' | 'petal' | 'birds' | 'star' | 'halo';
interface Track {
    kind: Kind;
    x: number;
    y: number;
    size: number;
    alpha: number;
    period: number;
    phase: number;
    dx: number;
    dy: number;
    span: number;
}

// Local coordinates on the 702 × 902 paintings. A shorter span leaves a quiet
// interval between passes, with the wrap always occurring at zero opacity.
function drift(kind: Kind, x: number, y: number, size: number, alpha: number,
    period: number, phase: number, dx = 0, dy = 0, span = 1): Track {
    return { kind, x, y, size, alpha, period, phase, dx, dy, span };
}
const sparkle = (x: number, y: number, phase: number, size = 1) =>
    drift('glint', x, y, size, 196, 6.8, phase, 0, 0, 0.35);
const dust = (x: number, y: number, phase: number) =>
    drift('glint', x, y, 0.65, 172, 7, phase, 22, 41, 0.65);
const petal = (x: number, y: number, phase: number, size = 1) =>
    drift('petal', x, y, size, 211, 9.6, phase, 38, -139, 0.78);
const water = (x: number, y: number, phase: number) =>
    drift('water', x, y, 1, 185, 4.8, phase, 16, -3, 0.75);

const SCENES: Record<ManorZoneId, Track[]> = {
    shop: [
        drift('ray', -329, 108, 1, 22, 10, 0.26, 17),
        drift('cloud', -100, 203, 1, 108, 16, 0.35, 52, 3),
        dust(-246, 132, 0.25), dust(-294, 62, 0.58), dust(-178, 239, 0.91),
    ],
    bakery: [
        drift('cloud', -258, 258, 0.72, 143, 13, 0.38, 49, 4),
        drift('ray', -325, 99, 0.75, 23, 11, 0.2, 22),
        dust(-203, 88, 0.02), dust(242, 197, 0.39),
    ],
    cafe: [
        water(-170, 112, 0.13), water(-19, 94, 0.49), water(115, 115, 0.83),
        drift('halo', 122, 289, 1.45, 52, 9, 0.21),
    ],
    terrace: [
        water(-232, 69, 0.06), water(118, 55, 0.38), water(252, 81, 0.72),
        drift('halo', 164, 277, 1.35, 58, 9, 0.43),
        drift('star', 62, 327, 0.83, 195, 17, 0.89, -172, -83, 0.105),
    ],
    onsen: [
        drift('steam', -141, 102, 1, 104, 6.9, 0.29, 28, 96),
        drift('steam', 94, 78, 1.16, 99, 8.3, 0.72, 19, 99),
        petal(-168, 304, 0.12), petal(-73, 269, 0.61, 0.74),
    ],
    playground: [
        drift('cloud', -273, 218, 1.55, 158, 17, 0.38, 134, -9),
        drift('cloud', 161, 219, 1.17, 129, 19, 0.74, 94, 6),
        drift('birds', -243, 182, 1, 155, 18, 0.19, 453, 60, 0.72),
        sparkle(143, 281, 0.64, 0.8),
    ],
    flower_shop: [
        petal(-265, 330, 0.27), petal(253, 310, 0.8, 0.8),
        sparkle(-248, 307, 0.09), sparkle(278, 230, 0.48), sparkle(215, 366, 0.77),
    ],
    library: [
        drift('ray', -180, 45, 0.85, 25, 12, 0.4, 15),
        sparkle(-82, 317, 0.15), sparkle(86, 318, 0.67), dust(-114, 58, 0.2), dust(64, 104, 0.75),
    ],
    music_room: [
        petal(-186, 278, 0.17, 0.82), petal(-73, 228, 0.66, 0.72),
        dust(-197, 191, 0.11), dust(-92, 68, 0.45), dust(225, 161, 0.78),
    ],
    art_studio: [
        drift('ray', -170, 290, 1, 26, 11, 0.33, 23),
        dust(-124, 191, 0.14), dust(32, 55, 0.46), dust(119, 270, 0.78),
    ],
    cinema: [
        drift('halo', -181, 395, 0.93, 85, 7, 0.16),
        drift('halo', 181, 395, 0.93, 85, 7, 0.71),
        sparkle(-235, 265, 0.22), sparkle(102, 350, 0.56), sparkle(256, 191, 0.84),
    ],
    observatory: [
        drift('star', 241, 338, 0.84, 221, 14, 0.88, -188, -98, 0.14),
        sparkle(-262, 358, 0.08), sparkle(-213, 232, 0.37), sparkle(97, 103, 0.63), sparkle(238, 220, 0.86),
    ],
};

function makeMark(root: Node, kind: Kind): Node {
    if (kind === 'glint') return createSpriteNode(root, 'textures/a2/glint', 28, 28);
    if (kind === 'cloud') return createSpriteNode(root, 'textures/asmr/build_dust', 59, 22);
    const n = createUINode(kind, root);
    const g = n.addComponent(Graphics);
    if (kind === 'ray') {
        // The paintings already contain sunbeams. Keep the window glow soft
        // even on renderers which ignore UIOpacity for Graphics vertices.
        n.angle = 27;
        g.fillColor = new Color(255, 243, 205, 4);
        for (let i = 1; i <= 10; ++i) {
            g.ellipse(57, -133, 12 * i, 18 * i);
            g.fill();
        }
    } else if (kind === 'halo' || kind === 'steam') {
        // Concentric washes are drawn once, never rebuilt in the frame loop.
        g.fillColor = kind === 'halo' ? new Color(255, 227, 131, 29) : new Color(255, 252, 244, 32);
        for (let i = 1; i <= 10; i++) {
            if (kind === 'halo') g.circle(0, 0, 4 * i);
            else g.ellipse(0, 0, 4.7 * i, 1.5 * i);
            g.fill();
        }
    } else if (kind === 'water') {
        g.fillColor = new Color(255, 248, 198);
        g.ellipse(0, 0, 21, 1.5);
        g.ellipse(-21, -5, 9, 1);
        g.ellipse(17, 6, 6, 1);
        g.fill();
    } else if (kind === 'petal') {
        g.fillColor = new Color(238, 130, 149);
        g.moveTo(-7, 0);
        g.bezierCurveTo(-1, 9, 10, 5, 6, 0);
        g.bezierCurveTo(10, -4, -2, -7, -7, 0);
        g.fill();
        g.fillColor = new Color(255, 217, 210);
        g.ellipse(0, 1, 5, 2);
        g.fill();
    } else if (kind === 'birds') {
        g.strokeColor = new Color(87, 97, 116);
        g.lineWidth = 2.2;
        for (const [x, y] of [[0, 0], [-31, -13], [-49, 7]]) {
            g.moveTo(x - 10, y + 4);
            g.quadraticCurveTo(x - 3, y + 5, x, y);
            g.quadraticCurveTo(x + 4, y + 5, x + 10, y + 4);
            g.stroke();
        }
    } else {
        g.fillColor = new Color(255, 237, 179, 129);
        g.moveTo(0, -2);
        g.lineTo(83, 42);
        g.lineTo(0, 2);
        g.fill();
        g.fillColor = new Color(255, 252, 217);
        g.circle(0, 0, 3.6);
        g.fill();
    }
    return n;
}

interface Mark { kind: Kind; node: Node; opacity: UIOpacity }

// One reusable layer for the entire manor, below finishes, furniture and cats.
export class RoomAmbience {
    private layer?: Node;
    private pool: Mark[] = [];
    private marks: Mark[] = [];
    private zone?: ManorZoneId;
    private elapsed = 0;
    private remainder = 0;

    update(dt: number, zone: ManorZoneId, background: Node | undefined, paused: boolean): void {
        if (!background?.active) {
            if (this.layer?.active) this.layer.active = false;
            return;
        }
        if (paused) return;
        const scene = SCENES[zone];
        if (this.zone !== zone) {
            const layer = this.layer ?? (this.layer = createUINode('RoomAmbience', background));
            layer.parent = background;
            this.zone = zone;
            this.marks.length = 0;
            for (const m of this.pool) m.node.active = false;
            for (const t of scene) {
                let mark = this.pool.find(m => m.kind === t.kind && !m.node.active);
                if (!mark) {
                    const node = makeMark(layer, t.kind);
                    mark = { kind: t.kind, node, opacity: node.addComponent(UIOpacity) };
                    this.pool.push(mark);
                }
                mark.node.active = true;
                this.marks.push(mark);
            }
            this.remainder = 0.05;
        }
        const step = Math.min(dt, 0.1);
        this.elapsed += step;
        this.remainder += step;
        if (this.remainder < 0.05) return;
        this.remainder %= 0.05;
        const layer = this.layer!;
        layer.active = true;
        if (zone === 'shop') {
            const ratio = background.getComponent(UITransform)!.height / 902;
            if (layer.scale.y !== ratio) layer.setScale(1, ratio, 1);
        } else if (layer.scale.y !== 1) layer.setScale(1, 1, 1);

        for (let i = 0; i < scene.length; i++) {
            const { kind, x, y, size, alpha, period, phase, dx, dy, span } = scene[i];
            const { node, opacity } = this.marks[i];
            const t = ((this.elapsed / period + phase) % 1) / span;
            const wave = t < 1 ? Math.sin(Math.PI * t) : 0;
            const strength = kind === 'ray' || kind === 'cloud' ? 0.28 + 0.72 * wave * wave : wave * wave;
            opacity.opacity = Math.round(alpha * strength);
            if (!opacity.opacity) continue;
            const u = kind === 'cloud' || kind === 'ray' ? wave * wave : t;
            let px = x + dx * u, py = y + dy * u;
            let sx = size, sy = size;
            if (kind === 'petal') {
                px += 20 * Math.sin(t * 10);
                node.angle = 48 * Math.sin(t * 12);
                sy *= 0.72 + 0.28 * Math.cos(t * 18);
            } else if (kind === 'birds') {
                py += 7 * Math.sin(t * 11);
                sy *= 0.86 + 0.21 * Math.sin(t * 42);
            } else if (kind === 'water') sx *= 0.38 + 0.68 * wave;
            else if (kind === 'steam') sx = sy = size * (0.56 + t);
            else if (kind === 'glint') sx = sy = size * (0.55 + 0.45 * wave);
            node.setPosition(px, py, 0);
            if (node.scale.x !== sx || node.scale.y !== sy) node.setScale(sx, sy, 1);
        }
    }
}
