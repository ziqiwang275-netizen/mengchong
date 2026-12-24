import { fmt, tr, isEnglish } from '../core/Language';
import { Color, Graphics, Mask, Node, Sprite, SpriteFrame, Tween, tween, UIOpacity, Vec2, Vec3 } from 'cc';
import { ShopMotion, WISH_WIDTH } from '../ui/ShopMotion';
import { furnitureBase, ManorFloor, PAWS, Point, VISITOR_SCALE } from './ManorFloor';
import { AssetManager } from '../core/AssetManager';
import { CAT_HATS, FURNITURE_LIST, MANOR_ZONES, roomScale } from '../core/GameConfig';
import { SaveManager } from '../core/SaveManager';
import { CatDef, FurnitureDef, ManorZoneId } from '../core/Types';
import {
    COLORS,
    createLabel,
    createSpriteNode,
    createUINode,
    ensureUITransform,
    spawnSparkles,
} from '../ui/UIHelper';

type CatState = 'walk' | 'sit' | 'nap' | 'happy' | 'interact';
type InteractMode = 'perch' | 'soak' | 'swing' | 'lounge' | 'slide' | 'paint' | 'sniff' | 'gaze' | 'counter' | 'fish' | 'flowers' | 'reading';

type Pose = 'drape' | 'sit' | 'happy' | 'nap' | 'step_a' | 'step_b' | 'jump' | 'paint' | 'sniff' | 'watch' | 'rest' | 'gaze' | 'dream'
    | 'peek' | 'bliss' | 'aroma' | 'loaf' | 'follow' | 'reach' | 'listen' | 'doze'
    | 'koi' | 'dip' | 'sky' | 'nest' | 'soothe' | 'sigh' | 'milk' | 'belly'
    | 'scout' | 'pounce' | 'ride' | 'snooze' | 'bloom' | 'catchPetal' | 'hearth' | 'read' | 'keys' | 'listenIn';

const RESTING: Pose[] = ['nap', 'doze', 'belly', 'snooze', 'hearth', 'nest', 'rest', 'dream', 'loaf', 'listenIn'];
const POSE_SOUND: Partial<Record<Pose, string>> = {
    dip: 'room_ripple', reach: 'room_coffee', bliss: 'cat_mew', aroma: 'cat_breath',
    keys: 'room_keys', catchPetal: 'room_leaves', sigh: 'cat_breath', milk: 'room_cup',
    scout: 'cat_paws', ride: 'room_horse', gaze: 'room_brass', sniff: 'room_leaves',
    dream: 'cat_rumble', hearth: 'cat_purr', listenIn: 'cat_cloth', watch: 'cat_cloth',
};

const RESIDENT_POSES: Partial<Record<Pose, string>> = {
    peek: 'cat_caramel', bliss: 'cat_caramel', aroma: 'cat_matcha', loaf: 'cat_matcha',
    follow: 'cat_latte', reach: 'cat_latte', listen: 'cat_tuxedo', doze: 'cat_tuxedo',
    koi: 'cat_tabby', dip: 'cat_tabby', sky: 'cat_starlight', nest: 'cat_starlight',
    soothe: 'cat_sakura', sigh: 'cat_sakura', milk: 'cat_shiba_cat', belly: 'cat_shiba_cat',
    scout: 'cat_golden', pounce: 'cat_golden', ride: 'cat_mint', snooze: 'cat_mint',
    bloom: 'cat_rose', catchPetal: 'cat_rose', hearth: 'cat_owl', read: 'cat_owl',
    keys: 'cat_melody', listenIn: 'cat_melody',
};

// In the 120-unit portrait, positive Y points up. Hat and glasses follow different landmarks.
const FIT: Record<Pose, { brow: number[]; eyes: number[]; tilt?: number }> = {
    sit:    { brow: [-2, 46, 63], eyes: [-2, 11, 74] },
    happy:  { brow: [0, 46, 63], eyes: [0, 14, 74] },
    drape:  { brow: [-8, 29, 57], eyes: [-2, 2, 60] },
    nap:    { brow: [-20, 20, 56], eyes: [-20, -6, 62] },
    step_a: { brow: [16, 34, 51], eyes: [25, 8, 55] },
    step_b: { brow: [16, 34, 51], eyes: [25, 8, 55] },
    paint:  { brow: [7, 41, 58], eyes: [17, 25, 65] },
    gaze:   { brow: [9, 46, 57], eyes: [24, 29, 56] },
    dream:  { brow: [-15, 6, 59], eyes: [-13, -17, 62] },
    watch:  { brow: [-6, 46, 60], eyes: [-6, 24, 66] },
    rest:   { brow: [-14, 13, 59], eyes: [-18, -9, 62] },
    sniff:  { brow: [20, 33, 52], eyes: [31, 12, 50] },
    peek:   { brow: [8, 46, 51], eyes: [21, 22, 54] },
    bliss:  { brow: [5, 46, 51], eyes: [18, 28, 55] },
    aroma:  { brow: [2, 46, 53], eyes: [20, 30, 54] },
    loaf:   { brow: [10, 14, 60], eyes: [31, -16, 59] },
    follow: { brow: [6, 44, 55], eyes: [20, 20, 57] },
    reach:  { brow: [-7, 45, 50], eyes: [7, 25, 52] },
    listen: { brow: [9, 31, 59], eyes: [29, 5, 61] },
    doze:   { brow: [15, 6, 58], eyes: [30, -24, 60] },
    koi:    { brow: [23, 39, 55], eyes: [31, -2, 57], tilt: -12 },
    dip:    { brow: [22, 21, 52], eyes: [31, -17, 55], tilt: -8 },
    sky:    { brow: [0, 44, 54], eyes: [-8, 22, 56], tilt: -22 },
    nest:   { brow: [-22, 4, 51], eyes: [-12, -26, 53], tilt: 25 },
    soothe: { brow: [-5, 51, 64], eyes: [-4, 20, 72], tilt: 0 },
    sigh:   { brow: [-8, 41, 60], eyes: [6, 21, 65], tilt: 18 },
    milk:   { brow: [-5, 44, 56], eyes: [-5, 15, 65], tilt: 0 },
    belly:  { brow: [-27, 27, 53], eyes: [-10, 8, 59], tilt: 22 },
    scout:  { brow: [5, 42, 58], eyes: [12, 7, 60], tilt: -16 },
    pounce: { brow: [18, 6, 52], eyes: [32, -24, 55], tilt: 2 },
    ride:   { brow: [-4, 41, 56], eyes: [9, 18, 61], tilt: 23 },
    snooze: { brow: [-24, 4, 57], eyes: [-15, -29, 60], tilt: 15 },
    bloom:  { brow: [4, 45, 53], eyes: [26, 26, 55], tilt: 19 },
    catchPetal: { brow: [-5, 44, 56], eyes: [11, 24, 59], tilt: 20 },
    hearth: { brow: [-24, 4, 58], eyes: [-5, -26, 62], tilt: 17 },
    read:   { brow: [17, 43, 54], eyes: [23, 6, 58], tilt: 0 },
    keys:   { brow: [-2, 43, 57], eyes: [-1, 7, 65], tilt: 0 },
    listenIn: { brow: [-10, 39, 61], eyes: [3, 9, 68], tilt: 22 },
    jump:   { brow: [0, 46, 56], eyes: [0, 18, 66] },
};

