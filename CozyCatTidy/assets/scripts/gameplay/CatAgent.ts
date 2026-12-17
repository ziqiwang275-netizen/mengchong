import { Color, Node, tween, Vec2, Vec3 } from 'cc';
import { CAT_HATS, FURNITURE_LIST, MANOR_ZONES } from '../core/GameConfig';
import { SaveManager } from '../core/SaveManager';
import { CatDef, ManorZoneId } from '../core/Types';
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

interface FurnitureInteractSpec {
    dx: number;
    dy: number;
    mode: InteractMode;
    bubble: string;
}

const INTERACTIVE_FURNITURE: Record<string, FurnitureInteractSpec> = {
    furn_cat_tree: { dx: 0, dy: 72, mode: 'perch', bubble: '✨ 居高临下喵!' },
    furn_ferris_tower: { dx: 0, dy: 66, mode: 'perch', bubble: '🎡 摩天轮最高处!' },
    furn_onsen_pool: { dx: -4, dy: 8, mode: 'soak', bubble: '♨️ 泡温泉好暖~' },
    furn_wooden_tub: { dx: 0, dy: 14, mode: 'soak', bubble: '🍊 桧木柚子浴~' },
    furn_splash_pool: { dx: 0, dy: 8, mode: 'soak', bubble: '💦 玩水好清凉!' },
    furn_swing: { dx: 0, dy: -4, mode: 'swing', bubble: '🌙 吊篮摇呀摇~' },
    furn_sofa: { dx: 0, dy: 12, mode: 'lounge', bubble: '💤 沙发软绵绵~' },
    furn_tatami: { dx: -36, dy: 8, mode: 'lounge', bubble: '🍵 喝口抹茶茶~' },
    furn_carousel_bed: { dx: 0, dy: 4, mode: 'lounge', bubble: '🎠 木马甜梦中~' },
    furn_tent: { dx: 0, dy: -16, mode: 'lounge', bubble: '⛺ 帐篷数星星~' },
    furn_rug: { dx: 0, dy: 8, mode: 'lounge', bubble: '☀️ 软毯晒肚皮~' },
    furn_cafe_rug: { dx: 0, dy: 8, mode: 'lounge', bubble: '🎵 听黑胶打滚~' },
    furn_rainbow_slide: { dx: 0, dy: 10, mode: 'slide', bubble: '🌈 滑滑梯咻——!' },
    // v7.0 Zones 7~12 interactive furniture!
    furn_birdbath: { dx: 0, dy: 12, mode: 'soak', bubble: '💐 花瓣清凉浴~' },
    furn_grand_piano: { dx: -20, dy: 28, mode: 'perch', bubble: '🎹 踩出圆舞曲喵!' },
    furn_velvet_chair: { dx: 0, dy: 12, mode: 'lounge', bubble: '🎵 听古典乐打盹~' },
    furn_cinema_sofa: { dx: 0, dy: 14, mode: 'lounge', bubble: '🍿 电影太好看啦!' },
    furn_star_rug: { dx: 0, dy: 8, mode: 'lounge', bubble: '✨ 星光软毯打滚~' },
    furn_cloud_bed: { dx: 0, dy: 14, mode: 'lounge', bubble: '☁️ 云朵月亮甜梦~' },
    furn_crystal_pool: { dx: 0, dy: 8, mode: 'soak', bubble: '🔮 水晶池许愿喵~' },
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
    private thoughtNode: Node | null = null;
    private wishNode: Node | null = null;

    private state: CatState = 'sit';
    private stateTimer = 0;
    private walkSpeed = 56;
    private walkCycle = 0;
    private facingSign = 1;
    private targetPos = new Vec2();
    private zzzCooldown = 0;
    private footstepCooldown = 0;
    private greetCooldown = 4;
    private wishCooldown = 8 + Math.random() * 14;
    public activeWish: string | null = null;
    public occupiedFurnId: string | null = null;
    private pendingFurnInteract: { id: string; x: number; y: number; spec: FurnitureInteractSpec } | null = null;
    private activeInteractMode: InteractMode | null = null;
    private interactFxCooldown = 0;
    private currentZone: ManorZoneId;

    private fxLayer: Node;
    private getUnlockedZones: () => ManorZoneId[];
    private getOtherCats: () => CatAgent[];
    private onPetCallback: (cat: CatAgent, fulfilledWish: string | null) => void;

    constructor(
        parent: Node,
        fxLayer: Node,
        def: CatDef,
        getUnlockedZones: () => ManorZoneId[],
        getOtherCats: () => CatAgent[],
        onPetCallback: (cat: CatAgent, fulfilledWish: string | null) => void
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

        this.visualNode = createSpriteNode(this.node, def.texture, 120, 120, 0, 0);

        const hatId = SaveManager.instance.data.catEquippedHat[def.id];
        if (hatId) {
            const hatDef = CAT_HATS.find(h => h.id === hatId);
            if (hatDef) {
                createSpriteNode(this.visualNode, hatDef.texture, 72, 50, 0, hatDef.offsetY);
            }
        }

        this.state = 'sit';
        this.stateTimer = 0.6 + Math.random() * 1.4;
        this.targetPos.set(spawnX, spawnY);

        this.node.on(Node.EventType.TOUCH_END, () => {
            const w = this.activeWish;
            if (w) this.clearWish();
            this.onPetCallback(this, w);
        });
    }

    public reactToPet(isWish = false): void {
        this.occupiedFurnId = null;
        this.pendingFurnInteract = null;
        this.activeInteractMode = null;
        this.state = 'happy';
        this.stateTimer = 1.25;
        this.clearThought();
        this.visualNode.angle = 0;
        tween(this.visualNode).stop();
        tween(this.visualNode)
            .to(0.1, { scale: new Vec3(this.facingSign * 1.18, 0.84, 1) })
            .to(0.14, { scale: new Vec3(this.facingSign * 0.96, 1.15, 1), position: new Vec3(0, 22, 0) })
            .to(0.14, { scale: new Vec3(this.facingSign, 1, 1), position: new Vec3(0, 0, 0) }, { easing: 'backOut' })
            .start();
        spawnSparkles(this.fxLayer, this.node.position.x, this.node.position.y + 32, isWish ? 14 : 8, isWish ? '#FFD452' : '#FFA8B8');
    }

    public triggerSocialGreet(partnerX: number): void {
        this.greetCooldown = 14 + Math.random() * 8;
        this.occupiedFurnId = null;
        this.pendingFurnInteract = null;
        this.activeInteractMode = null;
        this.facingSign = partnerX >= this.node.position.x ? 1 : -1;
        this.state = 'happy';
        this.stateTimer = 1.4;
        tween(this.visualNode).stop();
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
                const othersWithWish = this.getOtherCats().filter(c => c.activeWish !== null).length;
                if (othersWithWish < 2) {
                    this.spawnWishBubble();
                }
                this.wishCooldown = 18 + Math.random() * 16;
            }
        }

        if (this.state === 'happy') {
            this.stateTimer -= dt;
            if (this.stateTimer <= 0) this.pickNextDecision();
            return;
        }

        if (this.state === 'interact') {
            this.walkCycle += dt * 2.2;
            const mode = this.activeInteractMode || 'lounge';

            if (mode === 'swing') {
                // Rock smoothly side-to-side on the rattan swing!
                const sway = Math.sin(this.walkCycle * 1.15) * 6.5;
                this.visualNode.angle = sway;
                this.visualNode.setPosition(Math.sin(this.walkCycle * 1.15) * 6, 0, 0);
                this.visualNode.setScale(this.facingSign * 0.92, 0.92, 1);
            } else if (mode === 'soak') {
                // Cozy bob in warm onsen water + gentle rising steam sparkles!
                const bob = Math.sin(this.walkCycle) * 3;
                this.visualNode.angle = 0;
                this.visualNode.setPosition(0, bob - 6, 0);
                this.visualNode.setScale(this.facingSign * 0.94, 0.84, 1);
                this.interactFxCooldown -= dt;
                if (this.interactFxCooldown <= 0) {
                    this.interactFxCooldown = 0.9;
                    spawnSparkles(this.fxLayer, this.node.position.x, this.node.position.y + 28, 2, '#BAE4FC');
                }
            } else if (mode === 'perch') {
                // Sitting proudly perched atop cat tree / Ferris wheel!
                const breathe = Math.sin(this.walkCycle) * 0.03;
                this.visualNode.angle = 0;
                this.visualNode.setPosition(0, 0, 0);
                this.visualNode.setScale(this.facingSign * (0.94 + breathe), 0.94 - breathe, 1);
            } else if (mode === 'slide') {
                // Playful playful slide wiggle & sparkles!
                const slidePhase = Math.sin(this.walkCycle * 1.6);
                this.visualNode.setPosition(slidePhase * 22, -slidePhase * 12, 0);
                this.visualNode.angle = -14;
                this.visualNode.setScale(this.facingSign * 0.92, 0.92, 1);
            } else {
                // Cozy lounge nap on sofa / rug / tatami / carousel bed!
                const breathe = Math.sin(this.walkCycle * 0.8) * 0.035;
                this.visualNode.angle = 0;
                this.visualNode.setPosition(0, -4, 0);
                this.visualNode.setScale(this.facingSign * (1.02 + breathe), 0.86 - breathe, 1);
            }

            this.stateTimer -= dt;
            if (this.stateTimer <= 0) {
                // Hop cleanly back down off furniture before picking next walk!
                this.occupiedFurnId = null;
                this.activeInteractMode = null;
                this.visualNode.angle = 0;
                this.visualNode.setPosition(0, 0, 0);
                this.visualNode.setScale(this.facingSign, 1, 1);
                const zDef = MANOR_ZONES.find(z => z.id === this.currentZone) || MANOR_ZONES[0];
                const safeY = Math.max(zDef.centerY - 345, Math.min(zDef.centerY - 90, this.node.position.y - 36));
                this.node.setPosition(this.node.position.x, safeY, 0);
                this.pickNextDecision();
            }
            return;
        }

        if (this.state === 'walk') {
            const cur = this.node.position;
            const dx = this.targetPos.x - cur.x;
            const dy = this.targetPos.y - cur.y;
            const dist = Math.hypot(dx, dy);

            if (dist <= 6) {
                this.node.setPosition(this.targetPos.x, this.targetPos.y, 0);
                this.visualNode.setPosition(0, 0, 0);
                this.visualNode.angle = 0;
                this.arriveAtDestination();
                return;
            }

            const step = Math.min(dist, this.walkSpeed * dt);
            const nx = cur.x + (dx / dist) * step;
            const ny = cur.y + (dy / dist) * step;
            this.node.setPosition(nx, ny, 0);

            if (Math.abs(dx) > 4) this.facingSign = dx >= 0 ? 1 : -1;

            this.walkCycle += dt * (this.walkSpeed * 0.16);
            const hopY = Math.abs(Math.sin(this.walkCycle)) * 10;
            const tilt = Math.sin(this.walkCycle) * 5.5;
            const stretchY = 1 + Math.abs(Math.sin(this.walkCycle)) * 0.05;
            const squashX = 1 - Math.abs(Math.sin(this.walkCycle)) * 0.03;
            this.visualNode.setPosition(0, hopY, 0);
            this.visualNode.angle = tilt;
            this.visualNode.setScale(this.facingSign * squashX, stretchY, 1);

            this.footstepCooldown -= dt;
            if (this.footstepCooldown <= 0) {
                this.footstepCooldown = 0.55;
                spawnSparkles(this.fxLayer, nx, ny - 44, 1, '#E8D2B8');
            }

            if (this.greetCooldown <= 0) {
                for (const other of this.getOtherCats()) {
                    if (other === this || !other.node.isValid || other.greetCooldown > 0 || other.state === 'nap' || other.state === 'interact') continue;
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
            const breathe = Math.sin(this.walkCycle) * 0.03;
            this.visualNode.setScale(this.facingSign * (1 + breathe), 1 - breathe, 1);
            this.visualNode.setPosition(0, 0, 0);
            this.visualNode.angle = 0;

            this.stateTimer -= dt;
            if (this.stateTimer <= 0) this.pickNextDecision();
            return;
        }

        if (this.state === 'nap') {
            this.walkCycle += dt * 1.5;
            const breathe = Math.sin(this.walkCycle) * 0.035;
            this.visualNode.setScale(this.facingSign * (1.06 + breathe), 0.88 - breathe, 1);
            this.visualNode.setPosition(0, -6, 0);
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

    private spawnWishBubble(): void {
        this.clearWish();
        this.clearThought();
        const text = CAT_WISHES[Math.floor(Math.random() * CAT_WISHES.length)];
        this.activeWish = text;

        const b = createUINode('CatWish', this.node);
        b.setPosition(0, 88, 0);
        const w = Math.max(122, text.length * 16 + 32);
        drawRoundedPanel(b, w, 38, 17, COLORS.gold, COLORS.outline, 2.8, true);
        createLabel(b, text, 16, COLORS.textDark, 0, 1, true);
        tween(b)
            .repeatForever(
                tween()
                    .to(0.55, { position: new Vec3(0, 96, 0), scale: new Vec3(1.05, 1.05, 1) })
                    .to(0.55, { position: new Vec3(0, 86, 0), scale: new Vec3(0.98, 0.98, 1) })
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
        this.occupiedFurnId = null;
        this.pendingFurnInteract = null;
        this.activeInteractMode = null;

        const unlockedZones = this.getUnlockedZones();
        if (unlockedZones.length === 0) return;

        // Only stroll across rooms on the SAME floor level (passing through archways, never floating across windows!)
        const curZoneDef = MANOR_ZONES.find(z => z.id === this.currentZone) || MANOR_ZONES[0];
        const sameFloorUnlocked = unlockedZones.filter(zid => {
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
        const others = this.getOtherCats();

        // 55% chance to hop onto an unoccupied interactive furniture piece in this room!
        const interactableOwned = FURNITURE_LIST.filter(
            f =>
                f.zone === targetZoneId &&
                save.ownedFurniture.indexOf(f.id) !== -1 &&
                !!INTERACTIVE_FURNITURE[f.id] &&
                !others.some(c => c !== this && c.occupiedFurnId === f.id)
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
        b.setPosition(0, 78, 0);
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
