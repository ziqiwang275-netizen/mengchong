import { mobileLayout } from './MobileLayout';
import {
    BlockInputEvents,
    Color,
    resources,
    TTFFont,
    EventTouch,
    Graphics,
    Label,
    Layers,
    Node,
    Sprite,
    Tween,
    tween,
    UIOpacity,
    UITransform,
    Vec3,
} from 'cc';
import { AssetManager } from '../core/AssetManager';
import { AudioManager } from '../core/AudioManager';

export const UI_LAYER = Layers.Enum.UI_2D;

let layout = mobileLayout({ windowWidth: 360, windowHeight: 640 });

// Keep gesture distances in logical screen pixels across safe-area scales.
export function gestureDistance(px: number): number {
    return px * layout.hit / 44;
}

type LayoutHandler = (metrics: typeof layout) => void;
const handlers = new WeakMap<Node, LayoutHandler[]>();

export function onLayout(node: Node, fn: LayoutHandler): void {
    const list = handlers.get(node) || [];
    list.push(fn);
    handlers.set(node, list);
    fn(layout);
}

export function applyLayout(root: Node, metrics: typeof layout): void {
    layout = metrics;
    handlers.get(root)?.forEach(fn => fn(metrics));
    root.children.forEach(child => applyLayout(child, metrics));
}

export function pin(node: Node, weight: number): void {
    const { x, y } = node.position;
    onLayout(node, m => node.setPosition(x, y + weight * m.spare, 0));
}

// Enlarge only the input rectangle. Share gaps with adjacent controls.
const controls = new WeakMap<Node, { w: number; h: number }>();
function fitTarget(node: Node): void {
    const size = controls.get(node);
    if (!size) return;
    let w = Math.max(size.w, layout.hit);
    let h = Math.max(size.h, layout.hit);
    for (const other of node.parent?.children || []) {
        const s = controls.get(other);
        if (!s || other === node) continue;
        const dx = Math.abs(node.position.x - other.position.x);
        const dy = Math.abs(node.position.y - other.position.y);
        if (dx >= (w + Math.max(s.w, layout.hit)) / 2 || dy >= (h + Math.max(s.h, layout.hit)) / 2) continue;
        if (dx >= (size.w + s.w) / 2) w = Math.min(w, dx + (size.w - s.w) / 2);
        else h = Math.min(h, Math.max(size.h, dy + (size.h - s.h) / 2));
    }
    ensureUITransform(node, w, h);
}

export function touchTarget(node: Node, w: number, h: number): void {
    controls.set(node, { w, h });
    onLayout(node, () => fitTarget(node));
    node.parent?.children.forEach(fitTarget);
}

export function createUINode(name: string, parent?: Node): Node {
    const n = new Node(name);
    n.layer = UI_LAYER;
    if (parent) parent.addChild(n);
    return n;
}

export function setLayerRecursive(node: Node, layer: number = UI_LAYER): void {
    node.layer = layer;
    for (const child of node.children) {
        setLayerRecursive(child, layer);
    }
}

export const COLORS = {
    outline: new Color(101, 70, 56, 255),
    cream: new Color(255, 248, 237, 255),
    warmPanel: new Color(255, 243, 224, 255),
    oat: new Color(243, 229, 209),
    binding: new Color(155, 104, 72),
    cranberry: new Color(170, 57, 54),
    leafInk: new Color(36, 107, 75),
    wood: new Color(234, 198, 158, 255),
    woodDark: new Color(188, 138, 94, 255),
    woodSlot: new Color(248, 232, 206, 255),
    pink: new Color(245, 154, 165, 255),
    pinkSoft: new Color(255, 224, 230, 255),
    mint: new Color(143, 201, 172, 255),
    gold: new Color(245, 197, 82, 255),
    textDark: new Color(67, 47, 40, 255),
    textMuted: new Color(124, 88, 70, 255),
    white: new Color(255, 255, 255, 255),
    shadow: new Color(101, 70, 56, 48),
    seam: new Color(185, 149, 118, 160),
};

export function ensureUITransform(node: Node, w: number, h: number): UITransform {
    node.layer = UI_LAYER;
    const tf = node.getComponent(UITransform) || node.addComponent(UITransform);
    tf.setContentSize(w, h);
    return tf;
}

