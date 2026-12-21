import { Color, Graphics, Mask, Node, Sprite, SpriteFrame, Tween, tween, Vec2, Vec3 } from 'cc';
import type { ShopMotion } from '../ui/ShopMotion';
import { AssetManager } from '../core/AssetManager';
import { CAT_HATS, FURNITURE_LIST, MANOR_ZONES } from '../core/GameConfig';
import { SaveManager } from '../core/SaveManager';
import { CatDef, FurnitureDef, ManorZoneId } from '../core/Types';
import {
    COLORS,
    createLabel,
    createSpriteNode,
    createUINode,
    drawRoundedPanel,
    ensureUITransform,
    spawnSparkles,
} from '../ui/UIHelper';

type CatState = 'walk' | 'sit' | 'nap' | 'happy' | 'interact';
type InteractMode = 'perch' | 'soak' | 'swing' | 'lounge' | 'slide';

type Pose = 'drape' | 'sit' | 'happy' | 'nap' | 'step_a' | 'step_b' | 'jump';

// In the 120-unit portrait, positive Y points up. Hat and glasses follow different landmarks.
const FIT: Record<Pose, { brow: number[]; eyes: number[] }> = {
    sit:    { brow: [-2, 46, 63], eyes: [-2, 11, 74] },
    happy:  { brow: [0, 46, 63], eyes: [0, 14, 74] },
    drape:  { brow: [-8, 29, 57], eyes: [-2, 2, 60] },
    nap:    { brow: [-20, 20, 56], eyes: [-20, -6, 62] },
    step_a: { brow: [16, 34, 51], eyes: [25, 8, 55] },
    step_b: { brow: [16, 34, 51], eyes: [25, 8, 55] },
    jump:   { brow: [0, 46, 56], eyes: [0, 18, 66] },
};

export function fitCatHat(hat: Node, hatId: string, catId: string, pose: Pose, size = 120): void {
    const glasses = hatId === 'hat_shades';
    const [x, y, width] = glasses ? FIT[pose].eyes : FIT[pose].brow;
    const scale = size / 120;
    const shift = pose === 'jump' && (catId === 'cat_calico' || catId === 'cat_blue') ? -6 : 0;
    const dy = glasses ? 0 : (CAT_HATS.find(h => h.id === hatId)?.offsetY ?? 46) - 46;
    hat.setPosition((x + shift) * scale, (y + dy) * scale, 0);
    ensureUITransform(hat, width * scale, width * scale * 150 / 216);
}

// Landmarks in the cropped shop frames: brow X/Y, eye X/Y, head width and tilt.
// The accessory is a child of the portrait, so jumps and turns carry it along.
const SHOP_FIT: Record<string, number[]> = {
    wave:        [.51, .15, .53, .40, .52, 0],
    blink:       [.51, .15, .53, .40, .52, 0],
    orangeOffer: [.49, .16, .62, .37, .52, 19],
    orangeSit:   [.53, .13, .69, .37, .56, 12],
    orangeHi:    [.53, .13, .68, .36, .55, 12],
    orangeLean:  [.61, .15, .82, .44, .48, 17],
    orangeLoaf:  [.56, .22, .71, .58, .49, 12],
    orangeStep:  [.62, .21, .76, .44, .49, 12],
    orangeSniff: [.57, .16, .76, .36, .47, 18],
    orangeLook:  [.48, .13, .64, .29, .56, 20],
    cloudSit:    [.49, .15, .33, .40, .58, -16],
    cloudHi:     [.50, .15, .36, .37, .58, -16],
    cloudLean:   [.38, .13, .21, .44, .49, -18],
    cloudBat:    [.60, .26, .71, .60, .46, 17],
    cloudPress:  [.33, .25, .32, .54, .52, 14],
    cloudLift:   [.33, .25, .31, .52, .52, 14],
    cloudCurl:   [.32, .31, .34, .66, .51, 15],
    calicoRest:  [.62, .16, .72, .39, .49, 9],
    calicoBlink: [.62, .16, .72, .39, .49, 9],
    watch:       [.64, .29, .65, .66, .51, 10],
    reach:       [.61, .30, .61, .63, .51, 10],
    crouch:      [.30, .38, .19, .56, .39, -10],
    rise:        [.31, .11, .22, .23, .32, -12],
    leap:        [.29, .17, .19, .38, .31, -8],
    land:        [.28, .48, .19, .71, .37, 4],
    blueNap:     [.29, .22, .34, .61, .48, 12],
    bluePeek:    [.30, .20, .34, .56, .48, 12],
    yawn:        [.28, .18, .30, .44, .47, 12],
    tuck:        [.28, .24, .32, .55, .45, 14],
};

interface FurnitureInteractSpec {
    surface: number; // Painted contact line, relative to the furniture center.
    dx: number;
    dy: number;
    mode: InteractMode;
    bubble: string;
}

