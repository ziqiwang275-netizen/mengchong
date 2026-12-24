import { Color, Graphics, Node, Sprite, SpriteFrame, tween, UIOpacity, UITransform, Vec3 } from 'cc';
import { AssetManager } from '../core/AssetManager';
import { AudioManager } from '../core/AudioManager';
import { createSpriteNode, createUINode } from './UIHelper';
import { ShopSlot, TREE_STOPS } from './FurnishedShop';
import { Box, intersects } from '../gameplay/ManorFloor';

export const WISH_WIDTH = 176;
const JUMP_ROUTE = [0, 1, 2, 3, 2, 1, 0];
const STEP_TIME = 0.87;
const FLOOR_TIME = 1.94;
const TRIP_TIME = 6 * STEP_TIME + FLOOR_TIME;
const WALK = 1.25;
const VISIT = 2 * WALK + 1.3;
const KNEAD = 3.95;
type Stop = 'furn_plant' | 'furn_counter' | 'furn_shelf' | 'furn_cat_tree';
const ART = 'textures/shopHome/';
const POSES: Record<string, string[]> = {
    cat_orange: ['orangeSit', 'orangeOffer', 'orangeHi', 'orangeLean', 'orangeLoaf', 'sit', 'happy', 'orangeStep', 'orangeSniff', 'orangeLook'],
    cat_ragdoll: ['cloudSit', 'cloudPress', 'cloudLift', 'cloudHi', 'cloudLean', 'cloudBat', 'cloudCurl'],
    cat_calico: ['calicoRest', 'calicoBlink', 'watch', 'reach', 'crouch', 'rise', 'leap', 'land'],
    cat_blue: ['blueNap', 'bluePeek', 'yawn', 'tuck'],
};

const ease = (t: number) => {
    t = Math.max(0, Math.min(1, t));
    return t * t * (3 - 2 * t);
};
const pulse = (t: number, duration: number) =>
    t > 0 && t < duration ? Math.sin(t / duration * Math.PI) : 0;
const swing = (t: number, speed: number, decay: number) =>
    t < 0 || t > 4 ? 0 : Math.exp(-decay * t) * Math.sin(speed * t);

// Articulated parts are registered in their parent's original texture pixels.
function part(parent: Node, key: string, w: number, h: number, x: number, y: number, pivotY: number): Node {
    const n = createSpriteNode(parent, ART + key, w, h, x, y);
    n.getComponent(UITransform)!.setAnchorPoint(0.5, pivotY);
    return n;
}

function heart(parent: Node, x: number, y: number): void {
    const n = createUINode('Affection', parent);
    const g = n.addComponent(Graphics);
    g.fillColor = new Color(222, 88, 73);
    g.strokeColor = new Color(255, 246, 215);
    g.lineWidth = 3;
    g.moveTo(0, -17);
    g.bezierCurveTo(-37, 6, -13, 27, 0, 11);
    g.bezierCurveTo(13, 27, 37, 6, 0, -17);
    g.close();
    g.fill();
    g.stroke();
    g.fillColor = new Color(255, 140, 130);
    g.moveTo(0, -11);
    g.bezierCurveTo(-29, 7, -10, 21, 0, 9);
    g.bezierCurveTo(10, 21, 29, 7, 0, -11);
    g.fill();
    g.fillColor = new Color(255, 239, 211);
    g.ellipse(-9, 9, 3.5, 2.5);
    g.fill();
    n.setPosition(x, y, 0);
    n.setScale(0.3, 0.3, 1);
    const alpha = n.addComponent(UIOpacity);
    tween(n).to(0.22, { scale: new Vec3(1.18, 1.18, 1) }, { easing: 'backOut' })
        .to(0.78, { position: new Vec3(x + 8, y + 60, 0) }, { easing: 'sineOut' })
        .call(() => n.destroy()).start();
    tween(alpha).delay(0.55).to(0.43, { opacity: 0 }).start();
}

// Keep a moving character's touch rectangle, wish and shadow with its feet.
class Resident {
    private frames: Record<string, SpriteFrame> = {};
    private tail: Node | null = null;
    private shape: UITransform;
    private hit: UITransform;
    private rug: boolean;
    public posture = '';

    constructor(public id: string, public node: Node, private sprite: Sprite, private shadow: Node,
        private steps: { step_a?: SpriteFrame; step_b?: SpriteFrame },
        private dress: (key: string, w: number, h: number) => void,
        private sound?: (node: Node, sound: string) => void) {
        this.rug = id === 'cat_orange' || id === 'cat_ragdoll';
        this.shape = sprite.node.getComponent(UITransform)!;
        this.hit = node.getComponent(UITransform)!;
        this.shadow.active = this.rug;
        if (id === 'cat_calico') {
            this.tail = part(sprite.node, 'tigerTail', 93, 76, -91, -52, 1);
            this.tail.active = false;
        }
        this.load(POSES[id][0]);
    }

    private requested = new Set<string>();
    private load(key: string): void {
        if (this.requested.has(key)) return;
        this.requested.add(key);
        const path = key === 'sit' ? 'textures/cats/cat_orange'
            : key === 'happy' ? 'textures/cats/cat_orange_happy' : ART + key;
        AssetManager.loadSpriteFrame(path, frame => {
            if (frame && this.sprite.isValid) this.frames[key] = frame;
        });
    }