export function fitCatHat(hat: Node, hatId: string, catId: string, pose: Pose, size = 120): void {
    const glasses = hatId === 'hat_shades';
    const [x, y, width] = glasses ? FIT[pose].eyes : FIT[pose].brow;
    const scale = size / 120;
    const shift = pose === 'jump' && (catId === 'cat_calico' || catId === 'cat_blue') ? -6 : 0;
    const dy = glasses ? 0 : (CAT_HATS.find(h => h.id === hatId)?.offsetY ?? 46) - 46;
    hat.angle = FIT[pose].tilt ?? (RESIDENT_POSES[pose] ? (glasses ? 21 : 10) : 0);
    hat.setPosition((x + shift) * scale, (y + dy) * scale, 0);
    ensureUITransform(hat, width * scale, width * scale * 150 / 216);
}

// Landmarks in the cropped shop frames: brow X/Y, eye X/Y, head width and tilt.
// The accessory is a child of the portrait, so jumps and turns carry it along.
const SHOP_FIT: Record<string, number[]> = {
    wave:        [.48, .15, .57, .36, .55, 10],
    blink:       [.48, .15, .57, .36, .55, 10],
    orangeOffer: [.52, .15, .64, .35, .55, 15],
    orangeSit:   [.53, .13, .69, .37, .56, 12],
    orangeHi:    [.53, .13, .64, .35, .55, 13],
    orangeLean:  [.61, .15, .82, .44, .48, 17],
    orangeLoaf:  [.56, .22, .71, .58, .49, 12],
    orangeStep:  [.62, .21, .76, .44, .49, 12],
    orangeSniff: [.57, .16, .76, .36, .47, 18],
    orangeLook:  [.48, .13, .64, .29, .56, 20],
    cloudSit:    [.49, .15, .33, .40, .58, -16],
    cloudHi:     [.50, .15, .37, .39, .58, -16],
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
    resident?: string;
}

const INTERACTIVE_FURNITURE: Record<string, FurnitureInteractSpec> = {
    furn_cat_tree: { dx: 0, dy: 72, surface: 87, mode: 'perch', bubble: '这儿看得远！' },
    furn_ferris_tower: { dx: 0, dy: 66, surface: 99, mode: 'perch', bubble: '摩天轮最高处!' },
    furn_fountain: { dx: 87, dy: 14, surface: -17, mode: 'fish', resident: 'cat_tabby', bubble: '小鱼又游回来啦！' },
    furn_onsen_pool: { dx: -4, dy: 8, surface: -24, mode: 'soak', bubble: '泡温泉好暖~' },
    furn_wooden_tub: { dx: 0, dy: 14, surface: 22, mode: 'soak', bubble: '桧木柚子浴~' },
    furn_splash_pool: { dx: 0, dy: 8, surface: -12, mode: 'soak', bubble: '玩水好清凉!' },
    furn_swing: { dx: 0, dy: -4, surface: -40, mode: 'swing', bubble: '吊篮摇呀摇~' },
    furn_bakery_case: { dx: 78, dy: -39, surface: -84, mode: 'counter', resident: 'cat_caramel', bubble: '草莓蛋糕好香呀！' },
    furn_tea_table: { dx: 72, dy: -31, surface: -78, mode: 'counter', resident: 'cat_matcha', bubble: '闻到花茶香了~' },
    furn_coffee_bar: { dx: 68, dy: -35, surface: -81, mode: 'counter', resident: 'cat_latte', bubble: '一朵小云飘起来啦！' },
    furn_sofa: { dx: 0, dy: 12, surface: -26, mode: 'lounge', bubble: '沙发软绵绵~' },
    furn_tatami: { dx: -36, dy: 8, surface: -15, mode: 'lounge', bubble: '喝口抹茶茶~' },
    furn_carousel_bed: { dx: 0, dy: 4, surface: -44, mode: 'lounge', bubble: '木马甜梦中~' },
    furn_tent: { dx: 0, dy: -16, surface: -50, mode: 'lounge', bubble: '帐篷数星星~' },
    furn_rug: { dx: 0, dy: 8, surface: -15, mode: 'lounge', bubble: '软毯晒肚皮~' },
    furn_cafe_rug: { dx: 0, dy: 8, surface: -12, mode: 'lounge', bubble: '听黑胶打滚~' },
    furn_rainbow_slide: { dx: 0, dy: 10, surface: -2, mode: 'slide', bubble: '滑滑梯咻——!' },
    // v7.0 Zones 7~12 interactive furniture!
    furn_rose_arch: { dx: 0, dy: -42, surface: -92, mode: 'flowers', resident: 'cat_rose', bubble: '一片花瓣飘下来啦~' },
    furn_fireplace: { dx: 65, dy: -57, surface: -101, mode: 'lounge', resident: 'cat_owl', bubble: '烤烤小爪子~' },
    furn_reading_desk: { dx: 68, dy: 40, surface: 20, mode: 'reading', resident: 'cat_owl', bubble: '再翻一页喵！' },
    furn_birdbath: { dx: 0, dy: 12, surface: 34, mode: 'soak', bubble: '花瓣清凉浴~' },
    furn_art_easel: { dx: 72, dy: -43, surface: -104, mode: 'paint', resident: 'cat_palette', bubble: '添一朵爪印花！' },
    furn_paint_cart: { dx: 98, dy: -22, surface: -83, mode: 'sniff', resident: 'cat_palette', bubble: '画笔旁的花好香呀~' },
    furn_grand_piano: { dx: -8, dy: 14, surface: -33, mode: 'perch', bubble: '踩出圆舞曲喵!' },
    furn_velvet_chair: { dx: 0, dy: 12, surface: -18, mode: 'lounge', bubble: '听古典乐打盹~' },
    furn_cinema_sofa: { dx: 0, dy: 14, surface: -19, mode: 'lounge', bubble: '电影太好看啦!' },
    furn_star_rug: { dx: 0, dy: 8, surface: -10, mode: 'lounge', bubble: '星光软毯打滚~' },
    furn_telescope: { dx: 117, dy: -45, surface: -95, mode: 'gaze', resident: 'cat_cosmos', bubble: '看，是猫耳朵星！' },
    furn_cloud_bed: { dx: 0, dy: 14, surface: -23, mode: 'lounge', bubble: '像睡在云朵上' },
    furn_crystal_pool: { dx: 0, dy: 8, surface: -5, mode: 'soak', bubble: '许个愿吧' },
};

const MOOD_THOUGHTS = [
    '好惬意~',
    '想吃鱼干',
    '庄园好美',
    '巡逻中...',
    '喜欢这里',
    '暖烘烘~',
];

const CAT_WISHES = [
    '摸摸下巴',
    '讨块鱼干',
    '陪我玩球',
    '拍张照吧',
    '抱抱我',
];

const WISH_ICONS: Record<string, string> = {
    '陪我玩球': 'a5/goods_yarn_ball',
    '叫我起床': 'a5/goods_bell',
    '讨块鱼干': 'shopHome/fish',
    '拍张照吧': 'ui/icon_star',
    '看看我': 'ui/icon_star',
};