const INTERACTIVE_FURNITURE: Record<string, FurnitureInteractSpec> = {
    furn_cat_tree: { dx: 0, dy: 72, surface: 87, mode: 'perch', bubble: '✨ 居高临下喵!' },
    furn_ferris_tower: { dx: 0, dy: 66, surface: 99, mode: 'perch', bubble: '🎡 摩天轮最高处!' },
    furn_onsen_pool: { dx: -4, dy: 8, surface: -24, mode: 'soak', bubble: '♨️ 泡温泉好暖~' },
    furn_wooden_tub: { dx: 0, dy: 14, surface: 22, mode: 'soak', bubble: '🍊 桧木柚子浴~' },
    furn_splash_pool: { dx: 0, dy: 8, surface: -12, mode: 'soak', bubble: '💦 玩水好清凉!' },
    furn_swing: { dx: 0, dy: -4, surface: -40, mode: 'swing', bubble: '🌙 吊篮摇呀摇~' },
    furn_sofa: { dx: 0, dy: 12, surface: -26, mode: 'lounge', bubble: '💤 沙发软绵绵~' },
    furn_tatami: { dx: -36, dy: 8, surface: -15, mode: 'lounge', bubble: '🍵 喝口抹茶茶~' },
    furn_carousel_bed: { dx: 0, dy: 4, surface: -44, mode: 'lounge', bubble: '🎠 木马甜梦中~' },
    furn_tent: { dx: 0, dy: -16, surface: -50, mode: 'lounge', bubble: '⛺ 帐篷数星星~' },
    furn_rug: { dx: 0, dy: 8, surface: -15, mode: 'lounge', bubble: '☀️ 软毯晒肚皮~' },
    furn_cafe_rug: { dx: 0, dy: 8, surface: -12, mode: 'lounge', bubble: '🎵 听黑胶打滚~' },
    furn_rainbow_slide: { dx: 0, dy: 10, surface: -2, mode: 'slide', bubble: '🌈 滑滑梯咻——!' },
    // v7.0 Zones 7~12 interactive furniture!
    furn_birdbath: { dx: 0, dy: 12, surface: 34, mode: 'soak', bubble: '💐 花瓣清凉浴~' },
    furn_grand_piano: { dx: -20, dy: 28, surface: -12, mode: 'perch', bubble: '🎹 踩出圆舞曲喵!' },
    furn_velvet_chair: { dx: 0, dy: 12, surface: -22, mode: 'lounge', bubble: '🎵 听古典乐打盹~' },
    furn_cinema_sofa: { dx: 0, dy: 14, surface: -28, mode: 'lounge', bubble: '🍿 电影太好看啦!' },
    furn_star_rug: { dx: 0, dy: 8, surface: -10, mode: 'lounge', bubble: '✨ 星光软毯打滚~' },
    furn_cloud_bed: { dx: 0, dy: 14, surface: -27, mode: 'lounge', bubble: '☁️ 云朵月亮甜梦~' },
    furn_crystal_pool: { dx: 0, dy: 8, surface: -22, mode: 'soak', bubble: '🔮 水晶池许愿喵~' },
};

const MOOD_THOUGHTS = [
    '🎵 好惬意~',
    '🐟 想吃鱼干',
    '✨ 庄园好美',
    '🐾 巡逻中...',
    '💕 喜欢这里',
    '☀️ 暖烘烘~',
];

const CAT_WISHES = [
    '🌟 摸摸下巴!',
    '🐟 讨块鱼干!',
    '🧶 陪我玩球!',
    '📸 拍张萌照!',
    '💕 抱抱贴贴!',
];

const GREET_LINES = ['💕 贴贴~', '🐾 嗨呀!', '✨ 一起玩!', '😺 喵呜~'];

/**
 * Autonomous living Cat AI entity (v5):
 * - Strolls across same-floor unlocked rooms via wooden archways (never floats across windows!)
 * - Actively hops onto & physically interacts with renovated furniture (perch on cat tree,
 *   soak in steaming onsen, rock on hanging swing, lounge on sofa/rugs, glide on rainbow slide!)
 * - Cat-to-cat social greetings & periodic golden Wish Bubbles for affection XP!
 */
export class CatAgent {
    public readonly def: CatDef;
    public readonly node: Node;
    private visualNode: Node;
    private shadow: Node;
    private waterline: Node | null = null;
    private bathClip: Node | null = null;
    private slideElapsed = 0;
    private portrait: Sprite;
    private frames: Partial<Record<Pose, SpriteFrame>> = {};
    private pose: Pose = 'sit';
    private shopMotion: ShopMotion | null = null;
    private shopSeat: 'tree' | 'shelf' | 'rug' | null = null;
    private greeting: {wave?: SpriteFrame; blink?: SpriteFrame; paired: boolean; walkTime: number; elapsed: number; nextBlink: number} | null = null;
    private hat: Node | null = null;
    private hatId: string;
    private mountTime = 0;
    private dropTime = 0;
    private dropHeight = 0;

    private thoughtNode: Node | null = null;
    private wishNode: Node | null = null;

    private state: CatState = 'sit';
    private stateTimer = 0;
    private walkSpeed = 56;
    private walkCycle = 0;
    private arrivingAtRug = false;
    private facingSign = 1;
    private targetPos = new Vec2();
    private zzzCooldown = 0;
    private footstepCooldown = 0;
    private greetCooldown = 4;
    private wishCooldown = 8 + Math.random() * 14;
    public activeWish: string | null = null;
    public occupiedFurnId: string | null = null;
    private pendingFurnInteract: { id: string; x: number; y: number; spec: FurnitureInteractSpec } | null = null;
    private noticeTime = 0;
    private tryingNew?: { x: number; y: number };
    private settlingTime = 0;
    private activeInteractMode: InteractMode | null = null;
    private interactFxCooldown = 0;
    private currentZone: ManorZoneId;

    private fxLayer: Node;
    private getUnlockedZones: () => ManorZoneId[];
    private getOtherCats: () => CatAgent[];
    private onPetCallback: (cat: CatAgent, fulfilledWish: string | null) => boolean;