export function drawRoundedPanel(
    node: Node,
    w: number,
    h: number,
    radius: number,
    fillColor: Color,
    strokeColor: Color | null = COLORS.outline,
    strokeWidth = 4,
    withShadow = true
): Graphics {
    ensureUITransform(node, w, h);
    const g = node.getComponent(Graphics) || node.addComponent(Graphics);
    g.clear();
    if (w === 720 && h === 1280 && radius === 0) {
        onLayout(node, m => {
            ensureUITransform(node, m.fullW, m.fullH);
            g.clear();
            g.fillColor = fillColor;
            g.rect(-m.fullW / 2, -m.fullH / 2, m.fullW, m.fullH);
            g.fill();
        });
        return g;
    }
    g.lineJoin = Graphics.LineJoin.ROUND;
    g.lineCap = Graphics.LineCap.ROUND;
    // Clamp radius slightly below half-height to prevent Cocos Graphics arc seam ticks
    const safeR = Math.max(0, Math.min(radius, h * 0.46, w * 0.46));
    if (withShadow) {
        g.fillColor = COLORS.shadow;
        g.roundRect(-w / 2, -h / 2 - 5, w, h, safeR);
        g.fill();
    }
    g.fillColor = fillColor;
    g.roundRect(-w / 2, -h / 2, w, h, safeR);
    g.fill();
    if (strokeColor && strokeWidth > 0) {
        g.strokeColor = strokeColor;
        g.lineWidth = strokeWidth;
        g.roundRect(-w / 2, -h / 2, w, h, safeR);
        g.stroke();
    }
    return g;
}

// A warm paper edge and light from the upper left; no scaling of the content.
export function drawPaperPanel(node: Node, w: number, h: number, radius = 28): Graphics {
    const g = drawRoundedPanel(node, w, h, radius, COLORS.oat, COLORS.binding, 3, true);
    g.fillColor = COLORS.cream;
    g.roundRect(-w / 2 + 2, -h / 2 + 6, w - 5, h - 8, radius - 2);
    g.fill();
    g.strokeColor = new Color(255, 255, 255, 200);
    g.lineWidth = 3;
    g.roundRect(-w / 2 + 5, -h / 2 + 9, w - 11, h - 14, radius - 5);
    g.stroke();
    return g;
}

function drawButtonFace(btn: Node, w: number, h: number, fill: Color, flat: boolean): void {
    const radius = Math.min(flat ? 21 : 28, h * 0.46, w * 0.46);
    // Keep navigation labels flush with their continuous paper rail.
    if (flat && fill === COLORS.cream) {
        drawRoundedPanel(btn, w, h, radius, fill, null, 0, false);
        return;
    }
    const edge = new Color(Math.round(fill.r * 0.48 + 54), Math.round(fill.g * 0.48 + 36),
        Math.round(fill.b * 0.48 + 29), flat ? 158 : 228);
    const g = drawRoundedPanel(btn, w, h, radius, fill, edge, flat ? 2 : 3, !flat);
    const inset = flat ? 2 : 3;
    const depth = Math.min(flat ? 5 : 7, h * 0.10);
    g.fillColor = new Color(114, 59, 34, 42);
    g.roundRect(-w / 2 + inset, -h / 2 + inset, w - 2 * inset, h - 2 * inset, radius - inset);
    g.fill();
    g.fillColor = fill;
    g.roundRect(-w / 2 + inset, -h / 2 + inset + depth, w - 2 * inset, h - 2 * inset - depth, radius - inset);
    g.fill();
    g.strokeColor = new Color(255, 255, 251, flat ? 110 : 154);
    g.lineWidth = 3;
    g.moveTo(-w / 2 + 7, h / 2 - radius);
    g.quadraticCurveTo(-w / 2 + 7, h / 2 - 6, -w / 2 + radius, h / 2 - 6);
    g.lineTo(w / 2 - radius, h / 2 - 6);
    g.stroke();
}

// CozyRound is a subset. Never assign it to arbitrary dialogue or changing counters.
const roundTitles = new Set([
    '开始营业', '继续营业', '选择关卡', '今日营业祝福', '扭蛋花圃',
    '活动', '回家', '庄园导览', '设置', '装扮庄园',
    '装扮工坊', '活动中心', '庄园繁华等级', '开业剧场', '猫咪乐园',
    '玩法指南', '给云朵挑块地毯', '恢复推荐布局？', '使用智能提示？', '欢迎店长回来！',
    '差一点就完成了', '激励广告演示', '庄园全景',
]);
let titleFont: TTFFont | null = null;
let waiting: Label[] | null = [];

