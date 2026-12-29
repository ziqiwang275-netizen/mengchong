import { tr, isEnglish } from '../core/Language';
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

export function drawButtonFace(btn: Node, w: number, h: number, fill: Color, flat: boolean): void {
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
    '开始营业', '继续营业', '选择关卡', '今日营业祝福', '扭蛋花园',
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

// Decorative art only. Never animate the balance, input target or payout callback.
export function rewardBeat(art: Node, delay = 0.1, quick = false): void {
    const s = art.scale;
    const peak = quick ? 1.055 : 1.09;
    tween(art).delay(delay)
        .to(quick ? 0.09 : 0.14, { scale: new Vec3(s.x * peak, s.y * peak, 1) }, { easing: 'quadOut' })
        .to(quick ? 0.12 : 0.21, { scale: new Vec3(s.x, s.y, 1) }, { easing: 'sineInOut' })
        .start();
}

// Two staggered pairs frame the art, leaving its centre and the copy below clear.
export function rewardShine(parent: Node, x: number, y: number, radius: number, quick = false): void {
    for (const side of [-1, 1]) {
        for (let i = 0; i < (quick ? 1 : 2); i++) {
            const size = Math.min(i ? 26 : 42, radius * (i ? 0.36 : 0.58));
            const px = x + side * radius * (i ? 1.06 : 0.76);
            const py = y + radius * (i ? -0.18 : 0.46);
            const mark = createSpriteNode(parent, i ? 'textures/ui/icon_star' : 'textures/a2/glint', size, size, px, py);
            mark.setScale(0, 0, 1);
            tween(mark).delay((quick ? 0.06 : 0.13) + i * 0.1 + (side > 0 ? 0.045 : 0))
                .to(quick ? 0.1 : 0.16, {
                    scale: Vec3.ONE, position: new Vec3(px + side * size * 0.25, py + size * 0.28, 0),
                }, { easing: 'quadOut' })
                .to(quick ? 0.18 : 0.31, {
                    scale: new Vec3(0, 0, 1), position: new Vec3(px + side * size * 0.48, py + size * 0.76, 0),
                }, { easing: 'quadIn' })
                .call(() => mark.destroy()).start();
        }
    }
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
    lbl.string = tr(text);
    lbl.fontSize = fontSize;
    lbl.lineHeight = Math.round(fontSize * 1.25);
    lbl.color = color;
    lbl.isBold = bold;
    lbl.horizontalAlign = Label.HorizontalAlign.CENTER;
    lbl.verticalAlign = Label.VerticalAlign.CENTER;
    if (maxWidth > 0) {
        lbl.overflow = Label.Overflow.SHRINK;
        if (isEnglish()) lbl.enableWrapText = false;
        ensureUITransform(n, maxWidth, Math.round(fontSize * 1.5));
    }
    if (!isEnglish() && bold && roundTitles.has(text)) applyTitleFont(lbl);
    return lbl;
}

// Share the shop's wooden sign and paper tags. Keep the top of the crate clear on short screens.
export function createLevelHeading(
    parent: Node, title: string, onBack: () => void, right: 'timer' | 'relax' | (() => void)
): { progress: Label; timer: Label | null } {
    const bar = createUINode('TopBar', parent);
    // Preserve the painted board at its native 320:181 ratio. Short screens
    // reveal less of the hanging cord, never less of the playable area.
    const signWidth = 408;
    const signHeight = signWidth * 181 / 320;
    const sign = createSpriteNode(bar, 'textures/shopHome/sign', signWidth, signHeight, -18, 58);
    const face = sign.getComponent(Sprite)!;
    face.type = Sprite.Type.FILLED;
    face.fillType = Sprite.FillType.VERTICAL;
    face.fillStart = 0;

    const split = title.indexOf(' · ');
    const name = (split < 0 ? title : title.slice(split + 3)).replace('ASMR', '').replace('SPA', '');
    const badge = split > 0 ? createSpriteNode(sign, 'textures/shopHome/pill', 138, 46) : null;
    if (badge) createLabel(badge, title.slice(0, split), 25, COLORS.textMuted, 0, 0, true, 114);

    // The flowers take up the left side. Centre both lines on the clear wood.
    const heading = createLabel(sign, name, 31, COLORS.outline, 34, 0, false, 232);
    const progress = createLabel(sign, '', 35, COLORS.textDark, 34, 0, true, 226);
    onLayout(bar, ({ spare }) => {
        const cord = Math.min(86, spare * 0.63);
        const y = 541 + spare * 0.95 - cord;
        bar.setPosition(0, y, 0);
        const top = 640 + spare;
        face.fillRange = Math.min(1, 0.5 + (top - y - sign.position.y) / signHeight);
        const space = Math.min(1, cord / 26);
        badge?.setPosition(12, 16 + 24 * space, 0);
        heading.node.setPosition(34, -25 + 14 * space, 0);
        progress.node.setPosition(34, -69 + 8 * space, 0);
    });

    const back = createUINode('Btn_返回', bar);
    back.setPosition(-282, 0, 0);
    createSpriteNode(back, 'textures/shopHome/pill', 134, 80);
    createLabel(back, '返回', 26, COLORS.textDark, 0, 0, true, 114);
    touchTarget(back, 120, 76);
    bindButtonPress(back, onBack);

    let timer: Label | null = null;
    if (typeof right === 'function') {
        createCozyButton(bar, '提示', 124, 68, COLORS.gold, right, 269, 0, 26);
    } else {
        const tag = createSpriteNode(bar, 'textures/shopHome/pill', 166, 80, 265, 0);
        if (right === 'timer') {
            createSpriteNode(tag, 'textures/walldecor/wall_clock', 36, 36, -46, 1);
            timer = createLabel(tag, '', 33, COLORS.textDark, 20, 0, true, 100);
        } else {
            createLabel(tag, '不限时', 25, COLORS.leafInk);
        }
    }
    return { progress, timer };
}

// Scale the centre of the paper or wood, leaving the painted corners intact.
const hudArt = {
    paper: { name: 'Speech', path: 'textures/shopHome/pill', side: 54, top: 16, bottom: 16 },
    cedar: { name: 'ToolTray', path: 'textures/a5/cedar', side: 48, top: 50, bottom: 40 },
    wheat: { name: 'WorkMat', path: 'textures/a5/wheat', side: 46, top: 52, bottom: 32 },
    shelf: { name: 'Shelf', path: 'textures/a2/cubby', side: 36, top: 22, bottom: 48 },
};

function paintedHudPanel(parent: Node, kind: keyof typeof hudArt, w: number, h: number, x = 0, y = 0, woodScale = 0.5): void {
    const { name, path, side, top, bottom } = hudArt[kind];
    const art = createUINode(name, parent);
    const scale = kind === 'paper' ? h / 93 : kind === 'shelf' ? h / 198 : woodScale;
    ensureUITransform(art, w / scale, h / scale);
    art.setScale(scale, scale, 1);
    art.setPosition(x, y, 0);
    const sprite = art.addComponent(Sprite);
    sprite.sizeMode = Sprite.SizeMode.CUSTOM;
    sprite.type = Sprite.Type.SLICED;
    AssetManager.loadSpriteFrame(path, source => {
        if (!art.isValid || !sprite.isValid) return;
        if (!source) {
            const fallback = createUINode('PaperFallback', art);
            drawPaperPanel(fallback, w / scale, h / scale);
            return;
        }
        const frame = source.clone();
        // Creator 3.8.8 copies the dynamic atlas entry into a clone. Destroying
        // a packable clone can evict the shared texture under the next view.
        // Only the source owns that entry. This slice owns its insets.
        frame.packable = false;
        frame.insetLeft = frame.insetRight = side;
        frame.insetTop = top;
        frame.insetBottom = bottom;
        sprite.spriteFrame = frame;
        art.once(Node.EventType.NODE_DESTROYED, () => frame.destroy());
    });
}

// Outer dimensions include the same ten-unit binding used by the manor dialogs.
export function drawResultFrame(card: Node, height: number, width = 634): void {
    const rim = drawRoundedPanel(card, width, height, 42, COLORS.woodDark, COLORS.outline, 4);
    rim.fillColor = COLORS.wood;
    rim.roundRect(-width / 2 + 2, -height / 2 + 7, width - 4, height - 10, 38);
    rim.fill();
    drawPaperPanel(createUINode('Paper', card), width - 20, height - 20, 32);
}

export function drawWorkMat(parent: Node): void {
    paintedHudPanel(parent, 'wheat', 626, 632, 0, -15);
}

export function drawModalTray(parent: Node, h: number): void {
    paintedHudPanel(parent, 'cedar', 604, h, 0, 0, 0.68);
}

export function drawIngredientShelf(parent: Node, y: number): void {
    paintedHudPanel(parent, 'shelf', 686, 190, 0, y);
}

export function drawToolTray(parent: Node, h: number, slotSpacing = 0): void {
    paintedHudPanel(parent, 'cedar', 690, h);
    if (!slotSpacing) return;
    const dividers = createUINode('Dividers', parent).addComponent(Graphics);
    dividers.fillColor = new Color(169, 103, 49, 72);
    for (const x of [-slotSpacing, 0, slotSpacing]) {
        dividers.roundRect(x - 1, -36, 2, 70, 1);
    }
    dividers.fill();
}

export function createPropCount(parent: Node, x: number, y: number): Label {
    const badge = createUINode('CountBadge', parent);
    badge.setPosition(x, y, 0);
    drawRoundedPanel(badge, 58, 42, 20, new Color(120, 64, 34), COLORS.cream, 3, false);
    return createLabel(badge, '', 26, COLORS.cream, 0, 0, true, 52);
}

export function drawHintPaper(parent: Node, w: number, h: number, x = 0): void {
    paintedHudPanel(parent, 'paper', w, h, x);
}

export function createCatNote(parent: Node, name: string, compact = false): { note: Node; cat: Node } {
    const note = createUINode(name, parent);
    if (!compact) {
        note.setPosition(0, 422, 0);
        pin(note, 0.24);
    }
    drawHintPaper(note, 554, compact ? 90 : 144, 60);

    // Curve the paper toward the cat's face, away from the progress track.
    const tail = createUINode('SpeechTail', note).addComponent(Graphics);
    tail.fillColor = new Color(255, 246, 230);
    tail.strokeColor = new Color(210, 144, 86);
    tail.lineWidth = 2;
    tail.moveTo(-203, 17);
    tail.quadraticCurveTo(-216, 7, -233, 10);
    tail.quadraticCurveTo(-224, -5, -203, -11);
    tail.stroke();
    tail.moveTo(-201, 17);
    tail.quadraticCurveTo(-216, 6, -231, 9);
    tail.quadraticCurveTo(-224, -4, -201, -11);
    tail.fill();
    const cat = createSpriteNode(note, 'textures/shopHome/orangeHi', 118, 124, -277, 0);
    if (compact) {
        cat.setScale(0.68, 0.68, 1);
        cat.setPosition(-264, 0, 0);
    }
    return { note, cat };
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
    // Full-height backgrounds include the wider party awning. Crop without stretching.
    if (w >= 720 && h === 1280 && x === 0 && y === 0) {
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
        // The default art may arrive after a VIP portrait or a later puzzle stage.
        if (sf && n.isValid && sp.isValid && !sp.spriteFrame) {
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
    flat = false,
    hitHeight = h
): Node {
    const btn = createUINode(`Btn_${text}`, parent);
    btn.setPosition(x, y, 0);
    drawButtonFace(btn, w, h, fillColor, flat);
    touchTarget(btn, w, Math.max(h, hitHeight));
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

export function bindButtonPress(btn: Node, onClick: () => void, playClick = true): void {
    const owns = (e: EventTouch) => pressed?.node === btn && pressed.id === e.getID();
    btn.on(Node.EventType.TOUCH_START, (e: EventTouch) => {
        if (pressed?.node.activeInHierarchy && pressed.id !== e.getID()) return;
        cancelButtonPress();
        pressed = { node: btn, id: e.getID() };
        Tween.stopAllByTarget(btn);
        tween(btn).to(0.06, { scale: new Vec3(0.93, 0.93, 1) }).start();
    });
    // Once a finger slides clear, moving back across the same control must not confirm.
    btn.on(Node.EventType.TOUCH_MOVE, (e: EventTouch) => {
        if (!owns(e)) return;
        const point = e.getUILocation();
        const rect = btn.getComponent(UITransform)!;
        const local = rect.convertToNodeSpaceAR(new Vec3(point.x, point.y, 0));
        const slop = gestureDistance(6);
        if (Math.abs(local.x) > rect.width / 2 + slop || Math.abs(local.y) > rect.height / 2 + slop) {
            cancelButtonPress();
        }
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
        if (playClick) AudioManager.instance.playSfx('sfx_btn');
        onClick();
    });
}

export function spawnFloatText(
    parent: Node,
    text: string,
    x: number,
    y: number,
    color: Color = COLORS.textDark,
    fontSize = 26,
    detail = ''
): void {
    const n = createUINode('FloatText', parent);
    fontSize = Math.max(24, fontSize);
    const op = n.addComponent(UIOpacity);
    op.opacity = 255;

    // Accurately measure mixed CJK + ASCII text width so pill never clips
    const widthOf = (line: string, size: number) => {
        let width = 0;
        for (let i = 0; i < line.length; i++) width += size * (line.charCodeAt(i) > 255 ? 1.06 : 0.62);
        return width;
    };
    const estW = Math.max(widthOf(tr(text), fontSize), widthOf(tr(detail), 23));
    const pillW = Math.min(640, Math.max(150, Math.ceil(estW) + 56));
    const limit = Math.min(160, 348 - pillW * 0.53);
    const clampedX = Math.max(-limit, Math.min(limit, x));
    n.setPosition(clampedX, y, 0);
    const pillH = fontSize + (detail ? 60 : 26);
    drawRoundedPanel(n, pillW, pillH, detail ? 26 : pillH * 0.45, new Color(255, 252, 244, 240), COLORS.outline, 3, true);
    createLabel(n, text, fontSize, color, 0, detail ? 17 : 1, true, pillW - 32);
    if (detail) createLabel(n, detail, 23, COLORS.textDark, 0, -17, true, pillW - 32);

    const hold = detail || text.length > 12 ? 1.35 : 0.76;
    n.setScale(0.88, 0.88, 1);
    tween(n)
        .to(0.16, { scale: new Vec3(1.02, 1.02, 1) }, { easing: 'quadOut' })
        .to(hold, { position: new Vec3(clampedX, y + 50, 0), scale: new Vec3(1, 1, 1) })
        .call(() => {
            if (n.isValid) n.destroy();
        })
        .start();
    tween(op).delay(hold - 0.19).to(0.35, { opacity: 0 }).start();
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
    swipeInPlace: boolean | 'strip' | 'circle' | 'scrub' = false,
    trailInset = 0
): Node {
    const holder = createUINode('GuideHandHolder', parent);

    // Dashed guide trajectory line if dragging
    const isDrag = Math.hypot(toX - fromX, toY - fromY) > 15;
    if (isDrag && !swipeInPlace) {
        const lineNode = createUINode('GuideTrail', holder);
        const lg = lineNode.addComponent(Graphics);
        const steps = 8;
        // Keep the starting illustration clear without changing the gesture endpoints.
        const first = Math.ceil(steps * trailInset / Math.hypot(toX - fromX, toY - fromY));
        for (let i = first; i <= steps; i++) {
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

    // The numbered strip already marks the path. Keep the paw on its own row.
    if (swipeInPlace !== 'strip') {
        const ring = createUINode('PulseRing', holder);
        if (swipeInPlace) ring.setPosition((fromX + toX) / 2, (fromY + toY) / 2, 0);
        else ring.setPosition(toX, toY, 0);
        const rg = ring.addComponent(Graphics);
        rg.strokeColor = swipeInPlace ? new Color(255, 184, 61, 215) : new Color(255, 130, 152, 235);
        rg.lineWidth = 5;
        rg.circle(0, 0, swipeInPlace ? 50 : 34);
        rg.stroke();
        const peak = swipeInPlace ? 1.08 : 1.16;
        tween(ring)
            .repeatForever(
                tween()
                    .to(0.55, { scale: new Vec3(peak, peak, 1) })
                    .to(0.65, { scale: Vec3.ONE }, { easing: 'sineInOut' })
                    .delay(1.15)
            )
            .start();
    }

    // For a tap, keep the paw beside the ingredient and clear of its name.
    const hand = createUINode('HandIcon', holder);
    const gap = swipeInPlace === 'scrub' ? 26 : typeof swipeInPlace === 'string' ? 0
        : swipeInPlace ? 76 : isDrag ? 57 : -16;
    const handX = isDrag ? fromX : Math.min(310, fromX + 68);
    hand.setPosition(handX, fromY - gap, 0);
    drawRoundedPanel(hand, 55, 55, 26, COLORS.cream, COLORS.binding, 2.5, true);
    createSpriteNode(hand, 'textures/ui/cat_paw_overlay', 40, 40, 0, 1);

    if (swipeInPlace === 'circle') {
        const loop = tween<Node>();
        const cx = (fromX + toX) / 2, radius = (toX - fromX) / 2;
        for (let i = 1; i <= 16; i++) {
            const angle = Math.PI - i * Math.PI / 8;
            loop.to(0.085, { position: new Vec3(cx + radius * Math.cos(angle), fromY + radius * Math.sin(angle), 0) });
        }
        tween(hand).repeatForever(loop.delay(0.45)).start();
    } else if (swipeInPlace === 'scrub') {
        tween(hand).repeatForever(tween<Node>()
            .to(0.48, { position: new Vec3(toX, toY - gap, 0) }, { easing: 'sineInOut' })
            .to(0.48, { position: new Vec3(handX, fromY - gap, 0) }, { easing: 'sineInOut' })
            .delay(0.62)).start();
    } else if (isDrag) {
        tween(hand)
            .repeatForever(
                tween()
                    .set({ position: new Vec3(handX, fromY - gap, 0), scale: new Vec3(1, 1, 1) })
                    .to(0.18, { scale: new Vec3(0.88, 0.88, 1) })
                    .to(0.75, { position: new Vec3(toX, toY - gap, 0) }, { easing: 'sineInOut' })
                    .to(0.18, { scale: new Vec3(1.06, 1.06, 1) })
                    .delay(0.28)
                    .to(0.16, { scale: new Vec3(0, 0, 1) })
                    .delay(0.8)
            )
            .start();
    } else {
        tween(hand)
            .repeatForever(
                tween()
                    .to(0.35, { position: new Vec3(handX, fromY - gap - 6, 0), scale: new Vec3(0.92, 0.92, 1) })
                    .to(0.4, { position: new Vec3(handX, fromY - gap, 0), scale: Vec3.ONE }, { easing: 'sineOut' })
                    .delay(1.6)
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