    constructor(
        parent: Node,
        fxLayer: Node,
        def: CatDef,
        getUnlockedZones: () => ManorZoneId[],
        getOtherCats: () => CatAgent[],
        onPetCallback: (cat: CatAgent, fulfilledWish: string | null) => boolean,
        closeUp = false
    ) {
        this.def = def;
        this.fxLayer = fxLayer;
        this.currentZone = def.zone;
        this.getUnlockedZones = getUnlockedZones;
        this.getOtherCats = getOtherCats;
        this.onPetCallback = onPetCallback;

        this.walkSpeed = 46 + Math.random() * 26;

        this.node = createUINode(`CatAgent_${def.id}`, parent);
        ensureUITransform(this.node, 124, 124);

        const openZones = getUnlockedZones();
        let spawnX = def.defaultX;
        let spawnY = def.defaultY;
        if (openZones.length > 0 && openZones.indexOf(def.zone) === -1) {
            const fallbackZ = MANOR_ZONES.find(z => z.id === openZones[0]) || MANOR_ZONES[0];
            this.currentZone = fallbackZ.id;
            spawnX = fallbackZ.centerX + (Math.random() - 0.5) * 380;
            spawnY = fallbackZ.centerY - 170 - Math.random() * 140;
        }
        this.node.setPosition(spawnX, spawnY, 0);

        this.shadow = createUINode('ContactShadow', this.node);
        const shade = this.shadow.addComponent(Graphics);
        shade.fillColor = new Color(90, 46, 26, 55);
        shade.ellipse(0, 0, 43, 8);
        shade.fill();
        this.shadow.setPosition(0, -54, 0);
        this.visualNode = createUINode('CatArt', this.node);
        ensureUITransform(this.visualNode, 120, 120);
        this.portrait = this.visualNode.addComponent(Sprite);
        this.portrait.sizeMode = Sprite.SizeMode.CUSTOM;
        this.hatId = SaveManager.instance.data.catEquippedHat[def.id];
        const hat = CAT_HATS.find(h => h.id === this.hatId);
        if (hat) {
            this.hat = createSpriteNode(this.visualNode, hat.texture, 63, 44);
            fitCatHat(this.hat, this.hatId, def.id, 'sit');
            this.hat.active = false;
        }
        if (closeUp) this.loadActionArt(true);

        this.state = 'sit';
        this.stateTimer = 0.6 + Math.random() * 1.4;
        this.targetPos.set(spawnX, spawnY);

        this.node.on(Node.EventType.TOUCH_END, () => {
            if (this.activeWish && !this.wishNode?.active) return;
            const w = this.activeWish;
            // A drag ending on a cat must not consume its wish.
            if (this.onPetCallback(this, w) && w) {
                this.clearWish();
                if (this.shopSeat) this.wishCooldown = 18 + Math.random() * 16;
            }
        });
    }

    private artRequested = false;

    // Visitors still make decisions and walk off screen. Only their drawing is suspended.
    public setNearCamera(visible: boolean): void {
        this.node.active = visible;
        if (visible && !this.artRequested) this.loadActionArt(false);
    }

    private loadActionArt(closeUp: boolean): void {
        this.artRequested = true;
        const def = this.def;
        // Only residents request action art. Late loads must never put a walking frame on a sleeping cat.
        for (const pose of Object.keys(FIT) as Pose[]) {
            if (closeUp && (def.id !== 'cat_orange' && def.id !== 'cat_ragdoll' && def.id !== 'cat_calico'
                || pose !== 'step_a' && pose !== 'step_b')) continue;
            if (pose === 'drape' && def.id !== 'cat_orange') continue;
            const path = pose === 'drape' ? 'textures/a5/tree_orange'
                : pose === 'sit' ? def.texture
                : pose === 'happy' && def.id === 'cat_orange' ? 'textures/cats/cat_orange_happy'
                : `textures/a3/${def.id}_${pose}`;
            AssetManager.loadSpriteFrame(path, frame => {
                if (!frame || !this.portrait.isValid) return;
                this.frames[pose] = frame;
                if (!this.greeting && !this.shopSeat) this.showPose(this.pose);
            });
        }
    }

    // Keep wishes and touch rewards on the actual residents during the close-up.
    public greetAtCounter(paired = false): void {
        const cloud = this.def.id === 'cat_ragdoll';
        const prefix = cloud ? 'cloud' : 'orange';
        this.loadGreeting(paired ? prefix + 'Sit' : 'wave', paired ? prefix + 'Hi' : 'blink',
            paired, cloud ? 4.1 : 2.6);
    }

    public settleInShop(motion: ShopMotion): void {
        this.shopSeat = this.def.id === 'cat_calico' ? 'tree' : this.def.id === 'cat_blue' ? 'shelf' : 'rug';
        this.shopMotion = motion;
        motion.addResident(this.def.id, this.node, this.portrait, this.shadow, this.frames,
            (key, w, h) => this.fitShopHat(key, w, h));
    }

    private fitShopHat(key: string, w: number, h: number): void {
        const hat = this.hat;
        if (!hat) return;
        hat.active = true;
        const fit = SHOP_FIT[key];
        if (!fit) {
            hat.angle = 0;
            fitCatHat(hat, this.hatId, this.def.id, key as Pose, w);
            return;
        }
        const [bx, by, ex, ey, width, tilt] = fit;
        const shades = this.hatId === 'hat_shades';
        const size = width * w * (shades ? 1.08 : 0.85);
        const lift = shades ? 0 : ((CAT_HATS.find(item => item.id === this.hatId)?.offsetY ?? 46) - 46) * size / 63;
        hat.setPosition(((shades ? ex : bx) - 0.5) * w, (0.5 - (shades ? ey : by)) * h + lift, 0);
        hat.angle = tilt;
        ensureUITransform(hat, size, size * 150 / 216);
    }

    public showHints(visible: boolean): void {
        if (this.wishNode) this.wishNode.active = visible;
        if (this.thoughtNode) this.thoughtNode.active = visible;
    }

    private loadGreeting(rest: string, reaction: string, paired: boolean, nextBlink: number): void {
        this.greeting = { paired, walkTime: 0, elapsed: 0, nextBlink };
        for (const key of ['wave', 'blink'] as const) {
            const art = key === 'wave' ? rest : reaction;
            AssetManager.loadSpriteFrame('textures/shopHome/' + art, frame => {
                if (!frame || !this.portrait.isValid || !this.greeting) return;
                this.greeting[key] = frame;
                if (key === 'wave') this.updateGreeting(0);
            });
        }
    }

    public walkOntoRug(seconds: number): void {
        if (this.greeting) this.greeting.walkTime = seconds;
    }

    public waveOnRug(): void {
        this.state = 'happy';
        this.stateTimer = 0.85;
        spawnSparkles(this.fxLayer, this.node.position.x, this.node.position.y + 86, 7, '#FFD452');
    }

