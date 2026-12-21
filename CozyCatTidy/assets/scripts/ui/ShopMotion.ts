import { Color, Graphics, Node, Sprite, SpriteFrame, tween, UIOpacity, UITransform, Vec3 } from 'cc';
import { AssetManager } from '../core/AssetManager';
import { AudioManager } from '../core/AudioManager';
import { createSpriteNode, createUINode } from './UIHelper';
import { ShopSlot, TREE_STOPS } from './FurnishedShop';

const JUMP_ROUTE = [0, 1, 2, 3, 2, 1, 0];
const STEP_TIME = 0.87;
const FLOOR_TIME = 1.94;
const TRIP_TIME = 6 * STEP_TIME + FLOOR_TIME;
const ART = 'textures/shopHome/';
const POSES: Record<string, string[]> = {
    cat_orange: ['orangeOffer', 'orangeSit', 'orangeHi', 'orangeLean', 'orangeLoaf'],
    cat_ragdoll: ['cloudSit', 'cloudHi', 'cloudLean', 'cloudBat'],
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
    g.fillColor = new Color(245, 99, 103);
    g.strokeColor = new Color(255, 247, 218);
    g.lineWidth = 2.5;
    g.moveTo(0, -15);
    g.bezierCurveTo(-34, 5, -12, 25, 0, 10);
    g.bezierCurveTo(12, 25, 34, 5, 0, -15);
    g.close();
    g.fill();
    g.stroke();
    g.fillColor = new Color(255, 224, 199);
    g.circle(-8, 8, 2.5);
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

    constructor(public id: string, public node: Node, private sprite: Sprite, private shadow: Node,
        private steps: { step_a?: SpriteFrame; step_b?: SpriteFrame },
        private dress: (key: string, w: number, h: number) => void) {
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
        AssetManager.loadSpriteFrame(ART + key, frame => {
            if (frame && this.sprite.isValid) this.frames[key] = frame;
        });
    }

    warm(index: number): void {
        if (index < POSES[this.id].length) this.load(POSES[this.id][index]);
    }

    pose(key: string, x: number, y: number, w: number, h: number, angle = 0, flip = false, airborne = false): void {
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
        if (this.rug) this.shadow.setPosition(0, (6 - h / 2) / scale, 0);
        if (this.tail) {
            this.tail.active = key === 'calicoRest' || key === 'calicoBlink';
            if (this.tail.active) {
                this.tail.setPosition(-91 * w / 275, -52 * h / 257, 0);
                this.tail.setScale(w / 275, h / 257, 1);
            }
        }
        const wish = this.node.getChildByName('CatWish');
        if (wish) wish.active = !airborne;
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
    private pairStart = 1.1;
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

    constructor(private fx: Node) {}

    private get onTreeTrip(): boolean {
        const t = this.clock - this.jumpStart;
        return t >= 0 && t < TRIP_TIME;
    }

    addResident(id: string, node: Node, sprite: Sprite, shadow: Node,
        steps: { step_a?: SpriteFrame; step_b?: SpriteFrame },
        dress: (key: string, w: number, h: number) => void): void {
        this.residents[id] = new Resident(id, node, sprite, shadow, steps, dress);
    }

    // Return an optional fixed local coordinate system for layered furniture.
    assemble(id: string, art: Node, style: number): [number, number] | null {
        switch (id) {
            case 'furn_shelf':
                this.hasShelf = true;
                break;
            case 'furn_cat_tree':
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
    }

    pet(id: string): void {
        const cat = this.residents[id];
        if (!cat) return;
        const pos = cat.node.position;
        heart(this.fx, pos.x, pos.y + (id === 'cat_blue' ? 48 : 95));
        if (id === 'cat_blue') this.sleepStart = this.clock;
        if (id === 'cat_calico' && !this.onTreeTrip) {
            this.pawStart = this.clock;
        }
        if (id === 'cat_orange' || id === 'cat_ragdoll') this.greet();
    }

    private greet(): void {
        this.pairStart = this.clock;
        if (this.playStart < this.clock + 3.5) this.playStart = this.clock + 4.8;
    }

    touch(id: string): void {
        switch (id) {
            case 'yarn':
                this.playStart = this.clock;
                if (this.pairStart < this.clock + 4) this.pairStart = this.clock + 5;
                AudioManager.instance.playSfx('sfx_bubble', 0.6);
                break;
            case 'furn_counter':
                this.tillStart = this.clock;
                AudioManager.instance.playSfx('sfx_match_3', 0.66);
                break;
            case 'furn_plant': this.leafStart = this.clock; break;
            case 'furn_lamp': this.lampStart = this.clock; break;
            case 'furn_cat_tree':
                if (!this.onTreeTrip) this.jumpStart = this.clock;
                break;
            case 'furn_shelf': this.sleepStart = this.clock; break;
        }
    }

    update(dt: number, slots: Record<string, ShopSlot>): void {
        const last = this.clock;
        this.clock += Math.min(dt, 0.08);
        const t = this.clock;
        // Prioritize the four visible poses over the later animation frames.
        const batch = Math.floor(t * 8);
        if (batch > Math.floor(last * 8) && batch < 8) {
            for (const id in this.residents) this.residents[id].warm(batch);
        }
        if (t - this.pairStart > 22) this.pairStart = t + 1;
        if (t - this.playStart > 22) this.playStart = t + 1;
        if (t - this.pawStart > 21) this.pawStart = t + 1;
        if (t - this.sleepStart > 17) this.sleepStart = t + 1;
        if (t - this.jumpStart > 27) this.jumpStart = t + 1;
        const greeting = t - this.pairStart;
        const play = t - this.playStart;
        const paw = t - this.pawStart;
        const jump = t - this.jumpStart;
        this.rug(slots, greeting, play);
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
        if (last < this.pairStart + 1.65 && greeting >= 1.65 &&
            this.residents.cat_orange && this.residents.cat_ragdoll) {
            heart(this.fx, slots.furn_rug.x, slots.cat_orange.y + slots.cat_orange.h * 0.4);
        }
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

    private rug(s: Record<string, ShopSlot>, meet: number, play: number): void {
        const orange = this.residents.cat_orange;
        const cloud = this.residents.cat_ragdoll;
        if (!this.spool) return;
        const t = this.clock;
        const yarn = s.yarn;
        const roll = cloud ? ease((play - 1.04) / 0.58) - ease((play - 1.62) / 1.44) : 0;
        const bx = yarn.x - yarn.w * 0.175;
        const by = yarn.y + 0.14 * yarn.h;
        const radius = 0.249 * yarn.w;
        const distance = roll * yarn.w * 0.33;
        this.spool.setPosition(bx + distance, by + 4 * roll, 0);
        this.spool.setScale(radius / 45, radius / 45, 1);
        this.spool.angle = -distance / radius * 180 / Math.PI;
        this.strand.setPosition(yarn.x + yarn.w * 0.24 + distance * 0.5, yarn.y - yarn.h * 0.26, 0);
        this.strand.setScale(0.53 * yarn.w - distance, 0.48 * yarn.h, 1);

        const lean = ease((meet - 1.1) / 0.48) - ease((meet - 2.45) / 0.55);
        const cuddling = meet > 1.33 && meet < 2.72;
        const batting = play >= 0 && play < 3.55;
        if (orange) {
            const a = s.cat_orange;
            const loaf = batting && play > 0.34 && play < 3.06;
            const wave = meet >= 0 && meet < 1.1;
            const rest = (t % 11 > 5.3 && t % 11 < 9.6) || batting;
            const key = loaf ? 'orangeLoaf' : cuddling ? 'orangeLean' :
                wave ? 'orangeHi' : rest || lean ? 'orangeSit' : 'orangeOffer';
            const h = a.h * (loaf ? 0.725 : cuddling ? 0.91 : 1) + 2.2 * Math.sin(2.6 * t);
            const w = loaf ? h * 1.35 : cuddling ? h * 1.01 : a.w;
            const angle = wave ? -5 * Math.sin(meet * 7) : -2.5 * lean + Math.sin(t * 1.6);
            orange.pose(key, a.x + a.h * 0.024 * lean, a.y + (h - a.h) / 2, w, h, angle);
        }
        if (!cloud) return;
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
                const x = tree.x + tree.w * (baseX + (left ? -0.33 : 0.33) * ease(walk / 0.72));
                const y = tree.y + tree.h * (0.5 - baseY);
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