const GREET_LINES = ['贴贴~', '嗨呀!', '一起玩!', '喵呜~'];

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
    private paintMark?: Node;
    private waterline: Node | null = null;
    private petal?: Node;
    private page?: Node;
    private pressedKey?: Node;
    private welcomePiece?: FurnitureDef;
    private tentClip?: Node;
    private pawRipple?: Node;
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
    private furnitureTime = 0;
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
    private floor?: ManorFloor;
    private waypoints: Point[] = [];
    private landing?: Point;
    private dropX = 0;
    private hints?: Node;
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

        this.node.on(Node.EventType.TOUCH_END, this.pet, this);
    }

    private pet(): void {
        if (this.activeWish && !this.wishNode?.active) return;
        const w = this.activeWish;
        if (this.onPetCallback(this, w) && w) {
            this.clearWish();
            if (this.shopSeat) this.wishCooldown = 18 + Math.random() * 16;
        }
    }

    public placeVisitor(floor: ManorFloor, overlay: Node): void {
        this.floor = floor;
        this.node.setScale(VISITOR_SCALE, VISITOR_SCALE, 1);
        this.hints = createUINode('VisitorHints', overlay);
        this.settleOnFloor();
    }

    private settleOnFloor(): void {
        if (!this.floor) return;
        const p = this.node.position;
        const room = this.floor.rooms.reduce((a, b) =>
            Math.abs(a.centerX - p.x) <= Math.abs(b.centerX - p.x) ? a : b);
        this.currentZone = room.id;
        const safe = this.floor.fit(p, room);
        this.node.active = !!safe;
        if (safe) this.node.setPosition(safe.x, safe.y, 0);
    }

    private beginWalk(x: number, y: number): boolean {
        if (this.floor) {
            const room = this.floor.rooms.find(r => r.id === this.currentZone);
            const info = this.pendingFurnInteract;
            if (info) {
                const piece = FURNITURE_LIST.find(f => f.id === info.id)!;
                // Approach the front edge, then let the existing hop and mask own the mount.
                if (!piece.id.includes('rug') && piece.id !== 'furn_tatami') {
                    y = furnitureBase(piece, info) + PAWS - 18;
                    x = info.x + this.mountSide(info) * info.spec.dx * roomScale(info.id);
                }
            }
            const end = room && this.floor.fit({ x, y }, room);
            const path = end && (!info || Math.hypot(end.x - info.x, end.y - info.y) <= 182)
                ? this.floor.route(this.node.position, end) : undefined;
            if (!path) {
                this.pendingFurnInteract = null;
                this.tryingNew = undefined;
                this.noticeTime = 0;
                this.state = 'sit';
                this.stateTimer = 1.4;
                this.settleOnFloor();
                return false;
            }
            this.waypoints = path;
            const first = path.shift()!;
            x = first.x;
            y = first.y;
        }
        this.targetPos.set(x, y);
        this.state = 'walk';
        return true;
    }

    private mountSide(info: { id: string; x: number; spec: FurnitureInteractSpec }): number {
        const center = MANOR_ZONES.find(z => z.id === this.currentZone)!.centerX;
        const mode = info.spec.mode;
        if (mode === 'reading' || info.id === 'furn_fireplace') return info.x > center ? -1 : 1;
        if (mode === 'fish') return info.x < center - 140 ? 1 : -1;
        if (mode === 'counter') return CatAgent.counterSide(info.id, info.x, this.currentZone);
        if (mode === 'gaze') return CatAgent.telescopeSide(info.x);
        return (mode === 'paint' || mode === 'sniff') && info.x > center + 170 ? -1 : 1;
    }

    private artRequested = false;

    // Visitors still make decisions and walk off screen. Only their drawing is suspended.
    public setNearCamera(visible: boolean): void {
        this.node.active = visible;
        if (this.hints) {
            this.hints.active = visible;
            if (visible) this.hints.setPosition(this.node.position);
        }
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
            const studio = pose === 'paint' || pose === 'sniff';
            if (studio && def.id !== 'cat_palette') continue;
            const cinema = pose === 'watch' || pose === 'rest';
            if (cinema && def.id !== 'cat_popcorn') continue;
            const observatory = pose === 'gaze' || pose === 'dream';
            if (observatory && def.id !== 'cat_cosmos') continue;
            const owner = RESIDENT_POSES[pose];
            if (owner && owner !== def.id) continue;
            const path = owner ? 'textures/a7/' + pose
                : observatory ? 'textures/a6/observatory/' + pose
                : cinema ? 'textures/a6/cinema/' + pose
                : studio ? 'textures/a6/studio/' + pose
                : pose === 'drape' ? 'textures/a5/tree_orange'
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

    public onMotionSound?: (node: Node, sound: string) => void;

    // Use the drawn portrait, not the feet or the destination of an in-flight jump.
    // Both the visitor and the marker are measured in manor coordinates.
    public overlapsBuildMarker(marker: Point, margin: number): boolean {
        if (!this.node.active || this.def.zone === 'shop') return false;
        const art = this.visualNode;
        const scale = this.node.scale.y;
        const x = this.node.position.x + art.position.x * scale;
        const clipY = this.bathClip?.active ? this.bathClip.position.y : 0;
        const y = this.node.position.y + (art.position.y + clipY) * scale;
        // Rounded silhouette against the price pill and its smaller thumbnail.
        const radius = 54 * Math.abs(art.scale.x) * scale + margin;
        const dx = Math.abs(x - marker.x);
        const dy = y - marker.y;
        const pillX = Math.max(0, dx - 62);
        const pillY = Math.max(0, Math.abs(dy + 22) - 27.5);
        const thumbX = Math.max(0, dx - 40);
        const thumbY = Math.max(0, Math.abs(dy - 23) - 24);
        return Math.min(pillX * pillX + pillY * pillY, thumbX * thumbX + thumbY * thumbY) < radius * radius;
    }

    public get resting(): boolean {
        return this.shopMotion ? this.shopMotion.resting(this.def.id) : RESTING.includes(this.pose);
    }

    private showPose(pose: Pose): void {
        if (pose !== this.pose && (this.state === 'interact' || this.state === 'nap')) {
            const sound = POSE_SOUND[pose] || (RESTING.includes(pose) ? 'cat_breath' : '');
            if (sound) this.onMotionSound?.(this.node, sound);
        }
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
        if (this.floor) this.node.setScale(VISITOR_SCALE, VISITOR_SCALE, 1);
        this.slideElapsed = 0;
        if (this.petal) this.petal.active = false;
        if (this.page) this.page.active = false;
        if (this.pressedKey) this.pressedKey.active = false;
        if (this.tentClip?.active) {
            this.visualNode.setParent(this.node);
            this.visualNode.setSiblingIndex(1);
            this.tentClip.active = false;
        }
        if (this.pawRipple) this.pawRipple.active = false;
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
        if (this.paintMark) this.paintMark.active = false;
        if (this.waterline) this.waterline.active = false;
        this.shadow.setPosition(0, -54, 0);
        this.shadow.setScale(1, 1, 1);
    }

    private watchKoi(y: number): void {
        const t = this.furnitureTime % 3.1;
        const lean = Math.sin(Math.PI * Math.max(0, 1 - Math.abs(t - 1.6) / 1.2) / 2);
        const dip = t >= 1.26 && t < 1.96 && this.stateTimer > 0.38;
        const size = 0.86 + 0.035 * lean;
        this.showPose(dip ? 'dip' : 'koi');
        this.visualNode.setScale(this.facingSign * size, size, 1);
        this.visualNode.setPosition(this.facingSign * 5 * lean, y + 57 * size, 0);
        this.shadow.active = true;
        this.shadow.setScale(0.7, 0.65, 1);
        this.shadow.setPosition(-this.facingSign * 9, y, 0);

        // The toe is 50 units from centre in the dip frame. Let its wake outlast the contact.
        if (t >= 1.26 && t < 2.45 && (dip || this.pawRipple?.active) && this.frames.dip) {
            if (!this.pawRipple) {
                const ring = this.pawRipple = createUINode('KoiRipple', this.node);
                const g = ring.addComponent(Graphics);
                g.strokeColor = new Color(238, 255, 253, 246);
                g.lineWidth = 2;
                g.ellipse(0, 0, 22, 7);
                g.ellipse(0, 0, 13, 4);
                g.stroke();
                ring.addComponent(UIOpacity);
            }
            const progress = (t - 1.26) / 1.19;
            const radius = 0.38 + progress;
            this.pawRipple.active = true;
            this.pawRipple.setPosition(this.facingSign * 49, y + 4, 0);
            this.pawRipple.setScale(radius, radius, 1);
            this.pawRipple.getComponent(UIOpacity)!.opacity = 255 * (1 - progress * progress);
        } else if (this.pawRipple) this.pawRipple.active = false;
    }

    private tentRest(y: number): void {
        // The tied curtains narrow above the cushion. Keep wishes and touch bounds outside the stencil.
        if (!this.tentClip) {
            const door = this.tentClip = createUINode('TentDoor', this.node);
            ensureUITransform(door, 108, 164);
            door.addComponent(Mask).type = Mask.Type.GRAPHICS_STENCIL;
            const g = door.getComponent(Graphics)!;
            g.clear();
            g.moveTo(-46, y - 4);
            g.lineTo(-52, -12);
            g.lineTo(-36, 12);
            g.lineTo(-36, 100);
            g.lineTo(36, 100);
            g.lineTo(36, 12);
            g.lineTo(52, -12);
            g.lineTo(46, y - 4);
            g.close();
            g.fill();
            door.setSiblingIndex(1);
        }
        if (this.visualNode.parent !== this.tentClip) {
            this.tentClip.active = true;
            this.visualNode.setParent(this.tentClip);
        }
        const t = this.furnitureTime;
        const peek = Math.max(0, 1 - t / 0.95);
        const asleep = t >= 2.95 && this.stateTimer > 0.5;
        const look = !asleep && t > 0.95 && t < 2.95 ? Math.sin((t - 0.95) * Math.PI / 2) : 0;
        const x = this.facingSign * (peek * peek * 29 - look * 4);
        const size = (asleep ? 0.77 : 0.67 + look * 0.055) + 0.012 * Math.sin(t * 2.5);
        this.showPose(asleep ? 'nest' : look > 0 ? 'sky' : 'sit');
        this.visualNode.angle = -this.facingSign * (peek * 8 + look * 3);
        this.visualNode.setScale(this.facingSign * size, size, 1);
        this.visualNode.setPosition(x, y + 57 * size, 0);
        this.shadow.active = true;
        this.shadow.setScale(0.7, 0.7, 1);
        this.shadow.setPosition(x * 0.55, y, 0);
    }

    // The painted carousel and its passenger rock together, easing to rest before sleep.
    public get carouselTilt(): number {
        if (this.def.id !== 'cat_mint' || this.occupiedFurnId !== 'furn_carousel_bed') return 0;
        const t = this.furnitureTime;
        return 2.8 * Math.sin(t * 3.4) * Math.min(1, Math.max(0, 3.4 - t));
    }

    private followDetail(mode: 'flowers' | 'reading', y: number): void {
        const flowers = mode === 'flowers';
        const t = this.furnitureTime % 3.5;
        const reach = Math.sin(Math.PI * Math.max(0, 1 - Math.abs(t - 2.1) / 0.85) / 2);
        const size = (flowers ? 1.06 : 0.87) + 0.04 * reach + 0.012 * Math.sin(t * 5.4);
        const x = this.facingSign * (flowers ? 11 : 6) * reach;
        this.showPose(flowers ? (reach > 0.3 ? 'catchPetal' : 'bloom') : 'read');
        this.visualNode.angle = this.facingSign * (flowers ? 3 : -4) * reach;
        this.visualNode.setScale(this.facingSign * size, size, 1);
        this.visualNode.setPosition(x, y + 57 * size, 0);
        this.shadow.active = true;
        this.shadow.setScale(0.82, 0.72, 1);
        this.shadow.setPosition(0, y, 0);

        if (flowers) {
            if (!this.petal) {
                const petal = this.petal = createUINode('RosePetal', this.node);
                const g = petal.addComponent(Graphics);
                g.moveTo(0, -10);
                g.bezierCurveTo(-17, -3, -11, 14, 0, 8);
                g.bezierCurveTo(9, 13, 13, -4, 0, -10);
                g.fillColor = new Color(255, 145, 155);
                g.fill();
                g.lineWidth = 1.5;
                g.strokeColor = new Color(184, 75, 91);
                g.stroke();
                petal.addComponent(UIOpacity);
            }
            // Drift from the arch past the raised paw before the next sniff.
            const fall = Math.max(0, Math.min(1, (t - 0.75) / 2.6));
            this.petal.active = fall > 0 && fall < 1;
            this.petal.angle = 245 * fall - 60;
            this.petal.setPosition(this.facingSign * (42 + 20 * Math.sin(fall * 4.4)), 116 - 176 * fall, 0);
            this.petal.getComponent(UIOpacity)!.opacity = 255 * Math.min(1, fall * 7, (1 - fall) * 5);
        } else {
            if (!this.page) {
                const page = this.page = createUINode('StoryPage', this.node);
                page.setSiblingIndex(1);
                const g = page.addComponent(Graphics);
                g.moveTo(0, 0);
                g.quadraticCurveTo(14, 8, 35, 2);
                g.lineTo(28, 28);
                g.quadraticCurveTo(14, 35, 0, 27);
                g.close();
                g.fillColor = new Color(255, 240, 195);
                g.fill();
                g.strokeColor = new Color(190, 124, 72);
                g.lineWidth = 1.5;
                g.stroke();
                for (const h of [10, 16, 22]) {
                    g.moveTo(6, h);
                    g.lineTo(24, h + 1);
                }
                g.stroke();
            }
            // The page rotates about the spine of the painted book, independent of the cat's side.
            const turn = Math.max(0, Math.min(1, (t - 1.9) / 1.1));
            this.page.active = turn > 0 && turn < 1;
            this.page.setPosition(this.facingSign * 68 + 8, y - 3, 0);
            this.page.setScale(-this.facingSign * Math.cos(turn * Math.PI), 1 + 0.52 * Math.sin(turn * Math.PI), 1);
        }
    }

    private playKeys(beat: number, y: number): void {
        if (Math.abs(beat) < 0.32 || !this.frames.keys) {
            if (this.pressedKey) this.pressedKey.active = false;
            return;
        }
        if (!this.pressedKey) {
            const key = this.pressedKey = createUINode('IvoryKey', this.node);
            key.setSiblingIndex(1);
            const g = key.addComponent(Graphics);
            g.fillColor = new Color(255, 203, 92, 213);
            g.roundRect(-5, -5, 10, 12, 2);
            g.fill();
        }
        this.pressedKey.active = true;
        this.pressedKey.setPosition(beat > 0 ? 10 : -10, y - 1, 0);
    }

    private onFurniture(mode: InteractMode): void {
        const phase = this.walkCycle;
        const id = this.occupiedFurnId!;
        const sliding = mode === 'slide';
        const bathing = id === 'furn_onsen_pool' || id === 'furn_wooden_tub' || id === 'furn_splash_pool' || id === 'furn_birdbath' || id === 'furn_crystal_pool';
        const swing = mode === 'swing' ? Math.sin(phase * 1.15) : 0;
        // The right half of the cafe rug tucks under the sofa. Keep the nap and its shadow on the exposed half.
        const cafeRug = id === 'furn_cafe_rug';
        const starRug = id === 'furn_star_rug';
        const compact = cafeRug || starRug || id === 'furn_velvet_chair' || id === 'furn_tatami' || id === 'furn_carousel_bed';
        const scale = sliding || mode === 'swing' || (id === 'furn_carousel_bed' && this.def.id === 'cat_mint') ? 0.71 : mode === 'perch' || compact ? 0.84 : mode === 'soak' ? 0.82 : 0.94;
        const mount = INTERACTIVE_FURNITURE[id];
        let x = id === 'furn_cloud_bed' ? 10 : starRug ? -52 : cafeRug ? -40 : id === 'furn_tatami' ? -9 : 6 * swing;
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
        let crouch = false;
        if (sliding) {
            // Follow the painted chute downhill, then hop back to the platform.
            const cycle = this.slideElapsed % 2.4;
            jumping = cycle > 1.6;
            const wait = this.def.id === 'cat_golden' ? 0.5 : 0;
            crouch = cycle < wait;
            const t = jumping ? (2.4 - cycle) / 0.8 : Math.max(0, cycle - wait) / (1.6 - wait);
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
        if (mode === 'flowers' || mode === 'reading') {
            this.followDetail(mode, y);
            return;
        }
        if (mode === 'fish') {
            this.watchKoi(y);
            return;
        }
        if (id === 'furn_tent' && this.def.id === 'cat_starlight') {
            this.tentRest(y);
            return;
        }
        if (mode === 'counter') {
            const t = this.furnitureTime;
            let pose: Pose;
            let lean: number;
            let size: number;
            if (id === 'furn_bakery_case') {
                // Push up against the glass, then close the eyes and lick the lips.
                lean = (1 - Math.cos(t * 2.2)) / 2;
                pose = lean > 0.8 ? 'bliss' : 'peek';
                size = 1.01 + 0.045 * lean;
            } else if (id === 'furn_tea_table') {
                const resting = t > 1.85;
                lean = (1 - Math.cos(t * (resting ? 2.4 : 6.8))) / 2;
                pose = resting ? 'loaf' : 'aroma';
                size = resting ? 0.98 + 0.018 * lean : 1.03 + 0.04 * lean;
            } else {
                // Follow the rising steam and reach just above the front of the bar.
                lean = (1 - Math.cos(t * 2.3)) / 2;
                pose = lean > 0.68 ? 'reach' : 'follow';
                size = 1.02 + 0.16 * lean;
            }
            this.showPose(pose);
            const reach = this.facingSign * lean * (id === 'furn_coffee_bar' ? 12 : 4);
            this.visualNode.setScale(this.facingSign * size, size, 1);
            this.visualNode.setPosition(reach, y + size * 57, 0);
            this.shadow.setPosition(reach, y, 0);
            this.shadow.active = true;
            return;
        }
        // Shift weight between the front paws on the ivory keys, easing out before dismount.
        const beat = id === 'furn_grand_piano'
            ? Math.sin(phase * 3) * Math.min(1, this.stateTimer * 3, 1 - this.settlingTime / 1.1) : 0;
        x += beat * 5;
        if (mode === 'gaze') {
            // Keep the hind paws planted as the eye approaches the eyepiece.
            const lean = (1 + Math.cos(phase * 1.2)) / 2;
            const size = 1.21 + 0.055 * lean;
            this.showPose('gaze');
            this.visualNode.setScale(this.facingSign * size, size, 1);
            this.visualNode.setPosition(this.facingSign * lean * 6, y + size * 57, 0);
            this.shadow.setPosition(0, y, 0);
            this.shadow.active = true;
            return;
        }
        if (mode === 'paint' || mode === 'sniff') {
            // The hind paws stay on the floor. Only the reaching paw touches the canvas.
            const painting = mode === 'paint';
            const lean = Math.pow(0.5 + 0.5 * Math.cos(phase * (painting ? 1.4 : 2.8)), 2);
            const size = (painting ? 1.06 : 1.02) + lean * (painting ? 0.1 : 0.035);
            const reach = this.facingSign * lean * 5;
            this.showPose(mode);
            this.visualNode.setScale(this.facingSign * size, size, 1);
            this.visualNode.setPosition(reach, y + size * 57, 0);
            this.shadow.setPosition(0, y, 0);
            this.shadow.active = true;
            if (painting && lean > 0.85 && this.frames.paint && !this.paintMark?.active) {
                const mark = this.paintMark || (this.paintMark = createSpriteNode(this.node, 'textures/a6/studio/paw', 24, 24));
                mark.setSiblingIndex(0);
                mark.setPosition(this.facingSign * 48, 52, 0);
                mark.angle = 18 * this.facingSign;
                mark.active = true;
                this.onMotionSound?.(this.node, 'room_brush');
            }
            return;
        }
        const lounge = mode === 'lounge';
        const curl = lounge && this.settlingTime <= 0 && this.stateTimer > 0.62;
        const settle = lounge ? Math.sin(Math.PI * this.settlingTime / 1.1) : 0;
        if (lounge) x += this.facingSign * settle * 5;
        const movie = curl && this.def.id === 'cat_popcorn';
        const oreo = curl && id === 'furn_sofa' && this.def.id === 'cat_tuxedo';
        const milk = curl && id === 'furn_tatami' && this.def.id === 'cat_shiba_cat';
        const riding = id === 'furn_carousel_bed' && this.def.id === 'cat_mint';
        const listening = id === 'furn_velvet_chair' && this.def.id === 'cat_melody';
        const lookout = id === 'furn_ferris_tower' && this.def.id === 'cat_golden';
        const playing = id === 'furn_grand_piano' && this.def.id === 'cat_melody';
        const recline = riding ? 'snooze' : listening ? 'listenIn' : id === 'furn_fireplace' ? 'hearth'
            : milk ? (this.furnitureTime < 3.12 ? 'milk' : 'belly')
            : oreo ? (this.furnitureTime < 2.85 ? 'listen' : 'doze')
            : id === 'furn_cloud_bed' && this.def.id === 'cat_cosmos' ? 'dream'
            : movie && starRug ? 'rest' : movie && id === 'furn_cinema_sofa' ? 'watch' : 'nap';
        const sakura = this.def.id === 'cat_sakura' && (id === 'furn_onsen_pool' || id === 'furn_wooden_tub');
        const exhale = sakura ? (1 - Math.cos(this.furnitureTime * 2.05)) / 2 : 0;
        const tilt = this.carouselTilt;
        if (riding) x = -tilt * 1.8;
        if (lookout) x = this.facingSign * 7 * (1 - Math.cos(this.furnitureTime * 1.9));
        const waving = riding && this.furnitureTime < 2.85;
        const playingNote = playing && this.furnitureTime > 0.38 && this.stateTimer > 0.4;
        this.showPose(lookout ? 'scout' : crouch ? 'pounce' : waving ? 'ride'
            : playingNote ? 'keys' : sakura ? (exhale > 0.65 ? 'sigh' : 'soothe')
            : drape ? 'drape' : curl ? recline : jumping ? 'jump' : sliding ? 'happy' : 'sit');
        this.visualNode.angle = 4 * beat + 6 * swing - (sliding && !jumping ? 10 : 0) - this.facingSign * settle * 5;
        if (lookout) this.visualNode.angle = -this.facingSign * 0.42 * Math.abs(x);
        if (crouch) this.visualNode.angle = -3 * Math.sin((this.slideElapsed % 2.4) * 2 * Math.PI);
        if (riding) this.visualNode.angle = tilt * 1.5;
        if (listening && curl) this.visualNode.angle = 4 * Math.sin(phase * 0.85);
        if (playing) {
            // Mirror only on the upstroke, when the pressed paw is back over the middle keys.
            if (playingNote) {
                this.facingSign = beat >= 0 ? 1 : -1;
                x = beat * 12;
            }
            this.playKeys(playingNote ? beat : 0, y);
        }
        if (oreo && recline === 'listen') this.visualNode.angle = this.facingSign * 3 * Math.sin(phase * 1.6);
        if (sakura) this.visualNode.angle = this.facingSign * (exhale * 4 + Math.sin(phase * 4) * exhale);
        if (milk && recline === 'milk') {
            // Two small sips, then lay the bottle aside before reclining on the cushion.
            const sip = 1 - Math.cos((this.furnitureTime - 1.1) * Math.PI * 2);
            this.visualNode.angle = this.facingSign * 1.5 * sip;
            x -= this.facingSign * 1.1 * sip;
        }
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
        this.visualNode.setPosition(x, (bathing ? -20 + 6 * exhale : y) + (drape ? 23 : 54) * sy + lift, 0);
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

    // Face the eyepiece into the room when a telescope is moved close to the right wall.
    static telescopeSide(x: number): number {
        const room = MANOR_ZONES.find(z => z.id === 'observatory')!;
        return x > room.centerX + 170 ? -1 : 1;
    }

    // Keep the cat on the room side when the player moves a counter against a wall.
    private static counterSide(id: string, x: number, zone: ManorZoneId): number {
        const center = MANOR_ZONES.find(z => z.id === zone)!.centerX;
        return x > center + (id === 'furn_coffee_bar' ? -135 : 135) ? -1 : 1;
    }

    static canUseFurniture(id: string): boolean {
        return !!INTERACTIVE_FURNITURE[id];
    }

    // Called once on the newly rendered room. Invite one local cat, only if it
    // can reach the piece on this floor. Petting cancels the invitation.
    public noticeFurniture(f: FurnitureDef, pos: { x: number; y: number }): boolean {
        const spec = INTERACTIVE_FURNITURE[f.id];
        if (!spec || (spec.resident && spec.resident !== this.def.id) || this.shopSeat || this.greeting || this.state !== 'sit') return false;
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
            this.settleOnFloor();
        }
        this.facingSign = pos.x >= this.node.position.x ? 1 : -1;
        this.pendingFurnInteract = { id: f.id, x: pos.x, y: pos.y, spec };
        this.tryingNew = pos;
        this.noticeTime = 0.62;
        this.greetCooldown = 9;
        return this.beginWalk(Math.max(room.centerX - 275, Math.min(room.centerX + 275, pos.x)),
            Math.max(room.centerY - 355, Math.min(room.centerY - 70, pos.y - 26)));
    }

    /** Use the real agent so the player can pet the newcomer as soon as it arrives. */
    public welcome(x: number, y: number, walkToRug: boolean, piece?: FurnitureDef): void {
        // Other cats may have been standing on the unopened rug carton.
        for (const other of this.getOtherCats()) {
            if (other === this || other.shopSeat || Math.abs(other.node.position.y - y) > 150) continue;
            const dx = other.node.position.x - x;
            if (Math.abs(dx) > 290) continue;
            if (Math.abs(dx) < 126 && other.state === 'sit') {
                other.node.setPosition(x + (dx < 0 ? -140 : 140), y, 0);
                other.settleOnFloor();
            }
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
            this.settleOnFloor();
            this.reactToPet(false, true);
            this.stateTimer = 4;
            this.welcomePiece = piece;
        }
    }

    public reactToPet(isWish = false, arriving = false): void {
        if (this.shopMotion) {
            this.shopMotion.pet(this.def.id, isWish && this.def.id === 'cat_ragdoll');
            if (isWish) spawnSparkles(this.fxLayer, this.node.position.x, this.node.position.y + 40, 9, '#FFD452');
            return;
        }
        const sleepy = this.resting && !isWish;
        this.noticeTime = 0;
        this.welcomePiece = undefined;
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
        if (this.landing) {
            const { x, y } = this.node.position;
            this.node.setPosition(this.landing.x, this.landing.y, 0);
            this.visualNode.setPosition((x - this.landing.x) / VISITOR_SCALE, (y - this.landing.y) / VISITOR_SCALE, 0);
            this.landing = undefined;
        }
        this.showPose('happy');
        // Keep the feet planted for a sleepy nuzzle. The room camera and hit area stay still.
        if (sleepy || (arriving && ['cat_shiba_cat', 'cat_owl', 'cat_melody', 'cat_cosmos'].includes(this.def.id))) {
            tween(this.visualNode)
                .to(0.2, { angle: 6 * this.facingSign, position: new Vec3(0, 3, 0) }, { easing: 'sineOut' })
                .to(0.34, { angle: 0, position: new Vec3(0, 0, 0) }, { easing: 'sineInOut' })
                .start();
            spawnSparkles(this.fxLayer, this.node.position.x, this.node.position.y + 32, 4, '#FFA8B8');
            return;
        }
        tween(this.visualNode)
            .to(0.1, { scale: new Vec3(this.facingSign * 1.03, 0.95, 1), position: new Vec3(0, -2.7, 0) }, { easing: 'sineInOut' })
            .call(() => this.showPose('jump'))
            .to(0.14, { scale: new Vec3(this.facingSign, 1, 1), position: new Vec3(0, 18, 0) }, { easing: 'quadOut' })
            .to(0.14, { position: new Vec3(0, 0, 0) }, { easing: 'quadIn' })
            .call(() => this.showPose('happy'))
            .to(0.07, { scale: new Vec3(this.facingSign * 1.02, 0.96, 1), position: new Vec3(0, -2.16, 0) }, { easing: 'sineOut' })
            .to(0.14, { scale: new Vec3(this.facingSign, 1, 1), position: new Vec3(0, 0, 0) }, { easing: 'sineInOut' })
            .start();
        spawnSparkles(this.fxLayer, this.node.position.x, this.node.position.y + 32, isWish ? 14 : 8, isWish ? '#FFD452' : '#FFA8B8');
    }

    public triggerSocialGreet(partnerX: number): void {
        this.tryingNew = undefined;
        this.greetCooldown = 14 + Math.random() * 8;
        this.onMotionSound?.(this.node, 'cat_chirp');
        this.occupiedFurnId = null;
        this.pendingFurnInteract = null;
        this.activeInteractMode = null;
        this.facingSign = partnerX >= this.node.position.x ? 1 : -1;
        this.state = 'happy';
        this.stateTimer = 1.4;
        this.resetArt();
        this.showPose('happy');
        tween(this.visualNode)
            .to(0.18, { angle: -4 * this.facingSign, position: new Vec3(0, 1.62, 0), scale: new Vec3(this.facingSign, 1.03, 1) }, { easing: 'sineInOut' })
            .to(0.26, { angle: 0, position: new Vec3(0, 0, 0), scale: new Vec3(this.facingSign, 1, 1) }, { easing: 'sineInOut' })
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
            if (this.stateTimer <= 0 && this.welcomePiece) {
                // Finish the original arrival greeting before approaching the new hearth.
                const f = this.welcomePiece;
                this.welcomePiece = undefined;
                this.state = 'sit';
                if (this.noticeFurniture(f, { x: f.defaultX, y: f.defaultY })) return;
            }
            if (this.stateTimer <= 0) this.pickNextDecision();
            return;
        }

        if (this.state === 'interact') {
            this.walkCycle += dt * 2.2;
            const mode = this.activeInteractMode || 'lounge';

            const previousTime = this.furnitureTime;
            this.mountTime = Math.max(0, this.mountTime - dt);
            if (!this.mountTime) {
                this.furnitureTime += dt;
                this.settlingTime = Math.max(0, this.settlingTime - dt);
            }
            if (mode === 'slide' && !this.mountTime) this.slideElapsed += dt;
            this.onFurniture(mode);
            if (mode === 'reading' && previousTime <= 1.9 && this.furnitureTime > 1.9) {
                this.onMotionSound?.(this.node, 'room_page');
            } else if (mode === 'swing' && previousTime <= 0.45 && this.furnitureTime > 0.45) {
                this.onMotionSound?.(this.node, 'room_swing');
            } else if (mode === 'soak' && !previousTime && this.furnitureTime > 0) {
                this.onMotionSound?.(this.node, 'room_ripple');
            }
            if (mode === 'soak') {
                this.interactFxCooldown -= dt;
                if (this.interactFxCooldown <= 0) {
                    this.interactFxCooldown = 0.9;
                    spawnSparkles(this.fxLayer, this.node.position.x, this.node.position.y + 28, 2, '#BAE4FC');
                }
            }

            this.stateTimer -= dt;
            if (this.stateTimer <= 0) {
                const afterBath = this.def.id === 'cat_shiba_cat' &&
                    (this.occupiedFurnId === 'furn_wooden_tub' || this.occupiedFurnId === 'furn_onsen_pool');
                // Hop cleanly back down off furniture before picking next walk!
                this.occupiedFurnId = null;
                this.activeInteractMode = null;
                const lastY = this.node.position.y + (this.node.scale?.y || 1) *
                    (this.visualNode.position.y + (this.bathClip?.active ? this.bathClip.position.y : 0));
                this.resetArt();
                const zDef = MANOR_ZONES.find(z => z.id === this.currentZone) || MANOR_ZONES[0];
                const safeY = Math.max(zDef.centerY - 345, Math.min(zDef.centerY - 90, this.node.position.y - 36));
                const landing = this.landing || { x: this.node.position.x, y: safeY };
                this.dropX = (this.node.position.x - landing.x) / VISITOR_SCALE;
                this.node.setPosition(landing.x, landing.y, 0);
                this.landing = undefined;
                this.dropHeight = (lastY - landing.y) / VISITOR_SCALE;
                this.dropTime = 0.28;
                this.pickNextDecision(afterBath);
                if (this.dropTime && this.stateTimer <= 0) this.visualNode.setPosition(this.dropX, this.dropHeight, 0);
            }
            return;
        }

        if (this.state === 'walk') {
            if (this.dropTime > 0) {
                this.dropTime = Math.max(0, this.dropTime - dt);
                if (!this.dropTime) this.onMotionSound?.(this.node, 'cat_paws');
                const t = 1 - this.dropTime / 0.28;
                this.showPose('jump');
                this.visualNode.setPosition(this.dropX * (1 - t), this.dropHeight * (1 - t * t) + 14 * Math.sin(Math.PI * t), 0);
                return;
            }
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
                const next = this.waypoints?.shift();
                if (next) {
                    this.targetPos.set(next.x, next.y);
                    return;
                }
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
            const stride = Math.sin(this.walkCycle);
            const settle = Math.min(1, (dist - 6) / 16);
            this.showPose(stride >= 0 ? 'step_a' : 'step_b');
            this.visualNode.setPosition(0, 1.8 * stride * stride * settle, 0);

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
                this.showMiniBubble('Zzz', 1.2);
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

        const b = createUINode('CatWish', this.hints || this.node);
        this.wishNode = b;
        ensureUITransform(b, WISH_WIDTH, 86);
        // Let the existing cat handler handle the tap, including its drag and overview guards.
        b.on(Node.EventType.TOUCH_START, () => {});
        if (this.hints) b.on(Node.EventType.TOUCH_END, this.pet, this);
        const tag = createUINode('WishTag', b);
        const tail = createUINode('Tail', tag);
        const g = tail.addComponent(Graphics);
        g.fillColor = new Color(255, 219, 133);
        g.strokeColor = new Color(193, 112, 46);
        g.lineWidth = 2.5;
        g.moveTo(-16, 0);
        g.quadraticCurveTo(-5, -20, 0, -20);
        g.quadraticCurveTo(5, -20, 16, 0);
        g.fill();
        g.stroke();
        tail.setPosition(0, -21, 0);
        createSpriteNode(tag, 'textures/shopHome/pill', WISH_WIDTH + 8, 76, 0, 0, '#FFE285');
        const icon = WISH_ICONS[text] || 'ui/cat_paw_overlay';
        const iconX = text.length === 4 ? -54 : -45;
        createSpriteNode(tag, 'textures/' + icon, 38, 38, iconX, 0);
        createLabel(tag, text, 25, COLORS.textDark, 20, 0, true, 106);
        tag.setScale(0.78, 0.78, 1);
        tween(tag).to(0.2, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
        if (this.shopSeat) return;

        tween(tag).repeatForever(tween()
            .by(0.95, { position: new Vec3(0, 5, 0) }, { easing: 'sineInOut' })
            .by(0.95, { position: new Vec3(0, -5, 0) }, { easing: 'sineInOut' })
        ).start();
    }

    // Visitors walk between rooms. Keep the entire tap target inside the visible viewport.
    public layoutVisitorWish(centerX: number, halfWidth: number, previous: Node | null): Node | null {
        const bubble = this.wishNode;
        if (!bubble || this.shopSeat || !this.node.active) return previous;
        const { x, y } = this.node.position;
        bubble.active = Math.abs(centerX - x) <= halfWidth;
        if (!bubble.active) return previous;
        const limit = halfWidth - WISH_WIDTH / 2 - 8;
        const tx = Math.max(centerX - limit, Math.min(centerX + limit, x));
        const mount = this.activeInteractMode && this.occupiedFurnId ? INTERACTIVE_FURNITURE[this.occupiedFurnId] : null;
        let lift = (this.hat ? 133 : 110) + (mount ? Math.max(0, mount.surface - mount.dy + 36) : 0);
        lift *= this.node.scale?.y || 1;
        if (previous?.parent) {
            const px = previous.position.x + previous.parent.position.x;
            const py = previous.position.y + previous.parent.position.y;
            if (Math.abs(px - tx) < WISH_WIDTH + 6 && Math.abs(py - y - lift) < 90) lift = py + 90 - y;
        }
        bubble.setPosition(tx - x, lift, 0);
        bubble.getChildByName('WishTag')!.getChildByName('Tail')!.setPosition(
            Math.max(-48, Math.min(48, x - tx)), -21, 0);
        return bubble;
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
            this.showMiniBubble(fmt`${this.def.name} · 摸摸我吧！`, 4);
            spawnSparkles(this.fxLayer, this.node.position.x, this.node.position.y, 10, '#FFA8B8');
            return;
        }
        // If we walked up to an interactive furniture piece, HOP ONTO IT!
        if (this.pendingFurnInteract) {
            const info = this.pendingFurnInteract;
            this.pendingFurnInteract = null;
            const alreadyTaken = this.getOtherCats().some(c => c !== this && c.occupiedFurnId === info.id);
            if (!alreadyTaken) {
                if (this.floor) this.landing = { x: this.node.position.x, y: this.node.position.y };
                this.occupiedFurnId = info.id;
                this.activeInteractMode = info.spec.mode;
                this.state = 'interact';
                this.stateTimer = 5.0 + Math.random() * 3.0;
                this.interactFxCooldown = 0.4;
                this.mountTime = 0.36;
                this.furnitureTime = 0;
                this.settlingTime = 1.1;

                // Springy hop onto the furniture mount point!
                // Approach from the other side if a moved easel or cart is near the right wall.
                const studio = info.spec.mode === 'paint' || info.spec.mode === 'sniff';
                const telescope = info.spec.mode === 'gaze';
                const counter = info.spec.mode === 'counter';
                const fishing = info.spec.mode === 'fish';
                const book = info.spec.mode === 'reading' || info.id === 'furn_fireplace';
                const side = this.mountSide(info);
                if (studio || telescope || counter || fishing || book) this.facingSign = -side;
                if (info.id === 'furn_ferris_tower' && this.def.id === 'cat_golden') {
                    this.facingSign = info.x > MANOR_ZONES.find(z => z.id === this.currentZone)!.centerX ? -1 : 1;
                }
                if (info.spec.mode === 'slide' && this.def.id === 'cat_golden') this.facingSign = 1;
                let bubble = info.spec.bubble;
                if (info.id === 'furn_tatami' && this.def.id === 'cat_shiba_cat') bubble = '冰牛奶，咕嘟咕嘟~';
                if (info.id === 'furn_sofa' && this.def.id === 'cat_tuxedo') {
                    const save = SaveManager.instance.data;
                    if (save.ownedFurniture.includes('furn_vinyl')) {
                        const record = FURNITURE_LIST.find(f => f.id === 'furn_vinyl')!;
                        const room = MANOR_ZONES.find(z => z.id === record.zone)!;
                        const p = save.furniturePos[record.id];
                        const x = p && Math.abs(p.x - room.centerX) <= 320 && Math.abs(p.y - room.centerY) <= 420
                            ? p.x : record.defaultX;
                        this.facingSign = x < info.x ? -1 : 1;
                        bubble = '这首曲子真好听~';
                    }
                }
                // Move the pose, contact shadow and foreground mask in the same local coordinates.
                const fit = roomScale(info.id);
                const mx = info.x + side * info.spec.dx * fit;
                const my = info.y + info.spec.dy * fit;
                tween(this.node)
                    .to(0.22, { position: new Vec3(mx, my + 24, 0), scale: new Vec3(fit, fit, 1) }, { easing: 'quadOut' })
                    .to(0.14, { position: new Vec3(mx, my, 0) }, { easing: 'quadIn' })
                    .start();
                spawnSparkles(this.fxLayer, mx, my + 12, 7, '#FFD452');
                this.showMiniBubble(bubble, 2.4);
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

    private pickNextDecision(afterBath = false): void {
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
            if (this.floor && !this.floor.rooms.some(r => r.id === zid)) return false;
            if (host && zid === host.currentZone && zid !== this.currentZone) return false;
            const zd = MANOR_ZONES.find(z => z.id === zid);
            return zd && Math.abs(zd.centerY - curZoneDef.centerY) < 50;
        });

        let targetZoneId: ManorZoneId = this.currentZone;
        // After a bath, Yuzu can walk to a free mat without displacing a visitor.
        const teaBreak = afterBath && this.currentZone === 'onsen' && !host &&
            SaveManager.instance.data.ownedFurniture.includes('furn_tatami') &&
            !others.some(c => c.occupiedFurnId === 'furn_tatami' || c.pendingFurnInteract?.id === 'furn_tatami');
        if (!teaBreak && sameFloorUnlocked.length > 1 && Math.random() < 0.30) {
            targetZoneId = sameFloorUnlocked[Math.floor(Math.random() * sameFloorUnlocked.length)];
        } else if (unlockedZones.indexOf(this.currentZone) === -1) {
            targetZoneId = unlockedZones[0];
        }
        this.currentZone = targetZoneId;

        const zoneDef = MANOR_ZONES.find(z => z.id === targetZoneId)!;
        const save = SaveManager.instance.data;
        // Keep the original activity roll, room boundaries and reservations.
        const interactableOwned = FURNITURE_LIST.filter(
            f =>
                f.zone === targetZoneId &&
                save.ownedFurniture.indexOf(f.id) !== -1 &&
                !!INTERACTIVE_FURNITURE[f.id] &&
                (!INTERACTIVE_FURNITURE[f.id].resident || INTERACTIVE_FURNITURE[f.id].resident === this.def.id) &&
                !others.some(c => c !== this && (c.occupiedFurnId === f.id || c.pendingFurnInteract?.id === f.id))
        );

        let tx: number;
        let ty: number;

        const mat = teaBreak && interactableOwned.find(f => f.id === 'furn_tatami');
        if (mat || (interactableOwned.length > 0 && Math.random() < 0.56)) {
            // One extra ticket for a familiar spot. Visitors can still use other free furniture.
            const favorites = interactableOwned.filter(f => f.attractCatId === this.def.id ||
                INTERACTIVE_FURNITURE[f.id].resident === this.def.id ||
                (this.def.id === 'cat_shiba_cat' && f.id === 'furn_wooden_tub') ||
                (this.def.id === 'cat_melody' && f.id === 'furn_velvet_chair'));
            const choices = interactableOwned.concat(favorites);
            const pickF = mat || choices[Math.floor(Math.random() * choices.length)];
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
        this.beginWalk(tx, ty);
    }

    private clearThought(): void {
        if (this.thoughtNode && this.thoughtNode.isValid) this.thoughtNode.destroy();
        this.thoughtNode = null;
    }

    private showMiniBubble(text: string, duration: number): void {
        if (this.activeWish) return;
        this.clearThought();
        const b = createUINode('CatThought', this.hints || this.node);
        const mount = this.activeInteractMode && this.occupiedFurnId ? INTERACTIVE_FURNITURE[this.occupiedFurnId] : null;
        const lift = mount ? Math.max(0, mount.surface - mount.dy + 36) : 0;
        b.setPosition(0, ((this.hat ? 110 : 92) + lift) * (this.hints ? this.node.scale?.y || 1 : 1), 0);
        const w = isEnglish() ? Math.min(246, Math.max(110, tr(text).length * 12 + 40)) : Math.max(96, text.length * 20 + 52);
        createSpriteNode(b, 'textures/shopHome/pill', w, 54);
        createLabel(b, text, 20, COLORS.textMuted, 0, 0, true, w - 30);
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