    private updateGreeting(dt: number): void {
        const g = this.greeting!;
        if (!g.wave) return;
        g.elapsed += dt;
        if (g.walkTime > 0) {
            const stride = g.walkTime * Math.PI * 7;
            const frame = this.frames[Math.sin(stride) > 0 ? 'step_a' : 'step_b'];
            // The agent stays anchored at the landing point across viewport changes.
            this.visualNode.setPosition(g.walkTime * 158, Math.abs(Math.sin(stride)) * 5, 0);
            this.shadow.setPosition(g.walkTime * 158, -54, 0);
            this.visualNode.setScale(frame ? -1 : 1, 1, 1);
            this.portrait.spriteFrame = frame || g.wave;
            this.fitShopHat(frame ? 'step_a' : 'cloudSit', 120, 120);
            ensureUITransform(this.visualNode, 120, 120);
            g.walkTime = Math.max(0, g.walkTime - dt);
            if (!g.walkTime) this.shadow.setPosition(0, -54, 0);
            return;
        }
        g.nextBlink -= dt;
        if (g.nextBlink < (g.paired ? -0.64 : -0.16)) {
            g.nextBlink = (g.paired ? 6 : 2.7) + Math.random() * 2.6;
        }
        const delighted = this.state === 'happy';
        if (delighted && (this.stateTimer -= dt) <= 0) this.state = 'sit';
        const frame = (g.nextBlink <= 0 || delighted) && g.blink ? g.blink : g.wave;
        if (this.portrait.spriteFrame !== frame) {
            this.portrait.spriteFrame = frame;
            const prefix = this.def.id === 'cat_ragdoll' ? 'cloud' : 'orange';
            const key = g.paired ? prefix + (frame === g.blink ? 'Hi' : 'Sit') : frame === g.blink ? 'blink' : 'wave';
            this.fitShopHat(key, g.paired ? 114 : 104, 120);
            ensureUITransform(this.visualNode, g.paired ? 114 : 104, 120);
        }
        const breath = Math.sin(g.elapsed * 2.2) * 0.012;
        const hop = delighted ? Math.sin(Math.PI * Math.min(1, Math.max(0, 0.65 - this.stateTimer) / 0.4)) * 9 : 0;
        this.visualNode.setScale(1, 1 + breath, 1);
        this.visualNode.setPosition(0, 56 * breath + hop, 0);
        this.visualNode.angle = Math.sin(g.elapsed * 1.6) * 1.15;
    }

    private showPose(pose: Pose): void {
        this.pose = pose;
        const actual = this.frames[pose] ? pose : 'sit';
        const frame = this.frames[actual];
        if (!frame || this.portrait.spriteFrame === frame) return;
        this.portrait.spriteFrame = frame;
        if (this.hat) {
            fitCatHat(this.hat, this.hatId, this.def.id, actual);
            this.hat.active = true;
        }
    }

    private resetArt(): void {
        Tween.stopAllByTarget(this.visualNode);
        this.slideElapsed = 0;
        if (this.bathClip?.active) {
            this.visualNode.setParent(this.node);
            this.visualNode.setSiblingIndex(1);
            this.bathClip.active = false;
        }
        this.mountTime = this.dropTime = 0;
        this.visualNode.angle = 0;
        this.visualNode.setPosition(0, 0, 0);
        this.visualNode.setScale(this.facingSign, 1, 1);
        this.shadow.active = true;
        this.shadow.angle = 0;
        if (this.waterline) this.waterline.active = false;
        this.shadow.setPosition(0, -54, 0);
        this.shadow.setScale(1, 1, 1);
    }

    private onFurniture(mode: InteractMode): void {
        const phase = this.walkCycle;
        const id = this.occupiedFurnId!;
        const sliding = mode === 'slide';
        const bathing = id === 'furn_onsen_pool' || id === 'furn_wooden_tub' || id === 'furn_splash_pool' || id === 'furn_birdbath';
        const swing = mode === 'swing' ? Math.sin(phase * 1.15) : 0;
        // The right half of the cafe rug tucks under the sofa. Keep the nap and its shadow on the exposed half.
        const cafeRug = id === 'furn_cafe_rug';
        const compact = cafeRug || id === 'furn_tatami' || id === 'furn_carousel_bed';
        const scale = sliding || mode === 'swing' ? 0.71 : mode === 'perch' || compact ? 0.84 : mode === 'soak' ? 0.82 : 0.94;
        const mount = INTERACTIVE_FURNITURE[id];
        let x = cafeRug ? -40 : id === 'furn_tatami' ? -9 : 6 * swing;
        let y = mount.surface - mount.dy;
        // Each tree variant has its own load-bearing platform, not the same roof line.
        const tree = id === 'furn_cat_tree';
        if (tree) {
            const style = SaveManager.instance.data.furnitureStyleIndex[id] || 0;
            x = style === 1 ? 0 : style === 2 ? 39 : -16;
            y = (style === 1 ? 20 : style === 2 ? 21 : 87) - mount.dy;
        }
        const drape = tree && !!this.frames.drape && !this.hat;
        let jumping = false;
        if (sliding) {
            // Follow the painted chute downhill, then hop back to the platform.
            const cycle = this.slideElapsed % 2.4;
            jumping = cycle > 1.6;
            const t = jumping ? (2.4 - cycle) / 0.8 : cycle / 1.6;
            const travel = t * t * (3 - 2 * t);
            x = -32 + 100 * travel;
            y = 15 - mount.dy - 68 * travel + (jumping ? 62 * Math.sin(Math.PI * t) : 0);
        }
        const lift = mode === 'soak' ? Math.sin(phase) * 2 : 0;
        const sy = scale * (1 + Math.sin(phase) * 0.014);
        if (this.mountTime > 0) {
            const t = Math.min(1, (0.36 - this.mountTime) / 0.22);
            const s = 1 + (scale - 1) * t;
            this.showPose('jump');
            this.shadow.active = false;
            this.visualNode.setPosition(x * t, (y + 54 * sy) * t, 0);
            this.visualNode.setScale(this.facingSign * s, s, 1);
            return;
        }
        const lounge = mode === 'lounge';
        const curl = lounge && this.settlingTime <= 0 && this.stateTimer > 0.62;
        const settle = lounge ? Math.sin(Math.PI * this.settlingTime / 1.1) : 0;
        if (lounge) x += this.facingSign * settle * 5;
        this.showPose(drape ? 'drape' : curl ? 'nap' : jumping ? 'jump' : sliding ? 'happy' : 'sit');
        this.visualNode.angle = 6 * swing - (sliding && !jumping ? 10 : 0) - this.facingSign * settle * 5;
        // Fixed left paw reaches down toward the tree's pompom.
        this.visualNode.setScale((drape ? 1 : this.facingSign) * scale, sy, 1);
        if (bathing) {
            // Clip only the moving portrait. The ripple, name and touch target stay outside the mask.
            if (!this.bathClip) {
                this.bathClip = createUINode('BathSurface', this.node);
                ensureUITransform(this.bathClip, 180, 160).setAnchorPoint(0.5, 0);
                this.bathClip.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
                this.bathClip.setSiblingIndex(1);
            }
            if (this.visualNode.parent !== this.bathClip) {
                this.bathClip.active = true;
                this.bathClip.setPosition(0, y, 0);
                this.visualNode.setParent(this.bathClip);
            }
        }
        this.visualNode.setPosition(x, (bathing ? -20 : y) + (drape ? 23 : 54) * sy + lift, 0);
        this.shadow.active = mode !== 'soak' && !jumping;
        this.shadow.setScale(mode === 'slide' ? 0.42 : scale, scale, 1);
        this.shadow.setPosition(x, y, 0);
        this.shadow.angle = mode === 'slide' ? -40 : 0;
        if (mode === 'soak') {
            if (!this.waterline) {
                this.waterline = createUINode('PawRipples', this.node);
                const water = this.waterline.addComponent(Graphics);
                water.fillColor = new Color(148, 216, 245, 198);
                water.ellipse(0, 0, 37, 6);
                water.fill();
                water.strokeColor = new Color(255, 255, 255, 208);
                water.lineWidth = 2;
                water.ellipse(0, 0, 38, 6);
                water.stroke();
            }
            this.waterline.active = true;
            this.waterline.setPosition(0, y + 2, 0);
        }
    }