function applyTitleFont(label: Label): void {
    if (titleFont) {
        label.font = titleFont;
    } else if (waiting) {
        waiting.push(label);
        if (waiting.length !== 1) return;
        resources.load('CozyRound', TTFFont, (error, font) => {
            if (!error && font) {
                titleFont = font;
                for (const item of waiting!) if (item.isValid) item.font = font;
            }
            waiting = null; // A failed load leaves the original system face in place.
        });
    }
}

export function fadeIn(node: Node, seconds = 0.14): void {
    const opacity = node.getComponent(UIOpacity) || node.addComponent(UIOpacity);
    Tween.stopAllByTarget(opacity);
    opacity.opacity = 0;
    tween(opacity).to(seconds, { opacity: 255 }, { easing: 'quadOut' }).start();
}

export function showPopup(mask: Node, card: Node): void {
    fadeIn(mask);
    card.setScale(0.96, 0.96, 1);
    tween(card).to(0.18, { scale: Vec3.ONE }, { easing: 'quadOut' }).start();
}

// Block repeated actions during the fade. Apply the original decision immediately.
export function retirePopup(mask: Node): void {
    if (!mask.isValid || mask.getChildByName('Closing')) return;
    const shield = createUINode('Closing', mask);
    onLayout(shield, m => ensureUITransform(shield, m.fullW, m.fullH));
    shield.addComponent(BlockInputEvents);
    const opacity = mask.getComponent(UIOpacity) || mask.addComponent(UIOpacity);
    Tween.stopAllByTarget(opacity);
    tween(opacity).to(0.12, { opacity: 0 }).call(() => mask.destroy()).start();
}

export function createLabel(
    parent: Node,
    text: string,
    fontSize: number,
    color: Color = COLORS.textDark,
    x = 0,
    y = 0,
    bold = true,
    maxWidth = 0
): Label {
    const n = createUINode('Label', parent);
    n.setPosition(x, y, 0);
    const lbl = n.addComponent(Label);
    lbl.string = text;
    lbl.fontSize = fontSize;
    lbl.lineHeight = Math.round(fontSize * 1.25);
    lbl.color = color;
    lbl.isBold = bold;
    lbl.horizontalAlign = Label.HorizontalAlign.CENTER;
    lbl.verticalAlign = Label.VerticalAlign.CENTER;
    if (maxWidth > 0) {
        lbl.overflow = Label.Overflow.SHRINK;
        ensureUITransform(n, maxWidth, Math.round(fontSize * 1.5));
    }
    if (bold && roundTitles.has(text)) applyTitleFont(lbl);
    return lbl;
}

// Leave a gutter on both sides even when a long title shrinks to fit.
export function createLevelHeading(panel: Node, title: string): void {
    createLabel(panel, title.replace('ASMR', ''), 36, COLORS.textDark, -20, 18, true, 356);
}

export function createSpriteNode(
    parent: Node,
    texturePath: string,
    w: number,
    h: number,
    x = 0,
    y = 0,
    tintHex?: string
): Node {
    const n = createUINode('Sprite', parent);
    n.setPosition(x, y, 0);
    ensureUITransform(n, w, h);
    if (w === 720 && h === 1280) {
        onLayout(n, m => {
            const zoom = Math.max(m.fullW / w, m.fullH / h);
            n.setScale(zoom, zoom, 1);
        });
    }
    const sp = n.addComponent(Sprite);
    sp.sizeMode = Sprite.SizeMode.CUSTOM;
    if (tintHex) {
        const c = new Color();
        Color.fromHEX(c, tintHex);
        sp.color = c;
    }
    AssetManager.loadSpriteFrame(texturePath, sf => {
        if (sf && n.isValid && sp.isValid) {
            sp.spriteFrame = sf;
        }
    });
    return n;
}

export function createCozyButton(
    parent: Node,
    text: string,
    w: number,
    h: number,
    fillColor: Color,
    onClick: () => void,
    x = 0,
    y = 0,
    fontSize = 26,
    textColor: Color = COLORS.textDark,
    flat = false
): Node {
    const btn = createUINode(`Btn_${text}`, parent);
    btn.setPosition(x, y, 0);
    drawButtonFace(btn, w, h, fillColor, flat);
    touchTarget(btn, w, h);
    // Legacy calls request white lettering on the pastel action buttons.
    const lightFill = fillColor.r * 0.299 + fillColor.g * 0.587 + fillColor.b * 0.114 > 155;
    const ink = lightFill && textColor === COLORS.white ? COLORS.textDark : textColor;
    createLabel(btn, text, Math.max(24, fontSize), ink, 0, flat ? 1 : 2, true, w - 16);

    bindButtonPress(btn, onClick);
    return btn;
}