    warm(index: number): void {
        if (index < POSES[this.id].length) this.load(POSES[this.id][index]);
    }

    pose(key: string, x: number, y: number, w: number, h: number, angle = 0, flip = false, airborne = false): void {
        if (this.posture !== key) {
            if (key === 'yawn') this.sound?.(this.node, 'cat_yawn');
            if (key === 'cloudPress' && this.posture !== 'cloudLift') this.sound?.(this.node, 'cat_knead');
            if (key === 'cloudCurl') this.sound?.(this.node, 'cat_rumble');
            if (key === 'orangeLean') this.sound?.(this.node, 'cat_purr');
            if (key === 'crouch' && this.posture === 'land') this.sound?.(this.node, 'cat_paws');
            this.posture = key;
        }
        if (!this.frames[key] && key !== 'step_a' && key !== 'step_b') this.load(key);
        const frame = this.frames[key] || (key === 'step_a' || key === 'step_b' ? this.steps[key] : null);
        if (frame && frame !== this.sprite.spriteFrame) this.sprite.spriteFrame = frame;
        const scale = this.rug ? Math.min(2, w / 114) : 1;
        this.node.setPosition(x, y, 0);
        this.node.setScale(scale, scale, 1);
        this.hit.setContentSize(w / scale, Math.max(90, h / scale));
        this.shape.setContentSize(w / scale, h / scale);
        this.sprite.node.setScale(flip ? -1 : 1, 1, 1);
        this.sprite.node.angle = angle;
        if (frame) this.dress(key, w / scale, h / scale);
        if (this.rug) {
            const margin = key === 'step_a' || key === 'step_b' || key === 'sit' || key === 'happy' ? 0.05 : 0.02;
            this.shadow.setPosition(0, (margin - 0.5) * h / scale, 0);
        }
        if (this.tail) {
            this.tail.active = key === 'calicoRest' || key === 'calicoBlink';
            if (this.tail.active) {
                this.tail.setPosition(-91 * w / 275, -52 * h / 257, 0);
                this.tail.setScale(w / 275, h / 257, 1);
            }
        }
        const wish = this.node.getChildByName('CatWish');
        if (wish) {
            wish.active = !airborne;
            wish.setScale(1 / scale, 1 / scale, 1);
        }
    }

    swish(t: number): void {
        if (this.tail) this.tail.angle = 12 * Math.sin(t * 2.6) + 4 * Math.sin(t * 4.9);
    }
}

// One shared clock coordinates paw contacts with the other cat and the toys.
// No reward, save write or input event is issued by an idle animation.
export class ShopMotion {
    private residents: Record<string, Resident> = {};
    private clock = 0;
    private nextVisit = 4.7;
    private lastStop?: Stop;
    private visit?: { id: string; stop: Stop; start: number };
    private obstacles: { id: Stop; box: Box }[] = [];
    private lastLayout?: Record<string, ShopSlot>;
    // Leave time to lower the paw before the first counter visit at 4.7s.
    private waveAt = 2.8;
    private happyUntil = 0;
    private pairStart = 22.6;
    private kneadStart = -10;
    private nextKnead = 0.58;
    private lookStart = -10;
    private newStop?: Stop;
    private settling?: Resident;
    private playStart = 9.8;
    private pawStart = 6.6;
    private sleepStart = 4;
    private jumpStart = 14;
    private tillStart = -10;
    private leafStart = -10;
    private lampStart = -10;
    private treeStyle = -1;
    private hasShelf = false;
    private entering = false;
    private pom: Node | null = null;
    private leaves: Node;
    private bell: Node | null = null;
    private register: Node;
    private lamp: Node;
    private spool: Node;
    private strand: Node;

    constructor(private fx: Node, private sound?: (node: Node, sound: string) => void) {}

    resting(id: string): boolean {
        return ['cloudCurl', 'blueNap', 'tuck', 'yawn', 'calicoRest', 'orangeLoaf'].includes(this.residents[id]?.posture);
    }

    private get onTreeTrip(): boolean {
        const t = this.clock - this.jumpStart;
        return t >= 0 && t < TRIP_TIME;
    }

    addResident(id: string, node: Node, sprite: Sprite, shadow: Node,
        steps: { step_a?: SpriteFrame; step_b?: SpriteFrame },
        dress: (key: string, w: number, h: number) => void): void {
        this.residents[id] = new Resident(id, node, sprite, shadow, steps, dress, this.sound);
    }