    static canUseFurniture(id: string): boolean {
        return !!INTERACTIVE_FURNITURE[id];
    }

    // Called once on the newly rendered room. Invite one local cat, only if it
    // can reach the piece on this floor. Petting cancels the invitation.
    public noticeFurniture(f: FurnitureDef, pos: { x: number; y: number }): boolean {
        const spec = INTERACTIVE_FURNITURE[f.id];
        if (!spec || this.shopSeat || this.greeting || this.state !== 'sit') return false;
        const room = MANOR_ZONES.find(z => z.id === f.zone);
        const p = this.node.position;
        if (!room || Math.abs(p.x - room.centerX) > 360 || Math.abs(p.y - room.centerY) > 460 ||
            Math.hypot(pos.x - p.x, pos.y - p.y) > 360) return false;
        this.currentZone = f.zone;
        // New residents often spawn at the centre of their own chair or bed.
        // Start them in the aisle, with room to approach before jumping up.
        if (f.attractCatId === this.def.id && Math.hypot(p.x - pos.x, p.y - pos.y) < 90) {
            const side = Math.abs(pos.x - room.centerX) < 160
                ? (pos.x < room.centerX ? -1 : 1) : (pos.x < room.centerX ? 1 : -1);
            this.node.setPosition(pos.x + side * 112,
                Math.max(room.centerY - 340, Math.min(room.centerY - 110, pos.y - 64)), 0);
        }
        this.facingSign = pos.x >= this.node.position.x ? 1 : -1;
        this.pendingFurnInteract = { id: f.id, x: pos.x, y: pos.y, spec };
        this.tryingNew = pos;
        this.targetPos.set(Math.max(room.centerX - 275, Math.min(room.centerX + 275, pos.x)),
            Math.max(room.centerY - 355, Math.min(room.centerY - 70, pos.y - 26)));
        this.noticeTime = 0.62;
        this.greetCooldown = 9;
        this.state = 'walk';
        return true;
    }

    /** Use the real agent so the player can pet the newcomer as soon as it arrives. */
    public welcome(x: number, y: number, walkToRug: boolean): void {
        // Other cats may have been standing on the unopened rug carton.
        for (const other of this.getOtherCats()) {
            if (other === this || Math.abs(other.node.position.y - y) > 150) continue;
            const dx = other.node.position.x - x;
            if (Math.abs(dx) > 290) continue;
            if (Math.abs(dx) < 126) other.node.setPosition(x + (dx < 0 ? -140 : 140), y, 0);
            other.stateTimer = 5.5;
            other.greetCooldown = 6;
        }
        this.greetCooldown = 6;
        this.arrivingAtRug = walkToRug;
        this.targetPos.set(x, y);
        if (walkToRug) {
            this.occupiedFurnId = 'furn_rug';
            this.node.setPosition(x + 52, y - 152, 0);
            this.state = 'walk';
        } else {
            this.node.setPosition(x, y, 0);
            this.reactToPet();
            this.stateTimer = 4;
            this.showMiniBubble(`${this.def.name} · 到家啦！`, 3.6);
        }
    }

