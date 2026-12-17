"""
Generate high-resolution cozy cream hand-drawn PNG sprites and realistic ASMR WAV audio
for CozyCatTidy (Cocos Creator 3.8.8).
Uses 4x supersampling (SSAA) for smooth, clean anti-aliased outlines and soft pastel shading.
"""
import math
import os
import random
import struct
import wave
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = r"d:\work\yutou\CozyCatTidy\assets\resources"
OUTLINE = (94, 65, 50, 255)        # Warm dark cocoa outline (never harsh black)
SHADOW_COL = (94, 65, 50, 48)
HIGHLIGHT = (255, 255, 255, 165)

os.makedirs(os.path.join(ROOT, "textures", "items"), exist_ok=True)
os.makedirs(os.path.join(ROOT, "textures", "cats"), exist_ok=True)
os.makedirs(os.path.join(ROOT, "textures", "shop"), exist_ok=True)
os.makedirs(os.path.join(ROOT, "textures", "ui"), exist_ok=True)
os.makedirs(os.path.join(ROOT, "textures", "asmr"), exist_ok=True)
os.makedirs(os.path.join(ROOT, "audio"), exist_ok=True)


def make_canvas(w, h, scale=4):
    img = Image.new("RGBA", (w * scale, h * scale), (0, 0, 0, 0))
    draw = ImageDraw.Draw(img, "RGBA")
    return img, draw, scale


def finish(img, w, h, path):
    out = img.resize((w, h), Image.Resampling.LANCZOS)
    out.save(path, "PNG")


def s(val, scale=4):
    return int(round(val * scale))


def rbox(draw, xy, radius, fill=None, outline=OUTLINE, width=4, scale=4):
    x0, y0, x1, y1 = [s(v, scale) for v in xy]
    draw.rounded_rectangle([x0, y0, x1, y1], radius=s(radius, scale),
                           fill=fill, outline=outline, width=s(width, scale) if outline else 0)


def ell(draw, xy, fill=None, outline=OUTLINE, width=4, scale=4):
    x0, y0, x1, y1 = [s(v, scale) for v in xy]
    draw.ellipse([x0, y0, x1, y1], fill=fill, outline=outline, width=s(width, scale) if outline else 0)


def poly(draw, pts, fill=None, outline=OUTLINE, width=4, scale=4):
    spts = [(s(x, scale), s(y, scale)) for x, y in pts]
    draw.polygon(spts, fill=fill)
    if outline and width > 0:
        draw.line(spts + [spts[0]], fill=outline, width=s(width, scale), joint="curve")


def draw_cat_face_badge(draw, cx, cy, r, fur=(255, 224, 178, 255), scale=4):
    # Tiny cute cat icon stamped onto packaging
    poly(draw, [(cx - r * 0.85, cy - r * 0.2), (cx - r * 0.65, cy - r * 1.15), (cx - r * 0.1, cy - r * 0.75)],
         fill=fur, outline=OUTLINE, width=2.5, scale=scale)
    poly(draw, [(cx + r * 0.85, cy - r * 0.2), (cx + r * 0.65, cy - r * 1.15), (cx + r * 0.1, cy - r * 0.75)],
         fill=fur, outline=OUTLINE, width=2.5, scale=scale)
    ell(draw, (cx - r, cy - r * 0.85, cx + r, cy + r * 0.85), fill=fur, outline=OUTLINE, width=2.5, scale=scale)
    # Eyes
    ell(draw, (cx - r * 0.45, cy - r * 0.15, cx - r * 0.22, cy + r * 0.08), fill=OUTLINE, outline=None, scale=scale)
    ell(draw, (cx + r * 0.22, cy - r * 0.15, cx + r * 0.45, cy + r * 0.08), fill=OUTLINE, outline=None, scale=scale)
    # Blush
    ell(draw, (cx - r * 0.72, cy + r * 0.05, cx - r * 0.42, cy + r * 0.28), fill=(255, 168, 176, 180), outline=None, scale=scale)
    ell(draw, (cx + r * 0.42, cy + r * 0.05, cx + r * 0.72, cy + r * 0.28), fill=(255, 168, 176, 180), outline=None, scale=scale)
    # Nose
    ell(draw, (cx - r * 0.1, cy + r * 0.08, cx + r * 0.1, cy + r * 0.24), fill=(242, 130, 140, 255), outline=None, scale=scale)


def draw_paw(draw, cx, cy, r, color=(255, 182, 193, 255), scale=4):
    ell(draw, (cx - r * 0.55, cy - r * 0.15, cx + r * 0.55, cy + r * 0.65), fill=color, outline=None, scale=scale)
    for dx, dy in [(-0.58, -0.35), (-0.2, -0.62), (0.2, -0.62), (0.58, -0.35)]:
        ell(draw, (cx + dx * r - r * 0.2, cy + dy * r - r * 0.2,
                   cx + dx * r + r * 0.2, cy + dy * r + r * 0.2), fill=color, outline=None, scale=scale)