    // Return an optional fixed local coordinate system for layered furniture.
    assemble(id: string, art: Node, style: number): [number, number] | null {
        switch (id) {
            case 'furn_shelf':
                this.hasShelf = true;
                break;
            case 'furn_cat_tree':
                this.pom = null;
                this.treeStyle = style;
                if (style === 1) {
                    this.pom = part(art, 'pom', 48, 79, -77, 40, 1);
                    return [252, 324];
                }
                // The forest tree already has a hanging star.
                if (style === 2) return null;
                this.pom = part(art, 'pom', 96, 159, -128, 230, 1);
                return [384, 744];
            case 'furn_plant':
                if (style) {
                    this.leaves = art;
                    art.getComponent(UITransform)!.setAnchorPoint(0.5, 0);
                    return null;
                }
                this.leaves = part(art, 'leaves', 314, 271, 0, -43, 0);
                return [314, 456];
            case 'furn_counter':
                this.bell = null;
                if (style) {
                    this.register = art;
                    return null;
                }
                this.register = part(art, 'register', 210, 126, -118, 46, 0);
                this.bell = part(art, 'brass', 91, 71, 34, 47, 0);
                return [520, 344];
            case 'furn_lamp':
                this.lamp = art;
                art.getComponent(UITransform)!.setAnchorPoint(0.5, 1);
                break;
        }
        return null;
    }

    addYarn(parent: Node, tap: () => void): void {
        this.strand = createSpriteNode(parent, ART + 'strand', 1, 1);
        this.spool = createSpriteNode(parent, ART + 'spool', 90, 90);
        this.spool.on(Node.EventType.TOUCH_END, tap);
    }

    welcomeCloud(): void {
        this.entering = true;
        this.pairStart = 1.54;
        this.nextKnead = 4.75;
        this.nextVisit = 9;
    }

    // Only a completed purchase calls this. Keep the response on the room clock,
    // so a new build replaces it and a modal pauses it without queuing callbacks.
    furnished(id: string): void {
        if (id === 'furn_rug') return;
        this.nextKnead = 13.6;
        if (id === 'furn_plant' || (id === 'furn_cat_tree' && !this.residents.cat_calico)) {
            this.newStop = id;
            this.nextVisit = 0.66;
        } else if (id === 'furn_lamp') {
            this.lampStart = 0.42;
            this.lookStart = 0.32;
        } else if (id === 'furn_shelf') {
            this.settling = this.residents.cat_blue;
            this.sleepStart = 0.5;
        } else if (id === 'furn_cat_tree') {
            this.settling = this.residents.cat_calico;
            this.pawStart = 0.52;
        }
        // The ledge is still growing into place for the first 0.46 seconds.
        if (this.settling) this.settling.node.active = false;
    }

    pet(id: string, playBall = false): void {
        const cat = this.residents[id];
        if (!cat) return;
        const pos = cat.node.position;
        heart(this.fx, pos.x, pos.y + (id === 'cat_blue' ? 48 : 95));
        if (id === 'cat_blue') this.sleepStart = this.clock;
        if (id === 'cat_calico' && !this.onTreeTrip) {
            this.pawStart = this.clock;
        }
        if (id === 'cat_orange' || id === 'cat_ragdoll') {
            if (playBall && this.spool) this.touch('yarn');
            else this.greet();
        }
    }

    private greet(): void {
        this.interruptRest();
        // Finish the return stride before a requested greeting or ball pass.
        this.pairStart = this.visit ? this.visit.start + VISIT : this.clock;
        this.happyUntil = this.pairStart + 0.65;
        if (this.playStart < this.pairStart + 3.5) this.playStart = this.pairStart + 4.8;
    }

    private interruptRest(): void {
        this.lookStart = -10;
        this.kneadStart = -10;
        this.nextKnead = this.clock + 6;
    }

    touch(id: string): void {
        switch (id) {
            case 'yarn':
                this.interruptRest();
                this.playStart = this.visit ? this.visit.start + VISIT : this.clock;
                if (this.pairStart < this.playStart + 4) this.pairStart = this.playStart + 5;
                AudioManager.instance.playSfx('sfx_bubble', 0.6);
                break;
            case 'furn_counter':
                this.tillStart = this.clock;
                break;
            case 'furn_plant': this.leafStart = this.clock; break;
            case 'furn_lamp':
                this.lampStart = this.clock;
                if (!this.visit && !this.entering) this.lookStart = this.clock;
                break;
            case 'furn_cat_tree':
                if (!this.onTreeTrip) this.jumpStart = this.clock;
                break;
            case 'furn_shelf': this.sleepStart = this.clock; break;
        }
    }

    // The shop uses painted poses and different sizes from the other rooms.
    // Keep the pair together, moving only their resting marks if a dragged
    // planter or shelf now occupies the rug. Never move the player's furniture.
    private prepareAisle(slots: Record<string, ShopSlot>): void {
        this.lastLayout = slots;
        this.obstacles = [];
        const add = (id: Stop, radius: number, depth: number) => {
            const s = slots[id], base = s.y - s.h / 2;
            const width = s.w * radius + 22;
            this.obstacles.push({id, box: {left: s.x - width, right: s.x + width,
                low: base - 10, high: base + s.h * depth}});
        };
        if (this.hasShelf) add('furn_shelf', 0.4, 0.2);
        if (this.treeStyle >= 0) add('furn_cat_tree', 0.39, 0.18);
        if (this.leaves) add('furn_plant', 0.24, 0.32);
        if (this.register) add('furn_counter', 0.41, 0.24);
        const pair = this.residents.cat_ragdoll ? [slots.cat_orange, slots.cat_ragdoll] : [slots.cat_orange];
        const valid = (dx: number, dy: number) => pair.every(a => {
            const p = {x: a.x + dx, y: a.y - a.h / 2 + dy};
            return Math.abs(p.x - slots.furn_counter.x) + a.w / 2 < 350 &&
                !this.obstacles.some(o => intersects(p, p, o.box));
        });
        if (valid(0, 0)) return;
        for (let r = 16; r <= 192; r += 16) {
            for (const dx of [0, -r, r]) for (const dy of [0, -r, r]) {
                if (dy < -32 || !valid(dx, dy)) continue;
                for (const a of pair) { a.x += dx; a.y += dy; }
                return;
            }
        }
    }

