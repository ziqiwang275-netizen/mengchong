import {
    Color,
    Graphics,
    Label,
    Layers,
    Node,
    Sprite,
    tween,
    UIOpacity,
    UITransform,
    Vec3,
} from 'cc';
import { AssetManager } from '../core/AssetManager';
import { AudioManager } from '../core/AudioManager';

export const UI_LAYER = Layers.Enum.UI_2D;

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
    outline: new Color(94, 65, 50, 255),
    cream: new Color(255, 249, 238, 255),
    warmPanel: new Color(255, 243, 224, 255),
    wood: new Color(224, 178, 134, 255),
    woodDark: new Color(188, 138, 94, 255),
    woodSlot: new Color(248, 232, 206, 255),
    pink: new Color(255, 152, 168, 255),
    pinkSoft: new Color(255, 224, 230, 255),
    mint: new Color(138, 212, 184, 255),
    gold: new Color(255, 204, 88, 255),
    textDark: new Color(94, 65, 50, 255),
    textMuted: new Color(152, 118, 98, 255),
    white: new Color(255, 255, 255, 255),
    shadow: new Color(94, 65, 50, 55),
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
    return lbl;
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
    textColor: Color = COLORS.textDark
): Node {
    const btn = createUINode(`Btn_${text}`, parent);
    btn.setPosition(x, y, 0);
    drawRoundedPanel(btn, w, h, Math.min(26, h / 2), fillColor, COLORS.outline, 4, true);

    // Subtle top glossy strip
    const shine = createUINode('Shine', btn);
    const sg = shine.addComponent(Graphics);
    sg.fillColor = new Color(255, 255, 255, 75);
    sg.roundRect(-w / 2 + 12, 4, w - 24, h / 2 - 10, Math.min(16, h / 4));
    sg.fill();

    createLabel(btn, text, fontSize, textColor, 0, 2, true, w - 20);

    btn.on(Node.EventType.TOUCH_START, () => {
        tween(btn).stop();
        tween(btn).to(0.06, { scale: new Vec3(0.93, 0.93, 1) }).start();
    });
    btn.on(Node.EventType.TOUCH_CANCEL, () => {
        tween(btn).to(0.1, { scale: new Vec3(1, 1, 1) }).start();
    });
    btn.on(Node.EventType.TOUCH_END, () => {
        tween(btn)
            .to(0.08, { scale: new Vec3(1.05, 1.05, 1) })
            .to(0.08, { scale: new Vec3(1, 1, 1) })
            .start();
        AudioManager.instance.playSfx('sfx_btn');
        onClick();
    });
    return btn;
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
    const col = new Color();
    Color.fromHEX(col, colorHex);
    for (let i = 0; i < count; i++) {
        const p = createUINode('Sparkle', parent);
        p.setPosition(x, y, 0);
        const g = p.addComponent(Graphics);
        const r = 5 + Math.random() * 6;
        g.fillColor = i % 2 === 0 ? col : COLORS.pink;
        g.circle(0, 0, r);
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
    captionY?: number
): Node {
    const holder = createUINode('GuideHandHolder', parent);

    // Dashed guide trajectory line if dragging
    const isDrag = Math.hypot(toX - fromX, toY - fromY) > 15;
    if (isDrag) {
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
    ring.setPosition(toX, toY, 0);
    const rg = ring.addComponent(Graphics);
    rg.strokeColor = new Color(255, 130, 152, 235);
    rg.lineWidth = 5;
    rg.circle(0, 0, 34);
    rg.stroke();
    tween(ring)
        .repeatForever(
            tween()
                .to(0.55, { scale: new Vec3(1.28, 1.28, 1) })
                .to(0.55, { scale: new Vec3(0.92, 0.92, 1) })
        )
        .start();

    // Cute hand badge
    const hand = createUINode('HandIcon', holder);
    hand.setPosition(fromX, fromY - 26, 0);
    drawRoundedPanel(hand, 68, 68, 30, new Color(255, 250, 236, 245), COLORS.outline, 3.5, true);
    createLabel(hand, '👆', 36, COLORS.textDark, 0, -2, false);

    if (isDrag) {
        tween(hand)
            .repeatForever(
                tween()
                    .set({ position: new Vec3(fromX, fromY - 24, 0), scale: new Vec3(1, 1, 1) })
                    .to(0.18, { scale: new Vec3(0.88, 0.88, 1) })
                    .to(0.75, { position: new Vec3(toX, toY - 24, 0) }, { easing: 'sineInOut' })
                    .to(0.18, { scale: new Vec3(1.06, 1.06, 1) })
                    .delay(0.35)
            )
            .start();
    } else {
        tween(hand)
            .repeatForever(
                tween()
                    .to(0.35, { position: new Vec3(fromX, fromY - 40, 0), scale: new Vec3(0.92, 0.92, 1) })
                    .to(0.35, { position: new Vec3(fromX, fromY - 18, 0), scale: new Vec3(1.04, 1.04, 1) })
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
        drawRoundedPanel(capNode, cw, 50, 22, new Color(255, 244, 188, 248), COLORS.outline, 3, true);
        createLabel(capNode, caption, 20, COLORS.textDark, 0, 0, true, cw - 24);
    }

    return holder;
}