# ==================== 1. GENERATE 18 COZY ITEMS ====================
def generate_items():
    W = 140
    out_dir = os.path.join(ROOT, "textures", "items")

    def base_shadow(draw, scale):
        ell(draw, (22, 110, 118, 130), fill=SHADOW_COL, outline=None, scale=scale)

    # 1. tuna_can (Blue & Cream Tuna Can)
    img, draw, sc = make_canvas(W, W)
    base_shadow(draw, sc)
    rbox(draw, (22, 46, 118, 116), 14, fill=(138, 198, 232, 255), width=4, scale=sc)
    rbox(draw, (26, 62, 114, 102), 6, fill=(255, 248, 234, 255), outline=None, scale=sc)
    ell(draw, (22, 34, 118, 60), fill=(228, 236, 242, 255), width=4, scale=sc)
    ell(draw, (32, 39, 108, 55), fill=(200, 214, 224, 255), outline=OUTLINE, width=2.5, scale=sc)
    # Pull ring
    ell(draw, (58, 42, 82, 52), fill=None, outline=OUTLINE, width=3, scale=sc)
    # Little fish on label
    ell(draw, (50, 72, 88, 92), fill=(96, 168, 214, 255), outline=OUTLINE, width=2.5, scale=sc)
    poly(draw, [(84, 82), (98, 72), (98, 92)], fill=(96, 168, 214, 255), outline=OUTLINE, width=2.5, scale=sc)
    ell(draw, (58, 78, 63, 83), fill=(255, 255, 255, 255), outline=None, scale=sc)
    rbox(draw, (30, 56, 38, 106), 4, fill=HIGHLIGHT, outline=None, scale=sc)
    finish(img, W, W, os.path.join(out_dir, "item_tuna_can.png"))

    # 2. strawberry_can (Pink Strawberry Cat Snack Can)
    img, draw, sc = make_canvas(W, W)
    base_shadow(draw, sc)
    rbox(draw, (24, 42, 116, 116), 14, fill=(255, 168, 184, 255), width=4, scale=sc)
    rbox(draw, (28, 60, 112, 102), 8, fill=(255, 244, 246, 255), outline=None, scale=sc)
    ell(draw, (24, 30, 116, 56), fill=(255, 222, 228, 255), width=4, scale=sc)
    draw_cat_face_badge(draw, 70, 82, 16, fur=(255, 216, 178, 255), scale=sc)
    rbox(draw, (32, 54, 40, 106), 4, fill=HIGHLIGHT, outline=None, scale=sc)
    finish(img, W, W, os.path.join(out_dir, "item_pink_can.png"))

    # 3. yarn_ball (Warm Coral/Peach Yarn Ball)
    img, draw, sc = make_canvas(W, W)
    base_shadow(draw, sc)
    ell(draw, (24, 26, 116, 118), fill=(255, 148, 122, 255), width=4.5, scale=sc)
    # Yarn strands
    for offset in [-22, -6, 10, 24]:
        draw.arc([s(26 + offset, sc), s(28, sc), s(114 + offset, sc), s(116, sc)],
                 110, 250, fill=(214, 96, 74, 220), width=s(4, sc))
    for offset in [-18, 0, 18]:
        draw.arc([s(24, sc), s(24 + offset, sc), s(116, sc), s(116 + offset, sc)],
                 20, 160, fill=(255, 198, 178, 210), width=s(4, sc))
    # Tail string
    draw.arc([s(92, sc), s(88, sc), s(134, sc), s(126, sc)], 0, 180, fill=OUTLINE, width=s(5, sc))
    draw.arc([s(92, sc), s(88, sc), s(134, sc), s(126, sc)], 0, 180, fill=(255, 148, 122, 255), width=s(2.5, sc))
    ell(draw, (40, 38, 64, 58), fill=HIGHLIGHT, outline=None, scale=sc)
    finish(img, W, W, os.path.join(out_dir, "item_yarn_ball.png"))

    # 4. milk_bottle (Cream Milk Bottle with Cat Label)
    img, draw, sc = make_canvas(W, W)
    base_shadow(draw, sc)
    rbox(draw, (38, 48, 102, 118), 18, fill=(255, 253, 245, 255), width=4, scale=sc)
    rbox(draw, (52, 26, 88, 56), 8, fill=(255, 253, 245, 255), width=4, scale=sc)
    rbox(draw, (48, 18, 92, 34), 7, fill=(134, 196, 240, 255), width=4, scale=sc)
    rbox(draw, (42, 66, 98, 104), 6, fill=(186, 228, 252, 255), outline=OUTLINE, width=2.5, scale=sc)
    draw_paw(draw, 70, 86, 14, color=(255, 255, 255, 255), scale=sc)
    rbox(draw, (46, 54, 53, 108), 3, fill=HIGHLIGHT, outline=None, scale=sc)
    finish(img, W, W, os.path.join(out_dir, "item_milk.png"))

    # 5. paw_cup (Cream Cat-Paw Ceramic Mug)
    img, draw, sc = make_canvas(W, W)
    base_shadow(draw, sc)
    # Handle
    ell(draw, (86, 56, 122, 98), fill=None, outline=OUTLINE, width=9, scale=sc)
    ell(draw, (86, 56, 122, 98), fill=None, outline=(255, 224, 178, 255), width=4.5, scale=sc)
    # Cup body
    rbox(draw, (24, 44, 100, 116), 20, fill=(255, 236, 198, 255), width=4, scale=sc)
    # Foam top
    ell(draw, (28, 34, 96, 58), fill=(255, 252, 246, 255), width=3.5, scale=sc)
    draw_paw(draw, 62, 82, 18, color=(255, 166, 178, 255), scale=sc)
    rbox(draw, (32, 54, 40, 104), 4, fill=HIGHLIGHT, outline=None, scale=sc)
    finish(img, W, W, os.path.join(out_dir, "item_paw_cup.png"))

    # 6. fish_bag (Golden Dried Fish Snack Pouch)
    img, draw, sc = make_canvas(W, W)
    base_shadow(draw, sc)
    rbox(draw, (28, 26, 112, 118), 14, fill=(255, 212, 112, 255), width=4, scale=sc)
    draw.line([(s(30, sc), s(42, sc)), (s(110, sc), s(42, sc))], fill=OUTLINE, width=s(3, sc))
    rbox(draw, (36, 52, 104, 106), 10, fill=(255, 248, 224, 255), outline=OUTLINE, width=2.5, scale=sc)
    # Two little golden fish
    for fy in [70, 90]:
        ell(draw, (48, fy - 7, 82, fy + 7), fill=(238, 152, 68, 255), outline=OUTLINE, width=2.2, scale=sc)
        poly(draw, [(80, fy), (92, fy - 7), (92, fy + 7)], fill=(238, 152, 68, 255), outline=OUTLINE, width=2.2, scale=sc)
    rbox(draw, (36, 30, 44, 108), 3, fill=HIGHLIGHT, outline=None, scale=sc)
    finish(img, W, W, os.path.join(out_dir, "item_fish_bag.png"))

    # 7. matcha_cake (Matcha Swiss Roll / Cake)
    img, draw, sc = make_canvas(W, W)
    base_shadow(draw, sc)
    rbox(draw, (20, 44, 120, 114), 26, fill=(148, 206, 134, 255), width=4, scale=sc)
    ell(draw, (34, 54, 106, 104), fill=(255, 250, 232, 255), outline=OUTLINE, width=3.5, scale=sc)
    draw.arc([s(46, sc), s(62, sc), s(94, sc), s(96, sc)], 0, 280, fill=(116, 174, 102, 255), width=s(5, sc))
    # Strawberry on top
    ell(draw, (58, 24, 82, 48), fill=(246, 98, 112, 255), width=3.5, scale=sc)
    poly(draw, [(64, 26), (70, 18), (76, 26)], fill=(112, 186, 96, 255), outline=OUTLINE, width=2.5, scale=sc)
    finish(img, W, W, os.path.join(out_dir, "item_matcha_cake.png"))

    # 8. potted_plant (Cozy Terracotta Succulent Pot)
    img, draw, sc = make_canvas(W, W)
    base_shadow(draw, sc)
    # Leaves
    ell(draw, (48, 18, 92, 74), fill=(122, 198, 136, 255), width=4, scale=sc)
    ell(draw, (28, 34, 68, 76), fill=(144, 214, 146, 255), width=4, scale=sc)
    ell(draw, (72, 34, 112, 76), fill=(144, 214, 146, 255), width=4, scale=sc)
    # Pot
    poly(draw, [(34, 68), (106, 68), (94, 118), (46, 118)], fill=(232, 148, 112, 255), outline=OUTLINE, width=4, scale=sc)
    rbox(draw, (28, 60, 112, 76), 7, fill=(244, 166, 128, 255), width=4, scale=sc)
    draw_paw(draw, 70, 95, 11, color=(255, 232, 214, 255), scale=sc)
    finish(img, W, W, os.path.join(out_dir, "item_plant.png"))

    # 9. bell_collar (Cute Mint Collar with Golden Bell)
    img, draw, sc = make_canvas(W, W)
    base_shadow(draw, sc)
    ell(draw, (22, 28, 118, 96), fill=None, outline=OUTLINE, width=16, scale=sc)
    ell(draw, (22, 28, 118, 96), fill=None, outline=(146, 222, 206, 255), width=9, scale=sc)
    ell(draw, (52, 76, 88, 114), fill=(255, 216, 98, 255), width=4, scale=sc)
    draw.line([(s(54, sc), s(96, sc)), (s(86, sc), s(96, sc))], fill=OUTLINE, width=s(3.5, sc))
    ell(draw, (65, 92, 75, 102), fill=OUTLINE, outline=None, scale=sc)
    ell(draw, (59, 82, 68, 90), fill=HIGHLIGHT, outline=None, scale=sc)
    finish(img, W, W, os.path.join(out_dir, "item_bell.png"))

    # 10. cat_cushion (Fluffy Lavender Cat Cushion)
    img, draw, sc = make_canvas(W, W)
    base_shadow(draw, sc)
    poly(draw, [(28, 52), (38, 20), (62, 42)], fill=(208, 186, 242, 255), outline=OUTLINE, width=4, scale=sc)
    poly(draw, [(112, 52), (102, 20), (78, 42)], fill=(208, 186, 242, 255), outline=OUTLINE, width=4, scale=sc)
    ell(draw, (18, 36, 122, 116), fill=(208, 186, 242, 255), width=4, scale=sc)
    # Sleeping eyes
    draw.arc([s(40, sc), s(64, sc), s(60, sc), s(80, sc)], 180, 360, fill=OUTLINE, width=s(3.5, sc))
    draw.arc([s(80, sc), s(64, sc), s(100, sc), s(80, sc)], 180, 360, fill=OUTLINE, width=s(3.5, sc))
    ell(draw, (32, 76, 48, 88), fill=(255, 174, 194, 190), outline=None, scale=sc)
    ell(draw, (92, 76, 108, 88), fill=(255, 174, 194, 190), outline=None, scale=sc)
    ell(draw, (64, 74, 76, 84), fill=(244, 142, 162, 255), outline=None, scale=sc)
    finish(img, W, W, os.path.join(out_dir, "item_cushion.png"))

    # 11. honey_jar (Warm Honey / Jam Jar with Cloth Lid)
    img, draw, sc = make_canvas(W, W)
    base_shadow(draw, sc)
    rbox(draw, (30, 44, 110, 118), 22, fill=(255, 194, 82, 255), width=4, scale=sc)
    rbox(draw, (38, 66, 102, 102), 8, fill=(255, 250, 236, 255), outline=OUTLINE, width=2.5, scale=sc)
    ell(draw, (60, 74, 80, 94), fill=(242, 104, 114, 255), outline=OUTLINE, width=2.5, scale=sc)
    # Cloth cover lid
    ell(draw, (28, 22, 112, 54), fill=(255, 134, 138, 255), width=4, scale=sc)
    rbox(draw, (36, 42, 104, 52), 5, fill=(255, 226, 150, 255), width=3, scale=sc)
    rbox(draw, (38, 56, 46, 106), 4, fill=HIGHLIGHT, outline=None, scale=sc)
    finish(img, W, W, os.path.join(out_dir, "item_jam_jar.png"))

    # 12. coffee_pot (Cozy Pour-over Coffee Kettle)
    img, draw, sc = make_canvas(W, W)
    base_shadow(draw, sc)
    # Spout
    draw.line([(s(36, sc), s(92, sc)), (s(18, sc), s(60, sc)), (s(14, sc), s(48, sc))], fill=OUTLINE, width=s(10, sc))
    draw.line([(s(36, sc), s(92, sc)), (s(18, sc), s(60, sc)), (s(14, sc), s(48, sc))], fill=(182, 132, 104, 255), width=s(4.5, sc))
    # Handle
    rbox(draw, (96, 56, 124, 104), 10, fill=None, outline=OUTLINE, width=5, scale=sc)
    # Body
    poly(draw, [(44, 42), (96, 42), (106, 116), (34, 116)], fill=(182, 132, 104, 255), outline=OUTLINE, width=4, scale=sc)
    ell(draw, (42, 32, 98, 48), fill=(214, 168, 138, 255), width=4, scale=sc)
    ell(draw, (62, 20, 78, 36), fill=(116, 82, 66, 255), width=3.5, scale=sc)
    finish(img, W, W, os.path.join(out_dir, "item_coffee_pot.png"))

    # 13. candle (Aroma Scented Candle)
    img, draw, sc = make_canvas(W, W)
    base_shadow(draw, sc)
    # Flame
    poly(draw, [(70, 14), (80, 34), (70, 44), (60, 34)], fill=(255, 202, 74, 255), outline=OUTLINE, width=3, scale=sc)
    ell(draw, (65, 26, 75, 40), fill=(255, 246, 186, 255), outline=None, scale=sc)
    # Jar
    rbox(draw, (32, 48, 108, 118), 14, fill=(255, 232, 214, 255), width=4, scale=sc)
    rbox(draw, (40, 66, 100, 104), 8, fill=(255, 252, 246, 255), outline=OUTLINE, width=2.5, scale=sc)
    draw_paw(draw, 70, 86, 13, color=(236, 170, 132, 255), scale=sc)
    finish(img, W, W, os.path.join(out_dir, "item_candle.png"))

    # 14. book (Cozy Cat Storybook)
    img, draw, sc = make_canvas(W, W)
    base_shadow(draw, sc)
    rbox(draw, (28, 22, 112, 118), 10, fill=(122, 174, 168, 255), width=4, scale=sc)
    rbox(draw, (28, 22, 46, 118), 8, fill=(92, 144, 138, 255), width=4, scale=sc)
    rbox(draw, (54, 36, 102, 74), 6, fill=(255, 248, 232, 255), outline=OUTLINE, width=2.5, scale=sc)
    draw_cat_face_badge(draw, 78, 56, 13, fur=(255, 210, 150, 255), scale=sc)
    rbox(draw, (56, 86, 98, 94), 3, fill=(255, 248, 232, 255), outline=None, scale=sc)
    rbox(draw, (56, 100, 86, 106), 3, fill=(255, 248, 232, 200), outline=None, scale=sc)
    finish(img, W, W, os.path.join(out_dir, "item_book.png"))

    # 15. pudding (Caramel Cat Pudding)
    img, draw, sc = make_canvas(W, W)
    base_shadow(draw, sc)
    ell(draw, (18, 94, 122, 122), fill=(255, 250, 242, 255), width=4, scale=sc)
    poly(draw, [(42, 44), (98, 44), (110, 104), (30, 104)], fill=(255, 228, 138, 255), outline=OUTLINE, width=4, scale=sc)
    # Caramel cap
    ell(draw, (38, 36, 102, 62), fill=(168, 92, 54, 255), width=4, scale=sc)
    ell(draw, (48, 52, 62, 68), fill=(168, 92, 54, 255), outline=None, scale=sc)
    ell(draw, (78, 52, 92, 66), fill=(168, 92, 54, 255), outline=None, scale=sc)
    ell(draw, (56, 40, 74, 48), fill=HIGHLIGHT, outline=None, scale=sc)
    finish(img, W, W, os.path.join(out_dir, "item_pudding.png"))

    # 16. gift_box (Ribbons Cat Gift Box)
    img, draw, sc = make_canvas(W, W)
    base_shadow(draw, sc)
    rbox(draw, (24, 46, 116, 118), 10, fill=(255, 214, 224, 255), width=4, scale=sc)
    rbox(draw, (20, 34, 120, 56), 8, fill=(255, 194, 208, 255), width=4, scale=sc)
    # Ribbon vertical
    rbox(draw, (60, 34, 80, 118), 2, fill=(242, 110, 134, 255), width=3, scale=sc)
    # Bow
    ell(draw, (40, 16, 70, 38), fill=(242, 110, 134, 255), width=3.5, scale=sc)
    ell(draw, (70, 16, 100, 38), fill=(242, 110, 134, 255), width=3.5, scale=sc)
    ell(draw, (62, 22, 78, 38), fill=(255, 150, 168, 255), width=3, scale=sc)
    finish(img, W, W, os.path.join(out_dir, "item_gift_box.png"))