    update(dt: number, slots: Record<string, ShopSlot>): void {
        if (slots !== this.lastLayout) this.prepareAisle(slots);
        const last = this.clock;
        this.clock += Math.min(dt, 0.08);
        const t = this.clock;
        // Prioritize the four visible poses over the later animation frames.
        const batch = Math.floor(t * 8);
        if (batch > Math.floor(last * 8) && batch < 10) {
            for (const id in this.residents) {
                const key = POSES[id][batch];
                // Before the second resident arrives there is no shared yarn
                // game. Keep the solo greeting and counter visit fully warm.
                if (id === 'cat_orange' && (!this.spool
                    ? key === 'orangeOffer' || key === 'orangeLean' || key === 'orangeLoaf'
                    : key === 'sit' || key === 'happy')) continue;
                if (!this.leaves && (key === 'orangeStep' || key === 'orangeSniff')) continue;
                if (!this.lamp && key === 'orangeLook') continue;
                this.residents[id].warm(batch);
            }
        }
        // Reserve the whole return stride or nap before the next shared action.
        const freeAt = Math.max(t + 1, this.kneadStart + KNEAD, this.visit ? this.visit.start + VISIT : 0);
        if (t - this.pairStart > 22) this.pairStart = freeAt;
        if (t - this.playStart > 22) this.playStart = Math.abs(freeAt - this.pairStart) < 4 ? this.pairStart + 4.8 : freeAt;
        if (t - this.pawStart > 21) this.pawStart = t + 1;
        if (t - this.sleepStart > 17) this.sleepStart = t + 1;
        if (t - this.jumpStart > 27) this.jumpStart = t + 1;
        const greeting = t - this.pairStart;
        const play = t - this.playStart;
        const paw = t - this.pawStart;
        const jump = t - this.jumpStart;
        this.planVisit(slots, greeting, play);
        if (this.spool && t >= this.nextKnead && !this.visit && !this.entering &&
            (greeting < -KNEAD || greeting > 3.1) && (play < -KNEAD || play > 3.6)) {
            this.kneadStart = t;
            this.nextKnead = t + 20 + Math.random() * 6;
        }
        this.rug(slots, greeting, play);
        if (this.visit) this.explore(slots, last);
        if (this.residents.cat_calico) {
            if (this.treeStyle >= 0) this.tree(slots, paw, jump);
            else {
                const a = slots.cat_calico;
                const h = a.h + 2 * Math.sin(t * 2.4);
                this.residents.cat_calico.pose(paw >= 0 && paw < 1.4 ? 'watch' : 'crouch',
                    a.x, a.y + (h - a.h) / 2, a.w, h, 0, true);
            }
        }
        if (this.residents.cat_blue) this.shelf(slots.cat_blue, t - this.sleepStart);
        if (this.settling && t >= 0.42) {
            const node = this.settling.node;
            node.active = true;
            const scale = 0.72 + 0.28 * ease((t - 0.42) / 0.2);
            node.setScale(scale, scale, 1);
            if (scale === 1) this.settling = undefined;
        }
        if (last < this.pairStart + 1.65 && greeting >= 1.65 &&
            this.residents.cat_orange && this.residents.cat_ragdoll) {
            heart(this.fx, slots.furn_rug.x, slots.cat_orange.y + slots.cat_orange.h * 0.4);
        }
        this.layoutWishes(slots);
        // Each pendulum starts from its attachment point, with diminishing amplitude.
        const tap = t - this.tillStart;
        if (this.bell) {
            this.register.setPosition(-118, 46 - 5 * pulse(tap, 0.18), 0);
            this.bell.angle = 17 * swing(tap, 26, 4);
        } else if (this.register) this.register.setPosition(0, -5 * pulse(tap, 0.18), 0);
        if (this.leaves) this.leaves.angle = Math.sin(t * 1.65) * (0.6 + pulse(t % 9, 3) * 1.8) + 7 * swing(t - this.leafStart, 7, 2);
        if (this.lamp) this.lamp.angle = 0.9 * Math.sin(t * 1.38) + 9 * swing(t - this.lampStart, 6, 1.6);
        const batting = this.residents.cat_calico && !this.onTreeTrip;
        if (this.pom) this.pom.angle = Math.sin(t * 3) * 3 + (batting ? -39 * swing(paw - 0.7, 7.8, 1.72) : 0);
    }

