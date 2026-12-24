import { Color, EventTouch, Graphics, Node, UIOpacity, UITransform } from 'cc';
import { createUINode } from './UIHelper';

interface Cue {
    art: Node;
    width: number;
    height: number;
    pill: boolean;
    light?: Light;
}
interface Light {
    edge: Node;
    opacity: UIOpacity;
    star: Node;
    width: number;
    height: number;
}

// Registration order is the fallback order for claimable rows. No listeners or
// render nodes are added to candidates until their page is actually in focus.
const pages = new WeakMap<Node, Cue[]>();
export function guideAction(page: Node, art: Node, width = 0, height = 0, pill = false): void {
    const cues = pages.get(page);
    const cue = { art, width, height, pill };
    if (cues) cues.push(cue);
    else pages.set(page, [cue]);
}

function paint(cue: Cue): Light {
    // Measure the illustration, not the enlarged mobile touch rectangle.
    const rect = cue.art.getComponent(UITransform)!;
    const width = cue.width || rect.width;
    const height = cue.height || rect.height;
    if (cue.light && cue.light.width === width && cue.light.height === height) return cue.light;
    cue.light?.edge.destroy();
    const edge = createUINode('GuideLight', cue.art);
    const g = edge.addComponent(Graphics);
    const inset = cue.pill ? 8 : 4;
    const radius = cue.pill ? height / 2 - inset : Math.min(24, height * 0.4);
    for (const [weight, alpha] of [[9, 49], [5, 101], [2, 225]]) {
        g.strokeColor = new Color(255, weight === 2 ? 245 : 199, weight === 2 ? 193 : 87, alpha);
        g.lineWidth = weight;
        g.roundRect(inset - width / 2, inset - height / 2, width - 2 * inset, height - 2 * inset, radius);
        g.stroke();
    }
    const star = createUINode('GuideGlimmer', edge);
    const tip = star.addComponent(Graphics);
    for (const [r, color] of [[16, new Color(237, 150, 48, 185)], [12, new Color(255, 253, 216)] ] as const) {
        tip.fillColor = color;
        tip.moveTo(0, r);
        tip.quadraticCurveTo(2, 2, r * 0.85, 0);
        tip.quadraticCurveTo(2, -2, 0, -r);
        tip.quadraticCurveTo(-2, -2, -r * 0.85, 0);
        tip.quadraticCurveTo(-2, 2, 0, r);
        tip.fill();
    }
    tip.circle(-15, -5, 2.7);
    tip.fill();
    const opacity = edge.addComponent(UIOpacity);
    return cue.light = { edge, star, opacity, width, height };
}

// A single idle clock for the frontmost page. Never tween a press target:
// button feedback, text, layout, and hit bounds keep their original transforms.
export class ActionGuide {
    private current?: Cue;
    private readonly touches = new Set<number>();
    private idle = 0;
    private tick = 0;

    hold(e: EventTouch): void {
        this.touches.add(e.getID());
        this.rest();
    }

    release(e: EventTouch): void {
        this.touches.delete(e.getID());
        this.rest();
    }

    reset(): void {
        this.touches.clear();
        this.rest();
        this.current = undefined;
    }

    private rest(): void {
        const edge = this.current?.light?.edge;
        if (edge?.isValid && edge.active) edge.active = false;
        this.idle = this.tick = 0;
    }

    update(dt: number, page?: Node): void {
        if (this.touches.size) return;
        const list = page && pages.get(page);
        let next: Cue | undefined;
        if (list) {
            for (const cue of list) {
                if (cue.art.isValid && cue.art.activeInHierarchy) {
                    next = cue;
                    break;
                }
            }
        }
        if (next !== this.current) {
            this.rest();
            this.current = next;
        }
        if (!next) return;
        const step = Math.min(0.1, dt);
        this.idle += step;
        if (this.idle < 1.85) return;
        // Show the first reminder promptly, then leave longer quiet intervals.
        const elapsed = this.idle - 1.85;
        const phase = elapsed < 5.4 ? elapsed : (elapsed - 5.4) % 10.8;
        if (phase >= 1.35) {
            if (next.light?.edge.active) next.light.edge.active = false;
            return;
        }
        this.tick += step;
        if (this.tick < 1 / 24) return;
        this.tick %= 1 / 24;
        const light = next.light?.edge.active ? next.light : paint(next);
        const t = phase / 1.35;
        const wave = Math.sin(Math.PI * t);
        light.edge.active = true;
        light.opacity.opacity = Math.round((elapsed < 5.4 ? 208 : 164) * wave * wave);
        const size = Math.min(1.32, light.height / 82) * wave;
        light.star.setScale(size, size, 1);
        light.star.setPosition(light.width * (0.12 + 0.22 * t),
            light.height / 2 - (next.pill ? 8 : 4), 0);
    }
}
