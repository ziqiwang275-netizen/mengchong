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
    Sprite,
    Tween,
    tween,
    UIOpacity,
    Vec2,
    Vec3,
} from 'cc';
import { ShopMotion } from './ShopMotion';
import { progressHint, renovationMilestone, renovationOptions } from './RenovationGoal';
import { layoutShop, ShopEdits, ShopStylePreview, shopPosition, SHOP_SET, ShopSlot, useWideCounter } from './FurnishedShop';
import { AssetManager } from '../core/AssetManager';
import { AudioManager } from '../core/AudioManager';
import {
    CAT_HATS,
    CATS,
    DAILY_TASKS,
    FURNITURE_LIST,
    GARDEN_CROPS,
    getDailyChallengeLevel,
    getLevelConfig,
    getTodayDateKey,
    LEVELS,
    MANOR_HEIGHT,
    MANOR_WIDTH,
    MANOR_ZONES,
    MILESTONE_CHESTS,
    PROSPERITY_TIERS,
    ROOM_FLOOR_STYLES,
    ROOM_THEMES,
    ROOM_WALL_STYLES,
    SEVEN_DAY_REWARDS,
    WALL_DECORS,
    ZONE_STORIES,
} from '../core/GameConfig';
import { SaveManager } from '../core/SaveManager';
import { FurnitureDef, ManorZoneId } from '../core/Types';
import { CatAgent, fitCatHat } from '../gameplay/CatAgent';
import {
    COLORS,
    bindButtonPress, fadeIn, gestureDistance, onLayout, touchTarget,
    createCozyButton,
    createLabel,
    createSpriteNode,
    createUINode,
    drawRoundedPanel,
    drawPaperPanel,
    ensureUITransform,
    spawnFloatText,
    spawnSparkles,
} from '../ui/UIHelper';

const MODE_LABELS = {
    shelf: '货架分拣', packing: '空间装箱', order_rush: '甜品出餐',
    asmr_spa: '猫咪洗护', asmr_clean: '深度清洁', asmr_unbox: '拆箱组装',
    asmr_onsen: '樱花温泉', asmr_garden: '花房种植', asmr_cake: '手作蛋糕',
};

export interface HomeLocation {
    zone: ManorZoneId;
    overview: boolean;
}

export interface HomeCallbacks {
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

export class ShopHomeView {
    private root: Node;
    private cbs: HomeCallbacks;

    // 2880 x 2760 scrollable 12-zone (4x3) manor world
    private mapViewport: Node;
    private mapWorld: Node;
    private roomLayer: Node;
    private rooms = new Map<ManorZoneId, Node>();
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

    private get openingHeight(): number {
        return this.safeHalf * 2 - this.headerHeight - this.dockHeight - this.playHeight - this.guideHeight;
    }

    private get openingZoom(): number { return 720 / 702; }
    private get openingTop(): number { return this.safeHalf - this.headerHeight; }

    private funBadgeNode: Node | null = null;
    private funBadgeLabel: Label | null = null;
    private decorBadgeNode: Node | null = null;
    private decorBadgeLabel: Label | null = null;
    private polaroidLayer: Node | null = null;

    private activeZone: ManorZoneId = 'shop';
    private decorEditMode = false;
    private isConstructing = false;
    private editBanner: Node | null = null;
    private editTools: Node;
    private editTitle: Label;
    private editHint: Label;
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
    private apron: Node | null = null;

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
    private zSortTimer = 0;

    public get location(): HomeLocation {
        return { zone: this.activeZone, overview: this.mapZoom <= 0.48 };
    }

    constructor(parent: Node, cbs: HomeCallbacks, location?: HomeLocation) {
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
        const vpMask = this.mapViewport.addComponent(Mask);
        vpMask.type = Mask.Type.GRAPHICS_RECT;

        // Warm pastel canvas backdrop visible cleanly when zoomed out to full manor overview
        createSpriteNode(this.mapViewport, HOME_ART + 'plaster', 720, 1280);

        this.mapWorld = createUINode('MapWorld', this.mapViewport);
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
        if (agent.def.zone === 'shop') {
            this.focusZone('shop', false);
            agent.reactToPet();
            AudioManager.instance.playSfx('cat_chirp', 0.72);
            return;
        }
        // A directly selected level may award a cat before its own room opens.
        const zone = MANOR_ZONES.find(z => z.id === agent.def.zone && this.isZoneUnlocked(z.id)) || MANOR_ZONES[0];
        const pos = rug ? this.getSafeFurnPos(rug) : zone.id === 'library' || zone.id === 'music_room' || zone.id === 'art_studio' || zone.id === 'cinema' || zone.id === 'observatory' ? this.arrivalSpot(zone.id)
            : { x: zone.centerX, y: zone.centerY - 224 };
        this.activeZone = zone.id;
        this.updateZoneTabVisuals();
        if (zone.id === 'art_studio' || zone.id === 'cinema' || zone.id === 'observatory') this.focusZone(zone.id, false);
        else this.focusPointInWorld(pos.x, pos.y + 100);
        agent.welcome(pos.x, pos.y + (rug ? 30 : 0), !!rug);
        AudioManager.instance.playSfx('cat_chirp', 0.72);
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

        // One large target per room above cats and decor. Use the same access
        // rules as the room picker: locked rooms show their requirements.
        const layer = this.overviewLayer = createUINode('Overview', this.mapWorld);
        const count = SaveManager.instance.data.ownedFurniture.length;
        const unlocked = MANOR_ZONES.filter(zone => this.isZoneUnlocked(zone.id)).length;
        const title = createUINode('MapTitle', layer);
        createLabel(title, '庄园全景', 144, COLORS.textDark, 0, 0, true);
        for (const side of [-1, 1]) {
            createSpriteNode(title, 'textures/a2/glint', 86, 86, side * 393, 0);
            const line = createUINode('Rule', title);
            drawRoundedPanel(line, 322, 10, 5, COLORS.wood, null, 0, false);
            line.setPosition(side * 649, 0, 0);
        }
        const hint = createLabel(layer, '已开放 ' + unlocked + ' / ' + MANOR_ZONES.length + '   ·   点击房间查看近景',
            100, COLORS.textMuted, 0, 0, true).node;
        onLayout(layer, () => {
            const offset = (this.mapHalfHeight / this.MIN_ZOOM + MANOR_HEIGHT / 2) / 2;
            title.setPosition(0, offset, 0);
            hint.setPosition(0, -offset, 0);
        });
        for (const zone of MANOR_ZONES) {
            const open = this.isZoneUnlocked(zone.id);
            const tile = createUINode(zone.id, layer);
            tile.setPosition(zone.centerX, zone.centerY, 0);
            if (open) ensureUITransform(tile, 716, 916);
            else drawRoundedPanel(tile, 706, 906, 32, new Color(255, 242, 219, 183), null, 0, false);
            const tag = createUINode('RoomName', tile);
            tag.setPosition(0, open ? 333 : 0, 0);
            drawRoundedPanel(tag, 584, open ? 139 : 266, 55, COLORS.cream, COLORS.woodDark, 9, false);
            createLabel(tag, zone.name, 92, COLORS.textDark, 0, open ? 0 : 58, true, 546);
            if (!open) {
                createSpriteNode(tag, 'textures/a2/lock', 94, 94, -156, -56);
                createLabel(tag, count + '/' + zone.unlockFurnitureCount, 80, COLORS.textMuted, 45, -56, true, 356);
            }
            tile.on(Node.EventType.TOUCH_END, () => {
                if (this.panMoved || this.isConstructing || this.mapZoom > 0.48) return;
                AudioManager.instance.playSfx('sfx_btn');
                this.focusZone(zone.id);
            });
        }
        const focus = this.overviewFocus = createUINode('SelectedZone', layer);
        drawRoundedPanel(focus, 682, 882, 38, new Color(255, 213, 114, 12),
            new Color(244, 139, 42), 32, false);
        this.updateZoneTabVisuals();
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
            this.syncOverview();
        }
        const { width, height } = this.mapViewport.getComponent(UITransform)!;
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
                if (zone.id === 'art_studio') {
                    // Light from the high panes falls onto the floor behind the movable easel.
                    const rays = createUINode('Skylight', background);
                    const beam = rays.addComponent(Graphics);
                    beam.fillColor = new Color(255, 247, 184, 27);
                    for (const x of [-174, -120, -45]) {
                        beam.moveTo(x, 290);
                        beam.lineTo(x + 31, 290);
                        beam.lineTo(x + 292, -348);
                        beam.lineTo(x + 182, -348);
                        beam.close();
                        beam.fill();
                    }
                    const strength = rays.addComponent(UIOpacity);
                    tween(strength).repeatForever(tween().to(5, { opacity: 72 }).to(6, { opacity: 245 })).start();
                }
                if (zone.id === 'music_room' || zone.id === 'art_studio') {
                    const highlights = zone.id === 'art_studio'
                        ? [[-124, 191, 0], [32, 55, 1.6], [119, 270, 3.3]]
                        : [[-197, 191, 0], [-92, 68, 1.6], [225, 161, 3.3]];
                    for (const [x, y, delay] of highlights) {
                        const mote = createSpriteNode(background, 'textures/a2/glint', 25, 25, x, y);
                        const alpha = mote.addComponent(UIOpacity);
                        alpha.opacity = 0;
                        tween(mote).delay(delay).repeatForever(tween()
                            .set({ position: new Vec3(x, y, 0) })
                            .to(2.7, { position: new Vec3(x + 15, y + 28, 0) }).delay(3.2)).start();
                        tween(alpha).delay(delay).repeatForever(tween().to(1.1, { opacity: 218 })
                            .to(1.6, { opacity: 0 }).delay(3.2)).start();
                    }
                }
                if (zone.id === 'library' || zone.id === 'cinema' || zone.id === 'observatory') {
                    // Pin highlights to the painted stars in the glass or behind the screen.
                    const stars = zone.id === 'observatory'
                        ? [[-262, 358, 0], [-213, 232, 1.3], [85, 256, 2.4], [97, 103, 3.6], [238, 220, 4.1]]
                        : zone.id === 'cinema'
                        ? [[-235, 265, 0], [102, 350, 1.3], [256, 191, 2.5], [-235, 89, 3.6]]
                        : [[-82, 317, 0], [86, 318, 1.7], [-114, 58, 3.1]];
                    for (const [x, y, delay] of stars) {
                        const light = createSpriteNode(background, 'textures/a2/glint', 30, 30, x, y);
                        const alpha = light.addComponent(UIOpacity);
                        alpha.opacity = 0;
                        tween(alpha).delay(delay).repeatForever(tween().to(0.65, { opacity: 194 })
                            .to(1.25, { opacity: 0 }).delay(3.4)).start();
                    }
                }
                if (zone.id === 'flower_shop') {
                    // Morning dew catches the light on the two climbing roses.
                    for (const [x, y, delay] of [[-248, 307, 0], [278, 230, 1.9], [215, 366, 3.2]]) {
                        const glint = createSpriteNode(background, 'textures/a2/glint', 27, 27, x, y);
                        const op = glint.addComponent(UIOpacity);
                        op.opacity = 0;
                        tween(op).delay(delay).repeatForever(tween().to(0.45, { opacity: 218 })
                            .to(0.78, { opacity: 0 }).delay(4.1)).start();
                    }
                }
                if (opening) {
                    // A small cloud stays inside the upper-left pane. The rays stay behind furniture.
                    const cloud = createSpriteNode(background, 'textures/asmr/build_dust', 53, 25, -94, 203);
                    const haze = cloud.addComponent(UIOpacity);
                    haze.opacity = 88;
                    tween(cloud).repeatForever(tween().to(14, { position: new Vec3(-47, 205, 0) },
                        { easing: 'sineInOut' }).to(16, { position: new Vec3(-94, 203, 0) }, { easing: 'sineInOut' })).start();
                    const rays = createUINode('WindowLight', background);
                    const beam = rays.addComponent(Graphics);
                    beam.fillColor = new Color(255, 250, 196, 26);
                    for (const x of [-345, -223, -98]) {
                        beam.moveTo(x, 110);
                        beam.lineTo(x + 34, 110);
                        beam.lineTo(x + 374, -415);
                        beam.lineTo(x + 280, -415);
                        beam.close();
                        beam.fill();
                    }
                    const strength = rays.addComponent(UIOpacity);
                    tween(strength).repeatForever(tween().to(4.3, { opacity: 58 })
                        .to(5.2, { opacity: 226 })).start();
                    // Subtle points of light in the sunbeam, behind all furniture.
                    for (const [x, y, size, delay] of [[-260, 140, 17, 0], [-305, 66, 11, 1.4], [-182, 260, 13, 2.3]]) {
                        const glint = createSpriteNode(background, 'textures/a2/glint', size, size, x, y);
                        const opacity = glint.addComponent(UIOpacity);
                        opacity.opacity = 0;
                        tween(glint).delay(delay).repeatForever(tween()
                            .to(3.9, { position: new Vec3(x + 29, y + 42, 0) })
                            .to(0.38, { position: new Vec3(x, y, 0) })).start();
                        tween(opacity).delay(delay).repeatForever(tween().to(1.1, { opacity: 185 })
                            .to(1.3, { opacity: 0 }).delay(1.9)).start();
                    }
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
                AudioManager.instance.playSfx('sfx_btn');
                this.showQuickDock(press.f, true);
            }
            if (press.held) return;
        }
        if (this.modalLayer.children.length > 0 || this.shopOverview || this.decorEditMode) return;
        let carouselTilt = 0;
        for (const agent of this.catAgents) {
            agent.update(dt);
            if (agent.occupiedFurnId === 'furn_carousel_bed') carouselTilt = agent.carouselTilt;
            this.refreshVisitor(agent);
        }
        if (this.carouselArt?.isValid) this.carouselArt.angle = carouselTilt;
        if (this.shopMotion && this.rooms.get('shop')?.active) {
            this.shopMotion.update(dt, this.shopSlots);
        }
        // Depth-sort cats by Y coordinate so lower (closer) cats naturally render in front of higher (further) cats
        this.zSortTimer += dt;
        if (this.zSortTimer >= 0.25 && this.catAgents.length > 1) {
            this.zSortTimer = 0;
            this.catAgents.sort((a, b) => b.node.position.y - a.node.position.y);
            this.catAgents.forEach((ag, idx) => {
                if (ag.node.isValid && ag.node.getSiblingIndex() !== idx) ag.node.setSiblingIndex(idx);
            });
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
        const maxX = Math.max(0, (scaledW - 720) / 2);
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
        this.zoomToggleLabel.string = this.mapZoom <= 0.48 ? '近景' : '全景';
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
            const n = createSpriteNode(this.mapWallDecorLayer, wd.texture, wd.width, wd.height, wd.x, wd.y);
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
        if (!saved) return { x: f.defaultX, y: f.defaultY };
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
            const base = -h / 2 + (plant ? h * 24 / 228 : 4);
            const depth = rug ? 7 : plant ? 10 : 13;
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
            const star = createSpriteNode(parent, 'textures/a2/glint', 33, 33, lens ? -53 : -20, lens ? 61 : 47);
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

    // Keep the controls outside the room even when the selected piece is at a screen edge.
    private shopDock(parent: Node): Node {
        const base = createUINode('FurnitureDock', parent);
        const controls = createUINode('Controls', base);
        onLayout(base, m => {
            const rail = this.dockHeight + this.playHeight;
            const inset = m.fullH / 2 - this.safeHalf;
            drawRoundedPanel(base, m.fullW + 10, rail + inset + 6, 0, COLORS.cream, COLORS.wood, 4, false);
            base.setPosition(0, -this.safeHalf + (rail - inset) / 2 - 3, 0);
            controls.setPosition(0, inset / 2 + 3, 0);
        });
        base.on(Node.EventType.TOUCH_START, (e: EventTouch) => { e.propagationStopped = true; });
        return controls;
    }

    private showQuickDock(f: FurnitureDef, held = false): void {
        this.clearQuickPopover();
        const pop = this.quickPopoverNode = createUINode('ShopQuick', this.hudLayer);
        const panel = this.shopDock(pop);
        fadeIn(pop);
        const hint = held ? (f.draggable ? '拖动调整位置，松手进入自由摆设' : '位置固定，松手预览造型')
            : (f.draggable ? '长按家具可直接拖动' : '位置固定，可更换造型');
        createLabel(panel, f.name, 32, COLORS.textDark, 0, held ? 30 : 82, true, 484);
        createLabel(panel, hint, 23, COLORS.textMuted, 0, held ? -26 : 34, false, 514);
        if (held) return;
        createCozyButton(panel, '×', 66, 66, COLORS.warmPanel, () => this.clearQuickPopover(), 292, 71, 36);
        createCozyButton(panel, '换造型', 208, 90, COLORS.mint, () => this.previewStyle(f), -222, -56, 28);
        createCozyButton(panel, f.draggable ? '移动' : '自由摆设', 208, 90, COLORS.gold,
            () => this.setDecorEditMode(true, f), 0, -56, 27);
        createCozyButton(panel, '改墙地', 208, 90, COLORS.warmPanel,
            () => this.openWardrobeThemeModal('finish', 0, 'shop'), 222, -56, 27);
        tween(pop).delay(5).call(() => {
            if (this.quickPopoverNode === pop) this.clearQuickPopover();
        }).start();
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
        const title = createLabel(panel, '', 24, COLORS.textDark, 0, 107, true, 642);
        const choices: Node[] = [];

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
            else this.shopMotion?.update(0, this.shopSlots);
        };
        const choose = (index: number) => {
            if (this.preview !== draft) return;
            display(index);
            title.string = f.name + '  ·  ' + (original === index ? '当前造型' : '预览中，尚未保存');
            choices.forEach((card, i) => {
                drawRoundedPanel(card, 206, 100, 22, i === index ? new Color(255, 231, 188) : COLORS.warmPanel,
                    i === index ? COLORS.cranberry : COLORS.seam, i === index ? 4 : 2, false);
            });
        };
        f.styles.forEach((style, i) => {
            const card = createUINode('StyleChoice', panel);
            card.setPosition((i - 1) * 222, 30, 0);
            ensureUITransform(card, 206, 100);
            const scale = Math.min(145 / f.width, 54 / f.height);
            createSpriteNode(card, style.texture, f.width * scale, f.height * scale, 0, 16);
            createLabel(card, style.name, 23, COLORS.textDark, 0, -29, true, 185);
            bindButtonPress(card, () => choose(i));
            choices.push(card);
        });
        choose(original);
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
        createCozyButton(panel, '取消', 282, 82, COLORS.warmPanel, () => finish(false), -153, -76, 27);
        createCozyButton(panel, '应用造型', 282, 82, COLORS.mint, () => finish(true), 153, -76, 27);
    }