# ==================== 2. GENERATE 6 CUTE CATS (+ DIRTY STRAY) ====================
def draw_full_cat(path, body_col, patch_col, ear_inner, stripe_col=None, dirty=False, accessory=None, happy=False):
    W, H = 220, 220
    img, draw, sc = make_canvas(W, H)
    # Ground shadow
    ell(draw, (38, 178, 182, 204), fill=SHADOW_COL, outline=None, scale=sc)
    # Cute rounded tail drawn with thick curve + rounded tip
    tail_pts = [(152, 166), (178, 162), (194, 144), (192, 122), (176, 114)]
    for i in range(len(tail_pts) - 1):
        x0, y0 = tail_pts[i]
        x1, y1 = tail_pts[i + 1]
        draw.line([(s(x0, sc), s(y0, sc)), (s(x1, sc), s(y1, sc))], fill=OUTLINE, width=s(24, sc))
        ell(draw, (x0 - 12, y0 - 12, x0 + 12, y0 + 12), fill=OUTLINE, outline=None, scale=sc)
    ell(draw, (tail_pts[-1][0] - 12, tail_pts[-1][1] - 12, tail_pts[-1][0] + 12, tail_pts[-1][1] + 12), fill=OUTLINE, outline=None, scale=sc)
    for i in range(len(tail_pts) - 1):
        x0, y0 = tail_pts[i]
        x1, y1 = tail_pts[i + 1]
        draw.line([(s(x0, sc), s(y0, sc)), (s(x1, sc), s(y1, sc))], fill=body_col, width=s(15, sc))
        ell(draw, (x0 - 7.5, y0 - 7.5, x0 + 7.5, y0 + 7.5), fill=body_col, outline=None, scale=sc)
    ell(draw, (tail_pts[-1][0] - 7.5, tail_pts[-1][1] - 7.5, tail_pts[-1][0] + 7.5, tail_pts[-1][1] + 7.5), fill=body_col, outline=None, scale=sc)
    # Chubby sitting body
    ell(draw, (48, 102, 172, 194), fill=body_col, width=4.5, scale=sc)
    # Belly patch
    ell(draw, (78, 128, 142, 186), fill=patch_col, outline=None, scale=sc)
    # Front paws
    ell(draw, (68, 170, 102, 194), fill=patch_col, width=4, scale=sc)
    ell(draw, (118, 170, 152, 194), fill=patch_col, width=4, scale=sc)
    # Ears
    poly(draw, [(50, 72), (62, 22), (96, 52)], fill=body_col, outline=OUTLINE, width=4.5, scale=sc)
    poly(draw, [(170, 72), (158, 22), (124, 52)], fill=body_col, outline=OUTLINE, width=4.5, scale=sc)
    poly(draw, [(60, 64), (66, 36), (86, 54)], fill=ear_inner, outline=None, scale=sc)
    poly(draw, [(160, 64), (154, 36), (134, 54)], fill=ear_inner, outline=None, scale=sc)
    # Big cute head
    ell(draw, (42, 42, 178, 146), fill=body_col, width=4.5, scale=sc)
    # Optional forehead stripes / calico patches
    if stripe_col:
        rbox(draw, (104, 46, 116, 66), 4, fill=stripe_col, outline=None, scale=sc)
        rbox(draw, (86, 50, 96, 66), 4, fill=stripe_col, outline=None, scale=sc)
        rbox(draw, (124, 50, 134, 66), 4, fill=stripe_col, outline=None, scale=sc)
    # Cheeks
    ell(draw, (56, 100, 80, 116), fill=(255, 166, 178, 195), outline=None, scale=sc)
    ell(draw, (140, 100, 164, 116), fill=(255, 166, 178, 195), outline=None, scale=sc)
    # Sparkling eyes or happy closed eyes
    if happy:
        draw.arc([s(70, sc), s(82, sc), s(96, sc), s(104, sc)], 190, 350, fill=OUTLINE, width=s(4.5, sc))
        draw.arc([s(124, sc), s(82, sc), s(150, sc), s(104, sc)], 190, 350, fill=OUTLINE, width=s(4.5, sc))
    elif dirty:
        ell(draw, (72, 82, 92, 104), fill=OUTLINE, outline=None, scale=sc)
        ell(draw, (128, 82, 148, 104), fill=OUTLINE, outline=None, scale=sc)
        ell(draw, (76, 86, 84, 94), fill=(255, 255, 255, 255), outline=None, scale=sc)
        ell(draw, (132, 86, 140, 94), fill=(255, 255, 255, 255), outline=None, scale=sc)
    else:
        ell(draw, (72, 82, 94, 104), fill=OUTLINE, outline=None, scale=sc)
        ell(draw, (126, 82, 148, 104), fill=OUTLINE, outline=None, scale=sc)
        ell(draw, (76, 85, 84, 93), fill=(255, 255, 255, 255), outline=None, scale=sc)
        ell(draw, (130, 85, 138, 93), fill=(255, 255, 255, 255), outline=None, scale=sc)
        ell(draw, (84, 95, 89, 100), fill=(255, 255, 255, 220), outline=None, scale=sc)
        ell(draw, (138, 95, 143, 100), fill=(255, 255, 255, 220), outline=None, scale=sc)
    # Nose & W mouth
    poly(draw, [(104, 98), (116, 98), (110, 106)], fill=(244, 134, 146, 255), outline=None, scale=sc)
    draw.arc([s(94, sc), s(100, sc), s(110, sc), s(116, sc)], 0, 180, fill=OUTLINE, width=s(3.2, sc))
    draw.arc([s(110, sc), s(100, sc), s(126, sc), s(116, sc)], 0, 180, fill=OUTLINE, width=s(3.2, sc))
    # Whiskers
    for dy in [-5, 5]:
        draw.line([(s(30, sc), s(96 + dy, sc)), (s(52, sc), s(98 + dy * 0.5, sc))], fill=OUTLINE, width=s(2.8, sc))
        draw.line([(s(168, sc), s(98 + dy * 0.5, sc)), (s(190, sc), s(96 + dy, sc))], fill=OUTLINE, width=s(2.8, sc))
    if accessory == "bow":
        ell(draw, (82, 132, 110, 152), fill=(246, 114, 128, 255), width=3.5, scale=sc)
        ell(draw, (110, 132, 138, 152), fill=(246, 114, 128, 255), width=3.5, scale=sc)
        ell(draw, (103, 135, 117, 149), fill=(255, 174, 182, 255), width=3, scale=sc)
    if dirty:
        for mx, my, mr in [(66, 70, 12), (146, 118, 14), (88, 150, 15), (132, 64, 10), (116, 168, 11)]:
            ell(draw, (mx - mr, my - mr * 0.7, mx + mr, my + mr * 0.7), fill=(142, 114, 88, 170), outline=None, scale=sc)
    finish(img, W, H, path)