// Illustrated controls share the standard press, release and audio feedback.
let pressed: { node: Node; id: number } | null = null;

export function cancelButtonPress(): void {
    const btn = pressed?.node;
    pressed = null;
    if (!btn?.isValid) return;
    Tween.stopAllByTarget(btn);
    btn.setScale(1, 1, 1);
}

export function bindButtonPress(btn: Node, onClick: () => void): void {
    const owns = (e: EventTouch) => pressed?.node === btn && pressed.id === e.getID();
    btn.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
        if (pressed?.node.activeInHierarchy && pressed.id !== e.getID()) return;
        cancelButtonPress();
        pressed = { node: btn, id: e.getID() };
        Tween.stopAllByTarget(btn);
        tween(btn).to(0.06, { scale: new Vec3(0.93, 0.93, 1) }).start();
    });
    btn.on(Node.EventType.TOUCH_CANCEL, (e: EventTouch) => {
        if (!owns(e)) return;
        pressed = null;
        Tween.stopAllByTarget(btn);
        tween(btn).to(0.1, { scale: new Vec3(1, 1, 1) }).start();
    });
    btn.on(Node.EventType.TOUCH_END, (e: EventTouch) => {
        if (!owns(e)) return;
        pressed = null;
        if (!btn.activeInHierarchy) return;
        Tween.stopAllByTarget(btn);
        tween(btn)
            .to(0.08, { scale: new Vec3(1.05, 1.05, 1) })
            .to(0.08, { scale: new Vec3(1, 1, 1) })
            .start();
        AudioManager.instance.playSfx('sfx_btn');
        onClick();
    });
}

export function spawnFloatText(
    parent: Node,
    text: string,
    x: number,
    y: number,
    color: Color = COLORS.textDark,
    fontSize = 26
): void {
    const n = createUINode('FloatText', parent);
    const clampedX = Math.max(-160, Math.min(160, x));
    n.setPosition(clampedX, y, 0);
    const op = n.addComponent(UIOpacity);
    op.opacity = 255;

    // Accurately measure mixed CJK + ASCII text width so pill never clips
    let estW = 0;
    for (let i = 0; i < text.length; i++) {
        estW += text.charCodeAt(i) > 255 ? fontSize * 1.06 : fontSize * 0.62;
    }
    const pillW = Math.min(640, Math.max(150, Math.ceil(estW) + 56));
    const pillH = fontSize + 26;
    drawRoundedPanel(n, pillW, pillH, pillH * 0.45, new Color(255, 252, 244, 240), COLORS.outline, 3, true);
    createLabel(n, text, fontSize, color, 0, 1, true, pillW - 32);

    n.setScale(0.65, 0.65, 1);
    tween(n)
        .to(0.16, { scale: new Vec3(1.06, 1.06, 1) }, { easing: 'backOut' })
        .to(0.68, { position: new Vec3(clampedX, y + 76, 0), scale: new Vec3(1, 1, 1) })
        .call(() => {
            if (n.isValid) n.destroy();
        })
        .start();
    tween(op).delay(0.48).to(0.35, { opacity: 0 }).start();
}

export function spawnSparkles(parent: Node, x: number, y: number, count = 10, colorHex = '#FFD452'): void {
    // Limit concurrent decorative nodes per effect layer during chain reactions.
    const live = parent.children.reduce((n, child) => n + (child.name === 'Sparkle' ? 1 : 0), 0);
    count = Math.min(count, 24 - live);
    if (count <= 0) return;
    const col = new Color();
    Color.fromHEX(col, colorHex);
    for (let i = 0; i < count; i++) {
        const p = createUINode('Sparkle', parent);
        p.setPosition(x, y, 0);
        const g = p.addComponent(Graphics);
        const r = 5 + Math.random() * 6;
        g.fillColor = i % 2 === 0 ? col : COLORS.pink;
        if (i % 2 === 0) {
            g.moveTo(0, r * 1.4);
            g.lineTo(r * 0.32, r * 0.32);
            g.lineTo(r, 0);
            g.lineTo(r * 0.32, -r * 0.32);
            g.lineTo(0, -r * 1.4);
            g.lineTo(-r * 0.32, -r * 0.32);
            g.lineTo(-r, 0);
            g.lineTo(-r * 0.32, r * 0.32);
            g.close();
        } else {
            g.circle(0, 0, r * 0.65);
        }
        g.fill();

        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
        const dist = 45 + Math.random() * 65;
        const tx = x + Math.cos(angle) * dist;
        const ty = y + Math.sin(angle) * dist;
        const op = p.addComponent(UIOpacity);

        tween(p)
            .to(0.42, { position: new Vec3(tx, ty, 0), scale: new Vec3(0.2, 0.2, 1) }, { easing: 'quadOut' })
            .call(() => {
                if (p.isValid) p.destroy();
            })
            .start();
        tween(op).to(0.42, { opacity: 0 }).start();
    }
}

