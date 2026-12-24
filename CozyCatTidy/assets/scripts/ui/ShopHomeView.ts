import { fmt, tr, isEnglish } from '../core/Language';
import {
    BlockInputEvents,
    UITransform,
    Color,
    EventMouse,
    EventTouch,
    Graphics,
    Label,
    Mask,
    Node,
    Rect,
    Sprite,
    Tween,
    tween,
    UIOpacity,
    Vec2,
    Vec3,
} from 'cc';
import { settingsIcon } from './SettingsIcons';
import { ShopMotion } from './ShopMotion';
import { guideAction } from './ActionGuide';
import { RoomAmbience } from './RoomAmbience';
import { furnitureBase, ManorFloor, PAWS } from '../gameplay/ManorFloor';
import { furnitureGift, upcomingGift, pieceBenefit, progressHint, renovationMilestone, renovationOptions } from './RenovationGoal';
import { layoutShop, ShopEdits, ShopStylePreview, shopPosition, SHOP_SET, ShopSlot, useWideCounter } from './FurnishedShop';
import { AssetManager } from '../core/AssetManager';
import { AudioManager } from '../core/AudioManager';
import {
    REWARDED_ADS_ENABLED,
    CAT_HATS,
    CATS,
    DAILY_CHALLENGE_REWARDS,
    DAILY_TASKS,
    FURNITURE_LIST,
    GARDEN_CROPS,
    getDailyChallengeLevel,
    getLevelConfig,
    getTodayDateKey,
    LEVELS,
    MODE_LABELS,
    MANOR_HEIGHT,
    MANOR_WIDTH,
    MANOR_ZONES,
    MILESTONE_CHESTS,
    PROSPERITY_TIERS,
    ROOM_FLOOR_STYLES,
    ROOM_THEMES,
    ROOM_WALL_STYLES,
    roomScale,
    SEVEN_DAY_REWARDS,
    WALL_DECORS,
    ZONE_STORIES,
} from '../core/GameConfig';
import { SaveManager } from '../core/SaveManager';
import { FurnitureDef, ManorZoneId } from '../core/Types';
import { CatAgent, fitCatHat } from '../gameplay/CatAgent';
import {
    COLORS,
    bindButtonPress, cancelButtonPress, fadeIn, gestureDistance, onLayout, touchTarget,
    createCozyButton,
    createLabel,
    createSpriteNode,
    createUINode,
    drawRoundedPanel,
    drawButtonFace,
    drawModalTray,
    drawResultFrame,
    drawToolTray,
    drawPaperPanel,
    ensureUITransform,
    spawnFloatText,
    rewardBeat,
    rewardShine,
    spawnSparkles,
} from '../ui/UIHelper';

const CATS_PER_PAGE = 5;

// Short enough for the existing two-line ribbon, even on a 360px screen.
const CAT_LINES: Record<string, [arrival: string, pet: string]> = {
    cat_orange: ['今天也一起看店吧', '蹭蹭店长'],
    cat_ragdoll: ['毯子好软，给你留一半', '一起晒太阳'],
    cat_calico: ['毛毛蓬松了，快摸摸看', '再挠挠下巴'],
    cat_blue: ['这层书架正好放下我的枕头', '翻页轻一点'],
    cat_caramel: ['闻着甜味，我就找到家了', '爪爪有点甜'],
    cat_matcha: ['下午茶，给我也留个座吧', '闻到茶香啦'],
    cat_latte: ['第一杯，给你画朵小云', '胡须沾奶泡'],
    cat_tuxedo: ['坐我旁边，听完这一面吧', '陪你听一会'],
    cat_tabby: ['那颗小草莓，我给你留着', '尾巴绕一圈'],
    cat_starlight: ['今晚一起数星星，好吗', '分你一颗星'],
    cat_sakura: ['耳朵上还粘着一片花瓣呢', '耳尖暖暖的'],
    cat_shiba_cat: ['爪子还热乎，给你暖暖手', '暖到尾巴啦'],
    cat_golden: ['下次转到最高处，记得看我', '击个掌吧'],
    cat_mint: ['我会转圈圈，想看吗', '开心转个圈'],
    cat_rose: ['第一朵小玫瑰送给你', '蹭你一身香'],
    cat_owl: ['这页折个角，明天接着读', '再读一页吧'],
    cat_melody: ['听，我的呼噜也有小节拍', '呼噜合拍啦'],
    cat_palette: ['你的手心，能印朵爪印花吗', '盖个梅花印'],
    cat_popcorn: ['我给你留了旁边的位置', '靠着你看吧'],
    cat_cosmos: ['以后每颗星，都有伴一起找', '许个小愿吧'],
};

const WISH_REPLIES: Record<string, string> = {
    '摸摸下巴': '就是这儿', '讨块鱼干': '好香呀', '陪我玩球': '再来一回',
    '拍张照吧': '看镜头啦', '抱抱我': '抱紧一点', '叫我起床': '睡醒啦',
    '陪我伸爪': '伸个懒腰', '看看我': '看见你啦', '一起贴贴': '贴贴真暖', '摸摸我': '再摸一下',
};
const PROP_NAMES = { undo: '撤销', magnet: '魔法打包', extraSlot: '加收纳筐', shuffle: '洗牌' };

export interface HomeLocation {
    zone: ManorZoneId;
    overview: boolean;
}

export interface HomeCallbacks {
    onSwitchLanguage: () => void;
    onPlayLevel: (levelId: number) => void;
    onPlayDailyChallenge: () => void;
    onWatchAd: (desc: string, onReward: () => void) => void;
}

// The illustrated rooms share a 702 × 902 inset. Floor heights follow the painted skirting.
interface RoomArt {
    texture: string;
    floorHeight: number;
    wall: [number, number, number]; // width, height, vertical offset from room centre
}
const HOME_ART = 'textures/shopHome/';
const ROOM_ART: Partial<Record<ManorZoneId, RoomArt>> = {
    shop: { texture: 'textures/a5/awning', floorHeight: 382, wall: [702, 408, 164] },
    bakery: { texture: 'textures/a4/bakery', floorHeight: 387, wall: [702, 408, 164] },
    cafe: { texture: 'textures/a4/cafe', floorHeight: 395, wall: [702, 408, 209] },
    terrace: { texture: 'textures/a4/terrace', floorHeight: 381, wall: [674, 84, -14] },
    onsen: { texture: 'textures/a4/onsen', floorHeight: 387, wall: [702, 407, 133] },
    playground: { texture: 'textures/a4/playground', floorHeight: 392, wall: [700, 74, -6] },
    flower_shop: { texture: 'textures/a6/room', floorHeight: 363, wall: [670, 65, -37] },
    observatory: { texture: 'textures/a6/observatory/room', floorHeight: 337, wall: [640, 65, -56] },
    cinema: { texture: 'textures/a6/cinema/room', floorHeight: 306, wall: [570, 68, -80] },
    art_studio: { texture: 'textures/a6/studio/room', floorHeight: 352, wall: [696, 77, -45] },
    music_room: { texture: 'textures/a6/music/room', floorHeight: 300, wall: [696, 54, -112] },
    library: { texture: 'textures/a6/library/room', floorHeight: 365, wall: [696, 84, -32] },
};

const STEAM_ORIGINS: Partial<Record<string, [number, number][]>> = {
    furn_star_table: [[-46, 35], [44, 35]],
    furn_onsen_pool: [[-56, -14], [53, -10]],
    furn_wooden_tub: [[-32, 24], [24, 30]],
    furn_tea_table: [[8, 32]],
    furn_coffee_bar: [[-15, 51], [41, 37]],
    furn_oven: [[-18, 68], [20, 68]],
};

type ActivityTab = 'checkin' | 'challenge' | 'tasks' | 'chests';

// The room painting, pan bounds and panorama share this logical width.
const MANOR_VIEW_WIDTH = 720;

export class ShopHomeView {
    private visitDay = getTodayDateKey();
    private activityTab: ActivityTab = 'challenge';
    private activityOpened = false;
    private chestPage?: number;
    private gardenPlot = -1;
    private funTab?: 'garden' | 'gacha';
    private lastSeed?: { id: string; at: number };
    private lastSpin?: ReturnType<SaveManager['spinStarGacha']>;
    private spinReadyAt = 0;
    private welcomeTime = 0;
    private pendingWelcome?: () => void;
    private lastPetLine = '';
    private root: Node;
    private cbs: HomeCallbacks;

    // 2880 x 2760 scrollable 12-zone (4x3) manor world
    private mapViewport: Node;
    private mapWorld: Node;
    private roomLayer: Node;
    private rooms = new Map<ManorZoneId, Node>();
    private readonly ambience = new RoomAmbience();
    private lastMapX = NaN;
    private lastMapY = NaN;
    private lastScale = NaN;
    private mapFinishLayer: Node;
    private mapWallDecorLayer: Node;
    private mapDecorLayer: Node;
    private mapCatLayer: Node;
    private carouselArt?: Node;
    private mapMistLayer: Node;
    private mapFxLayer: Node;
    private quickPopoverNode: Node | null = null;
    private themeOverlayGfx: Graphics;

    private hudLayer: Node;
    private modalLayer: Node;
    private modalFrame: { key: string; mask: Node; panel: Node; body: Node; closing: boolean } | null = null;
    private cancelRoomDrag: (() => void) | null = null;
    private fxLayer: Node;

    private fishLabel: Label | null = null;
    private gemLabel: Label | null = null;
    private streakLabel: Label | null = null;
    private rankLabel: Label | null = null;
    private zoneLocLabel: Label | null = null;
    private activityBadgeNode: Node | null = null;
    private safeHalf = 640;
    private headerHeight = 190;
    private dockHeight = 128;
    private playHeight = 130;
    private guideHeight = 108;
    private shopWall: Node | null = null;
    private shopPaving: Node | null = null;
    private shopMotion: ShopMotion | null = null;
    private shopSlots: Record<string, ShopSlot> = {};
    private shopBindings = new Map<string, (slot: ShopSlot) => void>();
    private shopFloor: Node | null = null;
    private shopOverview = false;
    private overviewLayer: Node | null = null;
    private overviewFocus: Node | null = null;
    private overviewName: Label | null = null;
    // Keep each item's sorted place while its art is still outside the camera.
    private scenery: { root: Node; x: number; y: number; marker: boolean; mount?: () => void }[] = [];
    private mists = new Map<ManorZoneId, Node>();
    private nearCamera = (_x: number, _y: number) => true;
    private panStart = new Vec2();
    private panoramaArt: Node | null = null;
    private cameraMove: { start: () => void; wait: number; pending: number } | null = null;

    private get mapCenterY(): number {
        return (this.dockHeight + this.playHeight - this.headerHeight) / 2;
    }

    private get mapHalfHeight(): number {
        return this.safeHalf - (this.headerHeight + this.playHeight + this.dockHeight) / 2;
    }

    private get shopHeight(): number {
        return this.shopOverview ? 902 : (this.openingHeight + (this.needsGoalCard ? 0 : this.guideHeight)) / this.openingZoom;
    }

    private layoutFurnishedShop(): void {
        const shop = MANOR_ZONES[0];
        const data = SaveManager.instance.data;
        this.shopSlots = layoutShop(shop.centerX, shop.centerY + 451, this.shopHeight,
            this.preview ? this.preview.layoutData(data) : data, this.shopOverview);
        this.shopBindings.forEach((place, id) => place(this.shopSlots[id]));
        this.fitShopFloor();
    }

    private fitShopFloor(): void {
        const space = this.shopHeight;
        const h = Math.min(902, this.needsGoalCard ? space * 1.09 : space);
        const x = MANOR_ZONES[0].centerX;
        const top = MANOR_ZONES[0].centerY + 451;
        const floor = this.shopFloor;
        if (floor) {
            floor.parent!.setPosition(x, top - h / 2, 0);
            ensureUITransform(floor.parent!, 702, h);
            floor.active = !this.shopOverview && space > h;
            floor.setPosition(0, -h / 2 - 83, 0);
        }
        // Match the existing cutout to the arched window and skirting in room.jpg.
        if (this.shopWall) {
            this.shopWall.setPosition(x, top - h * 0.316, 0);
            ensureUITransform(this.shopWall, 702, h * 0.46);
        }
        if (this.shopPaving) {
            const length = Math.max(space, h) - h * 0.573;
            this.shopPaving.setPosition(x, top - h * 0.573 - length / 2, 0);
            ensureUITransform(this.shopPaving, 702, length);
        }
    }

    private bindShopSlot(id: string, place: (slot: ShopSlot) => void): void {
        this.shopBindings.set(id, place);
        place(this.shopSlots[id]);
    }
    private goalDetail: Label | null = null;
    private goalTitle: Label | null = null;
    private goalArt: Node | null = null;
    private goalKey = '';
    private goalPrice: Label;
    private goalShortfall: Label;
    private goalFish: Node;
    private goalBadge: Node;
    private buildMarkers = new Map<FurnitureDef, {
        crate: Node; price: Label; opacity: UIOpacity; visibility: number; occluded: boolean;
    }>();

    private get openingHeight(): number {
        return this.safeHalf * 2 - this.headerHeight - this.dockHeight - this.playHeight - this.guideHeight;
    }

    private get openingZoom(): number { return MANOR_VIEW_WIDTH / 702; }
    private get openingTop(): number { return this.safeHalf - this.headerHeight; }

    private gardenIcon: Node | null = null;
    private funBadgeNode: Node | null = null;
    private funBadgeLabel: Label | null = null;
    private decorIcon: Node | null = null;
    private decorBadgeNode: Node | null = null;
    private decorBadgeLabel: Label | null = null;
    private polaroidLayer: Node | null = null;

    private activeZone: ManorZoneId = 'shop';
    private decorEditMode = false;
    private isConstructing = false;
    private editBanner: Node | null = null;
    private editTools: Node;
    private editTitle: Label;
    private editInstruction: Label;
    private editSample: Node;
    private editSampleTexture = '';
    private setPlayEmphasis: (editing: boolean) => void;
    private editHint: Label;
    private editDetail: Label;
    private editUndo: UIOpacity;
    private editStyle: UIOpacity;
    private editTarget: FurnitureDef | null = null;
    private editOutline: Node | null = null;
    private shopEdits = new ShopEdits();
    private preview: ShopStylePreview | null = null;
    private shopPress: {
        f: FurnitureDef; node: Node; pointer: number; start: Vec2; origin: Vec3;
        elapsed: number; held: boolean; moved: boolean;
    } | null = null;
    private resetPiece: UIOpacity;
    private bottomHud: Node;
    private row2Group: Node | null = null;
    private goalCard: Node | null = null;
    private goalReady = false;
    private fitRoomEdges?: () => void;

    private isPanning = false;
    private panMoved = false;
    private mapZoom = 1.0;
    // Dynamically adapts to 12-zone (4x3) manor dimensions so full panoramic overview fits cleanly!
    private readonly MIN_ZOOM = Math.max(0.18, Math.min(690 / MANOR_WIDTH, 760 / MANOR_HEIGHT));
    private readonly MAX_ZOOM = 1.3;
    private activeTouches: Map<number, Vec2> = new Map();
    private pinchStartDist = 0;
    private pinchStartZoom = 1.0;
    private zoomToggleLabel: Label | null = null;
    private catAgents: CatAgent[] = [];
    private homeNotice: Node | null = null;
    private depths: { node: Node; base: number; cat?: CatAgent; piece?: FurnitureDef }[] = [];
    private bases = new Map<string, number>();

    // Scenery roots (including lazy mounts) and cats are siblings. Hints live
    // above this layer so an occluded body never buries a wish or its tap target.
    private sortWorld(): void {
        for (const entry of this.depths) {
            const f = entry.piece;
            if (f?.zone === 'shop' && f.id !== 'furn_rug' && f.id !== 'furn_lamp') {
                const slot = this.shopSlots[f.id];
                entry.base = slot.y - slot.h / 2 + 4;
                this.bases.set(f.id, entry.base);
            }
        }
        for (const entry of this.depths) {
            const cat = entry.cat;
            if (!cat) continue;
            const shop = cat.def.zone === 'shop';
            const seat = cat.def.id === 'cat_calico' ? 'furn_cat_tree' :
                cat.def.id === 'cat_blue' ? 'furn_shelf' : cat.occupiedFurnId;
            const base = seat && this.bases.get(seat);
            const feet = cat.node.position.y - (shop
                ? cat.node.getComponent(UITransform)!.height * cat.node.scale.y / 2
                : cat.node.scale ? 54 * cat.node.scale.y : PAWS);
            entry.base = base == null ? feet : Math.min(feet, base - 1);
        }
        this.depths.sort((a, b) => b.base - a.base);
        this.depths.forEach(({ node }, index) => {
            if (node.getSiblingIndex() !== index) node.setSiblingIndex(index);
        });
    }

    public get location(): HomeLocation {
        return { zone: this.activeZone, overview: this.mapZoom <= 0.48 };
    }

    public get canShowReturn(): boolean {
        return !this.modalLayer.children.length && !this.decorEditMode && !this.isConstructing
            && !this.polaroidLayer && !this.quickPopoverNode?.isValid && !this.shopPress
            && !this.activeTouches.size && !this.cameraMove && !this.preview && this.welcomeTime <= 0;
    }

    public refreshDay(): void {
        if (this.visitDay !== getTodayDateKey()) this.refreshVisit();
    }

    public refreshVisit(): void {
        const today = getTodayDateKey();
        const changed = today !== this.visitDay;
        this.visitDay = today;
        this.refreshCurrency();
        this.syncGoalCard();
        const frame = this.modalFrame;
        if (changed && frame && !frame.closing && frame.key.startsWith('活动中心|')) {
            this.openActivityHubModal(this.activityTab);
        }
    }

    public get guidePage(): Node | undefined {
        if (this.isConstructing || this.polaroidLayer || this.activeTouches.size ||
            this.shopPress || this.cameraMove || this.quickPopoverNode?.isValid) return;
        const layers = this.modalLayer.children;
        if (layers.length) {
            const top = layers[layers.length - 1];
            if (this.preview) {
                const original = SaveManager.instance.data.furnitureStyleIndex[this.preview.piece.id] || 0;
                return original !== this.preview.index ? top : undefined;
            }
            const frame = this.modalFrame;
            return frame && !frame.closing && frame.mask === top ? frame.body : undefined;
        }
        if (this.shopOverview || this.homeNotice?.isValid) return;
        if (this.decorEditMode) return this.editBanner ?? undefined;
        return this.goalReady && this.goalCard?.active ? this.goalCard : this.bottomHud;
    }

    constructor(parent: Node, cbs: HomeCallbacks, location?: HomeLocation,
        private readonly rugDraft = { style: 0 }) {
        this.cbs = cbs;
        this.root = createUINode('ShopHomeView', parent);
        ensureUITransform(this.root, 720, 1280);

        onLayout(this.root, m => {
            const t = Math.min(1, m.spare / 140);
            this.safeHalf = 640 + Math.min(170, m.spare);
            this.headerHeight = 190 + 36 * t;
            this.dockHeight = 130 + 41 * t;
            this.playHeight = 135 + 38 * t;
            this.guideHeight = 112 + 23 * t;
            this.layoutFurnishedShop();
        });
        this.mapViewport = createUINode('MapViewport', this.root);
        onLayout(this.mapViewport, m => ensureUITransform(this.mapViewport, m.fullW, m.fullH));
        // Short screens have extra space at the sides. Keep the paper and touch
        // surface full width, but clip adjacent rooms to the actual playfield.
        createSpriteNode(this.mapViewport, HOME_ART + 'plaster', 720, 1280);
        const artWindow = createUINode('ManorWindow', this.mapViewport);
        onLayout(artWindow, m => ensureUITransform(artWindow, MANOR_VIEW_WIDTH, m.fullH));
        artWindow.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;

        this.mapWorld = createUINode('MapWorld', artWindow);
        ensureUITransform(this.mapWorld, MANOR_WIDTH, MANOR_HEIGHT);

        // Subtle dark cocoa architectural border around the entire 12-zone manor blueprint
        const borderFrame = createUINode('ManorBorder', this.mapWorld);
        drawRoundedPanel(borderFrame, MANOR_WIDTH + 16, MANOR_HEIGHT + 16, 24, COLORS.wood, COLORS.outline, 8, false);

        // The manor sheet sits behind the individual rooms. Load it on the first pan or zoom.
        this.roomLayer = createUINode('RoomArt', this.mapWorld);
        this.mapFinishLayer = createUINode('MapFinishLayer', this.mapWorld);
        this.mapWallDecorLayer = createUINode('MapWallDecorLayer', this.mapWorld);
        this.mapDecorLayer = createUINode('MapDecorLayer', this.mapWorld);
        this.mapCatLayer = createUINode('MapCatLayer', this.mapWorld);
        this.mapMistLayer = createUINode('MapMistLayer', this.mapWorld);
        this.mapFxLayer = createUINode('MapFxLayer', this.mapWorld);

        this.buildRoomEdges(artWindow);
        const overlayNode = createUINode('ThemeOverlay', this.mapViewport);
        this.themeOverlayGfx = overlayNode.addComponent(Graphics);
        onLayout(overlayNode, () => this.applyActiveRoomTheme());

        this.fxLayer = createUINode('FxLayer', this.root);
        this.hudLayer = createUINode('HudLayer', this.root);
        this.modalLayer = createUINode('ModalLayer', this.root);

        this.bindMapPan();
        this.renderManorWorld();
        this.buildHUD();
        this.focusZone(location?.zone ?? 'shop', false);
        if (location?.overview) this.setMapZoom(this.MIN_ZOOM, false, 0, 0);
        onLayout(this.mapViewport, () => {
            if (this.mapZoom === this.MIN_ZOOM) this.setMapZoom(this.MIN_ZOOM, false, 0, 0);
            else if (this.mapZoom > 0.72) this.focusZone(this.activeZone, false);
            this.refreshRooms(true);
        });
    }

    public offerFirstRug(): void {
        if (!SaveManager.instance.needsFirstRug) return;
        this.openRugPicker(FURNITURE_LIST.find(f => f.id === 'furn_rug')!);
    }

    // Keep the entrance clear of the movable furniture, including old layouts.
    private arrivalSpot(zone: 'library' | 'music_room' | 'art_studio' | 'cinema' | 'observatory'): { x: number; y: number } {
        const owned = SaveManager.instance.data.ownedFurniture;
        const pieces = FURNITURE_LIST.filter(f => f.zone === zone && f.draggable && owned.includes(f.id));
        const spots = zone === 'observatory'
            ? [{ x: 1080, y: 802 }, { x: 869, y: 766 }, { x: 1288, y: 786 }, { x: 1080, y: 602 }, { x: 1070, y: 886 }]
            : zone === 'cinema'
            ? [{ x: 149, y: 628 }, { x: 580, y: 588 }, { x: 338, y: 578 }, { x: 563, y: 810 }, { x: 145, y: 808 }]
            : zone === 'art_studio'
            ? [{ x: -308, y: 618 }, { x: -155, y: 602 }, { x: -390, y: 568 }, { x: -574, y: 595 }, { x: -320, y: 812 }]
            : zone === 'music_room'
            ? [{ x: -1300, y: 605 }, { x: -1005, y: 570 }, { x: -863, y: 835 }, { x: -1100, y: 630 }, { x: -1290, y: 820 }]
            : [{ x: 1280, y: -290 }, { x: 865, y: -285 }, { x: 1080, y: -255 },
            { x: 1220, y: -355 }, { x: 930, y: -355 }];
        return spots.find(p => pieces.every(f => {
            const pos = this.getSafeFurnPos(f);
            return Math.abs(pos.x - p.x) > f.width * f.scale / 2 + 55 ||
                Math.abs(pos.y - p.y) > f.height * f.scale / 2 + 55;
        })) || spots[0];
    }

    public welcomeCat(catId: string, rug?: FurnitureDef): void {
        const agent = this.catAgents.find(a => a.def.id === catId);
        if (!agent) return;
        const zone = MANOR_ZONES.find(z => z.id === agent.def.zone && this.isZoneUnlocked(z.id))
            || MANOR_ZONES.find(z => z.id !== 'shop' && this.isZoneUnlocked(z.id)) || MANOR_ZONES[0];
        this.focusZone(zone.id, false);
        // Queue room art, furniture and the visitor's poses before the crossfade checks viewReady.
        this.refreshRooms(true);
        if (agent.def.zone !== 'shop') agent.setNearCamera(true);
        this.welcomeTime = 2.5;
        // Wait for the incoming room to be visible before starting the one-shot greeting.
        this.pendingWelcome = () => {
            if (agent.def.zone === 'shop') agent.reactToPet();
            else {
                const pos = rug ? this.getSafeFurnPos(rug)
                    : zone.id === 'shop' ? this.shopGuestSpot()
                    : zone.id === 'library' || zone.id === 'music_room' || zone.id === 'art_studio' ||
                        zone.id === 'cinema' || zone.id === 'observatory' ? this.arrivalSpot(zone.id)
                    : { x: zone.centerX, y: zone.centerY - 224 };
                agent.welcome(pos.x, pos.y + (rug ? 30 : 0), !!rug);
            }
            this.sortWorld();
            this.updateBuildMarkers(0, true);
            AudioManager.instance.playSfx('cat_chirp', 0.72);
            this.showArrivalRibbon(agent.def, zone.id === agent.def.zone ? undefined : zone.name);
        };
        if (this.root.activeInHierarchy) this.presentWelcome();
    }

    public presentWelcome(): void {
        const greet = this.pendingWelcome;
        this.pendingWelcome = undefined;
        greet?.();
    }

    // With only the opening shop unlocked, keep the guest beside the resident pair.
    private shopGuestSpot(): { x: number; y: number } {
        const rug = this.shopSlots.furn_rug;
        const data = SaveManager.instance.data;
        const spots = [237, -237, 151, -151].map(dx => ({ x: MANOR_ZONES[0].centerX + dx, y: rug.y + 48 }));
        const busy = [...data.unlockedCats, ...data.ownedFurniture, 'yarn']
            .filter(id => id !== 'furn_rug').map(id => this.shopSlots[id]).filter(Boolean);
        const space = (p: typeof spots[number]) => Math.min(...busy.map(s =>
            Math.hypot(Math.max(0, Math.abs(s.x - p.x) - s.w / 2), Math.max(0, Math.abs(s.y - p.y) - s.h / 2))));
        return spots.sort((a, b) => space(b) - space(a))[0];
    }

    public destroy(): void {
        this.catAgents = [];
        if (this.root && this.root.isValid) {
            this.root.destroy();
        }
    }

    private syncOverview(): void {
        const overview = this.shopOverview;
        this.mapFxLayer.active = !overview;
        this.mapMistLayer.active = !overview;
        this.catAgents.forEach(agent => agent.showHints(!overview && !this.decorEditMode));
        if (this.overviewLayer) this.overviewLayer.active = overview;
        if (!overview || this.overviewLayer) return;

        // Keep touch targets in world space. Size captions in design units at full overview.
        const layer = this.overviewLayer = createUINode('Overview', this.mapWorld);
        const count = SaveManager.instance.data.ownedFurniture.length;
        const next = MANOR_ZONES.find(zone => zone.unlockFurnitureCount > count);
        const scale = 1 / this.MIN_ZOOM;
        const width = MANOR_WIDTH * this.MIN_ZOOM;
        const height = MANOR_HEIGHT * this.MIN_ZOOM;
        const sheet = createUINode('ManorSheet', layer);
        sheet.setScale(scale, scale, 1);
        this.overviewCaptions(sheet, height, count, next);

        // Thin wood rails separate the rooms without covering the cats or the furniture.
        const rails = createUINode('RoomRails', sheet).addComponent(Graphics);
        const beam = (x: number, y: number, w: number, h: number) => {
            rails.fillColor = COLORS.binding;
            rails.roundRect(x - w / 2, y - h / 2, w, h, 3);
            rails.fill();
            rails.fillColor = COLORS.wood;
            rails.roundRect(x - w / 2 + 1.5, y - h / 2 + 1.5, w - 3, h - 3, 2);
            rails.fill();
        };
        for (let i = 0; i <= 4; i++) beam((i - 2) * width / 4, 0, i === 0 || i === 4 ? 12 : 8, height + 9);
        for (let i = 0; i <= 3; i++) {
            const y = (i - 1.5) * height / 3;
            beam(0, y, width + 12, 12);
            createSpriteNode(sheet, HOME_ART + 'boards', width + 8, 9, 0, y);
            for (const side of [-1, 1]) createSpriteNode(sheet, 'textures/a2/screw', 12, 12, side * width / 2, y);
        }

        for (const zone of MANOR_ZONES) {
            const tile = createUINode(zone.id, layer);
            tile.setPosition(zone.centerX, zone.centerY, 0);
            ensureUITransform(tile, 716, 916);
            const art = createUINode('RoomCaption', tile);
            art.setScale(scale, scale, 1);
            const gap = zone.unlockFurnitureCount - count;
            const upcoming = zone === next;
            if (gap > 0) {
                drawRoundedPanel(art, 164, 209, 3, new Color(255, 244, 225, upcoming ? 67 : 126), null, 0, false);
                const need = createUINode('FurnitureNeeded', art);
                need.setPosition(0, -73, 0);
                drawRoundedPanel(need, 134, 43, 19, upcoming ? new Color(255, 223, 138) : new Color(255, 249, 231, 218),
                    upcoming ? COLORS.woodDark : null, 2, false);
                createSpriteNode(need, 'textures/a2/lock', 29, 32, -45, 1);
                createLabel(need, fmt`差 ${gap} 件`, 23, upcoming ? COLORS.cranberry : COLORS.textMuted, 16, 0, true, 92);
            }
            const tag = createSpriteNode(art, HOME_ART + 'pill', 154, 55, 0, 73);
            createLabel(tag, zone.name, 26, gap > 0 && !upcoming ? COLORS.textMuted : COLORS.textDark, 0, 0, true, 126);
            tile.on(Node.EventType.TOUCH_END, () => {
                if (this.panMoved || this.isConstructing || this.mapZoom > 0.48) return;
                AudioManager.instance.playSfx('sfx_btn');
                this.focusZone(zone.id);
            });
        }
        const focus = this.overviewFocus = createUINode('SelectedZone', layer);
        focus.setScale(scale, scale, 1);
        const rim = drawRoundedPanel(focus, 161, 207, 11, new Color(255, 247, 209, 8), COLORS.leafInk, 6, false);
        rim.strokeColor = COLORS.cream;
        rim.lineWidth = 2;
        rim.roundRect(-76, -99, 152, 198, 7);
        rim.stroke();
        const here = createUINode('CurrentRoom', focus);
        here.setPosition(0, 73, 0);
        drawRoundedPanel(here, 148, 45, 21, COLORS.leafInk, COLORS.cream, 2, false);
        createSpriteNode(here, 'textures/ui/cat_paw_overlay', 30, 30, -53, 1);
        this.overviewName = createLabel(here, '', 25, COLORS.cream, 15, 0, true, 104);
        this.overviewName.enableWrapText = false;
        this.updateZoneTabVisuals();
    }

    private overviewCaptions(sheet: Node, height: number, count: number, next?: typeof MANOR_ZONES[number]): void {
        const unlocked = SaveManager.instance.getUnlockedZoneCount();
        const heading = createUINode('MapTitle', sheet);
        createSpriteNode(heading, HOME_ART + 'map', 61, 47, -293, 0);
        createLabel(heading, '庄园全景', 36, COLORS.textDark, -178, 0, true, 160);
        const total = createLabel(heading, fmt`已开放 ${unlocked} / ${MANOR_ZONES.length} 区`, 27, COLORS.leafInk, 191, 0, true, 266);
        total.horizontalAlign = Label.HorizontalAlign.RIGHT;

        const hint = createUINode('MapHint', sheet);
        const paper = createSpriteNode(hint, HOME_ART + 'mission', 654, 92);
        const icon = createSpriteNode(hint, next?.icon || HOME_ART + 'cat', 56, 56, -249, 0);
        const message = next ? fmt`再添 ${next.unlockFurnitureCount - count} 件家具，开放${next.name}` : '所有房间已开放';
        const goal = createLabel(hint, message, 28, COLORS.textDark, 30, 0, true, 478);
        const help = createLabel(hint, '轻点房间查看近景', 23, COLORS.textMuted, 30, -20, false, 450);
        onLayout(sheet, () => {
            const space = this.mapHalfHeight - height / 2;
            const offset = height / 2 + space / 2;
            heading.setPosition(0, offset, 0);
            hint.setPosition(0, -offset, 0);
            const tall = space >= 123;
            ensureUITransform(paper, 654, tall ? 108 : 68);
            icon.setScale(tall ? 1 : 0.76, tall ? 1 : 0.76, 1);
            goal.node.setPosition(30, tall ? 17 : 0, 0);
            goal.string = tr(tall || next ? message : '轻点房间查看近景');
            help.node.active = tall;
        });
    }

    private refreshRooms(force = false): void {
        const { x, y } = this.mapWorld.position;
        const scale = this.mapWorld.scale.x;
        if (!force && x === this.lastMapX && y === this.lastMapY && scale === this.lastScale) return;
        this.lastMapX = x;
        this.lastMapY = y;
        this.lastScale = scale;
        const overview = scale <= 0.48;
        if (this.shopOverview !== overview || force) {
            if (this.shopOverview !== overview) AudioManager.instance.clearEffects('view');
            this.shopOverview = overview;
            this.layoutFurnishedShop();
            if (!this.decorEditMode) this.shopMotion?.update(0, this.shopSlots);
            if (!this.decorEditMode) this.sortWorld();
            this.syncOverview();
        }
        const width = MANOR_VIEW_WIDTH;
        const { height } = this.mapViewport.getComponent(UITransform)!;
        const center = this.polaroidLayer ? 0 : this.mapCenterY;
        const half = this.polaroidLayer ? height / 2 : this.mapHalfHeight;
        const nearby = (cx: number, cy: number) =>
            Math.abs(x + cx * scale) <= width / 2 + 352 * scale &&
            Math.abs(y + cy * scale - center) <= half + 452 * scale;
        const shop = MANOR_ZONES[0];
        if (!this.panoramaArt && (width > 703 * scale || Math.abs(x + shop.centerX * scale) > 1
            || Math.abs(y + (shop.centerY + 451) * scale - this.openingTop) > 1)) {
            this.panoramaArt = createSpriteNode(this.mapWorld, 'textures/shop/bg_manor_v7', MANOR_WIDTH, MANOR_HEIGHT);
            this.panoramaArt.setSiblingIndex(1);
        }
        for (const zone of MANOR_ZONES) {
            const visible = nearby(zone.centerX, zone.centerY);
            const mist = this.mists.get(zone.id);
            if (mist) mist.active = visible && !overview;
            else if (visible && !overview && !this.isZoneUnlocked(zone.id)) {
                this.mists.set(zone.id, this.createMist(zone));
            }
            const art = ROOM_ART[zone.id];
            if (!art) continue;
            const room = this.rooms.get(zone.id);
            if (room) room.active = visible;
            else if (visible) {
                const opening = zone.id === 'shop';
                const background = createSpriteNode(this.roomLayer, opening ? HOME_ART + 'room' : art.texture,
                    702, 902, zone.centerX, zone.centerY);
                this.rooms.set(zone.id, background);
                if (opening) {
                    this.shopFloor = createSpriteNode(background, HOME_ART + 'boards', 702, 168);
                    this.fitShopFloor();
                }
            }
        }
        // Allow for tall lamps, steam, swinging furniture and wishes crossing a room edge.
        const pad = 252 * scale;
        this.nearCamera = (cx, cy) => Math.abs(x + cx * scale) <= width / 2 + pad
            && Math.abs(y + cy * scale - center) <= half + pad;
        this.refreshScenery();
        for (const agent of this.catAgents) this.refreshVisitor(agent);
        this.fitRoomEdges?.();
    }

