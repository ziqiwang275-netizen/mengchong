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
    tween,
    UIOpacity,
    Vec2,
    Vec3,
} from 'cc';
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
    pin, onLayout, touchTarget,
    createCozyButton,
    createGuideHand,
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
    private activityBadgeLabel: Label | null = null;
    private funBadgeNode: Node | null = null;
    private funBadgeLabel: Label | null = null;
    private decorBadgeNode: Node | null = null;
    private polaroidLayer: Node | null = null;

    private activeZone: ManorZoneId = 'shop';
    private decorEditMode = false;
    private isConstructing = false;
    private editBanner: Node | null = null;
    private row2Group: Node | null = null;
    private homeGuideHand: Node | null = null;
    private rugCrate: Node | null = null;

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

        this.mapViewport = createUINode('MapViewport', this.root);
        onLayout(this.mapViewport, m => ensureUITransform(this.mapViewport, m.fullW, m.fullH));
        const vpMask = this.mapViewport.addComponent(Mask);
        vpMask.type = Mask.Type.GRAPHICS_RECT;

        // Warm pastel canvas backdrop visible cleanly when zoomed out to full manor overview
        const vpBg = createUINode('ViewportBackdrop', this.mapViewport);
        drawRoundedPanel(vpBg, 720, 1280, 0, new Color(246, 232, 212, 255), null, 0, false);

        this.mapWorld = createUINode('MapWorld', this.mapViewport);
        ensureUITransform(this.mapWorld, MANOR_WIDTH, MANOR_HEIGHT);

        // Subtle dark cocoa architectural border around the entire 12-zone manor blueprint
        const borderFrame = createUINode('ManorBorder', this.mapWorld);
        drawRoundedPanel(borderFrame, MANOR_WIDTH + 16, MANOR_HEIGHT + 16, 24, COLORS.wood, COLORS.outline, 8, false);

        createSpriteNode(this.mapWorld, 'textures/shop/bg_manor_v7', MANOR_WIDTH, MANOR_HEIGHT, 0, 0);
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
        onLayout(this.mapViewport, () => this.refreshRooms(true));
        if (this.rugCrate) this.focusPointInWorld(this.rugCrate.position.x, this.rugCrate.position.y + 100);
    }

    public welcomeCat(catId: string, rug?: FurnitureDef): void {
        const agent = this.catAgents.find(a => a.def.id === catId);
        if (!agent) return;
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

    // Use the animated transform, including during pinch, focus and panorama.
    private refreshRooms(force = false): void {
        const { x, y } = this.mapWorld.position;
        const scale = this.mapWorld.scale.x;
        if (!force && x === this.lastMapX && y === this.lastMapY && scale === this.lastScale) return;
        this.lastMapX = x;
        this.lastMapY = y;
        this.lastScale = scale;
        const { width, height } = this.mapViewport.getComponent(UITransform)!;
        const nearby = (cx: number, cy: number) =>
            Math.abs(x + cx * scale) <= width / 2 + 355 * scale &&
            Math.abs(y + cy * scale) <= height / 2 + 455 * scale;
        for (const zone of MANOR_ZONES) {
            const art = ROOM_ART[zone.id];
            if (!art) continue;
            const visible = nearby(zone.centerX, zone.centerY);
            const room = this.rooms.get(zone.id);
            if (room) room.active = visible;
            else if (visible) this.rooms.set(zone.id, createSpriteNode(this.roomLayer, art.texture,
                702, 902, zone.centerX, zone.centerY));
        }
        for (const mist of this.mapMistLayer.children) {
            mist.active = nearby(mist.position.x, mist.position.y);
        }
    }

    public update(dt: number): void {
        this.refreshRooms();
        if (this.modalLayer.children.length > 0) return;
        for (const agent of this.catAgents) {
            agent.update(dt);
        }
        // Depth-sort cats by Y coordinate so lower (closer) cats naturally render in front of higher (further) cats
        this.zSortTimer += dt;
        if (this.zSortTimer >= 0.25 && this.catAgents.length > 1) {
            this.zSortTimer = 0;
            const sorted = [...this.catAgents].sort((a, b) => b.node.position.y - a.node.position.y);
            sorted.forEach((ag, idx) => {
                if (ag.node.isValid) ag.node.setSiblingIndex(idx);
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
        // Vertical clamp: account for top HUD (~240px) & bottom CTA/Nav (~280px) -> visible middle band ~760px centered around y=+20
        const centerOffsetY = 20;
        const maxY = Math.max(0, (scaledH - 760) / 2 + 120 * zoom);
        const cx = Math.max(-maxX, Math.min(maxX, x));
        const cy = scaledH <= 760
            ? centerOffsetY
            : Math.max(centerOffsetY - maxY, Math.min(centerOffsetY + maxY, y));
        return new Vec2(cx, cy);
    }

    public setMapZoom(targetZoom: number, animate = true, focusWorldX?: number, focusWorldY?: number): void {
        const clamped = Math.max(this.MIN_ZOOM, Math.min(this.MAX_ZOOM, targetZoom));
        const oldZoom = this.mapZoom;
        this.mapZoom = clamped;

        let targetX: number;
        let targetY: number;
        if (focusWorldX !== undefined && focusWorldY !== undefined) {
            targetX = -focusWorldX * clamped;
            targetY = -focusWorldY * clamped + 20;
        } else {
            // Preserve current screen center world point while zooming
            const curWorldX = -this.mapWorld.position.x / Math.max(0.01, oldZoom);
            const curWorldY = -(this.mapWorld.position.y - 20) / Math.max(0.01, oldZoom);
            targetX = -curWorldX * clamped;
            targetY = -curWorldY * clamped + 20;
        }
        const pos = this.clampMapPos(targetX, targetY, clamped);

        tween(this.mapWorld).stop();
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
        if (!this.zoomToggleLabel) return;
        this.zoomToggleLabel.string = this.mapZoom <= 0.48 ? '近景' : '全景';
    }

    public focusZone(zoneId: ManorZoneId, animate = true): void {
        this.activeZone = zoneId;
        const z = MANOR_ZONES.find(x => x.id === zoneId);
        if (!z) return;
        // If user clicks a zone tab while in panoramic overview, smoothly zoom back in to 1.0x!
        const nextZoom = this.mapZoom < 0.72 ? 1.0 : this.mapZoom;
        this.mapZoom = nextZoom;
        const target = this.clampMapPos(-z.centerX * nextZoom, -z.centerY * nextZoom + 35, nextZoom);
        tween(this.mapWorld).stop();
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
        tween(this.mapWorld).stop();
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

    private bindMapPan(): void {
        // 1. Touch panning + Mobile 2-finger pinch-to-zoom
        this.mapViewport.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
            if (this.modalLayer.children.length > 0 || this.isConstructing) return;
            this.activeTouches.set(e.getID(), e.getUILocation());
            if (this.activeTouches.size === 2) {
                const pts = Array.from(this.activeTouches.values());
                this.pinchStartDist = Math.max(10, Vec2.distance(pts[0], pts[1]));
                this.pinchStartZoom = this.mapZoom;
                this.isPanning = false;
                this.panMoved = true;
                tween(this.mapWorld).stop();
            } else if (this.activeTouches.size === 1) {
                this.isPanning = true;
                this.panMoved = false;
                tween(this.mapWorld).stop();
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
                const nextZoom = this.pinchStartZoom * (dist / this.pinchStartDist);
                this.panMoved = true;
                this.setMapZoom(nextZoom, false);
                return;
            }
            if (!this.isPanning || this.decorEditMode) return;
            const d = e.getUIDelta();
            if (Math.abs(d.x) > 2 || Math.abs(d.y) > 2) this.panMoved = true;
            const next = this.clampMapPos(this.mapWorld.position.x + d.x, this.mapWorld.position.y + d.y);
            this.mapWorld.setPosition(next.x, next.y, 0);
        });

        const endTouch = (e: EventTouch) => {
            this.activeTouches.delete(e.getID());
            if (this.activeTouches.size < 2) {
                this.pinchStartDist = 0;
            }
            if (this.activeTouches.size === 0) {
                this.isPanning = false;
                const cx = -this.mapWorld.position.x / Math.max(0.1, this.mapZoom);
                const cy = -this.mapWorld.position.y / Math.max(0.1, this.mapZoom);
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
                this.updateZoneTabVisuals();
            }
        };
        this.mapViewport.on(Node.EventType.TOUCH_END, endTouch);
        this.mapViewport.on(Node.EventType.TOUCH_CANCEL, endTouch);

        // 2. Desktop Mouse Wheel smooth zoom!
        this.mapViewport.on(Node.EventType.MOUSE_WHEEL, (e: EventMouse) => {
            if (this.modalLayer.children.length > 0 || this.isConstructing) return;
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

    private createFurnitureNode(f: FurnitureDef, texture: string, pos: { x: number; y: number }): Node {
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
        pop.setPosition(pos.x, pos.y + (f.height * f.scale) / 2 + 40, 0);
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
        this.rugCrate?.destroy();
        this.rugCrate = null;
        this.mapDecorLayer.destroyAllChildren();
        this.mapDecorLayer.removeAllChildren();
        this.mapCatLayer.destroyAllChildren();
        this.mapCatLayer.removeAllChildren();
        this.mapMistLayer.destroyAllChildren();
        this.mapMistLayer.removeAllChildren();
        this.lastMapX = NaN;
        this.renderRoomFinishesAndWallDecors();

        const save = SaveManager.instance.data;

        // 1. Render all 60 furniture pieces sorted cleanly by architectural layer (rugs -> Y-sorted floor -> ceiling lamps)!
        const getSortRank = (f: FurnitureDef): number => {
            if (f.id.includes('rug')) return -10000;
            if (!f.draggable && (f.id.includes('lamp') || f.id.includes('lantern') || f.id === 'furn_bakery_sign' || f.id === 'furn_cinema_screen')) return 10000;
            const p = this.getSafeFurnPos(f);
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

                if (newlyBuiltFurnId === f.id) {
                    node.setScale(0.15, 0.15, 1);
                    tween(node)
                        .to(0.32, { scale: new Vec3(1.14, 1.14, 1) }, { easing: 'backOut' })
                        .to(0.14, { scale: new Vec3(1, 1, 1) })
                        .start();
                    spawnSparkles(this.mapFxLayer, pos.x, pos.y, 20, '#FFD452');
                }

                if (this.decorEditMode) {
                    const tag = createUINode('EditTag', node);
                    tag.setPosition(0, (f.height * f.scale) / 2 + 12, 0);
                    drawRoundedPanel(tag, 128, 34, 14, COLORS.gold, COLORS.outline, 2.5, false);
                    createLabel(tag, f.draggable ? '拖动/点换造型' : '点击换造型', 15, COLORS.textDark, 0, 0, true);

                    let moved = false;
                    node.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
                        moved = false;
                        e.propagationStopped = true;
                    });
                    node.on(Node.EventType.TOUCH_MOVE, (e: EventTouch) => {
                        e.propagationStopped = true;
                        if (!f.draggable) return;
                        moved = true;
                        const delta = e.getUIDelta();
                        const invZ = 1 / Math.max(0.2, this.mapZoom);
                        const z = MANOR_ZONES.find(x => x.id === f.zone)!;
                        const nx = Math.max(z.centerX - 270, Math.min(z.centerX + 270, node.position.x + delta.x * invZ));
                        const ny = Math.max(z.centerY - 340, Math.min(z.centerY + 120, node.position.y + delta.y * invZ));
                        node.setPosition(nx, ny, 0);
                    });
                    node.on(Node.EventType.TOUCH_END, (e: EventTouch) => {
                        e.propagationStopped = true;
                        if (moved) {
                            SaveManager.instance.setFurniturePos(f.id, node.position.x, node.position.y);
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
                } else {
                    // Non-edit mode: interactive bounce + quick-style/finish popover!
                    node.on(Node.EventType.TOUCH_END, () => {
                        if (this.panMoved || this.isConstructing) return;
                        tween(node)
                            .to(0.08, { scale: new Vec3(1.06, 0.94, 1) })
                            .to(0.12, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' })
                            .start();
                        const sfx = f.id === 'furn_onsen_pool' || f.id === 'furn_fountain'
                            ? 'sfx_water'
                            : f.id === 'furn_vinyl'
                                ? 'sfx_match_4'
                                : 'sfx_btn';
                        AudioManager.instance.playSfx(sfx, 0.75);
                        spawnSparkles(this.mapFxLayer, pos.x, pos.y + 18, 6, '#FFD452');
                        this.showFurnitureQuickPopover(f, pos);
                    });
                }
            } else if (zoneOpen && !this.decorEditMode) {
                const guided = f.id === 'furn_rug' && SaveManager.instance.needsFirstRug;
                // Keep the full tap target. Only the first renovation needs a gift box.
                const compact = !guided && !!ROOM_ART[f.zone];
                const crate = compact
                    ? createUINode('BuildMarker', this.mapDecorLayer)
                    : createSpriteNode(guided ? this.mapFxLayer : this.mapDecorLayer, 'textures/shop/furn_placeholder', 116, 94, pos.x, pos.y);
                if (compact) {
                    ensureUITransform(crate, 116, 94);
                    crate.setPosition(pos.x, pos.y, 0);
                }
                const canAfford = save.fish >= f.cost;
                let buildTarget = crate;
                if (guided) {
                    this.rugCrate = crate;
                    createSpriteNode(crate, 'textures/a2/bow', 72, 72, -22, 18);
                    createSpriteNode(crate, 'textures/a2/glint', 46, 46, -66, 9);
                    // Include the price above the box and the pointing fingertip in its tap area.
                    buildTarget = createUINode('RugGuideTarget', crate);
                    ensureUITransform(buildTarget, 150, 154);
                    buildTarget.setPosition(0, 12, 0);
                    createGuideHand(crate, 32, -4, 32, -4, canAfford
                        ? '铺好地毯迎接云朵'
                        : `还差 ${f.cost - save.fish} 鱼干，去闯关`, 128);
                    tween(crate).to(0.28, { scale: new Vec3(1.12, 1.12, 1) })
                        .to(0.24, { scale: new Vec3(1, 1, 1) }, { easing: 'backOut' }).start();
                }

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

                buildTarget.on(Node.EventType.TOUCH_END, () => {
                    if (this.panMoved || this.isConstructing) return;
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

        const unlockedZoneIds = () => MANOR_ZONES.filter(z => this.isZoneUnlocked(z.id)).map(z => z.id);

        for (const cat of CATS) {
            if (save.unlockedCats.indexOf(cat.id) === -1) continue;
            const agent = new CatAgent(
                this.mapCatLayer,
                this.mapFxLayer,
                cat,
                unlockedZoneIds,
                () => this.catAgents,
                (pettedCat: CatAgent, fulfilledWish: string | null) => {
                    if (this.decorEditMode || this.panMoved || this.isConstructing) return;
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
                }
            );
            const oldPos = prevPosMap.get(cat.id);
            if (oldPos) {
                agent.node.setPosition(oldPos.x, oldPos.y, 0);
            }
            this.catAgents.push(agent);
        }
    }

    /**
     * Homescapes-style multi-stage animated construction sequence!
     * Puffy dust clouds + swinging wooden hammer + 3 hammer SFX beats + progress bar -> dramatic pop-in!
     */
    private playConstructionSequence(f: FurnitureDef, unlockedCat?: string, newlyUnlockedZone?: string): void {
        this.isConstructing = true;
        if (this.rugCrate && f.id === 'furn_rug') this.rugCrate.active = false;
        this.focusPointInWorld(f.defaultX, f.defaultY + (f.id === 'furn_rug' ? 100 : 0));

        const pos = this.getSafeFurnPos(f);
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
        const hammer = createSpriteNode(site, 'textures/asmr/build_hammer', 112, 112, 54, 48);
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

        // Construction progress bar above the site
        const pCard = createUINode('BuildBar', site);
        pCard.setPosition(0, 108, 0);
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

    private buildHUD(): void {
        const save = SaveManager.instance.data;

        // === TOP ROW 1 (y = 588): Clean, Airy Resource & Status Strip ===
        const top = createUINode('TopHud', this.hudLayer);
        top.setPosition(0, 586, 0);
        pin(top, 0.95);
        const strip = createUINode('ResourceStrip', top);
        strip.setPosition(-60, 0, 0);
        const rail = drawPaperPanel(strip, 554, 64, 24);
        rail.fillColor = COLORS.seam;
        for (const x of [-124, -4, 122]) rail.rect(x, -12, 2, 24);
        rail.fill();

        const fishPill = createUINode('FishPill', top);
        fishPill.setPosition(-254, 0, 0);
        touchTarget(fishPill, 160, 50);
        createSpriteNode(fishPill, 'textures/ui/icon_fish', 42, 42, -50, 0);
        this.fishLabel = createLabel(fishPill, `${save.fish}`, 27, COLORS.textDark, 19, 0, true, 92);
        fishPill.on(Node.EventType.TOUCH_END, () => {
            AudioManager.instance.playSfx('sfx_btn');
            this.openSettingsToolsModal();
        });

        const gemPill = createUINode('GemPill', top);
        gemPill.setPosition(-114, 0, 0);
        touchTarget(gemPill, 100, 50);
        const gem = createUINode('Gem', gemPill).addComponent(Graphics);
        gem.fillColor = new Color(83, 151, 187);
        gem.moveTo(-47, 4);
        gem.lineTo(-39, 14);
        gem.lineTo(-19, 14);
        gem.lineTo(-11, 4);
        gem.lineTo(-29, -16);
        gem.close();
        gem.fill();
        gem.fillColor = new Color(175, 225, 240);
        gem.moveTo(-44, 4);
        gem.lineTo(-38, 12);
        gem.lineTo(-20, 12);
        gem.lineTo(-14, 4);
        gem.close();
        gem.fill();
        gem.fillColor = new Color(129, 199, 230);
        gem.moveTo(-37, 4);
        gem.lineTo(-21, 4);
        gem.lineTo(-29, -14);
        gem.close();
        gem.fill();
        this.gemLabel = createLabel(gemPill, `${save.gems}`, 26, new Color(41, 86, 124), 16, 0, true, 62);
        gemPill.on(Node.EventType.TOUCH_END, () => {
            AudioManager.instance.playSfx('sfx_btn');
            spawnFloatText(this.fxLayer, '💎 钻石可用于失败保连胜续关！签到/今日挑战免费领~', 0, 410, COLORS.textDark, 20);
        });

        const streakPill = createUINode('StreakPill', top);
        streakPill.setPosition(2, 0, 0);
        touchTarget(streakPill, 112, 50);
        this.streakLabel = createLabel(streakPill, `${save.winStreak} 连胜`, 24, new Color(157, 66, 31, 255), 0, 0, true, 100);
        streakPill.on(Node.EventType.TOUCH_END, () => {
            AudioManager.instance.playSfx('sfx_btn');
            spawnFloatText(this.fxLayer, '🔥 连胜≥2关开局自动瞬清 + 最高+30%鱼干！', 0, 410, COLORS.textDark, 20);
        });

        const rankPill = createUINode('RankPill', top);
        rankPill.setPosition(140, 0, 0);
        touchTarget(rankPill, 144, 50);
        this.rankLabel = createLabel(rankPill, 'Lv.1', 24, COLORS.textDark, 0, 0, true, 130);
        rankPill.on(Node.EventType.TOUCH_END, () => {
            AudioManager.instance.playSfx('sfx_btn');
            this.openProsperityModal();
        });

        createCozyButton(top, '更多', 104, 60, COLORS.cream, () => this.openSettingsToolsModal(), 276, 0, 21, COLORS.textDark, true);

        // === TOP ROW 2 (y = 516): Just 3 Airy Floating Pills (NO wall of buttons, NO side docks!) ===
        this.row2Group = createUINode('Row2Group', this.hudLayer);
        onLayout(this.row2Group, m => this.row2Group!.setPosition(
            0, 70 - Math.max(102, m.hit) + 0.95 * m.spare, 0
        ));

        // Left: Unified Activity Center (7-Day Check-In + Daily Challenge + Tasks + Chests)
        const actBtn = createCozyButton(
            this.row2Group,
            '活动中心',
            152,
            64,
            new Color(255, 230, 186),
            () => this.openActivityHubModal(SaveManager.instance.canClaimTodayCheckIn() ? 'checkin' : 'challenge'),
            -254,
            516,
            24, COLORS.textDark, true
        );
        this.activityBadgeNode = createUINode('ActBadge', actBtn);
        this.activityBadgeNode.setPosition(64, 18, 0);
        drawRoundedPanel(this.activityBadgeNode, 32, 32, 15, COLORS.cranberry, COLORS.white, 2, false);
        this.activityBadgeLabel = createLabel(this.activityBadgeNode, '1', 20, COLORS.white, 0, 0, true);

        // Center: Sleek Room Location Switcher + 1-Tap Panorama Toggle!
        const locBar = createUINode('LocationBar', this.row2Group);
        locBar.setPosition(0, 516, 0);
        drawPaperPanel(locBar, 296, 68, 23);

        const zonePickBtn = createUINode('ZonePickBtn', locBar);
        zonePickBtn.setPosition(-54, 0, 0);
        touchTarget(zonePickBtn, 178, 44);
        this.zoneLocLabel = createLabel(zonePickBtn, '杂货铺 ▾', 24, COLORS.textDark, 0, 0, true, 168);
        zonePickBtn.on(Node.EventType.TOUCH_END, () => {
            AudioManager.instance.playSfx('sfx_btn');
            this.openZonePickerModal();
        });

        const zoomBtn = createCozyButton(locBar, '全景', 98, 52, COLORS.mint, () => {
            if (this.mapZoom <= 0.48) {
                this.focusZone(this.activeZone, true);
            } else {
                this.setMapZoom(this.MIN_ZOOM, true, 0, 0);
            }
        }, 92, 0, 19, COLORS.textDark, true);
        this.zoomToggleLabel = zoomBtn.getComponentInChildren(Label);

        // Right: Unified Garden & Star Gacha Hub
        const funBtn = createCozyButton(
            this.row2Group,
            '扭蛋花圃',
            152,
            64,
            new Color(224, 236, 205),
            () => this.openFunHubModal(SaveManager.instance.getReadyGardenCount() > 0 ? 'garden' : 'gacha'),
            254,
            516,
            24, COLORS.textDark, true
        );
        this.funBadgeNode = createUINode('FunBadge', funBtn);
        this.funBadgeNode.setPosition(64, 18, 0);
        drawRoundedPanel(this.funBadgeNode, 32, 32, 15, COLORS.cranberry, COLORS.white, 2, false);
        this.funBadgeLabel = createLabel(this.funBadgeNode, '1', 20, COLORS.white, 0, 0, true);

        // Edit mode banner (replaces Row 2 cleanly when dragging furniture)
        this.editBanner = createUINode('EditBanner', this.hudLayer);
        onLayout(this.editBanner, m => this.editBanner!.setPosition(
            0, 586 - Math.max(102, m.hit) + 0.95 * m.spare, 0
        ));
        drawRoundedPanel(this.editBanner, 668, 54, 22, COLORS.gold, COLORS.outline, 3.5, true);
        createLabel(this.editBanner, '自由摆设中：拖动家具移位 · 点家具换 3 套造型', 19, COLORS.textDark, -52, 0, true);
        createCozyButton(this.editBanner, '完成', 90, 40, COLORS.cream, () => this.setDecorEditMode(false), 268, 0, 19);
        this.editBanner.active = false;

        // === BOTTOM HERO PLAY CTA (y = -454) ===
        const curLvl = save.currentLevel;
        const lvlCfg = getLevelConfig(curLvl);
        const modeTag = lvlCfg.mode === 'shelf'
            ? '货架分拣'
            : lvlCfg.mode === 'packing'
                ? '空间装箱'
                : lvlCfg.mode === 'order_rush'
                    ? '甜品出餐'
                    : 'ASMR彩蛋';

        const playBtn = createCozyButton(
            this.hudLayer,
            `第 ${curLvl} 关  ·  ${modeTag}`,
            476,
            94,
            COLORS.pink,
            () => this.cbs.onPlayLevel(curLvl),
            0,
            -448,
            32,
            COLORS.textDark
        );
        pin(playBtn, -0.85);
        createSpriteNode(playBtn, 'textures/ui/cat_paw_overlay', 47, 47, -177, 1);
        const arrow = createUINode('PlayArrow', playBtn).addComponent(Graphics);
        arrow.fillColor = new Color(134, 60, 59);
        arrow.moveTo(162, 13);
        arrow.lineTo(181, 0);
        arrow.lineTo(162, -13);
        arrow.close();
        arrow.fill();
        tween(playBtn)
            .repeatForever(
                tween()
                    .to(0.95, { scale: new Vec3(1.03, 1.03, 1) })
                    .to(0.95, { scale: new Vec3(0.98, 0.98, 1) })
            )
            .start();

        if (save.completedLevels.length === 0) {
            this.homeGuideHand = createGuideHand(this.hudLayer, 172, -448, 172, -448, '闯关赚鱼干，装扮庄园', -352);
            pin(this.homeGuideHand, -0.85);
        }

        // === BOTTOM CALM 3-TAB COZY DOCK (y = -564) ===
        const nav = createUINode('BottomNav', this.hudLayer);
        nav.setPosition(0, -564, 0);
        pin(nav, -0.85);
        const dock = drawPaperPanel(nav, 674, 102);
        dock.fillColor = COLORS.seam;
        for (const x of [-107, 107]) dock.rect(x, -18, 2, 36);
        dock.fill();

        const tab = (title: string, icon: string, x: number, open: () => void) => {
            const btn = createCozyButton(nav, title, 202, 64, COLORS.cream, open, x, 0, 26, COLORS.textDark, true);
            btn.getComponentInChildren(Label)!.node.setPosition(21, 0, 0);
            createSpriteNode(btn, icon, 46, 46, -57, 0);
            return btn;
        };
        const decorBtn = tab('装扮庄园', 'textures/asmr/build_hammer', -214, () => this.openFurnitureModal(this.activeZone));
        this.decorBadgeNode = createUINode('DecorDot', decorBtn);
        this.decorBadgeNode.setPosition(86, 24, 0);
        drawRoundedPanel(this.decorBadgeNode, 28, 28, 14, COLORS.cranberry, COLORS.white, 2, false);
        createLabel(this.decorBadgeNode, '!', 20, COLORS.white, 0, 0, true);

        tab('猫咪乐园', 'textures/cats/cat_orange', 0, () => this.openCatBookModal(0));
        tab('选择关卡', 'textures/a2/ticket', 214, () => this.openLevelSelectModal(0));

        this.refreshCurrency();
    }

    private setDecorEditMode(on: boolean): void {
        this.decorEditMode = on;
        if (this.editBanner) this.editBanner.active = on;
        if (this.row2Group) this.row2Group.active = !on;
        if (this.homeGuideHand) this.homeGuideHand.active = !on;
        this.renderManorWorld();
    }

    private updateZoneTabVisuals(): void {
        const z = MANOR_ZONES.find(x => x.id === this.activeZone) || MANOR_ZONES[0];
        if (this.zoneLocLabel) {
            this.zoneLocLabel.string = `${z.name} ▾`;
        }
    }

    public refreshCurrency(): void {
        const save = SaveManager.instance.data;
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
        if (this.activityBadgeNode && this.activityBadgeLabel) {
            this.activityBadgeNode.active = actCount > 0;
            this.activityBadgeLabel.string = `${actCount}`;
        }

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
        if (this.homeGuideHand && !this.decorEditMode) {
            this.homeGuideHand.active = true;
        }
    }

    private createModalFrame(title: string, w = 656, h = 890, icon?: string): Node {
        this.closeModals();
        if (this.homeGuideHand) this.homeGuideHand.active = false;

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
            () => {
                if (!canAfford) {
                    this.closeModals();
                    this.cbs.onPlayLevel(save.currentLevel);
                    return;
                }
                if (this.isConstructing || save.ownedFurniture.indexOf(f.id) !== -1) return;
                const res = SaveManager.instance.buyFurniture(f.id, chosenStyleIdx);
                if (res.ok) {
                    this.closeModals();
                    this.refreshCurrency();
                    this.playConstructionSequence(f, res.unlockedCat, res.newlyUnlockedZone);
                }
            },
            0,
            -232,
            23,
            canAfford ? COLORS.white : COLORS.textDark
        );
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