    public reactToPet(isWish = false): void {
        if (this.shopMotion) {
            this.shopMotion.pet(this.def.id, isWish && this.def.id === 'cat_ragdoll');
            if (isWish) spawnSparkles(this.fxLayer, this.node.position.x, this.node.position.y + 40, 9, '#FFD452');
            return;
        }
        this.noticeTime = 0;
        this.tryingNew = undefined;
        if (this.mountTime > 0) Tween.stopAllByTarget(this.node);
        if (this.arrivingAtRug) {
            this.arrivingAtRug = false;
            this.node.setPosition(this.targetPos.x, this.targetPos.y, 0);
        }
        this.occupiedFurnId = null;
        this.pendingFurnInteract = null;
        this.activeInteractMode = null;
        this.state = 'happy';
        if (this.greeting) {
            this.stateTimer = 0.65;
            spawnSparkles(this.fxLayer, this.node.position.x, this.node.position.y + 80, isWish ? 14 : 8, '#FFA8B8');
            return;
        }
        this.stateTimer = 1.25;
        this.clearThought();
        this.resetArt();
        this.showPose('happy');
        tween(this.visualNode)
            .to(0.1, { scale: new Vec3(this.facingSign * 1.04, 0.95, 1), position: new Vec3(0, -3, 0) })
            .call(() => this.showPose('jump'))
            .to(0.14, { scale: new Vec3(this.facingSign, 1, 1), position: new Vec3(0, 22, 0) })
            .to(0.14, { scale: new Vec3(this.facingSign, 1, 1), position: new Vec3(0, 0, 0) }, { easing: 'backOut' })
            .call(() => this.showPose('happy'))
            .start();
        spawnSparkles(this.fxLayer, this.node.position.x, this.node.position.y + 32, isWish ? 14 : 8, isWish ? '#FFD452' : '#FFA8B8');
    }

    public triggerSocialGreet(partnerX: number): void {
        this.tryingNew = undefined;
        this.greetCooldown = 14 + Math.random() * 8;
        this.occupiedFurnId = null;
        this.pendingFurnInteract = null;
        this.activeInteractMode = null;
        this.facingSign = partnerX >= this.node.position.x ? 1 : -1;
        this.state = 'happy';
        this.stateTimer = 1.4;
        this.resetArt();
        this.showPose('happy');
        tween(this.visualNode)
            .to(0.14, { position: new Vec3(0, 14, 0), scale: new Vec3(this.facingSign * 1.06, 1.06, 1) })
            .to(0.14, { position: new Vec3(0, 0, 0), scale: new Vec3(this.facingSign, 1, 1) })
            .start();
        const line = GREET_LINES[Math.floor(Math.random() * GREET_LINES.length)];
        this.showMiniBubble(line, 1.7);
        spawnSparkles(this.fxLayer, this.node.position.x, this.node.position.y + 34, 5, '#FFA8B8');
    }

    public update(dt: number): void {
        if (!this.node.isValid) return;

        if (this.greetCooldown > 0) this.greetCooldown -= dt;

        if (!this.activeWish) {
            this.wishCooldown -= dt;
            if (this.wishCooldown <= 0) {
                const othersWithWish = this.getOtherCats().filter(c => c.activeWish && !!c.shopSeat === !!this.shopSeat).length;
                if (othersWithWish < 2) {
                    this.spawnWishBubble();
                }
                this.wishCooldown = 18 + Math.random() * 16;
            }
        }

        if (this.shopSeat) return;
        if (this.greeting) {
            this.updateGreeting(dt);
            return;
        }
        if (this.state === 'happy') {
            this.stateTimer -= dt;
            if (this.stateTimer <= 0) this.pickNextDecision();
            return;
        }

        if (this.state === 'interact') {
            this.walkCycle += dt * 2.2;
            const mode = this.activeInteractMode || 'lounge';

            this.mountTime = Math.max(0, this.mountTime - dt);
            if (!this.mountTime) this.settlingTime = Math.max(0, this.settlingTime - dt);
            if (mode === 'slide' && !this.mountTime) this.slideElapsed += dt;
            this.onFurniture(mode);
            if (mode === 'soak') {
                this.interactFxCooldown -= dt;
                if (this.interactFxCooldown <= 0) {
                    this.interactFxCooldown = 0.9;
                    spawnSparkles(this.fxLayer, this.node.position.x, this.node.position.y + 28, 2, '#BAE4FC');
                }
            }

            this.stateTimer -= dt;
            if (this.stateTimer <= 0) {
                // Hop cleanly back down off furniture before picking next walk!
                this.occupiedFurnId = null;
                this.activeInteractMode = null;
                const lastY = this.node.position.y + this.visualNode.position.y +
                    (this.bathClip?.active ? this.bathClip.position.y : 0);
                this.resetArt();
                const zDef = MANOR_ZONES.find(z => z.id === this.currentZone) || MANOR_ZONES[0];
                const safeY = Math.max(zDef.centerY - 345, Math.min(zDef.centerY - 90, this.node.position.y - 36));
                this.node.setPosition(this.node.position.x, safeY, 0);
                this.dropHeight = lastY - safeY;
                this.dropTime = 0.28;
                this.pickNextDecision();
            }
            return;
        }

        if (this.state === 'walk') {
            if (this.noticeTime > 0) {
                this.noticeTime = Math.max(0, this.noticeTime - dt);
                this.showPose(this.noticeTime < 0.34 ? 'happy' : 'sit');
                this.visualNode.setScale(this.facingSign, 1, 1);
                this.visualNode.angle = -this.facingSign * 7 * Math.sin(Math.PI * this.noticeTime / 0.62);
                return;
            }
            const cur = this.node.position;
            const dx = this.targetPos.x - cur.x;
            const dy = this.targetPos.y - cur.y;
            const dist = Math.hypot(dx, dy);

            if (dist <= 6) {
                this.node.setPosition(this.targetPos.x, this.targetPos.y, 0);
                this.resetArt();
                this.arriveAtDestination();
                this.showPose(this.mountTime > 0 ? 'jump' : 'sit');
                return;
            }

            const step = Math.min(dist, (this.arrivingAtRug ? 164 : this.walkSpeed) * dt);
            const nx = cur.x + (dx / dist) * step;
            const ny = cur.y + (dy / dist) * step;
            this.node.setPosition(nx, ny, 0);

            if (Math.abs(dx) > 4) this.facingSign = dx >= 0 ? 1 : -1;

            this.walkCycle += step * 0.16;
            this.visualNode.setScale(this.facingSign, 1, 1);
            if (this.dropTime > 0) {
                this.dropTime = Math.max(0, this.dropTime - dt);
                const t = 1 - this.dropTime / 0.28;
                this.showPose('jump');
                this.visualNode.setPosition(0, this.dropHeight * (1 - t * t) + 14 * Math.sin(Math.PI * t), 0);
            } else {
                this.showPose(Math.sin(this.walkCycle) >= 0 ? 'step_a' : 'step_b');
                this.visualNode.setPosition(0, 2 * Math.abs(Math.sin(this.walkCycle)), 0);
            }

            this.footstepCooldown -= dt;
            if (this.footstepCooldown <= 0) {
                this.footstepCooldown = 0.55;
                spawnSparkles(this.fxLayer, nx, ny - 44, 1, '#E8D2B8');
            }

            if (this.greetCooldown <= 0) {
                for (const other of this.getOtherCats()) {
                    if (other === this || other.shopSeat || !other.node.isValid || other.greetCooldown > 0 || other.state === 'nap' || other.state === 'interact') continue;
                    const d = Math.hypot(nx - other.node.position.x, ny - other.node.position.y);
                    if (d < 84) {
                        this.triggerSocialGreet(other.node.position.x);
                        other.triggerSocialGreet(nx);
                        return;
                    }
                }
            }
            return;
        }

        if (this.state === 'sit') {
            this.walkCycle += dt * 2.4;
            this.showPose('sit');
            const breathe = Math.sin(this.walkCycle) * 0.016;
            this.visualNode.setScale(this.facingSign, 1 + breathe, 1);
            this.visualNode.setPosition(0, 54 * breathe, 0);
            this.visualNode.angle = 0;

            this.stateTimer -= dt;
            if (this.stateTimer <= 0) this.pickNextDecision();
            return;
        }

        if (this.state === 'nap') {
            this.walkCycle += dt * 1.5;
            this.showPose('nap');
            const breathe = Math.sin(this.walkCycle) * 0.023;
            this.visualNode.setScale(this.facingSign, 1 + breathe, 1);
            this.visualNode.setPosition(0, 54 * breathe, 0);
            this.visualNode.angle = 0;

            this.zzzCooldown -= dt;
            if (this.zzzCooldown <= 0 && !this.activeWish) {
                this.zzzCooldown = 1.6;
                this.showMiniBubble('💤 Zzz', 1.2);
            }

            this.stateTimer -= dt;
            if (this.stateTimer <= 0) {
                this.clearThought();
                this.pickNextDecision();
            }
        }
    }