    private refreshScenery(): void {
        for (const item of this.scenery) {
            const { x, y } = item;
            const show = !(item.marker && this.shopOverview) && this.nearCamera(x, y);
            item.root.active = show;
            if (show && item.mount) {
                item.mount();
                item.mount = undefined;
            }
        }
    }

    private refreshVisitor(agent: CatAgent): void {
        if (agent.def.zone === 'shop') return;
        const { x, y } = agent.node.position;
        agent.setNearCamera(this.nearCamera(x, y));
    }

    // Rendering uses an extra 252-unit preload margin. Sound should follow
    // the visible room and the actual cat, including moved furniture and guests.
    private motionSound(node: Node, sound: string): void {
        if (!node.activeInHierarchy || this.shopOverview || this.decorEditMode || this.isConstructing) return;
        const scale = this.mapWorld.scale.x;
        const pos = this.mapWorld.position;
        const x = pos.x + node.position.x * scale;
        const y = pos.y + node.position.y * scale - this.mapCenterY;
        const bottom = -this.mapHalfHeight + (this.goalCard?.active ? this.guideHeight : 0);
        if (scale <= 0.72 || Math.abs(x) > 360 || y > this.mapHalfHeight || y < bottom) return;
        const room = MANOR_ZONES.find(z => z.id === this.activeZone);
        if (!room || Math.abs(node.position.x - room.centerX) > 360 ||
            Math.abs(node.position.y - room.centerY) > 460) return;
        AudioManager.instance.manor.motion(sound);
    }

    public update(dt: number, covered = false): void {
        if (this.welcomeTime > 0 && !covered) this.welcomeTime -= dt;
        const move = this.cameraMove;
        if (move && (!move.pending || (move.wait -= dt) <= 0)) {
            this.cameraMove = null;
            move.start();
        }
        this.refreshRooms();
        const nearby = this.mapWorld.scale.x > 0.72 && !this.shopOverview && this.isZoneUnlocked(this.activeZone);
        const quiet = covered || this.modalLayer.children.length > 0 || this.decorEditMode || this.isConstructing
            || !!this.cameraMove || this.activeTouches.size > 0 || !!this.shopPress || !!this.polaroidLayer;
        AudioManager.instance.updateManor(dt, nearby ? this.activeZone : null, quiet);
        this.ambience?.update(dt, this.activeZone, nearby ? this.rooms.get(this.activeZone) : undefined, quiet);
        const press = this.shopPress;
        if (press && !this.decorEditMode && !this.shopOverview) {
            press.elapsed += Math.min(dt, 0.1);
            if (!press.held && press.elapsed >= 0.45) {
                press.held = true;
                this.isPanning = false;
                this.stopCamera();
                this.mapZoom = this.mapWorld.scale.x;
                this.selectShopPiece(press.f, press.node);
                this.mapCatLayer.active = false;
                this.catAgents?.forEach(a => a.node.active = false);
                AudioManager.instance.playSfx('sfx_btn');
                this.showQuickDock(press.f, true);
            }
            if (press.held) return;
        }
        if (this.modalLayer.children.length > 0 || this.shopOverview || this.decorEditMode) return;
        let carouselTilt = 0;
        let previousWish: Node | null = null;
        for (const agent of this.catAgents) {
            agent.update(dt);
            if (agent.occupiedFurnId === 'furn_carousel_bed') carouselTilt = agent.carouselTilt;
            this.refreshVisitor(agent);
            if (agent.activeWish && agent.def.zone !== 'shop') {
                const zoom = this.mapWorld.scale.x;
                previousWish = agent.layoutVisitorWish(-this.mapWorld.position.x / zoom, 360 / zoom, previousWish);
            }
        }
        if (this.carouselArt?.isValid) this.carouselArt.angle = carouselTilt;
        if (this.shopMotion && this.rooms.get('shop')?.active) {
            this.shopMotion.update(dt, this.shopSlots);
        }
        if (this.catAgents.length) {
            this.sortWorld();
            this.updateBuildMarkers(dt);
        }
    }

    private updateBuildMarkers(dt: number, firstFrame = false): void {
        for (const marker of this.buildMarkers.values()) {
            const { crate, opacity } = marker;
            if (!crate.activeInHierarchy) continue;
            // Leave a little more clearance on exit so a breathing cat won't flicker the price.
            const margin = marker.occluded ? 16 : 6;
            marker.occluded = false;
            for (const cat of this.catAgents) {
                if (cat.overlapsBuildMarker(crate.position, margin)) {
                    marker.occluded = true;
                    break;
                }
            }
            // Reverse from the current value if another cat arrives during recovery.
            // The incoming room has no previous visible price to fade out.
            const step = firstFrame ? 0.3 : Math.min(dt, 0.1);
            const t = marker.occluded ? Math.max(0, marker.visibility - step / 0.18)
                : Math.min(1, marker.visibility + step / 0.3);
            if (t !== marker.visibility) {
                marker.visibility = t;
                opacity.opacity = Math.round(255 * t * t * (3 - 2 * t));
            }
            // Transparent UI still takes touches in Creator. Preserve a gesture already in progress.
            if (!this.activeTouches.size) {
                if (t < 0.5) crate.pauseSystemEvents(false);
                else crate.resumeSystemEvents(false);
            }
        }
    }

    private isZoneUnlocked(zoneId: ManorZoneId): boolean {
        const z = MANOR_ZONES.find(x => x.id === zoneId);
        if (!z) return true;
        return SaveManager.instance.data.ownedFurniture.length >= z.unlockFurnitureCount;
    }

    private clampMapPos(x: number, y: number, zoom: number = this.mapZoom): Vec2 {
        const scaledW = MANOR_WIDTH * zoom;
        const scaledH = MANOR_HEIGHT * zoom;
        // Horizontal clamp: center when zoomed all the way out to fit width
        const maxX = Math.max(0, (scaledW - MANOR_VIEW_WIDTH) / 2);
        const centerOffsetY = this.mapCenterY;
        const maxY = Math.max(0, scaledH / 2 - this.mapHalfHeight + 120 * zoom);
        const cx = Math.max(-maxX, Math.min(maxX, x));
        const cy = scaledH <= this.mapHalfHeight * 2
            ? centerOffsetY
            : Math.max(centerOffsetY - maxY, Math.min(centerOffsetY + maxY, y));
        return new Vec2(cx, cy);
    }

    // Request only the destination artwork, without mounting offscreen controls or cat animations.
    private moveWhenReady(zone: ManorZoneId | 'overview', start: () => void): void {
        const move = { start, wait: 0.16, pending: 0 };
        const warm = (path: string) => {
            move.pending++;
            AssetManager.loadSpriteFrame(path, () => move.pending--);
        };
        if (!this.panoramaArt && zone !== 'shop') warm('textures/shop/bg_manor_v7');
        for (const room of MANOR_ZONES) {
            if (zone !== 'overview' && zone !== room.id) continue;
            const art = ROOM_ART[room.id];
            if (art && !this.rooms.has(room.id)) warm(room.id === 'shop' ? HOME_ART + 'room' : art.texture);
        }
        const save = SaveManager.instance.data;
        for (const f of FURNITURE_LIST) {
            if (f.zone === 'shop' || (zone !== 'overview' && zone !== f.zone)) continue;
            if (save.ownedFurniture.includes(f.id)) warm((f.styles[save.furnitureStyleIndex[f.id]] || f.styles[0]).texture);
        }
        if (move.pending) this.cameraMove = move;
        else start();
    }

    private stopCamera(): void {
        this.cameraMove = null;
        Tween.stopAllByTarget(this.mapWorld);
    }

    public setMapZoom(targetZoom: number, animate = true, focusWorldX?: number, focusWorldY?: number): void {
        const clamped = Math.max(this.MIN_ZOOM, Math.min(this.MAX_ZOOM, targetZoom));
        this.clearQuickPopover();
        const oldZoom = this.mapWorld.scale.x;
        this.mapZoom = clamped;

        let targetX: number;
        let targetY: number;
        if (focusWorldX !== undefined && focusWorldY !== undefined) {
            targetX = -focusWorldX * clamped;
            targetY = -focusWorldY * clamped + this.mapCenterY;
        } else {
            // Preserve current screen center world point while zooming
            const curWorldX = -this.mapWorld.position.x / Math.max(0.01, oldZoom);
            const curWorldY = -(this.mapWorld.position.y - this.mapCenterY) / Math.max(0.01, oldZoom);
            targetX = -curWorldX * clamped;
            targetY = -curWorldY * clamped + this.mapCenterY;
        }
        const pos = this.clampMapPos(targetX, targetY, clamped);

        this.stopCamera();
        if (animate) {
            const start = () => tween(this.mapWorld)
                .to(0.28, {
                    scale: new Vec3(clamped, clamped, 1),
                    position: new Vec3(pos.x, pos.y, 0),
                }, { easing: 'quadOut' })
                .start();
            if (clamped === this.MIN_ZOOM) this.moveWhenReady('overview', start);
            else start();
        } else {
            this.mapWorld.setScale(clamped, clamped, 1);
            this.mapWorld.setPosition(pos.x, pos.y, 0);
        }
        this.updateZoomLabel();
    }

    private updateZoomLabel(): void {
        this.syncGoalCard();
        if (!this.zoomToggleLabel) return;
        this.zoomToggleLabel.string = tr(this.mapZoom <= 0.48 ? '近景' : '全景');
    }

    // Keep low furniture and arriving residents above the goal card on shorter screens.
    private arrivalOffset(zoom: number): number {
        // The tent hem is 383 units below the terrace centre.
        const depth = this.activeZone === 'terrace' ? 410 : this.activeZone === 'music_room' ? 390 : 374;
        return this.mapCenterY + Math.max(0, depth * zoom + this.guideHeight - this.mapHalfHeight);
    }

    public focusZone(zoneId: ManorZoneId, animate = true): void {
        this.clearQuickPopover();
        if (this.activeZone !== zoneId) AudioManager.instance.clearEffects('view');
        this.activeZone = zoneId;
        const z = MANOR_ZONES.find(x => x.id === zoneId);
        if (!z) return;
        // If user clicks a zone tab while in panoramic overview, smoothly zoom back in to 1.0x!
        const opening = zoneId === 'shop';
        const nextZoom = opening ? this.openingZoom : Math.min(this.MAX_ZOOM,
            Math.max(this.openingZoom, this.mapHalfHeight * 2 / 902));
        this.mapZoom = nextZoom;
        const offset = opening ? this.openingTop - 451 * nextZoom
            : (zoneId === 'bakery' || zoneId === 'cafe' || zoneId === 'terrace' || zoneId === 'onsen'
                || zoneId === 'playground' || zoneId === 'flower_shop' || zoneId === 'library' || zoneId === 'music_room'
                || zoneId === 'art_studio' || zoneId === 'cinema' || zoneId === 'observatory') && !this.decorEditMode && this.nextPiece(zoneId)
                ? this.arrivalOffset(nextZoom) : this.mapCenterY;
        const target = this.clampMapPos(-z.centerX * nextZoom, -z.centerY * nextZoom + offset, nextZoom);
        this.stopCamera();
        if (animate) {
            this.moveWhenReady(zoneId, () => tween(this.mapWorld)
                .to(0.38, {
                    scale: new Vec3(nextZoom, nextZoom, 1),
                    position: new Vec3(target.x, target.y, 0),
                }, { easing: 'quadOut' })
                .start());
        } else {
            this.mapWorld.setScale(nextZoom, nextZoom, 1);
            this.mapWorld.setPosition(target.x, target.y, 0);
        }
        this.updateZoomLabel();
        this.updateZoneTabVisuals();
    }

    private focusPointInWorld(worldX: number, worldY: number): void {
        const nextZoom = Math.max(0.95, this.mapZoom);
        this.mapZoom = nextZoom;
        const target = this.clampMapPos(-worldX * nextZoom, -worldY * nextZoom - 10, nextZoom);
        this.stopCamera();
        tween(this.mapWorld)
            .to(0.35, {
                scale: new Vec3(nextZoom, nextZoom, 1),
                position: new Vec3(target.x, target.y, 0),
            }, { easing: 'quadOut' })
            .start();
        this.updateZoomLabel();
    }

    private applyActiveRoomTheme(): void {
        const themeId = SaveManager.instance.data.activeThemeId;
        const theme = ROOM_THEMES.find(t => t.id === themeId) || ROOM_THEMES[0];
        this.themeOverlayGfx.clear();
        if (theme.overlayAlpha > 0) {
            const col = new Color();
            Color.fromHEX(col, theme.overlayHex);
            col.a = theme.overlayAlpha;
            this.themeOverlayGfx.fillColor = col;
            const { width, height } = this.mapViewport.getComponent(UITransform)!;
            this.themeOverlayGfx.rect(-width / 2, -height / 2, width, height);
            this.themeOverlayGfx.fill();
        }
        if (typeof document !== 'undefined' && document.body) {
            document.body.style.backgroundColor = theme.bgHex;
        }
    }

    public stopPendingReactions(): void {
        // Only the delayed move-in and room-opening notices target this root.
        // The outgoing room stays visible during the crossfade.
        AudioManager.instance.manor.leave();
        Tween.stopAllByTarget(this.root);
    }

    public cancelGesture(): void {
        this.cancelRoomDrag?.();
        this.abortShopPress();
        this.activeTouches.clear();
        this.pinchStartDist = 0;
        this.isPanning = false;
        this.panMoved = true;
    }

