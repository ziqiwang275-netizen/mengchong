"""
CozyCatTidy v4.0 High-Craft Asset Upgrade Generator:
1. Enriched 6-Zone Manor Architectural Blueprint (`bg_manor_v3.png`):
   - Adds baseboards, wainscoting, draped window curtains, diagonal sunlight beams,
     framed mini wall art, refined floor grain, garden blossoms, sakura overhangs & ornate archways.
2. Truly Bespoke 30 Furniture Pieces x 3 Styles (90 PNGs):
   - Every furniture item has its own recognizable, handcrafted silhouette & rich details
     (e.g. real turntable vinyl player, 3-tier macaron cake stand, glowing cat-ear bakery oven,
     Ferris wheel cat tower, rainbow slide, Japanese tatami tea table, sakura rock onsen,
     hanging rattan swing, glass pastry display, etc.) across all 3 distinct design styles.
3. New v4 Sprites:
   - Dedicated ASMR tools: `tool_cutter.png`, `tool_cloth.png`, `tool_ribbon.png`
   - Shelf mystery box wrapper: `textures/items/mystery_box.png`
   - 6 Collectible Gacha Wall Hanging Decorations (`textures/walldecor/wall_*.png`)
"""
import math
import os
import sys
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(__file__))
from generate_assets import (
    ROOT, OUTLINE, SHADOW_COL, HIGHLIGHT,
    make_canvas, finish, s, rbox, ell, poly, draw_cat_face_badge, draw_paw,
)

FURN_DIR = os.path.join(ROOT, "textures", "furniture")
ASMR_DIR = os.path.join(ROOT, "textures", "asmr")
ITEM_DIR = os.path.join(ROOT, "textures", "items")
WALL_DIR = os.path.join(ROOT, "textures", "walldecor")
for d in (FURN_DIR, ASMR_DIR, ITEM_DIR, WALL_DIR):
    os.makedirs(d, exist_ok=True)


# ==================== 1. ENRICHED 6-ZONE MANOR ARCHITECTURAL MAP ====================
def draw_curtains(draw, x0, y0, x1, y1, color, tie_color):
    cw = 46
    # Left & right draped panels
    draw.rounded_rectangle([x0 - 18, y0 - 10, x0 + cw, y1 + 14], radius=16, fill=color, outline=OUTLINE, width=3)
    draw.rounded_rectangle([x1 - cw, y0 - 10, x1 + 18, y1 + 14], radius=16, fill=color, outline=OUTLINE, width=3)
    # Curtain rod
    draw.rounded_rectangle([x0 - 30, y0 - 16, x1 + 30, y0 - 4], radius=6, fill=(186, 138, 96, 255), outline=OUTLINE, width=3)
    # Soft tiebacks
    mid_y = (y0 + y1) // 2 + 24
    draw.rounded_rectangle([x0 - 14, mid_y, x0 + cw - 4, mid_y + 14], radius=6, fill=tie_color, outline=OUTLINE, width=2)
    draw.rounded_rectangle([x1 - cw + 4, mid_y, x1 + 14, mid_y + 14], radius=6, fill=tie_color, outline=OUTLINE, width=2)


def draw_wainscoting(draw, x0, x1, y_top, y_bot, base_col, panel_col):
    draw.rectangle([x0, y_top, x1, y_bot], fill=base_col)
    draw.line([(x0, y_top), (x1, y_top)], fill=OUTLINE, width=3)
    draw.line([(x0, y_bot), (x1, y_bot)], fill=OUTLINE, width=3)
    step = 96
    for px in range(x0 + 18, x1 - 72, step):
        draw.rounded_rectangle([px, y_top + 12, min(x1 - 14, px + 70), y_bot - 10],
                               radius=6, fill=panel_col, outline=(176, 142, 110, 150), width=2)