    private shopWish(): string {
        if (this.shopSeat === 'shelf') return '叫我起床';
        if (this.shopSeat === 'tree') return SaveManager.instance.data.ownedFurniture.includes('furn_cat_tree') ? '陪我伸爪' : '看看我';
        if (this.def.id === 'cat_ragdoll') return '陪我玩球';
        return this.getOtherCats().some(c => c.def.id === 'cat_ragdoll') ? '一起贴贴' : '摸摸我';
    }

    private spawnWishBubble(): void {
        this.clearWish();
        this.clearThought();
        const text = this.shopSeat ? this.shopWish() : CAT_WISHES[Math.floor(Math.random() * CAT_WISHES.length)];
        this.activeWish = text;

        const b = createUINode('CatWish', this.node);
        if (this.shopSeat) {
            ensureUITransform(b, 156, 86);
            b.on(Node.EventType.TOUCH_START, () => {});
            const tag = createUINode('WishTag', b);
            drawRoundedPanel(tag, 150, 51, 24, COLORS.gold, COLORS.cream, 4, true);
            createLabel(tag, '♥ ' + text, 23, COLORS.textDark, 0, 1, true, 136);
            this.wishNode = b;
            return;
        }
        const mount = this.activeInteractMode && this.occupiedFurnId ? INTERACTIVE_FURNITURE[this.occupiedFurnId] : null;
        const baseline = (this.hat ? 112 : 88) + (mount ? Math.max(0, mount.surface - mount.dy + 36) : 0);
        b.setPosition(0, baseline, 0);
        const w = Math.max(122, text.length * 16 + 32);
        drawRoundedPanel(b, w, 38, 17, COLORS.gold, COLORS.outline, 2.8, true);
        createLabel(b, text, 16, COLORS.textDark, 0, 1, true);
        tween(b)
            .repeatForever(
                tween()
                    .to(0.55, { position: new Vec3(0, baseline + 8, 0), scale: new Vec3(1.05, 1.05, 1) })
                    .to(0.55, { position: new Vec3(0, baseline - 2, 0), scale: new Vec3(0.98, 0.98, 1) })
            )
            .start();
        this.wishNode = b;
    }

    private clearWish(): void {
        this.activeWish = null;
        if (this.wishNode && this.wishNode.isValid) this.wishNode.destroy();
        this.wishNode = null;
    }

    private arriveAtDestination(): void {
        if (this.arrivingAtRug) {
            this.arrivingAtRug = false;
            this.state = 'sit';
            this.stateTimer = 4.5;
            this.showMiniBubble(`${this.def.name} · 摸摸我吧！`, 4);
            spawnSparkles(this.fxLayer, this.node.position.x, this.node.position.y, 10, '#FFA8B8');
            return;
        }
        // If we walked up to an interactive furniture piece, HOP ONTO IT!
        if (this.pendingFurnInteract) {
            const info = this.pendingFurnInteract;
            this.pendingFurnInteract = null;
            const alreadyTaken = this.getOtherCats().some(c => c !== this && c.occupiedFurnId === info.id);
            if (!alreadyTaken) {
                this.occupiedFurnId = info.id;
                this.activeInteractMode = info.spec.mode;
                this.state = 'interact';
                this.stateTimer = 5.0 + Math.random() * 3.0;
                this.interactFxCooldown = 0.4;
                this.mountTime = 0.36;
                this.settlingTime = 1.1;

                // Springy hop onto the furniture mount point!
                const mx = info.x + info.spec.dx;
                const my = info.y + info.spec.dy;
                tween(this.node)
                    .to(0.22, { position: new Vec3(mx, my + 24, 0) }, { easing: 'quadOut' })
                    .to(0.14, { position: new Vec3(mx, my, 0) }, { easing: 'quadIn' })
                    .start();
                spawnSparkles(this.fxLayer, mx, my + 12, 7, '#FFD452');
                this.showMiniBubble(info.spec.bubble, 2.4);
                return;
            }
        }

        const roll = Math.random();
        if (roll < 0.34) {
            this.state = 'nap';
            this.stateTimer = 3.5 + Math.random() * 3.5;
            this.zzzCooldown = 0.2;
        } else {
            this.state = 'sit';
            this.stateTimer = 1.8 + Math.random() * 2.8;
            if (!this.activeWish && Math.random() < 0.45) {
                const msg = MOOD_THOUGHTS[Math.floor(Math.random() * MOOD_THOUGHTS.length)];
                this.showMiniBubble(msg, 2.0);
            }
        }
    }