/**
 * Creates a clear, friendly animated hand guide pointing or dragging from (x0,y0) to (x1,y1)
 * so first-time players instantly understand how to interact within 1 second.
 */
export function createGuideHand(
    parent: Node,
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    caption = '',
    captionY?: number,
    swipeInPlace = false
): Node {
    const holder = createUINode('GuideHandHolder', parent);

    // Dashed guide trajectory line if dragging
    const isDrag = Math.hypot(toX - fromX, toY - fromY) > 15;
    if (isDrag && !swipeInPlace) {
        const lineNode = createUINode('GuideTrail', holder);
        const lg = lineNode.addComponent(Graphics);
        const steps = 8;
        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            const px = fromX + (toX - fromX) * t;
            const py = fromY + (toY - fromY) * t;
            lg.fillColor = new Color(255, 212, 82, 220);
            lg.circle(px, py, 6);
            lg.fill();
            lg.strokeColor = COLORS.outline;
            lg.lineWidth = 2;
            lg.circle(px, py, 6);
            lg.stroke();
        }
    }

    // Target pulse ring
    const ring = createUINode('PulseRing', holder);
    // A scrub is centred on one label. Keep both the stroke and the paw off its text.
    if (swipeInPlace) ring.setPosition((fromX + toX) / 2, (fromY + toY) / 2, 0);
    else ring.setPosition(toX, toY, 0);
    const rg = ring.addComponent(Graphics);
    rg.strokeColor = new Color(255, 130, 152, 235);
    rg.lineWidth = 5;
    rg.circle(0, 0, swipeInPlace ? 41 : 34);
    rg.stroke();
    tween(ring)
        .repeatForever(
            tween()
                .to(0.55, { scale: new Vec3(1.28, 1.28, 1) })
                .to(0.55, { scale: new Vec3(0.92, 0.92, 1) })
        )
        .start();

    // Put the paw below the pulse so the object at its centre stays visible.
    const hand = createUINode('HandIcon', holder);
    const gap = swipeInPlace ? 76 : isDrag ? 57 : 12;
    const handX = isDrag ? fromX : Math.min(310, fromX + 60);
    hand.setPosition(handX, fromY - gap, 0);
    drawRoundedPanel(hand, 55, 55, 26, COLORS.cream, COLORS.binding, 2.5, true);
    createSpriteNode(hand, 'textures/ui/cat_paw_overlay', 40, 40, 0, 1);

    if (isDrag) {
        tween(hand)
            .repeatForever(
                tween()
                    .set({ position: new Vec3(handX, fromY - gap, 0), scale: new Vec3(1, 1, 1) })
                    .to(0.18, { scale: new Vec3(0.88, 0.88, 1) })
                    .to(0.75, { position: new Vec3(toX, toY - gap, 0) }, { easing: 'sineInOut' })
                    .to(0.18, { scale: new Vec3(1.06, 1.06, 1) })
                    .delay(0.35)
            )
            .start();
    } else {
        tween(hand)
            .repeatForever(
                tween()
                    .to(0.35, { position: new Vec3(handX, fromY - gap - 6, 0), scale: new Vec3(0.92, 0.92, 1) })
                    .to(0.35, { position: new Vec3(handX, fromY - gap + 5, 0), scale: new Vec3(1.04, 1.04, 1) })
            )
            .start();
    }

    if (caption) {
        const capNode = createUINode('GuideCaption', holder);
        let estW = 0;
        for (let i = 0; i < caption.length; i++) {
            estW += caption.charCodeAt(i) > 255 ? 22 : 12;
        }
        const cw = Math.min(580, Math.max(180, estW + 44));
        const maxCenterX = Math.max(0, 340 - cw / 2);
        const mx = Math.max(-maxCenterX, Math.min(maxCenterX, (fromX + toX) / 2));
        const my = captionY !== undefined ? captionY : Math.max(fromY, toY) + 66;
        capNode.setPosition(mx, my, 0);
        drawRoundedPanel(capNode, cw, 50, 22, COLORS.cream, COLORS.binding, 2.5, true);
        createLabel(capNode, caption, 22, COLORS.textDark, 0, 0, true, cw - 24);
    }

    return holder;
}