    private layoutWishes(slots: Record<string, ShopSlot>): void {
        const cx = slots.furn_counter.x;
        // The lamp mount follows the awning even before the lamp is built.
        // Reserve the strip above the cats for the reward ribbon on short screens.
        const ceiling = slots.furn_lamp.y + slots.furn_lamp.h / 2 - 128;
        const paired = !!this.residents.cat_ragdoll;
        let previous: { x: number; y: number } | undefined;
        for (const id in this.residents) {
            const node = this.residents[id].node;
            const wish = node.getChildByName('CatWish');
            if (!wish?.active) continue;
            const { x, y } = node.position;
            const scale = node.scale.x;
            const size = node.getComponent(UITransform)!;
            const perch = id === 'cat_calico' || id === 'cat_blue';
            const side = x < cx ? 1 : -1;
            const offset = perch ? side * ((size.width || slots[id].w) * scale / 2 + WISH_WIDTH / 2 + 12)
                : paired ? (id === 'cat_orange' ? -16 : 16) : 0;
            const limit = 351 - WISH_WIDTH / 2 - 8;
            const tx = Math.max(cx - limit, Math.min(cx + limit, x + offset));
            // Keep the tag clear of the ears when the pair crouch or change poses.
            const height = Math.max(size.height * scale, slots[id].h);
            let ty = Math.min(ceiling, y + (perch ? 0 : height / 2 + 56) + Math.sin(this.clock * 2.6) * 3);
            if (previous && Math.abs(tx - previous.x) < WISH_WIDTH + 6 && Math.abs(ty - previous.y) < 86) {
                ty = previous.y + ((!perch || ty > previous.y) && previous.y + 90 < ceiling ? 90 : -90);
            }
            wish.setPosition((tx - x) / scale, (ty - y) / scale, 0);
            const tail = wish.getChildByName('WishTag')?.getChildByName('Tail');
            if (tail) {
                const tilt = Math.max(-1, Math.min(1, (y - ty) / 86));
                tail.angle = perch ? -side * (90 + 36 * tilt) : 0;
                tail.setPosition(perch ? -side * 73 : Math.max(-48, Math.min(48, x - tx)), perch ? tilt * 15 : -21, 0);
            }
            previous = { x: tx, y: ty };
        }
    }

    // Use gaps between the existing shared animations, never interrupt an arrival or a jump.
    private planVisit(s: Record<string, ShopSlot>, meet: number, play: number): void {
        if (this.visit && this.clock >= this.visit.start + VISIT) this.visit = undefined;
        if (this.visit || this.clock < this.nextVisit || this.entering || this.clock - this.kneadStart < KNEAD) return;
        if (this.spool && ((meet > -VISIT && meet < 3.2) || (play > -VISIT && play < 3.6))) return;
        if (this.treeStyle >= 0 && this.residents.cat_calico &&
            (this.onTreeTrip || (this.jumpStart > this.clock && this.jumpStart - this.clock < VISIT))) return;
        const stops: Stop[] = [];
        if (this.leaves) stops.push('furn_plant');
        if (this.hasShelf) stops.push('furn_shelf');
        if (this.treeStyle >= 0) stops.push('furn_cat_tree');
        if (this.register) stops.push('furn_counter');
        if (!stops.length) return;
        if (stops.length > 1 && this.lastStop && stops.includes(this.lastStop)) stops.splice(stops.indexOf(this.lastStop), 1);
        const stop = this.newStop && stops.includes(this.newStop) ? this.newStop :
            this.lastStop ? stops[Math.floor(Math.random() * stops.length)] : stops[0];
        this.newStop = undefined;
        const id = this.residents.cat_ragdoll && stop !== 'furn_counter' &&
            s[stop].x > s.furn_rug.x ? 'cat_ragdoll' : 'cat_orange';
        if (!this.residents[id]) return;
        this.lastStop = stop;
        this.visit = { id, stop, start: this.clock };
        this.nextVisit = this.clock + VISIT + 5 + Math.random() * 5;
    }