    private pickNextDecision(): void {
        this.clearThought();
        this.tryingNew = undefined;
        this.occupiedFurnId = null;
        this.pendingFurnInteract = null;
        this.activeInteractMode = null;

        const unlockedZones = this.getUnlockedZones();
        if (unlockedZones.length === 0) return;

        // Only stroll across rooms on the SAME floor level (passing through archways, never floating across windows!)
        const curZoneDef = MANOR_ZONES.find(z => z.id === this.currentZone) || MANOR_ZONES[0];
        // During the first approach and use, keep incoming visitors out of
        // the shot. The reservation belongs to this animation, never the save.
        const others = this.getOtherCats();
        const host = others.find(c => c.tryingNew);
        const sameFloorUnlocked = unlockedZones.filter(zid => {
            if (host && zid === host.currentZone && zid !== this.currentZone) return false;
            const zd = MANOR_ZONES.find(z => z.id === zid);
            return zd && Math.abs(zd.centerY - curZoneDef.centerY) < 50;
        });

        let targetZoneId: ManorZoneId = this.currentZone;
        if (sameFloorUnlocked.length > 1 && Math.random() < 0.30) {
            targetZoneId = sameFloorUnlocked[Math.floor(Math.random() * sameFloorUnlocked.length)];
        } else if (unlockedZones.indexOf(this.currentZone) === -1) {
            targetZoneId = unlockedZones[0];
        }
        this.currentZone = targetZoneId;

        const zoneDef = MANOR_ZONES.find(z => z.id === targetZoneId)!;
        const save = SaveManager.instance.data;
        // 55% chance to hop onto an unoccupied interactive furniture piece in this room!
        const interactableOwned = FURNITURE_LIST.filter(
            f =>
                f.zone === targetZoneId &&
                save.ownedFurniture.indexOf(f.id) !== -1 &&
                !!INTERACTIVE_FURNITURE[f.id] &&
                !others.some(c => c !== this && (c.occupiedFurnId === f.id || c.pendingFurnInteract?.id === f.id))
        );

        let tx: number;
        let ty: number;

        if (interactableOwned.length > 0 && Math.random() < 0.56) {
            const pickF = interactableOwned[Math.floor(Math.random() * interactableOwned.length)];
            const savedP = save.furniturePos[pickF.id];
            const fPos = (savedP && Math.abs(savedP.x - zoneDef.centerX) <= 320 && Math.abs(savedP.y - zoneDef.centerY) <= 420)
                ? savedP
                : { x: pickF.defaultX, y: pickF.defaultY };
            this.pendingFurnInteract = {
                id: pickF.id,
                x: fPos.x,
                y: fPos.y,
                spec: INTERACTIVE_FURNITURE[pickF.id],
            };
            // Walk up right in front of the furniture before hopping onto it!
            tx = fPos.x;
            ty = Math.max(zoneDef.centerY - 355, Math.min(zoneDef.centerY - 70, fPos.y - 26));
        } else {
            tx = zoneDef.centerX + (Math.random() - 0.5) * 510;
            ty = zoneDef.centerY - 120 - Math.random() * 235;
        }

        tx = Math.max(zoneDef.centerX - 275, Math.min(zoneDef.centerX + 275, tx));
        ty = Math.max(zoneDef.centerY - 355, Math.min(zoneDef.centerY - 70, ty));

        if (!this.pendingFurnInteract) {
            for (const o of others) {
                if (o === this || !o.node.isValid) continue;
                const d = Math.hypot(tx - o.node.position.x, ty - o.node.position.y);
                if (d < 85) {
                    tx = Math.max(zoneDef.centerX - 275, Math.min(zoneDef.centerX + 275, tx + (tx >= o.node.position.x ? 75 : -75)));
                }
            }
        }

        const space = host?.tryingNew;
        if (space && targetZoneId === host.currentZone && Math.hypot(tx - space.x, ty - space.y) < 144) {
            this.pendingFurnInteract = null;
            tx = space.x + (space.x > zoneDef.centerX ? -160 : 160);
        }
        this.targetPos.set(tx, ty);
        this.state = 'walk';
    }

    private clearThought(): void {
        if (this.thoughtNode && this.thoughtNode.isValid) this.thoughtNode.destroy();
        this.thoughtNode = null;
    }

    private showMiniBubble(text: string, duration: number): void {
        if (this.activeWish) return;
        this.clearThought();
        const b = createUINode('CatThought', this.node);
        const mount = this.activeInteractMode && this.occupiedFurnId ? INTERACTIVE_FURNITURE[this.occupiedFurnId] : null;
        const lift = mount ? Math.max(0, mount.surface - mount.dy + 36) : 0;
        b.setPosition(0, (this.hat ? 100 : 82) + lift, 0);
        const w = Math.max(106, text.length * 16 + 26);
        drawRoundedPanel(b, w, 34, 15, new Color(255, 252, 244, 232), COLORS.outline, 2.2, false);
        createLabel(b, text, 15, COLORS.textDark, 0, 0, true);
        b.setScale(0.5, 0.5, 1);
        tween(b)
            .to(0.16, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
            .delay(duration)
            .to(0.2, { scale: new Vec3(0.3, 0.3, 1) })
            .call(() => {
                if (b.isValid) b.destroy();
                if (this.thoughtNode === b) this.thoughtNode = null;
            })
            .start();
        this.thoughtNode = b;
    }
}
