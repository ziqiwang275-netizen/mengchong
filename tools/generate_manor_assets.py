"""
Generates expanded high-resolution cozy hand-drawn assets for CozyCatTidy v2:
- Large multi-zone scrollable Cat Manor map (4 distinct rooms stitched into 2160x1680)
- 12 brand-new cozy furniture pieces across Bakery, Cat Cafe, and Starlight Terrace
- 4 new collectible cat breeds (10 cats total)
- Unrenovated "messy crate / dusty blueprint" placeholder prop for Homescapes-style renovation feel
"""
import math
import os
from PIL import Image, ImageDraw

# Reuse drawing primitives from generate_assets.py
import sys
sys.path.insert(0, os.path.dirname(__file__))
from generate_assets import (
    ROOT, OUTLINE, SHADOW_COL, HIGHLIGHT,
    make_canvas, finish, s, rbox, ell, poly, draw_cat_face_badge, draw_paw, draw_full_cat
)


def generate_manor_background():
    """
    Creates 4 cohesive, distinct room backdrops (each 720x920) that stitch seamlessly
    into a 2x2 interactive manor canvas (1440x1840) for crisp rendering and smooth panning:
      Top-Left  (-360, +460): Starlight Garden Terrace (Night/Sunset Patio)
      Top-Right (+360, +460): Sunlit Greenhouse & Pond Patio -> let's make 4 clear zones in 2x2!
    Actually, a super intuitive 2x2 Manor Layout:
      Top-Left:     Zone 4 - 星空花园露台 (Starlight Terrace - Outdoor sky, wooden deck, fairy lights)
      Top-Right:    Zone 3 - 午后猫咖馆   (Cat Cafe - Warm sage walls, arched window, parquet floor)
      Bottom-Left:  Zone 2 - 焦糖烘焙坊   (Caramel Bakery - Soft peach tile walls, striped awning, checkered floor)
      Bottom-Right: Zone 1 - 街角杂货铺   (Corner Shop - Classic cream striped walls, sunlit window, wood planks)
    """
    out = os.path.join(ROOT, "textures", "shop")
    W, H = 1440, 1840
    img = Image.new("RGBA", (W, H), (255, 245, 232, 255))
    draw = ImageDraw.Draw(img, "RGBA")

    # ---- TOP-LEFT (0..720, 0..920): 星空花园露台 (Starlight Terrace) ----
    # Twilight pastel lavender-blue sky gradient
    for y in range(0, 480):
        t = y / 480
        r = int(132 + 96 * t)
        g = int(146 + 78 * t)
        b = int(206 + 34 * t)
        draw.line([(0, y), (716, y)], fill=(r, g, b, 255))
    # Crescent moon & twinkling stars
    draw.ellipse([96, 72, 180, 156], fill=(255, 244, 186, 255))
    draw.ellipse([122, 62, 198, 138], fill=(150, 162, 214, 255))
    for sx, sy, sr in [(260, 95, 5), (380, 68, 4), (510, 118, 6), (620, 82, 4), (440, 155, 4), (210, 170, 3)]:
        draw.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=(255, 250, 210, 235))
    # Distant pastel hills & cozy hedge
    draw.ellipse([-80, 360, 420, 540], fill=(154, 196, 158, 255))
    draw.ellipse([280, 345, 780, 540], fill=(138, 184, 148, 255))
    # White terrace fence railing
    draw.rectangle([0, 428, 716, 444], fill=(255, 248, 238, 255), outline=OUTLINE, width=3)
    for fx in range(28, 700, 58):
        draw.rectangle([fx, 434, fx + 18, 520], fill=(255, 248, 238, 255), outline=OUTLINE, width=3)
    # Warm outdoor wooden deck planks
    draw.rectangle([0, 515, 716, 916], fill=(214, 174, 134, 255))
    for y in range(515, 916, 48):
        draw.line([(0, y), (716, y)], fill=(176, 136, 98, 170), width=3)
    # Cozy warm fairy string lights draped across top
    draw.arc([20, 110, 700, 290], 0, 180, fill=OUTLINE, width=3)
    for i in range(9):
        lx = 70 + i * 72
        ly = int(200 + 82 * math.sin(math.pi * (i + 0.5) / 9))
        draw.ellipse([lx - 14, ly - 14, lx + 14, ly + 14], fill=(255, 238, 140, 110))
        draw.ellipse([lx - 7, ly - 7, lx + 7, ly + 7], fill=(255, 244, 178, 255), outline=OUTLINE, width=2)

    # ---- TOP-RIGHT (724..1440, 0..920): 午后猫咖馆 (Cat Cafe) ----
    for x in range(724, 1440, 56):
        col = (232, 242, 230, 255) if ((x - 724) // 56) % 2 == 0 else (222, 236, 220, 255)
        draw.rectangle([x, 0, x + 56, 515], fill=col)
    # Arched cafe window
    draw.rounded_rectangle([910, 100, 1250, 410], radius=120, fill=(208, 238, 252, 255), outline=OUTLINE, width=5)
    draw.line([(1080, 100), (1080, 410)], fill=OUTLINE, width=5)
    draw.line([(910, 260), (1250, 260)], fill=OUTLINE, width=5)
    draw.rounded_rectangle([894, 400, 1266, 426], radius=8, fill=(214, 174, 136, 255), outline=OUTLINE, width=4)
    # Wood wainscoting + warm herringbone-style parquet floor
    draw.rectangle([724, 456, 1440, 515], fill=(214, 186, 154, 255))
    draw.line([(724, 456), (1440, 456)], fill=OUTLINE, width=3)
    draw.rectangle([724, 515, 1440, 916], fill=(224, 194, 158, 255))
    for y in range(515, 916, 46):
        draw.line([(724, y), (1440, y)], fill=(192, 158, 122, 160), width=2)

    # ---- BOTTOM-LEFT (0..720, 924..1840): 焦糖烘焙坊 (Caramel Bakery) ----
    # Soft peach striped wallpaper
    for x in range(0, 716, 60):
        col = (255, 236, 224, 255) if (x // 60) % 2 == 0 else (255, 226, 212, 255)
        draw.rectangle([x, 924, x + 60, 1440], fill=col)
    # Pastel mint & cream bakery awning
    for i in range(9):
        ax = i * 80
        col = (162, 222, 200, 255) if i % 2 == 0 else (255, 248, 236, 255)
        draw.rectangle([ax, 924, ax + 80, 988], fill=col)
        draw.pieslice([ax, 956, ax + 80, 1020], 0, 180, fill=col, outline=OUTLINE, width=3)
    # Cozy bakery pass-through window
    draw.rounded_rectangle([140, 1060, 576, 1340], radius=24, fill=(255, 246, 226, 255), outline=OUTLINE, width=5)
    draw.rounded_rectangle([120, 1332, 596, 1362], radius=10, fill=(238, 198, 156, 255), outline=OUTLINE, width=4)
    # Cream & apricot checkered bakery floor
    tile = 64
    for ty in range(1440, 1840, tile):
        for tx in range(0, 716, tile):
            c = (252, 238, 218, 255) if ((tx // tile + ty // tile) % 2 == 0) else (242, 214, 188, 255)
            draw.rectangle([tx, ty, min(716, tx + tile), min(1840, ty + tile)], fill=c)

    # ---- BOTTOM-RIGHT (724..1440, 924..1840): 街角杂货铺 (Corner Shop - Starter Room!) ----
    for x in range(724, 1440, 60):
        col = (255, 244, 226, 255) if ((x - 724) // 60) % 2 == 0 else (252, 236, 212, 255)
        draw.rectangle([x, 924, x + 60, 1440], fill=col)
    # Pink & cream awning
    for i in range(9):
        ax = 724 + i * 80
        col = (255, 168, 174, 255) if i % 2 == 0 else (255, 248, 236, 255)
        draw.rectangle([ax, 924, ax + 80, 988], fill=col)
        draw.pieslice([ax, 956, ax + 80, 1020], 0, 180, fill=col, outline=OUTLINE, width=3)
    # Sunlit shop window
    draw.rounded_rectangle([870, 1055, 1295, 1345], radius=24, fill=(198, 234, 252, 255), outline=OUTLINE, width=5)
    draw.polygon([(880, 1065), (1030, 1065), (960, 1335), (880, 1335)], fill=(255, 255, 240, 72))
    draw.line([(1082, 1055), (1082, 1345)], fill=OUTLINE, width=5)
    draw.line([(870, 1200), (1295, 1200)], fill=OUTLINE, width=5)
    draw.rounded_rectangle([850, 1336, 1315, 1366], radius=10, fill=(238, 204, 166, 255), outline=OUTLINE, width=4)
    # Warm wood floor
    draw.rectangle([724, 1440, 1440, 1840], fill=(228, 192, 152, 255))
    for y in range(1440, 1840, 50):
        draw.line([(724, y), (1440, y)], fill=(196, 154, 114, 165), width=3)

    # ---- Architectural Divider Walls with Cozy Archway Passages ----
    # Vertical center beam
    draw.rectangle([710, 0, 730, H], fill=(214, 176, 138, 255), outline=OUTLINE, width=4)
    # Horizontal floor separator
    draw.rectangle([0, 910, W, 930], fill=(214, 176, 138, 255), outline=OUTLINE, width=4)
    # Archway doormat openings connecting rooms visually
    draw.rounded_rectangle([692, 1560, 748, 1690], radius=14, fill=(255, 232, 196, 255), outline=OUTLINE, width=4)
    draw.rounded_rectangle([692, 640, 748, 770], radius=14, fill=(255, 232, 196, 255), outline=OUTLINE, width=4)

    img.save(os.path.join(out, "bg_manor_map.png"), "PNG")


def generate_new_furniture():
    out = os.path.join(ROOT, "textures", "shop")

    # 0. Messy unrenovated placeholder crate (Homescapes dusty blueprint spot)
    img, draw, sc = make_canvas(170, 140, 2)
    ell(draw, (18, 108, 152, 132), fill=SHADOW_COL, outline=None, scale=sc)
    rbox(draw, (28, 40, 142, 120), 12, fill=(212, 174, 132, 220), width=4, scale=sc)
    draw.line([(s(28, sc), s(74, sc)), (s(142, sc), s(74, sc))], fill=OUTLINE, width=s(3.5, sc))
    rbox(draw, (64, 24, 106, 54), 10, fill=(255, 214, 102, 255), width=3.5, scale=sc)
    finish(img, 170, 140, os.path.join(out, "furn_placeholder.png"))

    # === ZONE 2: CARAMEL BAKERY (4 items) ===
    # 1. Dessert Glass Showcase (240x180)
    img, draw, sc = make_canvas(240, 180, 2)
    ell(draw, (18, 152, 222, 174), fill=SHADOW_COL, outline=None, scale=sc)
    rbox(draw, (22, 92, 218, 164), 14, fill=(246, 194, 166, 255), width=4, scale=sc)
    rbox(draw, (26, 24, 214, 98), 14, fill=(224, 246, 255, 220), width=4, scale=sc)
    # Little pastel cakes inside showcase
    ell(draw, (48, 56, 86, 90), fill=(255, 168, 184, 255), width=3, scale=sc)
    ell(draw, (100, 52, 140, 90), fill=(156, 214, 148, 255), width=3, scale=sc)
    ell(draw, (154, 56, 192, 90), fill=(255, 218, 118, 255), width=3, scale=sc)
    draw.line([(s(40, sc), s(36, sc)), (s(72, sc), s(78, sc))], fill=HIGHLIGHT, width=s(5, sc))
    finish(img, 240, 180, os.path.join(out, "furn_bakery_case.png"))

    # 2. Cat Oven Station (190x210)
    img, draw, sc = make_canvas(190, 210, 2)
    ell(draw, (20, 182, 170, 204), fill=SHADOW_COL, outline=None, scale=sc)
    rbox(draw, (24, 42, 166, 192), 18, fill=(255, 228, 198, 255), width=4, scale=sc)
    rbox(draw, (42, 86, 148, 166), 14, fill=(255, 172, 114, 255), width=4, scale=sc)
    ell(draw, (64, 114, 126, 156), fill=(255, 224, 142, 255), width=3, scale=sc)
    # Knobs
    for kx in [54, 95, 136]:
        ell(draw, (kx - 10, 54, kx + 10, 74), fill=(246, 132, 142, 255), width=3, scale=sc)
    finish(img, 190, 210, os.path.join(out, "furn_oven.png"))

    # 3. Macaron Tea Table (220x160)
    img, draw, sc = make_canvas(220, 160, 2)
    ell(draw, (22, 132, 198, 154), fill=SHADOW_COL, outline=None, scale=sc)
    # Chairs
    rbox(draw, (16, 72, 56, 138), 10, fill=(255, 192, 206, 255), width=3.5, scale=sc)
    rbox(draw, (164, 72, 204, 138), 10, fill=(182, 232, 214, 255), width=3.5, scale=sc)
    # Round tea table
    rbox(draw, (100, 74, 120, 140), 4, fill=(224, 180, 138, 255), width=3.5, scale=sc)
    ell(draw, (48, 42, 172, 92), fill=(255, 248, 234, 255), width=4, scale=sc)
    ell(draw, (86, 52, 134, 76), fill=(255, 168, 184, 255), width=3, scale=sc)
    finish(img, 220, 160, os.path.join(out, "furn_tea_table.png"))

    # 4. Donut Neon Sign (180x110)
    img, draw, sc = make_canvas(180, 110, 2)
    rbox(draw, (14, 16, 166, 94), 24, fill=(255, 242, 226, 255), width=4, scale=sc)
    ell(draw, (56, 22, 124, 88), fill=(255, 162, 182, 255), width=4, scale=sc)
    ell(draw, (78, 44, 102, 66), fill=(255, 242, 226, 255), width=3.5, scale=sc)
    finish(img, 180, 110, os.path.join(out, "furn_bakery_sign.png"))

    # === ZONE 3: CAT CAFE (4 items) ===
    # 5. Pour-over Coffee Bar (280x170)
    img, draw, sc = make_canvas(280, 170, 2)
    ell(draw, (18, 142, 262, 164), fill=SHADOW_COL, outline=None, scale=sc)
    rbox(draw, (22, 54, 258, 152), 16, fill=(168, 132, 106, 255), width=4, scale=sc)
    rbox(draw, (14, 38, 266, 62), 10, fill=(246, 232, 212, 255), width=4, scale=sc)
    # Espresso machine
    rbox(draw, (48, 6, 126, 44), 10, fill=(142, 198, 186, 255), width=3.5, scale=sc)
    ell(draw, (164, 16, 206, 44), fill=(255, 236, 198, 255), width=3.5, scale=sc)
    finish(img, 280, 170, os.path.join(out, "furn_coffee_bar.png"))

    # 6. Cozy Sofa (250x160)
    img, draw, sc = make_canvas(250, 160, 2)
    ell(draw, (18, 132, 232, 154), fill=SHADOW_COL, outline=None, scale=sc)
    rbox(draw, (30, 30, 220, 136), 24, fill=(164, 204, 174, 255), width=4, scale=sc)
    rbox(draw, (14, 68, 52, 140), 14, fill=(144, 188, 156, 255), width=4, scale=sc)
    rbox(draw, (198, 68, 236, 140), 14, fill=(144, 188, 156, 255), width=4, scale=sc)
    rbox(draw, (46, 86, 204, 136), 14, fill=(192, 224, 198, 255), width=3.5, scale=sc)
    # Little cat cushion on sofa
    ell(draw, (142, 62, 192, 102), fill=(255, 224, 176, 255), width=3, scale=sc)
    finish(img, 250, 160, os.path.join(out, "furn_sofa.png"))

    # 7. Vinyl Record Player (160x180)
    img, draw, sc = make_canvas(160, 180, 2)
    ell(draw, (20, 154, 140, 174), fill=SHADOW_COL, outline=None, scale=sc)
    rbox(draw, (26, 62, 134, 162), 14, fill=(216, 168, 126, 255), width=4, scale=sc)
    ell(draw, (36, 20, 124, 72), fill=(88, 76, 84, 255), width=4, scale=sc)
    ell(draw, (68, 38, 92, 54), fill=(255, 172, 154, 255), width=2.5, scale=sc)
    finish(img, 160, 180, os.path.join(out, "furn_vinyl.png"))

    # 8. Tall Book Wall (210x240)
    img, draw, sc = make_canvas(210, 240, 2)
    ell(draw, (20, 214, 190, 234), fill=SHADOW_COL, outline=None, scale=sc)
    rbox(draw, (22, 18, 188, 222), 16, fill=(184, 142, 108, 255), width=4, scale=sc)
    for row_y in [34, 96, 158]:
        rbox(draw, (36, row_y, 174, row_y + 46), 8, fill=(248, 236, 216, 255), width=3, scale=sc)
        cols = [(255, 168, 174, 255), (154, 208, 188, 255), (255, 212, 124, 255), (168, 198, 242, 255)]
        for i, col in enumerate(cols):
            rbox(draw, (44 + i * 30, row_y + 8, 68 + i * 30, row_y + 42), 4, fill=col, width=2.5, scale=sc)
    finish(img, 210, 240, os.path.join(out, "furn_bookwall.png"))

    # === ZONE 4: STARLIGHT TERRACE (4 items) ===
    # 9. Cat Hammock Swing (220x230)
    img, draw, sc = make_canvas(220, 230, 2)
    ell(draw, (24, 204, 196, 224), fill=SHADOW_COL, outline=None, scale=sc)
    draw.line([(s(46, sc), s(210, sc)), (s(78, sc), s(26, sc)), (s(142, sc), s(26, sc)), (s(174, sc), s(210, sc))],
              fill=OUTLINE, width=s(10, sc))
    draw.line([(s(46, sc), s(210, sc)), (s(78, sc), s(26, sc)), (s(142, sc), s(26, sc)), (s(174, sc), s(210, sc))],
              fill=(228, 188, 144, 255), width=s(5, sc))
    rbox(draw, (52, 118, 168, 176), 24, fill=(255, 214, 224, 255), width=4, scale=sc)
    finish(img, 220, 230, os.path.join(out, "furn_swing.png"))

    # 10. Koi Fish Fountain (220x180)
    img, draw, sc = make_canvas(220, 180, 2)
    ell(draw, (18, 138, 202, 172), fill=SHADOW_COL, outline=None, scale=sc)
    ell(draw, (18, 86, 202, 164), fill=(224, 232, 238, 255), width=4, scale=sc)
    ell(draw, (32, 98, 188, 152), fill=(142, 212, 246, 255), width=3, scale=sc)
    rbox(draw, (96, 44, 124, 124), 8, fill=(238, 242, 246, 255), width=3.5, scale=sc)
    ell(draw, (64, 48, 156, 78), fill=(182, 230, 252, 230), width=3, scale=sc)
    finish(img, 220, 180, os.path.join(out, "furn_fountain.png"))

    # 11. Starlight Glamping Tent (240x210)
    img, draw, sc = make_canvas(240, 210, 2)
    ell(draw, (16, 180, 224, 204), fill=SHADOW_COL, outline=None, scale=sc)
    poly(draw, [(120, 22), (22, 192), (218, 192)], fill=(255, 246, 226, 255), outline=OUTLINE, width=4.5, scale=sc)
    poly(draw, [(120, 74), (76, 192), (164, 192)], fill=(128, 114, 146, 255), outline=OUTLINE, width=4, scale=sc)
    ell(draw, (108, 12, 132, 36), fill=(255, 216, 102, 255), width=3.5, scale=sc)
    finish(img, 240, 210, os.path.join(out, "furn_tent.png"))

    # 12. Mini Glass Greenhouse (210x220)
    img, draw, sc = make_canvas(210, 220, 2)
    ell(draw, (18, 194, 192, 214), fill=SHADOW_COL, outline=None, scale=sc)
    poly(draw, [(105, 22), (26, 86), (184, 86)], fill=(208, 242, 246, 220), outline=OUTLINE, width=4, scale=sc)
    rbox(draw, (28, 82, 182, 202), 10, fill=(216, 246, 242, 210), width=4, scale=sc)
    ell(draw, (48, 128, 106, 192), fill=(134, 204, 142, 255), width=3.5, scale=sc)
    ell(draw, (102, 118, 162, 192), fill=(154, 218, 152, 255), width=3.5, scale=sc)
    finish(img, 210, 220, os.path.join(out, "furn_greenhouse.png"))


def generate_new_cats():
    out = os.path.join(ROOT, "textures", "cats")
    # 7. Caramel Pudding Cat (Bakery)
    draw_full_cat(os.path.join(out, "cat_caramel.png"), (246, 174, 108, 255), (255, 240, 212, 255),
                  (255, 176, 182, 255), stripe_col=(186, 104, 52, 255), accessory="bow")
    # 8. Matcha Mint Cat (Bakery/Tea)
    draw_full_cat(os.path.join(out, "cat_matcha.png"), (198, 226, 178, 255), (248, 252, 238, 255),
                  (255, 188, 192, 255), stripe_col=(136, 184, 116, 255))
    # 9. Siamese Latte Cat (Cat Cafe)
    draw_full_cat(os.path.join(out, "cat_latte.png"), (242, 228, 208, 255), (255, 250, 242, 255),
                  (152, 118, 98, 255), stripe_col=(128, 94, 74, 255), accessory="bow")
    # 10. Starlight Lavender Persian Cat (Terrace)
    draw_full_cat(os.path.join(out, "cat_starlight.png"), (218, 204, 244, 255), (252, 248, 255, 255),
                  (255, 186, 208, 255), accessory="bow")


if __name__ == "__main__":
    generate_manor_background()
    generate_new_furniture()
    generate_new_cats()
    print("Expanded 4-zone manor, 12 new furniture pieces, and 4 new cats generated successfully!")