    private explore(s: Record<string, ShopSlot>, last: number): void {
        const { id, stop, start } = this.visit!;
        const t = this.clock - start;
        const a = s[id], target = s[stop], cx = s.furn_counter.x;
        const cloud = id === 'cat_ragdoll';
        const left = stop === 'furn_counter' || target.x < a.x;
        const feet = a.y - a.h / 2;
        const depth = ease(Math.min(t, VISIT - t) / WALK);
        const atStop = t >= WALK && t <= VISIT - WALK;
        const plant = stop === 'furn_plant';
        const sniff = pulse(t - WALK, 0.52) + 0.8 * pulse(t - WALK - 0.62, 0.48);
        const h = a.h * (1 - 0.21 * depth);
        // Recompute against current slots after resizing. Stay on the visitor's side of the pair.
        const arrivalH = a.h * 0.79;
        const pad = plant ? target.w * 0.24 + arrivalH * 0.38 : target.w * 0.32 + arrivalH * 0.25;
        let x = target.x + (left ? pad : -pad);
        if (stop === 'furn_counter') x = cx - target.w * 0.21;
        if (this.spool) x = cloud ? Math.max(x, a.x) : Math.min(x, a.x);
        x = Math.max(cx - 342 + arrivalH / 2, Math.min(cx + 342 - arrivalH / 2, x));
        const y = plant ? Math.max(feet, target.y - arrivalH * 0.48) :
            Math.max(feet, Math.min(feet + a.h * 1.25, target.y - target.h / 2 - arrivalH * 0.13));
        // A scripted visit cannot take a long detour without missing the
        // shared animation beat. Skip this stop if another prop is in its way.
        if (this.obstacles.some(o => o.id !== stop && intersects({x: a.x, y: feet}, {x, y}, o.box))) {
            this.visit = undefined;
            this.nextVisit = this.clock + 2;
            return;
        }
        const stride = Math.sin(depth * Math.PI * 6);
        if (plant && atStop) {
            // Keep the paws planted through two little sniffs. Both nose poses face right.
            const width = h * 1.06;
            const height = width * (cloud ? 0.736 : sniff > 0.15 ? 0.78 : 0.85);
            const key = cloud ? 'cloudBat' : sniff > 0.15 ? 'orangeSniff' : 'orangeStep';
            this.residents[id].pose(key, x + (left ? -1 : 1) * sniff * 6, y + height / 2,
                width, height, (left ? -1 : 1) * sniff * 3, left);
        } else if (atStop) {
            // Sit before lifting the paw. A small shift over the supporting leg
            // keeps the feet on the counter's floor line through both nods.
            const beat = t - WALK;
            const lift = ease((beat - 0.1) / 0.24) - ease((beat - 0.86) / 0.32);
            const raised = lift > 0.28;
            const key = cloud ? (raised ? 'cloudHi' : 'cloudSit') : (raised ? 'orangeHi' : 'orangeSit');
            const lean = (left ? -1 : 1) * (lift + 0.5 * sniff * sniff);
            const height = h * (1 + 0.022 * lift - 0.014 * sniff * sniff);
            this.residents[id].pose(key, x + h * lean * 0.017, y + height / 2,
                h * 0.95, height, -2.2 * lean, left !== cloud);
        } else {
            // Walking frames have a 5% lower margin, seated frames about 2%.
            const rise = h * (0.015 * stride * stride - 0.03);
            this.residents[id].pose(stride > 0 ? 'step_a' : 'step_b', a.x + (x - a.x) * depth,
                feet + (y - feet) * depth + h / 2 + rise, h, h, 0,
                (x < a.x) !== (t > VISIT / 2));
        }
        if (last < start + WALK + 0.35 && t >= WALK + 0.35) {
            if (stop === 'furn_counter') this.tillStart = this.clock;
            if (stop === 'furn_shelf') this.sleepStart = this.clock;
            if (stop === 'furn_cat_tree') this.pawStart = this.clock;
        }
        if (plant && ((last < start + WALK + 0.19 && t >= WALK + 0.19) ||
            (last < start + WALK + 0.81 && t >= WALK + 0.81))) {
            this.leafStart = this.clock;
        }
        const friend = this.residents[cloud ? 'cat_orange' : 'cat_ragdoll'];
        if (friend && t > VISIT - 0.85) {
            const b = s[friend.id];
            const answer = pulse(t - VISIT + 0.85, 0.85) ** 2;
            const stretch = b.h * 0.026 * answer;
            friend.pose(cloud ? 'orangeHi' : 'cloudHi', b.x, b.y + stretch / 2,
                b.w, b.h + stretch, (cloud ? -2.5 : 2.5) * answer);
            if (last < start + VISIT - 0.35 && t >= VISIT - 0.35) heart(this.fx, s.furn_rug.x, b.y + b.h * 0.46);
        }
    }

