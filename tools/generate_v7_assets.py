"""
CozyCatTidy v7.0 Mega Manor Expansion Asset Generator:
1. 12-Zone Seamless Architectural Manor (`bg_manor_v7.png`, 2160x2070 supersampled from 2880x2760):
   - Composites the existing handcrafted 6-room `bg_manor_v3.png` into the bottom-left 3x2 block.
   - Adds 6 brand-new architectural rooms:
     - 1F Col 4: Zone 7  鲜花暖房 (Victorian Flower Greenhouse)
     - 2F Col 4: Zone 8  魔法书屋 (Cozy Cat Library)
     - 3F Col 1: Zone 9  音乐琴房 (Grand Music Room)
     - 3F Col 2: Zone 10 奶油画室 (Sunlit Art Studio)
     - 3F Col 3: Zone 11 星空影院 (Starlight Cinema)
     - 3F Col 4: Zone 12 观星阁楼 (Celestial Observatory)
2. 30 Brand-New Bespoke Furniture Pieces x 3 Distinct Styles = 90 PNGs (`textures/furniture/*_s{0,1,2}.png`).
3. 6 Brand-New Collectible Cats = 6 PNGs (`textures/cats/cat_*.png`).
"""
import math
import os
import sys
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(__file__))
from generate_assets import (
    ROOT, OUTLINE, SHADOW_COL, HIGHLIGHT,
    make_canvas, finish, s, rbox, ell, poly, draw_cat_face_badge, draw_paw, draw_full_cat,
)
from generate_v4_assets import draw_curtains, draw_wainscoting, draw_wall_frame

SHOP_DIR = os.path.join(ROOT, "textures", "shop")
FURN_DIR = os.path.join(ROOT, "textures", "furniture")
CAT_DIR = os.path.join(ROOT, "textures", "cats")
for d in (SHOP_DIR, FURN_DIR, CAT_DIR):
    os.makedirs(d, exist_ok=True)


# 3 Cohesive Style Palettes (Cream Wood / Sweet Princess / Forest Starlight)
STYLE_PAL = [
    {  # s0: 奶油原木
        "wood": (228, 190, 148, 255),
        "wood_dk": (190, 146, 102, 255),
        "accent": (248, 174, 162, 255),
        "fabric": (255, 244, 224, 255),
        "trim": (255, 214, 118, 255),
        "glow": (255, 236, 164, 255),
    },
    {  # s1: 甜心公主
        "wood": (255, 214, 228, 255),
        "wood_dk": (236, 158, 184, 255),
        "accent": (255, 134, 168, 255),
        "fabric": (255, 246, 250, 255),
        "trim": (255, 218, 102, 255),
        "glow": (255, 216, 236, 255),
    },
    {  # s2: 森系星夜
        "wood": (162, 198, 168, 255),
        "wood_dk": (110, 152, 126, 255),
        "accent": (168, 150, 224, 255),
        "fabric": (236, 246, 238, 255),
        "trim": (255, 228, 128, 255),
        "glow": (208, 228, 255, 255),
    },
]


def draw_style_crest(draw, cx, cy, st, sc):
    """Distinct silhouette motif per style: s0 paw/wood, s1 crown, s2 crescent/leaf."""
    if st == 0:
        draw_paw(draw, cx, cy, 10, color=(204, 152, 110, 255), scale=sc)
    elif st == 1:
        poly(draw, [(cx - 12, cy + 6), (cx - 10, cy - 8), (cx - 4, cy), (cx, cy - 11),
                    (cx + 4, cy), (cx + 10, cy - 8), (cx + 12, cy + 6)],
             fill=(255, 214, 96, 255), outline=OUTLINE, width=2.4, scale=sc)
    else:
        ell(draw, (cx - 10, cy - 10, cx + 10, cy + 10), fill=(255, 232, 128, 255), width=2.4, scale=sc)
        ell(draw, (cx - 4, cy - 12, cx + 12, cy + 6), fill=(116, 152, 128, 255), outline=None, scale=sc)