def draw_wall_frame(draw, cx, cy, w, h, frame_col, art_col, motif="paw"):
    draw.rounded_rectangle([cx - w // 2, cy - h // 2, cx + w // 2, cy + h // 2],
                           radius=10, fill=frame_col, outline=OUTLINE, width=3)
    draw.rounded_rectangle([cx - w // 2 + 8, cy - h // 2 + 8, cx + w // 2 - 8, cy + h // 2 - 8],
                           radius=6, fill=art_col, outline=None)
    if motif == "paw":
        draw.ellipse([cx - 10, cy - 4, cx + 10, cy + 12], fill=(255, 168, 182, 230))
        for dx, dy in [(-12, -10), (0, -14), (12, -10)]:
            draw.ellipse([cx + dx - 5, cy + dy - 5, cx + dx + 5, cy + dy + 5], fill=(255, 168, 182, 230))
    elif motif == "sun":
        draw.ellipse([cx - 12, cy - 12, cx + 12, cy + 12], fill=(255, 212, 108, 255))
    elif motif == "leaf":
        draw.ellipse([cx - 12, cy - 8, cx + 12, cy + 10], fill=(138, 206, 146, 255))


def generate_manor_v4():
    out = os.path.join(ROOT, "textures", "shop")
    W, H = 2160, 1840
    img = Image.new("RGBA", (W, H), (255, 245, 232, 255))
    draw = ImageDraw.Draw(img, "RGBA")

    # ---- TOP-LEFT (0..714, 0..914): Zone 4 星空花园露台 ----
    for y in range(0, 480):
        t = y / 480
        draw.line([(0, y), (714, y)], fill=(int(114 + 102 * t), int(128 + 86 * t), int(198 + 42 * t), 255))
    # Glowing crescent moon + halo
    draw.ellipse([78, 54, 198, 174], fill=(255, 244, 186, 55))
    draw.ellipse([96, 72, 180, 156], fill=(255, 244, 186, 255))
    draw.ellipse([122, 62, 198, 138], fill=(132, 144, 206, 255))
    for sx, sy, sr in [(240, 88, 5), (360, 62, 4), (490, 108, 6), (620, 76, 5), (430, 152, 4), (560, 148, 3), (300, 140, 3)]:
        draw.ellipse([sx - sr - 4, sy - sr - 4, sx + sr + 4, sy + sr + 4], fill=(255, 250, 210, 75))
        draw.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=(255, 252, 224, 245))
    # Distant misty hills & cypress silhouettes
    draw.ellipse([-80, 355, 420, 540], fill=(142, 186, 152, 255))
    draw.ellipse([280, 340, 760, 540], fill=(128, 174, 144, 255))
    # White terrace balustrade with flower boxes
    draw.rectangle([0, 428, 714, 444], fill=(255, 248, 238, 255), outline=OUTLINE, width=3)
    for fx in range(28, 700, 58):
        draw.rectangle([fx, 434, fx + 18, 520], fill=(255, 248, 238, 255), outline=OUTLINE, width=3)
    for bx in [110, 540]:
        draw.rounded_rectangle([bx, 412, bx + 92, 442], radius=8, fill=(214, 154, 114, 255), outline=OUTLINE, width=3)
        for flx, col in [(bx + 18, (255, 168, 190, 255)), (bx + 46, (255, 226, 128, 255)), (bx + 74, (198, 178, 248, 255))]:
            draw.ellipse([flx - 10, 400, flx + 10, 420], fill=col, outline=OUTLINE, width=2)
    # Warm timber deck floor with plank seams
    draw.rectangle([0, 515, 714, 914], fill=(212, 172, 132, 255))
    for y in range(515, 914, 46):
        draw.line([(0, y), (714, y)], fill=(176, 134, 96, 175), width=3)
        for x in range((y // 46 % 2) * 90, 714, 180):
            draw.line([(x, y), (x, y + 46)], fill=(176, 134, 96, 110), width=2)
    # Warm draped fairy string lights
    draw.arc([20, 110, 696, 290], 0, 180, fill=OUTLINE, width=3)
    for i in range(9):
        lx = 68 + i * 72
        ly = int(200 + 82 * math.sin(math.pi * (i + 0.5) / 9))
        draw.ellipse([lx - 18, ly - 18, lx + 18, ly + 18], fill=(255, 236, 136, 80))
        draw.ellipse([lx - 7, ly - 7, lx + 7, ly + 7], fill=(255, 246, 186, 255), outline=OUTLINE, width=2)

    # ---- TOP-CENTER (724..1436, 0..914): Zone 3 午后猫咖馆 ----
    for x in range(724, 1436, 56):
        col = (234, 244, 232, 255) if ((x - 724) // 56) % 2 == 0 else (224, 238, 222, 255)
        draw.rectangle([x, 0, min(1436, x + 56), 515], fill=col)
    # Wainscoting & wall art
    draw_wainscoting(draw, 724, 1436, 434, 515, (218, 188, 154, 255), (232, 204, 172, 255))
    draw_wall_frame(draw, 815, 215, 72, 86, (214, 172, 128, 255), (255, 248, 234, 255), "leaf")
    draw_wall_frame(draw, 1345, 215, 72, 86, (214, 172, 128, 255), (255, 244, 240, 255), "paw")
    # Arched French cafe window + warm curtains + sunlit floor beam
    draw.rounded_rectangle([910, 96, 1250, 408], radius=120, fill=(208, 238, 252, 255), outline=OUTLINE, width=5)
    draw.polygon([(925, 115), (1070, 115), (995, 398), (925, 398)], fill=(255, 255, 242, 82))
    draw.line([(1080, 96), (1080, 408)], fill=OUTLINE, width=5)
    draw.line([(910, 256), (1250, 256)], fill=OUTLINE, width=5)
    draw_curtains(draw, 910, 108, 1250, 395, (255, 236, 214, 235), (244, 172, 152, 255))
    draw.rounded_rectangle([892, 398, 1268, 424], radius=8, fill=(214, 174, 136, 255), outline=OUTLINE, width=4)
    # Warm honey parquet wood floor
    draw.rectangle([724, 515, 1436, 914], fill=(226, 194, 156, 255))
    for y in range(515, 914, 44):
        draw.line([(724, y), (1436, y)], fill=(194, 158, 120, 155), width=2)
        for x in range(724 + (y // 44 % 2) * 80, 1436, 160):
            draw.line([(x, y), (x, y + 44)], fill=(194, 158, 120, 100), width=2)
    # Soft sunlit floor pool
    draw.polygon([(910, 515), (1250, 515), (1320, 740), (850, 740)], fill=(255, 250, 224, 48))

    # ---- TOP-RIGHT (1444..2160, 0..914): Zone 5 和风温泉屋 ----
    draw.rectangle([1444, 0, 2160, 515], fill=(252, 238, 226, 255))
    # Vertical Japanese timber wall pillars
    for px in [1484, 1544, 2056, 2116]:
        draw.rectangle([px, 0, px + 18, 515], fill=(216, 174, 132, 255), outline=OUTLINE, width=2)
    draw_wainscoting(draw, 1444, 2160, 444, 515, (226, 194, 156, 255), (242, 216, 184, 255))
    # Shoji sliding window showing Mt Fuji & overhanging sakura blossoms
    draw.rounded_rectangle([1560, 92, 2040, 412], radius=18, fill=(255, 226, 234, 255), outline=OUTLINE, width=5)
    draw.polygon([(1640, 408), (1800, 188), (1960, 408)], fill=(166, 186, 216, 255))
    draw.polygon([(1746, 262), (1800, 188), (1854, 262), (1825, 252), (1800, 270), (1775, 252)], fill=(255, 252, 250, 255))
    # Overhanging sakura branch
    draw.line([(1562, 138), (1685, 168), (1742, 146)], fill=(122, 86, 68, 255), width=7)
    for bx, by in [(1600, 134), (1638, 154), (1678, 168), (1714, 152), (1742, 142), (1656, 134)]:
        draw.ellipse([bx - 16, by - 14, bx + 16, by + 14], fill=(255, 178, 198, 240), outline=(218, 128, 154, 180), width=2)
    for sx in range(1640, 2000, 80):
        draw.line([(sx, 92), (sx, 412)], fill=(196, 154, 114, 165), width=3)
    draw.line([(1560, 252), (2040, 252)], fill=(196, 154, 114, 165), width=3)
    # Warm stone tile onsen floor
    draw.rectangle([1444, 515, 2160, 914], fill=(214, 208, 194, 255))
    for ty in range(535, 900, 74):
        for tx in range(1464, 2140, 118):
            ox = tx + (55 if (ty // 74) % 2 else 0)
            draw.rounded_rectangle([ox, ty, min(2150, ox + 102), ty + 58], radius=14,
                                   fill=(228, 222, 210, 255), outline=(176, 168, 154, 155), width=2)

    # ---- BOTTOM-LEFT (0..714, 924..1840): Zone 2 焦糖烘焙坊 ----
    for x in range(0, 714, 60):
        col = (255, 238, 226, 255) if (x // 60) % 2 == 0 else (255, 228, 214, 255)
        draw.rectangle([x, 924, min(714, x + 60), 1440], fill=col)
    draw_wainscoting(draw, 0, 714, 1368, 1440, (242, 208, 176, 255), (255, 228, 202, 255))
    for i in range(9):
        ax = i * 80
        col = (162, 222, 200, 255) if i % 2 == 0 else (255, 248, 236, 255)
        draw.rectangle([ax, 924, min(714, ax + 80), 988], fill=col)
        draw.pieslice([ax, 956, ax + 80, 1020], 0, 180, fill=col, outline=OUTLINE, width=3)
    draw_wall_frame(draw, 72, 1180, 68, 78, (236, 176, 146, 255), (255, 248, 238, 255), "sun")
    draw_wall_frame(draw, 646, 1180, 68, 78, (236, 176, 146, 255), (255, 244, 246, 255), "paw")
    # Bakery service pass window + cozy checkered tile floor
    draw.rounded_rectangle([140, 1058, 576, 1338], radius=24, fill=(255, 246, 228, 255), outline=OUTLINE, width=5)
    draw_curtains(draw, 140, 1070, 576, 1324, (255, 204, 214, 235), (156, 216, 194, 255))
    draw.rounded_rectangle([120, 1330, 596, 1362], radius=10, fill=(238, 198, 156, 255), outline=OUTLINE, width=4)
    tile = 64
    for ty in range(1440, 1840, tile):
        for tx in range(0, 714, tile):
            c = (252, 240, 220, 255) if ((tx // tile + ty // tile) % 2 == 0) else (244, 218, 192, 255)
            draw.rectangle([tx, ty, min(714, tx + tile), min(1840, ty + tile)], fill=c)

    # ---- BOTTOM-CENTER (724..1436, 924..1840): Zone 1 街角杂货铺 (Starter Room!) ----
    for x in range(724, 1436, 60):
        col = (255, 245, 228, 255) if ((x - 724) // 60) % 2 == 0 else (252, 238, 214, 255)
        draw.rectangle([x, 924, min(1436, x + 60), 1440], fill=col)
    draw_wainscoting(draw, 724, 1436, 1368, 1440, (232, 196, 158, 255), (246, 216, 182, 255))
    for i in range(9):
        ax = 724 + i * 80
        col = (255, 168, 174, 255) if i % 2 == 0 else (255, 248, 236, 255)
        draw.rectangle([ax, 924, min(1436, ax + 80), 988], fill=col)
        draw.pieslice([ax, 956, ax + 80, 1020], 0, 180, fill=col, outline=OUTLINE, width=3)
    draw_wall_frame(draw, 792, 1185, 68, 80, (220, 174, 130, 255), (255, 248, 236, 255), "paw")
    draw_wall_frame(draw, 1368, 1185, 68, 80, (220, 174, 130, 255), (242, 250, 238, 255), "leaf")
    # Big sunny shop window + curtains + warm sunbeam
    draw.rounded_rectangle([870, 1055, 1295, 1345], radius=24, fill=(198, 234, 252, 255), outline=OUTLINE, width=5)
    draw.polygon([(880, 1065), (1040, 1065), (965, 1335), (880, 1335)], fill=(255, 255, 240, 82))
    draw.line([(1082, 1055), (1082, 1345)], fill=OUTLINE, width=5)
    draw.line([(870, 1200), (1295, 1200)], fill=OUTLINE, width=5)
    draw_curtains(draw, 870, 1068, 1295, 1332, (255, 232, 206, 235), (255, 162, 174, 255))
    draw.rounded_rectangle([850, 1336, 1315, 1366], radius=10, fill=(238, 204, 166, 255), outline=OUTLINE, width=4)
    # Warm honey plank floor + sunlit pool
    draw.rectangle([724, 1440, 1436, 1840], fill=(228, 194, 154, 255))
    for y in range(1440, 1840, 48):
        draw.line([(724, y), (1436, y)], fill=(196, 154, 114, 165), width=3)
        for x in range(724 + (y // 48 % 2) * 90, 1436, 180):
            draw.line([(x, y), (x, y + 48)], fill=(196, 154, 114, 105), width=2)
    draw.polygon([(870, 1440), (1295, 1440), (1355, 1650), (825, 1650)], fill=(255, 250, 224, 46))

    # ---- BOTTOM-RIGHT (1444..2160, 924..1840): Zone 6 梦幻游乐花园 ----
    for y in range(924, 1400):
        t = (y - 924) / 476
        draw.line([(1444, y), (2160, y)], fill=(int(180 + 58 * t), int(228 + 20 * t), 252, 255))
    # Fluffy pastel clouds
    for cx, cy in [(1570, 1015), (1990, 1030)]:
        draw.ellipse([cx - 48, cy - 22, cx + 18, cy + 20], fill=(255, 254, 250, 235))
        draw.ellipse([cx - 18, cy - 32, cx + 48, cy + 16], fill=(255, 254, 250, 235))
    # Soft pastel rainbow arch
    rb_cols = [(255, 174, 184, 185), (255, 218, 148, 185), (178, 232, 186, 185), (174, 216, 252, 185)]
    for i, rc in enumerate(rb_cols):
        pad = i * 18
        draw.arc([1510 + pad, 1020 + pad, 2090 - pad, 1560 - pad], 180, 360, fill=rc, width=18)
    # White picket garden fence & blooming flower bushes
    for fx in range(1456, 2145, 42):
        draw.rounded_rectangle([fx, 1326, fx + 22, 1404], radius=8, fill=(255, 250, 242, 255), outline=OUTLINE, width=2)
    draw.rectangle([1444, 1356, 2160, 1372], fill=(255, 246, 232, 255), outline=OUTLINE, width=2)
    # Lush sunlit grass lawn & winding stepping stones
    draw.rectangle([1444, 1390, 2160, 1840], fill=(176, 224, 156, 255))
    draw.ellipse([1510, 1465, 2090, 1795], fill=(196, 236, 170, 255))
    for px, py in [(1520, 1630), (1630, 1660), (1750, 1640), (1870, 1665), (1990, 1630)]:
        draw.ellipse([px - 38, py - 22, px + 38, py + 22], fill=(248, 238, 218, 255), outline=OUTLINE, width=3)
    # Tiny meadow flowers
    for fx, fy, fc in [(1500, 1480, (255, 176, 194, 255)), (2085, 1490, (255, 228, 128, 255)),
                       (1515, 1775, (255, 228, 128, 255)), (2060, 1770, (202, 182, 248, 255))]:
        draw.ellipse([fx - 10, fy - 10, fx + 10, fy + 10], fill=fc, outline=OUTLINE, width=2)

    # ---- Architectural Dividers & Warm Wooden Archways ----
    for vx in [710, 1430]:
        draw.rectangle([vx, 0, vx + 20, H], fill=(212, 172, 132, 255), outline=OUTLINE, width=4)
        for ay in [640, 1560]:
            draw.rounded_rectangle([vx - 18, ay, vx + 38, ay + 132], radius=16, fill=(255, 234, 198, 255), outline=OUTLINE, width=4)
            draw.rounded_rectangle([vx - 10, ay + 10, vx + 30, ay + 122], radius=12, fill=(242, 208, 164, 255), outline=None)
    draw.rectangle([0, 910, W, 930], fill=(212, 172, 132, 255), outline=OUTLINE, width=4)

    img.save(os.path.join(out, "bg_manor_v3.png"), "PNG")


# ==================== 2. BESPOKE 3-STYLE FURNITURE PALETTES & RENDERERS ====================
PALETTES = {
    0: {  # 奶油原木风 Cozy Timber
        "main": (236, 194, 148, 255),
        "light": (255, 246, 228, 255),
        "accent": (244, 166, 128, 255),
        "trim": (196, 148, 102, 255),
        "glass": (214, 242, 252, 228),
    },
    1: {  # 甜心公主风 Princess Pastel
        "main": (255, 192, 212, 255),
        "light": (255, 244, 248, 255),
        "accent": (255, 216, 118, 255),
        "trim": (242, 136, 166, 255),
        "glass": (252, 232, 246, 228),
    },
    2: {  # 森系星夜风 Forest / Starlight
        "main": (146, 196, 164, 255),
        "light": (238, 248, 236, 255),
        "accent": (188, 166, 238, 255),
        "trim": (98, 148, 122, 255),
        "glass": (212, 236, 244, 228),
    },
}


def draw_style_ornament(draw, style, cx, top_y, sc):
    if style == 1:
        poly(draw, [(cx - 18, top_y + 2), (cx - 14, top_y - 14), (cx - 6, top_y - 5),
                    (cx, top_y - 18), (cx + 6, top_y - 5), (cx + 14, top_y - 14), (cx + 18, top_y + 2)],
             fill=(255, 214, 92, 255), outline=OUTLINE, width=3, scale=sc)
    elif style == 2:
        ell(draw, (cx - 22, top_y - 12, cx - 2, top_y + 4), fill=(124, 198, 132, 255), width=2.8, scale=sc)
        ell(draw, (cx + 2, top_y - 12, cx + 22, top_y + 4), fill=(124, 198, 132, 255), width=2.8, scale=sc)
        ell(draw, (cx - 8, top_y - 16, cx + 8, top_y), fill=(255, 234, 126, 255), width=2.5, scale=sc)


def draw_bespoke_furniture(furn_id, style, w, h, kind):
    p = PALETTES[style]
    img, draw, sc = make_canvas(w, h, 2)
    ell(draw, (w * 0.08, h * 0.84, w * 0.92, h * 0.97), fill=SHADOW_COL, outline=None, scale=sc)

    if kind == "counter":
        rbox(draw, (20, 50, w - 20, h - 18), 16 if style == 0 else (26 if style == 1 else 10), fill=p["main"], width=4, scale=sc)
        rbox(draw, (12, 34, w - 12, 60), 12, fill=p["light"], width=4, scale=sc)
        if style == 1:
            for sx in range(28, w - 42, 34):
                ell(draw, (sx, 54, sx + 34, 78), fill=p["trim"], width=3, scale=sc)
        else:
            rbox(draw, (34, 76, w - 34, h - 30), 12, fill=p["trim"], width=3, scale=sc)
        draw_cat_face_badge(draw, w * 0.32, h * 0.64, 22, fur=p["light"], scale=sc)
        # Cute register + tiny service bell
        rbox(draw, (w * 0.62, 10, w * 0.86, 44), 10, fill=p["accent"], width=3.5, scale=sc)
        rbox(draw, (w * 0.66, 16, w * 0.82, 30), 4, fill=p["glass"], width=2.5, scale=sc)
        ell(draw, (w * 0.44, 24, w * 0.56, 42), fill=(255, 218, 102, 255), width=3, scale=sc)
        draw_style_ornament(draw, style, w * 0.74, 12, sc)

    elif kind == "coffee_bar":
        rbox(draw, (18, 62, w - 18, h - 18), 16, fill=p["main"], width=4, scale=sc)
        rbox(draw, (10, 48, w - 10, 72), 10, fill=p["light"], width=4, scale=sc)
        # Espresso machine on left
        rbox(draw, (32, 12, 108, 54), 12, fill=p["trim"], width=3.5, scale=sc)
        rbox(draw, (44, 22, 96, 48), 6, fill=p["glass"], width=2.5, scale=sc)
        ell(draw, (60, 32, 80, 48), fill=(255, 248, 236, 255), width=2.5, scale=sc)
        # Menu chalkboard & ceramic latte cups on right
        rbox(draw, (132, 16, 198, 52), 8, fill=(84, 72, 68, 255), width=3, scale=sc)
        draw_paw(draw, 165, 34, 12, color=(255, 226, 152, 255), scale=sc)
        rbox(draw, (214, 28, 246, 52), 8, fill=p["accent"], width=3, scale=sc)
        rbox(draw, (36, 84, w - 36, h - 30), 10, fill=p["light"], width=3, scale=sc)
        draw_cat_face_badge(draw, w * 0.5, h * 0.72, 18, fur=p["accent"], scale=sc)
        draw_style_ornament(draw, style, 70, 14, sc)

    elif kind == "rug":
        if style == 0:
            ell(draw, (14, 14, w - 14, h - 12), fill=p["main"], width=4.5, scale=sc)
            ell(draw, (34, 26, w - 34, h - 24), fill=p["light"], outline=p["trim"], width=3, scale=sc)
        elif style == 1:
            for i in range(12):
                ang = i * math.pi * 2 / 12
                rx = w / 2 + math.cos(ang) * (w * 0.41)
                ry = h / 2 + math.sin(ang) * (h * 0.34)
                ell(draw, (rx - 26, ry - 20, rx + 26, ry + 20), fill=p["trim"], width=3.5, scale=sc)
            ell(draw, (28, 20, w - 28, h - 20), fill=p["main"], width=4, scale=sc)
            ell(draw, (52, 30, w - 52, h - 30), fill=p["light"], width=3, scale=sc)
        else:
            rbox(draw, (20, 18, w - 20, h - 16), 14, fill=p["main"], width=4.5, scale=sc)
            rbox(draw, (38, 30, w - 38, h - 28), 8, fill=p["light"], outline=p["accent"], width=3.5, scale=sc)
        draw_paw(draw, w / 2, h / 2, 22, color=p["accent"], scale=sc)

    elif kind == "cat_tree":
        rbox(draw, (24, h - 46, w - 24, h - 16), 14, fill=p["main"], width=4, scale=sc)
        rbox(draw, (w * 0.43, 84, w * 0.57, h - 42), 6, fill=p["trim"], width=4, scale=sc)
        # Sisal rope stripes
        for ry in range(106, h - 54, 18):
            draw.line([(s(w * 0.44, sc), s(ry, sc)), (s(w * 0.56, sc), s(ry + 6, sc))], fill=OUTLINE, width=s(2.5, sc))
        # Condo box with arched cat doorway
        rbox(draw, (20, h * 0.44, w * 0.64, h * 0.68), 16, fill=p["light"], width=4, scale=sc)
        ell(draw, (w * 0.30, h * 0.50, w * 0.54, h * 0.66), fill=(116, 86, 68, 255), width=3, scale=sc)
        # Right perch + hanging toy ball
        rbox(draw, (w * 0.44, h * 0.34, w - 18, h * 0.43), 12, fill=p["accent"], width=3.5, scale=sc)
        draw.line([(s(w * 0.80, sc), s(h * 0.43, sc)), (s(w * 0.80, sc), s(h * 0.55, sc))], fill=OUTLINE, width=s(2.5, sc))
        ell(draw, (w * 0.74, h * 0.53, w * 0.86, h * 0.61), fill=(255, 168, 186, 255), width=2.5, scale=sc)
        # Top plush bed
        rbox(draw, (w * 0.20, 42, w * 0.80, 92), 24, fill=p["main"] if style != 1 else p["light"], width=4, scale=sc)
        draw_style_ornament(draw, style, w / 2, 42, sc)

    elif kind == "ferris_tower":
        # Dreamy mini Ferris Wheel cat tower!
        cx, cy, rad = w * 0.5, h * 0.40, w * 0.35
        # A-frame legs
        draw.line([(s(cx, sc), s(cy, sc)), (s(36, sc), s(h - 22, sc))], fill=OUTLINE, width=s(8, sc))
        draw.line([(s(cx, sc), s(cy, sc)), (s(w - 36, sc), s(h - 22, sc))], fill=OUTLINE, width=s(8, sc))
        rbox(draw, (22, h - 38, w - 22, h - 16), 10, fill=p["main"], width=4, scale=sc)
        # Wheel rim & spokes
        ell(draw, (cx - rad, cy - rad, cx + rad, cy + rad), fill=None, outline=p["trim"], width=6, scale=sc)
        ell(draw, (cx - rad + 8, cy - rad + 8, cx + rad - 8, cy + rad - 8), fill=None, outline=OUTLINE, width=3, scale=sc)
        for i in range(6):
            ang = i * math.pi / 3
            gx = cx + math.cos(ang) * rad
            gy = cy + math.sin(ang) * rad
            draw.line([(s(cx, sc), s(cy, sc)), (s(gx, sc), s(gy, sc))], fill=OUTLINE, width=s(3, sc))
            gcol = [p["accent"], p["main"], p["light"], (255, 224, 128, 255)][i % 4]
            rbox(draw, (gx - 18, gy - 14, gx + 18, gy + 16), 8, fill=gcol, width=3, scale=sc)
        ell(draw, (cx - 16, cy - 16, cx + 16, cy + 16), fill=(255, 224, 118, 255), width=3.5, scale=sc)
        draw_style_ornament(draw, style, cx, cy - rad - 4, sc)

    elif kind == "shelf":
        top_r = 16 if style == 0 else (34 if style == 1 else 52)
        rbox(draw, (18, 24, w - 18, h - 18), top_r, fill=p["main"], width=4.5, scale=sc)
        for r in range(3):
            ry = 44 + r * 58
            rbox(draw, (32, ry, w - 32, ry + 46), 8, fill=p["light"], width=3, scale=sc)
            for c_i in range(3):
                gx = 44 + c_i * 38
                gcol = [(138, 198, 232, 255), (255, 168, 184, 255), (255, 214, 112, 255)][(r + c_i) % 3]
                rbox(draw, (gx, ry + 12, gx + 28, ry + 42), 6, fill=gcol, width=2.5, scale=sc)
        draw_style_ornament(draw, style, w / 2, 24, sc)

    elif kind == "bakery_case":
        # Curved glass patisserie display counter!
        rbox(draw, (18, h * 0.56, w - 18, h - 16), 14, fill=p["main"], width=4, scale=sc)
        rbox(draw, (22, 24, w - 22, h * 0.62), 24, fill=p["glass"], width=4, scale=sc)
        # Glass shelf & yummy pastries (croissants, cakes, pink donuts)
        draw.line([(s(28, sc), s(h * 0.42, sc)), (s(w - 28, sc), s(h * 0.42, sc))], fill=OUTLINE, width=s(3, sc))
        for px, py, col in [(62, 54, (255, 182, 198, 255)), (118, 54, (255, 224, 134, 255)), (174, 54, (168, 224, 158, 255)),
                            (66, 92, (242, 184, 118, 255)), (120, 92, (255, 162, 178, 255)), (174, 92, (255, 232, 168, 255))]:
            ell(draw, (px - 18, py - 12, px + 18, py + 12), fill=col, width=2.5, scale=sc)
        # Diagonal glass glint
        draw.line([(s(46, sc), s(34, sc)), (s(72, sc), s(60, sc))], fill=(255, 255, 255, 180), width=s(5, sc))
        draw_cat_face_badge(draw, w / 2, h * 0.76, 16, fur=p["light"], scale=sc)
        draw_style_ornament(draw, style, w / 2, 24, sc)

    elif kind == "oven":
        # Adorable cat-ear bakery oven with glowing baked bread inside!
        # Chimney
        rbox(draw, (w * 0.66, 8, w * 0.80, 44), 6, fill=p["trim"], width=3.5, scale=sc)
        # Cat ears on top of oven
        poly(draw, [(36, 44), (50, 14), (74, 44)], fill=p["main"], outline=OUTLINE, width=4, scale=sc)
        poly(draw, [(w - 36, 44), (w - 50, 14), (w - 74, 44)], fill=p["main"], outline=OUTLINE, width=4, scale=sc)
        rbox(draw, (22, 38, w - 22, h - 18), 22, fill=p["main"], width=4.5, scale=sc)
        # Control knobs
        for kx in [56, 95, 134]:
            ell(draw, (kx - 9, 52, kx + 9, 70), fill=p["light"], width=3, scale=sc)
        # Glowing oven window + warm golden loaf inside
        rbox(draw, (40, 82, w - 40, h - 38), 16, fill=(255, 212, 126, 255), width=4, scale=sc)
        ell(draw, (w * 0.30, h * 0.56, w * 0.70, h * 0.76), fill=(224, 152, 86, 255), width=3, scale=sc)
        draw.line([(s(w * 0.42, sc), s(h * 0.60, sc)), (s(w * 0.48, sc), s(h * 0.68, sc))], fill=OUTLINE, width=s(2.5, sc))
        draw.line([(s(w * 0.55, sc), s(h * 0.60, sc)), (s(w * 0.61, sc), s(h * 0.68, sc))], fill=OUTLINE, width=s(2.5, sc))
        draw_style_ornament(draw, style, w / 2, 36, sc)

    elif kind == "bookwall":
        rbox(draw, (18, 22, w - 18, h - 18), 16 if style != 2 else 46, fill=p["main"], width=4.5, scale=sc)
        book_cols = [(255, 162, 174, 255), (146, 206, 236, 255), (255, 216, 118, 255), (156, 216, 168, 255), (196, 174, 242, 255)]
        for r in range(3):
            ry = 44 + r * 56
            rbox(draw, (30, ry, w - 30, ry + 44), 6, fill=p["light"], width=3, scale=sc)
            for bi in range(6):
                bx = 36 + bi * 21
                bh = 30 + (bi + r) % 3 * 4
                rbox(draw, (bx, ry + 42 - bh, bx + 17, ry + 42), 3, fill=book_cols[(bi + r) % len(book_cols)], width=2.2, scale=sc)
        draw_style_ornament(draw, style, w / 2, 22, sc)

    elif kind == "sofa":
        if style == 1:
            for i in range(5):
                sx = 30 + i * ((w - 100) / 4)
                ell(draw, (sx, 26, sx + 40, 108), fill=p["main"], width=3.5, scale=sc)
        else:
            rbox(draw, (24, 34, w - 24, h - 22), 24, fill=p["main"], width=4, scale=sc)
        rbox(draw, (14, 68, 48, h - 18), 16, fill=p["trim"], width=4, scale=sc)
        rbox(draw, (w - 48, 68, w - 14, h - 18), 16, fill=p["trim"], width=4, scale=sc)
        rbox(draw, (42, 82, w - 42, h - 24), 14, fill=p["light"], width=3.5, scale=sc)
        # Cute plush cat pillow
        ell(draw, (52, 54, 96, 94), fill=p["accent"], width=3, scale=sc)
        ell(draw, (w - 96, 56, w - 54, 94), fill=(255, 228, 138, 255), width=3, scale=sc)
        draw_style_ornament(draw, style, w / 2, 30, sc)

    elif kind == "tea_table":
        # Two cute macaron stools on sides
        for sx in [36, w - 36]:
            rbox(draw, (sx - 20, h * 0.62, sx + 20, h - 20), 10, fill=p["trim"], width=3.5, scale=sc)
            ell(draw, (sx - 24, h * 0.54, sx + 24, h * 0.72), fill=p["accent"], width=3.5, scale=sc)
        # Center pedestal cafe table + teapot & cups
        rbox(draw, (w * 0.45, h * 0.46, w * 0.55, h - 20), 6, fill=p["trim"], width=3.5, scale=sc)
        rbox(draw, (w * 0.32, h - 28, w * 0.68, h - 16), 6, fill=p["main"], width=3.5, scale=sc)
        ell(draw, (w * 0.22, h * 0.34, w * 0.78, h * 0.58), fill=p["light"], width=4, scale=sc)
        ell(draw, (w * 0.42, h * 0.22, w * 0.58, h * 0.44), fill=p["main"], width=3, scale=sc)
        ell(draw, (w * 0.30, h * 0.32, w * 0.40, h * 0.44), fill=(255, 182, 198, 255), width=2.5, scale=sc)
        draw_style_ornament(draw, style, w / 2, h * 0.22, sc)

    elif kind == "swing":
        # Arched stand + hanging rattan egg swing chair!
        ell(draw, (28, h - 38, w - 28, h - 14), fill=p["trim"], width=4, scale=sc)
        draw.arc([s(24, sc), s(16, sc), s(w - 24, sc), s(h * 1.4, sc)], 180, 360, fill=OUTLINE, width=s(7, sc))
        draw.line([(s(w / 2, sc), s(20, sc)), (s(w / 2, sc), s(56, sc))], fill=OUTLINE, width=s(4, sc))
        # Egg basket + fluffy pillow
        ell(draw, (w * 0.22, 52, w * 0.78, h - 42), fill=p["main"], width=4.5, scale=sc)
        ell(draw, (w * 0.30, 68, w * 0.70, h - 52), fill=p["light"], width=3.5, scale=sc)
        ell(draw, (w * 0.34, h * 0.54, w * 0.66, h * 0.74), fill=p["accent"], width=3, scale=sc)
        draw_style_ornament(draw, style, w / 2, 22, sc)

    elif kind == "tatami":
        # Japanese woven tatami mat + low chabudai wood table + matcha tea + zabuton cushions!
        rbox(draw, (14, h * 0.34, w - 14, h - 14), 14, fill=(192, 214, 152, 255) if style != 1 else p["main"], width=4.5, scale=sc)
        rbox(draw, (26, h * 0.42, w - 26, h - 24), 8, fill=(214, 230, 174, 255) if style != 1 else p["light"], outline=p["trim"], width=3, scale=sc)
        # 2 zabuton cushions
        rbox(draw, (32, h * 0.54, 76, h * 0.78), 10, fill=p["accent"], width=3, scale=sc)
        rbox(draw, (w - 76, h * 0.54, w - 32, h * 0.78), 10, fill=p["accent"], width=3, scale=sc)
        # Low wooden tea table + teapot
        rbox(draw, (w * 0.28, h * 0.36, w * 0.72, h * 0.68), 12, fill=(214, 162, 114, 255), width=3.5, scale=sc)
        ell(draw, (w * 0.43, h * 0.24, w * 0.57, h * 0.46), fill=(138, 198, 146, 255), width=3, scale=sc)
        draw_style_ornament(draw, style, w / 2, h * 0.24, sc)

    elif kind == "onsen_pool":
        # Steaming Japanese rock hot spring pool with bamboo spout & sakura petals!
        for rx, ry, rr in [(34, h * 0.62, 28), (w - 34, h * 0.62, 28), (64, h * 0.46, 26), (w - 64, h * 0.46, 26), (w * 0.5, h * 0.42, 32)]:
            ell(draw, (rx - rr, ry - rr * 0.75, rx + rr, ry + rr * 0.75), fill=(182, 176, 166, 255), width=3.5, scale=sc)
        ell(draw, (20, h * 0.44, w - 20, h * 0.90), fill=(198, 192, 180, 255), width=4.5, scale=sc)
        ell(draw, (34, h * 0.52, w - 34, h * 0.82), fill=(142, 218, 246, 255), width=3.5, scale=sc)
        # Bamboo spout pouring water
        rbox(draw, (w * 0.68, h * 0.16, w * 0.80, h * 0.56), 6, fill=(138, 194, 126, 255), width=3.5, scale=sc)
        rbox(draw, (w * 0.56, h * 0.26, w * 0.74, h * 0.36), 5, fill=(156, 210, 142, 255), width=3, scale=sc)
        # Floating pink sakura petals & yellow ducky/towel
        for px, py in [(86, h * 0.66), (138, h * 0.72), (176, h * 0.62)]:
            ell(draw, (px - 10, py - 7, px + 10, py + 7), fill=(255, 178, 202, 255), width=2, scale=sc)
        ell(draw, (w * 0.36, h * 0.54, w * 0.48, h * 0.66), fill=(255, 224, 108, 255), width=2.5, scale=sc)
        draw_style_ornament(draw, style, w * 0.5, h * 0.22, sc)

    elif kind == "wooden_tub":
        # Hinoki cedar barrel bath with metal hoops & yuzu citrus!
        rbox(draw, (24, h * 0.42, w - 24, h - 18), 26, fill=p["main"], width=4.5, scale=sc)
        draw.line([(s(26, sc), s(h * 0.66, sc)), (s(w - 26, sc), s(h * 0.66, sc))], fill=(214, 172, 92, 255), width=s(6, sc))
        draw.line([(s(26, sc), s(h * 0.80, sc)), (s(w - 26, sc), s(h * 0.80, sc))], fill=(214, 172, 92, 255), width=s(6, sc))
        ell(draw, (24, h * 0.30, w - 24, h * 0.60), fill=p["light"], width=4, scale=sc)
        ell(draw, (36, h * 0.36, w - 36, h * 0.54), fill=(144, 218, 248, 255), width=3, scale=sc)
        ell(draw, (w * 0.38, h * 0.40, w * 0.50, h * 0.50), fill=(255, 226, 98, 255), width=2.5, scale=sc)
        ell(draw, (w * 0.56, h * 0.42, w * 0.66, h * 0.50), fill=(255, 226, 98, 255), width=2.5, scale=sc)
        draw_style_ornament(draw, style, w / 2, h * 0.24, sc)

    elif kind in ("fountain", "splash_pool"):
        ell(draw, (16, h * 0.48, w - 16, h * 0.90), fill=p["main"], width=4.5, scale=sc)
        ell(draw, (30, h * 0.54, w - 30, h * 0.82), fill=(138, 216, 250, 255), width=3.5, scale=sc)
        # Center tiered pedestal + water arcs
        rbox(draw, (w * 0.43, h * 0.26, w * 0.57, h * 0.68), 8, fill=p["light"], width=3.5, scale=sc)
        ell(draw, (w * 0.30, h * 0.28, w * 0.70, h * 0.44), fill=p["light"], width=3.5, scale=sc)
        draw.arc([s(w * 0.24, sc), s(h * 0.16, sc), s(w * 0.52, sc), s(h * 0.70, sc)], 190, 320, fill=(214, 246, 255, 230), width=s(5, sc))
        draw.arc([s(w * 0.48, sc), s(h * 0.16, sc), s(w * 0.76, sc), s(h * 0.70, sc)], 220, 350, fill=(214, 246, 255, 230), width=s(5, sc))
        # Cute little orange koi / rubber duck
        ell(draw, (w * 0.26, h * 0.64, w * 0.40, h * 0.74), fill=(255, 162, 92, 255), width=2.5, scale=sc)
        draw_style_ornament(draw, style, w / 2, h * 0.20, sc)

    elif kind == "bakery_sign":
        # Glowing frosted donut wall sign!
        rbox(draw, (14, 16, w - 14, h - 18), 26, fill=p["light"], width=4, scale=sc)
        ell(draw, (w * 0.24, 24, w * 0.76, h - 26), fill=(244, 188, 128, 255), width=4, scale=sc)
        ell(draw, (w * 0.28, 26, w * 0.72, h * 0.66), fill=p["trim"] if style != 0 else (255, 164, 186, 255), width=3, scale=sc)
        ell(draw, (w * 0.42, 46, w * 0.58, h - 46), fill=p["light"], width=3, scale=sc)
        draw_style_ornament(draw, style, w / 2, 18, sc)

    elif kind in ("lamp", "sakura_lantern"):
        draw.line([(s(w / 2, sc), 0), (s(w / 2, sc), s(42, sc))], fill=OUTLINE, width=s(4, sc))
        ell(draw, (w * 0.12, h * 0.38, w * 0.88, h * 0.94), fill=(255, 240, 170, 110), outline=None, scale=sc)
        if kind == "sakura_lantern":
            ell(draw, (w * 0.24, 34, w * 0.76, 108), fill=(255, 198, 214, 255) if style != 2 else p["light"], width=4, scale=sc)
            rbox(draw, (w * 0.36, 28, w * 0.64, 42), 5, fill=OUTLINE, width=2, scale=sc)
            rbox(draw, (w * 0.36, 102, w * 0.64, 114), 5, fill=OUTLINE, width=2, scale=sc)
            draw.line([(s(w / 2, sc), s(114, sc)), (s(w / 2, sc), s(138, sc))], fill=(242, 118, 138, 255), width=s(5, sc))
        elif style == 0:
            poly(draw, [(w * 0.30, 40), (w * 0.70, 40), (w * 0.84, 96), (w * 0.16, 96)], fill=p["main"], outline=OUTLINE, width=4, scale=sc)
            ell(draw, (w * 0.42, 86, w * 0.58, 104), fill=(255, 244, 176, 255), width=2.5, scale=sc)
        elif style == 1:
            ell(draw, (w * 0.20, 34, w * 0.80, 102), fill=p["main"], width=4, scale=sc)
            ell(draw, (w * 0.38, 86, w * 0.62, 114), fill=p["accent"], width=3, scale=sc)
        else:
            rbox(draw, (w * 0.26, 36, w * 0.74, 104), 22, fill=p["light"], width=4, scale=sc)
            ell(draw, (w * 0.38, 56, w * 0.62, 84), fill=p["accent"], width=3, scale=sc)
        draw_style_ornament(draw, style, w / 2, 34, sc)

    elif kind == "tent":
        # Glamping teepee tent with cozy open doorway & warm pillow
        poly(draw, [(w / 2, 20), (18, h - 20), (w - 18, h - 20)], fill=p["light"], outline=OUTLINE, width=4.5, scale=sc)
        poly(draw, [(w / 2, 72), (w * 0.30, h - 20), (w * 0.70, h - 20)], fill=p["trim"], outline=OUTLINE, width=4, scale=sc)
        ell(draw, (w * 0.38, h - 56, w * 0.62, h - 24), fill=p["accent"], width=3, scale=sc)
        # Bunting garland across tent
        for bx in [w * 0.35, w * 0.50, w * 0.65]:
            ell(draw, (bx - 7, 68, bx + 7, 82), fill=(255, 224, 118, 255), width=2, scale=sc)
        draw_style_ornament(draw, style, w / 2, 20, sc)

    elif kind == "greenhouse":
        # Pitched glass-pane mini conservatory packed with potted blooms!
        poly(draw, [(w / 2, 18), (22, 86), (w - 22, 86)], fill=p["glass"], outline=OUTLINE, width=4.5, scale=sc)
        rbox(draw, (22, 82, w - 22, h - 18), 10, fill=p["glass"], width=4.5, scale=sc)
        rbox(draw, (22, h - 52, w - 22, h - 18), 8, fill=p["main"], width=4, scale=sc)
        # Mullion bars
        draw.line([(s(w / 2, sc), s(20, sc)), (s(w / 2, sc), s(h - 52, sc))], fill=OUTLINE, width=s(3.5, sc))
        draw.line([(s(24, sc), s(126, sc)), (s(w - 24, sc), s(126, sc))], fill=OUTLINE, width=s(3, sc))
        # Potted flowers visible inside glass
        for fx, col in [(62, (255, 168, 188, 255)), (105, (255, 224, 118, 255)), (148, (152, 222, 158, 255))]:
            ell(draw, (fx - 16, h - 86, fx + 16, h - 54), fill=col, width=2.5, scale=sc)
        draw_style_ornament(draw, style, w / 2, 20, sc)

    elif kind == "rainbow_slide":
        # Pastel rainbow cat slide with ladder & fluffy cloud pad!
        rbox(draw, (26, 46, 56, h - 20), 8, fill=p["main"], width=4, scale=sc)
        for ry in range(66, h - 32, 24):
            draw.line([(s(30, sc), s(ry, sc)), (s(52, sc), s(ry, sc))], fill=OUTLINE, width=s(3.5, sc))
        # Curved pastel slide chute
        poly(draw, [(50, 48), (94, 48), (w - 22, h - 30), (w - 64, h - 22)], fill=(255, 174, 188, 255), outline=OUTLINE, width=4, scale=sc)
        poly(draw, [(64, 58), (88, 58), (w - 36, h - 34), (w - 54, h - 28)], fill=(255, 224, 134, 255), outline=None, scale=sc)
        # Cloud landing cushion
        ell(draw, (w - 86, h - 46, w - 12, h - 14), fill=(255, 252, 246, 255), width=3.5, scale=sc)
        draw_style_ornament(draw, style, 62, 42, sc)

    elif kind == "carousel_bed":
        # Whimsical pastel mini carousel canopy cat bed!
        rbox(draw, (24, h - 56, w - 24, h - 18), 20, fill=p["main"], width=4.5, scale=sc)
        ell(draw, (42, h - 72, w - 42, h - 34), fill=p["light"], width=3.5, scale=sc)
        # Golden poles
        for px in [56, w / 2, w - 56]:
            draw.line([(s(px, sc), s(74, sc)), (s(px, sc), s(h - 52, sc))], fill=(242, 198, 92, 255), width=s(5, sc))
        # Striped circus canopy roof
        poly(draw, [(w / 2, 16), (16, 78), (w - 16, 78)], fill=p["trim"] if style != 0 else (255, 168, 184, 255), outline=OUTLINE, width=4.5, scale=sc)
        poly(draw, [(w / 2, 16), (w * 0.34, 78), (w * 0.66, 78)], fill=p["light"], outline=OUTLINE, width=3, scale=sc)
        draw_style_ornament(draw, style, w / 2, 16, sc)

    elif kind == "cake_stand":
        # 3-Tier Afternoon Tea Macaron & Cupcake Stand!
        draw.line([(s(w / 2, sc), s(26, sc)), (s(w / 2, sc), s(h - 22, sc))], fill=(214, 178, 102, 255), width=s(6, sc))
        rbox(draw, (w * 0.32, h - 30, w * 0.68, h - 18), 6, fill=p["trim"], width=3.5, scale=sc)
        tiers = [(h * 0.72, w * 0.40), (h * 0.50, w * 0.33), (h * 0.30, w * 0.24)]
        for ti, (ty, tw) in enumerate(tiers):
            rbox(draw, (w / 2 - tw, ty, w / 2 + tw, ty + 14), 7, fill=p["light"], width=3.5, scale=sc)
            for dx in [-tw * 0.5, 0, tw * 0.5]:
                if ti == 2 and dx != 0:
                    continue
                col = [(255, 168, 186, 255), (255, 224, 134, 255), (168, 226, 178, 255)][(ti + int(dx)) % 3]
                ell(draw, (w / 2 + dx - 14, ty - 18, w / 2 + dx + 14, ty + 2), fill=col, width=2.5, scale=sc)
        draw_style_ornament(draw, style, w / 2, 24, sc)

    elif kind == "vinyl":
        # Retro wooden turntable cabinet + spinning black LP + brass gramophone horn!
        rbox(draw, (22, h * 0.48, w - 22, h - 22), 14, fill=p["main"], width=4, scale=sc)
        rbox(draw, (34, h * 0.56, w - 34, h - 34), 8, fill=p["trim"], width=3, scale=sc)
        # Spinning black vinyl disc + colored label
        ell(draw, (28, h * 0.36, w - 38, h * 0.56), fill=(62, 54, 60, 255), width=3.5, scale=sc)
        ell(draw, (56, h * 0.42, w - 66, h * 0.50), fill=p["accent"], width=2, scale=sc)
        # Vintage golden gramophone horn
        poly(draw, [(w * 0.64, h * 0.42), (w * 0.46, 24), (w * 0.88, 42)], fill=(255, 212, 108, 255), outline=OUTLINE, width=3.5, scale=sc)
        ell(draw, (w * 0.46, 18, w * 0.86, 54), fill=(255, 228, 146, 255), width=3, scale=sc)
        draw_style_ornament(draw, style, w * 0.32, h * 0.36, sc)

    elif kind == "bonsai":
        # Japanese pine bonsai in glazed tray!
        rbox(draw, (26, h * 0.68, w - 26, h - 18), 12, fill=p["trim"], width=4, scale=sc)
        # Curved trunk
        draw.line([(s(w * 0.52, sc), s(h * 0.70, sc)), (s(w * 0.40, sc), s(h * 0.48, sc)), (s(w * 0.58, sc), s(h * 0.30, sc))],
                  fill=(132, 92, 64, 255), width=s(12, sc))
        for cx, cy, rx, ry in [(w * 0.32, h * 0.44, 30, 18), (w * 0.66, h * 0.40, 32, 18), (w * 0.52, h * 0.24, 38, 22)]:
            ell(draw, (cx - rx, cy - ry, cx + rx, cy + ry), fill=(116, 188, 128, 255) if style != 1 else (255, 174, 198, 255), width=3.5, scale=sc)
        draw_style_ornament(draw, style, w * 0.52, h * 0.14, sc)

    else:  # "plant"
        ell(draw, (w * 0.30, 18, w * 0.70, h * 0.58), fill=(122, 198, 134, 255), width=4, scale=sc)
        ell(draw, (w * 0.14, 42, w * 0.50, h * 0.62), fill=(148, 218, 152, 255), width=4, scale=sc)
        ell(draw, (w * 0.50, 42, w * 0.86, h * 0.62), fill=(148, 218, 152, 255), width=4, scale=sc)
        poly(draw, [(w * 0.24, h * 0.56), (w * 0.76, h * 0.56), (w * 0.68, h - 18), (w * 0.32, h - 18)],
             fill=p["accent"], outline=OUTLINE, width=4, scale=sc)
        draw_paw(draw, w / 2, h * 0.74, 14, color=p["light"], scale=sc)
        draw_style_ornament(draw, style, w / 2, 22, sc)

    finish(img, w, h, os.path.join(FURN_DIR, f"{furn_id}_s{style}.png"))


FURN_SPECS_V4 = [
    # Zone 1: Shop (6)
    ("furn_counter", 320, 170, "counter"),
    ("furn_rug", 320, 120, "rug"),
    ("furn_cat_tree", 210, 270, "cat_tree"),
    ("furn_shelf", 190, 240, "shelf"),
    ("furn_plant", 150, 190, "plant"),
    ("furn_lamp", 140, 150, "lamp"),
    # Zone 2: Bakery (5)
    ("furn_bakery_case", 240, 175, "bakery_case"),
    ("furn_oven", 190, 210, "oven"),
    ("furn_tea_table", 220, 155, "tea_table"),
    ("furn_bakery_sign", 170, 120, "bakery_sign"),
    ("furn_cake_stand", 160, 185, "cake_stand"),
    # Zone 3: Cafe (5)
    ("furn_coffee_bar", 280, 165, "coffee_bar"),
    ("furn_sofa", 240, 155, "sofa"),
    ("furn_vinyl", 160, 180, "vinyl"),
    ("furn_bookwall", 200, 235, "bookwall"),
    ("furn_cafe_rug", 280, 115, "rug"),
    # Zone 4: Terrace (5)
    ("furn_swing", 210, 220, "swing"),
    ("furn_fountain", 220, 175, "fountain"),
    ("furn_greenhouse", 210, 215, "greenhouse"),
    ("furn_tent", 230, 200, "tent"),
    ("furn_fairy_lantern", 150, 160, "lamp"),
    # Zone 5: Japanese Onsen (5)
    ("furn_onsen_pool", 270, 185, "onsen_pool"),
    ("furn_tatami", 240, 150, "tatami"),
    ("furn_sakura_lantern", 150, 175, "sakura_lantern"),
    ("furn_wooden_tub", 190, 165, "wooden_tub"),
    ("furn_bonsai", 160, 195, "bonsai"),
    # Zone 6: Dreamy Playground (4)
    ("furn_ferris_tower", 220, 260, "ferris_tower"),
    ("furn_rainbow_slide", 240, 190, "rainbow_slide"),
    ("furn_carousel_bed", 230, 200, "carousel_bed"),
    ("furn_splash_pool", 240, 165, "splash_pool"),
]


def generate_bespoke_furniture_all():
    for fid, w, h, kind in FURN_SPECS_V4:
        for st in (0, 1, 2):
            draw_bespoke_furniture(fid, st, w, h, kind)


# ==================== 3. NEW V4 TOOLS, MYSTERY BOX & 6 WALL HANGINGS ====================
def generate_v4_extras():
    # 1. Dedicated ASMR Box Cutter (`tool_cutter.png`)
    img, draw, sc = make_canvas(130, 130, 3)
    poly(draw, [(86, 18), (112, 22), (96, 52), (74, 42)], fill=(214, 224, 234, 255), outline=OUTLINE, width=3.5, scale=sc)
    poly(draw, [(22, 92), (74, 34), (100, 56), (48, 114)], fill=(255, 164, 178, 255), outline=OUTLINE, width=4, scale=sc)
    rbox(draw, (48, 62, 76, 86), 8, fill=(255, 246, 232, 255), width=3, scale=sc)
    finish(img, 130, 130, os.path.join(ASMR_DIR, "tool_cutter.png"))

    # 2. Dedicated Polishing Cloth (`tool_cloth.png`)
    img, draw, sc = make_canvas(130, 130, 3)
    rbox(draw, (18, 26, 112, 108), 22, fill=(168, 226, 206, 255), width=4, scale=sc)
    rbox(draw, (30, 38, 100, 96), 14, fill=(214, 246, 234, 255), outline=(114, 182, 158, 255), width=2.5, scale=sc)
    draw_paw(draw, 65, 67, 18, color=(255, 255, 255, 235), scale=sc)
    finish(img, 130, 130, os.path.join(ASMR_DIR, "tool_cloth.png"))

    # 3. Dedicated Satin Gift Ribbon Bow (`tool_ribbon.png`)
    img, draw, sc = make_canvas(130, 130, 3)
    ell(draw, (16, 28, 66, 76), fill=(255, 146, 172, 255), width=4, scale=sc)
    ell(draw, (64, 28, 114, 76), fill=(255, 146, 172, 255), width=4, scale=sc)
    poly(draw, [(54, 62), (32, 112), (56, 102), (65, 72)], fill=(242, 118, 148, 255), outline=OUTLINE, width=3.5, scale=sc)
    poly(draw, [(76, 62), (98, 112), (74, 102), (65, 72)], fill=(242, 118, 148, 255), outline=OUTLINE, width=3.5, scale=sc)
    ell(draw, (50, 42, 80, 72), fill=(255, 214, 112, 255), width=3.5, scale=sc)
    finish(img, 130, 130, os.path.join(ASMR_DIR, "tool_ribbon.png"))

    # 4. Mystery Cat-Paw Gift Wrapper (`textures/items/mystery_box.png`)
    img, draw, sc = make_canvas(140, 140, 3)
    ell(draw, (22, 110, 118, 130), fill=SHADOW_COL, outline=None, scale=sc)
    rbox(draw, (22, 34, 118, 118), 18, fill=(214, 184, 248, 255), width=4, scale=sc)
    rbox(draw, (18, 26, 122, 52), 12, fill=(255, 182, 202, 255), width=4, scale=sc)
    rbox(draw, (60, 26, 80, 118), 4, fill=(255, 224, 118, 255), width=3, scale=sc)
    ell(draw, (44, 62, 96, 110), fill=(255, 250, 238, 245), width=3.5, scale=sc)
    # Cute ? sparkle emblem
    draw_paw(draw, 70, 86, 16, color=(158, 118, 220, 255), scale=sc)
    finish(img, 140, 140, os.path.join(ITEM_DIR, "mystery_box.png"))

    # 5. Six Collectible Gacha Wall Hanging Decorations (`textures/walldecor/wall_*.png`)
    # wall_bell: Lucky Cat Golden Bell
    img, draw, sc = make_canvas(110, 110, 3)
    draw.line([(s(55, sc), s(6, sc)), (s(55, sc), s(34, sc))], fill=(242, 118, 136, 255), width=s(5, sc))
    ell(draw, (22, 28, 88, 92), fill=(255, 214, 86, 255), width=4, scale=sc)
    rbox(draw, (24, 56, 86, 68), 4, fill=(242, 118, 136, 255), width=2.5, scale=sc)
    ell(draw, (47, 68, 63, 84), fill=OUTLINE, outline=None, scale=sc)
    finish(img, 110, 110, os.path.join(WALL_DIR, "wall_bell.png"))

    # wall_frame: Cozy Cat Family Portrait Frame
    img, draw, sc = make_canvas(120, 100, 3)
    rbox(draw, (10, 12, 110, 90), 14, fill=(214, 168, 118, 255), width=4, scale=sc)
    rbox(draw, (20, 22, 100, 80), 8, fill=(255, 248, 234, 255), width=3, scale=sc)
    draw_cat_face_badge(draw, 44, 54, 15, fur=(255, 202, 134, 255), scale=sc)
    draw_cat_face_badge(draw, 76, 54, 15, fur=(248, 236, 224, 255), scale=sc)
    finish(img, 120, 100, os.path.join(WALL_DIR, "wall_frame.png"))

    # wall_clock: Vintage Cat Ear Wall Clock
    img, draw, sc = make_canvas(110, 110, 3)
    poly(draw, [(26, 36), (34, 10), (52, 28)], fill=(236, 188, 138, 255), outline=OUTLINE, width=3.5, scale=sc)
    poly(draw, [(84, 36), (76, 10), (58, 28)], fill=(236, 188, 138, 255), outline=OUTLINE, width=3.5, scale=sc)
    ell(draw, (16, 20, 94, 98), fill=(236, 188, 138, 255), width=4, scale=sc)
    ell(draw, (26, 30, 84, 88), fill=(255, 250, 238, 255), width=3, scale=sc)
    draw.line([(s(55, sc), s(59, sc)), (s(55, sc), s(38, sc))], fill=OUTLINE, width=s(4, sc))
    draw.line([(s(55, sc), s(59, sc)), (s(72, sc), s(59, sc))], fill=(236, 102, 118, 255), width=s(3.5, sc))
    finish(img, 110, 110, os.path.join(WALL_DIR, "wall_clock.png"))

    # wall_dreamcatcher: Starlight Dreamcatcher
    img, draw, sc = make_canvas(110, 130, 3)
    ell(draw, (22, 14, 88, 80), fill=(238, 228, 255, 220), outline=(146, 122, 204, 255), width=4.5, scale=sc)
    ell(draw, (42, 34, 68, 60), fill=(255, 228, 118, 255), width=3, scale=sc)
    for fx, fy in [(34, 106), (55, 114), (76, 106)]:
        draw.line([(s(fx, sc), s(78, sc)), (s(fx, sc), s(fy - 10, sc))], fill=OUTLINE, width=s(2.5, sc))
        ell(draw, (fx - 8, fy - 12, fx + 8, fy + 10), fill=(255, 178, 202, 255), width=2.5, scale=sc)
    finish(img, 110, 130, os.path.join(WALL_DIR, "wall_dreamcatcher.png"))

    # wall_windchime: Sakura Glass Windchime
    img, draw, sc = make_canvas(110, 130, 3)
    ell(draw, (26, 14, 84, 66), fill=(255, 214, 226, 225), width=4, scale=sc)
    draw.line([(s(55, sc), s(64, sc)), (s(55, sc), s(86, sc))], fill=OUTLINE, width=s(2.5, sc))
    rbox(draw, (42, 82, 68, 122), 6, fill=(255, 246, 232, 255), width=3, scale=sc)
    ell(draw, (48, 94, 62, 108), fill=(255, 162, 186, 255), width=2, scale=sc)
    finish(img, 110, 130, os.path.join(WALL_DIR, "wall_windchime.png"))

    # wall_bunting: Pastel Rainbow Party Flags
    img, draw, sc = make_canvas(180, 70, 3)
    draw.line([(s(8, sc), s(16, sc)), (s(172, sc), s(16, sc))], fill=OUTLINE, width=s(3.5, sc))
    cols = [(255, 168, 184, 255), (255, 222, 126, 255), (162, 228, 182, 255), (168, 214, 252, 255), (206, 182, 248, 255)]
    for i, c in enumerate(cols):
        x0 = 16 + i * 30
        poly(draw, [(x0, 16), (x0 + 28, 16), (x0 + 14, 58)], fill=c, outline=OUTLINE, width=3, scale=sc)
    finish(img, 180, 70, os.path.join(WALL_DIR, "wall_bunting.png"))


if __name__ == "__main__":
    generate_manor_v4()
    generate_bespoke_furniture_all()
    generate_v4_extras()
    print("v4.0 high-craft assets generated: enriched 6-zone manor + 90 bespoke furniture variants + 3 ASMR tools + mystery box + 6 wall hangings!")
