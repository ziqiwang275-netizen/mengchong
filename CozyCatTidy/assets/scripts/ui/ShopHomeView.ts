import {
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
import { layoutShop, ShopEdits, shopPosition, SHOP_SET, ShopSlot, useWideCounter } from './FurnishedShop';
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
    bindButtonPress, gestureDistance, onLayout, touchTarget,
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
};

const STEAM_ORIGINS: Partial<Record<string, [number, number][]>> = {
    furn_onsen_pool: [[-56, -14], [53, -10]],
    furn_wooden_tub: [[-32, 24], [24, 30]],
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
    private mapMistLayer: Node;
    private mapFxLayer: Node;
    private quickPopoverNode: Node | null = null;
    private themeOverlayGfx: Graphics;

    private hudLayer: Node;
    private modalLayer: Node;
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
    private buildMarkers: Node[] = [];
    private panStart = new Vec2();
    private panoramaArt: Node | null = null;

    private get mapCenterY(): number {
        return (this.dockHeight + this.playHeight - this.headerHeight) / 2;
    }

    private get mapHalfHeight(): number {
        return this.safeHalf - (this.headerHeight + this.playHeight + this.dockHeight) / 2;
    }

    private get shopHeight(): number {
        return this.shopOverview ? 902 : (this.openingHeight + (this.needsRugCard ? 0 : this.guideHeight)) / this.openingZoom;
    }

    private layoutFurnishedShop(): void {
        const shop = MANOR_ZONES[0];
        this.shopSlots = layoutShop(shop.centerX, shop.centerY + 451, this.shopHeight, SaveManager.instance.data, this.shopOverview);
        this.shopBindings.forEach((place, id) => place(this.shopSlots[id]));
        this.fitShopFloor();
    }

    private fitShopFloor(): void {
        const space = this.shopHeight;
        const h = Math.min(902, this.needsRugCard ? space * 1.09 : space);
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
    private rugAction: Label | null = null;
    private rugGoal: Label | null = null;
    private rugGap: Label | null = null;
    private rugPrefix: Label | null = null;

    private get openingHeight(): number {
        return this.safeHalf * 2 - this.headerHeight - this.dockHeight - this.playHeight - this.guideHeight;
    }

    private get openingZoom(): number { return 720 / 702; }
    private get openingTop(): number { return this.safeHalf - this.headerHeight; }

    private funBadgeNode: Node | null = null;
    private funBadgeLabel: Label | null = null;
    private decorBadgeNode: Node | null = null;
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
    private bottomHud: Node;
    private row2Group: Node | null = null;
    private rugGuide: Node | null = null;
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

    constructor(parent: Node, cbs: HomeCallbacks) {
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
        this.focusZone('shop', false);
        onLayout(this.mapViewport, () => {
            if (this.mapZoom === this.MIN_ZOOM) this.setMapZoom(this.MIN_ZOOM, false, 0, 0);
            else if (this.mapZoom > 0.72) this.focusZone(this.activeZone, false);
            this.refreshRooms(true);
        });
    }

    public welcomeCat(catId: string, rug?: FurnitureDef): void {
        const agent = this.catAgents.find(a => a.def.id === catId);
        if (!agent) return;
        if (agent.def.zone === 'shop') {
            this.focusZone('shop', false);
            agent.reactToPet();
            AudioManager.instance.playSfx('sfx_meow');
            return;
        }
        // A directly selected level may award a cat before its own room opens.
        const zone = MANOR_ZONES.find(z => z.id === agent.def.zone && this.isZoneUnlocked(z.id)) || MANOR_ZONES[0];
        const pos = rug ? this.getSafeFurnPos(rug) : { x: zone.centerX, y: zone.centerY - 224 };
        this.activeZone = zone.id;
        this.updateZoneTabVisuals();
        this.focusPointInWorld(pos.x, pos.y + 100);
        agent.welcome(pos.x, pos.y + (rug ? 30 : 0), !!rug);
        AudioManager.instance.playSfx('sfx_meow');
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
        this.buildMarkers.forEach(node => node.active = !overview);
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
            if (!open) createLabel(tag, '🔒 ' + count + '/' + zone.unlockFurnitureCount, 80,
                COLORS.textMuted, 0, -56, true, 528);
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
            const art = ROOM_ART[zone.id];
            if (!art) continue;
            const visible = nearby(zone.centerX, zone.centerY);
            const room = this.rooms.get(zone.id);
            if (room) room.active = visible;
            else if (visible) {
                const opening = zone.id === 'shop';
                const background = createSpriteNode(this.roomLayer, opening ? HOME_ART + 'room' : art.texture,
                    702, 902, zone.centerX, zone.centerY);
                this.rooms.set(zone.id, background);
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
        for (const mist of this.mapMistLayer.children) {
            mist.active = !overview && nearby(mist.position.x, mist.position.y);
        }
    }

    public update(dt: number): void {
        this.refreshRooms();
        if (this.modalLayer.children.length > 0 || this.shopOverview || this.decorEditMode) return;
        for (const agent of this.catAgents) {
            agent.update(dt);
        }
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

        Tween.stopAllByTarget(this.mapWorld);
        if (animate) {
            tween(this.mapWorld)
                .to(0.28, {
                    scale: new Vec3(clamped, clamped, 1),
                    position: new Vec3(pos.x, pos.y, 0),
                }, { easing: 'quadOut' })
                .start();
        } else {
            this.mapWorld.setScale(clamped, clamped, 1);
            this.mapWorld.setPosition(pos.x, pos.y, 0);
        }
        this.updateZoomLabel();
    }

    private updateZoomLabel(): void {
        this.syncRugGuide();
        if (!this.zoomToggleLabel) return;
        this.zoomToggleLabel.string = this.mapZoom <= 0.48 ? '近景' : '全景';
    }

    public focusZone(zoneId: ManorZoneId, animate = true): void {
        this.clearQuickPopover();
        this.activeZone = zoneId;
        const z = MANOR_ZONES.find(x => x.id === zoneId);
        if (!z) return;
        // If user clicks a zone tab while in panoramic overview, smoothly zoom back in to 1.0x!
        const opening = zoneId === 'shop';
        const nextZoom = opening ? this.openingZoom : Math.min(this.MAX_ZOOM,
            Math.max(this.openingZoom, this.mapHalfHeight * 2 / 902));
        this.mapZoom = nextZoom;
        const offset = opening ? this.openingTop - 451 * nextZoom : this.mapCenterY;
        const target = this.clampMapPos(-z.centerX * nextZoom, -z.centerY * nextZoom + offset, nextZoom);
        Tween.stopAllByTarget(this.mapWorld);
        if (animate) {
            tween(this.mapWorld)
                .to(0.38, {
                    scale: new Vec3(nextZoom, nextZoom, 1),
                    position: new Vec3(target.x, target.y, 0),
                }, { easing: 'quadOut' })
                .start();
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
        Tween.stopAllByTarget(this.mapWorld);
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

    public cancelGesture(): void {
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
                const pts = Array.from(this.activeTouches.values());
                this.pinchStartDist = Math.max(10, Vec2.distance(pts[0], pts[1]));
                this.clearQuickPopover();
                this.pinchStartZoom = this.mapWorld.scale.x;
                this.isPanning = false;
                this.panMoved = true;
                Tween.stopAllByTarget(this.mapWorld);
            } else if (this.activeTouches.size === 1) {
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
                Tween.stopAllByTarget(this.mapWorld);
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
                this.activeZone = best;
                if (bestDist < 200 && Math.abs(this.mapZoom - this.openingZoom) < 0.13) this.focusZone(best);
                this.updateZoneTabVisuals();
            }
        };
        this.mapViewport.on(Node.EventType.TOUCH_END, endTouch);
        this.mapViewport.on(Node.EventType.TOUCH_CANCEL, endTouch);

        // 2. Desktop Mouse Wheel smooth zoom!
        this.mapViewport.on(Node.EventType.MOUSE_WHEEL, (e: EventMouse) => {
            if (this.modalLayer.children.length > 0 || this.isConstructing) return;
            if (this.decorEditMode) return;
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
                    createSpriteNode(this.mapFinishLayer, 'textures/a4/' + z.id + '_' + wallId,
                        width, height, z.centerX, z.centerY + offsetY);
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

    private createShopPiece(f: FurnitureDef, texture: string): Node {
        const node = createUINode(f.id, this.mapDecorLayer);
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

    private createFurnitureNode(f: FurnitureDef, texture: string, pos: { x: number; y: number }): Node {
        if (f.zone === 'shop') return this.createShopPiece(f, texture);
        const w = f.width * f.scale;
        const h = f.height * f.scale;
        if (!ROOM_ART[f.zone]) {
            return createSpriteNode(this.mapDecorLayer, texture, w, h, pos.x, pos.y);
        }

        // Keep the contact shadow attached during dragging without expanding the touch target.
        const node = createUINode(f.id, this.mapDecorLayer);
        ensureUITransform(node, w, h);
        node.setPosition(pos.x, pos.y, 0);
        const g = createUINode('Underlay', node).addComponent(Graphics);
        if (f.id === 'furn_fairy_lantern' || f.id === 'furn_sakura_lantern') {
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
            const rug = f.id === 'furn_rug' || f.id === 'furn_cafe_rug';
            const narrow = plant || f.id === 'furn_cake_stand';
            const pedestal = f.id === 'furn_ferris_tower' || f.id === 'furn_carousel_bed' || f.id === 'furn_bonsai';
            const radius = w * (narrow ? 0.28 : pedestal ? 0.35 : 0.46);
            // All three A1 planters retain 24 px of padding below the pot on a 228 px canvas.
            const base = -h / 2 + (plant ? h * 24 / 228 : 4);
            const depth = rug ? 7 : plant ? 10 : 13;
            g.fillColor = f.zone === 'terrace' ? new Color(63, 36, 83, 22) : new Color(119, 59, 31, 19);
            for (const scale of [1.1, 1, 0.88, 0.72]) {
                g.ellipse(2, base, radius * scale, depth * scale);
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
            createSpriteNode(node, texture, w, h);
        }
        return node;
    }

    private attachFurnitureLifeFx(node: Node, f: FurnitureDef): void {
        const id = f.id;
        // 1. Warm pulsing halo glow for lamps, lanterns, bakery neon sign, fireplace & cinema screen
        if (id.includes('lamp') || id.includes('lantern') || id === 'furn_bakery_sign' || id === 'furn_fireplace' || id === 'furn_cinema_screen') {
            const glow = createUINode('LampGlow', node);
            const moon = id === 'furn_fairy_lantern';
            glow.setPosition(moon ? 13 : 0, moon ? 9 : -14, 0);
            const g = glow.addComponent(Graphics);
            const soft = moon || id === 'furn_sakura_lantern' || id === 'furn_lamp' || id === 'furn_bakery_sign';
            g.fillColor = new Color(255, 236, 152, soft ? 13 : 58);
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
            note.setPosition(22, 46, 0);
            createLabel(note, '♪', 24, new Color(224, 114, 142, 255), 0, 0, true);
            const op = note.addComponent(UIOpacity);
            op.opacity = 0;
            tween(note)
                .repeatForever(
                    tween()
                        .set({ position: new Vec3(22, 42, 0) })
                        .to(2.0, { position: new Vec3(40, 96, 0) })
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
            rip.setPosition(splash ? -25 : 0, id === 'furn_fountain' || splash ? -8 : -14, 0);
            const g = rip.addComponent(Graphics);
            g.strokeColor = new Color(255, 255, 255, 175);
            g.lineWidth = 3;
            g.ellipse(0, 0, splash ? 28 : 44, splash ? 8 : 16);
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

    private showFurnitureQuickPopover(f: FurnitureDef, pos: { x: number; y: number }): void {
        this.clearQuickPopover();
        const pop = createUINode('FurnQuickPop', this.mapFxLayer);
        if (f.zone === 'shop') {
            const cx = MANOR_ZONES[0].centerX;
            // Keep both actions clear of the HUD, especially on the two edge pieces.
            const windowY = (this.shopSlots.furn_counter.y + this.shopSlots.furn_lamp.y) / 2 - 8;
            if (f.id === 'furn_cat_tree' || f.id === 'furn_shelf') pop.setPosition(cx, windowY, 0);
            else pop.setPosition(Math.max(cx - 201, Math.min(cx + 201, pos.x)),
                pos.y + (f.id === 'furn_lamp' ? -100 : 92), 0);
        } else {
            pop.setPosition(pos.x, pos.y + (f.height * f.scale) / 2 + 40, 0);
        }
        drawRoundedPanel(pop, 278, 58, 22, new Color(255, 252, 242, 246), COLORS.outline, 3, true);

        createCozyButton(pop, '🎨 换造型', 124, 42, COLORS.mint, () => {
            const nextIdx = SaveManager.instance.cycleFurnitureStyle(f.id);
            const nextStyle = f.styles[nextIdx];
            AudioManager.instance.playSfx('sfx_hammer');
            this.clearQuickPopover();
            spawnSparkles(this.mapFxLayer, pos.x, pos.y, 12, '#FFA8B8');
            spawnFloatText(this.fxLayer, `${f.name} · 切换「${nextStyle.name}」造型！`, 0, 220, COLORS.textDark, 22);
            this.renderManorWorld(f.id);
        }, -66, 0, 17);

        createCozyButton(pop, '🏠 改墙地', 124, 42, COLORS.gold, () => {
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

    private renderManorWorld(newlyBuiltFurnId?: string): void {
        this.clearQuickPopover();
        this.editOutline = null;
        this.mapDecorLayer.destroyAllChildren();
        this.mapDecorLayer.removeAllChildren();
        this.mapCatLayer.destroyAllChildren();
        this.mapCatLayer.removeAllChildren();
        this.mapMistLayer.destroyAllChildren();
        this.mapMistLayer.removeAllChildren();
        this.lastMapX = NaN;
        this.shopBindings.clear();
        this.buildMarkers.length = 0;
        this.overviewLayer?.destroy();
        this.overviewLayer = this.overviewFocus = null;
        this.shopMotion = new ShopMotion(this.mapFxLayer);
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
        const sortedFurniture = [...FURNITURE_LIST].sort((a, b) => getSortRank(a) - getSortRank(b));

        for (const f of sortedFurniture) {
            const owned = save.ownedFurniture.indexOf(f.id) !== -1;
            const zoneOpen = this.isZoneUnlocked(f.zone);
            const pos = this.getSafeFurnPos(f);

            if (owned) {
                const styleIdx = save.furnitureStyleIndex[f.id] || 0;
                const style = f.styles[styleIdx] || f.styles[0];
                const node = this.createFurnitureNode(f, style.texture, pos);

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

                if (this.decorEditMode) {
                    if (f.zone !== this.activeZone) continue;
                    const inShop = f.zone === 'shop';
                    if (inShop) {
                        if (this.editTarget === f) this.selectShopPiece(f, node);
                    } else {
                        const tag = createUINode('EditTag', node);
                        tag.setPosition(0, (f.height * f.scale) / 2 + 12, 0);
                        drawRoundedPanel(tag, 128, 34, 14, COLORS.gold, COLORS.outline, 2.5, false);
                        createLabel(tag, f.draggable ? '拖动/点换造型' : '点击换造型', 15, COLORS.textDark, 0, 0, true);
                    }

                    let moved = false;
                    const start = new Vec2();
                    const origin = new Vec3();
                    let pointer = -1;
                    node.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
                        e.propagationStopped = true;
                        if (pointer !== -1) return;
                        pointer = e.getID();
                        if (inShop) this.selectShopPiece(f, node);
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
                        if (inShop) {
                            const p = shopPosition(f.id, this.shopSlots[f.id], z.centerX, z.centerY + 451, this.shopHeight,
                                origin.x + delta.x * invZ, origin.y + delta.y * invZ);
                            node.setPosition(p.x, p.y, 0);
                            return;
                        }
                        const nx = Math.max(z.centerX - 270, Math.min(z.centerX + 270, origin.x + delta.x * invZ));
                        const ny = Math.max(z.centerY - 340, Math.min(z.centerY + 120, origin.y + delta.y * invZ));
                        node.setPosition(nx, ny, 0);
                    });
                    node.on(Node.EventType.TOUCH_END, (e: EventTouch) => {
                        e.propagationStopped = true;
                        if (pointer !== e.getID()) return;
                        pointer = -1;
                        if (moved) {
                            if (!f.draggable || Vec3.distance(origin, node.position) < 1) return;
                            if (inShop) this.shopEdits.remember(save, [f.id]);
                            SaveManager.instance.setFurniturePos(f.id, node.position.x, node.position.y, inShop ? this.shopHeight : undefined);
                            if (inShop) {
                                this.layoutFurnishedShop();
                                this.updateEditTools();
                            }
                            AudioManager.instance.playSfx('sfx_place');
                            spawnSparkles(this.mapFxLayer, node.position.x, node.position.y, 6, '#FFD452');
                        } else if (!inShop) {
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
                        pointer = -1;
                        node.setPosition(origin);
                    });
                } else {
                    // Non-edit mode: interactive bounce + quick-style/finish popover!
                    node.on(Node.EventType.TOUCH_END, () => {
                        if (this.panMoved || this.isConstructing || this.shopOverview) return;
                        if (this.shopMotion && f.zone === 'shop') this.shopMotion.touch(f.id);
                        else tween(node)
                            .to(0.08, { scale: new Vec3(1.06, 0.94, 1) })
                            .to(0.12, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
                            .start();
                        const sfx = f.id === 'furn_onsen_pool' || f.id === 'furn_fountain'
                            ? 'sfx_water'
                            : f.id === 'furn_vinyl'
                                ? 'sfx_match_4'
                                : 'sfx_btn';
                        AudioManager.instance.playSfx(sfx, 0.75);
                        const anchor = node.position;
                        spawnSparkles(this.mapFxLayer, anchor.x, anchor.y + 18, 6, '#FFD452');
                        this.showFurnitureQuickPopover(f, anchor);
                    });
                }
            } else if (zoneOpen && !this.decorEditMode) {
                if (f.zone === 'shop') continue;
                const compact = !!ROOM_ART[f.zone];
                const crate = compact
                    ? createUINode('BuildMarker', this.mapDecorLayer)
                    : createSpriteNode(this.mapDecorLayer, 'textures/shop/furn_placeholder', 116, 94, pos.x, pos.y);
                if (compact) {
                    ensureUITransform(crate, 116, 94);
                    crate.setPosition(pos.x, pos.y, 0);
                }
                this.buildMarkers.push(crate);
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

        // 2. Render locked zone mist overlays
        for (const z of MANOR_ZONES) {
            if (this.isZoneUnlocked(z.id)) continue;
            const mist = createUINode(`Mist_${z.id}`, this.mapMistLayer);
            mist.setPosition(z.centerX, z.centerY, 0);
            drawRoundedPanel(mist, 690, 880, 26, new Color(255, 248, 238, 178), COLORS.outline, 3, false);

            const badge = createUINode('LockBadge', mist);
            badge.setPosition(0, 20, 0);
            drawRoundedPanel(badge, 500, 172, 28, COLORS.cream, COLORS.outline, 4, true);
            createLabel(badge, `🔒 ${z.icon} ${z.name} · 待解锁`, 29, COLORS.textDark, 0, 44, true);
            createLabel(badge, z.subtitle, 20, COLORS.textMuted, 0, 4, false);
            createLabel(
                badge,
                `庄园累计建造满 ${z.unlockFurnitureCount} 件家具开启！（当前 ${save.ownedFurniture.length}/${z.unlockFurnitureCount}）`,
                19,
                new Color(214, 102, 56, 255),
                0,
                -42,
                true,
                468
            );
        }

        // 3. Render autonomous living CatAgents (preserving current strolling positions across re-renders!)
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
        const unlockedZoneIds = () => MANOR_ZONES.filter(z => this.isZoneUnlocked(z.id)
            && z.id !== 'shop').map(z => z.id);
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
                cat.zone === 'shop' ? () => ['shop'] : unlockedZoneIds,
                () => this.catAgents,
                (pettedCat: CatAgent, fulfilledWish: string | null) => {
                    if (this.decorEditMode || this.panMoved || this.isConstructing || this.shopOverview) return false;
                    if (fulfilledWish) {
                        AudioManager.instance.playSfx('sfx_win', 0.75);
                        AudioManager.instance.playSfx('sfx_meow');
                        const bonusFish = 10;
                        const aff = SaveManager.instance.recordWishFulfilled(pettedCat.def.id, bonusFish);
                        SaveManager.instance.recordPet();
                        this.refreshCurrency();
                        pettedCat.reactToPet(true);
                        const lvMsg = aff.leveledUp ? ` ❤️好感升至Lv.${aff.level}！` : ` (好感Lv.${aff.level})`;
                        spawnFloatText(this.fxLayer, `🌟 满足${pettedCat.def.name}心愿 +${bonusFish}🐟${lvMsg}`, 0, 150, new Color(216, 92, 46, 255), 23);
                    } else {
                        AudioManager.instance.playSfx(Math.random() < 0.5 ? 'sfx_purr' : 'sfx_meow');
                        SaveManager.instance.addFish(1);
                        SaveManager.instance.recordPet();
                        const aff = SaveManager.instance.addCatAffection(pettedCat.def.id, 2);
                        this.refreshCurrency();
                        pettedCat.reactToPet(false);
                        const lvTxt = aff.leveledUp ? ` ❤️好感Lv.${aff.level}！` : '';
                        spawnFloatText(this.fxLayer, `${pettedCat.def.name}：喵~ +1小鱼干${lvTxt}`, 0, 120, COLORS.textDark, 22);
                    }
                    return true;
                },
                cat.zone === 'shop'
            );
            const oldPos = prevPosMap.get(cat.id);
            if (cat.id === 'cat_orange' && !paired) {
                agent.greetAtCounter();
                this.bindShopSlot(cat.id, a => {
                    agent.node.setScale(a.h / 120, a.h / 120, 1);
                    agent.node.setPosition(a.x, a.y, 0);
                });
            } else if (cat.zone === 'shop') {
                agent.settleInShop(this.shopMotion);
                if (cat.id === 'cat_ragdoll' && newlyBuiltFurnId === 'furn_rug' && this.isConstructing) {
                    agent.node.active = false;
                    this.shopMotion.welcomeCloud();
                }
            } else if (oldPos) {
                agent.node.setPosition(oldPos.x, oldPos.y, 0);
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
            this.focusPointInWorld(f.defaultX, f.defaultY + (f.id === 'furn_rug' ? 100 : 0));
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
        const pLbl = createLabel(pCard, '🔨 施工建造中...', 18, COLORS.textDark, 0, 0, true);

        tween(site)
            .delay(0.45)
            .call(() => { if (pLbl.isValid) pLbl.string = '🔨 组装造型 50%...'; })
            .delay(0.45)
            .call(() => { if (pLbl.isValid) pLbl.string = '✨ 即将完工 95%!'; })
            .delay(0.35)
            .call(() => {
                if (site.isValid) site.destroy();
                this.isConstructing = false;
                AudioManager.instance.playSfx('sfx_win');
                this.renderManorWorld(f.id);
                this.refreshCurrency();

                const stIdx = SaveManager.instance.data.furnitureStyleIndex[f.id] || 0;
                const stName = f.styles[stIdx]?.name || '';
                const welcomeRug = f.id === 'furn_rug' && unlockedCat;
                const message = welcomeRug ? '云朵喜欢你选的地毯，决定住下来啦！' : `✨ 「${f.name}·${stName}」建造完工！`;
                spawnFloatText(this.fxLayer, message, 0, 220, COLORS.textDark, 25);

                if (welcomeRug) {
                    this.welcomeCat(welcomeRug, f);
                } else if (unlockedCat) {
                    const c = CATS.find(x => x.id === unlockedCat);
                    if (c) {
                        tween(this.root).delay(0.55).call(() => {
                            AudioManager.instance.playSfx('sfx_meow');
                            spawnFloatText(this.fxLayer, `🐱 新猫咪【${c.name}】搬进庄园啦！`, 0, 150, new Color(220, 96, 62, 255), 24);
                        }).start();
                    }
                }
                if (newlyUnlockedZone) {
                    const zObj = MANOR_ZONES.find(z => z.name === newlyUnlockedZone);
                    tween(this.root).delay(1.15).call(() => {
                        AudioManager.instance.playSfx('sfx_win');
                        spawnFloatText(this.fxLayer, `🎉 新区域【${newlyUnlockedZone}】迷雾已解开！`, 0, 80, new Color(188, 72, 138, 255), 25);
                        if (zObj) {
                            this.focusZone(zObj.id, true);
                            this.openZoneStoryModal(zObj.id, 0);
                        }
                    }).start();
                }
            })
            .start();
    }

    // The purchase is already saved. Reopening the app goes straight to the settled pair.
    private playRugArrival(shield: Node, rug: FurnitureDef): void {
        tween(shield).delay(0.88).call(() => {
            AudioManager.instance.playSfx('sfx_win', 0.72);
            this.renderManorWorld(rug.id);
            const orange = this.catAgents.find(a => a.def.id === 'cat_orange')!;
            const cloud = this.catAgents.find(a => a.def.id === 'cat_ragdoll')!;
            tween(shield).delay(0.58).call(() => {
                cloud.node.active = true;
            }).delay(0.96).call(() => orange.waveOnRug())
                .delay(0.33).call(() => {
                    cloud.waveOnRug();
                    AudioManager.instance.playSfx('sfx_meow');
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

    private syncRugGuide(): void {
        if (!this.rugGuide || !this.apron) return;
        this.rugGuide.active = this.showRugGoal;
        const extra = this.rugGuide.active ? this.guideHeight : 0;
        const h = this.playHeight + extra;
        this.apron.setPosition(0, this.dockHeight + h / 2 - 2, 0);
        this.apron.getComponent(UITransform)!.height = h + 6;
    }

    private get needsRugCard(): boolean {
        const d = SaveManager.instance.data;
        return (!d.completedLevels.length || SaveManager.instance.needsFirstRug)
            && d.ownedFurniture.indexOf('furn_rug') < 0 && d.unlockedCats.indexOf('cat_ragdoll') < 0;
    }

    private get showRugGoal(): boolean {
        return !this.decorEditMode && this.needsRugCard && this.activeZone === 'shop' && this.mapZoom > 0.48;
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
            if (name === 'StartShop' || name === 'RugObjective') ensureUITransform(n, w, h);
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
        this.fishLabel = balance('FishPill', -261, 'fish', () => this.openSettingsToolsModal());
        this.gemLabel = balance('GemPill', -102, 'gem', () =>
            spawnFloatText(this.fxLayer, '钻石可用于保连胜续关，签到和今日挑战可领取', 0, 410, ink, 20));
        const streak = button(status, 'StreakPill', 43, 0, 112, 58, () =>
            spawnFloatText(this.fxLayer, '连胜≥2关开局自动瞬清，最高 +30% 鱼干！', 0, 410, ink, 20));
        sprite(streak, 'pill', 124, 57);
        this.streakLabel = createLabel(streak, '', 23, COLORS.cranberry, 0, 0, true, 98);
        streak.active = save.winStreak > 0;
        const rank = button(status, 'RankPill', 177, 0, 122, 64, () => this.openProsperityModal());
        sprite(rank, 'pill', 136, 64);
        this.rankLabel = createLabel(rank, '', 30, ink, 0, -1, true, 105);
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
            () => this.openActivityHubModal(SaveManager.instance.canClaimTodayCheckIn() ? 'checkin' : 'challenge'));
        this.activityBadgeNode = createUINode('ActBadge', activity.item);
        this.activityBadgeNode.setPosition(34, 46, 0);
        drawRoundedPanel(this.activityBadgeNode, 26, 26, 12, COLORS.cranberry, COLORS.cream, 2, false);
        const shop = button(row, 'ZonePickBtn', -62, 0, 260, 110, () => this.openZonePickerModal());
        const sign = sprite(shop, 'sign', 264, 134);
        onLayout(sign, () => {
            const s = this.headerHeight / 226;
            sign.setScale(s, s, 1);
        });
        this.zoneLocLabel = createLabel(sign, '', 35, ink, 14, -20, true, 185);
        this.zoomToggleLabel = tool('Zoom', '全景', 137, 108, 'map', 103, 78, () => {
            if (this.mapZoom <= 0.48) this.focusZone(this.activeZone, true);
            else this.setMapZoom(this.MIN_ZOOM, true, 0, 0);
        }).label;
        const garden = tool('Fun', '扭蛋花圃', 275, 146, 'garden', 80, 82,
            () => this.openFunHubModal(SaveManager.instance.getReadyGardenCount() > 0 ? 'garden' : 'gacha'));
        this.funBadgeNode = createUINode('FunBadge', garden.item);
        this.funBadgeNode.setPosition(36, 44, 0);
        drawRoundedPanel(this.funBadgeNode, 28, 28, 13, COLORS.cranberry, COLORS.cream, 2, false);
        this.funBadgeLabel = createLabel(this.funBadgeNode, '1', 19, COLORS.white, 0, 0, true);

        this.editBanner = createUINode('EditBanner', top);
        this.editBanner.setPosition(0, 56, 0);
        drawRoundedPanel(this.editBanner, 668, 72, 22, COLORS.gold, COLORS.outline, 3, true);
        this.editTitle = createLabel(this.editBanner, '自由摆设', 25, ink, -58, 0, true, 516);
        createCozyButton(this.editBanner, '完成', 94, 54, COLORS.cream, () => this.setDecorEditMode(false), 268, 0, 22);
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
        this.decorBadgeNode.setPosition(53, 36, 0);
        drawRoundedPanel(this.decorBadgeNode, 24, 24, 11, COLORS.cranberry, COLORS.white, 2, false);
        tab('猫咪乐园', 'cat', 0, () => this.openCatBookModal(0));
        tab('选择关卡', 'flag', 230, () => this.openLevelSelectModal(0));
        const level = getLevelConfig(save.currentLevel);
        const mode = level.mode === 'shelf' ? '货架分拣' : level.mode === 'packing' ? '空间装箱'
            : level.mode === 'order_rush' ? '甜品出餐' : 'ASMR彩蛋';
        const play = button(bottom, 'StartShop', 0, 0, 580, 136, () => this.cbs.onPlayLevel(level.id));
        const face = sprite(play, 'play', 604, 150);
        const heading = createLabel(face, '开始营业', 57, cream, 23, 21, true, 311);
        heading.enableOutline = true;
        heading.outlineWidth = 2;
        heading.outlineColor = new Color(178, 62, 46);
        createLabel(face, '第 ' + level.id + ' 关 · ' + mode, 28, cream, 23, -28, true, 300);

        if (this.showRugGoal) {
            const rug = FURNITURE_LIST.find(f => f.id === 'furn_rug')!;
            const card = this.rugGuide = button(bottom, 'RugObjective', 0, 0, 666, 106, () => this.openQuickRenovateModal(rug));
            const panel = sprite(card, 'mission', 678, 122);
            onLayout(panel, () => ensureUITransform(panel, 678, this.guideHeight - 6));
            createSpriteNode(panel, 'textures/furniture/furn_rug_s0', 133, 50, -247, 0);
            const friend = createSpriteNode(panel, 'textures/cats/cat_ragdoll', 105, 105, 250, 0);
            onLayout(friend, () => {
                const size = this.guideHeight - 26;
                ensureUITransform(friend, size, size);
            });
            this.rugPrefix = createLabel(panel, '再赚', 29, ink, -138, 20, true, 64);
            this.rugGap = createLabel(panel, '', 35, new Color(201, 72, 37), -82, 21, true, 49);
            this.rugGoal = createLabel(panel, '', 29, ink, 64, 20, true, 240);
            this.rugAction = createLabel(panel, '迎接新朋友云朵！', 29, ink, 0, -21, true, 356);
        }
        onLayout(bottom, m => {
            const inset = m.fullH / 2 - this.safeHalf;
            const dh = this.dockHeight;
            bottom.setPosition(0, -this.safeHalf, 0);
            boards.setPosition(0, dh + this.playHeight / 2 - 2, 0);
            ensureUITransform(boards, m.fullW, this.playHeight + 6);
            this.syncRugGuide();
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
            if (this.rugGuide) {
                this.rugGuide.setPosition(0, dh + this.playHeight + this.guideHeight / 2, 0);
                ensureUITransform(this.rugGuide, 666, this.guideHeight - 8);
            }
        });
        this.refreshCurrency();
    }

    private buildShopEditor(): void {
        const tools = this.editTools = createUINode('ShopEditor', this.hudLayer);
        const base = createUINode('Base', tools);
        const controls = createUINode('Actions', tools);
        this.editHint = createLabel(controls, '', 27, COLORS.textDark, 0, 69, true, 640);
        this.editUndo = createCozyButton(controls, '撤销', 136, 84, COLORS.warmPanel, () => {
            if (this.shopEdits.undo(SaveManager.instance.data)) this.applyShopEdit();
        }, -246, -38, 26).addComponent(UIOpacity);
        this.editStyle = createCozyButton(controls, '更换造型', 198, 84, COLORS.mint, () => {
            if (!this.editTarget) return;
            const id = this.editTarget.id;
            this.shopEdits.remember(SaveManager.instance.data, [id]);
            SaveManager.instance.cycleFurnitureStyle(id);
            this.renderManorWorld();
            this.updateEditTools();
        }, -49, -38, 26).addComponent(UIOpacity);
        createCozyButton(controls, '恢复推荐布局', 240, 84, COLORS.gold, () => {
            const save = SaveManager.instance.data;
            if (!Object.keys(SHOP_SET).some(id => save.furniturePos[id])) {
                spawnFloatText(this.fxLayer, '当前已是推荐布局', 0, 160, COLORS.textDark, 26);
                return;
            }
            const panel = this.createModalFrame('恢复推荐布局？', 588, 364);
            createLabel(panel, '仅重置杂货铺里的家具位置', 29, COLORS.textDark, 0, 39, true);
            createLabel(panel, '保留造型、墙纸和地板，可在本次摆设中撤销', 22, COLORS.textMuted, 0, -13, false, 540);
            createCozyButton(panel, '取消', 216, 80, COLORS.warmPanel, () => this.closeModals(), -124, -108);
            createCozyButton(panel, '确认恢复', 216, 80, COLORS.gold, () => {
                this.closeModals();
                if (this.shopEdits.reset(save)) {
                    this.editTarget = null;
                    this.applyShopEdit();
                }
            }, 124, -108);
        }, 194, -38, 26);
        onLayout(tools, m => {
            const edge = this.openingTop - this.shopHeight * this.openingZoom;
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
        this.editHint.string = f ? f.name + '  ·  ' + style!.name + (f.draggable ? '' : '（固定）') : '轻点选中家具，拖动调整位置';
        this.editUndo.opacity = this.shopEdits.canUndo ? 255 : 120;
        this.editStyle.opacity = f ? 255 : 120;
    }

    private setDecorEditMode(on: boolean): void {
        if (on) {
            this.focusZone(this.activeZone, false);
            this.refreshRooms(true);
        }
        this.decorEditMode = on;
        this.editTarget = null;
        this.shopEdits = new ShopEdits();
        const shop = this.activeZone === 'shop';
        this.editTools.active = on && shop;
        this.bottomHud.active = !this.editTools.active;
        this.editTitle.string = shop ? '杂货铺  ·  自由摆设' : '拖动家具移位 · 点家具换造型';
        this.updateEditTools();
        if (this.editBanner) this.editBanner.active = on;
        if (this.row2Group) this.row2Group.active = !on;
        this.syncRugGuide();
        this.renderManorWorld();
    }

    private updateZoneTabVisuals(): void {
        const z = MANOR_ZONES.find(x => x.id === this.activeZone) || MANOR_ZONES[0];
        this.syncRugGuide();
        this.overviewFocus?.setPosition(z.centerX, z.centerY, 0);
        if (this.zoneLocLabel) {
            this.zoneLocLabel.string = `${z.name} ▾`;
        }
    }

    public refreshCurrency(): void {
        const save = SaveManager.instance.data;
        if (this.rugGoal && this.rugGuide) {
            const rug = FURNITURE_LIST.find(f => f.id === 'furn_rug')!;
            const gap = rug.cost - save.fish;
            this.rugGap!.string = gap > 0 ? String(gap) : '';
            this.rugPrefix!.string = gap > 0 ? '再赚' : '';
            this.rugGoal.string = gap > 0 ? '鱼干铺好猫爪地毯' : '鱼干攒够啦！';
            this.rugAction!.string = gap > 0 ? '迎接新朋友云朵！' : '挑块地毯，迎接云朵  ›';
            this.rugAction!.color = gap > 0 ? new Color(87, 46, 25) : new Color(188, 60, 36);
            this.rugGoal.node.setPosition(gap > 0 ? 64 : 0, 20, 0);
        }
        if (this.fishLabel) this.fishLabel.string = `${save.fish}`;
        if (this.gemLabel) this.gemLabel.string = `${save.gems}`;
        if (this.streakLabel) this.streakLabel.string = `${save.winStreak} 连胜`;

        if (this.rankLabel) {
            const p = SaveManager.instance.getProsperityInfo();
            this.rankLabel.string = `Lv.${p.level}`;
        }

        // Unified Activity badge count (Check-In + Daily Challenge + Claimable Tasks + Claimable Chests)
        const actCount =
            (SaveManager.instance.canClaimTodayCheckIn() ? 1 : 0) +
            (!SaveManager.instance.isDailyChallengeDoneToday() ? 1 : 0) +
            SaveManager.instance.getClaimableTaskCount() +
            (SaveManager.instance.getNextClaimableChest() ? 1 : 0);
        if (this.activityBadgeNode) this.activityBadgeNode.active = actCount > 0;

        // Unified Fun Hub badge count (Ready Gacha Spins + Ripe Garden Plots)
        const funCount = Math.floor(save.stars / 3) + SaveManager.instance.getReadyGardenCount();
        if (this.funBadgeNode && this.funBadgeLabel) {
            this.funBadgeNode.active = funCount > 0;
            this.funBadgeLabel.string = `${funCount}`;
        }

        // Subtle dot on Decor button when player can afford a new unlocked furniture piece!
        if (this.decorBadgeNode) {
            const canBuyAny = FURNITURE_LIST.some(
                f => save.ownedFurniture.indexOf(f.id) === -1 && this.isZoneUnlocked(f.zone) && save.fish >= f.cost
            );
            this.decorBadgeNode.active = canBuyAny;
        }

        this.updateZoneTabVisuals();
    }

    private closeModals(): void {
        this.modalLayer.destroyAllChildren();
        this.modalLayer.removeAllChildren();
        this.syncRugGuide();
    }

    private createModalFrame(title: string, w = 656, h = 890, icon?: string): Node {
        this.closeModals();

        const mask = createUINode('ModalMask', this.modalLayer);
        drawRoundedPanel(mask, 720, 1280, 0, new Color(40, 28, 20, 160), null, 0, false);
        mask.on(Node.EventType.TOUCH_START, (e: EventTouch) => { e.propagationStopped = true; });

        const panel = createUINode('ModalPanel', mask);
        drawPaperPanel(panel, w, h, 32);
        if (icon) {
            createSpriteNode(panel, icon, 64, 64, -w / 2 + 53, h / 2 - 50);
        }
        panel.setScale(0.85, 0.85, 1);
        tween(panel).to(0.18, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();

        createLabel(panel, title, 36, COLORS.textDark, 0, h / 2 - 48, true, w - 186);
        createCozyButton(panel, '✕', 56, 56, COLORS.pinkSoft, () => this.closeModals(), w / 2 - 46, h / 2 - 46, 24);
        return panel;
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
        createLabel(
            panel,
            attractCat ? `建好后，${attractCat.name} · ${attractCat.breed} 将入住庄园` : '提升繁华度，逐步解锁新区和宝箱',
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
            this.closeModals();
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
        const cost = fish >= rug.cost ? `消耗 ${rug.cost} 鱼干` : `还差 ${rug.cost - fish} 鱼干`;
        createLabel(button, cost, 24, COLORS.cream, 16, -24, true);
        bindButtonPress(button, () => this.confirmConstruction(rug, selected));
    }

    // ==================== 1B. v7 MINIMALIST HUBS (12-ZONE PICKER, SETTINGS, ACTIVITY, FUN) ====================
    private openZonePickerModal(): void {
        const panel = this.createModalFrame('🗺️ 庄园 12 大区域导览', 654, 880);
        const save = SaveManager.instance.data;

        createLabel(panel, '共 3 层 12 大梦幻区域！点击任意区域立刻运镜前往~', 18, COLORS.textMuted, 0, 356, false, 580);

        // Clean 3 cols x 4 rows grid for all 12 rooms!
        MANOR_ZONES.forEach((z, idx) => {
            const col = idx % 3;
            const row = Math.floor(idx / 3);
            const cx = -196 + col * 196;
            const cy = 248 - row * 142;
            const open = this.isZoneUnlocked(z.id);
            const active = this.activeZone === z.id;

            const card = createUINode(`ZonePick_${z.id}`, panel);
            card.setPosition(cx, cy, 0);
            drawRoundedPanel(
                card,
                184,
                126,
                20,
                active ? new Color(255, 224, 232, 255) : open ? COLORS.warmPanel : new Color(234, 226, 218, 255),
                active ? COLORS.pink : COLORS.outline,
                active ? 4 : 3,
                false
            );
            createLabel(card, `${z.icon} ${z.name}`, 20, COLORS.textDark, 0, 26, true, 168);
            createLabel(
                card,
                open ? '✓ 已开放 · 前往' : `🔒 ${save.ownedFurniture.length}/${z.unlockFurnitureCount} 件`,
                16,
                open ? new Color(64, 148, 92, 255) : new Color(206, 98, 52, 255),
                0,
                -22,
                true,
                168
            );

            card.on(Node.EventType.TOUCH_END, () => {
                AudioManager.instance.playSfx('sfx_btn');
                this.closeModals();
                this.focusZone(z.id, true);
            });
        });

        createCozyButton(panel, '🗺️ 切换 12 大区域全景俯瞰', 440, 66, COLORS.mint, () => {
            this.closeModals();
            this.setMapZoom(this.MIN_ZOOM, true, 0, 0);
        }, 0, -356, 22);
    }

    private openSettingsToolsModal(): void {
        const panel = this.createModalFrame('⚙️ 庄园工具与贴心设置', 610, 680);
        const save = SaveManager.instance.data;

        createCozyButton(
            panel,
            save.asmrPureMode ? '🎧 当前：纯 ASMR 拟音模式（点击开启音乐）' : '🎵 当前：温馨 Lo-fi 音乐已开（点击切纯ASMR）',
            516,
            78,
            save.asmrPureMode ? COLORS.mint : COLORS.warmPanel,
            () => {
                save.asmrPureMode = !save.asmrPureMode;
                SaveManager.instance.save();
                AudioManager.instance.refreshBgm();
                this.openSettingsToolsModal();
            },
            0,
            174,
            20
        );

        createCozyButton(
            panel,
            '📸 一键拍立得打卡模式（隐藏HUD · 保存美照）',
            516,
            78,
            new Color(255, 224, 232, 255),
            () => this.enterPolaroidMode(),
            0,
            66,
            20
        );

        createCozyButton(
            panel,
            '🐟 看广告免费领取【+45 小鱼干】庄园补贴',
            516,
            78,
            COLORS.gold,
            () => {
                this.closeModals();
                this.cbs.onWatchAd('领取【45 小鱼干】庄园补贴', () => {
                    SaveManager.instance.addFish(45);
                    this.refreshCurrency();
                    spawnFloatText(this.fxLayer, '+45 小鱼干到账啦！', 0, 410, COLORS.textDark, 24);
                });
            },
            0,
            -42,
            20
        );

        createCozyButton(
            panel,
            '📖 3 秒看懂猫咪大庄园（玩法指南）',
            516,
            78,
            new Color(198, 228, 252, 255),
            () => this.openHowToPlayModal(),
            0,
            -150,
            20
        );

        createLabel(panel, '小提示：双指捏合或鼠标滚轮可随时自由缩放庄园视角哦~', 17, COLORS.textMuted, 0, -254, false, 530);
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

    private openFunHubModal(tab: 'gacha' | 'garden' = 'gacha'): void {
        if (tab === 'garden') {
            this.openMagicGardenModal(-1);
        } else {
            this.openStarGachaModal();
        }
    }

    private addActivityHubTabs(panel: Node, active: 'checkin' | 'challenge' | 'tasks' | 'chests', y = 354): void {
        const tabs: { id: 'checkin' | 'challenge' | 'tasks' | 'chests'; label: string }[] = [
            { id: 'checkin', label: '📅签到' },
            { id: 'challenge', label: '⭐挑战' },
            { id: 'tasks', label: '📋任务' },
            { id: 'chests', label: '🎁宝箱' },
        ];
        tabs.forEach((t, idx) => {
            const tx = -216 + idx * 144;
            const isAct = t.id === active;
            createCozyButton(
                panel,
                t.label,
                134,
                44,
                isAct ? COLORS.pink : COLORS.warmPanel,
                () => this.openActivityHubModal(t.id),
                tx,
                y,
                18,
                isAct ? COLORS.white : COLORS.textDark
            );
        });
    }

    // ==================== 2. 12-ZONE FURNITURE CATALOG (UNIFIED DECOR STUDIO) ====================
    private openFurnitureModal(zoneTab: ManorZoneId = 'shop'): void {
        const panel = this.createModalFrame('装扮庄园', 664, 1220, 'textures/asmr/build_hammer');
        const save = SaveManager.instance.data;

        // Top 4-mode Decor Studio bar (with clean clearance below ✕ close button!)
        createCozyButton(panel, '家具建造', 140, 64, COLORS.pink, () => {}, -222, 450, 23, COLORS.white);
        createCozyButton(panel, '自由摆设', 140, 64, COLORS.mint, () => {
            this.closeModals();
            if (this.isZoneUnlocked(zoneTab)) this.focusZone(zoneTab, false);
            this.setDecorEditMode(true);
        }, -74, 450, 23);
        createCozyButton(panel, '墙地硬装', 140, 64, COLORS.warmPanel, () => this.openWardrobeThemeModal('finish', 0, zoneTab), 74, 450, 23);
        createCozyButton(panel, '氛围滤镜', 140, 64, COLORS.warmPanel, () => this.openWardrobeThemeModal('themes', 0, zoneTab), 222, 450, 23);

        // Four columns leave room for the lock and the full room name.
        MANOR_ZONES.forEach((z, idx) => {
            const col = idx % 4;
            const row = Math.floor(idx / 4);
            const tx = -231 + col * 154;
            const ty = 338 - row * 112;
            const active = z.id === zoneTab;
            const open = this.isZoneUnlocked(z.id);
            createCozyButton(
                panel,
                open ? z.name : `🔒${z.name}`,
                148,
                64,
                active ? COLORS.gold : COLORS.warmPanel,
                () => this.openFurnitureModal(z.id),
                tx,
                ty,
                20, COLORS.textDark, true
            );
        });

        const zDef = MANOR_ZONES.find(z => z.id === zoneTab)!;
        const zoneOpen = this.isZoneUnlocked(zoneTab);
        const items = FURNITURE_LIST.filter(f => f.zone === zoneTab);

        if (!zoneOpen) {
            createLabel(
                panel,
                `🔒 ${zDef.name} · 建造家具 ${save.ownedFurniture.length}/${zDef.unlockFurnitureCount} 件解锁`,
                24,
                new Color(214, 96, 56, 255),
                0,
                56,
                true,
                600
            );
        } else {
            createLabel(panel, `${zDef.name}  ·  每件家具可选 3 种造型`, 24, COLORS.textMuted, 0, 56, false, 600);
        }

        items.forEach((f, idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const cx = col === 0 ? -156 : 156;
            const cy = -56 - row * 202;

            const card = createUINode(`FurnCard_${f.id}`, panel);
            card.setPosition(cx, cy, 0);
            drawRoundedPanel(card, 294, 188, 22, COLORS.warmPanel, COLORS.seam, 2, false);

            const stIdx = save.furnitureStyleIndex[f.id] || 0;
            const curStyle = f.styles[stIdx] || f.styles[0];
            const thumbnailScale = Math.min(138 / f.width, 84 / f.height);
            createSpriteNode(card, curStyle.texture, f.width * thumbnailScale, f.height * thumbnailScale, 0, 34);
            createLabel(card, f.name, 23, COLORS.textDark, 0, -24, true);

            const owned = save.ownedFurniture.indexOf(f.id) !== -1;
            if (owned) {
                createCozyButton(card, `换造型(${curStyle.name})`, 250, 44, COLORS.mint, () => {
                    SaveManager.instance.cycleFurnitureStyle(f.id);
                    AudioManager.instance.playSfx('sfx_hammer');
                    this.focusZone(zoneTab, true);
                    this.renderManorWorld(f.id);
                    this.openFurnitureModal(zoneTab);
                }, 0, -64, 17);
            } else if (!zoneOpen) {
                createCozyButton(card, `未解锁 (${f.cost}🐟)`, 234, 44, new Color(216, 208, 200, 255), () => {
                    spawnFloatText(this.fxLayer, `先在其他区域建造满 ${zDef.unlockFurnitureCount} 件吧~`, 0, 0, COLORS.textDark, 21);
                }, 0, -64, 17);
            } else {
                const canAfford = save.fish >= f.cost;
                createCozyButton(
                    card,
                    `选造型 · ${f.cost} 鱼干`,
                    246,
                    44,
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
        const panel = this.createModalFrame('🌟 扭蛋 & 🌱 魔法花圃', 654, 920);
        const save = SaveManager.instance.data;

        createCozyButton(panel, '🌟 星愿扭蛋机', 260, 48, COLORS.warmPanel, () => this.openStarGachaModal(), -142, 372, 19);
        createCozyButton(panel, '🌱 魔法花圃', 260, 48, COLORS.pink, () => {}, 142, 372, 19, COLORS.white);

        createLabel(panel, '每通关 1 个营业关卡，所有花盆成长 +1！成熟收获丰厚鱼干与稀有道具~', 18, COLORS.textMuted, 0, 318, false, 600);

        // 4 Garden Plots in 2x2 grid
        save.gardenPlots.forEach((plot, idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const cx = col === 0 ? -152 : 152;
            const cy = 196 - row * 224;

            const card = createUINode(`Plot_${idx}`, panel);
            card.setPosition(cx, cy, 0);
            const isSel = selectedPlot === idx;
            drawRoundedPanel(card, 284, 204, 24, isSel ? new Color(230, 248, 232, 255) : COLORS.warmPanel, COLORS.outline, isSel ? 4.5 : 3, false);

            if (!plot.cropId) {
                createLabel(card, `花盆 #${idx + 1} · 空闲`, 21, COLORS.textMuted, 0, 40, true);
                createCozyButton(card, '🌱 挑选种子种植', 220, 56, COLORS.mint, () => this.openMagicGardenModal(idx), 0, -34, 20);
            } else {
                const crop = GARDEN_CROPS.find(c => c.id === plot.cropId)!;
                const ready = plot.progress >= crop.levelsToGrow;
                createSpriteNode(card, ready ? crop.texture : 'textures/garden/crop_sprout', 96, 96, 0, 38);
                createLabel(card, crop.name, 21, COLORS.textDark, 0, -24, true);
                if (ready) {
                    const propTxt = crop.rewardProp ? '+道具' : '';
                    createCozyButton(card, `✨ 收获 (+${crop.rewardFish}🐟${propTxt})`, 246, 50, COLORS.pink, () => {
                        const res = SaveManager.instance.harvestPlot(idx);
                        if (res) {
                            AudioManager.instance.playSfx('sfx_harvest');
                            spawnSparkles(this.fxLayer, 0, 0, 18, '#94CE86');
                            this.refreshCurrency();
                            spawnFloatText(this.fxLayer, `🌱 收获【${res.cropName}】+${res.fish}小鱼干！`, 0, 220, COLORS.textDark, 24);
                            this.openMagicGardenModal(-1);
                        }
                    }, 0, -70, 18, COLORS.white);
                } else {
                    createLabel(card, `成长中：${plot.progress}/${crop.levelsToGrow} 关`, 19, new Color(96, 152, 88, 255), 0, -68, true);
                }
            }
        });

        // Bottom Seed Shop drawer
        const seedBox = createUINode('SeedBox', panel);
        seedBox.setPosition(0, -280, 0);
        drawRoundedPanel(seedBox, 600, 218, 24, new Color(255, 252, 240, 255), COLORS.outline, 3, false);
        const targetPlotIdx = selectedPlot >= 0 ? selectedPlot : save.gardenPlots.findIndex(p => p.cropId === null);
        createLabel(
            seedBox,
            targetPlotIdx >= 0 ? `挑选种子种入【花盆 #${targetPlotIdx + 1}】：` : '4 个花盆都种满啦！快去营业闯关催熟它们吧~',
            20,
            COLORS.textDark,
            0,
            78,
            true
        );

        GARDEN_CROPS.forEach((c, idx) => {
            const sx = -216 + idx * 144;
            const item = createUINode(`Seed_${c.id}`, seedBox);
            item.setPosition(sx, -16, 0);
            drawRoundedPanel(item, 134, 148, 18, COLORS.warmPanel, COLORS.outline, 2.5, false);
            createSpriteNode(item, c.texture, 58, 58, 0, 34);
            createLabel(item, `${c.name}\n${c.levelsToGrow}关→${c.rewardFish}🐟`, 14, COLORS.textDark, 0, -14, true);
            createCozyButton(item, `${c.seedCost}🐟种`, 112, 36, save.fish >= c.seedCost && targetPlotIdx >= 0 ? COLORS.gold : new Color(216, 208, 200, 255), () => {
                if (targetPlotIdx < 0) {
                    spawnFloatText(this.fxLayer, '没有空闲花盆啦，先去闯关成熟收获吧！', 0, 0, COLORS.textDark, 21);
                    return;
                }
                if (SaveManager.instance.plantCrop(targetPlotIdx, c.id)) {
                    AudioManager.instance.playSfx('sfx_place');
                    this.refreshCurrency();
                    spawnFloatText(this.fxLayer, `🌱 已种下【${c.name}】，通关 ${c.levelsToGrow} 关即可收获！`, 0, 220, COLORS.textDark, 22);
                    this.openMagicGardenModal(-1);
                } else {
                    spawnFloatText(this.fxLayer, '小鱼干不够买种子喵~', 0, 0, COLORS.textDark, 22);
                }
            }, 0, -50, 15);
        });
    }

    // ==================== 4. NON-FURNITURE: ROOM HARD-FINISHES, CAT WARDROBE & THEMES ====================
    private openWardrobeThemeModal(tab: 'finish' | 'hats' | 'themes', selectedCatIdx = 0, selectedZone: ManorZoneId = this.activeZone): void {
        const panel = this.createModalFrame('🏡 硬装改造 · 衣橱 & 氛围工坊', 656, 940);
        const save = SaveManager.instance.data;

        createCozyButton(panel, '🏠 墙地硬装', 178, 46, tab === 'finish' ? COLORS.pink : COLORS.warmPanel, () => this.openWardrobeThemeModal('finish', selectedCatIdx, selectedZone), -192, 366, 18, tab === 'finish' ? COLORS.white : COLORS.textDark);
        createCozyButton(panel, '👑 猫咪衣橱', 178, 46, tab === 'hats' ? COLORS.pink : COLORS.warmPanel, () => this.openWardrobeThemeModal('hats', selectedCatIdx, selectedZone), 0, 366, 18, tab === 'hats' ? COLORS.white : COLORS.textDark);
        createCozyButton(panel, '🎨 氛围滤镜', 178, 46, tab === 'themes' ? COLORS.pink : COLORS.warmPanel, () => this.openWardrobeThemeModal('themes', selectedCatIdx, selectedZone), 192, 366, 18, tab === 'themes' ? COLORS.white : COLORS.textDark);

        if (tab === 'finish') {
            // 12 Room selector pills in 2 clean rows of 6
            MANOR_ZONES.forEach((z, idx) => {
                const col = idx % 6;
                const row = Math.floor(idx / 6);
                const zx = -255 + col * 102;
                const zy = row === 0 ? 314 : 272;
                const open = this.isZoneUnlocked(z.id);
                const act = selectedZone === z.id;
                createCozyButton(
                    panel,
                    open ? z.name : `🔒${z.name}`,
                    96,
                    36,
                    act ? COLORS.gold : COLORS.warmPanel,
                    () => {
                        if (!open) {
                            spawnFloatText(this.fxLayer, `先建造满 ${z.unlockFurnitureCount} 件家具解锁【${z.name}】~`, 0, 0, COLORS.textDark, 20);
                            return;
                        }
                        this.focusZone(z.id, true);
                        this.openWardrobeThemeModal('finish', selectedCatIdx, z.id);
                    },
                    zx,
                    zy,
                    16, COLORS.textDark, true
            );
            });

            const zDef = MANOR_ZONES.find(z => z.id === selectedZone) || MANOR_ZONES[0];
            const curWall = save.roomWallStyle[selectedZone] || 'default';
            const curFloor = save.roomFloorStyle[selectedZone] || 'default';

            // Section 1: Wallpaper
            createLabel(panel, `🎨 【${zDef.name}】壁纸墙面装修`, 20, COLORS.textDark, 0, 224, true);
            ROOM_WALL_STYLES.forEach((st, idx) => {
                const col = idx % 2;
                const row = Math.floor(idx / 2);
                const cx = col === 0 ? -152 : 152;
                const cy = 144 - row * 114;
                const active = curWall === st.id;
                const owned = SaveManager.instance.ownsRoomFinish(selectedZone, 'wall', st.id);

                const card = createUINode(`Wall_${st.id}`, panel);
                card.setPosition(cx, cy, 0);
                drawRoundedPanel(card, 286, 102, 20, active ? new Color(255, 242, 204, 255) : COLORS.warmPanel, COLORS.outline, active ? 4 : 2.5, false);

                const sw = createUINode('Sw', card);
                sw.setPosition(-96, 0, 0);
                const swCol = new Color();
                Color.fromHEX(swCol, st.id === 'default' ? '#F3E3CF' : st.primaryHex);
                drawRoundedPanel(sw, 58, 58, 16, swCol, COLORS.outline, 2.5, false);
                createLabel(card, st.name, 18, COLORS.textDark, 38, 20, true, 182);

                const btnText = active ? '使用中 ✓' : owned ? '换上壁纸' : `${st.cost}🐟翻新`;
                const btnCol = active ? COLORS.mint : owned ? COLORS.pink : (save.fish >= st.cost ? COLORS.gold : new Color(216, 208, 200, 255));
                createCozyButton(card, btnText, 146, 36, btnCol, () => {
                    if (SaveManager.instance.buyOrEquipRoomFinish(selectedZone, 'wall', st.id)) {
                        AudioManager.instance.playSfx('sfx_hammer');
                        this.refreshCurrency();
                        this.renderManorWorld();
                        this.focusZone(selectedZone, true);
                        this.openWardrobeThemeModal('finish', selectedCatIdx, selectedZone);
                    } else {
                        spawnFloatText(this.fxLayer, '小鱼干不够翻新壁纸喵~', 0, 0, COLORS.textDark, 21);
                    }
                }, 38, -20, 16, owned && !active ? COLORS.white : COLORS.textDark);
            });

            // Section 2: Floor Material
            createLabel(panel, `🪵 【${zDef.name}】地板材质翻新`, 20, COLORS.textDark, 0, -56, true);
            ROOM_FLOOR_STYLES.forEach((st, idx) => {
                const col = idx % 2;
                const row = Math.floor(idx / 2);
                const cx = col === 0 ? -152 : 152;
                const cy = -136 - row * 114;
                const active = curFloor === st.id;
                const owned = SaveManager.instance.ownsRoomFinish(selectedZone, 'floor', st.id);

                const card = createUINode(`Floor_${st.id}`, panel);
                card.setPosition(cx, cy, 0);
                drawRoundedPanel(card, 286, 102, 20, active ? new Color(255, 242, 204, 255) : COLORS.warmPanel, COLORS.outline, active ? 4 : 2.5, false);

                const sw = createUINode('Sw', card);
                sw.setPosition(-96, 0, 0);
                const swCol = new Color();
                Color.fromHEX(swCol, st.id === 'default' ? '#E4C098' : st.primaryHex);
                drawRoundedPanel(sw, 58, 58, 16, swCol, COLORS.outline, 2.5, false);
                createLabel(card, st.name, 18, COLORS.textDark, 38, 20, true, 182);

                const btnText = active ? '使用中 ✓' : owned ? '铺上地板' : `${st.cost}🐟翻新`;
                const btnCol = active ? COLORS.mint : owned ? COLORS.pink : (save.fish >= st.cost ? COLORS.gold : new Color(216, 208, 200, 255));
                createCozyButton(card, btnText, 146, 36, btnCol, () => {
                    if (SaveManager.instance.buyOrEquipRoomFinish(selectedZone, 'floor', st.id)) {
                        AudioManager.instance.playSfx('sfx_hammer');
                        this.refreshCurrency();
                        this.renderManorWorld();
                        this.focusZone(selectedZone, true);
                        this.openWardrobeThemeModal('finish', selectedCatIdx, selectedZone);
                    } else {
                        spawnFloatText(this.fxLayer, '小鱼干不够翻新地板喵~', 0, 0, COLORS.textDark, 21);
                    }
                }, 38, -20, 16, owned && !active ? COLORS.white : COLORS.textDark);
            });
            return;
        }

        if (tab === 'hats') {
            const unlocked = CATS.filter(c => save.unlockedCats.indexOf(c.id) !== -1);
            const curCat = unlocked[selectedCatIdx % Math.max(1, unlocked.length)] || CATS[0];

            // Preview selected cat wearing its hat
            const catBox = createUINode('CatPreview', panel);
            catBox.setPosition(0, 222, 0);
            drawRoundedPanel(catBox, 586, 170, 24, COLORS.warmPanel, COLORS.outline, 3, false);
            const cSp = createSpriteNode(catBox, curCat.texture, 132, 132, -165, 0);
            const eqHatId = save.catEquippedHat[curCat.id];
            if (eqHatId) {
                const hd = CAT_HATS.find(h => h.id === eqHatId);
                if (hd) fitCatHat(createSpriteNode(cSp, hd.texture, 70, 49), hd.id, curCat.id, 'sit', 132);
            }
            createLabel(catBox, `当前装扮：${curCat.name}（${curCat.breed}）`, 23, COLORS.textDark, 72, 34, true, 340);
            createLabel(catBox, eqHatId ? '✨ 已佩戴头饰 · 离线产速 +20%！' : '挑选一顶可爱头饰给它戴上吧~', 18, COLORS.textMuted, 72, -2, false, 340);
            if (unlocked.length > 1) {
                createCozyButton(catBox, '换下一只猫 ▸', 176, 44, COLORS.mint, () => this.openWardrobeThemeModal('hats', (selectedCatIdx + 1) % unlocked.length), 72, -48, 18);
            }

            // 6 Hats in 2x3 grid
            CAT_HATS.forEach((h, idx) => {
                const col = idx % 2;
                const row = Math.floor(idx / 2);
                const cx = col === 0 ? -152 : 152;
                const cy = 28 - row * 172;

                const card = createUINode(`Hat_${h.id}`, panel);
                card.setPosition(cx, cy, 0);
                drawRoundedPanel(card, 286, 156, 20, COLORS.warmPanel, COLORS.outline, 3, false);
                createSpriteNode(card, h.texture, 92, 64, -76, 12);
                createLabel(card, h.name, 20, COLORS.textDark, 56, 32, true, 160);
                createLabel(card, '产速+20%', 16, COLORS.textMuted, 56, 4, false);

                const owned = save.ownedHats.indexOf(h.id) !== -1;
                const equippedHere = eqHatId === h.id;
                if (equippedHere) {
                    createCozyButton(card, '取下头饰', 142, 42, COLORS.pinkSoft, () => {
                        SaveManager.instance.equipHat(curCat.id, null);
                        this.renderManorWorld();
                        this.openWardrobeThemeModal('hats', selectedCatIdx);
                    }, 56, -42, 17);
                } else if (owned) {
                    createCozyButton(card, '立即佩戴', 142, 42, COLORS.mint, () => {
                        SaveManager.instance.equipHat(curCat.id, h.id);
                        AudioManager.instance.playSfx('sfx_meow');
                        this.renderManorWorld();
                        this.openWardrobeThemeModal('hats', selectedCatIdx);
                    }, 56, -42, 17);
                } else {
                    createCozyButton(card, `${h.cost}🐟购买`, 146, 42, save.fish >= h.cost ? COLORS.gold : new Color(216, 208, 200, 255), () => {
                        if (SaveManager.instance.buyHat(h.id)) {
                            SaveManager.instance.equipHat(curCat.id, h.id);
                            AudioManager.instance.playSfx('sfx_win');
                            this.refreshCurrency();
                            this.renderManorWorld();
                            this.openWardrobeThemeModal('hats', selectedCatIdx);
                        } else {
                            spawnFloatText(this.fxLayer, '小鱼干不够喵~ 去闯关或收花圃赚鱼干吧！', 0, 0, COLORS.textDark, 21);
                        }
                    }, 56, -42, 17);
                }
            });
        } else {
            // Room Atmosphere Themes
            createLabel(panel, '切换全庄园光影氛围，12 大房间与外框同步焕新！', 20, COLORS.textMuted, 0, 286, false);
            ROOM_THEMES.forEach((th, idx) => {
                const cy = 172 - idx * 168;
                const owned = save.ownedThemes.indexOf(th.id) !== -1;
                const active = save.activeThemeId === th.id;

                const row = createUINode(`Theme_${th.id}`, panel);
                row.setPosition(0, cy, 0);
                drawRoundedPanel(row, 592, 146, 24, active ? new Color(255, 242, 208, 255) : COLORS.warmPanel, COLORS.outline, active ? 4 : 3, false);

                // Color swatch preview
                const sw = createUINode('Swatch', row);
                sw.setPosition(-218, 0, 0);
                const swCol = new Color();
                Color.fromHEX(swCol, th.bgHex);
                drawRoundedPanel(sw, 96, 96, 24, swCol, COLORS.outline, 3.5, false);

                createLabel(row, th.name, 24, COLORS.textDark, -22, 24, true, 290);
                createLabel(row, th.desc, 18, COLORS.textMuted, -22, -20, false, 290);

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
                    createCozyButton(row, `${th.cost}🐟解锁`, 144, 56, save.fish >= th.cost ? COLORS.gold : new Color(216, 208, 200, 255), () => {
                        if (SaveManager.instance.buyOrEquipTheme(th.id)) {
                            this.applyActiveRoomTheme();
                            this.refreshCurrency();
                            AudioManager.instance.playSfx('sfx_win');
                            this.openWardrobeThemeModal('themes');
                        } else {
                            spawnFloatText(this.fxLayer, '小鱼干不够喵~', 0, 0, COLORS.textDark, 22);
                        }
                    }, 204, 0, 19);
                }
            });
        }
    }

    // ==================== 4B. STAR GACHA MACHINE (3 STARS / SPIN -> WALL DECORS!) ====================
    private openStarGachaModal(lastResult?: { title: string; desc: string }): void {
        const panel = this.createModalFrame('🌟 扭蛋 & 🌱 魔法花圃', 654, 920);
        const save = SaveManager.instance.data;

        createCozyButton(panel, '🌟 星愿扭蛋机', 260, 48, COLORS.pink, () => {}, -142, 372, 19, COLORS.white);
        createCozyButton(panel, '🌱 魔法花圃', 260, 48, COLORS.warmPanel, () => this.openMagicGardenModal(-1), 142, 372, 19);

        // Top star counter & capsule banner
        const banner = createUINode('GachaBanner', panel);
        banner.setPosition(0, 260, 0);
        drawRoundedPanel(banner, 594, 152, 26, new Color(242, 230, 255, 255), COLORS.outline, 3.5, false);
        createLabel(banner, `⭐ 当前持有闯关星：${save.stars} 颗`, 25, new Color(136, 76, 198, 255), 0, 42, true);
        createLabel(
            banner,
            lastResult ? `${lastResult.title} · ${lastResult.desc}` : '首通每关 +2⭐！集满 3⭐ 即可扭出限定墙面挂饰 / 大鱼干 / 稀有道具~',
            18,
            lastResult ? new Color(216, 92, 46, 255) : COLORS.textMuted,
            0,
            -2,
            true,
            556
        );

        const canSpin = save.stars >= 3;
        createCozyButton(
            banner,
            canSpin ? '🎰 消耗 3⭐ 立刻扭蛋！' : `还差 ${3 - save.stars}⭐ · 去闯关赢星星`,
            360,
            52,
            canSpin ? COLORS.pink : COLORS.gold,
            () => {
                if (!canSpin) {
                    this.closeModals();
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
                    spawnFloatText(this.fxLayer, `🎉 扭出：${res.title}！`, 0, 240, new Color(216, 86, 46, 255), 24);
                    this.openStarGachaModal({ title: res.title, desc: res.desc || '' });
                }
            },
            0,
            -46,
            20,
            canSpin ? COLORS.white : COLORS.textDark
        );

        // 6 Collectible Wall Hanging Decors Gallery (2x3)
        createLabel(panel, `🖼️ 限定庄园墙面挂饰图鉴（已收集 ${save.ownedWallDecor.length} / ${WALL_DECORS.length}）`, 19, COLORS.textDark, 0, 152, true);
        WALL_DECORS.forEach((wd, idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const cx = col === 0 ? -150 : 150;
            const cy = 54 - row * 168;
            const owned = save.ownedWallDecor.indexOf(wd.id) !== -1;

            const card = createUINode(`WD_${wd.id}`, panel);
            card.setPosition(cx, cy, 0);
            drawRoundedPanel(card, 286, 156, 20, owned ? new Color(255, 244, 214, 255) : COLORS.warmPanel, COLORS.outline, owned ? 3.5 : 2.5, false);

            const ico = createSpriteNode(card, wd.texture, 78, 78, -86, 0);
            if (!owned) {
                const sp = ico.getComponent(Sprite);
                if (sp) sp.color = new Color(110, 100, 95, 195);
            }
            createLabel(card, owned ? `${wd.name} ✓` : `${wd.name}`, 19, COLORS.textDark, 48, 34, true, 174);
            createLabel(card, wd.desc, 15, COLORS.textMuted, 48, -14, false, 174);
            createLabel(card, owned ? '已挂在庄园墙面摇曳~' : '扭蛋机概率掉落', 14, owned ? new Color(68, 152, 92, 255) : new Color(188, 118, 72, 255), 48, -54, true, 174);
        });
    }

    // ==================== 4C. v6 SEVEN-DAY CHECK-IN & DAILY SPECIAL CHALLENGE ====================
    private openDailyEventsModal(tab: 'checkin' | 'challenge' = 'checkin'): void {
        const panel = this.createModalFrame('🎁 庄园活动中心', 656, 920);
        const canSign = SaveManager.instance.canClaimTodayCheckIn();
        const challengeDone = SaveManager.instance.isDailyChallengeDoneToday();

        this.addActivityHubTabs(panel, tab, 354);

        if (tab === 'checkin') {
            const nextDay = SaveManager.instance.getNextCheckInDay();
            const claimedCycleCount = SaveManager.instance.data.checkInDaysClaimed % 7;
            createLabel(
                panel,
                canSign
                    ? `✨ 今天可领取【第 ${nextDay} 天】登录福利！连签第 2 天送壁纸、第 7 天送传奇大礼~`
                    : `已领取今日签到！累计已签到 ${SaveManager.instance.data.checkInDaysClaimed} 天，明天继续来领哦~`,
                18,
                COLORS.textMuted,
                0,
                298,
                true,
                596
            );

            // Days 1..6 in 2x3 grid
            SEVEN_DAY_REWARDS.slice(0, 6).forEach((rw, idx) => {
                const col = idx % 2;
                const row = Math.floor(idx / 2);
                const cx = col === 0 ? -152 : 152;
                const cy = 192 - row * 144;
                const isClaimed = canSign ? rw.day < nextDay : (claimedCycleCount === 0 ? true : rw.day <= claimedCycleCount);
                const isToday = canSign && rw.day === nextDay;

                const card = createUINode(`CheckInDay_${rw.day}`, panel);
                card.setPosition(cx, cy, 0);
                drawRoundedPanel(
                    card,
                    286,
                    126,
                    22,
                    isToday ? new Color(255, 240, 196, 255) : isClaimed ? new Color(234, 228, 220, 255) : COLORS.warmPanel,
                    isToday ? COLORS.pink : COLORS.outline,
                    isToday ? 4.5 : 3,
                    false
                );
                createLabel(card, `第 ${rw.day} 天${isToday ? ' · 今日可领' : isClaimed ? ' · 已领 ✓' : ''}`, 20, isToday ? new Color(216, 86, 46, 255) : COLORS.textDark, 0, 32, true);
                createLabel(card, rw.title, 18, COLORS.textDark, 0, -14, true, 260);
            });

            // Day 7 Grand Prize wide banner!
            const d7 = SEVEN_DAY_REWARDS[6];
            const isD7Today = canSign && nextDay === 7;
            const d7Card = createUINode('CheckInDay_7', panel);
            d7Card.setPosition(0, -238, 0);
            drawRoundedPanel(
                d7Card,
                590,
                122,
                24,
                isD7Today ? new Color(255, 232, 174, 255) : new Color(255, 244, 214, 255),
                isD7Today ? COLORS.pink : COLORS.outline,
                isD7Today ? 4.5 : 3.5,
                false
            );
            createLabel(d7Card, `👑 第 7 天 · 终极传奇大礼${isD7Today ? '（今日可领!）' : ''}`, 22, new Color(206, 86, 44, 255), 0, 26, true);
            createLabel(d7Card, d7.title, 20, COLORS.textDark, 0, -20, true, 540);

            createCozyButton(
                panel,
                canSign ? `🎁 立即领取第 ${nextDay} 天福利！` : '今日已签到 ✓ 明天再来',
                440,
                74,
                canSign ? COLORS.pink : new Color(206, 198, 190, 255),
                () => {
                    if (!canSign) return;
                    const got = SaveManager.instance.claimTodayCheckIn();
                    if (got) {
                        AudioManager.instance.playSfx('sfx_win');
                        AudioManager.instance.playSfx('sfx_meow');
                        spawnSparkles(this.fxLayer, 0, 120, 26, '#FFD452');
                        this.refreshCurrency();
                        this.renderManorWorld();
                        spawnFloatText(this.fxLayer, `🎉 签到成功！领取 ${got.title}`, 0, 220, new Color(216, 86, 46, 255), 24);
                        this.openDailyEventsModal('checkin');
                    }
                },
                0,
                -366,
                24,
                canSign ? COLORS.white : COLORS.textDark
            );
            return;
        }

        // Tab 2: Today's Special Rotating Challenge Level!
        const today = getTodayDateKey();
        const dailyLvl = getDailyChallengeLevel(today);
        const modeName = dailyLvl.mode === 'order_rush' ? '🍰 甜品极速出餐特化关' : '📦 货架全盲盒锁柜特化关';

        const hero = createUINode('DailyChallengeHero', panel);
        hero.setPosition(0, 72, 0);
        drawRoundedPanel(hero, 590, 440, 28, new Color(255, 246, 224, 255), COLORS.outline, 4, false);

        createSpriteNode(hero, dailyLvl.mode === 'order_rush' ? 'textures/items/item_matcha_cake' : 'textures/items/mystery_box', 142, 142, 0, 124);
        createLabel(hero, `${dailyLvl.title}`, 26, COLORS.textDark, 0, 12, true, 540);
        createLabel(hero, `📅 日期：${today} · 模式：${modeName}`, 19, COLORS.textMuted, 0, -32, true, 540);

        const descLbl = createLabel(
            hero,
            dailyLvl.mode === 'order_rush'
                ? '今日词条：黄金皇冠急单客人概率翻倍！满足黄金急单额外掉落随机稀有道具 + 15🐟！'
                : '今日词条：全盲盒 + 玻璃锁柜 + 黄金特供齐上阵，开局还可 3 选 1 猫神祝福！',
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
        rewBar.setPosition(0, -172, 0);
        drawRoundedPanel(rewBar, 520, 62, 20, COLORS.cream, COLORS.outline, 3, false);
        createLabel(
            rewBar,
            challengeDone ? '✅ 今日首通大奖已领取（可随时重温练习！）' : '🎁 今日首通大奖：+180🐟 + 3⭐扭蛋星 + 💎10钻石',
            19,
            challengeDone ? new Color(68, 152, 92, 255) : new Color(216, 86, 46, 255),
            0,
            0,
            true,
            496
        );

        createCozyButton(
            panel,
            challengeDone ? '🔁 重温今日限定挑战' : '🚀 立即挑战 · 赢 +180🐟 + 💎10！',
            456,
            82,
            COLORS.pink,
            () => {
                this.closeModals();
                this.cbs.onPlayDailyChallenge();
            },
            0,
            -278,
            24,
            COLORS.white
        );
    }

    // ==================== 4D. v7 MANOR PROSPERITY & 12-ZONE ECONOMY DETAILS MODAL ====================
    private openProsperityModal(): void {
        const panel = this.createModalFrame('🏡 庄园繁华度等级 & 收益加成', 654, 880);
        const p = SaveManager.instance.getProsperityInfo();
        const zonesOpen = SaveManager.instance.getUnlockedZoneCount();
        const multPct = Math.round((SaveManager.instance.getZoneRewardMultiplier() - 1) * 100);
        const offlineCap = SaveManager.instance.getOfflineFishCap();

        const hero = createUINode('ProsHero', panel);
        hero.setPosition(0, 276, 0);
        drawRoundedPanel(hero, 592, 174, 24, new Color(255, 244, 214, 255), COLORS.outline, 3.5, false);
        createLabel(hero, `${p.badgeIcon} Lv.${p.level} · ${p.title}`, 27, COLORS.textDark, 0, 50, true);
        createLabel(hero, `当前繁华度：${p.score} 分${p.level < PROSPERITY_TIERS.length ? `（下一级需 ${p.nextMinScore} 分）` : '（已达传奇满级！）'}`, 20, new Color(206, 92, 48, 255), 0, 6, true);
        createLabel(hero, `已开 ${zonesOpen}/${MANOR_ZONES.length} 区域 · 通关鱼干 +${multPct}% · 离线鱼干上限 ${offlineCap}🐟`, 18, new Color(64, 146, 92, 255), 0, -40, true, 556);

        createLabel(panel, '✨ 建造家具、换壁纸地板、挂墙饰、养猫升好感都能提升繁华度！', 18, COLORS.textMuted, 0, 152, false, 580);

        // Clean 2 cols x 5 rows grid for all 10 Prosperity Tiers!
        PROSPERITY_TIERS.forEach((t, idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const cx = col === 0 ? -150 : 150;
            const cy = 78 - row * 104;
            const reached = p.score >= t.minScore;
            const card = createUINode(`Tier_${t.level}`, panel);
            card.setPosition(cx, cy, 0);
            drawRoundedPanel(card, 286, 88, 18, reached ? new Color(230, 248, 232, 255) : COLORS.warmPanel, COLORS.outline, reached ? 3 : 2, false);
            createLabel(card, `${t.badgeIcon} Lv.${t.level} ${t.title}`, 18, COLORS.textDark, 0, 18, true, 266);
            createLabel(card, reached ? `已达成 (${t.minScore}分) ✓` : `需 ${t.minScore} 繁华度`, 16, reached ? new Color(56, 148, 86, 255) : COLORS.textMuted, 0, -18, true, 266);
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
        createLabel(layer, '📸 COZY CAT TIDY · 庄园打卡拍立得', 24, COLORS.textDark, 0, 548, true);
        createLabel(layer, '可单指拖动或切换全景调整构图，点击下方保存打卡照！', 17, COLORS.textMuted, 0, 496, false);

        // Bottom Polaroid handwritten-style signature stamp!
        createLabel(layer, `${p.badgeIcon} Lv.${p.level} 【${p.title}】 · 繁华度 ${p.score}`, 25, COLORS.textDark, 0, -365, true);
        createLabel(
            layer,
            `🐱 ${save.unlockedCats.length}/${CATS.length} 只猫咪  ·  🛋️ ${save.ownedFurniture.length}/${FURNITURE_LIST.length} 件家具  ·  🔥 ${save.winStreak} 连胜`,
            19,
            COLORS.textMuted,
            0,
            -415,
            true
        );
        createLabel(layer, `📅 ${getTodayDateKey()} · 《猫咪整理屋》我的梦想庄园`, 17, new Color(188, 126, 86, 255), 0, -460, true);

        // Clean control buttons at the bottom of the Polaroid card
        createCozyButton(layer, '🗺️ 全景/近景', 194, 62, COLORS.mint, () => {
            if (this.mapZoom <= 0.48) {
                this.focusZone(this.activeZone, true);
            } else {
                this.setMapZoom(this.MIN_ZOOM, true, 0, 0);
            }
        }, -214, -562, 20);

        createCozyButton(layer, '💾 保存打卡照', 216, 62, COLORS.pink, () => {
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
            spawnFloatText(this.fxLayer, '📸 庄园拍立得打卡照已拍好啦！', 0, 320, COLORS.textDark, 24);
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
        const panel = this.createModalFrame('🎁 庄园活动中心 · 打卡任务', 656, 940);
        const save = SaveManager.instance.data;
        this.addActivityHubTabs(panel, 'tasks', 366);

        DAILY_TASKS.forEach((t, idx) => {
            const cy = 298 - idx * 92;
            const prog = Math.min(t.target, SaveManager.instance.getTaskProgress(t));
            const claimed = save.claimedTasks.indexOf(t.id) !== -1;
            const canClaim = !claimed && prog >= t.target;

            const row = createUINode(`TaskRow_${t.id}`, panel);
            row.setPosition(0, cy, 0);
            drawRoundedPanel(row, 594, 86, 20, claimed ? new Color(235, 228, 218, 255) : COLORS.warmPanel, COLORS.outline, 2.5, false);

            createLabel(row, t.title, 19, COLORS.textDark, -74, 18, true, 415);
            const propTxt = t.rewardProp ? ' + 道具x1' : '';
            createLabel(row, `进度：${prog}/${t.target} · 奖励：+${t.rewardFish}🐟${propTxt}`, 17, COLORS.textMuted, -74, -18, false, 415);

            if (claimed) {
                createCozyButton(row, '已领取', 120, 48, new Color(204, 198, 190, 255), () => {}, 216, 0, 18);
            } else if (canClaim) {
                createCozyButton(row, '领奖', 124, 50, COLORS.pink, () => {
                    const res = SaveManager.instance.claimTask(t.id);
                    if (res) {
                        AudioManager.instance.playSfx('sfx_win');
                        this.refreshCurrency();
                        spawnFloatText(this.fxLayer, `🎉 领取任务奖励 +${res.rewardFish} 小鱼干！`, 0, 220, COLORS.textDark, 24);
                        this.openDailyTasksModal();
                    }
                }, 216, 0, 19, COLORS.white);
            } else {
                createCozyButton(row, `${prog}/${t.target}`, 114, 46, COLORS.cream, () => {}, 216, 0, 18);
            }
        });
    }

    private openMilestoneChestsModal(page = 0): void {
        const panel = this.createModalFrame('🎁 庄园活动中心 · 繁华宝箱', 656, 940);
        const save = SaveManager.instance.data;
        const owned = save.ownedFurniture.length;
        this.addActivityHubTabs(panel, 'chests', 366);

        createLabel(panel, `当前已建造家具：${owned} / ${FURNITURE_LIST.length} 件`, 20, new Color(214, 96, 56, 255), 0, 314, true);

        const slice = MILESTONE_CHESTS.slice(page * 6, (page + 1) * 6);
        slice.forEach((ch, idx) => {
            const cy = 232 - idx * 102;
            const claimed = save.claimedChests.indexOf(ch.id) !== -1;
            const ready = !claimed && owned >= ch.requiredFurniture;

            const row = createUINode(`ChestRow_${ch.id}`, panel);
            row.setPosition(0, cy, 0);
            drawRoundedPanel(row, 594, 92, 20, ready ? new Color(255, 242, 200, 255) : COLORS.warmPanel, COLORS.outline, 3, false);

            createLabel(row, `🎁 ${ch.title}（满 ${ch.requiredFurniture} 件）`, 19, COLORS.textDark, -70, 20, true, 415);
            createLabel(row, `内含：+${ch.rewardFish}🐟 · 魔法打包x${ch.rewardMagnet} · 收纳筐x${ch.rewardExtraSlot}`, 16, COLORS.textMuted, -70, -18, false, 415);

            if (claimed) {
                createCozyButton(row, '已开启', 118, 46, new Color(206, 198, 190, 255), () => {}, 214, 0, 17);
            } else if (ready) {
                createCozyButton(row, '开启宝箱', 124, 50, COLORS.pink, () => {
                    const got = SaveManager.instance.claimMilestoneChest(ch.id);
                    if (got) {
                        AudioManager.instance.playSfx('sfx_win');
                        spawnSparkles(this.fxLayer, 0, 0, 24, '#FFD452');
                        this.refreshCurrency();
                        spawnFloatText(this.fxLayer, `🎁 开启宝箱！+${got.rewardFish}🐟 + 稀有道具！`, 0, 200, COLORS.textDark, 24);
                        this.openMilestoneChestsModal(page);
                    }
                }, 214, 0, 18, COLORS.white);
            } else {
                createCozyButton(row, `${owned}/${ch.requiredFurniture}`, 112, 44, COLORS.cream, () => {}, 214, 0, 17);
            }
        });

        createCozyButton(panel, '前期宝箱 (1~6区)', 250, 52, page === 0 ? COLORS.pink : COLORS.warmPanel, () => this.openMilestoneChestsModal(0), -142, -392, 19, page === 0 ? COLORS.white : COLORS.textDark);
        createCozyButton(panel, '后期宝箱 (7~12区)', 250, 52, page === 1 ? COLORS.pink : COLORS.warmPanel, () => this.openMilestoneChestsModal(1), 142, -392, 19, page === 1 ? COLORS.white : COLORS.textDark);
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

        const panel = this.createModalFrame(story.title, 636, 680);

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
        createLabel(moodPill, line.mood, 19, COLORS.textDark, 0, 0, true);
        createLabel(stage, line.speakerName, 30, COLORS.textDark, 104, -14, true);
        createLabel(stage, `剧情进度：${lineIdx + 1} / ${story.lines.length}`, 18, COLORS.textMuted, 104, -62, true);

        // Story dialogue speech box (proper multi-line wrapping for crisp readability!)
        const dlg = createUINode('DialogueBox', panel);
        dlg.setPosition(0, -104, 0);
        drawRoundedPanel(dlg, 556, 152, 24, new Color(255, 252, 244, 255), COLORS.outline, 3.5, true);
        const dlgLbl = createLabel(dlg, line.text, 23, COLORS.textDark, 0, 2, true);
        dlgLbl.overflow = Label.Overflow.RESIZE_HEIGHT;
        dlgLbl.lineHeight = 35;
        ensureUITransform(dlgLbl.node, 496, 120);

        // Next / Claim button
        const btnText = !isLast
            ? '继续对话 ▸'
            : alreadyViewed
                ? '✨ 重温完成 · 回到庄园'
                : `🎁 收下开业贺礼 (+${story.rewardFish}🐟)`;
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
                        spawnFloatText(this.fxLayer, `🎉 领到开业红包 +${story.rewardFish} 小鱼干！`, 0, 210, new Color(216, 92, 46, 255), 24);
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
        const panel = this.createModalFrame('📖 庄园 12 大区域开业小剧场', 654, 920);
        const save = SaveManager.instance.data;
        createLabel(panel, '每解锁一个新区域即可欣赏猫咪开业小剧场并领专属红包！', 18, COLORS.textMuted, 0, 368, false, 590);

        const slice = ZONE_STORIES.slice(page * 6, (page + 1) * 6);
        slice.forEach((st, idx) => {
            const cy = 278 - idx * 108;
            const zDef = MANOR_ZONES.find(z => z.id === st.zoneId)!;
            const unlocked = this.isZoneUnlocked(st.zoneId);
            const viewed = save.viewedZoneStories.indexOf(st.zoneId) !== -1;

            const row = createUINode(`StoryRow_${st.zoneId}`, panel);
            row.setPosition(0, cy, 0);
            drawRoundedPanel(row, 594, 96, 22, unlocked ? COLORS.warmPanel : new Color(234, 226, 218, 255), COLORS.outline, 3, false);

            const mascot = CATS.find(c => c.id === st.lines[0].speakerCatId) || CATS[0];
            createSpriteNode(row, mascot.texture, 74, 74, -234, 0);
            createLabel(row, st.title, 19, COLORS.textDark, -18, 20, true, 326);
            createLabel(
                row,
                unlocked
                    ? (viewed ? '已解锁 · 可随时重温温馨对话' : `✨ 未读！观看即领 +${st.rewardFish}🐟 贺礼`)
                    : `🔒 建造满 ${zDef.unlockFurnitureCount} 件家具解锁`,
                16,
                unlocked && !viewed ? new Color(216, 92, 46, 255) : COLORS.textMuted,
                -18,
                -18,
                true,
                326
            );

            if (unlocked) {
                createCozyButton(
                    row,
                    viewed ? '重温' : `看剧情+${st.rewardFish}🐟`,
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

        createCozyButton(panel, '1~6 区剧场', 250, 52, page === 0 ? COLORS.pink : COLORS.warmPanel, () => this.openStoryAlbumModal(0), -142, -384, 19, page === 0 ? COLORS.white : COLORS.textDark);
        createCozyButton(panel, '7~12 区剧场', 250, 52, page === 1 ? COLORS.pink : COLORS.warmPanel, () => this.openStoryAlbumModal(1), 142, -384, 19, page === 1 ? COLORS.white : COLORS.textDark);
    }

    private openCatBookModal(page = 0): void {
        const panel = this.createModalFrame(`🐱 猫咪乐园（已入住 ${SaveManager.instance.data.unlockedCats.length}/${CATS.length}）`, 656, 920);
        const save = SaveManager.instance.data;

        const hasUnreadStory = MANOR_ZONES.some(z => this.isZoneUnlocked(z.id) && save.viewedZoneStories.indexOf(z.id) === -1);
        createCozyButton(panel, '📖 图鉴好感', 176, 46, COLORS.pink, () => {}, -192, 354, 18, COLORS.white);
        createCozyButton(panel, '👑 头饰衣橱', 176, 46, COLORS.warmPanel, () => this.openWardrobeThemeModal('hats', 0, this.activeZone), 0, 354, 18);
        createCozyButton(
            panel,
            hasUnreadStory ? '🎬 剧场(领红包!)' : '🎬 开业剧场',
            176,
            46,
            hasUnreadStory ? COLORS.gold : COLORS.warmPanel,
            () => this.openStoryAlbumModal(0),
            192,
            354,
            16
        );

        const perPage = 5;
        const slice = CATS.slice(page * perPage, (page + 1) * perPage);

        slice.forEach((cat, idx) => {
            const unlocked = save.unlockedCats.indexOf(cat.id) !== -1;
            const cy = 252 - idx * 118;

            const row = createUINode(`CatRow_${cat.id}`, panel);
            row.setPosition(0, cy, 0);
            drawRoundedPanel(row, 594, 106, 22, unlocked ? COLORS.warmPanel : new Color(235, 226, 216, 255), COLORS.outline, 3, false);

            const hat = unlocked && CAT_HATS.find(h => h.id === save.catEquippedHat[cat.id]);
            const size = hat ? 82 : 92;
            const avatar = createSpriteNode(row, cat.texture, size, size, -230, hat ? -6 : 0);
            if (hat) fitCatHat(createSpriteNode(avatar, hat.texture, 44, 30), hat.id, cat.id, 'sit', size);
            if (!unlocked) {
                const sp = avatar.getComponent(Sprite);
                if (sp) sp.color = new Color(90, 80, 75, 210);
            }

            const affLv = SaveManager.instance.getCatAffectionLevel(cat.id);
            const boostRate = Math.round(cat.fishPerMin * (save.catEquippedHat[cat.id] ? 1.2 : 1) * (1 + (affLv - 1) * 0.15) * 10) / 10;
            const title = unlocked ? `${cat.name} · ❤️Lv.${affLv} (+${boostRate}🐟/分)` : `？？？ · 未解锁猫咪`;
            createLabel(row, title, 21, COLORS.textDark, 56, 24, true, 420);
            createLabel(row, unlocked ? cat.diary : `解锁：${cat.unlockDesc}`, 18, COLORS.textMuted, 56, -18, false, 420);
        });

        [0, 1, 2, 3].forEach(pIdx => {
            const bx = -222 + pIdx * 148;
            const labels = ['1~5猫', '6~10猫', '11~15猫', '16~20猫'];
            createCozyButton(panel, labels[pIdx], 138, 50, page === pIdx ? COLORS.pink : COLORS.warmPanel, () => this.openCatBookModal(pIdx), bx, -380, 18, page === pIdx ? COLORS.white : COLORS.textDark);
        });
    }

    private openLevelSelectModal(page = 0): void {
        const panel = this.createModalFrame('选择关卡', 654, 910, 'textures/a2/ticket');
        const save = SaveManager.instance.data;

        createLabel(panel, '前 60 关可直接体验，61 关起为无限模式', 22, COLORS.textMuted, 0, 358, false, 590);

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

            const tag = isAsmr ? 'ASMR彩蛋' : isPack ? '空间装箱' : isRush ? '甜品出餐' : '货架分拣';
            const labelText = `第${lvl.id}关${isDone ? ' ★' : ''}\n${tag}`;

            const choice = createCozyButton(
                panel,
                labelText,
                176,
                100,
                bgCol,
                () => {
                    this.closeModals();
                    this.cbs.onPlayLevel(lvl.id);
                },
                cx,
                cy,
                21, COLORS.textDark, page < 2
            );
            if (page < 2) {
                const title = choice.getComponentInChildren(Label)!;
                title.string = `${lvl.id}${isDone ? ' ★' : ''}`;
                title.fontSize = 31;
                title.lineHeight = 36;
                ensureUITransform(title.node, 158, 42);
                title.node.setPosition(0, 17, 0);
                createLabel(choice, tag, 24, COLORS.textMuted, 0, -21, false, 156);
            }
        });

        ['1~15关', '16~30关', '31~45关', '46~60关'].forEach((lbl, pIdx) => {
            const bx = -222 + pIdx * 148;
            createCozyButton(panel, lbl, 138, 54, page === pIdx ? COLORS.pink : COLORS.warmPanel, () => this.openLevelSelectModal(pIdx), bx, -384, 19, page === pIdx ? COLORS.white : COLORS.textDark);
        });
    }

    private openHowToPlayModal(): void {
        const panel = this.createModalFrame('📖 3秒看懂猫咪大庄园', 648, 820);

        const cards = [
            {
                icon: 'textures/items/mystery_box',
                title: '1. 策略营业 + 3选1祝福 + 盲盒锁柜',
                desc: '开局挑选猫神祝福！货架新增神秘盲盒、玻璃锁柜、黄金特供与限时猫咪VIP连单，越玩越上头~',
                bg: new Color(255, 240, 210, 255),
            },
            {
                icon: 'textures/furniture/furn_oven_s0',
                title: '2. 12大区域 · 60件3造型家具 + 墙地硬装',
                desc: '3层12大主题房间（含花房/书屋/琴房/画室/影院/观星阁），60件一物一画真3造型家具+自由换壁纸地板！',
                bg: new Color(216, 245, 228, 255),
            },
            {
                icon: 'textures/walldecor/wall_dreamcatcher',
                title: '3. 星愿扭蛋挂饰 + 猫咪心愿与好感',
                desc: '闯关攒星星抽【🌟扭蛋】收集6款墙面挂饰！点击猫咪金色心愿泡泡赚鱼干升好感，还能看猫咪贴贴~',
                bg: new Color(255, 224, 232, 255),
            },
        ];

        cards.forEach((c, idx) => {
            const cy = 204 - idx * 182;
            const row = createUINode(`HelpCard_${idx}`, panel);
            row.setPosition(0, cy, 0);
            drawRoundedPanel(row, 584, 160, 24, c.bg, COLORS.outline, 3.5, false);
            createSpriteNode(row, c.icon, 98, 98, -214, 0);
            createLabel(row, c.title, 22, COLORS.textDark, 48, 42, true, 425);
            createLabel(row, c.desc, 19, new Color(116, 84, 66, 255), 48, -18, true, 425);
        });

        createCozyButton(
            panel,
            `懂啦！立刻去玩第 ${SaveManager.instance.data.currentLevel} 关`,
            430,
            78,
            COLORS.pink,
            () => {
                this.closeModals();
                this.cbs.onPlayLevel(SaveManager.instance.data.currentLevel);
            },
            0,
            -326,
            25,
            COLORS.white
        );
    }
}