def generate_cats():
    out = os.path.join(ROOT, "textures", "cats")
    draw_full_cat(os.path.join(out, "cat_orange.png"), (255, 198, 124, 255), (255, 244, 224, 255),
                  (255, 176, 178, 255), stripe_col=(230, 142, 64, 255), accessory="bow")
    draw_full_cat(os.path.join(out, "cat_orange_happy.png"), (255, 198, 124, 255), (255, 244, 224, 255),
                  (255, 176, 178, 255), stripe_col=(230, 142, 64, 255), accessory="bow", happy=True)
    draw_full_cat(os.path.join(out, "cat_orange_dirty.png"), (236, 186, 126, 255), (234, 222, 200, 255),
                  (236, 168, 170, 255), stripe_col=(196, 130, 74, 255), dirty=True)
    draw_full_cat(os.path.join(out, "cat_ragdoll.png"), (252, 246, 238, 255), (255, 255, 255, 255),
                  (224, 196, 188, 255), stripe_col=(184, 158, 146, 255))
    draw_full_cat(os.path.join(out, "cat_calico.png"), (255, 250, 242, 255), (255, 255, 255, 255),
                  (255, 186, 192, 255), stripe_col=(244, 156, 82, 255))
    draw_full_cat(os.path.join(out, "cat_blue.png"), (166, 184, 204, 255), (218, 228, 238, 255),
                  (232, 182, 192, 255))
    draw_full_cat(os.path.join(out, "cat_tuxedo.png"), (94, 86, 98, 255), (252, 248, 242, 255),
                  (238, 176, 186, 255), accessory="bow")
    draw_full_cat(os.path.join(out, "cat_tabby.png"), (206, 182, 152, 255), (248, 238, 222, 255),
                  (244, 178, 180, 255), stripe_col=(142, 114, 86, 255))