    private bindMapPan(): void {
        // 1. Touch panning + Mobile 2-finger pinch-to-zoom
        this.mapViewport.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
            if (this.modalLayer.children.length > 0 || this.isConstructing) return;
            this.activeTouches.set(e.getID(), e.getUILocation());
            if (this.activeTouches.size === 2 && !this.decorEditMode) {
                this.abortShopPress();
                const pts = Array.from(this.activeTouches.values());
                this.pinchStartDist = Math.max(10, Vec2.distance(pts[0], pts[1]));
                this.clearQuickPopover();
                this.pinchStartZoom = this.mapWorld.scale.x;
                this.isPanning = false;
                this.panMoved = true;
                this.stopCamera();
            } else if (this.activeTouches.size === 1) {
                this.clearQuickPopover();
                this.isPanning = true;
                this.panMoved = false;
                this.panStart.set(e.getUILocation());
            }
        });

        this.mapViewport.on(Node.EventType.TOUCH_MOVE, (e: EventTouch) => {
            if (this.modalLayer.children.length > 0 || this.isConstructing) return;
            if (this.activeTouches.has(e.getID())) {
                this.activeTouches.set(e.getID(), e.getUILocation());
            }
            if (this.activeTouches.size >= 2 && this.pinchStartDist > 0) {
                const pts = Array.from(this.activeTouches.values());
                const dist = Vec2.distance(pts[0], pts[1]);
                const nextZoom = Math.max(this.MIN_ZOOM, Math.min(this.MAX_ZOOM,
                    this.pinchStartZoom * (dist / this.pinchStartDist)));
                // Preserve the world point beneath the fingers, even across safe area offsets.
                const midpoint = new Vec3((pts[0].x + pts[1].x) / 2, (pts[0].y + pts[1].y) / 2);
                this.mapViewport.getComponent(UITransform)!.convertToNodeSpaceAR(midpoint, midpoint);
                const ratio = nextZoom / this.mapWorld.scale.x;
                const pos = this.mapWorld.position;
                const next = this.clampMapPos(midpoint.x + (pos.x - midpoint.x) * ratio,
                    midpoint.y + (pos.y - midpoint.y) * ratio, nextZoom);
                this.mapWorld.setPosition(next.x, next.y, 0);
                this.mapWorld.setScale(nextZoom, nextZoom, 1);
                this.mapZoom = nextZoom;
                this.updateZoomLabel();
                return;
            }
            if (!this.isPanning || this.decorEditMode || !this.activeTouches.has(e.getID())) return;
            if (!this.panMoved) {
                if (Vec2.distance(this.panStart, e.getUILocation()) < gestureDistance(5)) return;
                this.panMoved = true;
                this.clearQuickPopover();
                this.stopCamera();
                this.mapZoom = this.mapWorld.scale.x;
                this.updateZoomLabel();
            }
            const d = e.getUIDelta();
            const next = this.clampMapPos(this.mapWorld.position.x + d.x, this.mapWorld.position.y + d.y);
            this.mapWorld.setPosition(next.x, next.y, 0);
        });

        const endTouch = (e: EventTouch) => {
            if (!this.activeTouches.delete(e.getID())) return;
            if (this.activeTouches.size < 2) {
                this.pinchStartDist = 0;
            }
            if (this.activeTouches.size === 0) {
                this.isPanning = false;
                if (!this.panMoved || this.mapZoom <= 0.48 || this.decorEditMode) return;
                const cx = -this.mapWorld.position.x / Math.max(0.1, this.mapZoom);
                const cy = (this.mapCenterY - this.mapWorld.position.y) / Math.max(0.1, this.mapZoom);
                let best: ManorZoneId = 'shop';
                let bestDist = Infinity;
                for (const z of MANOR_ZONES) {
                    const dist = Math.hypot(cx - z.centerX, cy - z.centerY);
                    if (dist < bestDist) {
                        bestDist = dist;
                        best = z.id;
                    }
                }
                if (this.activeZone !== best) AudioManager.instance.clearEffects('view');
                this.activeZone = best;
                if (bestDist < 200 && Math.abs(this.mapZoom - this.openingZoom) < 0.13) this.focusZone(best);
                this.updateZoneTabVisuals();
            }
        };
        this.mapViewport.on(Node.EventType.TOUCH_END, endTouch);
        this.mapViewport.on(Node.EventType.TOUCH_CANCEL, (e: EventTouch) => {
            if (this.activeTouches.has(e.getID())) this.cancelGesture();
        });

        // 2. Desktop Mouse Wheel smooth zoom!
        this.mapViewport.on(Node.EventType.MOUSE_WHEEL, (e: EventMouse) => {
            if (this.modalLayer.children.length > 0 || this.isConstructing) return;
            if (this.decorEditMode || this.shopPress) return;
            const deltaY = e.getScrollY();
            if (deltaY === 0) return;
            const step = deltaY > 0 ? 0.14 : -0.14;
            this.setMapZoom(this.mapZoom + step, true);
        });
    }

    private clearQuickPopover(): void {
        if (this.quickPopoverNode && this.quickPopoverNode.isValid) {
            this.quickPopoverNode.destroy();
        }
        this.quickPopoverNode = null;
    }

    private renderRoomFinishesAndWallDecors(): void {
        this.shopWall = this.shopPaving = null;
        this.mapFinishLayer.destroyAllChildren();
        this.mapFinishLayer.removeAllChildren();
        this.mapWallDecorLayer.destroyAllChildren();
        this.mapWallDecorLayer.removeAllChildren();
        const save = SaveManager.instance.data;

        // 1. Render per-room Wallpaper & Floor finishes!
        for (const z of MANOR_ZONES) {
            if (!this.isZoneUnlocked(z.id)) continue;
            const wallId = save.roomWallStyle[z.id] || 'default';
            const floorId = save.roomFloorStyle[z.id] || 'default';

            const wDef = ROOM_WALL_STYLES.find(x => x.id === wallId);
            const fDef = ROOM_FLOOR_STYLES.find(x => x.id === floorId);
            const art = ROOM_ART[z.id];
            if (z.id === 'shop') {
                if (wDef && wDef.pattern !== 'none') {
                    this.shopWall = createSpriteNode(this.mapFinishLayer, 'textures/a4/shop_' + wallId, 702, 408);
                }
                if (fDef && fDef.pattern !== 'none') {
                    this.shopPaving = createSpriteNode(this.mapFinishLayer, 'textures/a4/' + floorId, 702, 382);
                    this.shopPaving.addComponent(UIOpacity).opacity = 220;
                }
                this.fitShopFloor();
                continue;
            }
            if (art) {
                const terrace = z.id === 'terrace';
                // The cutouts follow each room's windows and trim. Default finishes are painted into the base.
                if (wDef && wDef.pattern !== 'none') {
                    const [width, height, offsetY] = art.wall;
                    // Keep the glass, bookshelves and curtains above the wainscot clear.
                    const shallow = z.id === 'flower_shop' || z.id === 'library' || z.id === 'music_room' || z.id === 'art_studio' || z.id === 'cinema' || z.id === 'observatory';
                    const panel = shallow ? 'playground' : z.id;
                    const wall = createSpriteNode(this.mapFinishLayer, 'textures/a4/' + panel + '_' + wallId,
                        width, height, z.centerX, z.centerY + offsetY);
                    if (shallow) wall.addComponent(UIOpacity).opacity = 175;
                }
                if (fDef && fDef.pattern !== 'none') {
                    const height = art.floorHeight;
                    const floor = createSpriteNode(this.mapFinishLayer, 'textures/a4/' + floorId,
                        698, height, z.centerX, z.centerY - 451 + height / 2, terrace ? '#D0C2EB' : undefined);
                    floor.addComponent(UIOpacity).opacity = terrace ? 206 : 230;
                }
                continue;
            }
            if (wDef && wDef.pattern !== 'none') {
                const wn = createUINode(`WallFinish_${z.id}`, this.mapFinishLayer);
                wn.setPosition(z.centerX, z.centerY + 205, 0);
                const g = wn.addComponent(Graphics);
                const c1 = new Color();
                const c2 = new Color();
                Color.fromHEX(c1, wDef.primaryHex);
                Color.fromHEX(c2, wDef.secondaryHex);
                c1.a = 105;
                c2.a = 130;
                const rw = 696;
                const rh = 490;
                g.fillColor = c1;
                g.rect(-rw / 2, -rh / 2, rw, rh);
                g.fill();
                g.fillColor = c2;
                if (wDef.pattern === 'stripe') {
                    for (let sx = -rw / 2; sx < rw / 2; sx += 58) {
                        g.rect(sx, -rh / 2, 26, rh);
                        g.fill();
                    }
                } else if (wDef.pattern === 'checker') {
                    for (let sy = -rh / 2; sy < rh / 2; sy += 62) {
                        for (let sx = -rw / 2; sx < rw / 2; sx += 62) {
                            if ((Math.floor(sx / 62) + Math.floor(sy / 62)) % 2 === 0) {
                                g.rect(sx, sy, 62, 62);
                                g.fill();
                            }
                        }
                    }
                } else if (wDef.pattern === 'diamond') {
                    for (let sy = -rh / 2 + 24; sy < rh / 2; sy += 64) {
                        for (let sx = -rw / 2 + 24; sx < rw / 2; sx += 64) {
                            g.circle(sx, sy, 10);
                            g.fill();
                        }
                    }
                }
            }

            if (fDef && fDef.pattern !== 'none') {
                const fn = createUINode(`FloorFinish_${z.id}`, this.mapFinishLayer);
                fn.setPosition(z.centerX, z.centerY - 252, 0);
                const g = fn.addComponent(Graphics);
                const c1 = new Color();
                const c2 = new Color();
                Color.fromHEX(c1, fDef.primaryHex);
                Color.fromHEX(c2, fDef.secondaryHex);
                c1.a = 135;
                c2.a = 155;
                const rw = 696;
                const rh = 398;
                g.fillColor = c1;
                g.rect(-rw / 2, -rh / 2, rw, rh);
                g.fill();
                g.fillColor = c2;
                if (fDef.pattern === 'checker') {
                    for (let sy = -rh / 2; sy < rh / 2; sy += 58) {
                        for (let sx = -rw / 2; sx < rw / 2; sx += 58) {
                            if ((Math.floor(sx / 58) + Math.floor(sy / 58)) % 2 === 0) {
                                g.rect(sx, sy, 58, 58);
                                g.fill();
                            }
                        }
                    }
                } else if (fDef.pattern === 'stripe') {
                    for (let sy = -rh / 2; sy < rh / 2; sy += 42) {
                        g.rect(-rw / 2, sy, rw, 16);
                        g.fill();
                    }
                } else if (fDef.pattern === 'plush') {
                    g.roundRect(-rw / 2 + 18, -rh / 2 + 18, rw - 36, rh - 36, 36);
                    g.fill();
                }
            }
        }

        // 2. Render owned Star Gacha Collectible Wall Hangings with gentle breeze sway!
        for (const wd of WALL_DECORS) {
            if (save.ownedWallDecor.indexOf(wd.id) === -1) continue;
            if (!this.isZoneUnlocked(wd.zone)) continue;
            const n = this.gardenArt(this.mapWallDecorLayer, wd.texture, wd.width, wd.height, wd.x, wd.y);
            tween(n)
                .repeatForever(
                    tween()
                        .to(1.6 + Math.random() * 0.5, { angle: 3.5 }, { easing: 'sineInOut' })
                        .to(1.6 + Math.random() * 0.5, { angle: -3.5 }, { easing: 'sineInOut' })
                )
                .start();
        }
    }

    private getSafeFurnPos(f: FurnitureDef): { x: number; y: number } {
        const saved = SaveManager.instance.data.furniturePos[f.id];
        if (!saved || !Number.isFinite(saved.x) || !Number.isFinite(saved.y)) return { x: f.defaultX, y: f.defaultY };
        const z = MANOR_ZONES.find(x => x.id === f.zone);
        if (!z || Math.abs(saved.x - z.centerX) > 320 || Math.abs(saved.y - z.centerY) > 420) {
            return { x: f.defaultX, y: f.defaultY };
        }
        return saved;
    }

    private createShopPiece(f: FurnitureDef, texture: string, node = createUINode(f.id, this.mapDecorLayer)): Node {
        const original = texture === f.styles[0].texture;
        const wide = original && f.id === 'furn_counter' && useWideCounter(SaveManager.instance.data);
        const art = createSpriteNode(node, original ? HOME_ART + (wide ? 'counter' : SHOP_SET[f.id]) : texture, 1, 1);
        const pixels = this.shopMotion!.assemble(f.id, art, wide ? 1 : f.styles.findIndex(style => style.texture === texture));
        const shadow = f.id !== 'furn_lamp' ? createUINode('Shadow', node).addComponent(Graphics) : null;
        if (shadow) shadow.node.setSiblingIndex(0);
        this.bindShopSlot(f.id, ({ x, y, w, h }) => {
            node.setPosition(x, y, 0);
            ensureUITransform(node, w, h);
            if (pixels) {
                ensureUITransform(art, pixels[0], pixels[1]);
                art.setScale(w / pixels[0], h / pixels[1], 1);
            } else {
                ensureUITransform(art, w, h);
                if (f.id === 'furn_lamp') art.setPosition(0, h / 2, 0);
                if (f.id === 'furn_plant') art.setPosition(0, -h / 2, 0);
            }
            if (shadow) {
                const radius = w * (f.id === 'furn_plant' ? 0.31 : 0.46);
                const rug = f.id === 'furn_rug';
                // Alternate pots have a transparent bottom margin in the 228px sprite.
                const inset = f.id === 'furn_plant' && !original ? h * 24 / 228 : 4;
                const base = rug ? -4 : inset - h / 2;
                shadow.clear();
                shadow.fillColor = new Color(102, 47, 19, 26);
                for (const size of [1.08, 1, 0.88]) {
                    shadow.ellipse(2, base, radius * size, (rug ? h * 0.47 : 13) * size);
                    shadow.fill();
                }
            }
        });
        return node;
    }

    private createFurnitureNode(f: FurnitureDef, texture: string, pos: { x: number; y: number }, parent: Node): Node {
        if (f.zone === 'shop') return this.createShopPiece(f, texture);
        const w = f.width * f.scale;
        const h = f.height * f.scale;
        if (!ROOM_ART[f.zone]) {
            return createSpriteNode(parent, texture, w, h, pos.x, pos.y);
        }

        // Keep the contact shadow attached during dragging without expanding the touch target.
        const node = createUINode(f.id, parent);
        ensureUITransform(node, w, h);
        node.setPosition(pos.x, pos.y, 0);
        const g = createUINode('Underlay', node).addComponent(Graphics);
        if (f.id === 'furn_skylight_lamp') {
            // Mount to the skylight's horizontal crossbar, not the floor.
            g.fillColor = new Color(152, 100, 55);
            g.rect(-2, 29, 4, 30);
            g.fill();
        } else if (f.id === 'furn_cinema_screen') {
            g.fillColor = new Color(49, 25, 53, 74);
            g.roundRect(-w * 0.47, -h / 2 - 5, w * 0.95, h * 0.68, 12);
            g.fill();
        } else if (f.id === 'furn_music_lamp' || f.id === 'furn_film_lamp' || f.id === 'furn_orrery_lamp') {
            g.fillColor = new Color(164, 106, 52);
            g.rect(-1.5, h * 0.45, 3, 212 - h * 0.45);
            g.fill();
        } else if (f.id === 'furn_stained_lamp') {
            g.fillColor = new Color(124, 76, 41);
            g.rect(-1.5, h * 0.46, 3, 211 - h * 0.46);
            g.fill();
        } else if (f.id === 'furn_wreath_lamp') {
            g.fillColor = new Color(147, 99, 48);
            g.rect(-2, h * 0.46, 4, 137 - h * 0.46);
            g.fill();
        } else if (f.id === 'furn_fairy_lantern' || f.id === 'furn_sakura_lantern') {
            const sakura = f.id === 'furn_sakura_lantern';
            g.fillColor = sakura ? new Color(141, 65, 49) : new Color(240, 187, 98);
            // Upper anchors sit on the noren rail and the centre of the terrace string.
            g.rect(-1.6, h * 0.44, 3.2, (sakura ? 125 : 158) - h * 0.44);
            g.fill();
        } else if (f.id === 'furn_lamp' || f.id === 'furn_bakery_sign') {
            const lamp = f.id === 'furn_lamp';
            g.fillColor = new Color(134, 80, 44, 230);
            for (const x of lamp ? [0] : [-36, 36]) {
                g.rect(x - 2, h * 0.27, 4, (lamp ? 121 : 132) - h * 0.27);
                g.fill();
            }
        } else {
            const plant = f.id === 'furn_plant';
            const rug = f.id === 'furn_rug' || f.id === 'furn_cafe_rug' || f.id === 'furn_star_rug';
            const narrow = plant || f.id === 'furn_cake_stand' || f.id === 'furn_cello_stand';
            const pedestal = f.id === 'furn_ferris_tower' || f.id === 'furn_carousel_bed' || f.id === 'furn_bonsai' || f.id === 'furn_birdbath' || f.id === 'furn_globe_stand' || f.id === 'furn_cat_statue';
            const radius = w * (narrow ? 0.28 : pedestal ? 0.35 : 0.46);
            // All three A1 planters retain 24 px of padding below the pot on a 228 px canvas.
            const base = -h / 2 + (plant ? h * 24 / 228 : 2);
            const depth = rug ? 5 : Math.max(8, Math.min(14, w * 0.052));
            g.fillColor = f.zone === 'terrace' ? new Color(63, 36, 83, 22) : new Color(119, 59, 31, 19);
            for (const scale of [1.1, 1, 0.88, 0.72]) {
                if (f.id === 'furn_rose_arch') {
                    for (const side of [-1, 1]) g.ellipse(side * w * 0.34, base, w * 0.16 * scale, 9 * scale);
                } else g.ellipse(2, base, radius * scale, depth * scale);
                g.fill();
            }
        }
        if (f.id === 'furn_swing') {
            // The shop thumbnail stays whole. Only the basket pivots in the manor.
            const style = texture.slice(texture.lastIndexOf('_'));
            const pivot = createUINode('BasketPivot', node);
            const hingeY = h * (0.5 - 102 / 308);
            pivot.setPosition(0, hingeY, 0);
            createSpriteNode(pivot, 'textures/a4/swing_seat' + style, w, h, 0, -hingeY);
            createSpriteNode(node, 'textures/a4/swing_frame' + style, w, h);
            tween(pivot)
                .repeatForever(
                    tween()
                        .to(1.8, { angle: 2.4 }, { easing: 'sineInOut' })
                        .to(1.8, { angle: -2.4 }, { easing: 'sineInOut' })
                )
                .start();
        } else {
            const picture = createSpriteNode(node, texture, w, h);
            if (f.id === 'furn_carousel_bed') this.carouselArt = picture;
            if (f.id === 'furn_telescope') {
                picture.name = 'Telescope';
                picture.setScale(CatAgent.telescopeSide(pos.x), 1, 1);
            }
        }
        return node;
    }

    private attachFurnitureLifeFx(node: Node, f: FurnitureDef): void {
        const id = f.id;
        const fit = roomScale(id);
        if (fit !== 1 && id !== 'furn_telescope') {
            node = createUINode('LifeFx', node);
            node.setScale(fit, fit, 1);
        }
        if (id === 'furn_skylight_lamp') {
            const light = createUINode('TrackLights', node);
            const g = light.addComponent(Graphics);
            g.fillColor = new Color(255, 242, 175, 28);
            for (const x of [-55, 0, 55]) {
                g.ellipse(x, -39, 25, 12);
                g.fill();
                g.moveTo(x - 15, -40);
                g.lineTo(x + 15, -40);
                g.lineTo(x * 1.5 + 48, -160);
                g.lineTo(x * 1.5 - 48, -160);
                g.close();
                g.fill();
            }
            tween(light.addComponent(UIOpacity)).repeatForever(tween()
                .to(2.2, { opacity: 143 }).to(2.8, { opacity: 250 })).start();
            return;
        }
        if (id === 'furn_telescope' || id === 'furn_crystal_pool') {
            const lens = id === 'furn_telescope';
            const parent = lens ? node.getChildByName('Telescope')! : node;
            const star = createSpriteNode(parent, 'textures/a2/glint', 33, 33, lens ? -53 * fit : -20, lens ? 61 * fit : 47);
            const opacity = star.addComponent(UIOpacity);
            opacity.opacity = 0;
            tween(opacity).delay(lens ? 0.5 : 2).repeatForever(tween()
                .to(0.7, { opacity: 230 }).to(1.2, { opacity: 0 }).delay(2.8)).start();
            if (lens) return;
        }
        if (id === 'furn_cinema_screen') {
            // All three films share the same moon and dangling star.
            const projection = createUINode('Projection', node);
            const glow = projection.addComponent(Graphics);
            glow.fillColor = new Color(255, 243, 202, 14);
            for (const radius of [95, 74, 51]) {
                glow.ellipse(0, -20, radius, radius * 0.5);
                glow.fill();
            }
            tween(projection.addComponent(UIOpacity)).repeatForever(tween()
                .to(0.8, { opacity: 96 }).to(0.26, { opacity: 186 })
                .to(0.38, { opacity: 135 }).to(1.3, { opacity: 248 })).start();
            const star = createSpriteNode(node, 'textures/a2/glint', 31, 31, 46, -27);
            tween(star.addComponent(UIOpacity)).repeatForever(tween()
                .to(1.1, { opacity: 0 }).delay(1.9).to(0.55, { opacity: 248 })).start();
            return;
        }
        // 1. Warm pulsing halo glow for lamps, lanterns, bakery neon sign and fireplace
        if (id.includes('lamp') || id.includes('lantern') || id === 'furn_bakery_sign' || id === 'furn_fireplace') {
            const glow = createUINode('LampGlow', node);
            const moon = id === 'furn_fairy_lantern';
            const hearth = id === 'furn_fireplace';
            glow.setPosition(moon ? 13 : 0, moon ? 9 : hearth ? -42 : id === 'furn_stained_lamp' || id === 'furn_film_lamp' ? -48 : -14, 0);
            const g = glow.addComponent(Graphics);
            const soft = moon || id === 'furn_sakura_lantern' || id === 'furn_lamp' || id === 'furn_bakery_sign' || id === 'furn_wreath_lamp' || id === 'furn_stained_lamp' || id === 'furn_music_lamp' || id === 'furn_film_lamp' || id === 'furn_orrery_lamp';
            g.fillColor = hearth ? new Color(255, 181, 64, 28) : new Color(255, 236, 152, soft ? 13 : 58);
            if (hearth) {
                for (const r of [82, 58, 36]) {
                    g.ellipse(0, 0, r, r * 0.78);
                    g.fill();
                }
                const pulse = glow.addComponent(UIOpacity);
                tween(pulse).repeatForever(tween().to(0.42, { opacity: 126 }).to(0.26, { opacity: 214 })
                    .to(0.19, { opacity: 167 }).to(0.63, { opacity: 255 })).start();
                return;
            }
            for (const radius of soft ? [90, 76, 60, 42] : [56]) {
                g.circle(0, 0, radius);
                g.fill();
            }
            const op = glow.addComponent(UIOpacity);
            op.opacity = 165;
            tween(op)
                .repeatForever(tween().to(1.4, { opacity: 245 }).to(1.4, { opacity: 120 }))
                .start();
            return;
        }

        const origins = STEAM_ORIGINS[id];
        if (origins) {
            for (let i = 0; i < origins.length; i++) {
                const puff = createUINode(`Steam_${i}`, node);
                const [sx, startY] = origins[i];
                puff.setPosition(sx, startY, 0);
                const g = puff.addComponent(Graphics);
                g.fillColor = new Color(255, 252, 246, 155);
                g.circle(0, 0, 11);
                g.circle(9, 6, 8);
                g.fill();
                const op = puff.addComponent(UIOpacity);
                op.opacity = 0;
                tween(puff)
                    .delay(i * 1.1)
                    .repeatForever(
                        tween()
                            .set({ position: new Vec3(sx, startY, 0), scale: new Vec3(0.65, 0.65, 1) })
                            .to(2.1, { position: new Vec3(sx + 8, startY + 52, 0), scale: new Vec3(1.25, 1.25, 1) })
                    )
                    .start();
                tween(op)
                    .delay(i * 1.1)
                    .repeatForever(tween().to(0.6, { opacity: 185 }).to(1.5, { opacity: 0 }))
                    .start();
            }
            return;
        }

        // 4. Floating music note for retro vinyl player, grand piano & phonograph!
        if (id === 'furn_vinyl' || id === 'furn_grand_piano' || id === 'furn_phonograph') {
            const note = createUINode('VinylNote', node);
            const piano = id === 'furn_grand_piano';
            const start = piano ? new Vec3(83, 67, 0) : new Vec3(22, 42, 0);
            createSpriteNode(note, 'textures/a6/music/clef', 37, 37);
            const op = note.addComponent(UIOpacity);
            op.opacity = 0;
            tween(note)
                .repeatForever(
                    tween()
                        .set({ position: start })
                        .to(2.0, { position: new Vec3(start.x + 18, start.y + 54, 0) })
                )
                .start();
            tween(op)
                .repeatForever(tween().to(0.5, { opacity: 240 }).to(1.5, { opacity: 0 }))
                .start();
            return;
        }

        // 5. Water ripple shimmer for fountains, splash pool, birdbath & crystal pool!
        if (id === 'furn_fountain' || id === 'furn_splash_pool' || id === 'furn_birdbath' || id === 'furn_crystal_pool') {
            const rip = createUINode('Ripple', node);
            const splash = id === 'furn_splash_pool';
            const birdbath = id === 'furn_birdbath';
            rip.setPosition(splash ? -25 : 0, birdbath ? 34 : id === 'furn_crystal_pool' ? 4 : id === 'furn_fountain' || splash ? -8 : -14, 0);
            const g = rip.addComponent(Graphics);
            g.strokeColor = new Color(255, 255, 255, 175);
            g.lineWidth = 3;
            g.ellipse(0, 0, splash ? 28 : 44, birdbath ? 6 : splash ? 8 : 16);
            g.stroke();
            const op = rip.addComponent(UIOpacity);
            tween(rip)
                .repeatForever(
                    tween()
                        .set({ scale: new Vec3(0.65, 0.65, 1) })
                        .to(1.8, { scale: new Vec3(1.25, 1.25, 1) })
                )
                .start();
            tween(op)
                .repeatForever(tween().set({ opacity: 210 }).to(1.8, { opacity: 0 }))
                .start();
        }
    }

    private abortShopPress(): void {
        const p = this.shopPress;
        this.shopPress = null;
        if (!p) return;
        if (p.node.isValid) p.node.setPosition(p.origin);
        if (p.held) this.endHold();
    }

    private endHold(): void {
        this.editOutline?.destroy();
        this.editOutline = null;
        this.editTarget = null;
        this.mapCatLayer.active = true;
        this.catAgents?.forEach(a => {
            if (a.def.zone === 'shop') a.node.active = true;
            else this.refreshVisitor(a);
        });
        this.clearQuickPopover();
    }

    private bindShopPiece(f: FurnitureDef, node: Node): void {
        if (this.decorEditMode && this.editTarget === f) this.selectShopPiece(f, node);
        node.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
            if (this.decorEditMode) e.propagationStopped = true;
            if (this.shopPress || this.activeTouches.size || this.isConstructing || this.shopOverview ||
                this.polaroidLayer || this.modalLayer.children.length) return;
            if (this.decorEditMode) this.selectShopPiece(f, node);
            this.shopPress = { f, node, pointer: e.getID(), start: e.getUILocation(), origin: node.position.clone(),
                elapsed: 0, held: false, moved: false };
        });
        node.on(Node.EventType.TOUCH_MOVE, (e: EventTouch) => {
            const p = this.shopPress;
            if (!p || p.node !== node || p.pointer !== e.getID()) return;
            const delta = e.getUILocation().subtract(p.start);
            if (!p.moved && delta.length() < gestureDistance(5)) return;
            // An early movement belongs to the map. Never convert a pan to a drag mid-gesture.
            if (!this.decorEditMode && !p.held) {
                this.abortShopPress();
                return;
            }
            // Keep the first finger current if a second finger takes over for pinch zoom.
            if (p.held) this.activeTouches.set(p.pointer, e.getUILocation());
            e.propagationStopped = true;
            if (!f.draggable) return;
            p.moved = true;
            const shop = MANOR_ZONES[0];
            const zoom = this.mapWorld.scale.x;
            const pos = shopPosition(f.id, this.shopSlots[f.id], shop.centerX, shop.centerY + 451, this.shopHeight,
                p.origin.x + delta.x / zoom, p.origin.y + delta.y / zoom);
            node.setPosition(pos.x, pos.y, 0);
        });
        node.on(Node.EventType.TOUCH_CANCEL, (e: EventTouch) => {
            if (this.shopPress?.pointer === e.getID() && this.shopPress.node === node) this.abortShopPress();
        });
        node.on(Node.EventType.TOUCH_END, (e: EventTouch) => {
            const p = this.shopPress;
            if (!p || p.node !== node || p.pointer !== e.getID()) return;
            this.shopPress = null;
            if (!this.decorEditMode && !p.held) {
                if (this.panMoved || this.isConstructing || this.shopOverview) return;
                this.shopMotion?.touch(f.id);
                AudioManager.instance.manor.touch(f.id);
                spawnSparkles(this.mapFxLayer, node.position.x, node.position.y + 18, 6, '#FFD452');
                this.showQuickDock(f);
                return;
            }
            const edits = p.held ? new ShopEdits() : this.shopEdits;
            if (p.moved && Vec3.distance(p.origin, node.position) >= 1) {
                edits.remember(SaveManager.instance.data, [f.id]);
                SaveManager.instance.setFurniturePos(f.id, node.position.x, node.position.y, this.shopHeight);
                AudioManager.instance.playSfx('sfx_place');
                spawnSparkles(this.mapFxLayer, node.position.x, node.position.y, 6, '#FFD452');
            }
            if (p.held) {
                this.endHold();
                if (f.draggable) this.setDecorEditMode(true, f, edits);
                else this.previewStyle(f);
            } else {
                this.layoutFurnishedShop();
                this.updateEditTools();
            }
        });
    }

    private closeButton(parent: Node, x: number, y: number, run: () => void): void {
        const close = createUINode('Close', parent);
        close.setPosition(x, y, 0);
        const g = drawRoundedPanel(close, 68, 68, 32, new Color(210, 93, 75), COLORS.binding, 3);
        g.lineWidth = 3;
        g.strokeColor = new Color(255, 192, 153);
        g.circle(0, 1, 29);
        g.stroke();
        g.lineWidth = 7;
        g.strokeColor = COLORS.cream;
        for (const sign of [-1, 1]) {
            g.moveTo(-10, sign * 10);
            g.lineTo(10, -sign * 10);
            g.stroke();
        }
        touchTarget(close, 96, 96);
        bindButtonPress(close, run);
    }

    // The frame fills the existing navigation area. Only the gaps grow on taller phones.
    private shopDock(parent: Node): Node {
        const base = createUINode('FurnitureDock', parent);
        const frame = createUINode('Frame', base);
        drawToolTray(frame, 300);
        const controls = createUINode('Controls', base);
        onLayout(base, m => {
            const rail = this.dockHeight + this.playHeight;
            const inset = m.fullH / 2 - this.safeHalf;
            drawRoundedPanel(base, m.fullW + 10, rail + inset + 6, 0, COLORS.cream, COLORS.wood, 4, false);
            base.setPosition(0, -this.safeHalf + (rail - inset) / 2 - 3, 0);
            controls.setPosition(0, inset / 2 + 3, 0);
            frame.setPosition(controls.position);
            frame.setScale(1, (rail - 12) / 300, 1);
        });
        base.on(Node.EventType.TOUCH_START, (e: EventTouch) => { e.propagationStopped = true; });
        return controls;
    }

    private dockRow(panel: Node, y: number): Node {
        const row = createUINode('DockRow', panel);
        onLayout(row, () => row.setPosition(0, y * (this.dockHeight + this.playHeight) / 265, 0));
        return row;
    }

    private showQuickDock(f: FurnitureDef, held = false): void {
        this.clearQuickPopover();
        const pop = this.quickPopoverNode = createUINode('ShopQuick', this.hudLayer);
        const panel = this.shopDock(pop);
        fadeIn(pop);
        const selected = this.mapDecorLayer.getChildByName(f.id);
        if (!held && selected) {
            const focus = this.furnitureFocus(selected);
            pop.once(Node.EventType.NODE_DESTROYED, () => { if (focus.isValid) focus.destroy(); });
        }
        const style = f.styles[SaveManager.instance.data.furnitureStyleIndex[f.id]] || f.styles[0];
        const heading = this.dockRow(panel, held ? 0 : 48);
        const scale = Math.min(112 / f.width, 88 / f.height);
        createSpriteNode(heading, style.texture, f.width * scale, f.height * scale, -240, 0);
        const hint = held ? (f.draggable ? '拖动移位，松手进入自由摆设' : '位置固定，松手预览造型')
            : tr(style.name) + tr(f.draggable ? ' · 长按可拖动' : ' · 位置固定');
        const width = held ? 454 : 370;
        const x = -154 + width / 2;
        createLabel(heading, f.name, 32, COLORS.textDark, x, 20, true, width).horizontalAlign = Label.HorizontalAlign.LEFT;
        createLabel(heading, hint, 24, COLORS.textMuted, x, -24, false, width).horizontalAlign = Label.HorizontalAlign.LEFT;
        if (held) return;
        this.closeButton(heading, 258, 0, () => this.clearQuickPopover());
        const actions = this.dockRow(panel, -55);
        createCozyButton(actions, '选造型', 196, 78, COLORS.cranberry, () => this.previewStyle(f), -208, 0, 28, COLORS.cream);
        createCozyButton(actions, f.draggable ? '移动' : '自由摆设', 196, 78, COLORS.woodSlot,
            () => this.setDecorEditMode(true, f), 0, 0, 27);
        createCozyButton(actions, '改墙地', 196, 78, COLORS.woodSlot,
            () => this.openWardrobeThemeModal('finish', 0, 'shop'), 208, 0, 27);
        tween(pop).delay(5).call(() => {
            if (this.quickPopoverNode === pop) this.clearQuickPopover();
        }).start();
    }

    // Construction, the first rug and in-room previews share the same three illustrated samples.
    private furnitureSamples(parent: Node, f: FurnitureDef, initial: number,
        select: (index: number) => void, compact = false): void {
        const w = compact ? 194 : 186;
        const h = compact ? 76 : 154;
        const cards = f.styles.map((style, i) => {
            const card = createUINode('FurnitureSample', parent);
            card.setPosition((i - 1) * (compact ? 207 : 202), 0, 0);
            const scale = Math.min((compact ? 64 : 150) / f.width, (compact ? 58 : 88) / f.height);
            createSpriteNode(card, style.texture, f.width * scale, f.height * scale, compact ? -55 : 0, compact ? 0 : 20);
            const title = createLabel(card, style.name, compact ? 24 : 25, COLORS.textDark,
                compact ? 35 : 0, compact ? 1 : -47, true, compact ? 108 : 164);
            bindButtonPress(card, () => choose(i));
            return { card, title };
        });
        const choose = (index: number) => {
            cards.forEach(({ card, title }, i) => {
                const active = i === index;
                drawRoundedPanel(card, w, h, 20, active ? new Color(255, 235, 195) : COLORS.cream,
                    active ? COLORS.cranberry : COLORS.seam, active ? 4 : 2, false);
                title.color = active ? COLORS.cranberry : COLORS.textDark;
            });
            select(index);
        };
        choose(initial);
    }

    private previewStyle(f: FurnitureDef, catalog = false): void {
        if (this.preview || this.isConstructing) return;
        const piece = this.mapDecorLayer.getChildByName(f.id);
        if (!piece) return;
        this.cancelGesture();
        this.clearQuickPopover();
        this.focusZone('shop', false);
        this.refreshRooms(true);
        const data = SaveManager.instance.data;
        const draft = this.preview = new ShopStylePreview(f, data);
        const original = draft.index;
        const mask = createUINode('StylePreview', this.modalLayer);
        onLayout(mask, m => ensureUITransform(mask, m.fullW, m.fullH));
        mask.on(Node.EventType.TOUCH_START, (e: EventTouch) => { e.propagationStopped = true; });
        const panel = this.shopDock(mask);
        fadeIn(mask);
        const heading = this.dockRow(panel, 84);
        createLabel(heading, f.name, 29, COLORS.textDark, -135, 0, true, 286).horizontalAlign = Label.HorizontalAlign.LEFT;
        const status = createLabel(heading, '', 24, COLORS.textMuted, 145, 0, true, 266);
        status.horizontalAlign = Label.HorizontalAlign.RIGHT;
        const styles = this.dockRow(panel, 18);

        // Keep the existing input node, resident agents, wish timers and motion clock.
        const display = (index: number) => {
            if (draft.index === index) return;
            draft.index = index;
            piece.destroyAllChildren();
            piece.removeAllChildren();
            this.editOutline = null;
            this.createShopPiece(f, f.styles[index].texture, piece);
            this.attachFurnitureLifeFx(piece, f);
            this.layoutFurnishedShop();
            if (this.decorEditMode) this.selectShopPiece(f, piece);
            else {
                this.shopMotion?.update(0, this.shopSlots);
                this.sortWorld();
            }
        };
        this.furnitureSamples(styles, f, original, index => {
            if (this.preview !== draft) return;
            display(index);
            status.string = tr(original === index ? '使用中' : '预览中 · 未保存');
            status.color = original === index ? COLORS.leafInk : COLORS.cranberry;
        }, true);
        const finish = (apply: boolean) => {
            if (this.preview !== draft) return;
            if (apply && draft.apply(data, this.decorEditMode ? this.shopEdits : undefined)) {
                SaveManager.instance.save();
                AudioManager.instance.playSfx('sfx_hammer');
                spawnSparkles(this.mapFxLayer, piece.position.x, piece.position.y, 8, '#FFD452');
            } else display(original);
            this.preview = null;
            this.closeModals();
            if (this.decorEditMode) this.updateEditTools();
            if (catalog) this.openFurnitureModal('shop');
        };
        const actions = this.dockRow(panel, -68);
        createCozyButton(actions, '取消', 220, 64, COLORS.woodSlot, () => finish(false), -194, 0, 26);
        const apply = createCozyButton(actions, '应用造型', 372, 64, COLORS.cranberry, () => finish(true), 118, 0, 27, COLORS.cream);
        guideAction(mask, apply, 372, 64);
    }

    private showFurnitureQuickPopover(f: FurnitureDef, pos: { x: number; y: number }): void {
        this.clearQuickPopover();
        const pop = createUINode('FurnQuickPop', this.hudLayer);
        // Furniture can sit flush against a wall. Keep both actions on screen at any zoom.
        onLayout(pop, () => {
            const zoom = this.mapWorld.scale.x;
            const x = this.mapWorld.position.x + pos.x * zoom;
            const y = this.mapWorld.position.y + pos.y * zoom;
            const offset = f.height * f.scale * zoom / 2 + 66;
            const top = this.openingTop - 66;
            const bottom = this.mapCenterY - this.mapHalfHeight + (this.goalCard?.active ? this.guideHeight : 0) + 66;
            const target = y + offset <= top ? y + offset : y - offset;
            pop.setPosition(Math.max(-144, Math.min(144, x)), Math.max(bottom, Math.min(top, target)), 0);
        });
        const frame = createUINode('Frame', pop);
        drawModalTray(frame, 174);
        frame.setScale(0.68, 0.68, 1);

        createCozyButton(pop, '换下一款', 176, 70, COLORS.cranberry, () => {
            const nextIdx = SaveManager.instance.cycleFurnitureStyle(f.id);
            const nextStyle = f.styles[nextIdx];
            AudioManager.instance.playSfx('sfx_hammer');
            this.clearQuickPopover();
            spawnSparkles(this.mapFxLayer, pos.x, pos.y, 12, '#FFA8B8');
            this.furnitureNotice(f, nextIdx, nextStyle.name, '已换造型');
            this.renderManorWorld(f.id);
        }, -94, 0, 25, COLORS.cream);

        createCozyButton(pop, '改墙地', 176, 70, COLORS.woodSlot, () => {
            this.clearQuickPopover();
            this.openWardrobeThemeModal('finish', 0, f.zone);
        }, 94, 0, 25);

        pop.setScale(0.94, 0.94, 1);
        tween(pop)
            .to(0.14, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
            .delay(4.0)
            .call(() => {
                if (this.quickPopoverNode === pop) this.clearQuickPopover();
            })
            .start();
        this.quickPopoverNode = pop;
    }

    private createMist(z: typeof MANOR_ZONES[number]): Node {
        const save = SaveManager.instance.data;
        const mist = createUINode(`Mist_${z.id}`, this.mapMistLayer);
        mist.setPosition(z.centerX, z.centerY, 0);
        drawRoundedPanel(mist, 702, 902, 8, new Color(255, 244, 225, 127), null, 0, false);

        const owned = save.ownedFurniture.length;
        const required = z.unlockFurnitureCount;
        const badge = createUINode('LockBadge', mist);
        badge.setPosition(0, 16, 0);
        badge.setScale(0.86, 0.86, 1);
        drawModalTray(badge, 288);
        createSpriteNode(badge, z.icon, 94, 94, -199, 49);
        createLabel(badge, z.name, 38, COLORS.textDark, 53, 73, true, 380);
        createLabel(badge, z.subtitle, 24, COLORS.textMuted, 53, 23, false, 390);
        const strip = createSpriteNode(badge, HOME_ART + 'mission', 498, 80, 0, -56);
        createSpriteNode(strip, 'textures/a2/lock', 37, 41, -201, 1);
        createLabel(strip, fmt`再添 ${required - owned} 件家具即可开放`, 26, COLORS.textDark, -41, 0, true, 272);
        createLabel(strip, `${owned} / ${required}`, 27, COLORS.leafInk, 148, 0, true, 130);
        return mist;
    }

    private renderPiece(f: FurnitureDef, pos: { x: number; y: number }, owned: boolean,
        parent: Node, newlyBuiltFurnId?: string): void {
        const save = SaveManager.instance.data;
        if (owned) {
            const styleIdx = save.furnitureStyleIndex[f.id] || 0;
            const style = f.styles[styleIdx] || f.styles[0];
            const node = this.createFurnitureNode(f, style.texture, pos, parent);

            // Attach living ambient animations (steam, warm lamp glow, vinyl notes, swing sway, ripples!)
            this.attachFurnitureLifeFx(node, f);

            if (newlyBuiltFurnId === f.id && f.id === 'furn_rug') {
                node.setScale(0.04, 0.76, 1);
                tween(node).to(0.42, { scale: new Vec3(1.04, 1.03, 1) }, { easing: 'quadOut' })
                    .to(0.16, { scale: new Vec3(1, 1, 1) }).start();
                for (const side of [-1, 1]) spawnSparkles(this.mapFxLayer, node.position.x + side * 190, node.position.y, 10, '#FFD452');
            } else if (newlyBuiltFurnId === f.id) {
                node.setScale(0.15, 0.15, 1);
                tween(node)
                    .to(0.32, { scale: new Vec3(1.14, 1.14, 1) }, { easing: 'backOut' })
                    .to(0.14, { scale: new Vec3(1, 1, 1) })
                    .start();
                spawnSparkles(this.mapFxLayer, node.position.x, node.position.y, 20, '#FFD452');
            }

            if (f.zone === 'shop') {
                if (!this.decorEditMode || this.activeZone === 'shop') this.bindShopPiece(f, node);
            } else if (this.decorEditMode) {
                if (f.zone !== this.activeZone) return;
                if (!f.draggable) {
                    const tag = createSpriteNode(node, HOME_ART + 'pill', 132, 54, 0, f.height * f.scale / 2 + 12);
                    createLabel(tag, '位置固定', 22, COLORS.textMuted, 0, 0, true, 106);
                }

                let moved = false;
                const start = new Vec2();
                const origin = new Vec3();
                let pointer = -1;
                const cancel = () => {
                    pointer = -1;
                    this.cancelRoomDrag = null;
                    node.setPosition(origin);
                };
                node.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
                    e.propagationStopped = true;
                    if (this.cancelRoomDrag) return;
                    this.cancelRoomDrag = cancel;
                    pointer = e.getID();
                    start.set(e.getUILocation());
                    origin.set(node.position);
                    moved = false;
                });
                node.on(Node.EventType.TOUCH_MOVE, (e: EventTouch) => {
                    e.propagationStopped = true;
                    if (pointer !== e.getID()) return;
                    const delta = e.getUILocation().subtract(start);
                    if (!moved && delta.length() < gestureDistance(5)) return;
                    moved = true;
                    if (!f.draggable) return;
                    const invZ = 1 / Math.max(0.2, this.mapZoom);
                    const z = MANOR_ZONES.find(x => x.id === f.zone)!;
                    // Let legacy edge placements slide back in without snapping on the first drag.
                    const side = Math.min(270, 351 - f.width * f.scale / 2);
                    const bottom = z.centerY - Math.min(340, 440 - f.height * f.scale / 2);
                    const nx = Math.max(Math.min(origin.x, z.centerX - side),
                        Math.min(Math.max(origin.x, z.centerX + side), origin.x + delta.x * invZ));
                    const ny = Math.max(Math.min(origin.y, bottom), Math.min(z.centerY + 120, origin.y + delta.y * invZ));
                    node.setPosition(nx, ny, 0);
                });
                node.on(Node.EventType.TOUCH_END, (e: EventTouch) => {
                    e.propagationStopped = true;
                    if (pointer !== e.getID()) return;
                    pointer = -1;
                    this.cancelRoomDrag = null;
                    if (moved) {
                        if (!f.draggable || Vec3.distance(origin, node.position) < 1) return;
                        SaveManager.instance.setFurniturePos(f.id, node.position.x, node.position.y);
                        if (f.id === 'furn_telescope') node.getChildByName('Telescope')?.setScale(CatAgent.telescopeSide(node.position.x), 1, 1);
                        AudioManager.instance.playSfx('sfx_place');
                        spawnSparkles(this.mapFxLayer, node.position.x, node.position.y, 6, '#FFD452');
                    } else {
                        const nextIdx = SaveManager.instance.cycleFurnitureStyle(f.id);
                        const nextStyle = f.styles[nextIdx];
                        AudioManager.instance.playSfx('sfx_hammer');
                        spawnSparkles(this.mapFxLayer, node.position.x, node.position.y, 10, '#FFA8B8');
                        this.furnitureNotice(f, nextIdx, nextStyle.name, '已换造型');
                        this.renderManorWorld(f.id);
                    }
                });
                node.on(Node.EventType.TOUCH_CANCEL, (e: EventTouch) => {
                    if (pointer !== e.getID()) return;
                    cancel();
                });
            } else {
                // Non-edit mode: interactive bounce + quick-style/finish popover!
                node.on(Node.EventType.TOUCH_END, () => {
                    if (this.panMoved || this.isConstructing || this.shopOverview) return;
                    tween(node)
                        .to(0.08, { scale: new Vec3(1.06, 0.94, 1) })
                        .to(0.12, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
                        .start();
                    AudioManager.instance.manor.touch(f.id);
                    const anchor = node.position;
                    spawnSparkles(this.mapFxLayer, anchor.x, anchor.y + 18, 6, '#FFD452');
                    this.showFurnitureQuickPopover(f, anchor);
                });
            }
        } else {
            const compact = !!ROOM_ART[f.zone];
            const crate = compact
                ? createUINode('BuildMarker', parent)
                : createSpriteNode(parent, 'textures/shop/furn_placeholder', 116, 94, pos.x, pos.y);
            if (compact) {
                ensureUITransform(crate, 116, 94);
                crate.setPosition(pos.x, pos.y, 0);
            }
            const canAfford = save.fish >= f.cost;
            const bubble = createUINode('BuildBubble', crate);
            bubble.setPosition(0, compact ? -22 : 56, 0);
            createSpriteNode(bubble, HOME_ART + 'pill', compact ? 124 : 156, 55);
            if (compact) {
                const scale = Math.min(80 / f.width, 48 / f.height);
                const thumb = createSpriteNode(crate, f.styles[0].texture, f.width * scale, f.height * scale, 0, 23);
                thumb.setSiblingIndex(0);
            }
            createSpriteNode(bubble, HOME_ART + 'fish', 36, 29, -32, 0);
            const price = createLabel(bubble, String(f.cost), 27, canAfford ? COLORS.leafInk : COLORS.textMuted,
                19, 0, true, 69);
            this.buildMarkers.set(f, {
                crate, price, opacity: crate.addComponent(UIOpacity), visibility: 1, occluded: false,
            });

            crate.on(Node.EventType.TOUCH_END, () => {
                if (this.panMoved || this.isConstructing || this.shopOverview) return;
                AudioManager.instance.playSfx('sfx_btn');
                this.openQuickRenovateModal(f);
            });
        }
    }

    private renderManorWorld(newlyBuiltFurnId?: string): void {
        this.cancelRoomDrag?.();
        this.abortShopPress();
        this.clearQuickPopover();
        this.editOutline = null;
        this.carouselArt = undefined;
        this.mapDecorLayer.destroyAllChildren();
        this.mapDecorLayer.removeAllChildren();
        this.mapCatLayer.destroyAllChildren();
        this.mapCatLayer.removeAllChildren();
        this.mapMistLayer.destroyAllChildren();
        this.mapMistLayer.removeAllChildren();
        this.lastMapX = NaN;
        this.shopBindings.clear();
        this.scenery.length = 0;
        this.depths.length = 0;
        this.bases.clear();
        this.buildMarkers.clear();
        this.mists.clear();
        this.overviewLayer?.destroy();
        this.overviewLayer = this.overviewFocus = null;
        this.overviewName = null;
        const sound = (node: Node, name: string) => this.motionSound(node, name);
        this.shopMotion = new ShopMotion(this.mapFxLayer, sound);
        this.layoutFurnishedShop();
        this.renderRoomFinishesAndWallDecors();

        const save = SaveManager.instance.data;

        const ownedIds = new Set(save.ownedFurniture);
        for (const f of FURNITURE_LIST) {
            const owned = ownedIds.has(f.id);
            if (!owned && (this.decorEditMode || f.zone === 'shop' || !this.isZoneUnlocked(f.zone))) continue;
            const pos = this.getSafeFurnPos(f);
            if (f.zone === 'shop' || this.decorEditMode || f.id === newlyBuiltFurnId) {
                this.renderPiece(f, pos, owned, this.mapDecorLayer, newlyBuiltFurnId);
            } else {
                const root = createUINode('Scenery_' + f.id, this.mapDecorLayer);
                this.scenery.push({ root, x: pos.x, y: pos.y, marker: !owned,
                    mount: () => this.renderPiece(f, pos, owned, root) });
            }
            const children = this.mapDecorLayer.children;
            const base = !owned ? -20000 : f.id.includes('rug') ? 10000 :
                !f.draggable && f.id !== 'furn_counter' ? -10000 : furnitureBase(f, pos);
            this.depths.push({ node: children[children.length - 1], base, piece: owned ? f : undefined });
            if (owned) this.bases.set(f.id, base);
        }

        // Render autonomous living CatAgents (preserving current strolling positions across re-renders!)
        const prevPosMap = new Map<string, Vec2>();
        for (const ag of this.catAgents) {
            if (ag.node.isValid) {
                prevPosMap.set(ag.def.id, new Vec2(ag.node.position.x, ag.node.position.y));
            }
        }
        this.catAgents = [];
        this.mapCatLayer.active = !this.decorEditMode;
        if (this.decorEditMode) {
            this.sortWorld();
            return;
        }

        // Visitors keep roaming their own rooms, away from the enlarged shop props.
        const rooms = MANOR_ZONES.filter(z => z.id !== 'shop' && this.isZoneUnlocked(z.id))
            .sort((a, b) => a.centerY - b.centerY || a.centerX - b.centerX);
        const openRooms = rooms.map(z => z.id);
        const groups: typeof rooms[] = [];
        for (const room of rooms) {
            const group = groups[groups.length - 1];
            const last = group?.[group.length - 1];
            if (last && last.centerY === room.centerY && room.centerX - last.centerX === 720) group.push(room);
            else groups.push([room]);
        }
        const pieces = FURNITURE_LIST.filter(f => ownedIds.has(f.id));
        const floors = groups.map(group => new ManorFloor(group, pieces, f => this.getSafeFurnPos(f)));
        const paired = save.unlockedCats.indexOf('cat_ragdoll') >= 0;
        const yarnStart = this.mapDecorLayer.children.length;
        if (!paired) {
            const yarn = createSpriteNode(this.mapDecorLayer, HOME_ART + 'yarn', 147, 106);
            this.bindShopSlot('yarn', a => yarn.setPosition(a.x, a.y, 0));
        } else this.shopMotion.addYarn(this.mapDecorLayer, () => {
            if (this.panMoved || this.isConstructing || this.shopOverview) return;
            this.clearQuickPopover();
            this.shopMotion?.touch('yarn');
        });

        for (const node of this.mapDecorLayer.children.slice(yarnStart)) this.depths.push({node, base: -5000});
        for (const cat of CATS) {
            if (save.unlockedCats.indexOf(cat.id) === -1) continue;
            const agent = new CatAgent(
                this.mapDecorLayer,
                this.mapFxLayer,
                cat,
                cat.zone === 'shop' ? () => ['shop'] : () => openRooms,
                () => this.catAgents,
                (pettedCat: CatAgent, fulfilledWish: string | null) => {
                    if (this.decorEditMode || this.panMoved || this.isConstructing || this.shopOverview) return false;
                    const id = pettedCat.def.id;
                    const before = save.catAffection[id] || 0;
                    const resting = pettedCat.resting;
                    if (fulfilledWish) {
                        AudioManager.instance.playSfx('sfx_win', 0.75);
                        AudioManager.instance.manor.pet(resting, true);
                        const bonusFish = 10;
                        const aff = SaveManager.instance.recordWishFulfilled(pettedCat.def.id, bonusFish);
                        SaveManager.instance.recordPet();
                        this.refreshCurrency();
                        pettedCat.reactToPet(true);
                        this.showPetReward(pettedCat.def, bonusFish, save.catAffection[id] - before, aff, fulfilledWish, resting);
                    } else {
                        AudioManager.instance.manor.pet(resting, false);
                        SaveManager.instance.addFish(1);
                        SaveManager.instance.recordPet();
                        const aff = SaveManager.instance.addCatAffection(pettedCat.def.id, 2);
                        this.refreshCurrency();
                        pettedCat.reactToPet(false);
                        this.showPetReward(pettedCat.def, 1, save.catAffection[id] - before, aff, null, resting);
                    }
                    return true;
                },
                cat.zone === 'shop'
            );
            agent.onMotionSound = sound;
            const oldPos = prevPosMap.get(cat.id);
            if (cat.zone === 'shop') {
                agent.settleInShop(this.shopMotion);
                if (cat.id === 'cat_ragdoll' && newlyBuiltFurnId === 'furn_rug' && this.isConstructing) {
                    agent.node.active = false;
                    this.shopMotion.welcomeCloud();
                }
            } else if (oldPos) {
                agent.node.setPosition(oldPos.x, oldPos.y, 0);
            } else if ((cat.zone === 'library' || cat.zone === 'music_room' || cat.zone === 'art_studio' || cat.zone === 'cinema' || cat.zone === 'observatory') && this.isZoneUnlocked(cat.zone)) {
                const spot = this.arrivalSpot(cat.zone);
                agent.node.setPosition(spot.x, spot.y, 0);
            } else if (cat.zone === 'flower_shop' && ownedIds.has('furn_birdbath')) {
                // Keep the arrival pose in the aisle, clear of the basin until the cat hops in.
                const bath = this.getSafeFurnPos(FURNITURE_LIST.find(f => f.id === 'furn_birdbath')!);
                if (Math.abs(bath.x - cat.defaultX) < 125 && Math.abs(bath.y - cat.defaultY) < 120) {
                    agent.node.setPosition(1080, -1160, 0);
                }
            }
            if (cat.zone !== 'shop' && rooms.length) {
                const p = agent.node.position;
                const floor = floors.find(row => row.rooms.some(r =>
                    Math.abs(p.x - r.centerX) <= 360 && Math.abs(p.y - r.centerY) <= 460));
                agent.placeVisitor(floor || floors.find(row => row.rooms.some(r => r.id === cat.zone)) || floors[0], this.mapCatLayer);
            }
            this.depths.push({ node: agent.node, base: 0, cat: agent });
            this.catAgents.push(agent);
        }
        this.shopMotion?.update(0, this.shopSlots);
        this.sortWorld();
        if (this.shopOverview) this.syncOverview();
    }

    private showHomeNotice(ribbon: Node, duration: number): void {
        const previous = this.homeNotice;
        const replacing = previous?.isValid && previous.active;
        if (previous?.isValid) {
            previous.active = false;
            previous.destroy();
        }
        this.homeNotice = ribbon;
        const fade = ribbon.addComponent(UIOpacity);
        // A second pet refreshes the text without flashing the whole ribbon again.
        if (!replacing) {
            fade.opacity = 0;
            ribbon.setScale(0.93, 0.93, 1);
            tween(ribbon).to(0.18, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
        }
        tween(fade).to(0.12, { opacity: 255 }).delay(duration).to(0.24, { opacity: 0 })
            .call(() => {
                if (this.homeNotice === ribbon) this.homeNotice = null;
                ribbon.destroy();
            }).start();
    }

    private furnitureNotice(f: FurnitureDef, style: number, detail: string, state: string): void {
        const ribbon = createSpriteNode(this.fxLayer, HOME_ART + 'mission', 498, 116);
        onLayout(ribbon, m => ribbon.setPosition(0, this.openingTop - 66 - Math.min(24, m.spare * 0.2), 0));
        const scale = Math.min(96 / f.width, 76 / f.height);
        const piece = createSpriteNode(ribbon, f.styles[style].texture, f.width * scale, f.height * scale, -170, 0);
        rewardBeat(piece, 0.12, true);
        rewardShine(ribbon, -170, 0, 54, true);
        createLabel(ribbon, f.name + state, 28, COLORS.textDark, 50, 21, true, 330);
        createLabel(ribbon, detail, 24, COLORS.leafInk, 50, -21, false, 330);
        this.showHomeNotice(ribbon, 1.05);
    }

    private catPortrait(parent: Node, cat: typeof CATS[number], x: number, happy: boolean): Node {
        const art = happy ? cat.id === 'cat_orange' ? 'textures/cats/cat_orange_happy'
            : `textures/a3/${cat.id}_happy` : cat.texture;
        const hat = CAT_HATS.find(h => h.id === SaveManager.instance.data.catEquippedHat[cat.id]);
        const size = hat ? 78 : 88;
        const avatar = createSpriteNode(parent, art, size, size, x, hat ? -7 : 0);
        if (hat) fitCatHat(createSpriteNode(avatar, hat.texture, 1, 1), hat.id, cat.id, happy ? 'happy' : 'sit', size);
        return avatar;
    }

    private petLine(cat: typeof CATS[number], wish: string | null, resting: boolean, level: number): string {
        if (wish) return WISH_REPLIES[wish] || '如愿啦';
        if (resting) return '呼噜呼噜…';
        const line = CAT_LINES[cat.id]?.[1] || '再摸摸我';
        const reply = this.lastPetLine === line ? (level >= 4 ? '最喜欢你啦' : '还想蹭蹭') : line;
        this.lastPetLine = reply;
        return reply;
    }

    private showPetReward(cat: typeof CATS[number], fish: number, gain: number,
        affection: { level: number; leveledUp: boolean }, wish: string | null, resting: boolean): void {
        const growth = SaveManager.instance.catGrowth(cat);
        const upgraded = affection.leveledUp;
        const ribbon = createSpriteNode(this.fxLayer, HOME_ART + 'mission', 550, 126);
        onLayout(ribbon, () => {
            const inset = Math.min(26, Math.max(0, this.safeHalf - 640) * 0.2);
            ribbon.setPosition(0, this.openingTop - 67 - inset, 0);
        });
        const portrait = this.catPortrait(ribbon, cat, -192, !!wish || upgraded || !resting);
        if (upgraded || wish) {
            rewardBeat(portrait);
            rewardShine(ribbon, -192, 0, 53, !upgraded);
        }
        const title = upgraded ? fmt`${cat.name}${wish ? '如愿' : ''}升至 Lv.${growth.level}`
            : `${cat.name} · ${this.petLine(cat, wish, resting, growth.level)}`;
        const headline = createLabel(ribbon, title, 29, COLORS.cranberry, 1, 22, true, 270);
        headline.horizontalAlign = Label.HorizontalAlign.LEFT;
        createSpriteNode(ribbon, HOME_ART + 'fish', 41, 32, 166, 22);
        createLabel(ribbon, `+${fish}`, 26, COLORS.textDark, 211, 22, true, 54);
        const gainText = gain > 0 ? fmt`好感 +${gain}` : '好感已满';
        if (upgraded) {
            createLabel(ribbon, fmt`${gainText} · 离线约 ${growth.rate} 鱼干/分`, 24, COLORS.leafInk, 48, -22, true, 370);
        } else {
            createLabel(ribbon, gainText, 23, COLORS.textDark, -85, -21, true, 108);
            this.affectionTrack(ribbon, growth, 27, -21, 100);
            const hint = wish ? '心愿达成' : growth.maxLevel ? fmt`Lv.${growth.level} 满级` : fmt`Lv.${growth.level} 差 ${growth.remaining} 点`;
            createLabel(ribbon, hint, 23, COLORS.leafInk, 164, -21, true, 154);
        }
        this.showHomeNotice(ribbon, upgraded ? 1.9 : wish ? 1.7 : 1.36);
    }

    /**
     * Homescapes-style multi-stage animated construction sequence!
     * Puffy dust clouds + swinging wooden hammer + 3 hammer SFX beats + progress bar -> dramatic pop-in!
     */
    private playConstructionSequence(f: FurnitureDef, unlockedCat?: string, newlyUnlockedZone?: string): void {
        this.isConstructing = true;
        const arrival = f.id === 'furn_rug' && unlockedCat === 'cat_ragdoll';
        if (f.zone === 'shop') {
            this.focusZone('shop', false);
            this.refreshRooms(true);
        }
        const pos = f.zone === 'shop' ? this.shopSlots[f.id] : this.getSafeFurnPos(f);
        if (arrival) {
            const shield = createUINode('RugArrival', this.hudLayer);
            onLayout(shield, m => ensureUITransform(shield, m.fullW, m.fullH));
            shield.on(Node.EventType.TOUCH_START, (e: EventTouch) => { e.propagationStopped = true; });
            this.clearQuickPopover();
            this.playRugArrival(shield, f);
        } else if (f.zone !== 'shop') {
            this.activeZone = f.zone;
            // Keep the approaching cat and its destination in the same frame.
            if (f.zone === 'art_studio' || f.zone === 'cinema' || f.zone === 'observatory' || CatAgent.canUseFurniture(f.id)) this.focusZone(f.zone);
            else this.focusPointInWorld(pos.x, pos.y);
        }

        const marker = this.buildMarkers.get(f)?.crate;
        if (marker) marker.active = false;
        const site = createUINode('ConstructionSite', this.mapFxLayer);
        site.setPosition(pos.x, pos.y, 0);

        // Puffy animated dust clouds billowing around the work zone
        const dustOffsets = [[-45, -10], [45, -10], [-25, 32], [28, 28], [0, 0]];
        dustOffsets.forEach(([dx, dy], idx) => {
            const d = createSpriteNode(site, 'textures/asmr/build_dust', 110, 86, dx, dy);
            d.setScale(0.3, 0.3, 1);
            tween(d)
                .delay(idx * 0.08)
                .repeatForever(
                    tween()
                        .to(0.28, { scale: new Vec3(1.15, 1.05, 1), position: new Vec3(dx * 1.25, dy + 16, 0) })
                        .to(0.28, { scale: new Vec3(0.85, 0.95, 1), position: new Vec3(dx, dy, 0) })
                )
                .start();
        });

        // Swinging wooden builder hammer
        const shopX = f.zone === 'shop' ? pos.x - MANOR_ZONES[0].centerX : 0;
        const hammer = createSpriteNode(site, 'textures/asmr/build_hammer', 112, 112, shopX > 170 ? -54 : 54, 48);
        tween(hammer)
            .to(0.16, { angle: 42 })
            .call(() => AudioManager.instance.playSfx('sfx_hammer', 0.95))
            .to(0.14, { angle: -24 })
            .call(() => spawnSparkles(this.mapFxLayer, pos.x, pos.y, 6, '#FFD452'))
            .to(0.16, { angle: 42 })
            .call(() => AudioManager.instance.playSfx('sfx_hammer', 0.95))
            .to(0.14, { angle: -24 })
            .call(() => spawnSparkles(this.mapFxLayer, pos.x, pos.y, 6, '#FFA8B8'))
            .to(0.16, { angle: 42 })
            .call(() => AudioManager.instance.playSfx('sfx_hammer', 1.0))
            .to(0.14, { angle: -28 })
            .start();

        if (arrival) {
            tween(site).delay(0.92).call(() => site.destroy()).start();
            return;
        }

        // Keep construction feedback legible while the camera moves to the new piece.
        const pCard = createSpriteNode(this.fxLayer, HOME_ART + 'mission', 410, 94);
        onLayout(pCard, () => pCard.setPosition(0, this.openingTop - 73, 0));
        createSpriteNode(pCard, 'textures/asmr/build_hammer', 62, 62, -143, 0);
        const pLbl = createLabel(pCard, '正在建造', 27, COLORS.textDark, 34, 0, true, 258);

        tween(site)
            .delay(0.45)
            .call(() => { if (pLbl.isValid) pLbl.string = tr('组装中  50%'); })
            .delay(0.45)
            .call(() => { if (pLbl.isValid) pLbl.string = tr('即将完工  95%'); })
            .delay(0.35)
            .call(() => {
                if (site.isValid) site.destroy();
                pCard.destroy();
                this.isConstructing = false;
                AudioManager.instance.playSfx('sfx_win');
                this.renderManorWorld(f.id);
                this.refreshCurrency();
                if (f.zone === 'shop') {
                    this.shopMotion?.furnished(f.id);
                } else if (f.id === 'furn_fireplace' && unlockedCat === 'cat_owl') {
                    const spot = this.arrivalSpot('library');
                    this.catAgents.find(a => a.def.id === unlockedCat)?.welcome(spot.x, spot.y, false, f);
                } else if (CatAgent.canUseFurniture(f.id)) {
                    const distance = (a: CatAgent) => Math.hypot(a.node.position.x - pos.x, a.node.position.y - pos.y);
                    const nearby = this.catAgents.filter(a => a.def.zone !== 'shop');
                    // A level reward can bring these residents home before their furniture is built.
                    const first = unlockedCat || (f.id === 'furn_rainbow_slide' ? 'cat_golden'
                        : f.id === 'furn_birdbath' ? 'cat_rose'
                        : f.id === 'furn_velvet_chair' ? 'cat_melody'
                        : f.id === 'furn_tatami' || f.id === 'furn_fountain' || f.zone === 'playground' ||
                            f.zone === 'flower_shop' || f.zone === 'library' || f.zone === 'music_room'
                            ? f.attractCatId : undefined);
                    nearby.sort((a, b) => Number(b.def.id === first) - Number(a.def.id === first)
                        || Number(b.def.zone === f.zone) - Number(a.def.zone === f.zone)
                        || distance(a) - distance(b));
                    nearby.some(a => a.noticeFurniture(f, pos));
                }

                const newcomer = CATS.find(c => c.id === unlockedCat);
                if (newcomer) {
                    // Share a single notice slot with pet feedback. A later tap always wins.
                    AudioManager.instance.setBgmTrack('welcome');
                    this.showArrivalRibbon(newcomer, undefined, f);
                    const greet = AudioManager.instance.delayedEffect('cat_mew');
                    tween(this.root).delay(0.55).call(() => greet()).start();
                } else {
                    const data = SaveManager.instance.data;
                    const owned = data.ownedFurniture.length;
                    const detail = newlyUnlockedZone ? fmt`庄园第 ${owned} 件家具` : progressHint(owned);
                    this.furnitureNotice(f, data.furnitureStyleIndex[f.id] || 0, detail, '建好啦');
                }
                if (newlyUnlockedZone) {
                    const zObj = MANOR_ZONES.find(z => z.name === newlyUnlockedZone);
                    tween(this.root).delay(1.15).call(() => {
                        spawnFloatText(this.fxLayer, fmt`${newlyUnlockedZone}开放啦 · 可领开业宝箱`, 0, 80, new Color(188, 72, 138, 255), 25);
                        if (zObj) {
                            this.focusZone(zObj.id, true);
                            this.openZoneStoryModal(zObj.id, 0);
                        }
                        AudioManager.instance.playSfx('sfx_win');
                    }).start();
                }
            })
            .start();
    }

    private showArrivalRibbon(cat: typeof CATS[number], visiting?: string, piece?: FurnitureDef): void {
        const ribbon = createSpriteNode(this.fxLayer, HOME_ART + 'mission', 552, 128);
        onLayout(ribbon, () => ribbon.setPosition(0, this.openingTop - 76, 0));
        const portrait = this.catPortrait(ribbon, cat, -193, true);
        rewardBeat(portrait, 0.1, true);
        rewardShine(ribbon, -193, 0, 51, true);
        const room = MANOR_ZONES.find(z => z.id === cat.zone)!;
        const tag = piece?.name || (visiting ? fmt`暂住${visiting}` : room.name);
        const title = createLabel(ribbon, fmt`${cat.name}入住啦`, 30, COLORS.cranberry, -44, 23, true, 184);
        title.horizontalAlign = Label.HorizontalAlign.LEFT;
        const place = createLabel(ribbon, tag, 22, COLORS.leafInk, 157, 23, true, 164);
        place.horizontalAlign = Label.HorizontalAlign.RIGHT;
        const line = CAT_LINES[cat.id]?.[0] || '以后就住在这里啦';
        const voice = createLabel(ribbon, line, 25, COLORS.textDark, 52, -21, false, 376);
        voice.horizontalAlign = Label.HorizontalAlign.LEFT;
        this.showHomeNotice(ribbon, 2.2);
    }

    // The purchase is already saved. Reopening the app goes straight to the settled pair.
    private playRugArrival(shield: Node, rug: FurnitureDef): void {
        tween(shield).delay(0.88).call(() => {
            AudioManager.instance.setBgmTrack('welcome');
            AudioManager.instance.playSfx('sfx_win', 0.72);
            this.renderManorWorld(rug.id);
            const orange = this.catAgents.find(a => a.def.id === 'cat_orange')!;
            const cloud = this.catAgents.find(a => a.def.id === 'cat_ragdoll')!;
            tween(shield).delay(0.58).call(() => {
                cloud.node.active = true;
            }).delay(0.96).call(() => orange.waveOnRug())
                .delay(0.33).call(() => {
                    cloud.waveOnRug();
                    AudioManager.instance.playSfx('cat_chirp', 0.72);
                    this.showArrivalRibbon(cloud.def);
                }).delay(0.65).call(() => {
                    this.isConstructing = false;
                    shield.destroy();
                }).start();
        }).start();
    }

    private syncGoalCard(): void {
        if (!this.goalCard) return;
        const goal = !this.decorEditMode && this.mapZoom > 0.48 ? this.currentGoal() : undefined;
        this.goalCard.active = !!goal;
        // When a piece is a free stage reward, play is already the direct route.
        const sameLevel = goal && 'level' in goal && goal.level === SaveManager.instance.data.currentLevel;
        this.goalReady = !!goal?.ready && !sameLevel && !('gift' in goal && goal.gift);
        if (goal) this.updateGoal(goal);
        this.fitRoomEdges?.();
    }

    private nextPiece(zone: ManorZoneId): FurnitureDef | undefined {
        const owned = SaveManager.instance.data.ownedFurniture;
        return this.isZoneUnlocked(zone) ? FURNITURE_LIST.find(f => f.zone === zone && !owned.includes(f.id)) : undefined;
    }

    private shopGoal(onHome = false) {
        const d = SaveManager.instance.data;
        const piece = this.nextPiece('shop');
        const spa = LEVELS.find(l => l.asmr?.rewardCatId === 'cat_calico');
        // Before the wash is playable, keep the next piece in view on the home screen.
        if (spa && (!onHome || d.maxUnlockedLevel >= spa.id) && !d.unlockedCats.includes('cat_calico') &&
            (onHome || ['furn_rug', 'furn_plant', 'furn_cat_tree'].every(id => d.ownedFurniture.includes(id)))) {
            const level = Math.min(d.maxUnlockedLevel, spa.id);
            const locked = level < spa.id;
            const detail = locked ? fmt`已开放第${level}关 · 再过${spa.id - level}关解锁洗护` : '洗护关已开放 · 去帮花卷洗澡';
            return {
                key: 'spa', level, title: onHome ? '帮花卷洗个澡' : fmt`通关第${spa.id}关，迎接花卷`,
                detail: onHome ? '洗香香，花卷就搬来啦' : detail,
                icon: 'textures/cats/cat_calico', w: 69, h: 69, price: fmt`去第 ${level} 关`, shortfall: '', ready: true,
                run: () => this.cbs.onPlayLevel(level),
            };
        }
        if (!piece) return undefined;
        if (onHome && piece.id === 'furn_rug' && !d.completedLevels.length && d.fish < piece.cost) {
            return { ...this.buildGoal(piece), title: '跟奶糖一起开店',
                detail: fmt`再攒 ${piece.cost - d.fish} 鱼干，铺地毯迎云朵`, price: '看地毯' };
        }
        const gift = upcomingGift(d, piece);
        if (gift) {
            const alternative = FURNITURE_LIST.find(f => f.zone === 'shop' && this.canBuild(f) && !furnitureGift(f));
            if (alternative) {
                return { ...this.buildGoal(alternative), detail: fmt`盆栽留到第 ${gift.id} 关免费领` };
            }
        }
        return this.buildGoal(piece);
    }

    private buildGoal(f: FurnitureDef, viewing: ManorZoneId = this.activeZone) {
        const d = SaveManager.instance.data;
        const cat = CATS.find(c => c.id === f.attractCatId && !d.unlockedCats.includes(c.id));
        const zone = MANOR_ZONES.find(z => z.id === f.zone)!;
        const title = f.zone !== 'shop' || viewing !== 'shop' ? zone.name + ' · ' + f.name
            : f.id === 'furn_plant' ? '为小店添一盆绿植'
            : isEnglish() && cat ? tr(f.name) + ' for ' + tr(cat.name)
            : (f.id === 'furn_rug' ? '铺好地毯' : fmt`建造${f.name}`) + (cat ? '，迎接' + cat.name : '');
        const gap = f.cost - d.fish;
        const gift = furnitureGift(f);
        const scale = Math.min(92 / f.width, 74 / f.height);
        return {
            key: f.id, title, icon: f.styles[0].texture, w: f.width * scale, h: f.height * scale,
            detail: f.id === 'furn_rug' ? fmt`鱼干 ${d.fish} / ${f.cost}` + (gap > 0 ? fmt` · 还差 ${gap}` : tr(' · 可铺设'))
                : gift ? fmt`通关第 ${gift.id} 关免费获得` : pieceBenefit(d, f),
            price: f.id === 'furn_rug' ? (gap > 0 ? '看地毯' : '挑地毯') : gift ? '看详情' : String(f.cost),
            shortfall: !gift && f.id !== 'furn_rug' && gap > 0 ? fmt`还差 ${gap}` : '', ready: !!gift || gap <= 0,
            gift,
            run: () => this.openQuickRenovateModal(f),
        };
    }

    private get needsGoalCard(): boolean {
        return !this.decorEditMode && !!this.nextPiece('shop');
    }

    private currentGoal() {
        if (this.activeZone === 'shop') return this.needsGoalCard ? this.shopGoal(true) : undefined;
        if (!this.nextPiece(this.activeZone)) return undefined;
        const { piece } = renovationOptions(SaveManager.instance.data, this.activeZone);
        return piece && this.buildGoal(piece);
    }

    private updateGoal(goal: ReturnType<ShopHomeView['currentGoal']>): void {
        if (!goal || !this.goalArt) return;
        this.goalTitle!.string = tr(goal.title);
        this.goalDetail!.string = tr(goal.detail);
        // The rug already shows the balance and shortfall in its caption.
        const missing = goal.shortfall;
        this.goalFish.active = goal.key !== 'spa' && goal.key !== 'furn_rug' && !('gift' in goal && goal.gift);
        this.goalPrice.string = tr(goal.price);
        this.goalPrice.color = missing ? COLORS.textMuted : goal.ready ? COLORS.leafInk : COLORS.textDark;
        this.goalFish.setPosition(-55, missing ? 16 : 0, 0);
        this.goalPrice.node.setPosition(this.goalFish.active ? 11 : -10, missing ? 16 : 0, 0);
        this.goalShortfall.string = tr(missing);
        drawRoundedPanel(this.goalBadge, 172, missing ? 72 : 60, 25,
            goal.ready ? new Color(229, 242, 214) : COLORS.cream,
            goal.ready ? new Color(151, 181, 122) : COLORS.seam, 2, false);
        if (goal.key !== this.goalKey) {
            this.goalKey = goal.key;
            this.goalArt.destroyAllChildren();
            createSpriteNode(this.goalArt, goal.icon, goal.w, goal.h);
        }
    }

    private explainBalance(fish: boolean): void {
        const d = SaveManager.instance.data;
        const panel = this.createModalFrame(fish ? '鱼干' : '钻石', 654, fish ? 482 : 564, HOME_ART + (fish ? 'fish' : 'gem'));
        const tray = createUINode('Balance', panel);
        tray.setPosition(0, fish ? 32 : 73, 0);
        drawModalTray(tray, 182);
        createSpriteNode(tray, HOME_ART + 'orangeOffer', 107, 112, -190, 0);
        createLabel(tray, '当前持有', 24, COLORS.textMuted, 48, 31, false);
        createLabel(tray, String(fish ? d.fish : d.gems), 40, COLORS.cranberry, 48, -24, true, 336);
        const line = (title: string, y: number, text: string) => {
            createLabel(panel, title, 26, COLORS.leafInk, -215, y, true, 120);
            createLabel(panel, text, 24, COLORS.textDark, 65, y, false, 422).horizontalAlign = Label.HorizontalAlign.LEFT;
        };
        line('用途', fish ? -119 : -82, fish ? '添家具、换墙纸和地板、买花种' : '挑战失败时续关，保住连胜');
        line('获取', fish ? -184 : -157, fish ? '通关、签到、花园收获或离线看店' : '签到、今日挑战首胜');
        if (!fish) createLabel(panel, '首通 5 的倍数关卡也可得 5 钻石', 24, COLORS.textDark, 65, -206, false, 422)
            .horizontalAlign = Label.HorizontalAlign.LEFT;
    }

    // Continue the visible room outside the playfield, below the theme tint.
    // Crop only the trim, never stretch windows, furniture or the cats.
    private buildRoomEdges(artWindow: Node): void {
        const layer = createUINode('RoomEdges', artWindow);
        const edge = (upper: boolean) => {
            const strip = createUINode(upper ? 'Canopy' : 'Floor', layer);
            const paper = createSpriteNode(strip, HOME_ART + 'plaster', 720, 200);
            const art = createUINode('Paint', strip);
            const paint = art.addComponent(Sprite);
            paint.sizeMode = Sprite.SizeMode.CUSTOM;
            art.setScale(1, -1, 1);
            let current = '';
            let displayed = '';
            art.once(Node.EventType.NODE_DESTROYED, () => paint.spriteFrame?.destroy());
            return (path: string, y: number, w: number, h: number, x: number, span: number, parent = layer) => {
                if (strip.parent !== parent) strip.parent = parent;
                strip.active = h > 0;
                if (!strip.active) return;
                strip.setPosition(0, y, 0);
                ensureUITransform(paper, w, h);
                art.setPosition(x, 0, 0);
                ensureUITransform(art, span + 2, h);
                if (path === current) return;
                current = path;
                art.active = !!path && path === displayed;
                if (!path || art.active) return;
                AssetManager.loadSpriteFrame(path, source => {
                    if (!source || !art.isValid || path !== current || displayed === path) return;
                    const frame = source.clone();
                    const r = source.rect;
                    const awning = path === HOME_ART + 'room' || path === ROOM_ART.bakery!.texture;
                    const band = Math.max(2, Math.round(r.height * (upper ? (awning ? 0.039 : 0.026) : 0.055)));
                    frame.rect = new Rect(r.x, upper ? r.y : r.y + r.height - band, r.width, band);
                    const old = paint.spriteFrame;
                    paint.spriteFrame = frame;
                    displayed = path;
                    art.active = true;
                    old?.destroy();
                });
            };
        };
        const roof = edge(true), floor = edge(false);
        this.fitRoomEdges = () => {
            // The overview already has a single full-screen paper backdrop.
            layer.active = !this.polaroidLayer && this.mapWorld.scale.x > this.MIN_ZOOM + 0.001;
            if (!layer.active) {
                floor('', 0, 0, 0, 0, 0);
                return;
            }
            const { width, height } = artWindow.getComponent(UITransform)!;
            const zoom = this.mapWorld.scale.x;
            const room = this.rooms.get(this.activeZone);
            const center = this.mapWorld.position;
            const x = center.x + (room?.position.x ?? 0) * zoom;
            const y = center.y + (room?.position.y ?? 0) * zoom;
            const span = 702 * zoom;
            const half = room ? room.getComponent(UITransform)!.height * zoom / 2 : 0;
            const bottom = this.mapCenterY - this.mapHalfHeight;
            const focused = room?.active && span >= 718 && Math.abs(x) <= (span - 720) / 2 + 3
                && y + half >= this.openingTop - 2 && y - half <= bottom + this.guideHeight + 2;
            const path = focused ? (this.activeZone === 'shop' ? HOME_ART + 'room' : ROOM_ART[this.activeZone]!.texture) : '';
            const style = SaveManager.instance.data.roomFloorStyle[this.activeZone];
            const finish = style && ROOM_FLOOR_STYLES.some(f => f.id === style && f.pattern !== 'none');
            const topY = focused ? y + half - 1 : this.openingTop;
            roof(path, (height / 2 + topY) / 2, width, height / 2 - topY, x, span);
            // In the tall shop the rug and yarn extend beyond the painting.
            // Continue the same wood all the way down, *behind* those props.
            if (focused && room && this.activeZone === 'shop' && this.shopFloor?.active && !finish) {
                const depth = (height / 2 + y - half + 1) / zoom;
                floor(path, (1 - half) / zoom - depth / 2, 702, depth, 0, 702, room);
                return;
            }
            const paving = focused && this.activeZone === 'shop' && finish ? this.shopPaving : null;
            const baseY = paving
                ? center.y + (paving.position.y - paving.getComponent(UITransform)!.height / 2) * zoom + 1
                : focused ? y - half + 1 : bottom;
            floor(path && finish ? 'textures/a4/' + style : path,
                (baseY - height / 2) / 2, width, height / 2 + baseY, x, span);
        };
    }

    private buildHUD(): void {
        const save = SaveManager.instance.data;
        const ink = new Color(87, 46, 25);
        const cream = new Color(255, 248, 219);
        const sprite = (p: Node, key: string, w: number, h: number, x = 0, y = 0) =>
            createSpriteNode(p, HOME_ART + key, w, h, x, y);
        const button = (p: Node, name: string, x: number, y: number, w: number, h: number, click: () => void) => {
            const n = createUINode(name, p);
            n.setPosition(x, y, 0);
            if (name === 'StartShop' || name === 'ShopObjective') ensureUITransform(n, w, h);
            else touchTarget(n, w, h);
            bindButtonPress(n, click);
            return n;
        };

        // Anchor the two rails to the safe area. Only the scenery extends under the insets.
        const top = createUINode('TopHud', this.hudLayer);
        // Fade the trim to cream for contrast over both daylight and night paintings.
        const wash = (parent: Node, upper: boolean) => {
            const g = createUINode('LinenLight', parent).addComponent(Graphics);
            onLayout(g.node, m => {
                g.clear();
                const inset = m.fullH / 2 - this.safeHalf;
                const depth = upper ? this.headerHeight + 16 : this.dockHeight + this.playHeight * 0.73;
                const start = upper ? -16 : depth;
                const step = depth / 48;
                for (let i = 0; i < 48; i++) {
                    const t = (i + 0.5) / 48;
                    const opacity = t * t * (3 - 2 * t);
                    g.fillColor = new Color(255, 245, 222, Math.round(opacity * (upper ? 224 : 235)));
                    g.rect(-m.fullW / 2, start + step * (upper ? i : -i - 1), m.fullW, step);
                    g.fill();
                }
                if (inset > 0) {
                    g.fillColor = new Color(255, 245, 222, upper ? 224 : 235);
                    g.rect(-m.fullW / 2, upper ? this.headerHeight : -inset, m.fullW, inset);
                    g.fill();
                }
            });
        };
        onLayout(top, () => top.setPosition(0, this.openingTop, 0));
        wash(top, true);
        const caption = (label: Label) => {
            label.enableOutline = true;
            label.outlineWidth = 3;
            label.outlineColor = new Color(255, 248, 229, 235);
        };
        // Separate related actions with the same stitching as the objective card.
        const seam = (parent: Node, x: number, length: number) => {
            const stitches = createUINode('Stitches', parent);
            stitches.setPosition(x, 0, 0);
            const g = stitches.addComponent(Graphics);
            g.fillColor = new Color(167, 98, 48, 145);
            for (let y = -length / 2; y < length / 2; y += 12) g.roundRect(-1.25, y, 2.5, 7, 1.2);
            g.fill();
        };
        const status = createUINode('Balances', top);
        onLayout(status, () => status.setPosition(0, this.headerHeight - 43, 0));
        // One stitched register with independent hit targets for each value.
        const hasStreak = save.winStreak > 0;
        const purse = sprite(status, 'mission', 692, 78);
        const cuts = hasStreak ? [-327, -146, 3, 146, 327] : [-327, -90, 98, 327];
        for (const x of cuts.slice(1, -1)) seam(purse, x, 32);
        const entry = (name: string, index: number, click: () => void) => {
            const width = cuts[index + 1] - cuts[index];
            const item = button(purse, name, cuts[index] + width / 2, 0, width, 74, click);
            return { item, width };
        };
        const balance = (name: string, index: number, icon: string, click: () => void) => {
            const { item, width } = entry(name, index, click);
            sprite(item, icon, 48, icon === 'fish' ? 36 : 41, 37 - width / 2 + (hasStreak ? 0 : 12), 0);
            const value = createLabel(item, '', 32, ink, 24, 0, true, width - 71);
            value.enableWrapText = false;
            return value;
        };
        this.fishLabel = balance('FishPill', 0, 'fish', () => this.explainBalance(true));
        this.gemLabel = balance('GemPill', 1, 'gem', () => this.explainBalance(false));
        if (hasStreak) {
            const streak = entry('StreakPill', 2, () =>
                spawnFloatText(this.fxLayer, '2 连胜起开局自动消除 · 鱼干最高 +30%', 0, 410, ink, 20));
            this.streakLabel = createLabel(streak.item, '', 26, COLORS.cranberry, 0, 0, true, 123);
            this.streakLabel.enableWrapText = false;
        }
        const rank = entry('RankPill', hasStreak ? 3 : 2, () => this.openProsperityModal());
        this.rankLabel = createLabel(rank.item, '', 26, ink, 0, 0, true, rank.width - 22);

        const row = this.row2Group = createUINode('RoomTools', top);
        const roomHeight = () => this.headerHeight - 86;
        onLayout(row, () => row.setPosition(0, roomHeight() / 2, 0));
        const tool = (name: string, text: string, x: number, w: number, icon: string, iw: number, ih: number, click: () => void) => {
            const item = button(row, name, x, 0, w, 104, click);
            const art = createSpriteNode(item, icon, iw, ih);
            const label = createLabel(item, text, 25, ink, 0, 0, true, w - 10);
            caption(label);
            onLayout(item, () => {
                const h = roomHeight();
                const s = (h - 8) / 138;
                ensureUITransform(item, w, h);
                art.setScale(s, s, 1);
                art.setPosition(art.position.x, 17, 0);
                label.node.setPosition(0, 23 - h / 2, 0);
            });
            return { item, art, label };
        };
        const activity = tool('Activity', '活动', -291, 116, 'textures/a5/goods_gift_box', 75, 77,
            () => {
                this.refreshDay();
                const ready = this.rewardTabs();
                this.openActivityHubModal(this.activityOpened || ready.includes(this.activityTab)
                    ? this.activityTab : ready[0] || this.activityTab);
            });
        this.activityBadgeNode = createUINode('ActBadge', activity.item);
        onLayout(this.activityBadgeNode, () => this.activityBadgeNode.setPosition(30, roomHeight() / 2 - 17, 0));
        drawRoundedPanel(this.activityBadgeNode, 22, 22, 11, COLORS.cranberry, COLORS.cream, 3, false);

        const shop = button(row, 'ZonePickBtn', 0, 0, 224, 104, () => this.openZonePickerModal());
        const sign = sprite(shop, 'sign', 228, 129);
        onLayout(shop, () => {
            const h = roomHeight();
            ensureUITransform(shop, 224, h);
            const s = Math.min(1, (h + 4) / 129);
            sign.setScale(s, s, 1);
        });
        this.zoneLocLabel = createLabel(sign, '', 33, ink, 10, -17, true, 119);
        this.zoneLocLabel.enableWrapText = false;
        const arrow = createUINode('Chevron', sign).addComponent(Graphics);
        arrow.strokeColor = ink;
        arrow.lineWidth = 5;
        arrow.lineCap = Graphics.LineCap.ROUND;
        arrow.lineJoin = Graphics.LineJoin.ROUND;
        arrow.moveTo(78, -13);
        arrow.lineTo(85, -20);
        arrow.lineTo(92, -13);
        arrow.stroke();

        this.zoomToggleLabel = tool('Zoom', '全景', -172, 116, HOME_ART + 'map', 96, 74, () => {
            if (this.mapZoom <= 0.48) this.focusZone(this.activeZone, true);
            else this.setMapZoom(this.MIN_ZOOM, true, 0, 0);
        }).label;
        tool('Settings', '设置', 163, 98, HOME_ART + 'gear', 78, 76, () => this.openSettingsToolsModal());
        const garden = tool('Fun', '扭蛋花园', 283, 136, HOME_ART + 'garden', 74, 77,
            () => this.openFunHubModal(this.funTab ?? (SaveManager.instance.getReadyGardenCount() > 0 ? 'garden' : 'gacha')));
        this.gardenIcon = garden.art;
        this.funBadgeNode = createUINode('FunBadge', garden.item);
        this.funBadgeNode.setPosition(37, 20, 0);
        this.funBadgeLabel = createLabel(this.funBadgeNode, '', isEnglish() ? 19 : 21, COLORS.white);

        const banner = this.editBanner = createUINode('EditBanner', top);
        onLayout(banner, () => banner.setPosition(0, roomHeight() / 2, 0));
        const editPaper = sprite(banner, 'mission', 514, 102, -88, 0);
        sprite(editPaper, 'chair', 70, 70, -186, 0);
        this.editTitle = createLabel(editPaper, '自由摆设', 30, ink, 36, 19, true, 336);
        this.editInstruction = createLabel(editPaper, '', 23, COLORS.textMuted, 36, -20, false, 336);
        const finish = createCozyButton(banner, '完成', 154, 76, COLORS.cranberry,
            () => { if (!this.shopPress) this.setDecorEditMode(false); }, 264, 0, 29, COLORS.cream);
        guideAction(banner, finish, 154, 76);
        banner.active = false;
        this.buildShopEditor();

        const bottom = this.bottomHud = createUINode('BottomHud', this.hudLayer);
        wash(bottom, false);
        const nav = createUINode('BottomNav', bottom);
        const tabs = createUINode('Tabs', nav);
        const tab = (title: string, icon: string, x: number, open: () => void) => {
            const item = button(tabs, title, x, 0, 212, 113, open);
            const art = createUINode('NavIcon', item);
            const shadow = createUINode('ContactShade', art).addComponent(Graphics);
            shadow.fillColor = new Color(125, 67, 29, 28);
            shadow.ellipse(0, -31, 37, 5);
            shadow.fill();
            sprite(art, icon, 94, 74);
            const label = createLabel(item, title, 28, ink, 0, 0, true, 185);
            caption(label);
            onLayout(item, () => {
                const h = this.dockHeight;
                const s = h / 171;
                art.setScale(s, s, 1);
                art.setPosition(art.position.x, 20, 0);
                label.node.setPosition(0, -h * 0.225, 0);
                ensureUITransform(item, 212, h - 12);
            });
            return { item, art };
        };
        const decor = tab('装扮庄园', 'chair', -216, () => this.openFurnitureModal(this.activeZone));
        this.decorIcon = decor.art;
        this.decorBadgeNode = createUINode('DecorDot', decor.item);
        this.decorBadgeNode.setPosition(43, 20, 0);
        drawRoundedPanel(this.decorBadgeNode, 97, 36, 17, COLORS.cranberry, COLORS.cream, 3, false);
        this.decorBadgeLabel = createLabel(this.decorBadgeNode, '', 21, COLORS.white, 0, 0, true, 89);
        this.decorBadgeLabel.enableWrapText = false;
        tab('猫咪乐园', 'cat', 0, () => this.openCatBookModal(0));
        tab('选择关卡', 'flag', 216, () => this.openLevelSelectModal());
        const level = getLevelConfig(save.currentLevel);
        const mode = MODE_LABELS[level.mode].full;
        const play = button(bottom, 'StartShop', 0, 0, 580, 136, () => this.cbs.onPlayLevel(level.id));
        // Keep the title, printed ticket and arrow inside one continuous press target.
        // Coordinates follow the painted 800 × 186 button, between its paw seam and arrow.
        const face = sprite(play, 'play', 800, 186);
        guideAction(bottom, face, 0, 0, true);
        const heading = createLabel(face, '开始营业', 58, cream, -49, 5, true, 244);
        heading.enableOutline = true;
        heading.outlineWidth = 3;
        heading.outlineColor = new Color(178, 62, 46);
        const ticket = createUINode('LevelTicket', face);
        ticket.setPosition(167, 3, 0);
        const paperEdge = drawRoundedPanel(ticket, 154, 98, 18, cream, new Color(191, 87, 51), 2, false);
        paperEdge.fillColor = new Color(197, 129, 74, 150);
        for (let x = -61; x < 60; x += 14) paperEdge.roundRect(x, -3, 9, 2, 1);
        paperEdge.fill();
        const number = createLabel(ticket, fmt`第 ${level.id} 关`, 36, COLORS.cranberry, 0, 23, true, 135);
        number.enableWrapText = false;
        const ticketMode = isEnglish() ? ({
            shelf: 'Sort', packing: 'Pack', order_rush: 'Serve', asmr_spa: 'Spa', asmr_clean: 'Clean',
            asmr_unbox: 'Build', asmr_onsen: 'Bath', asmr_garden: 'Grow', asmr_cake: 'Bake',
        })[level.mode] : mode;
        createLabel(ticket, ticketMode, 31, ink, 0, -24, true, 138);

        // Other rooms retain the normal navigation during editing. Give “完成” priority there.
        const quietPlay = sprite(play, 'mission', 564, 96);
        sprite(quietPlay, 'flag', 57, 55, -218, 0);
        createLabel(quietPlay, '开始营业', 30, ink, -106, 0, true, 144);
        seam(quietPlay, -20, 34);
        createLabel(quietPlay, fmt`第 ${level.id} 关 · ${mode}`, 24, COLORS.textMuted, 99, 0, true, 210);
        createLabel(quietPlay, '›', 36, COLORS.binding, 227, 1);
        quietPlay.active = false;
        this.setPlayEmphasis = editing => {
            face.active = !editing;
            quietPlay.active = editing;
        };

        const card = this.goalCard = button(bottom, 'ShopObjective', 0, 0, 666, 106, () => {
            if (!this.isConstructing) this.currentGoal()?.run();
        });
        const panel = sprite(card, 'mission', 684, 120);
        this.goalArt = createUINode('GoalArt', panel);
        this.goalArt.setPosition(-255, 0, 0);
        drawRoundedPanel(this.goalArt, 80, 80, 40, new Color(255, 235, 194, 200), null, 0, false);
        this.goalTitle = createLabel(panel, '', 30, ink, -42, 20, true, 308);
        this.goalDetail = createLabel(panel, '', 24, COLORS.textMuted, -42, -20, false, 308);
        for (const line of [this.goalTitle, this.goalDetail]) {
            line.horizontalAlign = Label.HorizontalAlign.LEFT;
            line.enableWrapText = false;
        }
        this.goalBadge = createUINode('GoalPrice', panel);
        guideAction(card, this.goalBadge);
        this.goalBadge.setPosition(220, 0, 0);
        this.goalFish = sprite(this.goalBadge, 'fish', 39, 30, -55, 0);
        this.goalPrice = createLabel(this.goalBadge, '', 27, ink, 0, 0, true, 116);
        this.goalShortfall = createLabel(this.goalBadge, '', 23, COLORS.cranberry, -10, -16, true, 125);
        createLabel(this.goalBadge, '›', 37, COLORS.binding, 62, 2);
        onLayout(panel, () => {
            ensureUITransform(panel, 684, this.guideHeight - 8);
            const offset = this.guideHeight / 6;
            this.goalTitle.node.setPosition(-42, offset, 0);
            this.goalDetail.node.setPosition(-42, -offset, 0);
        });
        onLayout(bottom, m => {
            const dh = this.dockHeight;
            bottom.setPosition(0, -this.safeHalf, 0);
            this.syncGoalCard();
            tabs.setPosition(0, dh / 2, 0);
            play.setPosition(0, dh + this.playHeight / 2, 0);
            const width = 574 + 42 * Math.min(1, m.spare / 140);
            const scale = width / 800;
            const height = Math.min(186 * scale, this.playHeight - 9);
            face.setScale(scale, scale, 1);
            ensureUITransform(face, 800, height / scale);
            ensureUITransform(play, width - 16, height);
            if (this.goalCard) {
                this.goalCard.setPosition(0, dh + this.playHeight + this.guideHeight / 2, 0);
                ensureUITransform(this.goalCard, 666, this.guideHeight - 8);
            }
        });
        this.refreshCurrency();
    }

    private buildShopEditor(): void {
        const tools = this.editTools = createUINode('ShopEditor', this.hudLayer);
        const panel = this.shopDock(tools);
        const picker = this.dockRow(panel, 49);
        this.editSample = createUINode('SelectedPiece', picker);
        this.editSample.setPosition(-148, 0, 0);
        this.editHint = createLabel(picker, '', 32, COLORS.textDark, 55, 20, true, 292);
        this.editDetail = createLabel(picker, '', 24, COLORS.textMuted, 55, -24, false, 292);
        for (const step of [-1, 1]) {
            const arrow = createUINode(step < 0 ? 'Prev' : 'Next', picker);
            arrow.setPosition(step * 262, 0, 0);
            createSpriteNode(arrow, HOME_ART + 'pill', 86, 74);
            const chevron = createUINode('Arrow', arrow).addComponent(Graphics);
            chevron.strokeColor = COLORS.outline;
            chevron.lineWidth = 6;
            chevron.moveTo(-step * 6, 14);
            chevron.lineTo(step * 8, 0);
            chevron.lineTo(-step * 6, -14);
            chevron.stroke();
            touchTarget(arrow, 90, 80);
            bindButtonPress(arrow, () => {
                if (this.shopPress) return;
                const owned = SaveManager.instance.data.ownedFurniture;
                const list = FURNITURE_LIST.filter(f => f.zone === 'shop' && owned.includes(f.id));
                if (!list.length) return;
                const current = this.editTarget ? list.indexOf(this.editTarget) : step > 0 ? -1 : 0;
                const f = list[(current + step + list.length) % list.length];
                const node = this.mapDecorLayer.getChildByName(f.id);
                if (node) this.selectShopPiece(f, node);
            });
        }
        const controls = this.dockRow(panel, -54);
        this.editUndo = createCozyButton(controls, '撤销', 112, 78, COLORS.woodSlot, () => {
            if (!this.shopPress && this.shopEdits.undo(SaveManager.instance.data)) this.applyShopEdit();
        }, -247, 0, 25).addComponent(UIOpacity);
        this.editStyle = createCozyButton(controls, '选造型', 143, 78, COLORS.cranberry, () => {
            if (this.editTarget && !this.shopPress) this.previewStyle(this.editTarget);
        }, -106, 0, 26, COLORS.cream).addComponent(UIOpacity);
        this.resetPiece = createCozyButton(controls, '单件归位', 148, 78, COLORS.woodSlot, () => {
            if (!this.shopPress && this.editTarget?.draggable &&
                this.shopEdits.reset(SaveManager.instance.data, this.editTarget.id)) this.applyShopEdit();
        }, 52, 0, 24).addComponent(UIOpacity);
        createCozyButton(controls, '恢复推荐', 168, 78, COLORS.woodSlot, () => {
            if (this.shopPress) return;
            const save = SaveManager.instance.data;
            if (!Object.keys(SHOP_SET).some(id => save.furniturePos[id])) {
                spawnFloatText(this.fxLayer, '当前已是推荐布局', 0, 160, COLORS.textDark, 26);
                return;
            }
            const panel = this.createModalFrame('恢复推荐布局？', 588, 364);
            createLabel(panel, '仅重置杂货铺里的家具位置', 29, COLORS.textDark, 0, 39, true, 550);
            createLabel(panel, '保留造型和墙地，本次摆设可撤销', 22, COLORS.textMuted, 0, -13, false, 540);
            createCozyButton(panel, '取消', 216, 80, COLORS.warmPanel, () => this.dismissModal(), -124, -108);
            createCozyButton(panel, '确认恢复', 216, 80, COLORS.gold, () => {
                this.closeModals();
                if (this.shopEdits.reset(save)) {
                    this.editTarget = null;
                    this.applyShopEdit();
                }
            }, 124, -108);
        }, 221, 0, 24);
        tools.active = false;
    }

    private applyShopEdit(): void {
        SaveManager.instance.save();
        this.renderManorWorld();
        this.updateEditTools();
    }

    private selectShopPiece(f: FurnitureDef, node: Node): void {
        this.editOutline?.destroy();
        this.editTarget = f;
        this.editOutline = this.furnitureFocus(node);
        this.updateEditTools();
    }

    private furnitureFocus(node: Node): Node {
        const outline = createUINode('Selection', node);
        onLayout(outline, () => {
            const { width, height } = node.getComponent(UITransform)!;
            const x = width / 2 + 3;
            const y = height / 2 + 3;
            const g = drawRoundedPanel(outline, x * 2, y * 2, 24, new Color(255, 210, 127, 16),
                new Color(255, 241, 201, 164), 3, false);
            // Light edging keeps the four corner marks legible against both pale and dark wood.
            for (const outer of [true, false]) {
                g.strokeColor = outer ? COLORS.cream : new Color(201, 98, 44);
                g.lineWidth = outer ? 11 : 6;
                for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
                    g.moveTo(sx * (x - 36), sy * y);
                    g.quadraticCurveTo(sx * x, sy * y, sx * x, sy * (y - 36));
                    g.stroke();
                }
            }
        });
        return outline;
    }

    private updateEditTools(): void {
        const f = this.editTarget;
        const style = f && (f.styles[SaveManager.instance.data.furnitureStyleIndex[f.id]] || f.styles[0]);
        const texture = style?.texture || HOME_ART + 'cat';
        if (this.editSampleTexture !== texture) {
            const button = this.editStyle.node;
            drawButtonFace(button, 143, 78, f ? COLORS.cranberry : COLORS.woodSlot, false);
            button.getComponentInChildren(Label)!.color = f ? COLORS.cream : COLORS.textDark;
            touchTarget(button, 143, 78);
            this.editSample.destroyAllChildren();
            this.editSampleTexture = texture;
            const scale = f ? Math.min(105 / f.width, 80 / f.height) : 1;
            createSpriteNode(this.editSample, texture, f ? f.width * scale : 86, f ? f.height * scale : 68);
        }
        this.editHint.string = tr(f ? f.name : '选一件家具');
        this.editDetail.string = tr(f && style ? tr(style.name) + tr(f.draggable ? ' · 可拖动' : ' · 位置固定') : '轻点家具或用箭头切换');
        this.editUndo.opacity = this.shopEdits.canUndo ? 255 : 120;
        this.editStyle.opacity = f ? 255 : 135;
        this.resetPiece.opacity = f?.draggable && SaveManager.instance.data.furniturePos[f.id] ? 255 : 120;
    }

    private setDecorEditMode(on: boolean, selected?: FurnitureDef, edits = new ShopEdits()): void {
        this.cancelGesture();
        this.clearQuickPopover();
        if (selected) this.activeZone = selected.zone;
        if (on) {
            this.focusZone(this.activeZone, false);
            this.refreshRooms(true);
        }
        this.decorEditMode = on;
        this.editTarget = selected || null;
        this.shopEdits = edits;
        const shop = this.activeZone === 'shop';
        this.editTools.active = on && shop;
        this.setPlayEmphasis(on && !shop);
        this.bottomHud.active = !this.editTools.active;
        fadeIn(this.editTools.active ? this.editTools : this.bottomHud);
        const zone = MANOR_ZONES.find(z => z.id === this.activeZone)!;
        this.editTitle.string = fmt`${zone.name} · 自由摆设`;
        this.editInstruction.string = tr(shop ? '轻点选中，拖动摆放' : '拖动移位，轻点换造型');
        this.updateEditTools();
        if (this.editBanner) this.editBanner.active = on;
        if (this.row2Group) this.row2Group.active = !on;
        this.syncGoalCard();
        this.renderManorWorld();
    }

    private updateZoneTabVisuals(): void {
        const z = MANOR_ZONES.find(x => x.id === this.activeZone) || MANOR_ZONES[0];
        this.syncGoalCard();
        this.overviewFocus?.setPosition(z.centerX, z.centerY, 0);
        if (this.overviewName) this.overviewName.string = tr(z.name);
        if (this.zoneLocLabel) {
            this.zoneLocLabel.string = isEnglish() && z.id === 'shop' ? 'Shop' : tr(z.name);
        }
    }

    private rewardTabs(): ('checkin' | 'tasks' | 'chests' | 'challenge')[] {
        const m = SaveManager.instance;
        const ready: ('checkin' | 'tasks' | 'chests')[] = [];
        if (m.canClaimTodayCheckIn()) ready.push('checkin');
        if (m.getClaimableTaskCount()) ready.push('tasks');
        if (m.getNextClaimableChest()) ready.push('chests');
        return ready;
    }

    private canBuild(f: FurnitureDef): boolean {
        const d = SaveManager.instance.data;
        return d.fish >= f.cost && !d.ownedFurniture.includes(f.id) && this.isZoneUnlocked(f.zone);
    }

    private markReady(parent: Node, x: number, y: number): void {
        const dot = createUINode('Ready', parent);
        dot.setPosition(x, y, 0);
        drawRoundedPanel(dot, 20, 20, 9, COLORS.cranberry, COLORS.cream, 2, false);
    }

    private get spins(): number {
        return Math.floor(SaveManager.instance.data.stars / SaveManager.spinCost);
    }

    public refreshCurrency(): void {
        const save = SaveManager.instance.data;
        if (this.fishLabel) {
            this.fishLabel.string = String(save.fish);
            this.buildMarkers.forEach(({ price }, f) => {
                price.color = save.fish >= f.cost ? COLORS.leafInk : COLORS.textMuted;
            });
        }
        if (this.gemLabel) this.gemLabel.string = `${save.gems}`;
        if (this.streakLabel) this.streakLabel.string = fmt`${save.winStreak} 连胜`;

        if (this.rankLabel) {
            const p = SaveManager.instance.getProsperityInfo();
            this.rankLabel.string = fmt`繁华 Lv.${p.level}`;
        }

        if (this.activityBadgeNode) this.activityBadgeNode.active = this.rewardTabs().length > 0;
        if (this.funBadgeNode && this.funBadgeLabel) {
            const ready = SaveManager.instance.getReadyGardenCount();
            const spin = this.spins > 0;
            this.funBadgeNode.active = ready > 0 || spin;
            this.gardenIcon.setPosition(this.funBadgeNode.active ? -24 : 0, 17, 0);
            const message = ready && spin ? '可扭\n可收' : ready ? '可收' : '可扭';
            if (tr(message) !== this.funBadgeLabel.string) {
                drawRoundedPanel(this.funBadgeNode, 58, ready && spin ? 60 : 34, 15, COLORS.cranberry, COLORS.cream, 3, false);
                this.funBadgeLabel.string = tr(message);
            }
        }
        if (this.decorBadgeNode && this.decorBadgeLabel) {
            const { count } = renovationOptions(save);
            this.decorBadgeNode.active = count > 0;
            this.decorIcon?.setPosition(count > 0 ? -53 : 0, 20, 0);
            this.decorBadgeLabel.string = fmt`${count}件可选`;
        }

        this.updateZoneTabVisuals();
    }

    private closeModals(): void {
        AudioManager.instance.clearEffects('popup');
        this.modalFrame = null;
        this.lastSpin = undefined;
        this.modalLayer.destroyAllChildren();
        this.modalLayer.removeAllChildren();
        this.syncGoalCard();
    }

    private dismissModal(): void {
        const frame = this.modalFrame;
        if (!frame || frame.closing) return;
        frame.closing = true;
        cancelButtonPress();
        AudioManager.instance.clearEffects('popup');
        const shield = createUINode('Closing', frame.mask);
        onLayout(shield, m => ensureUITransform(shield, m.fullW, m.fullH));
        shield.addComponent(BlockInputEvents);
        Tween.stopAllByTarget(frame.panel);
        tween(frame.panel).to(0.12, { scale: new Vec3(0.95, 0.95, 1) }, { easing: 'quadIn' }).start();
        const fade = frame.mask.getComponent(UIOpacity)!;
        Tween.stopAllByTarget(fade);
        tween(fade).to(0.12, { opacity: 0 }).call(() => {
            if (this.modalFrame === frame) this.closeModals();
            else if (frame.mask.isValid) frame.mask.destroy();
        }).start();
    }

    private createModalFrame(title: string, w = 656, h = 890, icon?: string): Node {
        this.cancelGesture();
        cancelButtonPress();
        this.clearQuickPopover();
        const key = [title, w, h, icon].join('|');
        const current = this.modalFrame;
        if (current && !current.closing && current.key === key) {
            // Keep the dimmer, paper border, title and close target stationary.
            current.body.active = false;
            current.body.destroy();
            const body = current.body = createUINode('PageContent', current.panel);
            ensureUITransform(body, w, h);
            const fade = body.addComponent(UIOpacity);
            fade.opacity = 186;
            tween(fade).to(0.12, { opacity: 255 }, { easing: 'quadOut' }).start();
            return body;
        }
        // Let the next sheet cover the last one while it fades out.
        if (current) this.dismissModal();
        else this.closeModals();

        if (!current) AudioManager.instance.playSfx('sfx_paper');
        const mask = createUINode('ModalMask', this.modalLayer);
        drawRoundedPanel(mask, 720, 1280, 0, new Color(40, 28, 20, 160), null, 0, false);
        mask.addComponent(BlockInputEvents);
        const fade = mask.addComponent(UIOpacity);
        fade.opacity = 60;
        tween(fade).to(0.15, { opacity: 255 }, { easing: 'quadOut' }).start();
        const panel = createUINode('ModalPanel', mask);
        // Keep the binding outside the content rectangle so compact dialogs retain their clearance.
        drawResultFrame(panel, h + 20, w + 20);
        const y = h / 2 - 52;
        createSpriteNode(panel, HOME_ART + 'mission', w - 186, 78, 0, y);
        createSpriteNode(panel, icon || 'textures/a2/bow', 82, 82, -w / 2 + 56, y);
        createLabel(panel, title, 36, COLORS.textDark, 0, y + 1, true, w - 258);

        this.closeButton(panel, w / 2 - 64, y, () => this.dismissModal());
        panel.setScale(0.94, 0.94, 1);
        tween(panel).to(0.18, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
        const body = createUINode('PageContent', panel);
        ensureUITransform(body, w, h);
        this.modalFrame = { key, mask, panel, body, closing: false };
        return body;
    }

    private paperCard(parent: Node, name: string, x: number, y: number, w: number, h: number,
        state: 'plain' | 'ready' | 'selected' | 'muted' = 'plain'): Node {
        const card = createUINode(name, parent);
        card.setPosition(x, y, 0);
        const ready = state === 'ready';
        const selected = state === 'selected';
        const fill = ready ? new Color(255, 238, 195) : selected ? new Color(228, 244, 221)
            : state === 'muted' ? new Color(242, 232, 218) : new Color(255, 252, 242);
        const edge = ready ? new Color(220, 140, 62) : selected ? new Color(107, 165, 117) : COLORS.seam;
        const g = drawRoundedPanel(card, w, h, 22, fill, edge, ready || selected ? 4 : 2, false);
        g.strokeColor = new Color(194, 131, 80, 36);
        g.lineWidth = 4;
        g.moveTo(-w / 2 + 20, -h / 2 + 4);
        g.lineTo(w / 2 - 20, -h / 2 + 4);
        g.stroke();
        return card;
    }

    private paperTab(panel: Node, label: string, i: number, count: number, y: number, active: boolean,
        select: () => void, ready = false): void {
        const pitch = 600 / count;
        const w = pitch - 10;
        const tab = createCozyButton(panel, label, w, 66, active ? COLORS.cranberry : COLORS.woodSlot,
            () => { if (!active) select(); }, (i - (count - 1) / 2) * pitch, y, 24, active ? COLORS.cream : COLORS.textDark, !active);
        if (ready) this.markReady(tab, w / 2 - 6, 26);
    }

    private note(parent: Node, text: string, x: number, y: number, w: number, lines = 2): void {
        const label = createLabel(parent, text, 23, COLORS.textDark, x, y, false, w);
        label.enableWrapText = true;
        label.horizontalAlign = Label.HorizontalAlign.LEFT;
        ensureUITransform(label.node, w, lines * label.lineHeight + 4);
    }

    // ==================== 1. ON-MAP 3-STYLE RENOVATION MODAL ====================
    private openQuickRenovateModal(f: FurnitureDef): void {
        if (f.id === 'furn_rug') {
            this.openRugPicker(f);
            return;
        }
        const panel = this.createModalFrame(fmt`建造 · ${f.name}`, 656, 1110, 'textures/asmr/build_hammer');
        const save = SaveManager.instance.data;
        const attractCat = CATS.find(c => c.id === f.attractCatId);
        let chosenStyleIdx = 0;

        // Use the room's painted floor as a stage, keeping the furniture silhouette clear.
        const stage = createUINode('FurnitureStage', panel);
        stage.setPosition(0, 239, 0);
        drawModalTray(stage, 390);
        const scene = createUINode('RoomWindow', stage);
        ensureUITransform(scene, 542, 330);
        scene.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
        const room = f.zone === 'shop' ? HOME_ART + 'room' : ROOM_ART[f.zone]?.texture;
        if (room) createSpriteNode(scene, room, 542, 697, 0, f.draggable ? 101 : -40);
        const x = attractCat ? -99 : 0;
        const scale = Math.min((attractCat ? 302 : 424) / f.width, 248 / f.height);
        const w = f.width * scale;
        const h = f.height * scale;
        const y = f.draggable ? h / 2 - 112 : 160 - h / 2;
        if (f.draggable) {
            const shadow = createUINode('Shadow', scene).addComponent(Graphics);
            shadow.fillColor = new Color(92, 49, 22, 44);
            shadow.ellipse(x, -108, w * 0.48, 12);
            shadow.fill();
        }
        const preview = createUINode('StylePreview', scene);
        preview.setPosition(x, y, 0);
        const samples = f.styles.map(style => createSpriteNode(preview, style.texture, w, h));
        if (attractCat) {
            createSpriteNode(scene, 'textures/furniture/furn_rug_s0', 197, 75, 151, -99);
            createSpriteNode(scene, attractCat.texture, 158, 158, 151, -19);
        }
        const owned = save.ownedFurniture.length;
        const milestone = renovationMilestone(owned);
        const benefit = milestone?.remaining === 1 ? fmt`建好即可开启${milestone.target}`
            : fmt`建好后 · ${progressHint(owned + 1)}`;
        const welcome = attractCat && (save.unlockedCats.includes(attractCat.id)
            ? fmt`${attractCat.breed}「${attractCat.name}」已入住`
            : fmt`${attractCat.breed}「${attractCat.name}」将入住`);
        createLabel(panel, welcome || benefit, 27, COLORS.leafInk, 0, -3, true, 560);

        const choices = createUINode('BuildStyles', panel);
        choices.setPosition(0, -130, 0);
        const desc = createLabel(panel, '', 24, COLORS.textMuted, 0, -249, false, 548);
        this.furnitureSamples(choices, f, 0, index => {
            samples.forEach((node, i) => node.active = i === index);
            desc.string = tr(f.styles[index].desc);
            if (chosenStyleIdx === index) return;
            chosenStyleIdx = index;
            Tween.stopAllByTarget(preview);
            preview.setScale(0.96, 0.96, 1);
            tween(preview).to(0.16, { scale: new Vec3(1, 1, 1) }, { easing: 'quadOut' }).start();
        });

        const canAfford = save.fish >= f.cost;
        const gift = furnitureGift(f);
        const note = gift ? fmt`通关第 ${gift.id} 关免费获得 · 已建造不重复赠送` : attractCat ? benefit : '';
        if (note) createLabel(panel, note, 24, gift ? COLORS.leafInk : COLORS.textMuted, 0, -321, !!gift, 560);
        const balance = canAfford ? fmt`建造后剩余 ${save.fish - f.cost}` : fmt`已有 ${save.fish} / ${f.cost}`;
        const purse = createSpriteNode(panel, HOME_ART + 'mission', 364, 70, 0, note ? -379 : -353);
        createSpriteNode(purse, HOME_ART + 'fish', 48, 38, -129, 0);
        createLabel(purse, balance, 26, COLORS.textDark, 25, 1, true, 246);
        if (gift) {
            const next = Math.min(save.maxUnlockedLevel, gift.id);
            if (canAfford) createCozyButton(panel, fmt`建造 · ${f.cost} 鱼干`, 240, 88, COLORS.woodSlot,
                () => this.confirmConstruction(f, chosenStyleIdx), -134, -471, 26);
            const free = createCozyButton(panel, next === gift.id ? fmt`去第 ${next} 关领取` : fmt`先闯第 ${next} 关`,
                canAfford ? 252 : 484, 88, COLORS.cranberry, () => this.cbs.onPlayLevel(next),
                canAfford ? 128 : 0, -471, 28, COLORS.cream);
            guideAction(panel, free, canAfford ? 252 : 484, 88);
            return;
        }
        const build = createCozyButton(panel, canAfford ? fmt`建造 · ${f.cost} 鱼干` : fmt`还差 ${f.cost - save.fish} 鱼干 · 去闯关`,
            484, 88, canAfford ? COLORS.cranberry : COLORS.gold,
            () => this.confirmConstruction(f, chosenStyleIdx), 0, -471, 29, canAfford ? COLORS.cream : COLORS.textDark);
        guideAction(panel, build, 484, 88);
    }

    private confirmConstruction(f: FurnitureDef, style: number): void {
        const save = SaveManager.instance.data;
        if (this.isConstructing || save.ownedFurniture.indexOf(f.id) !== -1) return;
        if (save.fish < f.cost) {
            this.cbs.onPlayLevel(save.currentLevel);
            return;
        }
        const res = SaveManager.instance.buyFurniture(f.id, style);
        if (!res.ok) return;
        this.closeModals();
        this.refreshCurrency();
        this.playConstructionSequence(f, res.unlockedCat, res.newlyUnlockedZone);
    }

    private openRugPicker(rug: FurnitureDef): void {
        const panel = this.createModalFrame('给云朵挑块地毯', 654, 998);
        const fish = SaveManager.instance.data.fish;
        const stage = createUINode('RugPreview', panel);
        stage.setPosition(0, 212, 0);
        drawModalTray(stage, 334);
        const floor = createSpriteNode(stage, HOME_ART + 'boards', 534, 142, 0, -61);
        const previews = rug.styles.map(style => createSpriteNode(floor, style.texture, 366, 138));
        createSpriteNode(stage, HOME_ART + 'cloudSit', 178, 188, 0, 38);
        for (const side of [-1, 1]) {
            createSpriteNode(stage, 'textures/a2/glint', 55, 55, side * 142, 56 + side * 21);
        }
        // Load both residents while the player chooses a style.
        for (const name of ['shopHome/orangeSit', 'shopHome/orangeHi', 'shopHome/cloudHi',
            'a3/cat_ragdoll_step_a', 'a3/cat_ragdoll_step_b']) {
            AssetManager.loadSpriteFrame('textures/' + name, () => {});
        }

        const choices = createUINode('RugStyles', panel);
        choices.setPosition(0, -68, 0);
        this.furnitureSamples(choices, rug, this.rugDraft.style, index => {
            this.rugDraft.style = index;
            previews.forEach((node, i) => node.active = i === index);
        });
        createLabel(panel, '铺好地毯，云朵就来住啦！', 28, COLORS.leafInk, 0, -212, true, 540);
        const button = createSpriteNode(panel, HOME_ART + 'play', 526, 130, 0, -348);
        createLabel(button, fish >= rug.cost ? '铺好地毯' : '去闯关', 39, COLORS.cream, 16, 17, true);
        const cost = fish >= rug.cost ? fmt`花 ${rug.cost} 鱼干 · 还剩 ${fish - rug.cost}` : fmt`还差 ${rug.cost - fish} 鱼干`;
        createLabel(button, cost, 24, COLORS.cream, 16, -24, true, 346);
        bindButtonPress(button, () => this.confirmConstruction(rug, this.rugDraft.style));
        guideAction(panel, button, 526, 130, true);
    }

    // ==================== 1B. v7 MINIMALIST HUBS (12-ZONE PICKER, SETTINGS, ACTIVITY, FUN) ====================
    private manorProgress(panel: Node, icon: string, title: string, detail: string, fraction: number, y = 354): void {
        const tray = createUINode('ManorProgress', panel);
        tray.setPosition(0, y, 0);
        drawModalTray(tray, 198);
        createSpriteNode(tray, icon, 120, 120, -202, 0);
        createLabel(tray, title, 32, COLORS.textDark, 66, 43, true, 386);
        createLabel(tray, detail, 24, COLORS.textMuted, 66, -7, false, 390);
        const bar = createUINode('Progress', tray);
        bar.setPosition(66, -50, 0);
        const g = drawRoundedPanel(bar, 368, 15, 7, COLORS.woodSlot, COLORS.wood, 2, false);
        if (fraction > 0) {
            const width = 368 * fraction;
            g.fillColor = new Color(99, 159, 123);
            g.roundRect(-184, -7.5, width, 15, Math.min(7, width / 2));
            g.fill();
        }
    }

    private openZonePickerModal(): void {
        const panel = this.createModalFrame('庄园导览', 654, 1140, HOME_ART + 'map');
        const manager = SaveManager.instance;
        const owned = manager.data.ownedFurniture.length;
        const openCount = manager.getUnlockedZoneCount();
        const count = MANOR_ZONES.length;
        const detail = owned >= FURNITURE_LIST.length ? fmt`${owned} 件家具已集齐`
            : fmt`家具 ${owned}/${FURNITURE_LIST.length} · ${progressHint(owned)}`;
        this.manorProgress(panel, HOME_ART + 'cloudHi', fmt`已开放 ${openCount} / ${count} 区`, detail, openCount / count);

        MANOR_ZONES.forEach((z, idx) => {
            const cx = (idx % 3 - 1) * 202;
            const cy = 155 - Math.floor(idx / 3) * 160;
            const open = this.isZoneUnlocked(z.id);
            const active = this.activeZone === z.id;
            const card = this.paperCard(panel, `ZonePick_${z.id}`, cx, cy, 186, 142,
                active ? 'selected' : open ? 'plain' : 'muted');
            if (open) {
                createSpriteNode(card, z.icon, 74, 74, active ? -21 : 0, 22);
                createLabel(card, z.name, 26, active ? COLORS.leafInk : COLORS.textDark, 0, -38, true, 166);
                if (active) createLabel(card, '当前', 22, COLORS.leafInk, 51, 31, true, 55);
            } else {
                // Give longer English names the full card width, clear of the lock.
                const stacked = isEnglish();
                createSpriteNode(card, 'textures/a2/lock', 34, 34, stacked ? 0 : -60, stacked ? 42 : 24);
                createLabel(card, z.name, 25, COLORS.textMuted, stacked ? 0 : 20, stacked ? 0 : 24, true, stacked ? 170 : 126);
                createLabel(card, fmt`差 ${z.unlockFurnitureCount - owned} 件家具`, 22, COLORS.textMuted, 0, stacked ? -39 : -26, false, 170);
            }
            touchTarget(card, 186, 142);
            bindButtonPress(card, () => {
                this.dismissModal();
                this.focusZone(z.id, true);
            });
        });

        createCozyButton(panel, '查看庄园全景', 448, 78, COLORS.mint, () => {
            this.dismissModal();
            this.setMapZoom(this.MIN_ZOOM, true, 0, 0);
        }, 0, -478, 28);
    }

    public openSettingsToolsModal(): void {
        const tools: Array<['Language' | 'Photo' | 'Subsidy' | 'Guide', string, string, string, Color, () => void]> = [];
        tools.push(['Language', '语言',
            isEnglish() ? 'English' : '简体中文', isEnglish() ? '简体中文' : 'English', COLORS.mint,
            () => { if (this.canUsePanel(panel)) this.cbs.onSwitchLanguage(); }]);
        tools.push(['Photo', '庄园拍立得', '隐藏菜单，拖动取景',
            '去拍照', COLORS.woodSlot, () => this.enterPolaroidMode()]);
        if (REWARDED_ADS_ENABLED) {
            tools.push(['Subsidy', '庄园补贴', '可领 45 鱼干', '看广告', COLORS.gold, () => {
                this.closeModals();
                this.cbs.onWatchAd('庄园补贴 · 45 鱼干', () => {
                    SaveManager.instance.addFish(45);
                    this.refreshCurrency();
                    rewardShine(this.fxLayer, 0, 410, 118, true);
                    spawnFloatText(this.fxLayer, '鱼干 +45', 0, 410, COLORS.textDark, 24);
                });
            }]);
        }
        tools.push(['Guide', '玩法指南', '闯关、装扮与心愿',
            '翻一翻', COLORS.woodSlot, () => this.openHowToPlayModal()]);
        const height = 606 + 150 * tools.length;
        const top = height / 2;
        const panel = this.createModalFrame('设置', 654, height, HOME_ART + 'gear');
        const save = SaveManager.instance.data;
        // The entire row owns the press, including its painted action label.
        const option = (row: Node, title: string, desc: string, action: string, fill: Color, run: () => void) => {
            createLabel(row, title, 29, COLORS.textDark, -37, 24, true, 252).horizontalAlign = Label.HorizontalAlign.LEFT;
            createLabel(row, desc, 23, COLORS.textMuted, -37, -24, false, 252).horizontalAlign = Label.HorizontalAlign.LEFT;
            const tag = createUINode('Action', row);
            tag.setPosition(194, 0, 0);
            drawButtonFace(tag, 154, 72, fill, false);
            createLabel(tag, action, 25, COLORS.textDark, 0, 2, true, 142);
            bindButtonPress(row, run);
        };

        const sound = this.paperCard(panel, 'SoundMode', 0, top - 299, 592, 368);
        const switches = [
            { key: 'music', title: '背景音乐' },
            { key: 'effects', title: '游戏音效' },
            { key: 'pure', title: '纯 ASMR' },
        ] as const;
        const refresh: (() => void)[] = [];
        switches.forEach(({ key, title }, i) => {
            const row = createUINode(key, sound);
            row.setPosition(0, (1 - i) * 118, 0);
            touchTarget(row, 574, 114);
            if (i) {
                const rule = createUINode('Seam', sound).addComponent(Graphics);
                rule.lineWidth = 2;
                rule.strokeColor = new Color(176, 124, 77, 70);
                rule.moveTo(-259, row.position.y + 59);
                rule.lineTo(259, row.position.y + 59);
                rule.stroke();
            }
            settingsIcon(row, key);
            createLabel(row, title, 29, COLORS.textDark, -13, 21, true, 300).horizontalAlign = Label.HorizontalAlign.LEFT;
            const desc = createLabel(row, '', 24, COLORS.textMuted, isEnglish() ? -27 : -13, -21, false, isEnglish() ? 272 : 300);
            desc.horizontalAlign = Label.HorizontalAlign.LEFT;
            const track = createUINode('Track', row);
            track.setPosition(194, 0, 0);
            const knob = createUINode('Knob', track);
            drawRoundedPanel(knob, 48, 48, 24, COLORS.cream, COLORS.seam, 2, false);
            const state = createLabel(track, '', 24, COLORS.textDark);
            refresh.push(() => {
                const pure = save.asmrPureMode && save.sfxEnabled;
                const music = save.bgmEnabled && !save.asmrPureMode;
                const on = key === 'music' ? music : key === 'effects' ? save.sfxEnabled : pure;
                desc.string = tr(key === 'music' ? (pure ? '纯 ASMR 中已暂停' : '庄园与关卡配乐')
                    : key === 'effects' ? (pure ? '操作、猫咪与奖励' : '操作、猫咪与环境声')
                    : pure ? '关闭后恢复原设置' : '只听音效，暂停环境声');
                drawRoundedPanel(track, 136, 63, 31, on ? new Color(177, 222, 187) : COLORS.oat,
                    on ? COLORS.leafInk : COLORS.seam, 2, false);
                knob.setPosition(on ? 36 : -36, 0, 0);
                state.string = tr(on ? '已开' : '已关');
                state.color = on ? COLORS.leafInk : COLORS.textMuted;
                state.node.setPosition(on ? -24 : 24, 0, 0);
            });
            bindButtonPress(row, () => {
                if (!this.canUsePanel(panel)) return;
                SaveManager.instance.toggleSound(key);
                AudioManager.instance.refreshBgm();
                for (const paint of refresh) paint();
                if (save.sfxEnabled) AudioManager.instance.playSfx('sfx_btn');
            }, false);
        });
        for (const paint of refresh) paint();

        tools.forEach(([id, title, desc, action, fill, run], index) => {
            const row = this.paperCard(panel, id, 0, top - 569 - 150 * index, 592, 134);
            if (id === 'Subsidy') createSpriteNode(row, 'textures/a5/goods_fish_bag', 78, 78, -226, 0);
            else settingsIcon(row, id);
            touchTarget(row, 592, 134);
            option(row, title, desc, action, fill, run);
        });
        createLabel(panel, '双指捏合可缩放庄园', 24, COLORS.textMuted, 0, 65 - top, false, 546);
    }

    private openActivityHubModal(tab: ActivityTab = 'checkin'): void {
        if (tab === 'tasks') {
            this.openDailyTasksModal();
        } else if (tab === 'chests') {
            this.openMilestoneChestsModal();
        } else {
            this.openDailyEventsModal(tab);
        }
    }

    private funPanel(garden: boolean): Node {
        this.funTab = garden ? 'garden' : 'gacha';
        const panel = this.createModalFrame('扭蛋花园', 654, 1160, HOME_ART + 'garden');
        const ripe = SaveManager.instance.getReadyGardenCount();
        this.paperTab(panel, garden && this.spins ? fmt`星愿扭蛋 · ${this.spins} 次` : '星愿扭蛋', 0, 2, 434, !garden,
            () => this.openStarGachaModal(), garden && this.spins > 0);
        this.paperTab(panel, !garden && ripe ? fmt`魔法花园 · 可收 ${ripe} 盆` : '魔法花园', 1, 2, 434, garden,
            () => this.openMagicGardenModal(), !garden && ripe > 0);
        return panel;
    }

    private openFunHubModal(tab: 'gacha' | 'garden' = 'gacha'): void {
        if (tab === 'garden') {
            this.openMagicGardenModal();
        } else {
            this.openStarGachaModal();
        }
    }

    private addActivityHubTabs(panel: Node, active: ActivityTab): void {
        this.activityOpened = true;
        this.activityTab = active;
        const ready = this.rewardTabs();
        const labels = ['签到', '挑战', '任务', '宝箱'];
        (['checkin', 'challenge', 'tasks', 'chests'] as const).forEach((id, i) =>
            this.paperTab(panel, labels[i], i, labels.length, 404, id === active,
                () => this.openActivityHubModal(id), id !== active && ready.includes(id)));
    }

    private catalogTab(panel: Node, label: string, i: number, count: number, y: number, active: boolean,
        select: () => void, ready = false): void {
        const pitch = 600 / count;
        const tab = createCozyButton(panel, label, pitch - 10, 62, active ? COLORS.cranberry : COLORS.cream,
            () => { if (!active) select(); }, (i - (count - 1) / 2) * pitch, y, 25,
            active ? COLORS.cream : COLORS.textMuted, true);
        if (ready) this.markReady(tab, pitch / 2 - 13, 24);
    }

    private zoneTabs(panel: Node, selected: ManorZoneId, top: number, select: (id: ManorZoneId) => void, catalog = false): void {
        MANOR_ZONES.forEach((zone, i) => {
            const active = zone.id === selected;
            const open = this.isZoneUnlocked(zone.id);
            const tab = createUINode(zone.id, panel);
            tab.setPosition((i % 4 - 1.5) * 152, top - Math.floor(i / 4) * 88, 0);
            drawRoundedPanel(tab, 142, 64, 21, active ? COLORS.gold : open ? COLORS.warmPanel : COLORS.oat,
                active ? COLORS.binding : COLORS.seam, active ? 3 : 2, false);
            if (!open) createSpriteNode(tab, 'textures/a2/lock', 30, 32, -49, 1);
            createLabel(tab, zone.name, 24, open || active ? COLORS.textDark : COLORS.textMuted,
                open ? 0 : 15, 0, true, open ? 126 : 98);
            touchTarget(tab, 142, 64);
            bindButtonPress(tab, () => select(zone.id));
            if (catalog && FURNITURE_LIST.some(f => f.zone === zone.id && this.canBuild(f))) this.markReady(tab, 62, 28);
        });
    }

    private roomSelector(panel: Node, zoneTab: ManorZoneId, y: number, catalog: boolean,
        select: (id: ManorZoneId) => void): void {
        const zDef = MANOR_ZONES.find(z => z.id === zoneTab)!;
        const room = createUINode('RoomSelector', panel);
        room.setPosition(-154, y, 0);
        drawRoundedPanel(room, 292, 74, 24, COLORS.woodSlot, COLORS.seam, 2, false);
        createSpriteNode(room, zDef.icon, 54, 54, -103, 0);
        createLabel(room, zDef.name, 29, COLORS.textDark, 6, 0, true, 158);
        const arrow = createLabel(room, '▾', 34, COLORS.textMuted, 107, 0);
        if (catalog && FURNITURE_LIST.some(f => f.zone !== zoneTab && this.canBuild(f))) this.markReady(room, 135, 29);
        touchTarget(room, 292, 74);

        let choices: Node | undefined;
        bindButtonPress(room, () => {
            if (choices) {
                choices.active = !choices.active;
                arrow.string = choices.active ? '▴' : '▾';
                return;
            }
            arrow.string = '▴';
            choices = createUINode('RoomChoices', panel);
            const shade = createUINode('Dismiss', choices);
            const top = y - 58;
            const bottom = -panel.getComponent(UITransform)!.height / 2 + 20;
            shade.setPosition(0, (top + bottom) / 2, 0);
            drawRoundedPanel(shade, 620, top - bottom, 24, new Color(69, 42, 24, 110), null, 0, false);
            shade.addComponent(BlockInputEvents);
            const dismiss = () => {
                if (choices) choices.active = false;
                arrow.string = '▾';
            };
            shade.on(Node.EventType.TOUCH_END, dismiss);
            const menu = createUINode('Rooms', choices);
            menu.setPosition(0, y - 210, 0);
            drawPaperPanel(menu, 622, 302, 24);
            menu.addComponent(BlockInputEvents);
            this.zoneTabs(menu, zoneTab, 88, id => {
                dismiss();
                if (catalog || id !== zoneTab) select(id);
            }, catalog);
        });
    }

    private openFurnitureModal(zoneTab: ManorZoneId = 'shop'): void {
        const panel = this.createModalFrame('装扮庄园', 664, 1220, HOME_ART + 'chair');
        const save = SaveManager.instance.data;
        this.catalogTab(panel, '家具建造', 0, 4, 462, true, () => {});
        this.catalogTab(panel, '自由摆设', 1, 4, 462, false, () => {
            this.closeModals();
            if (this.isZoneUnlocked(zoneTab)) this.focusZone(zoneTab, false);
            this.setDecorEditMode(true);
        });
        this.catalogTab(panel, '墙地硬装', 2, 4, 462, false, () => this.openWardrobeThemeModal('finish', 0, zoneTab));
        this.catalogTab(panel, '氛围滤镜', 3, 4, 462, false, () => this.openWardrobeThemeModal('themes', 0, zoneTab));

        const zDef = MANOR_ZONES.find(z => z.id === zoneTab)!;
        const zoneOpen = this.isZoneUnlocked(zoneTab);
        const items = FURNITURE_LIST.filter(f => f.zone === zoneTab);
        const built = items.filter(f => save.ownedFurniture.includes(f.id)).length;
        this.roomSelector(panel, zoneTab, 362, true, id => this.openFurnitureModal(id));
        const progress = createSpriteNode(panel, HOME_ART + 'mission', 266, 74, 164, 362);
        createLabel(progress, fmt`已建 ${built} / ${items.length} 件`, 26,
            built === items.length ? COLORS.leafInk : COLORS.textDark, 0, 1, true, 214);

        let gridTop = 296;
        const { piece, count } = renovationOptions(save, zoneTab);
        const missing = zDef.unlockFurnitureCount - save.ownedFurniture.length;
        if (!zoneOpen) {
            const locked = createUINode('RoomLocked', panel);
            locked.setPosition(0, 245, 0);
            drawModalTray(locked, 106);
            createSpriteNode(locked, 'textures/a2/lock', 44, 48, -218, 0);
            createLabel(locked, fmt`再添 ${missing} 件家具，开放${zDef.name}`, 26, COLORS.textDark, 32, 0, true, 436);
            gridTop = 172;
        } else if (piece) {
            const pendingCat = zoneTab === 'shop' && !this.nextPiece('shop') ? this.shopGoal() : undefined;
            const goal = pendingCat || this.buildGoal(piece, zoneTab);
            const board = createUINode('BuildSuggestion', panel);
            board.setPosition(0, 226, 0);
            drawModalTray(board, 152);
            const info = count ? fmt`${count} 件可选` : fmt`已有 ${save.ownedFurniture.length} 件`;
            const special = pendingCat || furnitureGift(piece);
            const detail = special ? goal.detail
                : !save.firstPartySeen && piece.id !== 'furn_rug' ? pieceBenefit(save, piece)
                : `${info} · ${progressHint(save.ownedFurniture.length)}`;
            const title = createLabel(board, goal.title, 27, COLORS.textDark, -80, 21, true, 342);
            const tip = createLabel(board, detail, 23, COLORS.textMuted, -80, -22, false, 342);
            title.horizontalAlign = tip.horizontalAlign = Label.HorizontalAlign.LEFT;
            title.enableWrapText = tip.enableWrapText = false;
            const price = special ? goal.price : count ? fmt`${piece.cost} 鱼干` : fmt`差 ${piece.cost - save.fish} 鱼干`;
            const tag = createUINode('Offer', board);
            tag.setPosition(182, 0, 0);
            drawButtonFace(tag, 166, 66, COLORS.cranberry, false);
            createLabel(tag, price + ' ›', 25, COLORS.cream, 0, 2, true, 146);
            touchTarget(board, 600, 152);
            bindButtonPress(board, goal.run);
            guideAction(panel, tag, 166, 66);
            gridTop = 132;
        }

        const rows = Math.ceil(items.length / 2);
        const gap = 16;
        const height = Math.min(372, (gridTop + 580 - gap * (rows - 1)) / rows);
        items.forEach((f, idx) => {
            const cx = idx % 2 ? 156 : idx === items.length - 1 ? 0 : -156;
            const cy = gridTop - height / 2 - Math.floor(idx / 2) * (height + gap);
            const owned = save.ownedFurniture.includes(f.id);
            const ready = this.canBuild(f);
            const card = this.paperCard(panel, `FurnCard_${f.id}`, cx, cy, 292, height,
                zoneOpen ? 'plain' : 'muted');
            const curStyle = f.styles[save.furnitureStyleIndex[f.id]] || f.styles[0];
            const scale = Math.min(214 / f.width, (height - 132) / f.height);
            const art = createSpriteNode(card, curStyle.texture, f.width * scale, f.height * scale, 0, 50);
            if (!zoneOpen) art.getComponent(Sprite)!.color = new Color(203, 183, 166, 195);
            const bottom = -height / 2;
            const gift = !owned && furnitureGift(f);
            createLabel(card, gift ? fmt`盆栽 · 第${gift.id}关免费得` : f.name, gift ? 24 : 27,
                gift ? COLORS.leafInk : COLORS.textDark, 0, bottom + 92, true, 266);
            const y = bottom + 40;
            if (owned) {
                createLabel(card, curStyle.name, 24, COLORS.textMuted, -69, y, false, 122);
                createCozyButton(card, f.zone === 'shop' ? '换造型' : '下一款', 126, 56, new Color(219, 240, 218), () => {
                    if (f.zone === 'shop') {
                        this.closeModals();
                        this.previewStyle(f, true);
                        return;
                    }
                    SaveManager.instance.cycleFurnitureStyle(f.id);
                    this.focusZone(zoneTab, true);
                    AudioManager.instance.playSfx('sfx_hammer');
                    this.renderManorWorld(f.id);
                    this.openFurnitureModal(zoneTab);
                }, 68, y, 25, COLORS.leafInk, true);
                return;
            }

            createSpriteNode(card, HOME_ART + 'fish', 42, 32, -106, y);
            createLabel(card, String(f.cost), 26, ready ? COLORS.textDark : COLORS.textMuted, -41, y, true, 78);
            if (!zoneOpen) {
                createCozyButton(card, '未解锁', 126, 56, COLORS.oat, () => {
                    spawnFloatText(this.modalLayer, fmt`去已开放区域再添 ${missing} 件家具`, 0, 0, COLORS.textDark, 21);
                }, 68, y, 24, COLORS.textMuted, true);
            } else {
                createCozyButton(card, '选造型', 126, 56, ready ? new Color(255, 220, 150) : COLORS.woodSlot,
                    () => this.openQuickRenovateModal(f), 68, y, 25, ready ? COLORS.textDark : COLORS.textMuted, true);
            }
        });
    }

    // ==================== 3. NON-FURNITURE: MAGIC GARDEN MODAL ====================
    // Fit each illustration to its slot, including long pennants and the narrow wind bell.
    private gardenArt(parent: Node, path: string, w: number, h: number, x: number, y: number): Node {
        const art = createUINode('GardenArt', parent);
        art.setPosition(x, y, 0);
        const sprite = art.addComponent(Sprite);
        sprite.sizeMode = Sprite.SizeMode.CUSTOM;
        AssetManager.loadSpriteFrame(path, frame => {
            if (!frame || !sprite.isValid) return;
            const { width, height } = frame.rect;
            const scale = Math.min(w / width, h / height);
            ensureUITransform(art, width * scale, height * scale);
            sprite.spriteFrame = frame;
        });
        return art;
    }

    private canUsePanel(panel: Node): boolean {
        return this.modalFrame?.body === panel && !this.modalFrame.closing;
    }

    private openMagicGardenModal(selectedPlot = this.gardenPlot, feedback = '', harvestedPlot = -1): void {
        const panel = this.funPanel(true);
        const manager = SaveManager.instance;
        const save = manager.data;
        const target = selectedPlot >= 0 && !save.gardenPlots[selectedPlot].cropId
            ? selectedPlot : save.gardenPlots.findIndex(p => !p.cropId);
        this.gardenPlot = target;
        const ripe = manager.getReadyGardenCount();
        const guide = ripe ? fmt`有 ${ripe} 盆可收获` : '每过 1 关，植物长 1 格';
        // Reuse the guide line for feedback so it cannot cover a plant or a price.
        const status = createLabel(panel, guide, 25, COLORS.textMuted, 0, 352, false, 574);
        const tell = (text: string, color = COLORS.leafInk) => {
            Tween.stopAllByTarget(status.node);
            status.string = tr(text);
            status.color = color;
            tween(status.node).delay(2).call(() => {
                status.string = tr(guide);
                status.color = COLORS.textMuted;
            }).start();
        };
        if (feedback) tell(feedback);

        save.gardenPlots.forEach((plot, idx) => {
            const x = idx % 2 ? 152 : -152;
            const y = 218 - Math.floor(idx / 2) * 222;
            const crop = GARDEN_CROPS.find(c => c.id === plot.cropId);
            const ready = crop && plot.progress >= crop.levelsToGrow;
            const chosen = target === idx;
            const card = this.paperCard(panel, `Plot_${idx}`, x, y, 286, 202,
                ready ? 'ready' : chosen ? 'selected' : 'plain');
            if (!crop) {
                const pot = this.gardenArt(card, 'textures/garden/wish_pot', 84, 80, -84, 35);
                if (idx === harvestedPlot) {
                    rewardBeat(pot);
                    rewardShine(card, -84, 35, 45);
                }
                createLabel(card, fmt`${idx + 1} 号花盆`, 27, COLORS.textDark, 43, 36, true, 164);
                createCozyButton(card, chosen ? '已选中' : '选这盆', 234, 62,
                    chosen ? COLORS.mint : COLORS.woodSlot, () => { if (!chosen && this.canUsePanel(panel)) this.openMagicGardenModal(idx); },
                    0, -48, 24, COLORS.textDark, true, 88);
                return;
            }
            if (ready) {
                this.gardenArt(card, crop.texture, 92, 94, -84, 38);
                createSpriteNode(card, 'textures/a2/glint', 32, 32, -44, 71);
                createLabel(card, crop.name, 26, COLORS.textDark, 42, crop.rewardProp ? 58 : 39, true, 174);
                if (crop.rewardProp) createLabel(card, `${PROP_NAMES[crop.rewardProp]} ×1`, 22, COLORS.leafInk, 42, 19, false, 174);
                const harvest = createCozyButton(card, fmt`收获 ${crop.rewardFish} 鱼干`, 242, 68, COLORS.gold, () => {
                    if (!this.canUsePanel(panel)) return;
                    const res = manager.harvestPlot(idx);
                    if (!res) return;
                    AudioManager.instance.playSfx('sfx_harvest');
                    this.refreshCurrency();
                    const prop = crop.rewardProp ? ` · ${PROP_NAMES[crop.rewardProp]} ×1` : '';
                    this.openMagicGardenModal(idx, fmt`收获${res.cropName} · 鱼干 +${res.fish}${prop}`, idx);
                }, 0, -48, 25, COLORS.textDark, false, 88);
                guideAction(panel, harvest, 242, 68);
                return;
            }
            createSpriteNode(card, HOME_ART + 'garden', 84, 87, -84, 34);
            createLabel(card, crop.name, 26, COLORS.textDark, 43, 54, true, 174);
            createLabel(card, fmt`再过 ${crop.levelsToGrow - plot.progress} 关成熟`, 23, COLORS.leafInk, 43, 12, false, 174);
            const bar = createUINode('Growth', card);
            bar.setPosition(0, -47, 0);
            const pitch = 232 / crop.levelsToGrow;
            for (let i = 0; i < crop.levelsToGrow; i++) {
                const step = createUINode('Step', bar);
                step.setPosition((i + 0.5) * pitch - 116, 0, 0);
                drawRoundedPanel(step, pitch - 7, 17, 8, i < plot.progress ? COLORS.mint : COLORS.oat, null, 0, false);
            }
        });

        const tray = createUINode('SeedBox', panel);
        tray.setPosition(0, -336, 0);
        drawModalTray(tray, 406);
        const title = target >= 0 ? fmt`给 ${target + 1} 号盆选种子` : ripe ? '收获后可再种' : '花盆已满';
        createSpriteNode(tray, 'textures/a5/spade', 54, 54, -235, 137);
        createLabel(tray, title, 28, COLORS.textDark, -84, 137, true, 240);
        const purse = createSpriteNode(tray, HOME_ART + 'pill', 192, 68, 170, 137);
        createSpriteNode(purse, HOME_ART + 'fish', 49, 41, -53, 0);
        createLabel(purse, String(save.fish), 27, COLORS.textDark, 25, 0, true, 105);

        GARDEN_CROPS.forEach((crop, idx) => {
            const item = createUINode(`Seed_${crop.id}`, tray);
            item.setPosition((idx - 1.5) * 137, 0, 0);
            this.gardenArt(item, crop.texture, 96, 92, 0, 50);
            const shortName = crop.name.replace(/^(新鲜|奶油|阳光|奇迹)/, '');
            createLabel(item, shortName, 25, COLORS.textDark, 0, -18, true, 128);
            createLabel(item, fmt`${crop.levelsToGrow} 关收获`, 24, COLORS.textMuted, 0, -53, false, 132);
            createLabel(item, fmt`+${crop.rewardFish} 鱼干`, 24, COLORS.leafInk, 0, -84, true, 132);
            const canPlant = save.fish >= crop.seedCost && target >= 0;
            const price = createUINode('SeedPrice', item);
            price.setPosition(0, -143, 0);
            drawButtonFace(price, 122, 60, canPlant ? COLORS.gold : COLORS.oat, false);
            createSpriteNode(price, HOME_ART + 'fish', 42, 34, -28, 2);
            createLabel(price, String(crop.seedCost), 25, canPlant ? COLORS.textDark : COLORS.textMuted, 23, 2, true, 56);
            touchTarget(price, 128, 88);
            bindButtonPress(price, () => {
                // A purchase auto-selects the next empty pot under the very same seed button.
                if (!this.canUsePanel(panel)) return;
                const now = Date.now();
                if (this.lastSeed?.id === crop.id && now >= this.lastSeed.at && now - this.lastSeed.at < 320) return;
                if (target < 0) {
                    tell(ripe ? '花盆已满，先收获再种吧' : '花盆已满，通关后再来吧', COLORS.cranberry);
                } else if (manager.plantCrop(target, crop.id)) {
                    this.lastSeed = { id: crop.id, at: now };
                    AudioManager.instance.playSfx('sfx_place');
                    this.refreshCurrency();
                    this.openMagicGardenModal(-1, fmt`${target + 1} 号盆种下${crop.name} · ${crop.levelsToGrow} 关后收获`);
                } else {
                    tell(fmt`还差 ${crop.seedCost - save.fish} 鱼干，去闯关攒一攒吧`, COLORS.cranberry);
                }
            });
        });
    }

    // Keep the price and action together. The current selection only needs a status label.
    private decorAction(parent: Node, x: number, y: number, active: boolean, owned: boolean,
        price: number, verb: string, apply: () => void): void {
        if (active) {
            createSpriteNode(parent, 'textures/ui/cat_paw_overlay', 36, 36, x - 49, y);
            createLabel(parent, '使用中', 25, COLORS.leafInk, x + 21, y, true, 92);
            return;
        }
        if (owned) {
            createCozyButton(parent, '换上', 158, 62, COLORS.mint, apply, x, y, 26);
            return;
        }
        const enough = SaveManager.instance.data.fish >= price;
        const button = createUINode('Price', parent);
        button.setPosition(x, y, 0);
        drawButtonFace(button, 168, 62, enough ? new Color(255, 222, 150) : COLORS.oat, true);
        createSpriteNode(button, HOME_ART + 'fish', 37, 29, -58, 2);
        createLabel(button, isEnglish() ? `${tr(verb)} ${price}` : `${price} ${verb}`, 24, enough ? COLORS.textDark : COLORS.textMuted, 18, 2, true, 119);
        touchTarget(button, 168, 70);
        bindButtonPress(button, apply);
    }

    private finishSwatch(parent: Node, style: typeof ROOM_WALL_STYLES[number], wall: boolean, x = -89): void {
        const sample = createUINode('Sample', parent);
        sample.setPosition(x, 0, 0);
        drawRoundedPanel(sample, 94, 106, 12, COLORS.wood, COLORS.binding, 2, false);
        const paper = createUINode('Trim', sample);
        drawRoundedPanel(paper, 86, 98, 8, COLORS.cream, null, 0, false);
        if (!wall || style.id === 'default') {
            const texture = style.id === 'default' ? HOME_ART + (wall ? 'plaster' : 'boards') : 'textures/a4/' + style.id;
            const crop = createUINode('Crop', sample);
            ensureUITransform(crop, 78, 90);
            crop.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
            createSpriteNode(crop, texture, 156, 92);
            return;
        }
        const base = new Color();
        const pattern = new Color();
        Color.fromHEX(base, style.primaryHex);
        Color.fromHEX(pattern, style.secondaryHex);
        const g = drawRoundedPanel(createUINode('Pattern', sample), 78, 90, 3, base, null, 0, false);
        g.fillColor = pattern;
        if (style.pattern === 'stripe') {
            for (let x = -30; x <= 30; x += 20) g.rect(x - 5, -45, 10, 90);
        } else {
            for (let x = -30; x <= 30; x += 15) {
                for (let y = -36; y <= 36; y += 18) {
                    if (style.pattern === 'checker') {
                        if ((x / 15 + y / 18) % 2 === 0) g.rect(x - 7.5, y - 9, 15, 18);
                    } else {
                        g.moveTo(x, y + 9);
                        g.lineTo(x + 7, y);
                        g.lineTo(x, y - 9);
                        g.lineTo(x - 7, y);
                        g.close();
                    }
                }
            }
        }
        g.fill();
    }

    // Both entrances use the same portrait and hat actions, keeping their own navigation.
    private drawHatWardrobe(panel: Node, selected: number, onSelect?: (index: number) => void): void {
        const manager = SaveManager.instance;
        const save = manager.data;
        const residents = CATS.filter(cat => save.unlockedCats.includes(cat.id));
        const count = residents.length;
        let index = count ? selected % count : 0;

        const stage = createUINode('CatPreview', panel);
        stage.setPosition(0, 211, 0);
        drawModalTray(stage, 330);
        createSpriteNode(stage, 'textures/furniture/furn_rug_s0', 220, 82, -144, -89);
        const details = createUINode('CatDetails', stage);
        const benefit = createLabel(panel, '', 25, COLORS.textMuted, -110, -4, true, 362);
        benefit.horizontalAlign = Label.HorizontalAlign.LEFT;
        const balance = createSpriteNode(panel, HOME_ART + 'mission', 210, 68, 191, -4);
        createSpriteNode(balance, HOME_ART + 'fish', 46, 35, -62, 0);
        const amount = createLabel(balance, String(save.fish), 29, COLORS.textDark, 23, 0, true, 115);
        const cards: Node[] = [];
        const x = 124;
        const offset = count > 1 ? 0 : -39;

        if (count > 1) {
            for (const step of [-1, 1]) {
                const arrow = createUINode(step < 0 ? 'PreviousCat' : 'NextCat', stage);
                arrow.setPosition(x + step * 100, -87, 0);
                createSpriteNode(arrow, HOME_ART + 'pill', 84, 74);
                const g = createUINode('Arrow', arrow).addComponent(Graphics);
                g.strokeColor = COLORS.outline;
                g.lineWidth = 6;
                g.moveTo(-step * 6, 14);
                g.lineTo(step * 8, 0);
                g.lineTo(-step * 6, -14);
                g.stroke();
                touchTarget(arrow, 88, 80);
                bindButtonPress(arrow, () => {
                    index = (index + step + count) % count;
                    onSelect?.(index);
                    display();
                });
            }
        }

        let previousHat: string | undefined;
        const display = (purchased = false) => {
            const cat = residents[index] || CATS[0];
            const worn = CAT_HATS.find(h => h.id === save.catEquippedHat[cat.id]);
            amount.string = String(save.fish);
            details.destroyAllChildren();
            // Leave room above the ears for the tallest hat and keep the paws on the rug.
            const size = 214;
            const portrait = createSpriteNode(details, cat.texture, size, size, -144, -6);
            if (worn) {
                const hat = createSpriteNode(portrait, worn.texture, 1, 1);
                fitCatHat(hat, worn.id, cat.id, 'sit', size);
                if (purchased) rewardShine(details, -144, 37, 105);
            }

            createLabel(details, cat.name, 38, COLORS.textDark, x, 96 + offset, true, 258);
            createLabel(details, cat.breed, 25, COLORS.textMuted, x, 48 + offset, false, 252);
            const tag = createSpriteNode(details, HOME_ART + 'mission', 254, 65, x, -9 + offset);
            createLabel(tag, worn ? worn.name : '未佩戴', 26, worn ? COLORS.leafInk : COLORS.textMuted, 0, 0, true, 214);
            if (count > 1) createLabel(details, `${index + 1} / ${count}`, 26, COLORS.textDark, x, -87, true, 98);
            benefit.string = tr(worn ? fmt`${cat.name}离线鱼干 +20%` : '戴上后离线鱼干 +20%');
            benefit.color = worn ? COLORS.leafInk : COLORS.textMuted;

            CAT_HATS.forEach((hat, i) => {
                const active = worn?.id === hat.id;
                const owned = save.ownedHats.includes(hat.id);
                // Switching cats only changes the two affected slots. A purchase can change all prices' availability.
                if (!purchased && cards[i] && !active && hat.id !== previousHat) return;
                if (cards[i]) {
                    cards[i].active = false;
                    cards[i].destroy();
                }
                const card = this.paperCard(panel, `Hat_${hat.id}`, (i % 3 - 1) * 204, -171 - Math.floor(i / 3) * 253,
                    188, 232, active ? 'selected' : 'plain');
                cards[i] = card;
                createSpriteNode(card, hat.texture, 124, 86, 0, 58);
                createLabel(card, hat.name, 25, active ? COLORS.leafInk : COLORS.textDark, 0, -10, true, 168);

                const change = () => {
                    const current = residents[index] || CATS[0];
                    if (!owned && !active && !manager.buyHat(hat.id)) {
                        spawnFloatText(this.modalLayer, fmt`还差 ${hat.cost - save.fish} 鱼干`, 0, -22, COLORS.cranberry, 25,
                            '闯关或收获花圃可获得鱼干');
                        return;
                    }
                    manager.equipHat(current.id, active ? null : hat.id);
                    if (!active) AudioManager.instance.playSfx(owned ? 'sfx_meow' : 'sfx_win');
                    if (!owned) this.refreshCurrency();
                    this.renderManorWorld();
                    display(!owned);
                };
                if (active || owned) {
                    createCozyButton(card, active ? '取下' : '戴上', 158, 62, active ? COLORS.woodSlot : COLORS.mint,
                        change, 0, -70, 26, active ? COLORS.textMuted : COLORS.textDark, true);
                } else {
                    this.decorAction(card, 0, -70, false, false, hat.cost, '购买', change);
                }
            });
            previousHat = worn?.id;
        };
        display();
    }

    private openWardrobeThemeModal(tab: 'finish' | 'hats' | 'themes', selectedCatIdx = 0, selectedZone: ManorZoneId = this.activeZone): void {
        const panel = this.createModalFrame('装扮工坊', 656, 1150, HOME_ART + 'chair');
        const save = SaveManager.instance.data;
        const labels = ['墙地硬装', '头饰衣橱', '氛围滤镜'];
        (['finish', 'hats', 'themes'] as const).forEach((id, i) =>
            this.paperTab(panel, labels[i], i, labels.length, 428, tab === id,
                () => this.openWardrobeThemeModal(id, selectedCatIdx, selectedZone)));

        if (tab !== 'hats') {
            const balance = createSpriteNode(panel, HOME_ART + 'mission', 224, 70, 186, 332);
            createSpriteNode(balance, HOME_ART + 'fish', 48, 36, -68, 0);
            createLabel(balance, String(save.fish), 30, COLORS.textDark, 23, 0, true, 122);
        }
        if (tab === 'finish') {
            this.roomSelector(panel, selectedZone, 332, false, id => {
                if (!this.isZoneUnlocked(id)) {
                    const z = MANOR_ZONES.find(zone => zone.id === id)!;
                    const need = z.unlockFurnitureCount - save.ownedFurniture.length;
                    spawnFloatText(this.modalLayer, fmt`再添 ${need} 件家具，开放${z.name}`, 0, 40, COLORS.textDark, 24);
                    return;
                }
                this.focusZone(id, true);
                this.openWardrobeThemeModal('finish', selectedCatIdx, id);
            });

            const finishes = (kind: 'wall' | 'floor', y: number) => {
                const wall = kind === 'wall';
                const current = (wall ? save.roomWallStyle : save.roomFloorStyle)[selectedZone] || 'default';
                const header = createUINode('Section', panel);
                header.setPosition(0, y, 0);
                const seam = header.addComponent(Graphics);
                seam.fillColor = COLORS.seam;
                for (const side of [-1, 1]) {
                    for (let i = 0; i < 12; i++) seam.roundRect(side * (69 + i * 20) - 6, -1, 12, 2, 1);
                }
                seam.fill();
                createLabel(header, wall ? '墙纸' : '地板', 29, COLORS.textDark);
                const styles = wall ? ROOM_WALL_STYLES : ROOM_FLOOR_STYLES;
                styles.forEach((st, idx) => {
                    const cx = idx % 2 === 0 ? -154 : 154;
                    const cy = y - 114 - Math.floor(idx / 2) * 170;
                    const active = current === st.id;
                    const owned = SaveManager.instance.ownsRoomFinish(selectedZone, kind, st.id);
                    const card = this.paperCard(panel, `${kind}_${st.id}`, cx, cy, 290, 150, active ? 'selected' : 'plain');
                    this.finishSwatch(card, st, wall);
                    createLabel(card, st.name, 25, COLORS.textDark, 49, 34, true, 178);
                    this.decorAction(card, 49, -28, active, owned, st.cost, '翻新', () => {
                        if (SaveManager.instance.buyOrEquipRoomFinish(selectedZone, kind, st.id)) {
                            this.refreshCurrency();
                            this.renderManorWorld();
                            this.focusZone(selectedZone, true);
                            AudioManager.instance.playSfx('sfx_hammer');
                            this.openWardrobeThemeModal('finish', selectedCatIdx, selectedZone);
                        } else {
                            spawnFloatText(this.modalLayer, fmt`还差 ${st.cost - save.fish} 鱼干`, 0, 0, COLORS.cranberry, 25);
                        }
                    });
                });
            };
            finishes('wall', 244);
            finishes('floor', -170);
            return;
        }

        if (tab === 'hats') {
            this.drawHatWardrobe(panel, selectedCatIdx, index => { selectedCatIdx = index; });
        } else {
            createSpriteNode(panel, HOME_ART + 'map', 60, 48, -258, 332);
            createLabel(panel, '全庄园与外框', 26, COLORS.textMuted, -108, 332, true, 220);
            const tones: Record<string, string> = {
                theme_morning: '清晨的柔和暖光',
                theme_sakura: '淡粉樱花色',
                theme_sunset: '暖金琥珀色',
                theme_starlight: '静谧的紫罗兰夜色',
            };
            ROOM_THEMES.forEach((th, idx) => {
                const owned = save.ownedThemes.includes(th.id);
                const active = save.activeThemeId === th.id;
                const row = this.paperCard(panel, `Theme_${th.id}`, 0, 177 - idx * 206, 600, 180,
                    active ? 'selected' : 'plain');

                // Compare the same painted window using the actual room overlay and outer colour.
                const preview = createUINode('ThemeSample', row);
                preview.setPosition(-214, 0, 0);
                const mat = new Color();
                Color.fromHEX(mat, th.bgHex);
                drawRoundedPanel(preview, 136, 154, 15, mat, COLORS.binding, 2, false);
                createSpriteNode(preview, HOME_ART + 'room', 108, 136);
                const tint = new Color();
                Color.fromHEX(tint, th.overlayHex);
                tint.a = th.overlayAlpha;
                drawRoundedPanel(createUINode('Tint', preview), 108, 136, 0, tint, null, 0, false);
                const name = th.name.replace(/（默认）|滤镜$|氛围$/, '');
                createLabel(row, name, 30, COLORS.textDark, -3, 24, true, 236).horizontalAlign = Label.HorizontalAlign.LEFT;
                createLabel(row, tones[th.id] || th.desc, 24, COLORS.textMuted, -3, -25, false, 236)
                    .horizontalAlign = Label.HorizontalAlign.LEFT;
                this.decorAction(row, 198, 0, active, owned, th.cost, '解锁', () => {
                    if (!SaveManager.instance.buyOrEquipTheme(th.id)) {
                        spawnFloatText(this.modalLayer, fmt`还差 ${th.cost - save.fish} 鱼干`, 0, 0, COLORS.cranberry, 25);
                        return;
                    }
                    this.applyActiveRoomTheme();
                    this.refreshCurrency();
                    AudioManager.instance.playSfx('sfx_win', owned ? 0.8 : 1);
                    this.openWardrobeThemeModal('themes', selectedCatIdx, selectedZone);
                });
            });
        }
    }

    // ==================== 4B. STAR GACHA MACHINE (3 STARS / SPIN -> WALL DECORS!) ====================
    private openStarGachaModal(draw?: ReturnType<SaveManager['spinStarGacha']>): void {
        const result = draw || this.lastSpin;
        this.lastSpin = result;
        const reveal = (art: Node, delay?: number) => { if (draw) rewardBeat(art, delay); };
        const panel = this.funPanel(false);
        const manager = SaveManager.instance;
        const save = manager.data;
        const cost = SaveManager.spinCost;
        const canSpin = save.stars >= cost;
        const collected = WALL_DECORS.filter(w => save.ownedWallDecor.includes(w.id)).length;
        const complete = collected === WALL_DECORS.length;
        const prize = WALL_DECORS.find(w => w.id === result?.wallDecorId);
        const banner = createUINode('GachaBanner', panel);
        banner.setPosition(0, 218, 0);
        drawModalTray(banner, 310);

        // Keep balance and action in the same places before and after every draw.
        const left = -177;
        const right = 99;
        let title = complete ? '挂饰已集齐' : '扭出限定挂饰';
        let detail = complete ? '还可抽鱼干或道具' : '还有鱼干和营业道具';
        if (prize) {
            reveal(this.gardenArt(banner, prize.texture, 174, 150, left, 47));
            const zone = MANOR_ZONES.find(z => z.id === prize.zone)!;
            title = prize.name;
            detail = this.isZoneUnlocked(prize.zone) ? fmt`已挂在${zone.name}` : fmt`${zone.name}开放后挂上`;
        } else if (result) {
            if (result.kind === 'prop_pack') {
                reveal(createSpriteNode(banner, 'textures/a5/prop_extraSlot', 112, 112, left + 32, 45));
                reveal(createSpriteNode(banner, 'textures/a5/prop_magnet', 102, 102, left - 38, 21), 0.19);
            } else {
                reveal(createSpriteNode(banner, 'textures/a5/goods_fish_bag', 136, 136, left, 35));
            }
            title = result.title || '';
            detail = result.desc || '';
        } else {
            this.gardenArt(banner, 'textures/garden/wish_machine', 148, 174, left, 43);
            createSpriteNode(banner, 'textures/a2/glint', 32, 32, left + 78, 41);
        }
        createSpriteNode(banner, 'textures/a2/glint', 38, 38, left - 82, 94);
        const balance = createSpriteNode(banner, HOME_ART + 'pill', 178, 68, left, -86);
        createSpriteNode(balance, 'textures/ui/icon_star', 46, 46, -49, 0);
        createLabel(balance, String(save.stars), 32, COLORS.textDark, 22, 0, true, 88);
        createLabel(banner, title, 32, result ? COLORS.cranberry : COLORS.textDark, right, 94, true, 346);
        createLabel(banner, detail, 24, COLORS.textMuted, right, 43, false, 344);
        const spinText = canSpin ? fmt`${result ? '再扭一次' : '扭一次'} · ${cost} 颗星` : '去闯关攒星';
        const spin = createCozyButton(banner, spinText, 308, 76, COLORS.cranberry, () => {
            if (!this.canUsePanel(panel) || Date.now() < this.spinReadyAt) return;
            if (!canSpin) {
                this.cbs.onPlayLevel(save.currentLevel);
                return;
            }
            const draw = manager.spinStarGacha();
            if (!draw.ok) return;
            this.spinReadyAt = Date.now() + 350;
            AudioManager.instance.playSfx('sfx_win');
            AudioManager.instance.playSfx('sfx_meow');
            this.refreshCurrency();
            if (draw.wallDecorId) this.renderManorWorld();
            this.openStarGachaModal(draw);
        }, right, -86, 28, COLORS.cream, false, 88);
        if (!canSpin) guideAction(panel, spin, 308, 76);
        const stars = canSpin ? fmt`可扭 ${this.spins} 次` : fmt`还差 ${cost - save.stars} 颗星`;
        createLabel(banner, fmt`${stars} · 首通 +2 星`, 23, COLORS.leafInk, right, -5, true, 324);
        if (draw) rewardShine(banner, left, 40, 88);

        const book = createSpriteNode(panel, HOME_ART + 'mission', 314, 62, 0, 15);
        createLabel(book, fmt`挂饰图鉴   ${collected} / ${WALL_DECORS.length}`, 27, COLORS.textDark, 0, 0);
        WALL_DECORS.forEach((wd, idx) => {
            const owned = save.ownedWallDecor.includes(wd.id);
            const current = wd.id === prize?.id;
            const zone = MANOR_ZONES.find(z => z.id === wd.zone)!;
            const cx = (idx % 3 - 1) * 201;
            const cy = -153 - Math.floor(idx / 3) * 265;
            const card = this.paperCard(panel, `WD_${wd.id}`, cx, cy, 186, 244,
                current ? 'ready' : owned ? 'selected' : 'plain');
            this.gardenArt(card, wd.texture, 156, 116, 0, 45);
            // Keep the full collection name in the prize banner.
            const name = wd.name.replace(/挂饰|复古|画框|玻璃|派对/g, '');
            createLabel(card, name, 26, COLORS.textDark, 0, -41, true, 164);
            const status = current ? '新获得' : this.isZoneUnlocked(wd.zone) ? '已挂' : '已收藏';
            const caption = owned ? `${zone.name} · ${status}` : zone.name;
            const ink = current ? COLORS.cranberry : owned ? COLORS.leafInk : COLORS.textMuted;
            createLabel(card, caption, 23, ink, 0, -83, false, 168);
        });
    }

    // ==================== 4C. v6 SEVEN-DAY CHECK-IN & DAILY SPECIAL CHALLENGE ====================
    private rewardLines(r: typeof SEVEN_DAY_REWARDS[number], compact = false): string[] {
        const lines = [fmt`鱼干 +${r.fish}   钻石 +${r.gems}`];
        const extras: string[] = [];
        if (r.stars) extras.push(tr('星星 +') + r.stars);
        if (r.prop) {
            const name = compact && r.prop === 'extraSlot' ? '收纳筐' : PROP_NAMES[r.prop];
            extras.push(name + (compact ? '×' : ' ×') + r.propCount);
        }
        if (r.freeFinish) {
            const { kind, styleId } = r.freeFinish;
            const styles = kind === 'wall' ? ROOM_WALL_STYLES : ROOM_FLOOR_STYLES;
            const name = compact && styleId === 'sweet_pink' ? '樱粉条纹' : styles.find(s => s.id === styleId)!.name;
            extras.push(isEnglish() ? tr(name) : name + (kind === 'wall' ? '墙纸' : '地板'));
        }
        return lines.concat(extras);
    }

    private checkInBonus(parent: Node, reward: typeof SEVEN_DAY_REWARDS[number], x: number, y: number,
        large = false): void {
        const extras = this.rewardLines(reward, !large).slice(1);
        const size = large ? 44 : 34;
        const font = large ? 26 : 23;
        const pair = !!reward.stars && !!reward.prop;
        const stacked = pair && !large ? 23 : 0;
        const bonus = (texture: string, text: string, cx: number, cy: number, width: number) => {
            createSpriteNode(parent, texture, size, size, cx - width / 2, cy);
            createLabel(parent, text, font, COLORS.textDark, cx + size / 2 + 3, cy, large, width);
        };
        if (reward.stars) {
            bonus('textures/ui/icon_star', pair ? '×' + reward.stars : extras[0],
                x - (pair && large ? 111 : 0), y + stacked, pair ? 48 : 99);
        }
        if (reward.prop) {
            const text = extras[reward.stars ? 1 : 0];
            bonus('textures/a5/prop_' + reward.prop, text, x + (pair && large ? 56 : 0), y - stacked,
                Math.min(large ? 160 : 128, (text.length - 0.5) * font));
        }
        if (reward.freeFinish) {
            const { kind, styleId } = reward.freeFinish;
            const wall = kind === 'wall';
            const style = (wall ? ROOM_WALL_STYLES : ROOM_FLOOR_STYLES).find(s => s.id === styleId)!;
            const owned = SaveManager.instance.ownsRoomFinish(reward.freeFinish.zoneId, kind, styleId);
            const shortName = wall && styleId === 'sweet_pink' ? '樱粉墙纸' : extras[0];
            const text = large && owned ? fmt`${shortName}已解锁` : extras[0];
            const width = large ? Math.min(252, text.length * font) : 128;
            const swatch = createUINode('FinishBonus', parent);
            swatch.setPosition(x - width / 2, y, 0);
            swatch.setScale(size / 110, size / 110, 1);
            this.finishSwatch(swatch, style, wall, 0);
            createLabel(parent, text, font, COLORS.textDark, x + size / 2 + 3, y, large, width);
        }
    }

    private showCheckIn(panel: Node, justClaimed: boolean): void {
        const manager = SaveManager.instance;
        const total = manager.data.checkInDaysClaimed;
        const canSign = manager.canClaimTodayCheckIn();
        // Keep the prize visible through the end of its day, even at the cycle boundary.
        const days = SEVEN_DAY_REWARDS.length;
        const day = canSign ? manager.getNextCheckInDay() : (total % days || days);
        const today = SEVEN_DAY_REWARDS[day - 1];
        const hero = createUINode('DailyGiftTray', panel);
        hero.setPosition(0, 186, 0);
        drawModalTray(hero, 328);
        const cat = createSpriteNode(hero, HOME_ART + (canSign ? 'orangeOffer' : 'orangeHi'), 194, 204, -165, -6);
        createSpriteNode(hero, 'textures/a2/glint', 40, 40, -239, 92);
        createSpriteNode(hero, 'textures/a2/glint', 30, 30, -95, 99);
        const focus = 105;
        createLabel(hero, fmt`第 ${day} 天 · ${day === days ? '传奇大礼' : '今日奖励'}`, 30,
            COLORS.textDark, focus, 98, true, 308);
        const fishIcon = createSpriteNode(hero, HOME_ART + 'fish', 56, 44, focus - 120, 40);
        createLabel(hero, '+' + today.fish, 33, COLORS.textDark, focus - 48, 40, true, 86);
        const gemIcon = createSpriteNode(hero, HOME_ART + 'gem', 50, 42, focus + 40, 40);
        createLabel(hero, '+' + today.gems, 33, COLORS.textDark, focus + 108, 40, true, 78);
        this.checkInBonus(hero, today, focus, -14, true);

        if (canSign) {
            const claim = createCozyButton(hero, '领取今日奖励', 306, 72, COLORS.cranberry, () => {
                this.refreshDay();
                if (!this.canUsePanel(panel) || !manager.claimTodayCheckIn()) return;
                AudioManager.instance.playSfx('sfx_win');
                AudioManager.instance.playSfx('sfx_meow');
                this.refreshCurrency();
                this.openDailyEventsModal('checkin', true);
            }, focus, -86, 28, COLORS.cream);
            guideAction(panel, claim, 306, 72);
        } else {
            const stamp = createUINode('ClaimedStamp', hero);
            stamp.setPosition(focus, -86, 0);
            drawRoundedPanel(stamp, 306, 68, 30, new Color(228, 244, 221), new Color(117, 168, 119), 2, false);
            createSpriteNode(stamp, 'textures/ui/cat_paw_overlay', 42, 42, -117, 0);
            createLabel(stamp, day === days ? '已领完 · 明天新一轮' : '已领取 · 明天再来',
                25, COLORS.leafInk, 23, 0, true, 235);
            if (justClaimed) {
                // Play on the new sheet, above the dimmer and away from the prize amounts.
                rewardBeat(cat);
                rewardShine(hero, cat.position.x, cat.position.y, 96);
                rewardBeat(fishIcon, 0.21);
                rewardBeat(gemIcon, 0.29);
                stamp.setScale(1.14, 1.14, 1);
                tween(stamp).to(0.22, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
            }
        }

        createLabel(panel, '七日签到', 28, COLORS.textDark, isEnglish() ? -179 : -222, -22, true, 230);
        createLabel(panel, fmt`累计签到 ${total} 天`, 24, COLORS.textMuted, 153, -22, false, 274)
            .horizontalAlign = Label.HorizontalAlign.RIGHT;
        for (const reward of SEVEN_DAY_REWARDS) {
            const current = reward.day === day;
            const claimed = reward.day < day || (current && !canSign);
            const grand = reward.day === days;
            const index = reward.day - 1;
            const card = this.paperCard(panel, `CheckInDay_${reward.day}`,
                grand ? 0 : (index % 3 - 1) * 204, grand ? -455 : -136 - Math.floor(index / 3) * 163,
                grand ? 598 : 188, grand ? 134 : 148,
                current ? claimed ? 'selected' : 'ready' : claimed ? 'muted' : 'plain');
            const ink = claimed ? COLORS.leafInk : current ? COLORS.cranberry : COLORS.textDark;
            const title = current && !claimed ? '今天' : fmt`第 ${reward.day} 天`;
            if (grand) {
                createSpriteNode(card, 'textures/a2/gift', 100, 100, -225, 0);
                createLabel(card, tr(title) + tr(' · 传奇大礼'), 26, ink, -46, 25, true, 238);
                this.checkInBonus(card, reward, 178, 0);
            } else {
                createLabel(card, claimed ? fmt`第${reward.day}天 · 已领` : title, claimed ? 23 : 25,
                    ink, 0, 47, current || !claimed, 164);
                this.checkInBonus(card, reward, 0, 1);
            }
            const cx = grand ? -46 : 0;
            const cy = grand ? -24 : -46;
            const spread = grand ? 54 : 44;
            createSpriteNode(card, HOME_ART + 'fish', 35, 27, cx - spread - 20, cy);
            createLabel(card, String(reward.fish), 24, COLORS.textMuted, cx - spread + 22, cy, false, 48);
            createSpriteNode(card, HOME_ART + 'gem', 31, 27, cx + spread - 18, cy);
            createLabel(card, String(reward.gems), 24, COLORS.textMuted, cx + spread + 20, cy, false, 38);
        }
    }

    private openDailyEventsModal(tab: 'checkin' | 'challenge' = 'checkin', justClaimed = false): void {
        const panel = this.createModalFrame('活动中心', 656, 1100, HOME_ART + 'gift');
        this.addActivityHubTabs(panel, tab);
        if (tab === 'checkin') {
            this.showCheckIn(panel, justClaimed);
            return;
        }

        const today = getTodayDateKey();
        const level = getDailyChallengeLevel(today);
        const rush = level.orderRush;
        const done = SaveManager.instance.isDailyChallengeDoneToday();
        const goal = rush ? fmt`${rush.timeLimit} 秒内完成 ${rush.targetOrders} 单` : fmt`${level.shelf!.timeLimit} 秒内清空货架`;
        const hero = createUINode('ChallengeStage', panel);
        hero.setPosition(0, 200, 0);
        drawModalTray(hero, 300);
        createSpriteNode(hero, HOME_ART + (done ? 'orangeHi' : 'orangeLook'), 176, 201, -175, 3);
        createSpriteNode(hero, rush ? 'textures/a5/goods_matcha_cake' : 'textures/items/mystery_box', 88, 88, -111, -66);
        createSpriteNode(hero, 'textures/a2/glint', 38, 38, -229, 80);
        createSpriteNode(hero, 'textures/a2/glint', 30, 30, -92, 76);
        const [, month, date] = today.split('-').map(Number);
        createLabel(hero, fmt`${month} 月 ${date} 日 · ${MODE_LABELS[level.mode].full}`, 25, COLORS.textMuted,
            100, 79, false, 320);
        createLabel(hero, level.title.replace(/^今日挑战\s*·\s*/, ''), 36, COLORS.textDark, 100, 10, true, 322);
        const objective = createSpriteNode(hero, HOME_ART + 'pill', 328, 76, 100, -70);
        if (done) createSpriteNode(objective, 'textures/ui/cat_paw_overlay', 43, 43, -87, 0);
        createLabel(objective, done ? '今日已完成' : goal, 27, done ? COLORS.leafInk : COLORS.cranberry,
            done ? 23 : 0, 0, true, 295);

        const tip = createUINode('ChallengeTip', panel);
        tip.setPosition(0, -26, 0);
        createSpriteNode(tip, rush ? 'textures/a2/bell' : 'textures/a2/gift', 72, 72, -236, 0);
        const headline = done ? goal : rush ? '黄金急单概率约翻倍' : '开局可选营业祝福';
        const detail = rush ? '每份黄金急单多得 15 鱼干和 1 件随机道具' : '留意盲盒、玻璃柜和黄金商品';
        createLabel(tip, headline, 27, COLORS.textDark, 54, 23, true, 466).horizontalAlign = Label.HorizontalAlign.LEFT;
        createLabel(tip, detail, 24, COLORS.textMuted, 54, -24, false, 466).horizontalAlign = Label.HorizontalAlign.LEFT;

        const { first, replay } = DAILY_CHALLENGE_REWARDS;
        const heading = done ? '重玩奖励' : '首通基础奖励';
        createLabel(panel, heading, 28, COLORS.textDark, -150, -124, true, 288).horizontalAlign = Label.HorizontalAlign.LEFT;
        createLabel(panel, done ? '首通奖励已领' : '鱼干另计加成', 24, done ? COLORS.leafInk : COLORS.textMuted,
            166, -124, done, 256).horizontalAlign = Label.HorizontalAlign.RIGHT;
        if (done) {
            const card = this.paperCard(panel, 'ReplayReward', 0, -254, 594, 174);
            createSpriteNode(card, HOME_ART + 'fish', 102, 80, -194, 0);
            createLabel(card, fmt`基础鱼干 +${replay.fish}`, 32, COLORS.textDark, 70, 28, true, 362);
            createLabel(card, '局内奖励和庄园加成照常计算', 24, COLORS.textMuted, 70, -32, false, 378);
        } else {
            const prizes = [
                { name: '鱼干', amount: first.fish, icon: HOME_ART + 'fish', w: 84, h: 65 },
                { name: '闯关星', amount: first.stars, icon: 'textures/ui/icon_star', w: 72, h: 72 },
                { name: '钻石', amount: first.gems, icon: HOME_ART + 'gem', w: 80, h: 68 },
            ];
            prizes.forEach((prize, i) => {
                const card = this.paperCard(panel, 'Prize_' + prize.name, (i - 1) * 203, -254, 188, 174);
                createSpriteNode(card, prize.icon, prize.w, prize.h, 0, 27);
                createLabel(card, `${prize.name} +${prize.amount}`, 26, COLORS.textDark, 0, -44, true, 166);
            });
        }

        const start = createSpriteNode(panel, HOME_ART + 'play', 516, 122, 0, -440);
        createLabel(start, done ? '再挑战一次' : '开始挑战', 35, COLORS.cream, 21, 4, true, 292);
        bindButtonPress(start, () => {
            this.refreshDay();
            if (this.canUsePanel(panel)) this.cbs.onPlayDailyChallenge();
        });
        guideAction(panel, start, 516, 122, true);
    }

    // ==================== 4D. v7 MANOR PROSPERITY & 12-ZONE ECONOMY DETAILS MODAL ====================
    private openProsperityModal(): void {
        const panel = this.createModalFrame('庄园繁华等级', 654, 1140, HOME_ART + 'flag');
        const manager = SaveManager.instance;
        const p = manager.getProsperityInfo();
        const next = p.level < PROSPERITY_TIERS.length ? fmt`还差 ${p.nextMinScore - p.score} 分升级` : '已满级';
        this.manorProgress(panel, p.badgeIcon, `Lv.${p.level}  ${tr(p.title)}`,
            fmt`繁华度 ${p.score}  ·  ${next}`, p.progressPct);

        const stats = [
            ['开放区域', `${manager.getUnlockedZoneCount()}/${MANOR_ZONES.length}`],
            ['通关鱼干', `+${Math.round((manager.getZoneRewardMultiplier() - 1) * 100)}%`],
            ['离线鱼干上限', String(manager.getOfflineFishCap())],
        ];
        stats.forEach(([label, value], i) => {
            const x = (i - 1) * 194;
            createLabel(panel, value, 30, COLORS.leafInk, x, 199, true, 176);
            createLabel(panel, label, 23, COLORS.textMuted, x, 158, false, 176);
        });

        PROSPERITY_TIERS.forEach((t, idx) => {
            const cx = idx % 2 ? 152 : -152;
            const cy = 73 - Math.floor(idx / 2) * 121;
            const reached = p.score >= t.minScore;
            const current = t.level === p.level;
            const card = this.paperCard(panel, `Tier_${t.level}`, cx, cy, 288, 105,
                current ? 'selected' : reached ? 'plain' : 'muted');
            createSpriteNode(card, t.badgeIcon, 60, 60, -99, 0);
            createLabel(card, t.title, 25, current ? COLORS.leafInk : COLORS.textDark, 32, 20, true, 191);
            const threshold = reached ? fmt`${t.minScore} 分` : fmt`需 ${t.minScore} 分`;
            createLabel(card, `Lv.${t.level}  ·  ${threshold}`, 22,
                reached ? COLORS.leafInk : COLORS.textMuted, 32, -21, false, 192);
        });
        createLabel(panel, '装扮房间、提升猫咪好感可增加繁华度', 23, COLORS.textMuted, 0, -510, false, 582);
    }

    // ==================== 4E. v6 ONE-CLICK POLAROID PHOTO MODE ====================
    private enterPolaroidMode(): void {
        this.closeModals();
        this.clearQuickPopover();
        if (this.decorEditMode) this.setDecorEditMode(false);
        this.hudLayer.active = false;

        if (this.polaroidLayer && this.polaroidLayer.isValid) {
            this.polaroidLayer.destroy();
        }
        const layer = createUINode('PolaroidLayer', this.root);
        ensureUITransform(layer, 720, 1280);
        this.polaroidLayer = layer;
        this.refreshRooms(true);

        const save = SaveManager.instance.data;
        const p = SaveManager.instance.getProsperityInfo();

        const frame = createUINode('PolaroidFrame', layer).addComponent(Graphics);
        const heading = createUINode('PhotoHeading', layer);
        createSpriteNode(heading, HOME_ART + 'mission', 456, 84, 0, 24);
        createSpriteNode(heading, 'textures/a2/ticket', 77, 77, -257, 24);
        createSpriteNode(heading, 'textures/a2/glint', 53, 53, 258, 24);
        createLabel(heading, '庄园拍立得', 35, COLORS.textDark, 0, 25);
        createLabel(heading, '拖动画面调整构图', 24, COLORS.textMuted, 0, -46, false, 518);

        const caption = createUINode('PhotoCaption', layer);
        const rank = createLabel(caption, fmt`Lv.${p.level}  ${p.title}  ·  繁华度 ${p.score}`, 26, COLORS.textDark, 0, 0, true, 634);
        createLabel(caption, fmt`猫咪 ${save.unlockedCats.length}/${CATS.length}    家具 ${save.ownedFurniture.length}/${FURNITURE_LIST.length}    ${save.winStreak} 连胜`,
            24, COLORS.leafInk, 0, 0, true, 634);
        const stamp = createLabel(caption, fmt`猫咪整理屋  ·  ${getTodayDateKey()}`, 22, COLORS.textMuted, 0, 0, false);
        const tools = createUINode('PhotoTools', layer);
        const trayHeight = 140;
        drawToolTray(tools, trayHeight);

        // Keep the viewfinder aligned with the room. Cover the extra canvas beyond the safe area.
        onLayout(layer, m => {
            const top = this.mapCenterY + this.mapHalfHeight - 12;
            const bottom = this.mapCenterY - this.mapHalfHeight + 18;
            const half = m.fullW / 2;
            frame.clear();
            frame.fillColor = COLORS.cream;
            frame.rect(-half, top, m.fullW, m.fullH / 2 - top);
            frame.rect(-half, -m.fullH / 2, m.fullW, m.fullH / 2 + bottom);
            frame.rect(-half, bottom, half - 348, top - bottom);
            frame.rect(348, bottom, half - 348, top - bottom);
            frame.fill();
            frame.strokeColor = COLORS.binding;
            frame.lineWidth = 7;
            frame.roundRect(-348, bottom, 696, top - bottom, 10);
            frame.stroke();
            frame.strokeColor = COLORS.wood;
            frame.lineWidth = 3;
            frame.roundRect(-351, bottom - 3, 702, top - bottom + 6, 12);
            frame.stroke();
            heading.setPosition(0, (this.safeHalf + top) / 2, 0);
            const toolY = -this.safeHalf + trayHeight / 2 + 10;
            tools.setPosition(0, toolY, 0);
            const gap = bottom - (toolY + trayHeight / 2);
            const line = Math.min(46, gap * 0.27);
            caption.setPosition(0, bottom - gap / 2, 0);
            rank.node.setPosition(0, line, 0);
            stamp.node.setPosition(0, -line, 0);
        });
        createCozyButton(tools, '全景 / 近景', 182, 76, COLORS.woodSlot, () => {
            if (this.mapZoom <= 0.48) {
                this.focusZone(this.activeZone, true);
            } else {
                this.setMapZoom(this.MIN_ZOOM, true, 0, 0);
            }
        }, -216, 0, 25);

        createCozyButton(tools, '保存打卡照', 218, 78, COLORS.cranberry, () => {
            AudioManager.instance.playSfx('sfx_win', 0.8);
            // Camera flash effect!
            const flash = createUINode('CameraFlash', this.fxLayer);
            drawRoundedPanel(flash, 720, 1280, 0, new Color(255, 255, 255, 230), null, 0, false);
            const op = flash.addComponent(UIOpacity);
            op.opacity = 220;
            tween(op).to(0.32, { opacity: 0 }).call(() => { if (flash.isValid) flash.destroy(); }).start();

            // Attempt live PNG snapshot export on Web!
            try {
                if (typeof document !== 'undefined') {
                    const canvas = document.querySelector('canvas') as HTMLCanvasElement | null;
                    if (canvas) {
                        const url = canvas.toDataURL('image/png');
                        const a = document.createElement('a');
                        a.href = url;
                        a.download = `CozyCatTidy_Manor_${getTodayDateKey()}.png`;
                        a.click();
                    }
                }
            } catch {
                // Ignore tainted canvas / platform restriction cleanly
            }
            spawnFloatText(this.fxLayer, '庄园照拍好啦！', 0, 320, COLORS.textDark, 24);
        }, 0, 0, 28, COLORS.cream);

        createCozyButton(tools, '退出拍照', 182, 76, COLORS.woodSlot, () => {
            this.exitPolaroidMode();
        }, 216, 0, 25);
    }

    private exitPolaroidMode(): void {
        if (this.polaroidLayer && this.polaroidLayer.isValid) {
            this.polaroidLayer.destroy();
        }
        this.polaroidLayer = null;
        this.hudLayer.active = true;
        this.refreshRooms(true);
    }

    // ==================== 5. TASKS, CHESTS, 14-CAT BOOK, 30-LEVEL SELECT ====================
    // Use the same temporary receipt for tasks and chests. Only the latest claim should be visible.
    private activityReceipt(board: Node, summary: Node, name: string): () => Node {
        let receipt: Node | null = null;
        return () => {
            if (receipt) {
                Tween.stopAllByTarget(receipt);
                receipt.active = false;
                receipt.destroy();
            }
            summary.active = false;
            const note = createUINode(name, board);
            receipt = note;
            rewardBeat(createSpriteNode(note, HOME_ART + 'orangeHi', 88, 92, -214, 1));
            rewardShine(note, -214, 1, 53);
            tween(note).delay(1.8).call(() => {
                note.destroy();
                receipt = null;
                summary.active = true;
                fadeIn(summary);
            }).start();
            return note;
        };
    }

    private activityRow(panel: Node, name: string, y: number, h: number, ready: boolean) {
        const row = createUINode(name, panel);
        row.setPosition(0, y, 0);
        const line = row.addComponent(Graphics);
        line.strokeColor = new Color(188, 139, 94, 80);
        line.lineWidth = 2;
        line.moveTo(-280, -h / 2 + 2);
        line.lineTo(280, -h / 2 + 2);
        line.stroke();
        const highlight = ready ? createUINode('Claimable', row) : null;
        if (highlight) drawRoundedPanel(highlight, 594, h - 10, 20, COLORS.warmPanel, null, 0, false);
        return { row, highlight };
    }

    private activityStamp(row: Node, label: '已领取' | '已开启', fresh = false): void {
        const paw = createSpriteNode(row, 'textures/ui/cat_paw_overlay', 35, 35, 168, 1);
        if (fresh) {
            paw.setScale(1.32, 1.32, 1);
            tween(paw).to(0.18, { scale: Vec3.ONE }, { easing: 'backOut' }).start();
        }
        createLabel(row, label, 24, COLORS.leafInk, 232, 0, true, 88);
    }

    private activityProgress(row: Node, value: number, target: number, text: string): void {
        createLabel(row, text, 23, COLORS.textMuted, 218, 15, true, 134);
        const bar = createUINode('Progress', row);
        bar.setPosition(218, -17, 0);
        const g = drawRoundedPanel(bar, 112, 10, 5, COLORS.oat, null, 0, false);
        if (value > 0) {
            const width = 112 * value / target;
            g.fillColor = new Color(99, 159, 123);
            g.roundRect(-56, -5, width, 10, Math.min(5, width / 2));
            g.fill();
        }
    }

    private taskReward(parent: Node, task: typeof DAILY_TASKS[number], receipt = false): void {
        const reward = createUINode('TaskReward', parent);
        reward.setPosition(receipt ? (task.rewardProp ? -19 : 80) : -176, receipt ? 0 : -19, 0);
        const ink = receipt ? COLORS.textDark : COLORS.textMuted;
        createSpriteNode(reward, HOME_ART + 'fish', 39, 31, 0, 0);
        createLabel(reward, '+' + task.rewardFish, 25, ink, 62, 0, true, 72)
            .horizontalAlign = Label.HorizontalAlign.LEFT;
        if (task.rewardProp) {
            createSpriteNode(reward, 'textures/a5/prop_' + task.rewardProp, 35, 35, 114, 0);
            createLabel(reward, `${PROP_NAMES[task.rewardProp]} ×1`, 24, ink, 211, 0, true, 148)
                .horizontalAlign = Label.HorizontalAlign.LEFT;
        }
        if (receipt) reward.setScale(1.07, 1.07, 1);
    }

    private openDailyTasksModal(): void {
        const panel = this.createModalFrame('活动中心', 656, 1100, HOME_ART + 'gift');
        const manager = SaveManager.instance;
        this.addActivityHubTabs(panel, 'tasks');
        const board = createUINode('TaskBoard', panel);
        board.setPosition(0, 284, 0);
        drawModalTray(board, 130);
        const summary = createUINode('TaskSummary', board);
        createSpriteNode(summary, HOME_ART + 'orangeOffer', 88, 92, -214, 1);
        createSpriteNode(summary, 'textures/a2/glint', 32, 32, -161, 26);
        createLabel(summary, '庄园任务', 32, COLORS.textDark, -62, 0, true, 171);
        const tag = createSpriteNode(summary, HOME_ART + 'pill', 218, 76, 147, 0);
        const count = createLabel(tag, '', 25, COLORS.textDark, 0, 0, true, 186);
        const refreshCount = () => {
            const ready = manager.getClaimableTaskCount();
            const claimed = DAILY_TASKS.filter(t => manager.data.claimedTasks.includes(t.id)).length;
            count.string = tr(ready ? fmt`${ready} 项可领取` : claimed === DAILY_TASKS.length
                ? '奖励已领完' : fmt`已领 ${claimed} / ${DAILY_TASKS.length}`);
            count.color = ready ? COLORS.cranberry : claimed === DAILY_TASKS.length ? COLORS.leafInk : COLORS.textMuted;
        };
        refreshCount();

        const showReceipt = this.activityReceipt(board, summary, 'TaskReceipt');

        const icons: Record<typeof DAILY_TASKS[number]['metric'], [string, number, number]> = {
            pets: [HOME_ART + 'cat', 74, 57],
            matches: ['textures/a5/basket', 66, 65],
            wishes: ['textures/a5/goods_yarn_ball', 66, 62],
            gacha: ['textures/garden/wish_machine', 52, 71],
            harvests: ['textures/garden/wish_crop_berry', 61, 70],
            furniture: [HOME_ART + 'chair', 74, 58],
            hats: ['textures/wardrobe/hat_beret', 69, 55],
            levels: [HOME_ART + 'flag', 75, 53],
        };
        DAILY_TASKS.forEach((task, i) => {
            const progress = manager.getTaskProgress(task);
            const claimed = manager.data.claimedTasks.includes(task.id);
            const ready = !claimed && progress >= task.target;
            const { row, highlight } = this.activityRow(panel, `TaskRow_${task.id}`, 162 - i * 92, 92, ready);
            const [texture, w, h] = icons[task.metric];
            createSpriteNode(row, texture, w, h, -248, 0);
            const title = createLabel(row, task.title, 26, claimed ? COLORS.textMuted : COLORS.textDark, -31, 19, true, 330);
            title.horizontalAlign = Label.HorizontalAlign.LEFT;
            this.taskReward(row, task);
            if (claimed) {
                this.activityStamp(row, '已领取');
            } else if (ready) {
                const button = createCozyButton(row, '领取', 130, 64, COLORS.gold, () => {
                    if (!this.canUsePanel(panel)) return;
                    const reward = manager.claimTask(task.id);
                    if (!reward) return;
                    AudioManager.instance.playSfx('sfx_win');
                    this.refreshCurrency();
                    button.active = false;
                    button.destroy();
                    highlight?.destroy();
                    title.color = COLORS.textMuted;
                    this.activityStamp(row, '已领取', true);
                    refreshCount();
                    const note = showReceipt();
                    createLabel(note, '已领取', 28, COLORS.leafInk, reward.rewardProp ? -102 : -48, 0);
                    this.taskReward(note, reward, true);
                }, 213, 0, 26, COLORS.textDark, false, 88);
                guideAction(panel, button, 130, 64);
            } else {
                this.activityProgress(row, progress, task.target, `${progress} / ${task.target}`);
            }
        });
    }

    private chestRewards(parent: Node, chest: typeof MILESTONE_CHESTS[number], receipt = false): void {
        const rewards = [
            { icon: HOME_ART + 'fish', name: '鱼干', amount: '+' + chest.rewardFish, x: -171, w: 40, h: 31 },
            { icon: 'textures/a5/prop_magnet', name: PROP_NAMES.magnet, amount: '×' + chest.rewardMagnet, x: -39, w: 36, h: 36 },
            { icon: 'textures/a5/prop_extraSlot', name: PROP_NAMES.extraSlot, amount: '×' + chest.rewardExtraSlot, x: 60, w: 40, h: 36 },
        ];
        rewards.forEach(({ icon, name, amount, x, w, h }, i) => {
            if (receipt) {
                const cx = -96 + i * 145;
                createSpriteNode(parent, icon, w * 1.3, h * 1.3, cx, 19);
                createLabel(parent, `${name} ${amount}`, 24, COLORS.textDark, cx, -24, true, 142);
            } else {
                createSpriteNode(parent, icon, w, h, x, -22);
                createLabel(parent, amount, 25, COLORS.textDark, x + (i ? 49 : 71), -22, true, i ? 48 : 85)
                    .horizontalAlign = Label.HorizontalAlign.LEFT;
            }
        });
    }

    private openMilestoneChestsModal(page = this.chestPage): void {
        const panel = this.createModalFrame('活动中心', 656, 1100, HOME_ART + 'gift');
        const manager = SaveManager.instance;
        const { ownedFurniture, claimedChests } = manager.data;
        const owned = ownedFurniture.length;
        this.addActivityHubTabs(panel, 'chests');
        const perPage = 6;
        const pages = Math.ceil(MILESTONE_CHESTS.length / perPage);
        const next = manager.getNextClaimableChest();
        page ??= next ? Math.floor(MILESTONE_CHESTS.indexOf(next) / perPage) : 0;
        this.chestPage = page;
        const group = (index: number) => MILESTONE_CHESTS.slice(index * perPage, (index + 1) * perPage);
        const canOpen = (ch: typeof MILESTONE_CHESTS[number]) =>
            !claimedChests.includes(ch.id) && owned >= ch.requiredFurniture;
        const visible = group(page);
        const board = createUINode('ChestBoard', panel);
        board.setPosition(0, 282, 0);
        drawModalTray(board, 134);
        const summary = createUINode('ChestSummary', board);
        createSpriteNode(summary, HOME_ART + 'orangeOffer', 88, 92, -214, 1);
        createSpriteNode(summary, 'textures/a2/glint', 30, 30, -161, 30);
        createLabel(summary, '里程碑宝箱', 30, COLORS.textDark, -58, 20, true, 169);
        createLabel(summary, fmt`家具 ${owned} / ${FURNITURE_LIST.length} 件`, 23, COLORS.textMuted, -58, -21, false);
        const tag = createSpriteNode(summary, HOME_ART + 'pill', 223, 76, 149, 0);
        const hint = createLabel(tag, '', 24, COLORS.textDark, 0, 0, true, 197);
        const refreshHint = () => {
            const count = visible.filter(canOpen).length;
            const next = visible.find(ch => owned < ch.requiredFurniture);
            const complete = MILESTONE_CHESTS.every(ch => claimedChests.includes(ch.id));
            hint.string = tr(count ? fmt`本页 ${count} 个可开` : next ? fmt`再添 ${next.requiredFurniture - owned} 件`
                : complete ? '全部已开启' : '本页已开完');
            hint.color = count ? COLORS.cranberry : next ? COLORS.textMuted : COLORS.leafInk;
        };
        refreshHint();
        const showReceipt = this.activityReceipt(board, summary, 'ChestReceipt');

        visible.forEach((ch, i) => {
            const claimed = claimedChests.includes(ch.id);
            const ready = canOpen(ch);
            const { row, highlight } = this.activityRow(panel, `ChestRow_${ch.id}`, 151 - i * 106, 106, ready);
            // The artwork follows the stable save ID. Display the actual furniture threshold.
            const tall = ch.id === 'chest_4' || ch.id === 'chest_9' || ch.id === 'chest_60';
            createSpriteNode(row, 'textures/milestones/' + ch.id, tall ? 68 : 74, 60, -247, 14);
            createLabel(row, fmt`${ch.requiredFurniture} 件`, 24, COLORS.textMuted, -247, -32, true, 96);
            const title = createLabel(row, ch.title, 26, claimed ? COLORS.textMuted : COLORS.textDark, -28, 21, true, 326);
            title.horizontalAlign = Label.HorizontalAlign.LEFT;
            this.chestRewards(row, ch);
            if (claimed) {
                this.activityStamp(row, '已开启');
            } else if (ready) {
                const button = createCozyButton(row, '开启', 130, 64, COLORS.gold, () => {
                    if (!this.canUsePanel(panel)) return;
                    const reward = manager.claimMilestoneChest(ch.id);
                    if (!reward) return;
                    AudioManager.instance.playSfx('sfx_win');
                    this.refreshCurrency();
                    button.active = false;
                    button.destroy();
                    highlight?.destroy();
                    title.color = COLORS.textMuted;
                    this.activityStamp(row, '已开启', true);
                    refreshHint();
                    this.chestRewards(showReceipt(), reward, true);
                }, 213, 0, 26, COLORS.textDark, false, 88);
                guideAction(panel, button, 130, 64);
            } else {
                this.activityProgress(row, owned, ch.requiredFurniture, fmt`差 ${ch.requiredFurniture - owned} 件`);
            }
        });

        for (let i = 0; i < pages; i++) {
            const entries = group(i);
            const label = fmt`${entries[0].requiredFurniture}–${entries[entries.length - 1].requiredFurniture} 件家具`;
            const ready = i !== page && entries.some(canOpen);
            this.catalogTab(panel, label, i, pages, -481, page === i, () => this.openMilestoneChestsModal(i), ready);
        }
    }

    // ==================== 5B. ZONE OPENING STORY CUTSCENE MODAL ====================
    private openZoneStoryModal(zoneId: ManorZoneId, lineIdx = 0): void {
        const story = ZONE_STORIES.find(s => s.zoneId === zoneId);
        if (!story) return;
        const save = SaveManager.instance.data;
        const alreadyViewed = save.viewedZoneStories.indexOf(zoneId) !== -1;
        const line = story.lines[Math.min(lineIdx, story.lines.length - 1)];
        const catDef = CATS.find(c => c.id === line.speakerCatId) || CATS[0];
        const isLast = lineIdx >= story.lines.length - 1;

        const zone = MANOR_ZONES.find(z => z.id === zoneId);
        const panel = this.createModalFrame(story.title, 656, 996, zone?.icon);
        const stage = createUINode('StoryStage', panel);
        stage.setPosition(0, 169, 0);
        drawModalTray(stage, 410);
        const scene = createUINode('StageWindow', stage);
        ensureUITransform(scene, 542, 350);
        scene.addComponent(Mask).type = Mask.Type.GRAPHICS_RECT;
        const room = zoneId === 'shop' ? HOME_ART + 'room' : ROOM_ART[zoneId]?.texture;
        if (room) createSpriteNode(scene, room, 542, 697, 0, 92);
        createSpriteNode(scene, 'textures/furniture/furn_rug_s0', 348, 126, 0, -107);
        const portrait = createSpriteNode(scene, catDef.texture, 256, 256, 0, 14);
        portrait.setScale(0.94, 0.94, 1);
        tween(portrait).to(0.2, { scale: new Vec3(1, 1, 1) }, { easing: 'quadOut' }).start();

        const tag = createSpriteNode(stage, HOME_ART + 'mission', 384, 82, 0, -190);
        createLabel(tag, line.speakerName, 31, COLORS.textDark, -73, 1, true, 146);
        createLabel(tag, line.mood, 24, COLORS.textMuted, 78, 1, false, 134);

        // Prefer a natural pause over leaving a few characters alone on the last line.
        const text = tr(line.text);
        let split = 0;
        if (isEnglish() && text.length > 35 && text.length < 65) {
            // Balance short dialogue lines without cutting a word. Longer lines wrap in the box.
            const middle = text.length / 2;
            for (let i = 1; i < text.length; ++i) {
                if (text[i] === ' ' && Math.abs(i - middle) < Math.abs(split - middle)) split = i;
            }
        } else if (!isEnglish() && text.length > 16 && text.length <= 32) {
            const middle = text.length / 2;
            const limit = Math.min(16, text.length - 5);
            for (let i = text.length - limit; i <= limit; i++) {
                if ('，。！？'.includes(text[i - 1]) && Math.abs(i - middle) < Math.abs(split - middle)) split = i;
            }
            if (!split) {
                split = Math.ceil(middle);
                if (text[split - 1] === '一' && text.length - split < 16) split--;
            }
        }
        const dialogue = createLabel(panel, split ? text.slice(0, split) + '\n' + text.slice(split).trim() : text,
            isEnglish() ? 28 : 32, COLORS.textDark, 0, -158, false);
        dialogue.overflow = isEnglish() ? Label.Overflow.SHRINK : Label.Overflow.RESIZE_HEIGHT;
        dialogue.enableWrapText = true;
        dialogue.lineHeight = isEnglish() ? 39 : 52;
        ensureUITransform(dialogue.node, 548, isEnglish() ? 134 : 112);
        const progress = createUINode('DialogueProgress', panel);
        progress.setPosition(0, -268, 0);
        story.lines.forEach((_, i) => {
            const beat = createUINode('Beat', progress);
            beat.setPosition((i - (story.lines.length - 1) / 2) * 54, 0, 0);
            drawRoundedPanel(beat, 42, 10, 5, i === lineIdx ? COLORS.cranberry
                : i < lineIdx ? COLORS.binding : COLORS.woodSlot, null, 0, false);
        });

        const claim = isLast && !alreadyViewed;
        const btnText = !isLast ? '继续对话' : claim ? fmt`收下 ${story.rewardFish} 鱼干` : '回到庄园';
        const advance = createCozyButton(
            panel, btnText, 454, 88, claim ? COLORS.gold : COLORS.cranberry,
            () => {
                if (!isLast) {
                    AudioManager.instance.playSfx('sfx_meow', 0.75);
                    this.openZoneStoryModal(zoneId, lineIdx + 1);
                } else {
                    const claimed = SaveManager.instance.markZoneStoryViewed(zoneId, story.rewardFish);
                    this.closeModals();
                    if (claimed) {
                        AudioManager.instance.playSfx('sfx_win');
                        rewardShine(this.fxLayer, 0, 178, 210);
                        this.refreshCurrency();
                        spawnFloatText(this.fxLayer, fmt`开业红包 · 鱼干 +${story.rewardFish}`, 0, 210, new Color(216, 92, 46, 255), 24);
                    }
                }
            },
            0,
            -384,
            30,
            claim ? COLORS.textDark : COLORS.cream
        );
        guideAction(panel, advance, 454, 88);
    }

    private catSummary(panel: Node, name: string, dividerX: number): Node {
        const header = createUINode(name, panel);
        header.setPosition(0, 349, 0);
        const g = drawRoundedPanel(header, 600, 96, 22, COLORS.warmPanel, COLORS.seam, 2, false);
        g.fillColor = COLORS.wood;
        g.roundRect(dividerX - 1, -25, 2, 50, 1);
        g.fill();
        return header;
    }

    private openStoryAlbumModal(page = 0, catPage = 0): void {
        const panel = this.catPanel(catPage, 'theater');
        const save = SaveManager.instance.data;
        const total = ZONE_STORIES.length;
        const seen = ZONE_STORIES.filter(st => save.viewedZoneStories.includes(st.zoneId)).length;
        const remaining = ZONE_STORIES.filter(st => this.storyReady(st.zoneId)).length;
        const header = this.catSummary(panel, 'TheaterProgress', 12);
        createSpriteNode(header, 'textures/a5/goods_book', 52, 52, -242, 0);
        createLabel(header, fmt`已看 ${seen} / ${total} 幕`, 28, COLORS.textDark, -105, 0, true, 196);
        const tip = remaining ? fmt`${remaining} 幕待看` : seen === total ? '全部看完啦' : '开放新区解锁故事';
        createLabel(header, tip, 25, remaining ? COLORS.cranberry : COLORS.textMuted, 151, 0, !!remaining, 225);

        const perPage = 6;
        const slice = ZONE_STORIES.slice(page * perPage, (page + 1) * perPage);
        const first = slice.find(st => this.storyReady(st.zoneId));
        slice.forEach((st, idx) => {
            const zone = MANOR_ZONES.find(z => z.id === st.zoneId)!;
            const unlocked = this.isZoneUnlocked(st.zoneId);
            const viewed = save.viewedZoneStories.includes(st.zoneId);
            const row = this.paperCard(panel, `StoryRow_${st.zoneId}`, 0, 228 - idx * 130, 600, 114,
                !unlocked ? 'muted' : st === first ? 'ready' : 'plain');
            const portrait = createUINode('Cast', row);
            portrait.setPosition(-236, 0, 0);
            drawRoundedPanel(portrait, 94, 94, 47, unlocked ? COLORS.woodSlot : COLORS.cream, COLORS.seam, 2, false);
            const mascot = CATS.find(c => c.id === st.lines[0].speakerCatId) || CATS[0];
            const avatar = createSpriteNode(portrait, mascot.texture, 94, 94);
            const title = createLabel(row, st.title, 28, unlocked ? COLORS.textDark : COLORS.textMuted,
                -19, 23, true, 300);
            title.horizontalAlign = Label.HorizontalAlign.LEFT;
            title.enableWrapText = false;
            const status = !unlocked ? fmt`还差 ${zone.unlockFurnitureCount - save.ownedFurniture.length} 件家具`
                : viewed ? '已看完' : fmt`首看 +${st.rewardFish} 鱼干`;
            createLabel(row, status, 24, unlocked && !viewed ? COLORS.cranberry : COLORS.textMuted,
                -19, -23, false, 300).horizontalAlign = Label.HorizontalAlign.LEFT;
            if (!unlocked) {
                avatar.getComponent(Sprite)!.color = new Color(131, 111, 94, 176);
                createSpriteNode(row, 'textures/a2/lock', 48, 52, 211, 0);
                return;
            }
            createCozyButton(row, viewed ? '重温' : '看故事', 138, 70, st === first ? COLORS.cranberry
                : viewed ? COLORS.cream : COLORS.woodSlot, () => this.openZoneStoryModal(st.zoneId),
                211, 0, 26, st === first ? COLORS.cream : viewed ? COLORS.textMuted : COLORS.textDark, st !== first);
        });

        const pages = Math.ceil(total / perPage);
        for (let i = 0; i < pages; i++) {
            const start = i * perPage;
            const end = Math.min(total, start + perPage);
            const pending = ZONE_STORIES.slice(start, end).some(st => this.storyReady(st.zoneId));
            const tab = createCozyButton(panel, fmt`第 ${start + 1} – ${end} 幕`, 600 / pages - 16, 56,
                page === i ? COLORS.woodSlot : COLORS.cream,
                () => { if (page !== i) this.openStoryAlbumModal(i, catPage); },
                (i - (pages - 1) / 2) * 600 / pages, -534, 25, page === i ? COLORS.cranberry : COLORS.textMuted, true);
            if (pending && page !== i) this.markReady(tab, 108, 12);
        }
    }

    private storyReady(zoneId: ManorZoneId): boolean {
        return this.isZoneUnlocked(zoneId) && !SaveManager.instance.data.viewedZoneStories.includes(zoneId);
    }

    private catPanel(page: number, active: 'book' | 'wardrobe' | 'theater'): Node {
        const panel = this.createModalFrame('猫咪乐园', 656, 1180, HOME_ART + 'cat');
        const save = SaveManager.instance.data;
        const hasUnreadStory = ZONE_STORIES.some(st => this.storyReady(st.zoneId));
        this.catalogTab(panel, '好感图鉴', 0, 3, 444, active === 'book', () => this.openCatBookModal(page));
        this.catalogTab(panel, '头饰衣橱', 1, 3, 444, active === 'wardrobe', () => {
            const first = CATS.slice(0, page * CATS_PER_PAGE).filter(cat => save.unlockedCats.includes(cat.id)).length;
            this.openCatWardrobe(first, page);
        });
        this.catalogTab(panel, '开业剧场', 2, 3, 444, active === 'theater',
            () => this.openStoryAlbumModal(0, page), active !== 'theater' && hasUnreadStory);
        return panel;
    }

    private openCatWardrobe(index: number, page = 0): void {
        this.drawHatWardrobe(this.catPanel(page, 'wardrobe'), index);
    }

    // Resolve the same two routes as furniture construction and level rewards, including the party cat.
    private catArrivalHint(cat: typeof CATS[number]): { title: string; place: string; detail: string } {
        const piece = FURNITURE_LIST.find(f => f.attractCatId === cat.id);
        const level = LEVELS.find(l => l.asmr?.rewardCatId === cat.id);
        if (!piece) {
            if (!level) return { title: '未入住', place: '', detail: cat.unlockDesc };
            return {
                title: fmt`通关第 ${level.id} 关`,
                place: MODE_LABELS[level.mode].full,
                detail: level.mode === 'asmr_spa' ? '帮流浪猫洗个澡，接它回家' : '通关后猫咪就会入住',
            };
        }

        const zone = MANOR_ZONES.find(z => z.id === piece.zone)!;
        const save = SaveManager.instance.data;
        const missing = zone.unlockFurnitureCount - save.ownedFurniture.length;
        let detail: string;
        if (level) detail = fmt`或通关第 ${level.id} 关 · ${MODE_LABELS[level.mode].full}`;
        else if (missing > 0) detail = fmt`再添 ${missing} 件家具开放${zone.name}`;
        else if (save.fish < piece.cost) detail = fmt`还差 ${piece.cost - save.fish} 鱼干`;
        else detail = fmt`花 ${piece.cost} 鱼干即可建造`;
        return { title: fmt`建造${piece.name}`, place: zone.name, detail };
    }

    private affectionTrack(parent: Node, growth: ReturnType<SaveManager['catGrowth']>, x: number, y: number, width: number): void {
        const track = createUINode('AffectionTrack', parent);
        track.setPosition(x, y, 0);
        const g = drawRoundedPanel(track, width, 16, 8, new Color(242, 223, 207), null, 0, false);
        const fill = width * growth.fraction;
        if (fill <= 0) return;
        g.fillColor = growth.maxLevel ? new Color(104, 162, 119) : new Color(229, 111, 117);
        g.roundRect(-width / 2, -8, fill, 16, Math.min(8, fill / 2));
        g.fill();
    }

    private growthHint(growth: ReturnType<SaveManager['catGrowth']>): string {
        if (growth.full) return '好感已满';
        return growth.maxLevel ? '已达最高等级' : fmt`差 ${growth.remaining} 点升级`;
    }

    private openCatBookModal(page = 0): void {
        const panel = this.catPanel(page, 'book');
        const manager = SaveManager.instance;
        const save = manager.data;
        const count = CATS.filter(cat => save.unlockedCats.includes(cat.id)).length;
        const header = this.catSummary(panel, 'AlbumProgress', -36);
        createSpriteNode(header, 'textures/ui/cat_paw_overlay', 48, 48, -251, 0);
        createLabel(header, fmt`入住 ${count} / ${CATS.length}`, 27, COLORS.textDark, -144, 14, true, 152);
        createLabel(header, '摸摸 +2  ·  心愿 +10', 25, COLORS.cranberry, 132, 18, true, 286);
        createLabel(header, '升级可增加离线鱼干', 23, COLORS.textMuted, 132, -18, false, 286);
        const track = createUINode('Residents', header);
        track.setPosition(-144, -19, 0);
        const g = drawRoundedPanel(track, 146, 12, 6, COLORS.oat, null, 0, false);
        if (count) {
            const width = 146 * count / CATS.length;
            g.fillColor = new Color(99, 159, 123);
            g.roundRect(-73, -6, width, 12, Math.min(6, width / 2));
            g.fill();
        }

        const perPage = CATS_PER_PAGE;
        const slice = CATS.slice(page * perPage, (page + 1) * perPage);
        slice.forEach((cat, idx) => {
            const resident = save.unlockedCats.includes(cat.id);
            const card = this.paperCard(panel, `CatRow_${cat.id}`, 0, 214 - idx * 156, 600, 140,
                resident ? 'plain' : 'muted');
            const portrait = createUINode('Portrait', card);
            portrait.setPosition(-222, 0, 0);
            drawRoundedPanel(portrait, 118, 118, 59, resident ? COLORS.woodSlot : COLORS.cream, COLORS.seam, 2, false);
            const hat = resident && CAT_HATS.find(h => h.id === save.catEquippedHat[cat.id]);
            const size = hat ? 104 : 116;
            const avatar = createSpriteNode(portrait, cat.texture, size, size, 0, hat ? -7 : 0);
            if (hat) fitCatHat(createSpriteNode(avatar, hat.texture, 1, 1), hat.id, cat.id, 'sit', size);

            // Keep diary text and arrival hints aligned with the name.
            const line = (text: string, width: number, y: number, size: number, color: Color, bold: boolean, offset = 0) => {
                const label = createLabel(card, text, size, color, -139 + offset + width / 2, y, bold, width);
                label.horizontalAlign = Label.HorizontalAlign.LEFT;
                label.enableWrapText = false;
            };
            if (!resident) {
                avatar.getComponent(Sprite)!.color = new Color(131, 111, 94, 176);
                createSpriteNode(portrait, 'textures/a2/lock', 42, 46, 42, -37);
                const hint = this.catArrivalHint(cat);
                const nameWidth = isEnglish() ? 108 : 94;
                const hintStart = isEnglish() ? 122 : 96;
                line(cat.name, nameWidth, 27, 28, COLORS.textDark, true);
                line(hint.title, 274 - hintStart, 27, 23, COLORS.textMuted, false, hintStart);
                if (hint.place) {
                    const tag = createSpriteNode(card, HOME_ART + 'pill', 134, 54, 210, 26);
                    createLabel(tag, hint.place, 23, COLORS.textMuted, 0, 0, true, 112);
                }
                line(hint.detail, 414, -27, 25, COLORS.textMuted, false);
                return;
            }

            const growth = manager.catGrowth(cat);
            line(cat.name, isEnglish() ? 92 : 94, 40, 30, COLORS.textDark, true);
            const badge = createUINode('Affection', card);
            badge.setPosition(23, 40, 0);
            drawRoundedPanel(badge, 118, 40, 20, new Color(255, 231, 222), null, 0, false);
            createLabel(badge, fmt`好感 Lv.${growth.level}`, 23, COLORS.cranberry, 0, 0, true, 112);
            createSpriteNode(card, HOME_ART + 'fish', 36, 28, 111, 40);
            createLabel(card, fmt`离线约${growth.rate}/分`, 22, COLORS.leafInk, 207, 40, true, 150);
            this.affectionTrack(card, growth, -20, 0, 238);
            createLabel(card, this.growthHint(growth), 23, growth.maxLevel ? COLORS.leafInk : COLORS.cranberry,
                194, 0, true, 168);
            line(cat.diary, 414, -39, 24, COLORS.textMuted, false);
        });

        const pages = Math.ceil(CATS.length / perPage);
        for (let i = 0; i < pages; i++) {
            const range = `${i * perPage + 1} – ${Math.min(CATS.length, (i + 1) * perPage)}`;
            createCozyButton(panel, range, 600 / pages - 16, 56, page === i ? COLORS.woodSlot : COLORS.cream,
                () => { if (page !== i) this.openCatBookModal(i); }, (i - (pages - 1) / 2) * 600 / pages,
                -534, 25, page === i ? COLORS.cranberry : COLORS.textMuted, true);
        }
    }

    private openLevelSelectModal(page?: number): void {
        const panel = this.createModalFrame('选择关卡', 654, 1140, 'textures/a2/ticket');
        const save = SaveManager.instance.data;
        const currentLevel = save.maxUnlockedLevel;
        const pageSize = 15;
        const currentPage = Math.floor((Math.min(currentLevel, LEVELS.length) - 1) / pageSize);
        const shownPage = page ?? currentPage;
        // Endless runs share the same save list, but have no card in these four pages.
        const completed = new Set(save.completedLevels);
        const cleared = LEVELS.filter(lvl => completed.has(lvl.id)).length;
        if (currentLevel > LEVELS.length) {
            const banner = this.paperCard(panel, 'Endless', 0, 354, 592, 194, 'ready');
            const mode = MODE_LABELS[getLevelConfig(currentLevel).mode].full;
            createSpriteNode(banner, HOME_ART + 'orangeHi', 110, 110, -216, 0);
            createLabel(banner, '无限模式', 32, COLORS.textDark, -38, 44, true, 218);
            createLabel(banner, fmt`第 ${currentLevel} 关 · ${mode}`, 24, COLORS.cranberry, -38, 0, true, 246);
            createLabel(banner, fmt`精选关已通关 ${cleared} / ${LEVELS.length}`, 22, COLORS.textMuted, -38, -44, false, 246);
            const endless = createCozyButton(banner, '继续挑战', 164, 88, COLORS.cranberry,
                () => this.cbs.onPlayLevel(currentLevel), 186, 0, 27, COLORS.cream);
            guideAction(panel, endless, 164, 88);
        } else {
            this.manorProgress(panel, HOME_ART + 'orangeHi', fmt`已通关 ${cleared} / ${LEVELS.length} 关`,
                currentLevel === LEVELS.length ? '通关后开启无限模式 · 星标关可重玩'
                    : fmt`当前第 ${currentLevel} 关 · 逐关解锁，星标可重玩`, cleared / LEVELS.length);
        }

        const slice = LEVELS.slice(shownPage * pageSize, (shownPage + 1) * pageSize);
        slice.forEach((lvl, idx) => {
            const cx = (idx % 3 - 1) * 202;
            const cy = 168 - Math.floor(idx / 3) * 132;
            const mode = MODE_LABELS[lvl.mode];
            const current = currentLevel === lvl.id;
            const done = completed.has(lvl.id);
            if (!SaveManager.instance.canPlayLevel(lvl.id)) {
                const locked = this.paperCard(panel, `Level_${lvl.id}`, cx, cy, 186, 116, 'muted');
                createSpriteNode(locked, 'textures/a2/lock', 36, 40, -30, 22);
                createLabel(locked, String(lvl.id), 34, COLORS.textMuted, 27, 22, true, 60);
                createLabel(locked, mode.full, 24, COLORS.textMuted, 0, -27, false, 166);
                return;
            }
            const card = this.paperCard(panel, `Level_${lvl.id}`, cx, cy, 186, 116, current ? 'ready' : 'plain');
            if (current) createLabel(card, '当前', 23, COLORS.cranberry, done ? -55 : -29, 22, true, 54);
            else createSpriteNode(card, 'textures/' + mode.icon, 46, 46, done ? -56 : -30, 22);
            createLabel(card, String(lvl.id), 36, current ? COLORS.cranberry : COLORS.textDark, done ? 2 : 27, 22, true, 60);
            if (done) createSpriteNode(card, 'textures/ui/icon_star', 34, 34, 58, 24);
            createLabel(card, mode.full, 24, current ? COLORS.cranberry : COLORS.textMuted, 0, -27, current, 166);
            touchTarget(card, 186, 116);
            bindButtonPress(card, () => this.cbs.onPlayLevel(lvl.id));
            if (current) guideAction(panel, card, 186, 116);
        });

        ['1–15', '16–30', '31–45', '46–60'].forEach((lbl, pIdx) => {
            this.paperTab(panel, lbl, pIdx, 4, -486, shownPage === pIdx, () => this.openLevelSelectModal(pIdx));
        });
    }

    private openHowToPlayModal(): void {
        const panel = this.createModalFrame('玩法指南', 654, 1080, 'textures/a5/goods_book');
        const board = createUINode('PlayGuide', panel);
        board.setPosition(0, 245, 0);
        drawModalTray(board, 356);
        const modes = [
            [MODE_LABELS.shelf.icon, MODE_LABELS.shelf.full, '同格 3 件同款，自动打包'],
            [MODE_LABELS.order_rush.icon, MODE_LABELS.order_rush.full, '按单配餐，别让猫咪久等'],
            [MODE_LABELS.packing.icon, MODE_LABELS.packing.full, '轻点旋转，拖动填满木箱'],
            ['asmr/tool_brush', 'ASMR', '选对工具，在目标上滑动'],
        ];
        modes.forEach(([icon, mode, tip], idx) => {
            const y = 108 - idx * 72;
            createSpriteNode(board, 'textures/' + icon, 52, 52, -231, y);
            createLabel(board, mode, 26, COLORS.textDark, -126, y, true, 116).horizontalAlign = Label.HorizontalAlign.LEFT;
            const instruction = createLabel(board, tip, 24, COLORS.textMuted, 108, y, false, 304);
            instruction.horizontalAlign = Label.HorizontalAlign.LEFT;
            if (isEnglish()) {
                instruction.enableWrapText = true;
                instruction.lineHeight = 28;
                ensureUITransform(instruction.node, 304, 60);
            }
        });

        const note = (y: number, icon: string, title: string, first: string, second: string) => {
            const row = this.paperCard(panel, title, 0, y, 592, 194);
            createSpriteNode(row, HOME_ART + icon, 118, 118, -204, 0);
            createLabel(row, title, 29, COLORS.textDark, 76, 51, true, 382).horizontalAlign = Label.HorizontalAlign.LEFT;
            createLabel(row, first, 24, COLORS.textMuted, 76, 0, false, 382).horizontalAlign = Label.HorizontalAlign.LEFT;
            createLabel(row, second, 24, COLORS.textMuted, 76, -46, false, 382).horizontalAlign = Label.HorizontalAlign.LEFT;
        };
        note(-56, 'chair', '装扮庄园', '用鱼干添家具、换墙纸和地板', '点家具还能换造型');
        note(-272, 'orangeOffer', '扭蛋与心愿', fmt`每 ${SaveManager.spinCost} 颗星扭一次，有机会得挂饰`, '点金色气泡，帮猫咪实现心愿');

        const level = SaveManager.instance.data.currentLevel;
        const play = createCozyButton(panel, fmt`开始营业 · 第 ${level} 关`, 492, 84, COLORS.cranberry,
            () => this.cbs.onPlayLevel(level), 0, -456, 30, COLORS.cream);
        guideAction(panel, play, 492, 84);
    }
}