    private rug(s: Record<string, ShopSlot>, meet: number, play: number): void {
        const orange = this.residents.cat_orange;
        const cloud = this.residents.cat_ragdoll;
        const t = this.clock;
        const looking = t - this.lookStart;
        const notice = !!this.newStop && t < 0.66;
        const watch = orange && !this.visit && !this.entering &&
            (notice || (looking >= 0 && looking < 2.1 && (meet < 0 || meet > 3) && (play < 0 || play > 3.55)));
        if (watch) {
            const a = s.cat_orange;
            const lift = pulse(notice ? t : looking, notice ? 0.66 : 2.1);
            const h = a.h * (0.98 + lift * 0.046);
            orange.pose(notice ? 'orangeSit' : 'orangeLook', a.x, a.y + (h - a.h) / 2,
                h * (notice ? 0.95 : 0.89), h, lift * 4, notice ? s[this.newStop!].x < a.x : a.x > s.furn_lamp.x);
        }
        if (!this.spool) {
            if (orange && !this.visit && !watch) {
                const a = s.cat_orange;
                if (t > this.waveAt + 0.72) this.waveAt = t + 7 + Math.random() * 4;
                const h = a.h * (1 + Math.sin(t * 2.2) * 0.012);
                const hop = pulse(t - this.happyUntil + 0.65, 0.48) ** 2 * a.h * 0.048;
                orange.pose(t >= this.waveAt || t < this.happyUntil ? 'happy' : 'sit',
                    a.x, a.y + (h - a.h) / 2 + hop, a.w * 1.06, h, Math.sin(t * 1.6) * 1.15);
            }
            return;
        }
        const yarn = s.yarn;
        const roll = cloud ? ease((play - 1.04) / 0.58) - ease((play - 1.62) / 1.44) : 0;
        const bx = yarn.x - yarn.w * 0.175;
        const by = yarn.y + 0.14 * yarn.h;
        const radius = 0.249 * yarn.w;
        // Cloud rolls the ball to Orange, who nudges it back.
        const pass = cloud && orange ? ease((play - 1.64) / 0.73) - ease((play - 2.44) / 0.94) : 0;
        const contact = s.cat_orange.x + s.cat_orange.w * 0.34;
        const pawY = s.cat_orange.y - s.cat_orange.h / 2 - radius * 0.65;
        const distance = roll * yarn.w * 0.33 + pass * (contact - bx);
        const bounce = Math.abs(Math.sin(Math.PI * pass * 2)) * radius * 0.28;
        this.spool.setPosition(bx + distance, by + 4 * roll + bounce + pass * (pawY - by), 0);
        this.spool.setScale(radius / 45, radius / 45, 1);
        this.spool.angle = -distance / radius * 180 / Math.PI;
        // Let the loose end trail behind the rolling ball instead of stretching it across the rug.
        const slack = Math.max(-0.34 * yarn.w, distance);
        this.strand.setPosition(yarn.x + yarn.w * 0.24 + distance - slack * 0.5,
            yarn.y - yarn.h * 0.26 + pass * (pawY - by), 0);
        this.strand.setScale(0.53 * yarn.w - slack, 0.48 * yarn.h, 1);

        const lean = ease((meet - 1.1) / 0.48) - ease((meet - 2.45) / 0.55);
        const cuddling = meet > 1.33 && meet < 2.72;
        const batting = play >= 0 && play < 3.55;
        if (orange && !watch && this.visit?.id !== orange.id) {
            const a = s.cat_orange;
            const loaf = batting && play > 0.34 && play < 3.06;
            const wave = meet >= 0 && meet < 1.1;
            const offering = !batting && !lean && t % 11 > 2.9 && t % 11 < 4.5;
            const key = loaf ? 'orangeLoaf' : cuddling ? 'orangeLean' :
                wave ? 'orangeHi' : offering ? 'orangeOffer' : 'orangeSit';
            const h = a.h * (loaf ? 0.725 : cuddling ? 0.91 : 1) + 2.2 * Math.sin(2.6 * t);
            const w = loaf ? h * 1.35 : cuddling ? h * 1.01 : a.w;
            const angle = -2.5 * lean + Math.sin(t * 1.6) - 3 * pulse(meet, 1.1) ** 2;
            const push = pulse(play - 2.19, 0.51);
            orange.pose(key, a.x + a.h * (0.024 * lean + 0.072 * push),
                a.y + (h - a.h) / 2 - 6 * push, w, h, angle - 6 * push);
        }
        if (!cloud || this.visit?.id === cloud.id) return;
        const a = s.cat_ragdoll;
        if (this.entering && t < 1.74) {
            const progress = Math.max(0, (t - 0.58) / 1.16);
            const step = progress * Math.PI * 8;
            cloud.pose(Math.sin(step) > 0 ? 'step_a' : 'step_b',
                a.x + (s.furn_counter.x + 480 - a.x) * (1 - progress),
                a.y + Math.abs(Math.sin(step)) * 8, a.h, a.h, 0, true);
            return;
        }
        this.entering = false;
        const rest = t - this.kneadStart;
        if (rest >= 0 && rest < KNEAD) {
            // Shift weight between the two forepaws, then lower the chin onto them.
            const beat = rest / 0.34;
            const curled = beat >= 6;
            const key = curled ? 'cloudCurl' : Math.floor(beat) % 2 ? 'cloudLift' : 'cloudPress';
            const weight = curled ? 0 : Math.sin(beat * Math.PI);
            const w = a.h * 1.015;
            const h = w * (curled ? 0.745 + Math.sin(rest * 4) * 0.011 : 0.836 - 0.036 * Math.abs(weight));
            cloud.pose(key, a.x + a.h * (0.032 + 0.022 * weight), a.y + (h - a.h) / 2, w, h, -2 * weight);
            return;
        }
        if (batting && play > 0.25 && play < 2.98) {
            const move = ease((play - 0.25) / 0.68) - ease((play - 2.24) / 0.74);
            const bat = play >= 0.78 && play < 2.44;
            const step = Math.floor(play * 9) % 2 === 0 ? 'step_a' : 'step_b';
            const h = a.h * (bat ? 0.715 : 0.91);
            const w = h * (bat ? 1.36 : 1);
            const paw = pulse(play - 0.8, 0.48);
            const x = a.x + (bx - 0.39 * w - a.x) * move;
            const feet = a.y - a.h * 0.5;
            const y = feet + (by + radius - feet) * move;
            cloud.pose(bat ? 'cloudBat' : step, x - 8 + paw * 10, y + h / 2 - paw * 14, w, h, -paw * 4, play > 2.44);
            return;
        }
        const smile = meet > 0.34 && meet < 1.23;
        const h = a.h * (cuddling ? 0.91 : 1) + 2.4 * Math.sin(t * 2.2 + 1);
        cloud.pose(cuddling ? 'cloudLean' : smile ? 'cloudHi' : 'cloudSit',
            a.x - a.h * 0.031 * lean, a.y + (h - a.h) / 2, cuddling ? h * 0.99 : a.w, h,
            3 * lean + 4 * pulse(meet, 0.94) + 1.5 * Math.sin(t * 1.7));
    }