# ==================== 3. SHOP BACKGROUND & FURNITURE ====================
def generate_shop():
    out = os.path.join(ROOT, "textures", "shop")

    # Full vertical Cozy Shop Background (720x1280)
    W, H = 720, 1280
    img = Image.new("RGBA", (W, H), (255, 245, 230, 255))
    draw = ImageDraw.Draw(img, "RGBA")
    # Warm striped pastel wallpaper (top 68%)
    for x in range(0, W, 60):
        col = (255, 243, 224, 255) if (x // 60) % 2 == 0 else (252, 235, 210, 255)
        draw.rectangle([x, 0, x + 60, 860], fill=col)
    # Wainscoting wood trim
    draw.rectangle([0, 740, W, 860], fill=(238, 212, 182, 255))
    draw.rectangle([0, 732, W, 746], fill=(214, 176, 138, 255))
    draw.line([(0, 732), (W, 732)], fill=OUTLINE, width=3)
    draw.line([(0, 860), (W, 860)], fill=OUTLINE, width=4)
    # Warm wooden floor planks (bottom)
    draw.rectangle([0, 860, W, H], fill=(228, 192, 152, 255))
    for y in range(860, H, 52):
        draw.line([(0, y), (W, y)], fill=(196, 154, 114, 170), width=3)
        offset = 80 if ((y - 860) // 52) % 2 == 0 else 0
        for x in range(offset, W, 180):
            draw.line([(x, y), (x, y + 52)], fill=(196, 154, 114, 140), width=2)
    # Big cozy window with sunlit sky & clouds
    draw.rounded_rectangle([140, 200, 580, 560], radius=24, fill=(198, 234, 252, 255), outline=OUTLINE, width=6)
    # Sunbeams
    draw.polygon([(150, 210), (310, 210), (240, 550), (150, 550)], fill=(255, 255, 240, 70))
    draw.polygon([(360, 210), (460, 210), (380, 550), (280, 550)], fill=(255, 255, 240, 55))
    # Clouds
    draw.ellipse([200, 270, 310, 325], fill=(255, 255, 255, 230))
    draw.ellipse([240, 250, 330, 315], fill=(255, 255, 255, 230))
    draw.ellipse([420, 310, 530, 360], fill=(255, 255, 255, 220))
    # Window panes
    draw.line([(360, 200), (360, 560)], fill=(246, 228, 204, 255), width=16)
    draw.line([(140, 380), (580, 380)], fill=(246, 228, 204, 255), width=16)
    draw.line([(360, 200), (360, 560)], fill=OUTLINE, width=4)
    draw.line([(140, 380), (580, 380)], fill=OUTLINE, width=4)
    # Window sill
    draw.rounded_rectangle([120, 550, 600, 582], radius=10, fill=(238, 204, 166, 255), outline=OUTLINE, width=5)
    # Cute scalloped awning at very top
    for i in range(9):
        cx = i * 80
        col = (255, 168, 174, 255) if i % 2 == 0 else (255, 248, 236, 255)
        draw.pieslice([cx, 80, cx + 80, 160], 0, 180, fill=col, outline=OUTLINE, width=4)
        draw.rectangle([cx, 0, cx + 80, 120], fill=col)
        draw.line([(cx, 0), (cx, 120)], fill=OUTLINE, width=3)
    img.save(os.path.join(out, "bg_shop.png"), "PNG")

    # Cozy Gameplay Background (720x1280 soft pastel gradient + paw pattern)
    img2 = Image.new("RGBA", (W, H), (254, 244, 232, 255))
    d2 = ImageDraw.Draw(img2, "RGBA")
    for y in range(H):
        t = y / H
        r = int(255 - 8 * t)
        g = int(244 - 18 * t)
        b = int(230 - 20 * t)
        d2.line([(0, y), (W, y)], fill=(r, g, b, 255))
    for gy in range(80, H, 140):
        for gx in range(60, W, 140):
            ox = gx + (70 if (gy // 140) % 2 else 0)
            draw_paw(d2, ox, gy, 18, color=(238, 214, 190, 95), scale=1)
    img2.save(os.path.join(out, "bg_gameplay.png"), "PNG")

    # Furniture items (transparent PNGs)
    # 1. Counter (340x180)
    img, draw, sc = make_canvas(340, 180, 2)
    ell(draw, (18, 148, 322, 176), fill=SHADOW_COL, outline=None, scale=sc)
    rbox(draw, (24, 52, 316, 162), 18, fill=(236, 194, 148, 255), width=4, scale=sc)
    rbox(draw, (14, 34, 326, 62), 12, fill=(255, 244, 224, 255), width=4, scale=sc)
    rbox(draw, (48, 76, 170, 144), 10, fill=(252, 232, 206, 255), width=3, scale=sc)
    draw_cat_face_badge(draw, 109, 110, 22, fur=(255, 210, 152, 255), scale=sc)
    # Register on counter
    rbox(draw, (216, 4, 294, 42), 10, fill=(255, 174, 182, 255), width=3.5, scale=sc)
    rbox(draw, (230, 12, 280, 30), 4, fill=(184, 232, 226, 255), width=2.5, scale=sc)
    finish(img, 340, 180, os.path.join(out, "furn_counter.png"))

    # 2. Cat Tree (220x300)
    img, draw, sc = make_canvas(220, 300, 2)
    ell(draw, (24, 268, 196, 294), fill=SHADOW_COL, outline=None, scale=sc)
    rbox(draw, (30, 250, 190, 282), 12, fill=(242, 208, 172, 255), width=4, scale=sc)
    # Scratching posts
    rbox(draw, (96, 86, 124, 256), 6, fill=(224, 184, 134, 255), width=4, scale=sc)
    rbox(draw, (52, 160, 74, 256), 6, fill=(224, 184, 134, 255), width=4, scale=sc)
    # Platforms
    rbox(draw, (24, 146, 128, 172), 12, fill=(255, 234, 214, 255), width=4, scale=sc)
    rbox(draw, (90, 184, 196, 210), 12, fill=(255, 222, 228, 255), width=4, scale=sc)
    # Top cat house bed
    rbox(draw, (56, 46, 164, 96), 24, fill=(255, 238, 216, 255), width=4, scale=sc)
    poly(draw, [(64, 52), (76, 22), (96, 48)], fill=(255, 238, 216, 255), outline=OUTLINE, width=4, scale=sc)
    poly(draw, [(156, 52), (144, 22), (124, 48)], fill=(255, 238, 216, 255), outline=OUTLINE, width=4, scale=sc)
    finish(img, 220, 300, os.path.join(out, "furn_cat_tree.png"))

    # 3. Cozy Rug (340x120)
    img, draw, sc = make_canvas(340, 120, 2)
    ell(draw, (14, 14, 326, 108), fill=(255, 206, 214, 255), width=4.5, scale=sc)
    ell(draw, (34, 26, 306, 96), fill=(255, 242, 234, 255), outline=(242, 158, 172, 255), width=3, scale=sc)
    draw_paw(draw, 170, 62, 22, color=(255, 182, 194, 220), scale=sc)
    finish(img, 340, 120, os.path.join(out, "furn_rug.png"))

    # 4. Bookshelf / Display Shelf (200x260)
    img, draw, sc = make_canvas(200, 260, 2)
    ell(draw, (20, 234, 180, 256), fill=SHADOW_COL, outline=None, scale=sc)
    rbox(draw, (20, 18, 180, 242), 16, fill=(224, 178, 134, 255), width=4.5, scale=sc)
    for sy in [34, 100, 166]:
        rbox(draw, (34, sy, 166, sy + 52), 8, fill=(252, 238, 216, 255), width=3, scale=sc)
    # Little decorative jars/books inside
    rbox(draw, (44, 46, 62, 84), 4, fill=(255, 166, 174, 255), width=2.5, scale=sc)
    rbox(draw, (64, 42, 82, 84), 4, fill=(148, 208, 186, 255), width=2.5, scale=sc)
    ell(draw, (112, 48, 148, 84), fill=(255, 216, 128, 255), width=2.5, scale=sc)
    ell(draw, (52, 114, 88, 150), fill=(168, 210, 244, 255), width=2.5, scale=sc)
    rbox(draw, (108, 112, 152, 150), 8, fill=(246, 178, 138, 255), width=2.5, scale=sc)
    finish(img, 200, 260, os.path.join(out, "furn_shelf.png"))

    # 5. Hanging Warm Lamp (140x160)
    img, draw, sc = make_canvas(140, 160, 2)
    draw.line([(s(70, sc), 0), (s(70, sc), s(58, sc))], fill=OUTLINE, width=s(4, sc))
    # Soft glow
    ell(draw, (18, 66, 122, 154), fill=(255, 238, 166, 110), outline=None, scale=sc)
    poly(draw, [(44, 52), (96, 52), (116, 102), (24, 102)], fill=(255, 224, 152, 255), outline=OUTLINE, width=4, scale=sc)
    ell(draw, (54, 94, 86, 118), fill=(255, 250, 210, 255), width=3, scale=sc)
    finish(img, 140, 160, os.path.join(out, "furn_lamp.png"))

    # 6. Cozy Floor Plant (150x200)
    img, draw, sc = make_canvas(150, 200, 2)
    ell(draw, (28, 174, 122, 196), fill=SHADOW_COL, outline=None, scale=sc)
    ell(draw, (52, 22, 98, 118), fill=(124, 196, 136, 255), width=4, scale=sc)
    ell(draw, (22, 46, 74, 120), fill=(144, 214, 148, 255), width=4, scale=sc)
    ell(draw, (76, 46, 128, 120), fill=(144, 214, 148, 255), width=4, scale=sc)
    poly(draw, [(38, 112), (112, 112), (100, 184), (50, 184)], fill=(238, 158, 118, 255), outline=OUTLINE, width=4, scale=sc)
    rbox(draw, (32, 104, 118, 122), 7, fill=(248, 176, 136, 255), width=4, scale=sc)
    finish(img, 150, 200, os.path.join(out, "furn_plant.png"))


# ==================== 4. UI & ASMR ASSETS ====================
def generate_ui_and_asmr():
    ui_dir = os.path.join(ROOT, "textures", "ui")
    asmr_dir = os.path.join(ROOT, "textures", "asmr")

    # Fish currency icon (80x80)
    img, draw, sc = make_canvas(80, 80, 3)
    ell(draw, (10, 22, 58, 58), fill=(255, 202, 86, 255), width=3.5, scale=sc)
    poly(draw, [(54, 40), (72, 24), (72, 56)], fill=(255, 182, 66, 255), outline=OUTLINE, width=3.5, scale=sc)
    ell(draw, (22, 33, 30, 41), fill=OUTLINE, outline=None, scale=sc)
    ell(draw, (24, 34, 27, 37), fill=(255, 255, 255, 255), outline=None, scale=sc)
    finish(img, 80, 80, os.path.join(ui_dir, "icon_fish.png"))

    # Star icon (80x80)
    img, draw, sc = make_canvas(80, 80, 3)
    pts = []
    for i in range(10):
        ang = math.radians(-90 + i * 36)
        r = 32 if i % 2 == 0 else 15
        pts.append((40 + r * math.cos(ang), 42 + r * math.sin(ang)))
    poly(draw, pts, fill=(255, 214, 88, 255), outline=OUTLINE, width=3.5, scale=sc)
    finish(img, 80, 80, os.path.join(ui_dir, "icon_star.png"))

    # Cat Paw (Mischief obstacle)
    img, draw, sc = make_canvas(120, 120, 3)
    rbox(draw, (26, 36, 94, 118), 32, fill=(255, 214, 166, 255), width=4, scale=sc)
    draw_paw(draw, 60, 68, 24, color=(255, 168, 178, 255), scale=sc)
    finish(img, 120, 120, os.path.join(ui_dir, "cat_paw_overlay.png"))

    # Cardboard Box (ASMR Unboxing)
    img, draw, sc = make_canvas(320, 260, 2)
    ell(draw, (26, 224, 294, 252), fill=SHADOW_COL, outline=None, scale=sc)
    rbox(draw, (34, 46, 286, 236), 14, fill=(224, 178, 124, 255), width=5, scale=sc)
    draw.line([(s(34, sc), s(112, sc)), (s(286, sc), s(112, sc))], fill=OUTLINE, width=s(4, sc))
    draw_paw(draw, 226, 178, 28, color=(188, 140, 88, 180), scale=sc)
    finish(img, 320, 260, os.path.join(asmr_dir, "cardboard_box.png"))

    # Tape Strip
    img, draw, sc = make_canvas(260, 56, 2)
    rbox(draw, (6, 8, 254, 48), 6, fill=(255, 236, 172, 220), outline=OUTLINE, width=3, scale=sc)
    finish(img, 260, 56, os.path.join(asmr_dir, "tape_strip.png"))

    # Shower Head / Bubble / Dryer icons for ASMR Spa
    # Shower
    img, draw, sc = make_canvas(120, 120, 3)
    rbox(draw, (48, 52, 72, 110), 10, fill=(186, 224, 246, 255), width=4, scale=sc)
    ell(draw, (24, 16, 96, 66), fill=(142, 204, 242, 255), width=4, scale=sc)
    finish(img, 120, 120, os.path.join(asmr_dir, "tool_shower.png"))

    # Soap Bottle
    img, draw, sc = make_canvas(120, 120, 3)
    rbox(draw, (32, 42, 88, 108), 16, fill=(255, 184, 198, 255), width=4, scale=sc)
    rbox(draw, (50, 22, 70, 44), 5, fill=(255, 248, 240, 255), width=3.5, scale=sc)
    rbox(draw, (44, 14, 84, 26), 5, fill=(255, 248, 240, 255), width=3.5, scale=sc)
    finish(img, 120, 120, os.path.join(asmr_dir, "tool_soap.png"))

    # Hair Dryer
    img, draw, sc = make_canvas(120, 120, 3)
    rbox(draw, (50, 58, 76, 110), 10, fill=(255, 214, 128, 255), width=4, scale=sc)
    rbox(draw, (20, 22, 98, 66), 20, fill=(255, 226, 152, 255), width=4, scale=sc)
    rbox(draw, (12, 28, 30, 60), 6, fill=(242, 162, 118, 255), width=3.5, scale=sc)
    finish(img, 120, 120, os.path.join(asmr_dir, "tool_dryer.png"))

    # Brush
    img, draw, sc = make_canvas(120, 120, 3)
    rbox(draw, (50, 62, 70, 110), 8, fill=(224, 174, 128, 255), width=4, scale=sc)
    ell(draw, (26, 14, 94, 72), fill=(255, 198, 168, 255), width=4, scale=sc)
    finish(img, 120, 120, os.path.join(asmr_dir, "tool_brush.png"))

    # Bubble sprite
    img, draw, sc = make_canvas(96, 96, 3)
    ell(draw, (10, 10, 86, 86), fill=(255, 255, 255, 215), outline=(188, 224, 246, 200), width=3, scale=sc)
    ell(draw, (24, 22, 42, 38), fill=(255, 255, 255, 255), outline=None, scale=sc)
    finish(img, 96, 96, os.path.join(asmr_dir, "bubble.png"))


# ==================== 5. REALISTIC ASMR WAV AUDIO SYNTHESIS ====================
SR = 44100


def save_wav(path, samples):
    samples = np.clip(samples, -1.0, 1.0)
    pcm = (samples * 32767.0).astype(np.int16)
    with wave.open(path, "w") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        wf.writeframes(pcm.tobytes())


def lowpass(x, alpha=0.15):
    y = np.zeros_like(x)
    prev = 0.0
    for i in range(len(x)):
        prev = prev + alpha * (x[i] - prev)
        y[i] = prev
    return y


def generate_audio():
    out = os.path.join(ROOT, "audio")
    rng = np.random.default_rng(42)

    # 1. sfx_pickup: soft wooden pop
    t = np.linspace(0, 0.11, int(SR * 0.11), endpoint=False)
    freq = 420 + 260 * np.exp(-t * 28)
    env = np.sin(np.pi * np.minimum(t / 0.015, 1.0)) * np.exp(-t * 32)
    save_wav(os.path.join(out, "sfx_pickup.wav"), 0.55 * env * np.sin(2 * np.pi * freq * t))

    # 2. sfx_place: crisp cozy wooden click ("kada")
    t = np.linspace(0, 0.12, int(SR * 0.12), endpoint=False)
    click = np.exp(-t * 55) * (0.6 * np.sin(2 * np.pi * 260 * t) + 0.35 * np.sin(2 * np.pi * 680 * t))
    noise = lowpass(rng.standard_normal(len(t)), 0.25) * np.exp(-t * 90) * 0.35
    save_wav(os.path.join(out, "sfx_place.wav"), (click + noise) * 0.85)

    # 3. sfx_btn: soft cream tap
    t = np.linspace(0, 0.08, int(SR * 0.08), endpoint=False)
    env = np.exp(-t * 48)
    save_wav(os.path.join(out, "sfx_btn.wav"), 0.45 * env * np.sin(2 * np.pi * 620 * t))

    # 4. sfx_match_1..6: ascending pentatonic marimba/kalimba combo chimes
    notes = [523.25, 587.33, 659.25, 783.99, 880.00, 1046.50]
    for idx, f0 in enumerate(notes, 1):
        t = np.linspace(0, 0.36, int(SR * 0.36), endpoint=False)
        env = np.exp(-t * 9.5) * (1 - np.exp(-t * 400))
        sig = (0.7 * np.sin(2 * np.pi * f0 * t)
               + 0.22 * np.sin(2 * np.pi * f0 * 2 * t) * np.exp(-t * 18)
               + 0.15 * np.sin(2 * np.pi * f0 * 1.5 * t) * np.exp(-t * 14))
        save_wav(os.path.join(out, f"sfx_match_{idx}.wav"), 0.65 * env * sig)

    # 5. sfx_tape: ASMR tape peeling crackle
    t = np.linspace(0, 0.45, int(SR * 0.45), endpoint=False)
    raw = rng.standard_normal(len(t))
    # High-pass feel via diff + crisp bursts
    hp = np.diff(raw, prepend=0)
    mod = 0.55 + 0.45 * np.sin(2 * np.pi * 24 * t + 3 * np.sin(2 * np.pi * 7 * t))
    env = np.sin(np.pi * np.minimum(t / 0.04, 1.0)) * np.exp(-np.maximum(t - 0.32, 0) * 18)
    save_wav(os.path.join(out, "sfx_tape.wav"), 0.42 * hp * mod * env)

    # 6. sfx_water: soft warm shower spray
    t = np.linspace(0, 0.55, int(SR * 0.55), endpoint=False)
    n = lowpass(rng.standard_normal(len(t)), 0.18)
    env = np.sin(np.pi * t / 0.55)
    save_wav(os.path.join(out, "sfx_water.wav"), 0.55 * n * env)

    # 7. sfx_bubble: soapy bubbly pops
    t = np.linspace(0, 0.32, int(SR * 0.32), endpoint=False)
    sig = np.zeros_like(t)
    for start, f in [(0.02, 520), (0.09, 680), (0.17, 790), (0.23, 610)]:
        dt = t - start
        mask = (dt >= 0) & (dt < 0.06)
        dt_m = dt[mask]
        sig[mask] += np.sin(2 * np.pi * (f + 420 * dt_m / 0.06) * dt_m) * np.exp(-dt_m * 45) * 0.5
    save_wav(os.path.join(out, "sfx_bubble.wav"), sig)

    # 8. sfx_dryer: warm soft air breeze
    t = np.linspace(0, 0.55, int(SR * 0.55), endpoint=False)
    n = lowpass(rng.standard_normal(len(t)), 0.07)
    hum = 0.08 * np.sin(2 * np.pi * 160 * t)
    env = np.sin(np.pi * t / 0.55)
    save_wav(os.path.join(out, "sfx_dryer.wav"), (0.65 * n + hum) * env)

    # 9. sfx_meow: cute kitten meow pitch contour
    t = np.linspace(0, 0.42, int(SR * 0.42), endpoint=False)
    pitch = 680 + 260 * np.sin(np.pi * np.minimum(t / 0.32, 1.0)) - 140 * (t / 0.42)
    phase = 2 * np.pi * np.cumsum(pitch) / SR
    env = np.sin(np.pi * np.minimum(t / 0.08, 1.0)) * np.exp(-np.maximum(t - 0.22, 0) * 9)
    sig = 0.55 * np.sin(phase) + 0.28 * np.sin(2 * phase) + 0.12 * np.sin(3 * phase)
    save_wav(os.path.join(out, "sfx_meow.wav"), 0.52 * env * sig)

    # 10. sfx_purr: cozy cat purring
    t = np.linspace(0, 0.65, int(SR * 0.65), endpoint=False)
    carrier = lowpass(rng.standard_normal(len(t)), 0.05) + 0.25 * np.sin(2 * np.pi * 54 * t)
    pulse = 0.5 + 0.5 * np.sin(2 * np.pi * 26 * t)
    env = np.sin(np.pi * t / 0.65)
    save_wav(os.path.join(out, "sfx_purr.wav"), 0.55 * carrier * pulse * env)

    # 11. sfx_win: warm harp victory arpeggio
    t = np.linspace(0, 1.0, int(SR * 1.0), endpoint=False)
    sig = np.zeros_like(t)
    for idx, f in enumerate([523.25, 659.25, 783.99, 1046.5, 1318.5]):
        st = idx * 0.08
        dt = t - st
        m = dt >= 0
        sig[m] += 0.32 * np.exp(-dt[m] * 3.8) * np.sin(2 * np.pi * f * dt[m])
    save_wav(os.path.join(out, "sfx_win.wav"), sig)

    # 12. bgm_cozy: 8-second seamless gentle music-box lo-fi loop
    dur = 8.0
    t = np.linspace(0, dur, int(SR * dur), endpoint=False)
    sig = np.zeros_like(t)
    # Soft Cmaj7 -> Am7 -> Fmaj7 -> G7 chord pads
    chords = [
        (0.0, [261.63, 329.63, 392.00, 493.88]),
        (2.0, [220.00, 261.63, 329.63, 392.00]),
        (4.0, [174.61, 220.00, 261.63, 329.63]),
        (6.0, [196.00, 246.94, 293.66, 392.00]),
    ]
    for st, freqs in chords:
        dt = t - st
        m = (dt >= 0) & (dt < 2.0)
        env = np.sin(np.pi * dt[m] / 2.0) ** 0.7
        for f in freqs:
            sig[m] += 0.055 * env * np.sin(2 * np.pi * f * dt[m])
    # Gentle kalimba melody
    melody = [
        (0.0, 523.25), (0.5, 659.25), (1.0, 783.99), (1.5, 659.25),
        (2.0, 523.25), (2.5, 493.88), (3.0, 440.00), (3.5, 523.25),
        (4.0, 659.25), (4.5, 587.33), (5.0, 523.25), (5.5, 440.00),
        (6.0, 587.33), (6.5, 659.25), (7.0, 783.99), (7.5, 587.33),
    ]
    for st, f in melody:
        dt = t - st
        m = (dt >= 0) & (dt < 0.7)
        sig[m] += 0.09 * np.exp(-dt[m] * 5.0) * np.sin(2 * np.pi * f * dt[m])
    save_wav(os.path.join(out, "bgm_cozy.wav"), sig)


if __name__ == "__main__":
    generate_items()
    generate_cats()
    generate_shop()
    generate_ui_and_asmr()
    generate_audio()
    print("All cozy sprites and ASMR audio generated successfully!")
