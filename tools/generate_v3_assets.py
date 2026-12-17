"""
Generates CozyCatTidy v3.0 expanded assets:
- 6-zone seamless manor map (2160 x 1840, 3x2 rooms):
  Row 0 (Top):    Zone 4 星空露台 | Zone 3 午后猫咖馆 | Zone 5 和风温泉屋
  Row 1 (Bottom): Zone 2 焦糖烘焙坊 | Zone 1 街角杂货铺 | Zone 6 梦幻游乐花园
- 30 furniture types x 3 GENUINELY DIFFERENT architectural/decorative styles (90 PNGs):
  style 0: 奶油原木风 (Warm Cozy Wood - clean rounded timber & soft cream)
  style 1: 甜心公主风 (Princess Pastel - scalloped lace, ribbons, crown motifs, rose-gold pink)
  style 2: 森系星夜风 (Forest / Starlight - botanical vines, arched filigree, emerald/lavender & moon stars)
- 4 new cats (14 total)
- Construction animation sprites (wooden hammer, puffy dust cloud)
- 6 Cat Wardrobe hats/accessories (transparent overlays)
- 4 Magic Garden crops + hammer/harvest ASMR WAV SFX
"""
import math
import os
import sys
import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(__file__))
from generate_assets import (
    ROOT, OUTLINE, SHADOW_COL, HIGHLIGHT, SR,
    make_canvas, finish, s, rbox, ell, poly, draw_cat_face_badge, draw_paw, draw_full_cat,
    save_wav, lowpass
)

FURN_DIR = os.path.join(ROOT, "textures", "furniture")
WARDROBE_DIR = os.path.join(ROOT, "textures", "wardrobe")
GARDEN_DIR = os.path.join(ROOT, "textures", "garden")
os.makedirs(FURN_DIR, exist_ok=True)
os.makedirs(WARDROBE_DIR, exist_ok=True)
os.makedirs(GARDEN_DIR, exist_ok=True)