    private shelf(a: ShopSlot, t: number): void {
        const cat = this.residents.cat_blue;
        const yawn = this.hasShelf && t > 0.64 && t < 1.82;
        const key = !this.hasShelf ? 'tuck' : yawn ? 'yawn' : t >= 0 && t < 2.34 ? 'bluePeek' :
            t > 2.34 && t < 9 ? 'tuck' : 'blueNap';
        const h = a.w * (yawn ? 0.73 : key === 'tuck' ? 0.68 : 0.62)
            + Math.sin(this.clock * 1.6) * 2.6;
        const stretch = pulse(t - 0.6, 1.25);
        cat.pose(key, a.x - 3 * stretch, a.y + (h - a.h) / 2 + 2 * stretch,
            a.w, h, -2.5 * stretch);
    }

    private tree(s: Record<string, ShopSlot>, paw: number, jump: number): void {
        const a = s.cat_calico;
        const tree = s.furn_cat_tree;
        const cat = this.residents.cat_calico;
        const stops = TREE_STOPS[this.treeStyle];
        if (this.onTreeTrip) {
            const ground = jump - 3 * STEP_TIME;
            const [baseX, baseY] = stops[3];
            if (ground >= 0 && ground < FLOOR_TIME) {
                // Two short strides out from the base, look back, gather to jump up.
                const walk = Math.min(ground, FLOOR_TIME - ground);
                const left = tree.x > s.furn_counter.x;
                const y = tree.y + tree.h * (0.5 - baseY);
                const start = tree.x + tree.w * baseX;
                let stride = tree.w * (left ? -0.33 : 0.33);
                for (const o of this.obstacles) {
                    if (o.id === 'furn_cat_tree' || !intersects({x: start, y}, {x: start + stride, y}, o.box)) continue;
                    stride = left ? Math.min(0, o.box.right - start + 2) : Math.max(0, o.box.left - start - 2);
                }
                const x = start + stride * ease(walk / 0.72);
                const gathered = walk > 0.72 || walk < 0.12;
                const step = Math.floor(walk * 8) % 2 === 0 ? 'step_a' : 'step_b';
                const h = a.h * 0.819;
                cat.pose(gathered ? 'crouch' : step, x, y + h / 2, h, h, 0,
                    (gathered ? ground < 0.5 : ground > FLOOR_TIME / 2) !== left, true);
                return;
            }
            const flightTime = jump - (ground >= FLOOR_TIME ? FLOOR_TIME : 0);
            const leg = Math.min(5, Math.floor(flightTime / STEP_TIME));
            const local = flightTime - leg * STEP_TIME;
            const progress = Math.max(0, Math.min(1, (local - 0.19) / 0.54));
            const from = stops[JUMP_ROUTE[leg]], to = stops[JUMP_ROUTE[leg + 1]];
            const right = to[0] > from[0];
            const x = tree.x + tree.w * (from[0] + (to[0] - from[0]) * progress);
            const lift = 4 * progress * (1 - progress);
            const y = tree.y + tree.h * (0.5 - from[1] + (from[1] - to[1]) * progress + 0.19 * lift);
            const key = progress === 0 || progress === 1 ? 'crouch' :
                progress < 0.32 ? 'rise' : progress < 0.61 ? 'leap' : 'land';
            const w = a.w * (key === 'leap' ? 1.02 : key === 'land' ? 0.66 : 0.79);
            const h = w * (key === 'leap' ? 0.53 : key === 'land' ? 1.35 : 0.97);
            // Interpolate the body centre, independent of the length of the outstretched legs.
            cat.pose(key, x, y + a.h * 0.41 - lift * 35 - 6 * pulse(local, 0.19), w, h, 0, right, true);
            return;
        }
        if (paw >= 0 && paw < 1.76) {
            const bat = paw > 0.44 && paw < 0.98;
            const reach = pulse(paw - 0.42, 0.58);
            const w = a.w * 1.02;
            const h = w * (bat ? 0.89 : 0.78);
            const x = a.x - 0.04 * w;
            const y = a.y + (this.treeStyle ? 0.24 : 0.21) * w - (bat ? 0.063 * w : 0);
            // At full reach place the paw at the pom's upper edge on either screen ratio.
            const contactX = tree.x - tree.w * [0.333, 0.306, 0.28][this.treeStyle] + w * 0.105;
            const contactY = tree.y + tree.h * [0.192, -0.064, 0.09][this.treeStyle] + h * 0.51;
            cat.pose(bat ? 'reach' : 'watch', x + (contactX - x) * reach,
                y + (contactY - y) * reach, w, h, 11 * reach);
            return;
        }
        const h = a.h + 2 * Math.sin(this.clock * 2.4);
        cat.pose(this.clock % 4.23 < 0.19 ? 'calicoBlink' : 'calicoRest',
            a.x, a.y + (h - a.h) * 0.22, a.w, h, Math.sin(this.clock * 1.55));
        cat.swish(this.clock);
    }
}