# ==================== 1. 12-ZONE ARCHITECTURAL MANOR (4x3) ====================
def generate_manor_v7():
    W, H = 2880, 2760
    img = Image.new("RGBA", (W, H), (255, 245, 232, 255))

    # Paste existing crisp 3x2 manor (2160x1840) seamlessly into bottom-left (0, 920)
    old_path = os.path.join(SHOP_DIR, "bg_manor_v3.png")
    if os.path.exists(old_path):
        old = Image.open(old_path).convert("RGBA")
        if old.size != (2160, 1840):
            old = old.resize((2160, 1840), Image.Resampling.LANCZOS)
        img.paste(old, (0, 920))

    draw = ImageDraw.Draw(img, "RGBA")

    # ---- 3F COL 0 (0..714, 0..914): Zone 9 🎵 音乐琴房 (Music Room) ----
    for x in range(0, 714, 58):
        c = (252, 238, 232, 255) if (x // 58) % 2 == 0 else (246, 228, 222, 255)
        draw.rectangle([x, 0, min(714, x + 58), 515], fill=c)
    draw_wainscoting(draw, 0, 714, 434, 515, (226, 190, 160, 255), (242, 210, 182, 255))
    # Grand acoustic tall arched window with rose-gold curtains
    draw.rounded_rectangle([180, 92, 534, 408], radius=140, fill=(214, 236, 252, 255), outline=OUTLINE, width=5)
    draw.polygon([(195, 114), (350, 114), (270, 398), (195, 398)], fill=(255, 255, 242, 80))
    draw.line([(357, 92), (357, 408)], fill=OUTLINE, width=5)
    draw.line([(180, 256), (534, 256)], fill=OUTLINE, width=5)
    draw_curtains(draw, 180, 108, 534, 394, (238, 174, 186, 242), (255, 218, 116, 255))
    draw_wall_frame(draw, 86, 216, 68, 84, (214, 172, 128, 255), (255, 246, 236, 255), "sun")
    draw_wall_frame(draw, 628, 216, 68, 84, (214, 172, 128, 255), (255, 246, 236, 255), "paw")
    # Concert polished oak floor
    draw.rectangle([0, 515, 714, 914], fill=(224, 182, 140, 255))
    for y in range(515, 914, 42):
        draw.line([(0, y), (714, y)], fill=(188, 146, 106, 155), width=2)
        for x in range((y // 42 % 2) * 84, 714, 168):
            draw.line([(x, y), (x, y + 42)], fill=(188, 146, 106, 95), width=2)

    # ---- 3F COL 1 (724..1436, 0..914): Zone 10 🎨 奶油画室 (Sunlit Art Studio) ----
    draw.rectangle([724, 0, 1436, 515], fill=(254, 249, 238, 255))
    # Subtle soft pastel brick lines
    for by in range(44, 440, 48):
        draw.line([(724, by), (1436, by)], fill=(238, 224, 206, 140), width=2)
    draw_wainscoting(draw, 724, 1436, 442, 515, (232, 208, 182, 255), (246, 228, 204, 255))
    # Giant slanted atelier skylight window!
    draw.polygon([(830, 52), (1330, 52), (1285, 360), (875, 360)], fill=(208, 240, 255, 255), outline=OUTLINE)
    draw.line([(830, 52), (1330, 52), (1285, 360), (875, 360), (830, 52)], fill=OUTLINE, width=5)
    for mx in [995, 1165]:
        draw.line([(mx, 52), (mx, 360)], fill=OUTLINE, width=4)
    draw.line([(854, 206), (1306, 206)], fill=OUTLINE, width=4)
    # Pinned colorful watercolor sketches on side walls
    for px, py, col in [(786, 190, (255, 198, 212, 255)), (792, 290, (192, 234, 212, 255)),
                        (1372, 186, (255, 230, 168, 255)), (1366, 286, (208, 202, 246, 255))]:
        draw.rounded_rectangle([px - 32, py - 36, px + 32, py + 36], radius=6, fill=(255, 255, 255, 255), outline=OUTLINE, width=3)
        draw.rounded_rectangle([px - 24, py - 28, px + 24, py + 24], radius=4, fill=col)
    # Warm studio timber floor with cute pastel paint speckles
    draw.rectangle([724, 515, 1436, 914], fill=(236, 212, 182, 255))
    for y in range(515, 914, 48):
        draw.line([(724, y), (1436, y)], fill=(204, 176, 146, 140), width=2)
    for sx, sy, sc_col in [(860, 620, (255, 166, 186, 175)), (1180, 690, (156, 218, 196, 175)),
                           (1020, 770, (255, 216, 112, 175)), (1280, 595, (186, 172, 240, 175))]:
        draw.ellipse([sx - 14, sy - 8, sx + 14, sy + 8], fill=sc_col)

    # ---- 3F COL 2 (1444..2156, 0..914): Zone 11 🎬 星空影院 (Starlight Cinema) ----
    # Cozy twilight plum-navy velvet acoustic wall
    for y in range(0, 515):
        t = y / 515
        draw.line([(1444, y), (2156, y)], fill=(int(74 + 34 * t), int(72 + 28 * t), int(124 + 32 * t), 255))
    # Subtle golden wall acoustic stripes & starry ceiling
    for sx in range(1480, 2130, 88):
        draw.line([(sx, 0), (sx, 450)], fill=(128, 120, 176, 85), width=4)
    for stx, sty, sr in [(1520, 56, 4), (1680, 42, 5), (1810, 68, 4), (1950, 46, 5), (2080, 64, 4)]:
        draw.ellipse([stx - sr, sty - sr, stx + sr, sty + sr], fill=(255, 242, 180, 220))
    # Warm golden theater wall sconces
    for lx in [1518, 2082]:
        draw.ellipse([lx - 36, 190, lx + 36, 262], fill=(255, 222, 130, 75))
        draw.rounded_rectangle([lx - 14, 206, lx + 14, 248], radius=8, fill=(255, 232, 152, 255), outline=OUTLINE, width=3)
    # Velvet cinema curtain valance along top
    for i in range(9):
        cx = 1444 + i * 80
        draw.pieslice([cx, -24, cx + 80, 56], 0, 180, fill=(176, 76, 102, 255), outline=OUTLINE, width=3)
    draw_wainscoting(draw, 1444, 2156, 444, 515, (118, 86, 108, 255), (142, 102, 124, 255))
    # Plush rose-burgundy theater carpet floor with gold star aisle dots
    draw.rectangle([1444, 515, 2156, 914], fill=(162, 92, 114, 255))
    for cy in range(560, 890, 78):
        for cx in range(1500, 2120, 96):
            draw.ellipse([cx - 5, cy - 5, cx + 5, cy + 5], fill=(255, 224, 136, 145))

    # ---- 3F COL 3 (2164..2880, 0..914): Zone 12 🔭 观星阁楼 (Celestial Observatory) ----
    # Deep dreamy aurora-indigo sky through panoramic glass dome
    for y in range(0, 515):
        t = y / 515
        draw.line([(2164, y), (2880, y)], fill=(int(54 + 62 * t), int(64 + 66 * t), int(134 + 68 * t), 255))
    # Nebula pastel ribbon
    draw.polygon([(2180, 280), (2450, 160), (2860, 110), (2860, 220), (2490, 290), (2180, 380)],
                 fill=(166, 134, 226, 68))
    # Glowing golden constellations & crescent moon
    stars = [(2280, 120), (2360, 168), (2440, 132), (2520, 182), (2660, 110), (2750, 162), (2610, 226), (2320, 258)]
    for i in range(3):
        draw.line([stars[i], stars[i + 1]], fill=(255, 240, 178, 120), width=2)
    draw.line([stars[4], stars[5], stars[6]], fill=(255, 240, 178, 120), width=2)
    for sx, sy in stars:
        draw.ellipse([sx - 10, sy - 10, sx + 10, sy + 10], fill=(255, 244, 188, 60))
        draw.ellipse([sx - 4, sy - 4, sx + 4, sy + 4], fill=(255, 250, 220, 245))
    # Vaulted brass dome arches
    draw.arc([2184, 30, 2860, 660], 180, 360, fill=(214, 180, 116, 255), width=7)
    draw.arc([2300, 30, 2744, 660], 180, 360, fill=(214, 180, 116, 200), width=4)
    draw.line([(2522, 30), (2522, 434)], fill=(214, 180, 116, 180), width=4)
    # Brass balustrade & midnight star-inlaid wood floor
    draw.rectangle([2164, 434, 2880, 452], fill=(216, 182, 120, 255), outline=OUTLINE, width=3)
    for rx in range(2196, 2860, 62):
        draw.rectangle([rx, 444, rx + 14, 515], fill=(196, 160, 102, 255), outline=OUTLINE, width=2)
    draw.rectangle([2164, 515, 2880, 914], fill=(104, 100, 146, 255))
    for y in range(515, 914, 46):
        draw.line([(2164, y), (2880, y)], fill=(82, 78, 120, 165), width=2)
    draw.ellipse([2410, 625, 2634, 795], outline=(238, 206, 134, 155), width=4)

    # ---- 2F COL 3 (2164..2880, 924..1834): Zone 8 📚 魔法书屋 (Cozy Cat Library) ----
    draw.rectangle([2164, 924, 2880, 1438], fill=(246, 232, 210, 255))
    # Built-in twin arched wall bookcases framing a center amber reading window
    for bx0 in [2194, 2684]:
        draw.rounded_rectangle([bx0, 1012, bx0 + 162, 1430], radius=24, fill=(184, 136, 98, 255), outline=OUTLINE, width=4)
        for sy in [1095, 1175, 1255, 1335]:
            draw.line([(bx0 + 10, sy), (bx0 + 152, sy)], fill=OUTLINE, width=3)
            # Cute colorful mini book spines
            bcols = [(236, 140, 146, 255), (146, 198, 174, 255), (248, 206, 118, 255), (168, 182, 224, 255), (234, 176, 132, 255)]
            for k in range(6):
                kx = bx0 + 18 + k * 21
                bh = 44 + (k % 3) * 8
                draw.rounded_rectangle([kx, sy - bh, kx + 17, sy - 2], radius=3, fill=bcols[(k + sy) % len(bcols)], outline=OUTLINE, width=2)
    # Arched stained-amber reading window
    draw.rounded_rectangle([2402, 1018, 2642, 1342], radius=110, fill=(255, 234, 188, 255), outline=OUTLINE, width=5)
    draw.line([(2522, 1018), (2522, 1342)], fill=OUTLINE, width=4)
    draw.line([(2402, 1185), (2642, 1185)], fill=OUTLINE, width=4)
    draw_wainscoting(draw, 2164, 2880, 1362, 1438, (194, 148, 108, 255), (212, 168, 126, 255))
    # Warm chestnut herringbone floor
    draw.rectangle([2164, 1438, 2880, 1834], fill=(208, 164, 122, 255))
    for y in range(1438, 1834, 44):
        draw.line([(2164, y), (2880, y)], fill=(174, 132, 94, 150), width=2)

    # ---- 1F COL 3 (2164..2880, 1844..2760): Zone 7 💐 鲜花暖房 (Flower Greenhouse) ----
    # Sunlit conservatory sky + cream Victorian glasshouse ironwork
    for y in range(1844, 2360):
        t = (y - 1844) / 516
        draw.line([(2164, y), (2880, y)], fill=(int(214 + 34 * t), int(244 + 6 * t), int(234 + 12 * t), 255))
    # Arched white conservatory window panes
    for gx in [2200, 2418, 2636]:
        draw.rounded_rectangle([gx, 1924, gx + 194, 2292], radius=82, fill=(232, 250, 246, 235), outline=(126, 164, 146, 255), width=5)
        draw.line([(gx + 97, 1924), (gx + 97, 2292)], fill=(126, 164, 146, 255), width=3)
        draw.line([(gx, 2110), (gx + 194, 2110)], fill=(126, 164, 146, 255), width=3)
    # Trailing hanging ivy & floral garlands
    for hx in [2296, 2514, 2732]:
        draw.ellipse([hx - 48, 1882, hx + 48, 1938], fill=(138, 206, 142, 255), outline=OUTLINE, width=3)
        for dx, col in [(-22, (255, 166, 188, 255)), (0, (255, 228, 128, 255)), (22, (255, 178, 206, 255))]:
            draw.ellipse([hx + dx - 11, 1894, hx + dx + 11, 1916], fill=col, outline=OUTLINE, width=2)
    draw_wainscoting(draw, 2164, 2880, 2288, 2360, (238, 226, 206, 255), (252, 244, 230, 255))
    # Warm sunlit terracotta & sage greenhouse floor tiles
    tile = 64
    for ty in range(2360, 2760, tile):
        for tx in range(2164, 2880, tile):
            c = (242, 212, 184, 255) if ((tx // tile + ty // tile) % 2 == 0) else (228, 192, 162, 255)
            draw.rectangle([tx, ty, min(2880, tx + tile), min(2760, ty + tile)], fill=c, outline=(206, 168, 138, 130), width=1)

    # ---- Architectural Beams & Wooden Archway Doorways for 4x3 Grid ----
    # Vertical room walls at x = 720, 1440, 2160
    for vx in [720, 1440, 2160]:
        draw.rectangle([vx - 10, 0, vx + 10, H], fill=(214, 176, 138, 255), outline=OUTLINE, width=4)
    # Horizontal floor slabs at y = 920, 1840
    for hy in [920, 1840]:
        draw.rectangle([0, hy - 10, W, hy + 10], fill=(214, 176, 138, 255), outline=OUTLINE, width=4)
    # Archway doormat passages connecting all rooms on each floor (3F, 2F, 1F)!
    for fy in [640, 1560, 2480]:
        for vx in [720, 1440, 2160]:
            draw.rounded_rectangle([vx - 28, fy, vx + 28, fy + 130], radius=16, fill=(255, 234, 198, 255), outline=OUTLINE, width=4)

    # Save crisp 3/4 scale (2160x2070) so texture memory & bundle size stay light!
    out_img = img.resize((2160, 2070), Image.Resampling.LANCZOS)
    out_img.save(os.path.join(SHOP_DIR, "bg_manor_v7.png"), "PNG", optimize=True)
    print("Generated bg_manor_v7.png (2160x2070)")


# ==================== 2. 30 NEW BESPOKE FURNITURE PIECES x 3 STYLES (90 PNGs) ====================
def gen_furniture_3styles(fid, w, h, draw_fn):
    for st in range(3):
        img, draw, sc = make_canvas(w, h)
        pal = STYLE_PAL[st]
        draw_fn(draw, w, h, pal, st, sc)
        finish(img, w, h, os.path.join(FURN_DIR, f"{fid}_s{st}.png"))


def f_flower_counter(draw, w, h, p, st, sc):
    ell(draw, (18, 136, 242, 164), fill=SHADOW_COL, outline=None, scale=sc)
    rbox(draw, (28, 72, 232, 152), 14, fill=p["wood"], width=4, scale=sc)
    rbox(draw, (20, 56, 240, 78), 10, fill=p["fabric"], width=4, scale=sc)
    # 3 lush floral vases on counter
    for vx, col in [(62, (255, 146, 174, 255)), (130, (255, 218, 108, 255)), (196, (192, 168, 246, 255))]:
        rbox(draw, (vx - 16, 36, vx + 16, 62), 7, fill=p["wood_dk"], width=3, scale=sc)
        ell(draw, (vx - 24, 12, vx + 24, 44), fill=(138, 206, 142, 255), width=3, scale=sc)
        ell(draw, (vx - 12, 14, vx + 12, 34), fill=col, width=2.5, scale=sc)
    draw_style_crest(draw, 130, 114, st, sc)


def f_rose_arch(draw, w, h, p, st, sc):
    ell(draw, (26, 198, 194, 224), fill=SHADOW_COL, outline=None, scale=sc)
    # Arched trellis frame
    draw.arc([s(32, sc), s(24, sc), s(188, sc), s(180, sc)], 180, 360, fill=OUTLINE, width=s(20, sc))
    draw.arc([s(32, sc), s(24, sc), s(188, sc), s(180, sc)], 180, 360, fill=p["wood"], width=s(12, sc))
    rbox(draw, (26, 98, 46, 210), 6, fill=p["wood"], width=3.5, scale=sc)
    rbox(draw, (174, 98, 194, 210), 6, fill=p["wood"], width=3.5, scale=sc)
    # Vines & blooming roses around arch
    for ax, ay, col in [(42, 74, (255, 142, 170, 255)), (76, 36, (255, 198, 124, 255)),
                        (110, 22, (255, 142, 170, 255)), (144, 36, (255, 224, 138, 255)),
                        (178, 74, (255, 142, 170, 255)), (38, 132, (138, 206, 142, 255)), (182, 132, (138, 206, 142, 255))]:
        ell(draw, (ax - 18, ay - 16, ax + 18, ay + 16), fill=(134, 202, 138, 255), width=2.5, scale=sc)
        ell(draw, (ax - 10, ay - 10, ax + 10, ay + 10), fill=col, width=2.5, scale=sc)
    draw_style_crest(draw, 110, 28, st, sc)


def f_flower_cart(draw, w, h, p, st, sc):
    ell(draw, (20, 148, 220, 174), fill=SHADOW_COL, outline=None, scale=sc)
    # Cute striped canopy
    rbox(draw, (30, 18, 210, 48), 12, fill=p["accent"], width=4, scale=sc)
    rbox(draw, (42, 48, 52, 92), 3, fill=p["wood_dk"], width=2.5, scale=sc)
    rbox(draw, (188, 48, 198, 92), 3, fill=p["wood_dk"], width=2.5, scale=sc)
    # Cart bed & bouquets
    rbox(draw, (32, 86, 206, 136), 12, fill=p["wood"], width=4, scale=sc)
    for bx, col in [(64, (255, 154, 180, 255)), (118, (255, 224, 118, 255)), (172, (184, 168, 246, 255))]:
        ell(draw, (bx - 22, 62, bx + 22, 94), fill=(140, 206, 144, 255), width=3, scale=sc)
        ell(draw, (bx - 12, 66, bx + 12, 88), fill=col, width=2.5, scale=sc)
    # Spokes wheels
    for wx in [68, 168]:
        ell(draw, (wx - 22, 122, wx + 22, 166), fill=p["wood_dk"], width=4, scale=sc)
        ell(draw, (wx - 10, 134, wx + 10, 154), fill=p["fabric"], width=2.5, scale=sc)


def f_wreath_lamp(draw, w, h, p, st, sc):
    draw.line([(s(80, sc), s(8, sc)), (s(80, sc), s(44, sc))], fill=OUTLINE, width=s(5, sc))
    ell(draw, (24, 40, 136, 146), fill=p["glow"], outline=None, scale=sc)
    ell(draw, (30, 46, 130, 140), fill=(142, 208, 146, 255), width=4, scale=sc)
    ell(draw, (52, 68, 108, 118), fill=(255, 246, 196, 255), width=3.5, scale=sc)
    for angle in range(0, 360, 60):
        rx = 80 + math.cos(math.radians(angle)) * 38
        ry = 93 + math.sin(math.radians(angle)) * 34
        ell(draw, (rx - 10, ry - 10, rx + 10, ry + 10), fill=p["accent"], width=2.5, scale=sc)


def f_birdbath(draw, w, h, p, st, sc):
    ell(draw, (32, 142, 168, 168), fill=SHADOW_COL, outline=None, scale=sc)
    rbox(draw, (78, 76, 122, 152), 12, fill=p["fabric"], width=4, scale=sc)
    rbox(draw, (54, 138, 146, 158), 10, fill=p["wood"], width=3.5, scale=sc)
    ell(draw, (26, 48, 174, 98), fill=p["wood"], width=4, scale=sc)
    ell(draw, (38, 56, 162, 88), fill=(162, 224, 248, 255), width=3, scale=sc)
    # Cute little water jet & lotus
    ell(draw, (86, 32, 114, 62), fill=(224, 248, 255, 235), width=2.5, scale=sc)
    ell(draw, (124, 58, 148, 76), fill=(255, 168, 192, 255), width=2.5, scale=sc)


def f_arch_bookcase(draw, w, h, p, st, sc):
    ell(draw, (20, 210, 180, 234), fill=SHADOW_COL, outline=None, scale=sc)
    rbox(draw, (24, 18, 176, 222), 70, fill=p["wood_dk"], width=4, scale=sc)
    rbox(draw, (38, 34, 162, 208), 54, fill=p["wood"], width=3.5, scale=sc)
    bcols = [(244, 140, 148, 255), (144, 204, 176, 255), (255, 212, 116, 255), (174, 168, 236, 255)]
    for sy in [88, 134, 180]:
        rbox(draw, (38, sy, 162, sy + 10), 4, fill=p["wood_dk"], width=2.5, scale=sc)
        for k in range(5):
            kx = 48 + k * 21
            rbox(draw, (kx, sy - 30 - (k % 2) * 6, kx + 16, sy), 3, fill=bcols[(k + sy) % 4], width=2, scale=sc)
    draw_style_crest(draw, 100, 44, st, sc)


def f_fireplace(draw, w, h, p, st, sc):
    ell(draw, (20, 168, 200, 194), fill=SHADOW_COL, outline=None, scale=sc)
    rbox(draw, (26, 36, 194, 182), 14, fill=p["wood"], width=4, scale=sc)
    rbox(draw, (16, 24, 204, 48), 10, fill=p["wood_dk"], width=4, scale=sc)
    # Cat-ear firebox hearth
    rbox(draw, (58, 86, 162, 182), 34, fill=(84, 62, 56, 255), width=4, scale=sc)
    # Cozy warm dancing flame
    poly(draw, [(110, 104), (138, 146), (124, 174), (96, 174), (82, 146)], fill=(255, 148, 68, 255), outline=OUTLINE, width=3, scale=sc)
    poly(draw, [(110, 126), (124, 154), (110, 170), (96, 154)], fill=(255, 232, 112, 255), outline=None, scale=sc)
    draw_style_crest(draw, 110, 62, st, sc)


def f_reading_desk(draw, w, h, p, st, sc):
    ell(draw, (18, 138, 232, 164), fill=SHADOW_COL, outline=None, scale=sc)
    rbox(draw, (32, 74, 52, 154), 6, fill=p["wood_dk"], width=3.5, scale=sc)
    rbox(draw, (198, 74, 218, 154), 6, fill=p["wood_dk"], width=3.5, scale=sc)
    rbox(draw, (24, 60, 226, 94), 12, fill=p["wood"], width=4, scale=sc)
    # Open spellbook + banker lamp
    rbox(draw, (58, 38, 134, 64), 6, fill=p["fabric"], width=3, scale=sc)
    draw.line([(s(96, sc), s(38, sc)), (s(96, sc), s(64, sc))], fill=OUTLINE, width=s(3, sc))
    rbox(draw, (162, 26, 198, 48), 8, fill=(138, 206, 156, 255), width=3, scale=sc)
    rbox(draw, (176, 46, 184, 64), 3, fill=p["trim"], width=2.5, scale=sc)


def f_globe_stand(draw, w, h, p, st, sc):
    ell(draw, (36, 158, 124, 180), fill=SHADOW_COL, outline=None, scale=sc)
    rbox(draw, (72, 108, 88, 164), 6, fill=p["wood_dk"], width=3.5, scale=sc)
    rbox(draw, (48, 154, 112, 170), 8, fill=p["wood"], width=3.5, scale=sc)
    ell(draw, (36, 28, 124, 116), fill=(148, 214, 240, 255), width=4, scale=sc)
    ell(draw, (52, 46, 86, 78), fill=(154, 212, 146, 255), outline=None, scale=sc)
    ell(draw, (82, 74, 110, 98), fill=(154, 212, 146, 255), outline=None, scale=sc)
    draw.arc([s(26, sc), s(18, sc), s(134, sc), s(126, sc)], 300, 120, fill=p["trim"], width=s(6, sc))


def f_stained_lamp(draw, w, h, p, st, sc):
    draw.line([(s(75, sc), s(8, sc)), (s(75, sc), s(44, sc))], fill=OUTLINE, width=s(5, sc))
    ell(draw, (22, 66, 128, 142), fill=p["glow"], outline=None, scale=sc)
    poly(draw, [(75, 36), (128, 96), (22, 96)], fill=p["accent"], outline=OUTLINE, width=4, scale=sc)
    poly(draw, [(75, 36), (98, 96), (52, 96)], fill=p["trim"], outline=OUTLINE, width=3, scale=sc)
    ell(draw, (64, 90, 86, 112), fill=(255, 248, 200, 255), width=3, scale=sc)


def f_grand_piano(draw, w, h, p, st, sc):
    ell(draw, (20, 168, 250, 194), fill=SHADOW_COL, outline=None, scale=sc)
    # Piano legs
    for lx in [48, 134, 212]:
        rbox(draw, (lx - 8, 120, lx + 8, 182), 5, fill=p["wood_dk"], width=3, scale=sc)
    # Open lid
    poly(draw, [(42, 64), (178, 18), (234, 68), (118, 90)], fill=p["wood_dk"], outline=OUTLINE, width=4, scale=sc)
    # Body
    rbox(draw, (32, 68, 238, 132), 20, fill=p["wood"], width=4, scale=sc)
    # Keyboard keys
    rbox(draw, (42, 102, 188, 126), 6, fill=(255, 252, 246, 255), width=3, scale=sc)
    for kx in range(52, 178, 18):
        rbox(draw, (kx, 102, kx + 9, 116), 2, fill=OUTLINE, outline=None, scale=sc)
    draw_style_crest(draw, 212, 100, st, sc)


def f_cello_stand(draw, w, h, p, st, sc):
    ell(draw, (32, 178, 128, 200), fill=SHADOW_COL, outline=None, scale=sc)
    rbox(draw, (74, 18, 86, 172), 4, fill=p["wood_dk"], width=3, scale=sc)
    ell(draw, (44, 64, 116, 124), fill=p["accent"], width=4, scale=sc)
    ell(draw, (36, 104, 124, 176), fill=p["accent"], width=4, scale=sc)
    rbox(draw, (74, 72, 86, 152), 3, fill=OUTLINE, outline=None, scale=sc)
    rbox(draw, (64, 138, 96, 146), 3, fill=p["trim"], width=2, scale=sc)


def f_velvet_chair(draw, w, h, p, st, sc):
    ell(draw, (22, 134, 168, 160), fill=SHADOW_COL, outline=None, scale=sc)
    rbox(draw, (38, 28, 152, 108), 32, fill=p["accent"], width=4, scale=sc)
    rbox(draw, (26, 86, 164, 136), 20, fill=p["fabric"], width=4, scale=sc)
    rbox(draw, (42, 132, 56, 154), 5, fill=p["wood_dk"], width=3, scale=sc)
    rbox(draw, (134, 132, 148, 154), 5, fill=p["wood_dk"], width=3, scale=sc)
    draw_style_crest(draw, 95, 64, st, sc)


def f_music_lamp(draw, w, h, p, st, sc):
    rbox(draw, (18, 22, 162, 102), 24, fill=p["wood_dk"], width=4, scale=sc)
    rbox(draw, (26, 30, 154, 94), 18, fill=(76, 62, 92, 255), width=3, scale=sc)
    # Glowing treble note
    ell(draw, (52, 62, 78, 84), fill=p["glow"], width=3, scale=sc)
    ell(draw, (104, 54, 130, 76), fill=p["accent"], width=3, scale=sc)
    draw.line([(s(74, sc), s(72, sc)), (s(74, sc), s(38, sc)), (s(126, sc), s(32, sc)), (s(126, sc), s(64, sc))], fill=p["trim"], width=s(6, sc))


def f_phonograph(draw, w, h, p, st, sc):
    ell(draw, (28, 150, 152, 174), fill=SHADOW_COL, outline=None, scale=sc)
    rbox(draw, (40, 102, 140, 162), 14, fill=p["wood"], width=4, scale=sc)
    ell(draw, (54, 94, 126, 114), fill=(72, 64, 76, 255), width=3, scale=sc)
    # Golden brass horn
    poly(draw, [(100, 96), (138, 34), (72, 20), (88, 96)], fill=p["trim"], outline=OUTLINE, width=4, scale=sc)
    ell(draw, (72, 16, 138, 52), fill=p["glow"], width=3.5, scale=sc)
    draw_style_crest(draw, 90, 134, st, sc)


def f_art_easel(draw, w, h, p, st, sc):
    ell(draw, (32, 198, 168, 222), fill=SHADOW_COL, outline=None, scale=sc)
    draw.line([(s(100, sc), s(16, sc)), (s(48, sc), s(208, sc))], fill=OUTLINE, width=s(11, sc))
    draw.line([(s(100, sc), s(16, sc)), (s(152, sc), s(208, sc))], fill=OUTLINE, width=s(11, sc))
    draw.line([(s(100, sc), s(16, sc)), (s(48, sc), s(208, sc))], fill=p["wood_dk"], width=s(6, sc))
    draw.line([(s(100, sc), s(16, sc)), (s(152, sc), s(208, sc))], fill=p["wood_dk"], width=s(6, sc))
    # Framed pastel cat canvas
    rbox(draw, (38, 42, 162, 154), 10, fill=(255, 252, 246, 255), width=4, scale=sc)
    rbox(draw, (48, 52, 152, 144), 6, fill=(214, 238, 252, 255), outline=None, scale=sc)
    draw_cat_face_badge(draw, 100, 102, 28, fur=p["accent"], scale=sc)
    rbox(draw, (30, 148, 170, 164), 6, fill=p["wood"], width=3.5, scale=sc)


def f_paint_cart(draw, w, h, p, st, sc):
    ell(draw, (24, 148, 176, 172), fill=SHADOW_COL, outline=None, scale=sc)
    rbox(draw, (36, 42, 164, 146), 14, fill=p["wood"], width=4, scale=sc)
    # 2 trays full of colorful paint jars
    for ty in [78, 122]:
        rbox(draw, (44, ty, 156, ty + 14), 6, fill=p["wood_dk"], width=3, scale=sc)
    for px, col in [(62, (255, 134, 158, 255)), (88, (255, 214, 98, 255)), (114, (134, 212, 162, 255)), (140, (158, 176, 246, 255))]:
        rbox(draw, (px - 9, 48, px + 9, 78), 5, fill=col, width=2.5, scale=sc)
    for wx in [58, 142]:
        ell(draw, (wx - 14, 138, wx + 14, 166), fill=OUTLINE, width=3, scale=sc)


def f_cat_statue(draw, w, h, p, st, sc):
    ell(draw, (30, 184, 150, 206), fill=SHADOW_COL, outline=None, scale=sc)
    # Classical pedestal
    rbox(draw, (52, 114, 128, 194), 8, fill=p["wood"], width=4, scale=sc)
    rbox(draw, (40, 102, 140, 122), 8, fill=p["fabric"], width=3.5, scale=sc)
    rbox(draw, (40, 180, 140, 198), 8, fill=p["fabric"], width=3.5, scale=sc)
    # Cute plaster cat bust
    ell(draw, (58, 36, 122, 98), fill=(252, 250, 246, 255), width=4, scale=sc)
    poly(draw, [(62, 50), (66, 20), (84, 42)], fill=(252, 250, 246, 255), outline=OUTLINE, width=3.5, scale=sc)
    poly(draw, [(118, 50), (114, 20), (96, 42)], fill=(252, 250, 246, 255), outline=OUTLINE, width=3.5, scale=sc)
    draw_style_crest(draw, 90, 152, st, sc)


def f_gallery_rack(draw, w, h, p, st, sc):
    ell(draw, (20, 162, 210, 186), fill=SHADOW_COL, outline=None, scale=sc)
    rbox(draw, (28, 36, 202, 174), 14, fill=p["wood"], width=4, scale=sc)
    for fx, fy, col in [(68, 84, (255, 192, 208, 255)), (158, 84, (194, 232, 214, 255)),
                        (114, 134, (255, 228, 156, 255))]:
        rbox(draw, (fx - 34, fy - 28, fx + 34, fy + 28), 8, fill=p["fabric"], width=3, scale=sc)
        rbox(draw, (fx - 26, fy - 20, fx + 26, fy + 20), 4, fill=col, outline=None, scale=sc)


def f_skylight_lamp(draw, w, h, p, st, sc):
    rbox(draw, (20, 20, 160, 34), 6, fill=p["wood_dk"], width=3.5, scale=sc)
    for lx in [48, 90, 132]:
        ell(draw, (lx - 20, 48, lx + 20, 96), fill=p["glow"], outline=None, scale=sc)
        poly(draw, [(lx, 32), (lx + 16, 62), (lx - 16, 62)], fill=p["accent"], outline=OUTLINE, width=3, scale=sc)


def f_cinema_screen(draw, w, h, p, st, sc):
    ell(draw, (18, 158, 262, 180), fill=SHADOW_COL, outline=None, scale=sc)
    rbox(draw, (20, 20, 260, 168), 16, fill=p["wood_dk"], width=4.5, scale=sc)
    rbox(draw, (34, 34, 246, 154), 10, fill=(246, 242, 255, 255), width=3.5, scale=sc)
    # Cozy cat film scene playing on screen!
    ell(draw, (72, 54, 128, 110), fill=(255, 232, 146, 255), outline=None, scale=sc)
    draw_cat_face_badge(draw, 162, 102, 28, fur=p["accent"], scale=sc)
    # Star marquee bulbs along top
    for bx in range(44, 240, 32):
        ell(draw, (bx - 5, 22, bx + 5, 32), fill=p["trim"], outline=None, scale=sc)


def f_popcorn_cart(draw, w, h, p, st, sc):
    ell(draw, (24, 166, 176, 190), fill=SHADOW_COL, outline=None, scale=sc)
    rbox(draw, (36, 98, 154, 176), 12, fill=p["accent"], width=4, scale=sc)
    # Glass popcorn cabinet
    rbox(draw, (42, 34, 148, 102), 10, fill=(224, 244, 255, 230), width=4, scale=sc)
    for px, py in [(62, 82), (82, 76), (102, 84), (122, 78), (92, 62), (72, 66), (112, 64)]:
        ell(draw, (px - 11, py - 11, px + 11, py + 11), fill=(255, 242, 184, 255), width=2.5, scale=sc)
    rbox(draw, (32, 18, 158, 40), 10, fill=p["trim"], width=3.5, scale=sc)
    ell(draw, (132, 144, 172, 184), fill=p["wood_dk"], width=4, scale=sc)


def f_cinema_sofa(draw, w, h, p, st, sc):
    ell(draw, (18, 128, 232, 154), fill=SHADOW_COL, outline=None, scale=sc)
    rbox(draw, (28, 28, 222, 112), 26, fill=p["accent"], width=4, scale=sc)
    rbox(draw, (20, 74, 230, 140), 22, fill=p["wood"], width=4, scale=sc)
    # Center twin cupholders!
    rbox(draw, (108, 66, 142, 134), 10, fill=p["wood_dk"], width=3, scale=sc)
    ell(draw, (114, 80, 136, 98), fill=p["trim"], width=2.5, scale=sc)
    draw_style_crest(draw, 68, 64, st, sc)
    draw_style_crest(draw, 182, 64, st, sc)


def f_film_lamp(draw, w, h, p, st, sc):
    draw.line([(s(75, sc), s(8, sc)), (s(75, sc), s(40, sc))], fill=OUTLINE, width=s(5, sc))
    ell(draw, (20, 48, 130, 136), fill=p["glow"], outline=None, scale=sc)
    rbox(draw, (42, 46, 108, 92), 12, fill=p["wood_dk"], width=4, scale=sc)
    ell(draw, (36, 22, 72, 58), fill=p["trim"], width=3.5, scale=sc)
    ell(draw, (78, 22, 114, 58), fill=p["trim"], width=3.5, scale=sc)
    poly(draw, [(108, 56), (138, 42), (138, 94), (108, 82)], fill=p["accent"], outline=OUTLINE, width=3.5, scale=sc)


def f_star_rug(draw, w, h, p, st, sc):
    ell(draw, (16, 20, 264, 108), fill=p["accent"], width=4, scale=sc)
    ell(draw, (34, 32, 246, 96), fill=p["fabric"], width=3, scale=sc)
    # Golden star & paw pattern
    draw_style_crest(draw, 140, 64, st, sc)
    for sx in [74, 206]:
        ell(draw, (sx - 12, 54, sx + 12, 74), fill=p["trim"], width=2.5, scale=sc)


def f_telescope(draw, w, h, p, st, sc):
    ell(draw, (32, 184, 188, 210), fill=SHADOW_COL, outline=None, scale=sc)
    # Wooden tripod
    draw.line([(s(110, sc), s(106, sc)), (s(58, sc), s(198, sc))], fill=OUTLINE, width=s(12, sc))
    draw.line([(s(110, sc), s(106, sc)), (s(162, sc), s(198, sc))], fill=OUTLINE, width=s(12, sc))
    draw.line([(s(110, sc), s(106, sc)), (s(110, sc), s(202, sc))], fill=OUTLINE, width=s(10, sc))
    draw.line([(s(110, sc), s(106, sc)), (s(58, sc), s(198, sc))], fill=p["wood_dk"], width=s(6, sc))
    draw.line([(s(110, sc), s(106, sc)), (s(162, sc), s(198, sc))], fill=p["wood_dk"], width=s(6, sc))
    # Brass optical tube tilted toward sky
    poly(draw, [(42, 114), (176, 32), (194, 62), (56, 134)], fill=p["trim"], outline=OUTLINE, width=4, scale=sc)
    ell(draw, (168, 28, 198, 66), fill=(196, 236, 255, 255), width=3.5, scale=sc)


def f_orrery_lamp(draw, w, h, p, st, sc):
    draw.line([(s(80, sc), s(8, sc)), (s(80, sc), s(58, sc))], fill=OUTLINE, width=s(5, sc))
    ell(draw, (22, 42, 138, 136), fill=p["glow"], outline=None, scale=sc)
    # Orbit rings + sun + pastel planets
    draw.ellipse([s(24, sc), s(54, sc), s(136, sc), s(112, sc)], outline=p["trim"], width=s(4, sc))
    ell(draw, (60, 62, 100, 102), fill=(255, 224, 112, 255), width=3.5, scale=sc)
    ell(draw, (22, 74, 44, 96), fill=(166, 212, 252, 255), width=3, scale=sc)
    ell(draw, (118, 62, 140, 84), fill=p["accent"], width=3, scale=sc)


def f_star_table(draw, w, h, p, st, sc):
    ell(draw, (22, 128, 198, 152), fill=SHADOW_COL, outline=None, scale=sc)
    rbox(draw, (94, 78, 126, 144), 10, fill=p["wood_dk"], width=4, scale=sc)
    ell(draw, (26, 40, 194, 98), fill=p["wood"], width=4, scale=sc)
    ell(draw, (42, 48, 178, 88), fill=(106, 98, 154, 255), width=3, scale=sc)
    ell(draw, (90, 50, 130, 84), fill=(214, 236, 255, 240), width=3, scale=sc)
    draw_style_crest(draw, 110, 68, st, sc)


def f_cloud_bed(draw, w, h, p, st, sc):
    ell(draw, (18, 118, 222, 152), fill=SHADOW_COL, outline=None, scale=sc)
    # Fluffy cloud + crescent moon cat bed
    ell(draw, (26, 62, 122, 138), fill=p["fabric"], width=4, scale=sc)
    ell(draw, (118, 62, 214, 138), fill=p["fabric"], width=4, scale=sc)
    ell(draw, (64, 46, 176, 142), fill=p["fabric"], width=4, scale=sc)
    ell(draw, (60, 74, 180, 128), fill=p["accent"], width=3, scale=sc)
    # Cute hanging crescent mobile
    ell(draw, (104, 16, 136, 48), fill=p["trim"], width=3, scale=sc)


def f_crystal_pool(draw, w, h, p, st, sc):
    ell(draw, (18, 126, 232, 160), fill=SHADOW_COL, outline=None, scale=sc)
    ell(draw, (24, 54, 226, 148), fill=p["wood"], width=4.5, scale=sc)
    ell(draw, (40, 66, 210, 134), fill=(154, 214, 252, 255), width=3.5, scale=sc)
    # Glowing pastel crystals rising from starlight water
    poly(draw, [(96, 86), (112, 26), (128, 86)], fill=(212, 186, 255, 255), outline=OUTLINE, width=3.5, scale=sc)
    poly(draw, [(126, 94), (146, 46), (158, 94)], fill=(255, 186, 222, 255), outline=OUTLINE, width=3, scale=sc)
    poly(draw, [(72, 94), (86, 52), (100, 94)], fill=(174, 234, 255, 255), outline=OUTLINE, width=3, scale=sc)


def generate_v7_furniture():
    specs = [
        # Zone 7: Flower Shop
        ("furn_flower_counter", 260, 170, f_flower_counter),
        ("furn_rose_arch", 220, 230, f_rose_arch),
        ("furn_flower_cart", 240, 180, f_flower_cart),
        ("furn_wreath_lamp", 160, 160, f_wreath_lamp),
        ("furn_birdbath", 200, 175, f_birdbath),
        # Zone 8: Library
        ("furn_arch_bookcase", 200, 240, f_arch_bookcase),
        ("furn_fireplace", 220, 200, f_fireplace),
        ("furn_reading_desk", 250, 170, f_reading_desk),
        ("furn_globe_stand", 160, 185, f_globe_stand),
        ("furn_stained_lamp", 150, 150, f_stained_lamp),
        # Zone 9: Music Room
        ("furn_grand_piano", 270, 200, f_grand_piano),
        ("furn_cello_stand", 160, 205, f_cello_stand),
        ("furn_velvet_chair", 190, 165, f_velvet_chair),
        ("furn_music_lamp", 180, 125, f_music_lamp),
        ("furn_phonograph", 180, 180, f_phonograph),
        # Zone 10: Art Studio
        ("furn_art_easel", 200, 228, f_art_easel),
        ("furn_paint_cart", 200, 180, f_paint_cart),
        ("furn_cat_statue", 180, 212, f_cat_statue),
        ("furn_gallery_rack", 230, 192, f_gallery_rack),
        ("furn_skylight_lamp", 180, 115, f_skylight_lamp),
        # Zone 11: Starlight Cinema
        ("furn_cinema_screen", 280, 186, f_cinema_screen),
        ("furn_popcorn_cart", 200, 196, f_popcorn_cart),
        ("furn_cinema_sofa", 250, 160, f_cinema_sofa),
        ("furn_film_lamp", 150, 145, f_film_lamp),
        ("furn_star_rug", 280, 120, f_star_rug),
        # Zone 12: Celestial Observatory
        ("furn_telescope", 220, 216, f_telescope),
        ("furn_orrery_lamp", 160, 155, f_orrery_lamp),
        ("furn_star_table", 220, 160, f_star_table),
        ("furn_cloud_bed", 240, 158, f_cloud_bed),
        ("furn_crystal_pool", 250, 166, f_crystal_pool),
    ]
    for fid, w, h, fn in specs:
        gen_furniture_3styles(fid, w, h, fn)
    print(f"Generated {len(specs) * 3} new v7 furniture sprites (30 pieces x 3 styles)")


# ==================== 3. 6 BRAND-NEW COLLECTIBLE CATS (TOTAL 20 CATS!) ====================
def generate_v7_cats():
    new_cats = [
        ("cat_rose.png", (255, 208, 222, 255), (255, 246, 250, 255), (255, 154, 182, 255), (236, 148, 178, 255), "bow"),
        ("cat_owl.png", (164, 132, 108, 255), (248, 236, 218, 255), (238, 176, 172, 255), (116, 88, 68, 255), None),
        ("cat_melody.png", (214, 222, 234, 255), (252, 254, 255, 255), (244, 182, 196, 255), (156, 168, 188, 255), "bow"),
        ("cat_palette.png", (255, 242, 214, 255), (255, 252, 244, 255), (255, 178, 196, 255), (242, 156, 176, 255), None),
        ("cat_popcorn.png", (255, 232, 168, 255), (255, 250, 234, 255), (255, 184, 178, 255), (234, 176, 86, 255), "bow"),
        ("cat_cosmos.png", (166, 154, 228, 255), (242, 236, 255, 255), (246, 184, 222, 255), (118, 104, 186, 255), "bow"),
    ]
    for fname, body, patch, ear, stripe, acc in new_cats:
        draw_full_cat(os.path.join(CAT_DIR, fname), body, patch, ear, stripe_col=stripe, accessory=acc)
    print(f"Generated {len(new_cats)} new v7 cats")


if __name__ == "__main__":
    generate_manor_v7()
    generate_v7_furniture()
    generate_v7_cats()
    print("ALL v7.0 ASSETS GENERATED SUCCESSFULLY!")