# ==================== 1. 6-ZONE SEAMLESS MANOR MAP (2160 x 1840) ====================
def generate_manor_v3():
    out = os.path.join(ROOT, "textures", "shop")
    W, H = 2160, 1840
    img = Image.new("RGBA", (W, H), (255, 245, 232, 255))
    draw = ImageDraw.Draw(img, "RGBA")

    # ---- TOP-LEFT (0..720, 0..920): Zone 4 星空花园露台 ----
    for y in range(0, 480):
        t = y / 480
        draw.line([(0, y), (714, y)], fill=(int(128 + 96 * t), int(142 + 80 * t), int(206 + 34 * t), 255))
    draw.ellipse([96, 72, 180, 156], fill=(255, 244, 186, 255))
    draw.ellipse([122, 62, 198, 138], fill=(146, 158, 214, 255))
    for sx, sy, sr in [(260, 95, 5), (380, 68, 4), (510, 118, 6), (620, 82, 4), (440, 155, 4)]:
        draw.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=(255, 250, 210, 235))
    draw.ellipse([-80, 360, 420, 540], fill=(154, 196, 158, 255))
    draw.ellipse([280, 345, 760, 540], fill=(138, 184, 148, 255))
    draw.rectangle([0, 428, 714, 444], fill=(255, 248, 238, 255), outline=OUTLINE, width=3)
    for fx in range(28, 700, 58):
        draw.rectangle([fx, 434, fx + 18, 520], fill=(255, 248, 238, 255), outline=OUTLINE, width=3)
    draw.rectangle([0, 515, 714, 914], fill=(214, 174, 134, 255))
    for y in range(515, 914, 48):
        draw.line([(0, y), (714, y)], fill=(176, 136, 98, 170), width=3)
    draw.arc([20, 110, 696, 290], 0, 180, fill=OUTLINE, width=3)
    for i in range(9):
        lx = 68 + i * 72
        ly = int(200 + 82 * math.sin(math.pi * (i + 0.5) / 9))
        draw.ellipse([lx - 13, ly - 13, lx + 13, ly + 13], fill=(255, 238, 140, 110))
        draw.ellipse([lx - 7, ly - 7, lx + 7, ly + 7], fill=(255, 244, 178, 255), outline=OUTLINE, width=2)

    # ---- TOP-CENTER (724..1436, 0..920): Zone 3 午后猫咖馆 ----
    for x in range(724, 1436, 56):
        col = (232, 242, 230, 255) if ((x - 724) // 56) % 2 == 0 else (222, 236, 220, 255)
        draw.rectangle([x, 0, min(1436, x + 56), 515], fill=col)
    draw.rounded_rectangle([910, 100, 1250, 410], radius=120, fill=(208, 238, 252, 255), outline=OUTLINE, width=5)
    draw.line([(1080, 100), (1080, 410)], fill=OUTLINE, width=5)
    draw.line([(910, 260), (1250, 260)], fill=OUTLINE, width=5)
    draw.rounded_rectangle([894, 400, 1266, 426], radius=8, fill=(214, 174, 136, 255), outline=OUTLINE, width=4)
    draw.rectangle([724, 456, 1436, 515], fill=(214, 186, 154, 255))
    draw.rectangle([724, 515, 1436, 914], fill=(224, 194, 158, 255))
    for y in range(515, 914, 46):
        draw.line([(724, y), (1436, y)], fill=(192, 158, 122, 160), width=2)

    # ---- TOP-RIGHT (1444..2160, 0..920): Zone 5 和风温泉屋 (Japanese Onsen) ----
    # Warm sakura shoji wall
    draw.rectangle([1444, 0, 2160, 515], fill=(252, 236, 224, 255))
    # Shoji sliding lattice window showing Mount Fuji & sakura sky
    draw.rounded_rectangle([1560, 95, 2040, 415], radius=18, fill=(255, 224, 232, 255), outline=OUTLINE, width=5)
    # Soft pastel mountain silhouette
    draw.polygon([(1640, 410), (1800, 190), (1960, 410)], fill=(168, 186, 214, 255))
    draw.polygon([(1746, 264), (1800, 190), (1854, 264), (1825, 254), (1800, 272), (1775, 254)], fill=(255, 252, 250, 255))
    for sx in range(1640, 2000, 80):
        draw.line([(sx, 95), (sx, 415)], fill=(196, 154, 114, 180), width=3)
    draw.line([(1560, 255), (2040, 255)], fill=(196, 154, 114, 180), width=3)
    # Warm bamboo & stone onsen floor
    draw.rectangle([1444, 515, 2160, 914], fill=(212, 206, 192, 255))
    for ty in range(535, 900, 74):
        for tx in range(1464, 2140, 118):
            ox = tx + (55 if (ty // 74) % 2 else 0)
            draw.rounded_rectangle([ox, ty, min(2150, ox + 102), ty + 58], radius=14,
                                   fill=(226, 220, 208, 255), outline=(176, 168, 154, 150), width=2)

    # ---- BOTTOM-LEFT (0..714, 924..1840): Zone 2 焦糖烘焙坊 ----
    for x in range(0, 714, 60):
        col = (255, 236, 224, 255) if (x // 60) % 2 == 0 else (255, 226, 212, 255)
        draw.rectangle([x, 924, min(714, x + 60), 1440], fill=col)
    for i in range(9):
        ax = i * 80
        col = (162, 222, 200, 255) if i % 2 == 0 else (255, 248, 236, 255)
        draw.rectangle([ax, 924, min(714, ax + 80), 988], fill=col)
        draw.pieslice([ax, 956, ax + 80, 1020], 0, 180, fill=col, outline=OUTLINE, width=3)
    draw.rounded_rectangle([140, 1060, 576, 1340], radius=24, fill=(255, 246, 226, 255), outline=OUTLINE, width=5)
    draw.rounded_rectangle([120, 1332, 596, 1362], radius=10, fill=(238, 198, 156, 255), outline=OUTLINE, width=4)
    tile = 64
    for ty in range(1440, 1840, tile):
        for tx in range(0, 714, tile):
            c = (252, 238, 218, 255) if ((tx // tile + ty // tile) % 2 == 0) else (242, 214, 188, 255)
            draw.rectangle([tx, ty, min(714, tx + tile), min(1840, ty + tile)], fill=c)

    # ---- BOTTOM-CENTER (724..1436, 924..1840): Zone 1 街角杂货铺 (Starter Room!) ----
    for x in range(724, 1436, 60):
        col = (255, 244, 226, 255) if ((x - 724) // 60) % 2 == 0 else (252, 236, 212, 255)
        draw.rectangle([x, 924, min(1436, x + 60), 1440], fill=col)
    for i in range(9):
        ax = 724 + i * 80
        col = (255, 168, 174, 255) if i % 2 == 0 else (255, 248, 236, 255)
        draw.rectangle([ax, 924, min(1436, ax + 80), 988], fill=col)
        draw.pieslice([ax, 956, ax + 80, 1020], 0, 180, fill=col, outline=OUTLINE, width=3)
    draw.rounded_rectangle([870, 1055, 1295, 1345], radius=24, fill=(198, 234, 252, 255), outline=OUTLINE, width=5)
    draw.polygon([(880, 1065), (1030, 1065), (960, 1335), (880, 1335)], fill=(255, 255, 240, 72))
    draw.line([(1082, 1055), (1082, 1345)], fill=OUTLINE, width=5)
    draw.line([(870, 1200), (1295, 1200)], fill=OUTLINE, width=5)
    draw.rounded_rectangle([850, 1336, 1315, 1366], radius=10, fill=(238, 204, 166, 255), outline=OUTLINE, width=4)
    draw.rectangle([724, 1440, 1436, 1840], fill=(228, 192, 152, 255))
    for y in range(1440, 1840, 50):
        draw.line([(724, y), (1436, y)], fill=(196, 154, 114, 165), width=3)

    # ---- BOTTOM-RIGHT (1444..2160, 924..1840): Zone 6 梦幻游乐花园 (Dreamy Cat Playground) ----
    # Sunny blue sky with rainbow arch
    for y in range(924, 1400):
        t = (y - 924) / 476
        draw.line([(1444, y), (2160, y)], fill=(int(184 + 54 * t), int(230 + 18 * t), int(252), 255))
    # Soft pastel rainbow
    rb_cols = [(255, 174, 184, 180), (255, 218, 148, 180), (178, 232, 186, 180), (174, 216, 252, 180)]
    for i, rc in enumerate(rb_cols):
        pad = i * 18
        draw.arc([1510 + pad, 1020 + pad, 2090 - pad, 1560 - pad], 180, 360, fill=rc, width=18)
    # Lush sunlit grass lawn & winding stepping stones
    draw.rectangle([1444, 1390, 2160, 1840], fill=(176, 224, 156, 255))
    draw.ellipse([1520, 1470, 2080, 1790], fill=(194, 234, 168, 255))
    # Cute stepping stone path
    for px, py in [(1520, 1630), (1630, 1660), (1750, 1640), (1870, 1665), (1990, 1630)]:
        draw.ellipse([px - 36, py - 20, px + 36, py + 20], fill=(246, 236, 216, 255), outline=OUTLINE, width=3)

    # ---- Architectural Dividers & Archways ----
    for vx in [710, 1430]:
        draw.rectangle([vx, 0, vx + 20, H], fill=(214, 176, 138, 255), outline=OUTLINE, width=4)
        draw.rounded_rectangle([vx - 16, 1560, vx + 36, 1690], radius=14, fill=(255, 232, 196, 255), outline=OUTLINE, width=4)
        draw.rounded_rectangle([vx - 16, 640, vx + 36, 770], radius=14, fill=(255, 232, 196, 255), outline=OUTLINE, width=4)
    draw.rectangle([0, 910, W, 930], fill=(214, 176, 138, 255), outline=OUTLINE, width=4)

    img.save(os.path.join(out, "bg_manor_v3.png"), "PNG")


# ==================== 2. GENUINELY DISTINCT 3-STYLE FURNITURE GENERATOR ====================
PALETTES = {
    0: {  # 奶油原木风 Cozy Timber
        "main": (236, 194, 148, 255),
        "light": (255, 246, 228, 255),
        "accent": (244, 166, 128, 255),
        "trim": (196, 148, 102, 255),
        "glass": (214, 242, 252, 225),
    },
    1: {  # 甜心公主风 Princess Pastel
        "main": (255, 192, 212, 255),
        "light": (255, 244, 248, 255),
        "accent": (255, 216, 118, 255),
        "trim": (242, 136, 166, 255),
        "glass": (252, 232, 246, 225),
    },
    2: {  # 森系星夜风 Forest / Starlight
        "main": (146, 196, 164, 255),
        "light": (238, 248, 236, 255),
        "accent": (188, 166, 238, 255),
        "trim": (98, 148, 122, 255),
        "glass": (212, 236, 244, 225),
    },
}


def draw_style_ornament(draw, style, cx, top_y, sc):
    """Adds distinct architectural silhouette ornaments per style!"""
    if style == 1:
        # Princess tiny golden crown + ribbon bow
        poly(draw, [(cx - 18, top_y + 2), (cx - 14, top_y - 14), (cx - 6, top_y - 5),
                    (cx, top_y - 18), (cx + 6, top_y - 5), (cx + 14, top_y - 14), (cx + 18, top_y + 2)],
             fill=(255, 214, 92, 255), outline=OUTLINE, width=3, scale=sc)
    elif style == 2:
        # Forest botanical leaf + star pendant
        ell(draw, (cx - 22, top_y - 12, cx - 2, top_y + 4), fill=(124, 198, 132, 255), width=2.8, scale=sc)
        ell(draw, (cx + 2, top_y - 12, cx + 22, top_y + 4), fill=(124, 198, 132, 255), width=2.8, scale=sc)
        ell(draw, (cx - 8, top_y - 16, cx + 8, top_y), fill=(255, 234, 126, 255), width=2.5, scale=sc)


def draw_furniture_variant(furn_id, style, w, h, kind):
    p = PALETTES[style]
    img, draw, sc = make_canvas(w, h, 2)
    # Soft floor shadow
    ell(draw, (w * 0.08, h * 0.84, w * 0.92, h * 0.97), fill=SHADOW_COL, outline=None, scale=sc)

    if kind == "counter":
        # Style 0: Rounded wood counter; Style 1: Scalloped princess reception; Style 2: Botanical arch desk
        rbox(draw, (22, 52, w - 22, h - 18), 16 if style == 0 else (28 if style == 1 else 10), fill=p["main"], width=4, scale=sc)
        rbox(draw, (12, 34, w - 12, 62), 12, fill=p["light"], width=4, scale=sc)
        if style == 1:
            for sx in range(30, w - 40, 34):
                ell(draw, (sx, 54, sx + 34, 78), fill=p["trim"], width=3, scale=sc)
        elif style == 2:
            rbox(draw, (38, 76, w - 38, h - 32), 16, fill=p["trim"], width=3, scale=sc)
        draw_cat_face_badge(draw, w * 0.34, h * 0.62, 22, fur=p["light"], scale=sc)
        rbox(draw, (w * 0.62, 10, w * 0.86, 44), 10, fill=p["accent"], width=3.5, scale=sc)
        draw_style_ornament(draw, style, w * 0.74, 14, sc)

    elif kind == "rug":
        if style == 0:
            ell(draw, (14, 14, w - 14, h - 12), fill=p["main"], width=4.5, scale=sc)
            ell(draw, (34, 26, w - 34, h - 24), fill=p["light"], outline=p["trim"], width=3, scale=sc)
        elif style == 1:
            # Frilly scalloped heart/flower princess rug
            for i in range(12):
                ang = i * math.pi * 2 / 12
                rx = w / 2 + math.cos(ang) * (w * 0.41)
                ry = h / 2 + math.sin(ang) * (h * 0.34)
                ell(draw, (rx - 26, ry - 20, rx + 26, ry + 20), fill=p["trim"], width=3.5, scale=sc)
            ell(draw, (28, 20, w - 28, h - 20), fill=p["main"], width=4, scale=sc)
            ell(draw, (52, 30, w - 52, h - 30), fill=p["light"], width=3, scale=sc)
        else:
            # Woven rectangular starlight carpet with tassels
            rbox(draw, (20, 18, w - 20, h - 16), 14, fill=p["main"], width=4.5, scale=sc)
            rbox(draw, (38, 30, w - 38, h - 28), 8, fill=p["light"], outline=p["accent"], width=3.5, scale=sc)
        draw_paw(draw, w / 2, h / 2, 22, color=p["accent"], scale=sc)

    elif kind == "tower":
        # Cat tree / playground tower / tall cabinet
        rbox(draw, (26, h - 46, w - 26, h - 16), 12, fill=p["main"], width=4, scale=sc)
        if style == 0:
            rbox(draw, (w * 0.44, 86, w * 0.56, h - 42), 6, fill=p["trim"], width=4, scale=sc)
            rbox(draw, (22, h * 0.48, w * 0.62, h * 0.57), 12, fill=p["light"], width=4, scale=sc)
            rbox(draw, (w * 0.4, h * 0.62, w - 22, h * 0.71), 12, fill=p["accent"], width=4, scale=sc)
            rbox(draw, (w * 0.24, 42, w * 0.76, 94), 22, fill=p["light"], width=4, scale=sc)
        elif style == 1:
            # Castle tower with twin turrets
            rbox(draw, (w * 0.34, 70, w * 0.66, h - 42), 14, fill=p["light"], width=4, scale=sc)
            poly(draw, [(w * 0.28, 76), (w * 0.5, 18), (w * 0.72, 76)], fill=p["trim"], outline=OUTLINE, width=4, scale=sc)
            ell(draw, (w * 0.38, 120, w * 0.62, 165), fill=p["accent"], width=3.5, scale=sc)
            rbox(draw, (20, h * 0.56, w - 20, h * 0.65), 14, fill=p["main"], width=4, scale=sc)
        else:
            # Natural tree-branch cat condo
            rbox(draw, (w * 0.43, 90, w * 0.57, h - 42), 8, fill=(148, 108, 78, 255), width=4, scale=sc)
            ell(draw, (22, 34, w - 22, 126), fill=p["main"], width=4, scale=sc)
            ell(draw, (w * 0.3, 60, w * 0.7, 114), fill=p["light"], width=3.5, scale=sc)
            ell(draw, (26, h * 0.52, w * 0.65, h * 0.66), fill=p["accent"], width=3.5, scale=sc)
        draw_style_ornament(draw, style, w / 2, 34, sc)

    elif kind == "shelf":
        # Bookshelf / Display case / Bakery showcase / Oven / Bookwall
        top_r = 16 if style == 0 else (34 if style == 1 else 60)
        rbox(draw, (18, 24, w - 18, h - 18), top_r, fill=p["main"], width=4.5, scale=sc)
        rows = 3 if h >= 210 else 2
        row_h = (h - 76) / rows
        for r in range(rows):
            ry = 40 + r * row_h
            rbox(draw, (32, ry, w - 32, ry + row_h - 12), 10, fill=p["glass"] if r == 0 else p["light"], width=3, scale=sc)
            # Decorative cute goodies inside
            for c_i in range(3):
                gx = 46 + c_i * ((w - 110) / 2.2)
                gcol = [p["accent"], p["trim"], (255, 224, 128, 255)][(r + c_i) % 3]
                ell(draw, (gx, ry + 8, gx + 28, ry + row_h - 18), fill=gcol, width=2.5, scale=sc)
        draw_style_ornament(draw, style, w / 2, 26, sc)

    elif kind == "seating":
        # Sofa / Tea table / Swing / Tatami / Carousel bed
        if style == 0:
            rbox(draw, (26, 36, w - 26, h - 22), 22, fill=p["main"], width=4, scale=sc)
            rbox(draw, (14, 72, 50, h - 18), 14, fill=p["trim"], width=4, scale=sc)
            rbox(draw, (w - 50, 72, w - 14, h - 18), 14, fill=p["trim"], width=4, scale=sc)
            rbox(draw, (44, 86, w - 44, h - 24), 14, fill=p["light"], width=3.5, scale=sc)
        elif style == 1:
            # Tufted shell-back princess lounge
            for i in range(5):
                sx = 34 + i * ((w - 108) / 4)
                ell(draw, (sx, 28, sx + 42, 110), fill=p["main"], width=3.5, scale=sc)
            rbox(draw, (24, 78, w - 24, h - 22), 26, fill=p["light"], width=4, scale=sc)
            ell(draw, (w * 0.35, 62, w * 0.65, 102), fill=p["accent"], width=3, scale=sc)
        else:
            # Cozy rattan hanging pod / botanical daybed
            ell(draw, (20, 24, w - 20, h - 20), fill=p["main"], width=4.5, scale=sc)
            ell(draw, (38, 46, w - 38, h - 32), fill=p["light"], width=3.5, scale=sc)
            ell(draw, (w * 0.34, h * 0.45, w * 0.66, h * 0.72), fill=p["accent"], width=3, scale=sc)
        draw_style_ornament(draw, style, w / 2, 30, sc)

    elif kind == "water":
        # Onsen hot spring bath / Koi fountain / Fish splash pool
        ell(draw, (16, h * 0.44, w - 16, h * 0.9), fill=p["main"], width=4.5, scale=sc)
        ell(draw, (30, h * 0.52, w - 30, h * 0.82), fill=(138, 214, 248, 255), width=3.5, scale=sc)
        if style == 0:
            # Classic wooden tub + rising warm steam wisps
            rbox(draw, (w * 0.43, h * 0.22, w * 0.57, h * 0.64), 8, fill=p["light"], width=3.5, scale=sc)
            ell(draw, (w * 0.32, h * 0.24, w * 0.68, h * 0.42), fill=p["glass"], width=3, scale=sc)
        elif style == 1:
            # Princess swan/shell marble fountain
            ell(draw, (w * 0.28, h * 0.2, w * 0.72, h * 0.56), fill=p["light"], width=3.5, scale=sc)
            draw_cat_face_badge(draw, w * 0.5, h * 0.36, 18, fur=p["main"], scale=sc)
        else:
            # Zen bamboo spout + lotus flower
            rbox(draw, (w * 0.62, h * 0.18, w * 0.78, h * 0.66), 6, fill=p["trim"], width=3.5, scale=sc)
            ell(draw, (w * 0.28, h * 0.58, w * 0.52, h * 0.76), fill=(255, 174, 198, 255), width=3, scale=sc)
        draw_style_ornament(draw, style, w / 2, h * 0.2, sc)

    elif kind == "lamp":
        # Hanging lamp / Bakery sign / Sakura lantern
        draw.line([(s(w / 2, sc), 0), (s(w / 2, sc), s(46, sc))], fill=OUTLINE, width=s(4, sc))
        ell(draw, (w * 0.14, h * 0.42, w * 0.86, h * 0.94), fill=(255, 240, 170, 105), outline=None, scale=sc)
        if style == 0:
            poly(draw, [(w * 0.3, 42), (w * 0.7, 42), (w * 0.84, 96), (w * 0.16, 96)], fill=p["main"], outline=OUTLINE, width=4, scale=sc)
        elif style == 1:
            # Chandelier / Ribbon dome lamp
            ell(draw, (w * 0.2, 34, w * 0.8, 102), fill=p["main"], width=4, scale=sc)
            ell(draw, (w * 0.38, 86, w * 0.62, 114), fill=p["accent"], width=3, scale=sc)
        else:
            # Starlight lantern
            rbox(draw, (w * 0.26, 36, w * 0.74, 104), 22, fill=p["light"], width=4, scale=sc)
            ell(draw, (w * 0.38, 56, w * 0.62, 84), fill=p["accent"], width=3, scale=sc)
        draw_style_ornament(draw, style, w / 2, 38, sc)

    elif kind == "tent":
        # Glamping tent / Greenhouse / Playground carousel / Slide
        if style == 0:
            poly(draw, [(w / 2, 22), (20, h - 22), (w - 20, h - 22)], fill=p["light"], outline=OUTLINE, width=4.5, scale=sc)
            poly(draw, [(w / 2, 74), (w * 0.32, h - 22), (w * 0.68, h - 22)], fill=p["trim"], outline=OUTLINE, width=4, scale=sc)
        elif style == 1:
            # Striped pastel circus/carousel pavilion
            rbox(draw, (28, 72, w - 28, h - 22), 18, fill=p["light"], width=4, scale=sc)
            poly(draw, [(w / 2, 18), (16, 82), (w - 16, 82)], fill=p["main"], outline=OUTLINE, width=4.5, scale=sc)
            rbox(draw, (w * 0.38, 102, w * 0.62, h - 22), 16, fill=p["trim"], width=3.5, scale=sc)
        else:
            # Glass dome conservatory / star dome
            ell(draw, (22, 30, w - 22, h - 10), fill=p["glass"], width=4.5, scale=sc)
            rbox(draw, (22, h * 0.62, w - 22, h - 20), 12, fill=p["main"], width=4, scale=sc)
            ell(draw, (w * 0.32, h * 0.32, w * 0.68, h * 0.66), fill=p["accent"], width=3, scale=sc)
        draw_style_ornament(draw, style, w / 2, 24, sc)

    else:  # "plant" / vinyl / decor
        if style == 0:
            ell(draw, (w * 0.32, 18, w * 0.68, h * 0.6), fill=(124, 198, 136, 255), width=4, scale=sc)
            ell(draw, (w * 0.14, 44, w * 0.5, h * 0.62), fill=(148, 216, 152, 255), width=4, scale=sc)
            ell(draw, (w * 0.5, 44, w * 0.86, h * 0.62), fill=(148, 216, 152, 255), width=4, scale=sc)
            poly(draw, [(w * 0.24, h * 0.56), (w * 0.76, h * 0.56), (w * 0.68, h - 18), (w * 0.32, h - 18)],
                 fill=p["accent"], outline=OUTLINE, width=4, scale=sc)
        elif style == 1:
            # Rose bouquet in ornate pink pedestal urn
            for dx, dy in [(-24, 48), (24, 48), (0, 30)]:
                ell(draw, (w / 2 + dx - 22, dy, w / 2 + dx + 22, dy + 42), fill=(255, 154, 182, 255), width=3.5, scale=sc)
            rbox(draw, (w * 0.28, h * 0.54, w * 0.72, h - 18), 22, fill=p["light"], width=4, scale=sc)
            draw_paw(draw, w / 2, h * 0.72, 14, color=p["trim"], scale=sc)
        else:
            # Glowing bonsai / bamboo terrarium
            ell(draw, (w * 0.22, 22, w * 0.78, h * 0.64), fill=p["main"], width=4, scale=sc)
            ell(draw, (w * 0.34, 38, w * 0.66, h * 0.56), fill=(255, 232, 142, 255), width=3, scale=sc)
            rbox(draw, (w * 0.24, h * 0.6, w * 0.76, h - 18), 14, fill=p["trim"], width=4, scale=sc)
        draw_style_ornament(draw, style, w / 2, 24, sc)

    finish(img, w, h, os.path.join(FURN_DIR, f"{furn_id}_s{style}.png"))


FURN_SPECS = [
    # Zone 1: Shop (6)
    ("furn_counter", 320, 170, "counter"),
    ("furn_rug", 320, 120, "rug"),
    ("furn_cat_tree", 210, 270, "tower"),
    ("furn_shelf", 190, 240, "shelf"),
    ("furn_plant", 150, 190, "plant"),
    ("furn_lamp", 140, 150, "lamp"),
    # Zone 2: Bakery (5)
    ("furn_bakery_case", 240, 175, "shelf"),
    ("furn_oven", 190, 210, "shelf"),
    ("furn_tea_table", 220, 155, "seating"),
    ("furn_bakery_sign", 170, 120, "lamp"),
    ("furn_cake_stand", 160, 185, "plant"),
    # Zone 3: Cafe (5)
    ("furn_coffee_bar", 280, 165, "counter"),
    ("furn_sofa", 240, 155, "seating"),
    ("furn_vinyl", 160, 180, "plant"),
    ("furn_bookwall", 200, 235, "shelf"),
    ("furn_cafe_rug", 280, 115, "rug"),
    # Zone 4: Terrace (5)
    ("furn_swing", 210, 220, "seating"),
    ("furn_fountain", 220, 175, "water"),
    ("furn_greenhouse", 210, 215, "tent"),
    ("furn_tent", 230, 200, "tent"),
    ("furn_fairy_lantern", 150, 160, "lamp"),
    # Zone 5: Japanese Onsen (5)
    ("furn_onsen_pool", 270, 185, "water"),
    ("furn_tatami", 240, 150, "seating"),
    ("furn_sakura_lantern", 150, 175, "lamp"),
    ("furn_wooden_tub", 190, 165, "water"),
    ("furn_bonsai", 160, 195, "plant"),
    # Zone 6: Dreamy Playground (4)
    ("furn_ferris_tower", 220, 260, "tower"),
    ("furn_rainbow_slide", 240, 190, "tent"),
    ("furn_carousel_bed", 230, 200, "tent"),
    ("furn_splash_pool", 240, 165, "water"),
]


def generate_all_3_style_furniture():
    for fid, w, h, kind in FURN_SPECS:
        for st in (0, 1, 2):
            draw_furniture_variant(fid, st, w, h, kind)


# ==================== 3. 4 NEW CATS + CONSTRUCTION + WARDROBE + GARDEN ====================
def generate_extras():
    # 4 new cats (14 total)
    cats_out = os.path.join(ROOT, "textures", "cats")
    draw_full_cat(os.path.join(cats_out, "cat_sakura.png"), (255, 218, 228, 255), (255, 250, 252, 255),
                  (244, 156, 178, 255), accessory="bow")
    draw_full_cat(os.path.join(cats_out, "cat_shiba_cat.png"), (246, 188, 118, 255), (255, 248, 236, 255),
                  (255, 178, 178, 255))
    draw_full_cat(os.path.join(cats_out, "cat_golden.png"), (255, 214, 128, 255), (255, 248, 224, 255),
                  (255, 182, 184, 255), stripe_col=(224, 162, 74, 255), accessory="bow")
    draw_full_cat(os.path.join(cats_out, "cat_mint.png"), (174, 226, 212, 255), (244, 254, 250, 255),
                  (255, 186, 194, 255))

    # Construction Hammer & Puffy Dust Cloud (Homescapes build animation!)
    asmr_out = os.path.join(ROOT, "textures", "asmr")
    img, draw, sc = make_canvas(130, 130, 3)
    rbox(draw, (56, 48, 76, 122), 8, fill=(224, 178, 124, 255), width=4, scale=sc)
    rbox(draw, (22, 16, 108, 56), 14, fill=(255, 194, 98, 255), width=4, scale=sc)
    rbox(draw, (22, 22, 36, 50), 6, fill=(246, 148, 112, 255), width=3, scale=sc)
    rbox(draw, (94, 22, 108, 50), 6, fill=(246, 148, 112, 255), width=3, scale=sc)
    finish(img, 130, 130, os.path.join(asmr_out, "build_hammer.png"))

    img, draw, sc = make_canvas(140, 110, 2)
    for cx, cy, rx, ry in [(42, 62, 30, 26), (72, 46, 36, 32), (102, 64, 28, 24), (68, 70, 38, 26)]:
        ell(draw, (cx - rx, cy - ry, cx + rx, cy + ry), fill=(255, 250, 240, 230), outline=None, scale=sc)
    finish(img, 140, 110, os.path.join(asmr_out, "build_dust.png"))

    # 6 Cat Wardrobe Hats (100x70 transparent overlays positioned on cat's head!)
    # 1. Crown
    img, draw, sc = make_canvas(100, 70, 3)
    poly(draw, [(16, 56), (12, 18), (34, 34), (50, 10), (66, 34), (88, 18), (84, 56)],
         fill=(255, 214, 86, 255), outline=OUTLINE, width=3.5, scale=sc)
    ell(draw, (44, 34, 56, 46), fill=(246, 102, 126, 255), width=2, scale=sc)
    finish(img, 100, 70, os.path.join(WARDROBE_DIR, "hat_crown.png"))

    # 2. Chef Hat
    img, draw, sc = make_canvas(100, 70, 3)
    ell(draw, (20, 10, 52, 42), fill=(255, 253, 248, 255), width=3.5, scale=sc)
    ell(draw, (48, 10, 80, 42), fill=(255, 253, 248, 255), width=3.5, scale=sc)
    ell(draw, (32, 4, 68, 38), fill=(255, 253, 248, 255), width=3.5, scale=sc)
    rbox(draw, (24, 34, 76, 58), 8, fill=(255, 248, 236, 255), width=3.5, scale=sc)
    finish(img, 100, 70, os.path.join(WARDROBE_DIR, "hat_chef.png"))

    # 3. Pastel Beret
    img, draw, sc = make_canvas(100, 70, 3)
    ell(draw, (14, 16, 86, 58), fill=(255, 142, 162, 255), width=3.5, scale=sc)
    rbox(draw, (46, 8, 54, 22), 3, fill=OUTLINE, outline=None, scale=sc)
    finish(img, 100, 70, os.path.join(WARDROBE_DIR, "hat_beret.png"))

    # 4. Flower Wreath
    img, draw, sc = make_canvas(100, 70, 3)
    for fx, fy, col in [(22, 42, (255, 168, 188, 255)), (40, 34, (255, 222, 118, 255)),
                        (60, 34, (198, 178, 248, 255)), (78, 42, (152, 220, 172, 255))]:
        ell(draw, (fx - 12, fy - 12, fx + 12, fy + 12), fill=col, width=3, scale=sc)
        ell(draw, (fx - 4, fy - 4, fx + 4, fy + 4), fill=(255, 250, 220, 255), outline=None, scale=sc)
    finish(img, 100, 70, os.path.join(WARDROBE_DIR, "hat_flower.png"))

    # 5. Cool Sunglasses
    img, draw, sc = make_canvas(100, 70, 3)
    rbox(draw, (12, 22, 46, 52), 10, fill=(68, 58, 72, 245), width=3.5, scale=sc)
    rbox(draw, (54, 22, 88, 52), 10, fill=(68, 58, 72, 245), width=3.5, scale=sc)
    draw.line([(s(44, sc), s(34, sc)), (s(56, sc), s(34, sc))], fill=OUTLINE, width=s(4, sc))
    finish(img, 100, 70, os.path.join(WARDROBE_DIR, "hat_shades.png"))

    # 6. Star Wizard Hat
    img, draw, sc = make_canvas(100, 70, 3)
    ell(draw, (10, 44, 90, 64), fill=(142, 128, 214, 255), width=3.5, scale=sc)
    poly(draw, [(22, 50), (50, 4), (78, 50)], fill=(158, 142, 226, 255), outline=OUTLINE, width=3.5, scale=sc)
    ell(draw, (44, 28, 56, 40), fill=(255, 226, 106, 255), outline=None, scale=sc)
    finish(img, 100, 70, os.path.join(WARDROBE_DIR, "hat_wizard.png"))

    # Magic Garden Pot & 4 Crops (120x120)
    crops = [
        ("crop_catnip", (134, 214, 146, 255), (178, 238, 178, 255)),
        ("crop_berry", (246, 108, 126, 255), (255, 168, 182, 255)),
        ("crop_sunflower", (255, 206, 76, 255), (154, 98, 62, 255)),
        ("crop_starflower", (196, 168, 246, 255), (255, 238, 146, 255)),
    ]
    for cname, c1, c2 in crops:
        img, draw, sc = make_canvas(120, 120, 3)
        ell(draw, (24, 96, 96, 114), fill=SHADOW_COL, outline=None, scale=sc)
        # Stem & leaves
        draw.line([(s(60, sc), s(44, sc)), (s(60, sc), s(74, sc))], fill=(96, 168, 104, 255), width=s(6, sc))
        ell(draw, (32, 48, 58, 66), fill=(124, 196, 132, 255), width=3, scale=sc)
        ell(draw, (62, 48, 88, 66), fill=(124, 196, 132, 255), width=3, scale=sc)
        # Flower / fruit bloom
        ell(draw, (38, 14, 82, 54), fill=c1, width=3.5, scale=sc)
        ell(draw, (48, 24, 72, 44), fill=c2, width=2.5, scale=sc)
        # Terracotta pot
        poly(draw, [(32, 68), (88, 68), (78, 108), (42, 108)], fill=(232, 152, 112, 255), outline=OUTLINE, width=3.5, scale=sc)
        rbox(draw, (26, 62, 94, 74), 6, fill=(246, 170, 128, 255), width=3.5, scale=sc)
        finish(img, 120, 120, os.path.join(GARDEN_DIR, f"{cname}.png"))

    # Sprout stage
    img, draw, sc = make_canvas(120, 120, 3)
    ell(draw, (24, 96, 96, 114), fill=SHADOW_COL, outline=None, scale=sc)
    ell(draw, (42, 46, 62, 64), fill=(142, 214, 138, 255), width=3, scale=sc)
    ell(draw, (58, 46, 78, 64), fill=(142, 214, 138, 255), width=3, scale=sc)
    poly(draw, [(32, 68), (88, 68), (78, 108), (42, 108)], fill=(232, 152, 112, 255), outline=OUTLINE, width=3.5, scale=sc)
    rbox(draw, (26, 62, 94, 74), 6, fill=(246, 170, 128, 255), width=3.5, scale=sc)
    finish(img, 120, 120, os.path.join(GARDEN_DIR, "crop_sprout.png"))

    # Audio: Wooden Hammer Tap SFX & Harvest Sparkle SFX
    audio_out = os.path.join(ROOT, "audio")
    rng = np.random.default_rng(77)
    t = np.linspace(0, 0.14, int(SR * 0.14), endpoint=False)
    ham = np.exp(-t * 42) * (0.65 * np.sin(2 * np.pi * 190 * t) + 0.35 * np.sin(2 * np.pi * 430 * t))
    ham += lowpass(rng.standard_normal(len(t)), 0.3) * np.exp(-t * 85) * 0.3
    save_wav(os.path.join(audio_out, "sfx_hammer.wav"), ham * 0.9)

    t2 = np.linspace(0, 0.45, int(SR * 0.45), endpoint=False)
    harv = np.zeros_like(t2)
    for i, f in enumerate([659.25, 880.0, 1174.66]):
        st = i * 0.06
        dt = t2 - st
        m = dt >= 0
        harv[m] += 0.38 * np.exp(-dt[m] * 7.5) * np.sin(2 * np.pi * f * dt[m])
    save_wav(os.path.join(audio_out, "sfx_harvest.wav"), harv)


if __name__ == "__main__":
    generate_manor_v3()
    generate_all_3_style_furniture()
    generate_extras()
    print("v3.0 assets generated: 6-zone manor, 90 distinct furniture variants, 4 new cats, 6 hats, 5 garden sprites & 2 SFX!")