    private showFurnitureQuickPopover(f: FurnitureDef, pos: { x: number; y: number }): void {
        this.clearQuickPopover();
        const pop = createUINode('FurnQuickPop', this.mapFxLayer);
        pop.setPosition(pos.x, pos.y + (f.height * f.scale) / 2 + 40, 0);
        drawRoundedPanel(pop, 278, 58, 22, new Color(255, 252, 242, 246), COLORS.outline, 3, true);

        createCozyButton(pop, '换造型', 124, 42, COLORS.mint, () => {
            const nextIdx = SaveManager.instance.cycleFurnitureStyle(f.id);
            const nextStyle = f.styles[nextIdx];
            AudioManager.instance.playSfx('sfx_hammer');
            this.clearQuickPopover();
            spawnSparkles(this.mapFxLayer, pos.x, pos.y, 12, '#FFA8B8');
            spawnFloatText(this.fxLayer, `${f.name} · 切换「${nextStyle.name}」造型！`, 0, 220, COLORS.textDark, 22);
            this.renderManorWorld(f.id);
        }, -66, 0, 17);

        createCozyButton(pop, '改墙地', 124, 42, COLORS.gold, () => {
            this.clearQuickPopover();
            this.openWardrobeThemeModal('finish', 0, f.zone);
        }, 66, 0, 17);

        pop.setScale(0.6, 0.6, 1);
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
        drawRoundedPanel(mist, 690, 880, 26, new Color(255, 248, 238, 178), COLORS.outline, 3, false);

        const badge = createUINode('LockBadge', mist);
        badge.setPosition(0, 20, 0);
        drawRoundedPanel(badge, 500, 172, 28, COLORS.cream, COLORS.outline, 4, true);
        createLabel(badge, `${z.name} · 待解锁`, 29, COLORS.textDark, 0, 44, true);
        createLabel(badge, z.subtitle, 20, COLORS.textMuted, 0, 4, false);
        createLabel(
            badge,
            `任选家具再添 ${z.unlockFurnitureCount - save.ownedFurniture.length} 件 · 已有 ${save.ownedFurniture.length}/${z.unlockFurnitureCount} 件`,
            19,
            new Color(214, 102, 56, 255),
            0,
            -42,
            true,
            468
        );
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
                const tag = createUINode('EditTag', node);
                tag.setPosition(0, (f.height * f.scale) / 2 + 12, 0);
                drawRoundedPanel(tag, 128, 34, 14, COLORS.gold, COLORS.outline, 2.5, false);
                createLabel(tag, f.draggable ? '拖动/点换造型' : '点击换造型', 15, COLORS.textDark, 0, 0, true);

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
                    const nx = Math.max(z.centerX - 270, Math.min(z.centerX + 270, origin.x + delta.x * invZ));
                    const ny = Math.max(z.centerY - 340, Math.min(z.centerY + 120, origin.y + delta.y * invZ));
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
                        spawnFloatText(this.fxLayer, `${f.name} · 切换「${nextStyle.name}」造型！`, 0, 220, COLORS.textDark, 23);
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
            drawRoundedPanel(
                bubble,
                compact ? 112 : 148,
                compact ? 42 : 44,
                20,
                compact
                    ? (canAfford ? new Color(197, 235, 204) : new Color(255, 248, 229))
                    : (canAfford ? COLORS.gold : new Color(244, 236, 224, 235)),
                compact ? COLORS.seam : COLORS.outline,
                compact ? 2 : 3,
                !compact
            );
            if (compact) {
                // The marker fits the original touch rectangle, including the furniture thumbnail.
                const scale = Math.min(64 / f.width, 46 / f.height);
                const thumb = createSpriteNode(crate, f.styles[0].texture, f.width * scale, f.height * scale, 0, 21);
                thumb.setSiblingIndex(0);
                createSpriteNode(bubble, 'textures/ui/icon_fish', 34, 34, -33, 0);
                createLabel(bubble, `${f.cost}`, 26, canAfford ? COLORS.leafInk : COLORS.textDark, 17, 0, true, 65);
            } else {
                createLabel(bubble, `${f.cost} 鱼干`, 24, COLORS.textDark, 0, 1, true);
            }

            if (canAfford && !compact) {
                tween(bubble)
                    .repeatForever(
                        tween()
                            .to(0.55, { position: new Vec3(0, 66, 0) })
                            .to(0.55, { position: new Vec3(0, 54, 0) })
                    )
                    .start();
            }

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
        this.mists.clear();
        this.overviewLayer?.destroy();
        this.overviewLayer = this.overviewFocus = null;
        const sound = (node: Node, name: string) => this.motionSound(node, name);
        this.shopMotion = new ShopMotion(this.mapFxLayer, sound);
        this.layoutFurnishedShop();
        this.renderRoomFinishesAndWallDecors();

        const save = SaveManager.instance.data;

        // 1. Render all 60 furniture pieces sorted cleanly by architectural layer (rugs -> Y-sorted floor -> ceiling lamps)!
        const getSortRank = (f: FurnitureDef): number => {
            if (f.id.includes('rug')) return -10000;
            if (!f.draggable && (f.id.includes('lamp') || f.id.includes('lantern') || f.id === 'furn_bakery_sign' || f.id === 'furn_cinema_screen')) return 10000;
            const p = this.shopSlots[f.id] || this.getSafeFurnPos(f);
            return -p.y;
        };
        const ownedIds = new Set(save.ownedFurniture);
        const sortedFurniture = FURNITURE_LIST.filter(f => ownedIds.has(f.id)
            || (!this.decorEditMode && f.zone !== 'shop' && this.isZoneUnlocked(f.zone)))
            .map(f => ({ f, rank: getSortRank(f) })).sort((a, b) => a.rank - b.rank);

        for (const { f } of sortedFurniture) {
            const owned = ownedIds.has(f.id);
            const pos = this.getSafeFurnPos(f);
            if (f.zone === 'shop' || this.decorEditMode || f.id === newlyBuiltFurnId) {
                this.renderPiece(f, pos, owned, this.mapDecorLayer, newlyBuiltFurnId);
            } else {
                const root = createUINode('Scenery_' + f.id, this.mapDecorLayer);
                this.scenery.push({ root, x: pos.x, y: pos.y, marker: !owned,
                    mount: () => this.renderPiece(f, pos, owned, root) });
            }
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
        if (this.decorEditMode) return;

        // Visitors keep roaming their own rooms, away from the enlarged shop props.
        const openRooms = MANOR_ZONES.filter(z => z.id !== 'shop' && this.isZoneUnlocked(z.id)).map(z => z.id);
        const paired = save.unlockedCats.indexOf('cat_ragdoll') >= 0;
        if (!paired) {
            const yarn = createSpriteNode(this.mapDecorLayer, HOME_ART + 'yarn', 147, 106);
            this.bindShopSlot('yarn', a => yarn.setPosition(a.x, a.y, 0));
        } else this.shopMotion.addYarn(this.mapDecorLayer, () => {
            if (this.panMoved || this.isConstructing || this.shopOverview) return;
            this.clearQuickPopover();
            this.shopMotion?.touch('yarn');
        });

        for (const cat of CATS) {
            if (save.unlockedCats.indexOf(cat.id) === -1) continue;
            const agent = new CatAgent(
                this.mapCatLayer,
                this.mapFxLayer,
                cat,
                cat.zone === 'shop' ? () => ['shop'] : () => openRooms,
                () => this.catAgents,
                (pettedCat: CatAgent, fulfilledWish: string | null) => {
                    if (this.decorEditMode || this.panMoved || this.isConstructing || this.shopOverview) return false;
                    if (fulfilledWish) {
                        AudioManager.instance.playSfx('sfx_win', 0.75);
                        AudioManager.instance.manor.pet(pettedCat.resting, true);
                        const bonusFish = 10;
                        const before = save.catAffection[pettedCat.def.id] || 0;
                        const aff = SaveManager.instance.recordWishFulfilled(pettedCat.def.id, bonusFish);
                        SaveManager.instance.recordPet();
                        this.refreshCurrency();
                        pettedCat.reactToPet(true);
                        const gain = save.catAffection[pettedCat.def.id] - before;
                        const progress = gain ? '好感 +' + gain : '好感已满';
                        const level = (aff.leveledUp ? '升至 Lv.' : 'Lv.') + aff.level;
                        spawnFloatText(this.fxLayer, `${pettedCat.def.name}心愿达成  ·  鱼干 +${bonusFish}  ·  ${progress}  ${level}`,
                            0, 150, COLORS.cranberry, 24);
                    } else {
                        AudioManager.instance.manor.pet(pettedCat.resting, false);
                        SaveManager.instance.addFish(1);
                        SaveManager.instance.recordPet();
                        const aff = SaveManager.instance.addCatAffection(pettedCat.def.id, 2);
                        this.refreshCurrency();
                        pettedCat.reactToPet(false);
                        const lvTxt = aff.leveledUp ? ` 好感Lv.${aff.level}！` : '';
                        spawnFloatText(this.fxLayer, `${pettedCat.def.name}：喵~ +1小鱼干${lvTxt}`, 0, 120, COLORS.textDark, 22);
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
            this.catAgents.push(agent);
        }
        this.shopMotion?.update(0, this.shopSlots);
        if (this.shopOverview) this.syncOverview();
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

        // Construction progress bar above the site
        const pCard = createUINode('BuildBar', site);
        pCard.setPosition(Math.max(-240, Math.min(240, shopX)) - shopX, 108, 0);
        drawRoundedPanel(pCard, 196, 42, 16, COLORS.cream, COLORS.outline, 3, true);
        const pLbl = createLabel(pCard, '施工建造中...', 18, COLORS.textDark, 0, 0, true);

        tween(site)
            .delay(0.45)
            .call(() => { if (pLbl.isValid) pLbl.string = '组装造型 50%...'; })
            .delay(0.45)
            .call(() => { if (pLbl.isValid) pLbl.string = '即将完工 95%!'; })
            .delay(0.35)
            .call(() => {
                if (site.isValid) site.destroy();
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

                const owned = SaveManager.instance.data.ownedFurniture.length;
                const message = newlyUnlockedZone ? `${f.name}建好啦 · 第 ${owned} 件`
                    : `${f.name}建好啦 · ${progressHint(owned)}`;
                spawnFloatText(this.fxLayer, message, 0, 220, COLORS.textDark, 25);

                if (unlockedCat) {
                    const c = CATS.find(x => x.id === unlockedCat);
                    if (c) {
                        AudioManager.instance.setBgmTrack('welcome');
                        const greet = AudioManager.instance.delayedEffect('cat_mew');
                        tween(this.root).delay(0.55).call(() => {
                            greet();
                            spawnFloatText(this.fxLayer, `新猫咪【${c.name}】搬进庄园啦！`, 0, 150, new Color(220, 96, 62, 255), 24);
                        }).start();
                    }
                }
                if (newlyUnlockedZone) {
                    const zObj = MANOR_ZONES.find(z => z.name === newlyUnlockedZone);
                    tween(this.root).delay(1.15).call(() => {
                        spawnFloatText(this.fxLayer, `${newlyUnlockedZone}开放啦 · 可领开业宝箱`, 0, 80, new Color(188, 72, 138, 255), 25);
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
                    const welcome = createSpriteNode(this.fxLayer, HOME_ART + 'mission', 376, 84);
                    onLayout(welcome, () => welcome.setPosition(0, this.openingTop - this.openingHeight * 0.32, 0));
                    createLabel(welcome, '云朵入住啦！', 35, COLORS.textDark, 0, 0, true);
                    for (const side of [-1, 1]) createSpriteNode(welcome, 'textures/a2/glint', 48, 48, side * 134, 0);
                    const fade = welcome.addComponent(UIOpacity);
                    fade.opacity = 0;
                    tween(fade).to(0.2, { opacity: 255 }).delay(1.45).to(0.45, { opacity: 0 })
                        .call(() => welcome.destroy()).start();
                }).delay(0.65).call(() => {
                    this.isConstructing = false;
                    shield.destroy();
                }).start();
        }).start();
    }

    private syncGoalCard(): void {
        if (!this.goalCard || !this.apron) return;
        const goal = !this.decorEditMode && this.mapZoom > 0.48 ? this.currentGoal() : undefined;
        this.goalCard.active = !!goal;
        if (goal) this.updateGoal(goal);
        const extra = this.goalCard.active ? this.guideHeight : 0;
        const h = this.playHeight + extra;
        this.apron.setPosition(0, this.dockHeight + h / 2 - 2, 0);
        this.apron.getComponent(UITransform)!.height = h + 6;
    }

    private nextPiece(zone: ManorZoneId): FurnitureDef | undefined {
        const owned = SaveManager.instance.data.ownedFurniture;
        return this.isZoneUnlocked(zone) ? FURNITURE_LIST.find(f => f.zone === zone && !owned.includes(f.id)) : undefined;
    }

    private shopGoal() {
        const d = SaveManager.instance.data;
        const piece = this.nextPiece('shop');
        const spa = LEVELS.find(l => l.asmr?.rewardCatId === 'cat_calico');
        if (spa && !d.unlockedCats.includes('cat_calico') &&
            ['furn_rug', 'furn_plant', 'furn_cat_tree'].every(id => d.ownedFurniture.includes(id))) {
            const level = Math.min(d.maxUnlockedLevel, spa.id);
            return {
                key: 'spa', title: `通关第${spa.id}关，迎接花卷`,
                detail: level < spa.id ? `已开放第${level}关 · 再过${spa.id - level}关解锁洗护` : '洗护关已开放 · 去帮花卷洗澡',
                icon: 'textures/cats/cat_calico', w: 86, h: 86,
                run: () => this.cbs.onPlayLevel(level),
            };
        }
        return piece && this.buildGoal(piece);
    }

    private buildGoal(f: FurnitureDef, viewing: ManorZoneId = this.activeZone) {
        const d = SaveManager.instance.data;
        const cat = CATS.find(c => c.id === f.attractCatId && !d.unlockedCats.includes(c.id));
        const zone = MANOR_ZONES.find(z => z.id === f.zone)!;
        const title = f.zone !== 'shop' || viewing !== 'shop' ? zone.name + ' · ' + f.name
            : f.id === 'furn_plant' ? '为小店添一盆绿植'
            : (f.id === 'furn_rug' ? '铺好地毯' : '建造' + f.name) + (cat ? '，迎接' + cat.name : '');
        const gap = f.cost - d.fish;
        const scale = Math.min(111 / f.width, 77 / f.height);
        return {
            key: f.id, title, icon: f.styles[0].texture, w: f.width * scale, h: f.height * scale,
            detail: f.id === 'furn_rug' ? `鱼干 ${d.fish} / ${f.cost}  ·  ${gap > 0 ? '还差 ' + gap : '可建造'}`
                : `${gap > 0 ? '还差 ' + gap + ' 鱼干' : f.cost + ' 鱼干可建'} · ${progressHint(d.ownedFurniture.length)}`,
            run: () => this.openQuickRenovateModal(f),
        };
    }

    private get needsGoalCard(): boolean {
        return !this.decorEditMode && !!this.nextPiece('shop');
    }

    private currentGoal() {
        if (this.activeZone === 'shop') return this.needsGoalCard ? this.shopGoal() : undefined;
        if (!this.nextPiece(this.activeZone)) return undefined;
        const { piece } = renovationOptions(SaveManager.instance.data, this.activeZone);
        return piece && this.buildGoal(piece);
    }

    private updateGoal(goal: ReturnType<ShopHomeView['currentGoal']>): void {
        if (!goal || !this.goalArt) return;
        this.goalTitle!.string = goal.title;
        this.goalDetail!.string = goal.detail;
        if (goal.key !== this.goalKey) {
            this.goalKey = goal.key;
            this.goalArt.destroyAllChildren();
            createSpriteNode(this.goalArt, goal.icon, goal.w, goal.h);
        }
    }

    private explainBalance(fish: boolean): void {
        const d = SaveManager.instance.data;
        const panel = this.createModalFrame(fish ? '鱼干' : '钻石', 584, 416);
        createSpriteNode(panel, HOME_ART + (fish ? 'fish' : 'gem'), 70, 56, -92, 61);
        createLabel(panel, '持有 ' + (fish ? d.fish : d.gems), 32, COLORS.cranberry, 48, 61, true, 196);
        createLabel(panel, fish ? '建造家具、换墙纸地板、购买花种' : '闯关失败时可用钻石续关，保住连胜',
            26, COLORS.textDark, 0, -18, true, 530);
        createLabel(panel, fish ? '营业通关、签到、收获和离线经营都能获得' : '签到、今日挑战首胜、首通 5 的倍数关卡可得',
            23, COLORS.textMuted, 0, -91, true, 532);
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
        const paper = sprite(top, 'plaster', 720, 268);
        const wash = createUINode('PaperWash', top);
        onLayout(top, m => {
            const h = this.headerHeight + m.fullH / 2 - this.safeHalf;
            top.setPosition(0, this.safeHalf - this.headerHeight, 0);
            paper.setPosition(0, h / 2, 0);
            ensureUITransform(paper, m.fullW, h);
            wash.setPosition(0, h / 2, 0);
            drawRoundedPanel(wash, m.fullW, h, 0, new Color(255, 248, 239, 140), null, 0, false);
        });
        const status = createUINode('Balances', top);
        onLayout(status, () => status.setPosition(0, this.headerHeight - 44, 0));
        const balance = (name: string, x: number, icon: string, click: () => void) => {
            const pill = button(status, name, x, 0, 148, 68, click);
            sprite(pill, 'pill', 159, 64);
            sprite(pill, icon, 47, 38, -43, -1);
            return createLabel(pill, '', 32, ink, 21, -1, true, 88);
        };
        this.fishLabel = balance('FishPill', -261, 'fish', () => this.explainBalance(true));
        this.gemLabel = balance('GemPill', -102, 'gem', () => this.explainBalance(false));
        const streak = button(status, 'StreakPill', 43, 0, 112, 58, () =>
            spawnFloatText(this.fxLayer, '连胜≥2关开局自动瞬清，最高 +30% 鱼干！', 0, 410, ink, 20));
        sprite(streak, 'pill', 124, 57);
        this.streakLabel = createLabel(streak, '', 23, COLORS.cranberry, 0, 0, true, 98);
        streak.active = save.winStreak > 0;
        const rank = button(status, 'RankPill', 177, 0, 122, 64, () => this.openProsperityModal());
        sprite(rank, 'pill', 136, 64);
        this.rankLabel = createLabel(rank, '', 24, ink, 0, -1, true, 105);
        sprite(button(status, 'Settings', 296, 0, 80, 80, () => this.openSettingsToolsModal()), 'gear', 76, 74);

        const row = this.row2Group = createUINode('RoomTools', top);
        onLayout(row, () => {
            const scale = this.headerHeight / 226;
            row.setPosition(0, 71 * scale, 0);
        });
        const tool = (name: string, text: string, x: number, w: number, icon: string, iw: number, ih: number, click: () => void) => {
            const item = button(row, name, x, 0, w, 108, click);
            const image = sprite(item, icon, iw, ih, 0, 21);
            onLayout(image, () => {
                const s = this.headerHeight / 226;
                image.setScale(s, s, 1);
                image.setPosition(0, 21 * s, 0);
            });
            const caption = sprite(item, 'pill', w, 48, 0, -37);
            return { item, label: createLabel(caption, text, 25, ink, 0, -1, true, w - 18) };
        };
        const activity = tool('Activity', '活动', -278, 114, 'gift', 90, 86,
            () => this.openActivityHubModal(this.rewardTabs()[0] || 'challenge'));
        this.activityBadgeNode = createUINode('ActBadge', activity.item);
        this.activityBadgeNode.setPosition(34, 46, 0);
        drawRoundedPanel(this.activityBadgeNode, 26, 26, 12, COLORS.cranberry, COLORS.cream, 2, false);
        const shop = button(row, 'ZonePickBtn', -62, 0, 260, 110, () => this.openZonePickerModal());
        const sign = sprite(shop, 'sign', 264, 134);
        onLayout(sign, () => {
            const s = this.headerHeight / 226;
            sign.setScale(s, s, 1);
        });
        createLabel(sign, '切换区域', 22, ink, 14, 6, true, 145);
        this.zoneLocLabel = createLabel(sign, '', 30, ink, 14, -23, true, 185);
        this.zoomToggleLabel = tool('Zoom', '全景', 137, 108, 'map', 103, 78, () => {
            if (this.mapZoom <= 0.48) this.focusZone(this.activeZone, true);
            else this.setMapZoom(this.MIN_ZOOM, true, 0, 0);
        }).label;
        const garden = tool('Fun', '扭蛋花圃', 275, 146, 'garden', 80, 82,
            () => this.openFunHubModal(SaveManager.instance.getReadyGardenCount() > 0 ? 'garden' : 'gacha'));
        this.funBadgeNode = createUINode('FunBadge', garden.item);
        this.funBadgeNode.setPosition(31, 44, 0);
        drawRoundedPanel(this.funBadgeNode, 68, 34, 15, COLORS.cranberry, COLORS.cream, 2, false);
        this.funBadgeLabel = createLabel(this.funBadgeNode, '', 21, COLORS.white, 0, 0, true);

        this.editBanner = createUINode('EditBanner', top);
        this.editBanner.setPosition(0, 56, 0);
        drawRoundedPanel(this.editBanner, 668, 72, 22, COLORS.gold, COLORS.outline, 3, true);
        this.editTitle = createLabel(this.editBanner, '自由摆设', 25, ink, -58, 0, true, 516);
        createCozyButton(this.editBanner, '完成', 94, 54, COLORS.cream, () => { if (!this.shopPress) this.setDecorEditMode(false); }, 268, 0, 22);
        this.editBanner.active = false;
        this.buildShopEditor();

        const bottom = this.bottomHud = createUINode('BottomHud', this.hudLayer);
        const boards = this.apron = sprite(bottom, 'boards', 720, 210);
        const nav = createUINode('BottomNav', bottom);
        const dock = createUINode('Dock', nav);
        const lining = createUINode('Lining', nav);
        const tabs = createUINode('Tabs', nav);
        const tab = (title: string, icon: string, x: number, open: () => void) => {
            const item = button(tabs, title, x, 0, 210, 113, open);
            const art = sprite(item, icon, 98, 76, 0, 21);
            onLayout(art, () => {
                const s = this.dockHeight / 163;
                art.setScale(s, s, 1);
                art.setPosition(0, 21 * s, 0);
            });
            createLabel(item, title, 29, ink, 0, -39, true, 181);
            return item;
        };
        const decor = tab('装扮庄园', 'chair', -230, () => this.openFurnitureModal(this.activeZone));
        this.decorBadgeNode = createUINode('DecorDot', decor);
        this.decorBadgeNode.setPosition(57, 38, 0);
        drawRoundedPanel(this.decorBadgeNode, 98, 36, 17, COLORS.cranberry, COLORS.cream, 2, false);
        this.decorBadgeLabel = createLabel(this.decorBadgeNode, '', 21, COLORS.white, 0, 0, true, 90);
        tab('猫咪乐园', 'cat', 0, () => this.openCatBookModal(0));
        tab('选择关卡', 'flag', 230, () => this.openLevelSelectModal(0));
        const level = getLevelConfig(save.currentLevel);
        const mode = MODE_LABELS[level.mode];
        const play = button(bottom, 'StartShop', 0, 0, 580, 136, () => this.cbs.onPlayLevel(level.id));
        const face = sprite(play, 'play', 604, 150);
        const heading = createLabel(face, '开始营业', 57, cream, 23, 21, true, 311);
        heading.enableOutline = true;
        heading.outlineWidth = 2;
        heading.outlineColor = new Color(178, 62, 46);
        createLabel(face, '第 ' + level.id + ' 关 · ' + mode, 28, cream, 23, -28, true, 300);

        const card = this.goalCard = button(bottom, 'ShopObjective', 0, 0, 666, 106, () => {
            if (!this.isConstructing) this.currentGoal()?.run();
        });
        const panel = sprite(card, 'mission', 678, 122);
        onLayout(panel, () => ensureUITransform(panel, 678, this.guideHeight - 6));
        this.goalArt = createUINode('GoalArt', panel);
        this.goalArt.setPosition(-249, 0, 0);
        this.goalTitle = createLabel(panel, '', 30, ink, 12, 21, true, 407);
        this.goalDetail = createLabel(panel, '', 26, COLORS.cranberry, 12, -20, true, 410);
        createLabel(panel, '›', 48, ink, 262, 0);
        onLayout(bottom, m => {
            const inset = m.fullH / 2 - this.safeHalf;
            const dh = this.dockHeight;
            bottom.setPosition(0, -this.safeHalf, 0);
            boards.setPosition(0, dh + this.playHeight / 2 - 2, 0);
            ensureUITransform(boards, m.fullW, this.playHeight + 6);
            this.syncGoalCard();
            const h = dh + inset + 54;
            dock.setPosition(0, dh - h / 2, 0);
            lining.setPosition(0, dh - h / 2 - 8, 0);
            drawRoundedPanel(dock, m.fullW + 14, h, 54, COLORS.wood, COLORS.binding, 3, false);
            drawRoundedPanel(lining, m.fullW + 6, h, 52, new Color(255, 239, 213), COLORS.cream, 4, false);
            tabs.setPosition(0, dh / 2 - 3, 0);
            play.setPosition(0, dh + this.playHeight / 2, 0);
            const s = this.playHeight / 173;
            face.setScale(s, s, 1);
            const width = 544 + 60 * Math.min(1, m.spare / 140);
            ensureUITransform(face, width / s, 150);
            ensureUITransform(play, width - 22, 146 * s);
            if (this.goalCard) {
                this.goalCard.setPosition(0, dh + this.playHeight + this.guideHeight / 2, 0);
                ensureUITransform(this.goalCard, 666, this.guideHeight - 8);
            }
        });
        this.refreshCurrency();
    }

    private buildShopEditor(): void {
        const tools = this.editTools = createUINode('ShopEditor', this.hudLayer);
        const base = createUINode('Base', tools);
        const controls = createUINode('Actions', tools);
        this.editHint = createLabel(controls, '', 26, COLORS.textDark, 0, 60, true, 477);
        for (const step of [-1, 1]) {
            createCozyButton(controls, step < 0 ? '‹' : '›', 88, 80, COLORS.warmPanel, () => {
                if (this.shopPress) return;
                const owned = SaveManager.instance.data.ownedFurniture;
                const list = FURNITURE_LIST.filter(f => f.zone === 'shop' && owned.includes(f.id));
                if (!list.length) return;
                const current = this.editTarget ? list.indexOf(this.editTarget) : step > 0 ? -1 : 0;
                const f = list[(current + step + list.length) % list.length];
                const node = this.mapDecorLayer.getChildByName(f.id);
                if (node) this.selectShopPiece(f, node);
            }, step * 287, 60, 38);
        }
        this.editUndo = createCozyButton(controls, '撤销', 124, 88, COLORS.warmPanel, () => {
            if (!this.shopPress && this.shopEdits.undo(SaveManager.instance.data)) this.applyShopEdit();
        }, -271, -55, 25).addComponent(UIOpacity);
        this.editStyle = createCozyButton(controls, '换造型', 152, 88, COLORS.mint, () => {
            if (this.editTarget && !this.shopPress) this.previewStyle(this.editTarget);
        }, -120, -55, 25).addComponent(UIOpacity);
        this.resetPiece = createCozyButton(controls, '单件归位', 158, 88, COLORS.warmPanel, () => {
            if (!this.shopPress && this.editTarget?.draggable &&
                this.shopEdits.reset(SaveManager.instance.data, this.editTarget.id)) this.applyShopEdit();
        }, 47, -55, 24).addComponent(UIOpacity);
        createCozyButton(controls, '恢复推荐布局', 196, 88, COLORS.gold, () => {
            if (this.shopPress) return;
            const save = SaveManager.instance.data;
            if (!Object.keys(SHOP_SET).some(id => save.furniturePos[id])) {
                spawnFloatText(this.fxLayer, '当前已是推荐布局', 0, 160, COLORS.textDark, 26);
                return;
            }
            const panel = this.createModalFrame('恢复推荐布局？', 588, 364);
            createLabel(panel, '仅重置杂货铺里的家具位置', 29, COLORS.textDark, 0, 39, true);
            createLabel(panel, '保留造型、墙纸和地板，可在本次摆设中撤销', 22, COLORS.textMuted, 0, -13, false, 540);
            createCozyButton(panel, '取消', 216, 80, COLORS.warmPanel, () => this.dismissModal(), -124, -108);
            createCozyButton(panel, '确认恢复', 216, 80, COLORS.gold, () => {
                this.closeModals();
                if (this.shopEdits.reset(save)) {
                    this.editTarget = null;
                    this.applyShopEdit();
                }
            }, 124, -108);
        }, 236, -55, 23);
        onLayout(tools, m => {
            // Editing always uses the full room, including the space normally reserved for a goal.
            const edge = this.openingTop - this.openingHeight - this.guideHeight;
            const height = edge + m.fullH / 2 + 8;
            base.setPosition(0, edge - height / 2, 0);
            drawRoundedPanel(base, m.fullW + 8, height, 0, COLORS.cream, COLORS.wood, 5, false);
            controls.setPosition(0, (edge - this.safeHalf) / 2, 0);
        });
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
        const outline = this.editOutline = createUINode('Selection', node);
        const draw = () => {
            const { width, height } = node.getComponent(UITransform)!;
            drawRoundedPanel(outline, width + 8, height + 8, 36, new Color(255, 226, 113, 22),
                new Color(255, 176, 50), 5, false);
        };
        onLayout(outline, draw);
        this.updateEditTools();
    }

    private updateEditTools(): void {
        const f = this.editTarget;
        const style = f && (f.styles[SaveManager.instance.data.furnitureStyleIndex[f.id]] || f.styles[0]);
        this.editHint.string = f ? f.name + '  ·  ' + style!.name + (f.draggable ? '' : '（固定）') : '选中家具，拖动摆放';
        this.editUndo.opacity = this.shopEdits.canUndo ? 255 : 120;
        this.editStyle.opacity = f ? 255 : 120;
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
        this.bottomHud.active = !this.editTools.active;
        fadeIn(this.editTools.active ? this.editTools : this.bottomHud);
        this.editTitle.string = shop ? '杂货铺  ·  自由摆设' : '拖动家具移位 · 点家具换造型';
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
        if (this.zoneLocLabel) {
            this.zoneLocLabel.string = `${z.name} ▾`;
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
        if (this.fishLabel) this.fishLabel.string = `${save.fish}`;
        if (this.gemLabel) this.gemLabel.string = `${save.gems}`;
        if (this.streakLabel) this.streakLabel.string = `${save.winStreak} 连胜`;

        if (this.rankLabel) {
            const p = SaveManager.instance.getProsperityInfo();
            this.rankLabel.string = `繁华 Lv.${p.level}`;
        }

        if (this.activityBadgeNode) this.activityBadgeNode.active = this.rewardTabs().length > 0;
        if (this.funBadgeNode && this.funBadgeLabel) {
            const ready = SaveManager.instance.getReadyGardenCount();
            this.funBadgeNode.active = !!(ready || this.spins);
            this.funBadgeLabel.string = ready && this.spins ? '扭·收' : ready ? '可收' : '可扭';
        }
        if (this.decorBadgeNode && this.decorBadgeLabel) {
            const { count } = renovationOptions(save);
            this.decorBadgeNode.active = count > 0;
            this.decorBadgeLabel.string = `${count}件可选`;
        }

        this.updateZoneTabVisuals();
    }

    private closeModals(): void {
        AudioManager.instance.clearEffects('popup');
        this.modalFrame = null;
        this.modalLayer.destroyAllChildren();
        this.modalLayer.removeAllChildren();
        this.syncGoalCard();
    }

    private dismissModal(): void {
        const frame = this.modalFrame;
        if (!frame || frame.closing) return;
        frame.closing = true;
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
            fade.opacity = 96;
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
        const rim = drawRoundedPanel(panel, w + 20, h + 20, 42, COLORS.woodDark, COLORS.outline, 4);
        rim.fillColor = COLORS.wood;
        rim.roundRect(-w / 2 - 8, -h / 2 - 3, w + 16, h + 10, 38);
        rim.fill();
        drawPaperPanel(createUINode('Paper', panel), w, h, 32);
        const y = h / 2 - 52;
        createSpriteNode(panel, HOME_ART + 'mission', w - 186, 78, 0, y);
        createSpriteNode(panel, icon || 'textures/a2/bow', 82, 82, -w / 2 + 56, y);
        createLabel(panel, title, 36, COLORS.textDark, 0, y + 1, true, w - 258);

        const close = createUINode('Close', panel);
        close.setPosition(w / 2 - 64, y, 0);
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
        bindButtonPress(close, () => this.dismissModal());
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
        const panel = this.createModalFrame(`建造 · ${f.name}`, 600, 690, 'textures/asmr/build_hammer');
        const save = SaveManager.instance.data;
        let chosenStyleIdx = 0;

        // Live preview card showing genuinely DIFFERENT furniture silhouettes!
        const prevBg = createUINode('PrevBg', panel);
        prevBg.setPosition(0, 132, 0);
        drawRoundedPanel(prevBg, 300, 210, 26, COLORS.warmPanel, COLORS.woodDark, 3, false);
        if (f.id === 'furn_rug' && SaveManager.instance.needsFirstRug) {
            createSpriteNode(prevBg, 'textures/a2/plank', 298, 208);
            createSpriteNode(panel, 'textures/cats/cat_ragdoll', 126, 126, 189, 91);
            createSpriteNode(panel, 'textures/a2/glint', 44, 44, 230, 154);
        } else if (f.draggable) {
            const shelf = createUINode('PreviewLedge', prevBg);
            const halfHeight = Math.min(266 / f.width, 175 / f.height) * f.height / 2;
            shelf.setPosition(0, -halfHeight, 0);
            drawRoundedPanel(shelf, 258, 16, 8, COLORS.wood, COLORS.woodDark, 2, true);
        }
        const preview = createUINode('StylePreview', prevBg);
        const previewSp = preview.addComponent(Sprite);
        previewSp.sizeMode = Sprite.SizeMode.CUSTOM;
        const previewScale = Math.min(266 / f.width, 175 / f.height);
        ensureUITransform(preview, f.width * previewScale, f.height * previewScale);
        const showStyle = (index: number) => {
            AssetManager.loadSpriteFrame(f.styles[index].texture, sf => {
                if (sf && previewSp.isValid && chosenStyleIdx === index) previewSp.spriteFrame = sf;
            });
        };
        showStyle(0);

        const styleDescLbl = createLabel(panel, `${f.styles[0].name}：${f.styles[0].desc}`, 20, COLORS.textDark, 0, -4, true, 540);
        const attractCat = f.attractCatId ? CATS.find(c => c.id === f.attractCatId) : null;
        const owned = save.ownedFurniture.length;
        const milestone = renovationMilestone(owned);
        const benefit = milestone?.remaining === 1 ? `建好即可开启${milestone.target}`
            : `建好后 · ${progressHint(owned + 1)}`;
        createLabel(
            panel,
            attractCat && save.unlockedCats.includes(attractCat.id)
                ? `${attractCat.name} · ${attractCat.breed} 已入住庄园`
                : attractCat ? `建好后，${attractCat.name} · ${attractCat.breed} 将入住庄园` : benefit,
            19,
            new Color(206, 98, 52, 255),
            0,
            -44,
            true,
            540
        );

        // 3 distinct architectural style selector buttons
        const styleBtns: Node[] = [];
        const updateStyleHighlights = () => {
            styleBtns.forEach((b, i) => {
                drawRoundedPanel(b, 168, 56, 26, i === chosenStyleIdx ? COLORS.pink : COLORS.warmPanel, COLORS.outline, 4, true);
                const l = b.getComponentInChildren(Label);
                if (l) l.string = styleTitle(i);
            });
        };

        const styleTitle = (idx: number) => (idx === chosenStyleIdx ? '✓ ' : '') + f.styles[idx].name;
        f.styles.forEach((st, idx) => {
            const sx = -180 + idx * 180;
            const sb = createCozyButton(panel, styleTitle(idx), 168, 56, idx === 0 ? COLORS.pink : COLORS.warmPanel, () => {
                chosenStyleIdx = idx;
                styleDescLbl.string = `${st.name}：${st.desc}`;
                showStyle(idx);
                tween(preview).to(0.08, { scale: new Vec3(1.12, 1.12, 1) }).to(0.12, { scale: new Vec3(1, 1, 1) }).start();
                updateStyleHighlights();
            }, sx, -112, 20, COLORS.textDark);
            styleBtns.push(sb);
        });

        const canAfford = save.fish >= f.cost;
        const balance = canAfford ? `建好后还剩 ${save.fish - f.cost} 鱼干` : `已有 ${save.fish} / ${f.cost} 鱼干`;
        const gift = LEVELS.find(l => l.asmr?.rewardFurnitureId === f.id);
        const note = attractCat ? benefit : gift ? `第 ${gift.id} 关也可免费获得` : '';
        createLabel(panel, note ? note + ' · ' + balance : balance, 21, COLORS.textMuted, 0, -166, true, 536);
        createCozyButton(
            panel,
            canAfford ? `开始建造 · 消耗 ${f.cost} 鱼干` : `还差 ${f.cost - save.fish} 鱼干 · 去闯关`,
            480,
            78,
            canAfford ? COLORS.pink : COLORS.gold,
            () => this.confirmConstruction(f, chosenStyleIdx),
            0,
            -232,
            23,
            canAfford ? COLORS.white : COLORS.textDark
        );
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
        const panel = this.createModalFrame('给云朵挑块地毯', 636, 810);
        const fish = SaveManager.instance.data.fish;
        const ink = new Color(91, 49, 26);
        const accent = new Color(199, 69, 49);
        const floor = createSpriteNode(panel, HOME_ART + 'boards', 574, 183, 0, 103);
        const previews = rug.styles.map(style => createSpriteNode(floor, style.texture, 452, 170, 0, -1));
        createSpriteNode(panel, HOME_ART + 'cloudSit', 197, 208, 0, 218);
        for (const side of [-1, 1]) {
            createSpriteNode(panel, 'textures/a2/glint', 55, 55, side * 142, 229 + side * 21);
        }
        // Load both residents while the player chooses a style.
        for (const name of ['shopHome/orangeSit', 'shopHome/orangeHi', 'shopHome/cloudHi',
            'a3/cat_ragdoll_step_a', 'a3/cat_ragdoll_step_b']) {
            AssetManager.loadSpriteFrame('textures/' + name, () => {});
        }

        let selected = 0;
        const choices = rug.styles.map((style, i) => {
            const card = createUINode('RugChoice', panel);
            card.setPosition((i - 1) * 193, -88, 0);
            ensureUITransform(card, 176, 144);
            createSpriteNode(card, style.texture, 154, 58, 0, 20);
            const title = createLabel(card, style.name, 23, ink, 0, -35, true, 165);
            bindButtonPress(card, () => choose(i));
            return { card, title };
        });
        const choose = (index: number) => {
            selected = index;
            choices.forEach(({ card, title }, i) => {
                const active = i === index;
                previews[i].active = active;
                drawRoundedPanel(card, 176, 144, 22, active ? new Color(255, 231, 199) : COLORS.warmPanel,
                    active ? accent : COLORS.binding, active ? 5 : 2, false);
                title.color = active ? accent : ink;
                title.string = (active ? '✓ ' : '') + rug.styles[i].name;
            });
        };
        choose(0);
        createLabel(panel, '铺好猫爪地毯，云朵就会住进来啦！', 25, ink, 0, -207, true, 540);
        const button = createSpriteNode(panel, HOME_ART + 'play', 505, 126, 0, -308);
        createLabel(button, fish >= rug.cost ? '铺好地毯' : '去闯关', 39, COLORS.cream, 16, 17, true);
        const cost = fish >= rug.cost ? `花 ${rug.cost} 鱼干 · 还剩 ${fish - rug.cost}` : `还差 ${rug.cost - fish} 鱼干`;
        createLabel(button, cost, 24, COLORS.cream, 16, -24, true);
        bindButtonPress(button, () => this.confirmConstruction(rug, selected));
    }

    // ==================== 1B. v7 MINIMALIST HUBS (12-ZONE PICKER, SETTINGS, ACTIVITY, FUN) ====================
    private openZonePickerModal(): void {
        const panel = this.createModalFrame('庄园导览', 654, 940, HOME_ART + 'map');
        const save = SaveManager.instance.data;

        createLabel(panel, `已有 ${save.ownedFurniture.length} 件家具 · ${progressHint(save.ownedFurniture.length)}`,
            22, COLORS.textMuted, 0, 356, false, 580);

        // Clean 3 cols x 4 rows grid for all 12 rooms!
        MANOR_ZONES.forEach((z, idx) => {
            const col = idx % 3;
            const row = Math.floor(idx / 3);
            const cx = -196 + col * 196;
            const cy = 248 - row * 142;
            const open = this.isZoneUnlocked(z.id);
            const active = this.activeZone === z.id;

            const card = this.paperCard(panel, `ZonePick_${z.id}`, cx, cy, 184, 126,
                active ? 'selected' : open ? 'plain' : 'muted');
            createSpriteNode(card, open ? z.icon : 'textures/a2/lock', 43, 43, -64, 26);
            createLabel(card, z.name, 23, COLORS.textDark, 20, 26, true, 130);
            touchTarget(card, 184, 126);
            const status = active && open ? '当前位置' : open ? '已开放 · 前往' : `${save.ownedFurniture.length}/${z.unlockFurnitureCount} 件解锁`;
            createLabel(card, status, 20, open ? COLORS.leafInk : COLORS.binding, 0, -22, true, 168);

            bindButtonPress(card, () => {
                this.dismissModal();
                this.focusZone(z.id, true);
            });
        });

        createCozyButton(panel, '查看庄园全景', 440, 66, COLORS.mint, () => {
            this.dismissModal();
            this.setMapZoom(this.MIN_ZOOM, true, 0, 0);
        }, 0, -356, 22);
    }

    private openSettingsToolsModal(): void {
        const panel = this.createModalFrame('设置', 610, 790, HOME_ART + 'gear');
        const save = SaveManager.instance.data;
        const option = (index: number, art: string, title: string, desc: string, action: string, run: () => void) => {
            const row = this.paperCard(panel, title, 0, 216 - index * 142, 556, 122);
            createSpriteNode(row, art, 84, index === 2 ? 60 : 84, -216, 0);
            createLabel(row, title, 26, COLORS.textDark, -31, 22, true, 278);
            createLabel(row, desc, 23, COLORS.textDark, -31, -21, false, 278);
            const tag = createUINode('Action', row);
            tag.setPosition(186, 0, 0);
            drawRoundedPanel(tag, 146, 56, 24, index === 2 ? COLORS.gold : COLORS.mint, null, 0, false);
            createLabel(tag, action, 22, COLORS.textDark, 0, 0, true, 134);
            touchTarget(row, 556, 122);
            bindButtonPress(row, run);
        };
        option(0, 'textures/a5/goods_bell', '背景音乐', save.asmrPureMode ? '只听拟音' : '背景音乐已开启',
            save.asmrPureMode ? '开启音乐' : '只听拟音', () => {
                save.asmrPureMode = !save.asmrPureMode;
                SaveManager.instance.save();
                AudioManager.instance.refreshBgm();
                this.openSettingsToolsModal();
            });
        option(1, 'textures/walldecor/wall_frame', '拍立得', '隐藏界面，拍张庄园照', '去拍照', () => this.enterPolaroidMode());
        option(2, HOME_ART + 'fish', '庄园补贴', '看广告领取 45 小鱼干', '看广告', () => {
            this.closeModals();
            this.cbs.onWatchAd('领取【45 小鱼干】庄园补贴', () => {
                SaveManager.instance.addFish(45);
                this.refreshCurrency();
                spawnFloatText(this.fxLayer, '+45 小鱼干到账啦！', 0, 410, COLORS.textDark, 24);
            });
        });
        option(3, 'textures/a5/goods_book', '玩法指南', '营业、装修和猫咪心愿', '翻一翻', () => this.openHowToPlayModal());
        createLabel(panel, '双指捏合，缩放庄园', 21, COLORS.textMuted, 0, -330, false, 546);
    }

    private openActivityHubModal(tab: 'checkin' | 'challenge' | 'tasks' | 'chests' = 'checkin'): void {
        if (tab === 'tasks') {
            this.openDailyTasksModal();
        } else if (tab === 'chests') {
            this.openMilestoneChestsModal();
        } else {
            this.openDailyEventsModal(tab);
        }
    }

    private funTabs(panel: Node, garden: boolean): void {
        const ripe = SaveManager.instance.getReadyGardenCount();
        this.paperTab(panel, this.spins ? `扭蛋 · 可扭 ${this.spins} 次` : '星愿扭蛋', 0, 2, 424, !garden,
            () => { if (garden) this.openStarGachaModal(); }, this.spins > 0);
        this.paperTab(panel, ripe ? `花圃 · 可收 ${ripe} 盆` : '魔法花圃', 1, 2, 424, garden,
            () => { if (!garden) this.openMagicGardenModal(); }, ripe > 0);
    }

    private openFunHubModal(tab: 'gacha' | 'garden' = 'gacha'): void {
        if (tab === 'garden') {
            this.openMagicGardenModal(-1);
        } else {
            this.openStarGachaModal();
        }
    }

    private addActivityHubTabs(panel: Node, active: 'checkin' | 'challenge' | 'tasks' | 'chests'): void {
        const ready = this.rewardTabs();
        const labels = ['签到', '挑战', '任务', '宝箱'];
        (['checkin', 'challenge', 'tasks', 'chests'] as const).forEach((id, i) =>
            this.paperTab(panel, labels[i], i, labels.length, 404, id === active,
                () => this.openActivityHubModal(id), ready.includes(id)));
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
            bindButtonPress(tab, () => { if (!active) select(zone.id); });
            if (catalog && FURNITURE_LIST.some(f => f.zone === zone.id && this.canBuild(f))) this.markReady(tab, 62, 28);
        });
    }

    private openFurnitureModal(zoneTab: ManorZoneId = 'shop'): void {
        const panel = this.createModalFrame('装扮庄园', 664, 1220, HOME_ART + 'chair');
        const save = SaveManager.instance.data;
        this.paperTab(panel, '家具建造', 0, 4, 462, true, () => {});
        this.paperTab(panel, '自由摆设', 1, 4, 462, false, () => {
            this.closeModals();
            if (this.isZoneUnlocked(zoneTab)) this.focusZone(zoneTab, false);
            this.setDecorEditMode(true);
        });
        this.paperTab(panel, '墙地硬装', 2, 4, 462, false, () => this.openWardrobeThemeModal('finish', 0, zoneTab));
        this.paperTab(panel, '氛围滤镜', 3, 4, 462, false, () => this.openWardrobeThemeModal('themes', 0, zoneTab));
        this.zoneTabs(panel, zoneTab, 368, id => this.openFurnitureModal(id), true);

        const zDef = MANOR_ZONES.find(z => z.id === zoneTab)!;
        const zoneOpen = this.isZoneUnlocked(zoneTab);
        const items = FURNITURE_LIST.filter(f => f.zone === zoneTab);

        if (!zoneOpen) {
            createLabel(
                panel,
                `${zDef.name} · 任选家具再添 ${zDef.unlockFurnitureCount - save.ownedFurniture.length} 件开放`,
                24,
                new Color(214, 96, 56, 255),
                0,
                97,
                true,
                600
            );
        } else {
            const { piece, count } = renovationOptions(save, zoneTab);
            const pendingCat = zoneTab === 'shop' && !this.nextPiece('shop') ? this.shopGoal() : undefined;
            if (piece && pendingCat) {
                createCozyButton(panel, pendingCat.title + ' · ' + pendingCat.detail + '  ›',
                    600, 66, COLORS.woodSlot, pendingCat.run, 0, 97, 22);
            } else if (piece) {
                const goal = this.buildGoal(piece, zoneTab);
                const cost = count ? `${piece.cost} 鱼干` : `还差 ${piece.cost - save.fish} 鱼干`;
                const title = `${goal.title} · ${cost}  ›`;
                createCozyButton(panel, title, 600, 56, COLORS.woodSlot, goal.run, 0, 115, 23);
                const status = count ? `${count} 件可选` : `已有 ${save.ownedFurniture.length} 件`;
                createLabel(panel, `${status} · ${progressHint(save.ownedFurniture.length)}`, 21, COLORS.leafInk, 0, 63, true, 580);
            } else {
                createLabel(panel, '家具已集齐', 24, COLORS.leafInk, 0, 97, true, 580);
            }
        }

        items.forEach((f, idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const cx = col === 0 ? -156 : 156;
            const cy = -60 - row * 212;
            const ready = this.canBuild(f);
            const card = this.paperCard(panel, `FurnCard_${f.id}`, cx, cy, 294, 198,
                ready ? 'ready' : zoneOpen ? 'plain' : 'muted');
            if (ready) this.markReady(card, 124, 71);

            const stIdx = save.furnitureStyleIndex[f.id] || 0;
            const curStyle = f.styles[stIdx] || f.styles[0];
            const thumbnailScale = Math.min(138 / f.width, 84 / f.height);
            createSpriteNode(card, curStyle.texture, f.width * thumbnailScale, f.height * thumbnailScale, 0, 34);
            createLabel(card, f.name, 23, COLORS.textDark, 0, -24, true);

            const owned = save.ownedFurniture.indexOf(f.id) !== -1;
            if (owned) {
                createCozyButton(card, `换造型 · ${curStyle.name}`, 258, 56, COLORS.mint, () => {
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
                }, 0, -64, 23);
            } else if (!zoneOpen) {
                createCozyButton(card, `未解锁 · ${f.cost} 鱼干`, 250, 50, new Color(216, 208, 200, 255), () => {
                    spawnFloatText(this.modalLayer, `到已开放区域再添 ${zDef.unlockFurnitureCount - save.ownedFurniture.length} 件家具吧`, 0, 0, COLORS.textDark, 21);
                }, 0, -64, 23);
            } else {
                const canAfford = save.fish >= f.cost;
                createCozyButton(
                    card,
                    `选造型 · ${f.cost} 鱼干`,
                    258,
                    50,
                    canAfford ? COLORS.gold : new Color(220, 210, 200, 255),
                    () => this.openQuickRenovateModal(f),
                    0,
                    -64,
                    18
                );
            }
        });
    }

    // ==================== 3. NON-FURNITURE: MAGIC GARDEN MODAL ====================
    private openMagicGardenModal(selectedPlot = -1): void {
        const panel = this.createModalFrame('扭蛋花圃', 654, 1120, HOME_ART + 'garden');
        const save = SaveManager.instance.data;

        this.funTabs(panel, true);

        createLabel(panel, '每过一关，植物长一格', 22, COLORS.textMuted, 0, 352);
        const targetPlotIdx = selectedPlot >= 0 ? selectedPlot : save.gardenPlots.findIndex(p => p.cropId === null);
        save.gardenPlots.forEach((plot, idx) => {
            const cx = idx % 2 === 0 ? -152 : 152;
            const cy = 207 - Math.floor(idx / 2) * 238;
            const isSel = targetPlotIdx === idx;
            const card = this.paperCard(panel, `Plot_${idx}`, cx, cy, 286, 220, isSel ? 'selected' : 'plain');
            if (!plot.cropId) {
                // Match the planted pots, keeping flowers and foliage exclusive to growing crops.
                const pot = createUINode('EmptyPot', card);
                pot.setPosition(0, 56, 0);
                const g = pot.addComponent(Graphics);
                g.lineJoin = Graphics.LineJoin.ROUND;
                g.strokeColor = COLORS.outline;
                g.lineWidth = 4;
                g.fillColor = new Color(234, 151, 104);
                g.moveTo(-34, 12);
                g.lineTo(-24, -32);
                g.lineTo(24, -32);
                g.lineTo(34, 12);
                g.close();
                g.fill();
                g.stroke();
                g.fillColor = new Color(251, 187, 134);
                g.roundRect(-40, 6, 80, 18, 7);
                g.fill();
                g.stroke();
                g.fillColor = COLORS.binding;
                g.ellipse(0, 22, 32, 6);
                g.fill();
                g.fillColor = COLORS.cream;
                g.circle(0, -14, 6);
                for (const x of [-9, 0, 9]) g.circle(x, x === 0 ? -2 : -5, 3.5);
                g.fill();
                createLabel(card, `${idx + 1} 号花盆 · 空闲`, 22, COLORS.textMuted, 0, -11, true);
                createCozyButton(card, isSel ? '已选中' : '选择花盆', 220, 54, isSel ? COLORS.mint : COLORS.woodSlot,
                    () => this.openMagicGardenModal(idx), 0, -65, 22);
            } else {
                const crop = GARDEN_CROPS.find(c => c.id === plot.cropId)!;
                const ready = plot.progress >= crop.levelsToGrow;
                createSpriteNode(card, ready ? crop.texture : 'textures/garden/crop_sprout', 96, 96, 0, 52);
                createLabel(card, crop.name, 22, COLORS.textDark, 0, -11, true);
                if (ready) {
                    const propTxt = crop.rewardProp ? '+道具' : '';
                    createCozyButton(card, `收获 ${crop.rewardFish} 鱼干${propTxt}`, 246, 54, COLORS.gold, () => {
                        const res = SaveManager.instance.harvestPlot(idx);
                        if (res) {
                            AudioManager.instance.playSfx('sfx_harvest');
                            spawnSparkles(this.fxLayer, 0, 0, 18, '#94CE86');
                            this.refreshCurrency();
                            this.openMagicGardenModal(-1);
                            spawnFloatText(this.modalLayer, `收获【${res.cropName}】+${res.fish}小鱼干！`, 0, 220, COLORS.textDark, 24);
                        }
                    }, 0, -65, 22, COLORS.textDark);
                } else {
                    createLabel(card, `成长中：${plot.progress}/${crop.levelsToGrow} 关`, 22, COLORS.leafInk, 0, -65, true);
                }
            }
        });

        // Bottom Seed Shop drawer
        const seedBox = this.paperCard(panel, 'SeedBox', 0, -350, 604, 356);
        const seedTitle = targetPlotIdx >= 0 ? `给 ${targetPlotIdx + 1} 号花盆选种子` : '花盆已满，通关催熟';
        createLabel(seedBox, seedTitle, 25, COLORS.textDark, -94, 133, true, 342);
        createSpriteNode(seedBox, HOME_ART + 'fish', 52, 38, 133, 133);
        createLabel(seedBox, String(save.fish), 24, COLORS.binding, 218, 133, true, 114);
        GARDEN_CROPS.forEach((c, idx) => {
            const sx = -219 + idx * 146;
            const item = createUINode(`Seed_${c.id}`, seedBox);
            item.setPosition(sx, -22, 0);
            createSpriteNode(item, c.texture, 86, 86, 0, 76);
            createLabel(item, c.name, 22, COLORS.textDark, 0, 11, true, 138);
            createLabel(item, `${c.levelsToGrow} 关收获`, 20, COLORS.textMuted, 0, -21);
            createLabel(item, `+${c.rewardFish} 鱼干`, 20, COLORS.leafInk, 0, -50);
            const canPlant = save.fish >= c.seedCost && targetPlotIdx >= 0;
            createCozyButton(item, `${c.seedCost} 鱼干`, 138, 56, canPlant ? COLORS.gold : COLORS.oat, () => {
                if (targetPlotIdx < 0) {
                    spawnFloatText(this.modalLayer, '花盆已满，通关后再来收获', 0, 0, COLORS.textDark, 21);
                    return;
                }
                if (SaveManager.instance.plantCrop(targetPlotIdx, c.id)) {
                    AudioManager.instance.playSfx('sfx_place');
                    this.refreshCurrency();
                    this.openMagicGardenModal(-1);
                    spawnFloatText(this.modalLayer, `种下${c.name} · ${c.levelsToGrow} 关后收获`, 0, 220, COLORS.textDark, 22);
                } else {
                    spawnFloatText(this.modalLayer, '鱼干不足', 0, 0, COLORS.textDark, 22);
                }
            }, 0, -105, 21);
        });
    }

    private finishSwatch(parent: Node, style: typeof ROOM_WALL_STYLES[number], wall: boolean): void {
        const swatch = createUINode('Swatch', parent);
        swatch.setPosition(-92, 0, 0);
        const base = new Color();
        const pattern = new Color();
        Color.fromHEX(base, style.id === 'default' ? (wall ? '#F3E3CF' : '#E4C098') : style.primaryHex);
        Color.fromHEX(pattern, style.secondaryHex);
        const g = drawRoundedPanel(swatch, 74, 74, 15, base, COLORS.binding, 2, false);
        g.fillColor = pattern;
        if (style.pattern === 'stripe') {
            for (let x = -24; x <= 24; x += 16) g.rect(x - 4, -32, 8, 64);
            g.fill();
        } else if (style.pattern !== 'none') {
            for (let x = -24; x <= 24; x += 16) {
                for (let y = -24; y <= 24; y += 16) {
                    if (style.pattern === 'checker') {
                        if ((x + y) % 32 === 0) g.rect(x - 8, y - 8, 16, 16);
                    } else if (style.pattern === 'diamond') {
                        g.moveTo(x, y + 8);
                        g.lineTo(x + 6, y);
                        g.lineTo(x, y - 8);
                        g.lineTo(x - 6, y);
                        g.close();
                    } else {
                        g.circle(x, y, 5);
                    }
                }
            }
            g.fill();
        }
    }

    private openWardrobeThemeModal(tab: 'finish' | 'hats' | 'themes', selectedCatIdx = 0, selectedZone: ManorZoneId = this.activeZone): void {
        const panel = this.createModalFrame('装扮工坊', 656, 1150, HOME_ART + 'chair');
        const save = SaveManager.instance.data;
        const labels = ['墙地硬装', '猫咪衣橱', '氛围滤镜'];
        (['finish', 'hats', 'themes'] as const).forEach((id, i) =>
            this.paperTab(panel, labels[i], i, labels.length, 428, tab === id,
                () => this.openWardrobeThemeModal(id, selectedCatIdx, selectedZone)));

        if (tab === 'finish') {
            this.zoneTabs(panel, selectedZone, 332, id => {
                if (!this.isZoneUnlocked(id)) {
                    const z = MANOR_ZONES.find(zone => zone.id === id)!;
                    spawnFloatText(this.modalLayer, `建造满 ${z.unlockFurnitureCount} 件家具解锁${z.name}`, 0, 40, COLORS.textDark, 20);
                    return;
                }
                this.focusZone(id, true);
                this.openWardrobeThemeModal('finish', selectedCatIdx, id);
            });

            const zDef = MANOR_ZONES.find(z => z.id === selectedZone) || MANOR_ZONES[0];
            const finishes = (kind: 'wall' | 'floor', y: number) => {
                const wall = kind === 'wall';
                const section = wall ? '墙纸' : '地板';
                const current = (wall ? save.roomWallStyle : save.roomFloorStyle)[selectedZone] || 'default';
                createLabel(panel, `${zDef.name} · ${section}`, 24, COLORS.textDark, 0, y, true);
                const styles = wall ? ROOM_WALL_STYLES : ROOM_FLOOR_STYLES;
                styles.forEach((st, idx) => {
                    const cx = idx % 2 === 0 ? -152 : 152;
                    const cy = y - 89 - Math.floor(idx / 2) * 128;
                    const active = current === st.id;
                    const owned = SaveManager.instance.ownsRoomFinish(selectedZone, kind, st.id);
                    const card = this.paperCard(panel, `${kind}_${st.id}`, cx, cy, 286, 116, active ? 'selected' : 'plain');
                    this.finishSwatch(card, st, wall);
                    createLabel(card, st.name, 21, COLORS.textDark, 38, 26, true, 182);
                    const text = active ? '使用中 ✓' : owned ? '换上' + section : `${st.cost} 鱼干翻新`;
                    const color = active ? COLORS.mint : owned ? COLORS.pink : save.fish >= st.cost ? COLORS.gold : COLORS.oat;
                    createCozyButton(card, text, 164, 46, color, () => {
                        if (SaveManager.instance.buyOrEquipRoomFinish(selectedZone, kind, st.id)) {
                            this.refreshCurrency();
                            this.renderManorWorld();
                            this.focusZone(selectedZone, true);
                            AudioManager.instance.playSfx('sfx_hammer');
                            this.openWardrobeThemeModal('finish', selectedCatIdx, selectedZone);
                        } else {
                            spawnFloatText(this.modalLayer, `小鱼干不够翻新${section}喵~`, 0, 0, COLORS.textDark, 21);
                        }
                    }, 38, -20, 21);
                });
            };
            finishes('wall', 64);
            finishes('floor', -254);
            return;
        }

        if (tab === 'hats') {
            const unlocked = CATS.filter(c => save.unlockedCats.indexOf(c.id) !== -1);
            const curCat = unlocked[selectedCatIdx % Math.max(1, unlocked.length)] || CATS[0];

            // Preview selected cat wearing its hat
            const catBox = this.paperCard(panel, 'CatPreview', 0, 254, 590, 200, 'ready');
            const cSp = createSpriteNode(catBox, curCat.texture, 132, 132, -165, 0);
            const eqHatId = save.catEquippedHat[curCat.id];
            if (eqHatId) {
                const hd = CAT_HATS.find(h => h.id === eqHatId);
                if (hd) fitCatHat(createSpriteNode(cSp, hd.texture, 70, 49), hd.id, curCat.id, 'sit', 132);
            }
            createLabel(catBox, `当前装扮：${curCat.name}（${curCat.breed}）`, 23, COLORS.textDark, 72, 34, true, 340);
            createLabel(catBox, eqHatId ? '已佩戴 · 离线收益 +20%' : '给它挑顶帽子吧', 18, COLORS.textMuted, 72, -2, false, 340);
            if (unlocked.length > 1) {
                createCozyButton(catBox, '换下一只猫 ▸', 176, 44, COLORS.mint, () => this.openWardrobeThemeModal('hats', (selectedCatIdx + 1) % unlocked.length), 72, -48, 18);
            }

            // 6 Hats in 2x3 grid
            CAT_HATS.forEach((h, idx) => {
                const col = idx % 2;
                const row = Math.floor(idx / 2);
                const cx = col === 0 ? -152 : 152;
                const cy = 29 - row * 222;
                const card = this.paperCard(panel, `Hat_${h.id}`, cx, cy, 286, 196, eqHatId === h.id ? 'selected' : 'plain');
                createSpriteNode(card, h.texture, 92, 64, -76, 12);
                createLabel(card, h.name, 22, COLORS.textDark, 56, 48, true, 160);
                createLabel(card, '产速 +20%', 20, COLORS.textMuted, 56, 4, false);

                const owned = save.ownedHats.indexOf(h.id) !== -1;
                const equippedHere = eqHatId === h.id;
                if (equippedHere) {
                    createCozyButton(card, '取下头饰', 142, 42, COLORS.pinkSoft, () => {
                        SaveManager.instance.equipHat(curCat.id, null);
                        this.renderManorWorld();
                        this.openWardrobeThemeModal('hats', selectedCatIdx);
                    }, 56, -50, 20);
                } else if (owned) {
                    createCozyButton(card, '立即佩戴', 142, 42, COLORS.mint, () => {
                        SaveManager.instance.equipHat(curCat.id, h.id);
                        AudioManager.instance.playSfx('sfx_meow');
                        this.renderManorWorld();
                        this.openWardrobeThemeModal('hats', selectedCatIdx);
                    }, 56, -50, 20);
                } else {
                    createCozyButton(card, `${h.cost} 鱼干购买`, 146, 42, save.fish >= h.cost ? COLORS.gold : new Color(216, 208, 200, 255), () => {
                        if (SaveManager.instance.buyHat(h.id)) {
                            SaveManager.instance.equipHat(curCat.id, h.id);
                            AudioManager.instance.playSfx('sfx_win');
                            this.refreshCurrency();
                            this.renderManorWorld();
                            this.openWardrobeThemeModal('hats', selectedCatIdx);
                        } else {
                            spawnFloatText(this.modalLayer, '小鱼干不够喵~ 去闯关或收花圃赚鱼干吧！', 0, 0, COLORS.textDark, 21);
                        }
                    }, 56, -50, 20);
                }
            });
        } else {
            // Room Atmosphere Themes
            createLabel(panel, '切换全庄园光影氛围，12 大房间与外框同步焕新！', 22, COLORS.textMuted, 0, 338, false);
            ROOM_THEMES.forEach((th, idx) => {
                const cy = 195 - idx * 202;
                const owned = save.ownedThemes.indexOf(th.id) !== -1;
                const active = save.activeThemeId === th.id;

                const row = this.paperCard(panel, `Theme_${th.id}`, 0, cy, 592, 180, active ? 'selected' : 'plain');

                // Color swatch preview
                const sw = createUINode('Swatch', row);
                sw.setPosition(-218, 0, 0);
                const swCol = new Color();
                Color.fromHEX(swCol, th.bgHex);
                drawRoundedPanel(sw, 96, 96, 24, swCol, COLORS.outline, 3.5, false);

                createLabel(row, th.name, 24, COLORS.textDark, -22, 24, true, 290);
                createLabel(row, th.desc, 20, COLORS.textMuted, -22, -24, false, 290);

                if (active) {
                    createCozyButton(row, '使用中 ✓', 136, 56, COLORS.mint, () => {}, 204, 0, 19);
                } else if (owned) {
                    createCozyButton(row, '切换使用', 136, 56, COLORS.pink, () => {
                        SaveManager.instance.buyOrEquipTheme(th.id);
                        this.applyActiveRoomTheme();
                        AudioManager.instance.playSfx('sfx_win', 0.8);
                        this.openWardrobeThemeModal('themes');
                    }, 204, 0, 19, COLORS.white);
                } else {
                    createCozyButton(row, `${th.cost} 鱼干解锁`, 144, 56, save.fish >= th.cost ? COLORS.gold : new Color(216, 208, 200, 255), () => {
                        if (SaveManager.instance.buyOrEquipTheme(th.id)) {
                            this.applyActiveRoomTheme();
                            this.refreshCurrency();
                            AudioManager.instance.playSfx('sfx_win');
                            this.openWardrobeThemeModal('themes');
                        } else {
                            spawnFloatText(this.modalLayer, '小鱼干不够喵~', 0, 0, COLORS.textDark, 22);
                        }
                    }, 204, 0, 19);
                }
            });
        }
    }

    // ==================== 4B. STAR GACHA MACHINE (3 STARS / SPIN -> WALL DECORS!) ====================
    private openStarGachaModal(lastResult?: { title: string; desc: string }): void {
        const panel = this.createModalFrame('扭蛋花圃', 654, 1120, HOME_ART + 'garden');
        const save = SaveManager.instance.data;

        this.funTabs(panel, false);

        const banner = this.paperCard(panel, 'GachaBanner', 0, 246, 594, 240, 'ready');
        createSpriteNode(banner, 'textures/a2/gift', 150, 150, -194, 6);
        createSpriteNode(banner, 'textures/a2/glint', 44, 44, -250, 75);
        createLabel(banner, `闯关星  ${save.stars}  颗`, 28, COLORS.textDark, 80, 82, true, 360);
        const hint = lastResult ? lastResult.title + '  ' + lastResult.desc : '每关首通获得 2 颗星，有机会扭出限定挂饰、鱼干或道具。';
        this.note(banner, hint, 85, 12, 368, 3);

        const canSpin = this.spins > 0;
        createCozyButton(
            banner,
            canSpin ? `用 ${SaveManager.spinCost} 颗星扭一次` : `还差 ${SaveManager.spinCost - save.stars} 颗星 · 去闯关`,
            360,
            52,
            canSpin ? COLORS.cranberry : COLORS.gold,
            () => {
                if (!canSpin) {
                    this.cbs.onPlayLevel(save.currentLevel);
                    return;
                }
                const res = SaveManager.instance.spinStarGacha();
                if (res.ok && res.title) {
                    AudioManager.instance.playSfx('sfx_win');
                    AudioManager.instance.playSfx('sfx_meow');
                    spawnSparkles(this.fxLayer, 0, 120, 24, '#FFD452');
                    this.refreshCurrency();
                    this.renderManorWorld();
                    this.openStarGachaModal({ title: res.title, desc: res.desc || '' });
                }
            },
            80, -71, 24, canSpin ? COLORS.white : COLORS.textDark
        );

        createLabel(panel, `墙面挂饰图鉴    ${save.ownedWallDecor.length} / ${WALL_DECORS.length}`, 25, COLORS.textDark, 0, 76);
        WALL_DECORS.forEach((wd, idx) => {
            const cy = -52 - Math.floor(idx / 2) * 190;
            const owned = save.ownedWallDecor.includes(wd.id);
            const card = this.paperCard(panel, `WD_${wd.id}`, idx % 2 ? 152 : -152, cy, 286, 174, owned ? 'selected' : 'plain');
            const scale = Math.min(98 / wd.width, 118 / wd.height);
            createSpriteNode(card, wd.texture, wd.width * scale, wd.height * scale, -82, 5, owned ? undefined : '#BBA693');
            createLabel(card, wd.name, 22, COLORS.textDark, 52, 45, true, 166);
            const zone = MANOR_ZONES.find(z => z.id === wd.zone)!;
            createLabel(card, zone.name, 20, COLORS.textMuted, 52, 2, false, 160);
            createLabel(card, owned ? '已挂上' : '扭蛋获取', 20, owned ? COLORS.leafInk : COLORS.binding, 52, -43);
        });
    }

    // ==================== 4C. v6 SEVEN-DAY CHECK-IN & DAILY SPECIAL CHALLENGE ====================
    private rewardLines(r: typeof SEVEN_DAY_REWARDS[number]): string[] {
        const lines = [`鱼干 +${r.fish}   钻石 +${r.gems}`];
        const extras: string[] = [];
        if (r.stars) extras.push('星星 +' + r.stars);
        if (r.prop) {
            const names = { undo: '撤销', magnet: '魔法打包', extraSlot: '加收纳筐', shuffle: '洗牌' };
            extras.push(names[r.prop] + ' ×' + r.propCount);
        }
        if (r.freeFinish) {
            const { kind, styleId } = r.freeFinish;
            const styles = kind === 'wall' ? ROOM_WALL_STYLES : ROOM_FLOOR_STYLES;
            extras.push(styles.find(s => s.id === styleId)!.name + (kind === 'wall' ? '墙纸' : '地板'));
        }
        return lines.concat(extras.join('   '));
    }

    private openDailyEventsModal(tab: 'checkin' | 'challenge' = 'checkin'): void {
        const panel = this.createModalFrame('活动中心', 656, 1100, HOME_ART + 'gift');
        const canSign = SaveManager.instance.canClaimTodayCheckIn();
        const challengeDone = SaveManager.instance.isDailyChallengeDoneToday();

        this.addActivityHubTabs(panel, tab);

        if (tab === 'checkin') {
            const nextDay = SaveManager.instance.getNextCheckInDay();
            const claimedCycleCount = SaveManager.instance.data.checkInDaysClaimed % 7;
            const summary = canSign ? `今天可领取第 ${nextDay} 天福利`
                : `今日已领取 · 累计签到 ${SaveManager.instance.data.checkInDaysClaimed} 天`;
            createLabel(panel, summary, 25, COLORS.textMuted, 0, 326);

            // Days 1..6 in 2x3 grid
            SEVEN_DAY_REWARDS.slice(0, 6).forEach((rw, idx) => {
                const col = idx % 2;
                const row = Math.floor(idx / 2);
                const cx = col === 0 ? -152 : 152;
                const cy = 203 - row * 174;
                const isClaimed = canSign ? rw.day < nextDay : (claimedCycleCount === 0 ? true : rw.day <= claimedCycleCount);
                const isToday = canSign && rw.day === nextDay;

                const card = this.paperCard(panel, `CheckInDay_${rw.day}`, cx, cy, 286, 154,
                    isToday ? 'ready' : isClaimed ? 'muted' : 'plain');
                const title = `第 ${rw.day} 天` + (isToday ? ' · 今日可领' : isClaimed ? ' · 已领取' : '');
                createLabel(card, title, 23, isToday ? COLORS.cranberry : COLORS.textDark, 0, 48, true);
                createSpriteNode(card, HOME_ART + 'fish', 48, 36, -102, 0);
                createLabel(card, '+' + rw.fish, 23, COLORS.textDark, -44, 0);
                createSpriteNode(card, HOME_ART + 'gem', 40, 36, 34, 0);
                createLabel(card, '+' + rw.gems, 23, COLORS.textDark, 88, 0);
                createLabel(card, this.rewardLines(rw)[1], 22, COLORS.textMuted, 0, -45, true, 262);
            });

            // Day 7 Grand Prize wide banner!
            const d7 = SEVEN_DAY_REWARDS[6];
            const isD7Today = canSign && nextDay === 7;
            const d7Card = this.paperCard(panel, 'CheckInDay_7', 0, -316, 590, 150, isD7Today ? 'ready' : 'plain');
            createSpriteNode(d7Card, 'textures/a2/gift', 124, 124, -202, 0);
            const state = isD7Today ? ' · 今日可领' : !canSign && !claimedCycleCount ? ' · 已领取' : '';
            createLabel(d7Card, '第 7 天 · 传奇大礼' + state, 24, COLORS.cranberry, 62, 43, true, 414);
            this.rewardLines(d7).forEach((line, i) => createLabel(d7Card, line, 22, COLORS.textDark, 62, -4 - i * 36, true, 410));

            createCozyButton(
                panel,
                canSign ? `领取第 ${nextDay} 天福利` : '今日已签到 · 明天再来',
                440,
                74,
                canSign ? COLORS.cranberry : new Color(206, 198, 190, 255),
                () => {
                    if (!canSign) return;
                    const got = SaveManager.instance.claimTodayCheckIn();
                    if (got) {
                        AudioManager.instance.playSfx('sfx_win');
                        AudioManager.instance.playSfx('sfx_meow');
                        spawnSparkles(this.fxLayer, 0, 120, 26, '#FFD452');
                        this.refreshCurrency();
                        this.renderManorWorld();
                        this.openDailyEventsModal('checkin');
                        spawnFloatText(this.modalLayer, '已领取  ' + this.rewardLines(got).join('   '), 0, -432, COLORS.cranberry, 20);
                    }
                },
                0,
                -465,
                26,
                canSign ? COLORS.white : COLORS.textDark
            );
            return;
        }

        // Tab 2: Today's Special Rotating Challenge Level!
        const today = getTodayDateKey();
        const dailyLvl = getDailyChallengeLevel(today);
        const modeName = dailyLvl.mode === 'order_rush' ? '甜品极速出餐' : '货架全盲盒锁柜';
        const hero = this.paperCard(panel, 'DailyChallengeHero', 0, 40, 590, 540);
        createSpriteNode(hero, 'textures/a2/glint', 48, 48, -118, 176);
        createSpriteNode(hero, 'textures/a2/glint', 32, 32, 117, 114);
        createSpriteNode(hero, dailyLvl.mode === 'order_rush' ? 'textures/items/item_matcha_cake' : 'textures/items/mystery_box', 180, 180, 0, 152);
        createLabel(hero, `${dailyLvl.title}`, 26, COLORS.textDark, 0, 12, true, 540);
        createLabel(hero, `${today} · ${modeName}`, 22, COLORS.textMuted, 0, -32, true, 540);

        const descLbl = createLabel(
            hero,
            dailyLvl.mode === 'order_rush'
                ? '黄金急单概率翻倍，完成可多得 15 鱼干和随机道具'
                : '开局选一张祝福，留意盲盒、玻璃柜和黄金商品',
            20,
            new Color(118, 76, 52, 255),
            0,
            -98,
            true
        );
        descLbl.overflow = Label.Overflow.RESIZE_HEIGHT;
        descLbl.lineHeight = 30;
        ensureUITransform(descLbl.node, 510, 72);

        const rewBar = createUINode('DailyRewBar', hero);
        rewBar.setPosition(0, -204, 0);
        drawRoundedPanel(rewBar, 546, 72, 20, COLORS.warmPanel, COLORS.seam, 2, false);
        createLabel(
            rewBar,
            challengeDone ? '今日首通奖励已领取，可继续练习' : '首通基础奖励   鱼干 +180   星星 +3   钻石 +10',
            19,
            challengeDone ? new Color(68, 152, 92, 255) : new Color(216, 86, 46, 255),
            0,
            0,
            true,
            496
        );

        createCozyButton(
            panel,
            challengeDone ? '重温今日挑战' : '开始今日挑战',
            456,
            82,
            COLORS.cranberry,
            () => {
                this.cbs.onPlayDailyChallenge();
            },
            0,
            -363,
            26,
            COLORS.white
        );
    }

    // ==================== 4D. v7 MANOR PROSPERITY & 12-ZONE ECONOMY DETAILS MODAL ====================
    private openProsperityModal(): void {
        const panel = this.createModalFrame('庄园繁华等级', 654, 958, HOME_ART + 'flag');
        const p = SaveManager.instance.getProsperityInfo();
        const zonesOpen = SaveManager.instance.getUnlockedZoneCount();
        const multPct = Math.round((SaveManager.instance.getZoneRewardMultiplier() - 1) * 100);
        const offlineCap = SaveManager.instance.getOfflineFishCap();

        const hero = this.paperCard(panel, 'ProsHero', 0, 276, 592, 174, 'ready');
        createSpriteNode(hero, p.badgeIcon, 56, 56, -226, 48);
        createLabel(hero, `Lv.${p.level} · ${p.title}`, 27, COLORS.textDark, 0, 50, true);
        createLabel(hero, `当前繁华度：${p.score} 分${p.level < PROSPERITY_TIERS.length ? `（下一级需 ${p.nextMinScore} 分）` : '（已达传奇满级！）'}`, 20, new Color(206, 92, 48, 255), 0, 6, true);
        createLabel(hero, `${zonesOpen}/${MANOR_ZONES.length} 区 · 鱼干 +${multPct}% · 离线最多 ${offlineCap} 鱼干`, 23, COLORS.leafInk, 0, -40, true, 556);

        createLabel(panel, '装扮房间、提升猫咪好感，都能增加繁华度', 23, COLORS.textMuted, 0, 152, false, 580);

        // Clean 2 cols x 5 rows grid for all 10 Prosperity Tiers!
        PROSPERITY_TIERS.forEach((t, idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const cx = col === 0 ? -150 : 150;
            const cy = 78 - row * 104;
            const reached = p.score >= t.minScore;
            const card = this.paperCard(panel, `Tier_${t.level}`, cx, cy, 286, 88, reached ? 'selected' : 'plain');
            createSpriteNode(card, t.badgeIcon, 46, 46, -112, 0);
            createLabel(card, `Lv.${t.level} ${t.title}`, 22, COLORS.textDark, 24, 18, true, 218);
            createLabel(card, reached ? `已达成 · ${t.minScore} 分` : `需 ${t.minScore} 繁华度`, 21, reached ? COLORS.leafInk : COLORS.textMuted, 24, -18, true, 218);
        });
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

        // Vintage Cream Polaroid Outer Borders (leaving a clean crystal-clear window in the center!)
        const frameGfxNode = createUINode('PolaroidFrame', layer);
        const g = frameGfxNode.addComponent(Graphics);
        g.fillColor = new Color(255, 250, 240, 255);
        // Top border
        g.rect(-360, 440, 720, 200);
        // Bottom wide Polaroid signature chin
        g.rect(-360, -640, 720, 340);
        // Left & right crisp margins
        g.rect(-360, -300, 34, 740);
        g.rect(326, -300, 34, 740);
        g.fill();

        // Inner vintage cocoa photo cutout border
        g.strokeColor = COLORS.outline;
        g.lineWidth = 5;
        g.roundRect(-326, -300, 652, 740, 14);
        g.stroke();

        // Top Polaroid header caption
        createLabel(layer, 'COZY CAT TIDY · 庄园打卡拍立得', 24, COLORS.textDark, 0, 548, true);
        createLabel(layer, '拖动画面调整构图', 23, COLORS.textMuted, 0, 496, false);

        // Bottom Polaroid handwritten-style signature stamp!
        createLabel(layer, `Lv.${p.level} ${p.title} · 繁华度 ${p.score}`, 25, COLORS.textDark, 0, -365, true);
        createLabel(
            layer,
            `${save.unlockedCats.length}/${CATS.length} 只猫咪  ·  ${save.ownedFurniture.length}/${FURNITURE_LIST.length} 件家具  ·  ${save.winStreak} 连胜`,
            19,
            COLORS.textMuted,
            0,
            -415,
            true
        );
        createLabel(layer, `${getTodayDateKey()} · 《猫咪整理屋》我的梦想庄园`, 17, new Color(188, 126, 86, 255), 0, -460, true);

        // Clean control buttons at the bottom of the Polaroid card
        createCozyButton(layer, '全景/近景', 194, 62, COLORS.mint, () => {
            if (this.mapZoom <= 0.48) {
                this.focusZone(this.activeZone, true);
            } else {
                this.setMapZoom(this.MIN_ZOOM, true, 0, 0);
            }
        }, -214, -562, 20);

        createCozyButton(layer, '保存打卡照', 216, 62, COLORS.pink, () => {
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
            spawnFloatText(this.fxLayer, '庄园拍立得打卡照已拍好啦！', 0, 320, COLORS.textDark, 24);
        }, 0, -562, 20, COLORS.white);

        createCozyButton(layer, '✕ 退出拍照', 194, 62, COLORS.warmPanel, () => {
            this.exitPolaroidMode();
        }, 214, -562, 20);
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
    private openDailyTasksModal(): void {
        const panel = this.createModalFrame('活动中心', 656, 1100, HOME_ART + 'gift');
        const save = SaveManager.instance.data;
        this.addActivityHubTabs(panel, 'tasks');

        DAILY_TASKS.forEach((t, idx) => {
            const cy = 294 - idx * 108;
            const prog = Math.min(t.target, SaveManager.instance.getTaskProgress(t));
            const claimed = save.claimedTasks.indexOf(t.id) !== -1;
            const canClaim = !claimed && prog >= t.target;

            const row = this.paperCard(panel, `TaskRow_${t.id}`, 0, cy, 594, 96,
                claimed ? 'muted' : canClaim ? 'ready' : 'plain');
            createLabel(row, t.title, 25, COLORS.textDark, -74, 20, true, 415);
            const propTxt = t.rewardProp ? ' + 道具 ×1' : '';
            createLabel(row, `鱼干 +${t.rewardFish}${propTxt}`, 23, COLORS.textMuted, -74, -19, false, 415);

            if (claimed) {
                createLabel(row, '已领取', 23, COLORS.textMuted, 216, 0);
            } else if (canClaim) {
                createCozyButton(row, '领奖', 124, 56, COLORS.cranberry, () => {
                    const res = SaveManager.instance.claimTask(t.id);
                    if (res) {
                        AudioManager.instance.playSfx('sfx_win');
                        this.refreshCurrency();
                        this.openDailyTasksModal();
                        spawnFloatText(this.modalLayer, `领取任务奖励 +${res.rewardFish} 小鱼干！`, 0, 220, COLORS.textDark, 24);
                    }
                }, 216, 0, 19, COLORS.white);
            } else {
                createLabel(row, `${prog}/${t.target}`, 25, COLORS.textDark, 216, 0);
            }
        });
    }

    private openMilestoneChestsModal(page = 0): void {
        const panel = this.createModalFrame('活动中心', 656, 1100, HOME_ART + 'gift');
        const save = SaveManager.instance.data;
        const owned = save.ownedFurniture.length;
        this.addActivityHubTabs(panel, 'chests');

        createLabel(panel, `当前已建造家具：${owned} / ${FURNITURE_LIST.length} 件`, 23, COLORS.textMuted, 0, 326, true);

        const slice = MILESTONE_CHESTS.slice(page * 6, (page + 1) * 6);
        slice.forEach((ch, idx) => {
            const cy = 232 - idx * 118;
            const claimed = save.claimedChests.indexOf(ch.id) !== -1;
            const ready = !claimed && owned >= ch.requiredFurniture;

            const row = this.paperCard(panel, `ChestRow_${ch.id}`, 0, cy, 594, 104,
                claimed ? 'muted' : ready ? 'ready' : 'plain');
            createSpriteNode(row, 'textures/a5/goods_gift_box', 68, 68, -247, 0);
            createLabel(row, `${ch.title} · 满 ${ch.requiredFurniture} 件`, 22, COLORS.textDark, -32, 21, true, 352);
            createLabel(row, `鱼干 +${ch.rewardFish} · 魔法打包×${ch.rewardMagnet} · 收纳筐×${ch.rewardExtraSlot}`, 19, COLORS.textMuted, -32, -20, false, 352);

            if (claimed) {
                createCozyButton(row, '已开启', 118, 46, new Color(206, 198, 190, 255), () => {}, 214, 0, 17);
            } else if (ready) {
                createCozyButton(row, '开启宝箱', 124, 56, COLORS.cranberry, () => {
                    const got = SaveManager.instance.claimMilestoneChest(ch.id);
                    if (got) {
                        AudioManager.instance.playSfx('sfx_win');
                        spawnSparkles(this.fxLayer, 0, 0, 24, '#FFD452');
                        this.refreshCurrency();
                        this.openMilestoneChestsModal(page);
                        spawnFloatText(this.modalLayer, `开启宝箱！+${got.rewardFish} 鱼干 + 稀有道具！`, 0, 200, COLORS.textDark, 24);
                    }
                }, 214, 0, 18, COLORS.white);
            } else {
                createCozyButton(row, `${owned}/${ch.requiredFurniture}`, 112, 44, COLORS.cream, () => {}, 214, 0, 17);
            }
        });

        this.paperTab(panel, '1 ~ 6 区宝箱', 0, 2, -472, page === 0, () => this.openMilestoneChestsModal(0));
        this.paperTab(panel, '7 ~ 12 区宝箱', 1, 2, -472, page === 1, () => this.openMilestoneChestsModal(1));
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

        const panel = this.createModalFrame(story.title, 636, 680, MANOR_ZONES.find(z => z.id === zoneId)?.icon);

        // Cozy illustrated portrait stage
        const stage = createUINode('StoryStage', panel);
        stage.setPosition(0, 118, 0);
        drawRoundedPanel(stage, 540, 236, 26, COLORS.warmPanel, COLORS.outline, 3.5, false);
        const portrait = createSpriteNode(stage, catDef.texture, 186, 186, -135, 0);
        portrait.setScale(0.7, 0.7, 1);
        tween(portrait).to(0.2, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();

        // Mood pill & speaker name
        const moodPill = createUINode('MoodPill', stage);
        moodPill.setPosition(104, 48, 0);
        drawRoundedPanel(moodPill, 210, 42, 18, COLORS.pinkSoft, COLORS.outline, 2.5, false);
        createLabel(moodPill, line.mood, 23, COLORS.textDark, 0, 0, true);
        createLabel(stage, line.speakerName, 30, COLORS.textDark, 104, -14, true);
        createLabel(stage, `${lineIdx + 1} / ${story.lines.length}`, 22, COLORS.textMuted, 104, -62, true);

        // Story dialogue speech box (proper multi-line wrapping for crisp readability!)
        const dlg = createUINode('DialogueBox', panel);
        dlg.setPosition(0, -104, 0);
        drawRoundedPanel(dlg, 556, 152, 24, new Color(255, 252, 244, 255), COLORS.outline, 3.5, true);
        const dlgLbl = createLabel(dlg, line.text, 26, COLORS.textDark, 0, 2, true);
        dlgLbl.overflow = Label.Overflow.RESIZE_HEIGHT;
        dlgLbl.lineHeight = 35;
        ensureUITransform(dlgLbl.node, 496, 120);

        // Next / Claim button
        const btnText = !isLast
            ? '继续对话 ▸'
            : alreadyViewed
                ? '回到庄园'
                : `收下 ${story.rewardFish} 鱼干`;
        createCozyButton(
            panel,
            btnText,
            420,
            72,
            isLast && !alreadyViewed ? COLORS.gold : COLORS.pink,
            () => {
                if (!isLast) {
                    AudioManager.instance.playSfx('sfx_meow', 0.75);
                    this.openZoneStoryModal(zoneId, lineIdx + 1);
                } else {
                    const claimed = SaveManager.instance.markZoneStoryViewed(zoneId, story.rewardFish);
                    this.closeModals();
                    if (claimed) {
                        AudioManager.instance.playSfx('sfx_win');
                        spawnSparkles(this.fxLayer, 0, 120, 22, '#FFD452');
                        this.refreshCurrency();
                        spawnFloatText(this.fxLayer, `领到开业红包 +${story.rewardFish} 小鱼干！`, 0, 210, new Color(216, 92, 46, 255), 24);
                    }
                }
            },
            0,
            -252,
            23,
            isLast && !alreadyViewed ? COLORS.textDark : COLORS.white
        );
    }

    private openStoryAlbumModal(page = 0): void {
        const panel = this.createModalFrame('开业剧场', 654, 980, 'textures/a5/goods_book');
        const save = SaveManager.instance.data;
        createLabel(panel, '新房间开放后，首次观看可领鱼干', 23, COLORS.textMuted, 0, 368, false, 590);

        const slice = ZONE_STORIES.slice(page * 6, (page + 1) * 6);
        slice.forEach((st, idx) => {
            const cy = 278 - idx * 108;
            const zDef = MANOR_ZONES.find(z => z.id === st.zoneId)!;
            const unlocked = this.isZoneUnlocked(st.zoneId);
            const viewed = save.viewedZoneStories.indexOf(st.zoneId) !== -1;

            const row = this.paperCard(panel, `StoryRow_${st.zoneId}`, 0, cy, 594, 96,
                unlocked ? viewed ? 'plain' : 'ready' : 'muted');

            const mascot = CATS.find(c => c.id === st.lines[0].speakerCatId) || CATS[0];
            createSpriteNode(row, mascot.texture, 74, 74, -234, 0);
            createLabel(row, st.title, 24, COLORS.textDark, -18, 20, true, 326);
            createLabel(
                row,
                unlocked
                    ? (viewed ? '已观看' : `观看领取 ${st.rewardFish} 鱼干`)
                    : `建造 ${zDef.unlockFurnitureCount} 件家具解锁`,
                22,
                unlocked && !viewed ? new Color(216, 92, 46, 255) : COLORS.textMuted,
                -18,
                -18,
                true,
                326
            );

            if (unlocked) {
                createCozyButton(
                    row,
                    viewed ? '重温' : '看剧情',
                    140,
                    48,
                    viewed ? COLORS.mint : COLORS.pink,
                    () => this.openZoneStoryModal(st.zoneId, 0),
                    208,
                    0,
                    17,
                    viewed ? COLORS.textDark : COLORS.white
                );
            } else {
                createCozyButton(row, '未解锁', 112, 44, new Color(208, 200, 192, 255), () => {}, 218, 0, 17);
            }
        });

        this.paperTab(panel, '1 ~ 6 区剧场', 0, 2, -397, page === 0, () => this.openStoryAlbumModal(0));
        this.paperTab(panel, '7 ~ 12 区剧场', 1, 2, -397, page === 1, () => this.openStoryAlbumModal(1));
    }

    private openCatBookModal(page = 0): void {
        const panel = this.createModalFrame('猫咪乐园', 656, 1180, HOME_ART + 'cat');
        const save = SaveManager.instance.data;
        const hasUnreadStory = MANOR_ZONES.some(z => this.isZoneUnlocked(z.id) && save.viewedZoneStories.indexOf(z.id) === -1);
        this.paperTab(panel, '好感图鉴', 0, 3, 444, true, () => {});
        this.paperTab(panel, '头饰衣橱', 1, 3, 444, false, () => this.openWardrobeThemeModal('hats', 0, this.activeZone));
        this.paperTab(panel, hasUnreadStory ? '剧场领红包' : '开业剧场', 2, 3, 444, false,
            () => this.openStoryAlbumModal(0), hasUnreadStory);
        createLabel(panel, `已入住  ${save.unlockedCats.length} / ${CATS.length}  只猫咪`, 23, COLORS.textMuted, 0, 368);

        const perPage = 5;
        const slice = CATS.slice(page * perPage, (page + 1) * perPage);

        slice.forEach((cat, idx) => {
            const unlocked = save.unlockedCats.indexOf(cat.id) !== -1;
            const cy = 256 - idx * 164;
            const row = this.paperCard(panel, `CatRow_${cat.id}`, 0, cy, 596, 148, unlocked ? 'plain' : 'muted');
            const portrait = createUINode('Portrait', row);
            portrait.setPosition(-216, 0, 0);
            drawRoundedPanel(portrait, 120, 120, 55, unlocked ? COLORS.woodSlot : COLORS.oat, COLORS.seam, 2, false);
            const hat = unlocked && CAT_HATS.find(h => h.id === save.catEquippedHat[cat.id]);
            const size = hat ? 94 : 108;
            const avatar = createSpriteNode(portrait, cat.texture, size, size, 0, hat ? -9 : 0);
            if (hat) fitCatHat(createSpriteNode(avatar, hat.texture, 44, 30), hat.id, cat.id, 'sit', size);
            if (!unlocked) {
                const sp = avatar.getComponent(Sprite);
                if (sp) sp.color = new Color(90, 80, 75, 210);
            }

            const affLv = SaveManager.instance.getCatAffectionLevel(cat.id);
            const boostRate = Math.round(cat.fishPerMin * (save.catEquippedHat[cat.id] ? 1.2 : 1) * (1 + (affLv - 1) * 0.15) * 10) / 10;
            createLabel(row, unlocked ? cat.name : '未入住', 27, COLORS.textDark, -82, 36, true, 112);
            if (unlocked) {
                createLabel(row, `好感 Lv.${affLv}`, 21, COLORS.cranberry, 44, 36, true, 130);
                createSpriteNode(row, HOME_ART + 'fish', 44, 32, 142, 36);
                createLabel(row, `+${boostRate} / 分`, 21, COLORS.leafInk, 222, 36, true, 114);
            } else {
                createSpriteNode(portrait, 'textures/a2/lock', 38, 42, 40, -36);
            }
            this.note(row, unlocked ? cat.diary : cat.unlockDesc, 72, -22, 408);
        });

        const pages = Math.ceil(CATS.length / perPage);
        for (let i = 0; i < pages; i++) {
            this.paperTab(panel, `${i * perPage + 1} ~ ${Math.min(CATS.length, (i + 1) * perPage)}`, i, pages,
                -528, page === i, () => this.openCatBookModal(i));
        }
    }

    private openLevelSelectModal(page = 0): void {
        const panel = this.createModalFrame('选择关卡', 654, 968, 'textures/a2/ticket');
        const save = SaveManager.instance.data;

        createLabel(panel, '第 61 关起进入无限模式', 22, COLORS.textMuted, 0, 358, false, 590);

        const slice = LEVELS.slice(page * 15, (page + 1) * 15);
        slice.forEach((lvl, idx) => {
            const col = idx % 3;
            const row = Math.floor(idx / 3);
            const cx = -194 + col * 194;
            const cy = 264 - row * 124;

            const isDone = save.completedLevels.indexOf(lvl.id) !== -1;
            const isAsmr = lvl.mode.startsWith('asmr');
            const isPack = lvl.mode === 'packing';
            const isRush = lvl.mode === 'order_rush';

            const bgCol = isAsmr
                ? new Color(255, 206, 218, 255)
                : isPack
                    ? new Color(192, 234, 214, 255)
                    : isRush
                        ? new Color(224, 208, 252, 255)
                        : new Color(255, 236, 198, 255);

            const tag = MODE_LABELS[lvl.mode];
            const choice = createCozyButton(panel, String(lvl.id), 176, 100, bgCol, () => {
                this.cbs.onPlayLevel(lvl.id);
            }, cx, cy, 31, COLORS.textDark, true);
            const title = choice.getComponentInChildren(Label)!;
            title.lineHeight = 36;
            ensureUITransform(title.node, 158, 42);
            title.node.setPosition(isDone ? -16 : 0, 19, 0);
            if (isDone) createSpriteNode(choice, 'textures/ui/icon_star', 30, 30, 27, 19);
            createLabel(choice, tag, 24, COLORS.textMuted, 0, -21, false, 156);
        });

        ['1~15关', '16~30关', '31~45关', '46~60关'].forEach((lbl, pIdx) => {
            this.paperTab(panel, lbl, pIdx, 4, -384, page === pIdx, () => this.openLevelSelectModal(pIdx));
        });
    }

    private openHowToPlayModal(): void {
        const panel = this.createModalFrame('玩法指南', 648, 860, 'textures/a5/goods_book');

        const cards = [
            {
                icon: 'textures/items/mystery_box',
                title: '1. 营业闯关',
                desc: '同一格放齐 3 件同款就能打包。留意猫咪的限时订单。',
                bg: new Color(255, 240, 210, 255),
            },
            {
                icon: 'textures/furniture/furn_oven_s0',
                title: '2. 装扮庄园',
                desc: '用鱼干添置家具，换个造型，或给房间选墙纸和地板。',
                bg: new Color(216, 245, 228, 255),
            },
            {
                icon: 'textures/walldecor/wall_dreamcatcher',
                title: '3. 星愿扭蛋与猫咪心愿',
                desc: '用闯关星抽取挂饰。轻点金色气泡，帮猫咪实现心愿。',
                bg: new Color(255, 224, 232, 255),
            },
        ];

        cards.forEach((c, idx) => {
            const cy = 204 - idx * 182;
            const row = createUINode(`HelpCard_${idx}`, panel);
            row.setPosition(0, cy, 0);
            drawRoundedPanel(row, 584, 160, 24, c.bg, COLORS.seam, 2, false);
            createSpriteNode(row, c.icon, 90, 90, -224, 0);
            createLabel(row, c.title, 25, COLORS.textDark, 48, 42, true, 425);
            this.note(row, c.desc, 60, -20, 420, 3);
        });

        createCozyButton(
            panel,
            `开始营业 · 第 ${SaveManager.instance.data.currentLevel} 关`,
            430,
            78,
            COLORS.pink,
            () => {
                this.cbs.onPlayLevel(SaveManager.instance.data.currentLevel);
            },
            0,
            -326,
            25,
            COLORS.white
        );
    }
}
