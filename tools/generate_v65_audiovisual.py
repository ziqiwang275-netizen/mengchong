"""
CozyCatTidy v6.5 Audiovisual Anti-Fatigue Upgrade Generator:
1. `bgm_cozy.wav` (32.0s seamless A+B dual-section warm Lo-fi Rhodes + Kalimba + Celesta + upright bass + soft brush rhythm)
2. `bgm_rush.wav` (24.0s seamless upbeat cozy bistro marimba + walking bass + playful cafe bells for Order Rush & Daily Challenge)
3. 3 brand-new Chapter Gameplay Theme Backgrounds (720 x 1280):
   - `textures/shop/bg_gameplay_bakery.png` (Chapter 2: Caramel Bakery — pink/cream stripes, mint scalloped awning, warm kitchen glow)
   - `textures/shop/bg_gameplay_cafe.png`   (Chapter 3: Vintage Cat Cafe — sage green stripes, arched sunlit window, hanging ivy)
   - `textures/shop/bg_gameplay_onsen.png`  (Chapter 4: Sakura Japanese Onsen — warm shoji screen, pastel Mt Fuji, floating sakura petals)
"""
import math
import os
import sys
import wave
import numpy as np
from PIL import Image, ImageDraw

sys.path.insert(0, os.path.dirname(__file__))
from generate_assets import ROOT, OUTLINE

SR_BGM = 22050


def save_wav_sr(path, samples, sr=SR_BGM):
    # Seamless 20ms crossfade at loop boundaries to guarantee zero click!
    fade = int(sr * 0.02)
    if len(samples) > fade * 4:
        ramp = np.linspace(0.0, 1.0, fade)
        samples[:fade] = samples[:fade] * ramp + samples[-fade:] * (1.0 - ramp)
        samples[-fade:] *= np.linspace(1.0, 0.0, fade)
    peak = np.max(np.abs(samples))
    if peak > 0.92:
        samples = samples * (0.90 / peak)
    pcm = (np.clip(samples, -1.0, 1.0) * 32767.0).astype(np.int16)
    with wave.open(path, "w") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def add_rhodes_chord(buf, sr, start_s, dur_s, freqs, amp=0.075):
    i0 = int(start_s * sr)
    n = int(dur_s * sr)
    if i0 >= len(buf):
        return
    n = min(n, len(buf) - i0)
    t = np.arange(n) / sr
    # Warm Rhodes electric piano envelope with subtle 3.2 Hz tremolo
    env = (1.0 - np.exp(-t * 45.0)) * np.exp(-t * 0.85) * (1.0 - 0.10 * np.sin(2 * np.pi * 3.2 * t))
    chord = np.zeros(n)
    for f in freqs:
        chord += (
            0.78 * np.sin(2 * np.pi * f * t)
            + 0.16 * np.sin(2 * np.pi * f * 2.0 * t) * np.exp(-t * 4.5)
            + 0.06 * np.sin(2 * np.pi * f * 3.0 * t) * np.exp(-t * 9.0)
        )
    buf[i0:i0 + n] += (amp / max(1, len(freqs) ** 0.5)) * env * chord


def add_kalimba_note(buf, sr, start_s, freq, amp=0.14, bright=False):
    i0 = int(start_s * sr)
    dur_s = 0.85 if bright else 0.72
    n = min(int(dur_s * sr), len(buf) - i0)
    if n <= 0 or i0 < 0:
        return
    t = np.arange(n) / sr
    env = (1.0 - np.exp(-t * 280.0)) * np.exp(-t * (4.2 if bright else 5.8))
    if bright:
        # Celesta / music-box sparkle overtone for Section B
        sig = 0.72 * np.sin(2 * np.pi * freq * t) + 0.22 * np.sin(2 * np.pi * freq * 2.0 * t) * np.exp(-t * 7.5) + 0.08 * np.sin(2 * np.pi * freq * 3.0 * t) * np.exp(-t * 14.0)
    else:
        # Warm wooden kalimba pluck for Section A
        sig = 0.82 * np.sin(2 * np.pi * freq * t) + 0.18 * np.sin(2 * np.pi * freq * 2.0 * t) * np.exp(-t * 14.0)
    buf[i0:i0 + n] += amp * env * sig


def add_bass_note(buf, sr, start_s, dur_s, freq, amp=0.14):
    i0 = int(start_s * sr)
    n = min(int(dur_s * sr), len(buf) - i0)
    if n <= 0 or i0 < 0:
        return
    t = np.arange(n) / sr
    env = (1.0 - np.exp(-t * 60.0)) * np.exp(-t * 1.9)
    sig = 0.85 * np.sin(2 * np.pi * freq * t) + 0.15 * np.sin(2 * np.pi * freq * 2.0 * t) * np.exp(-t * 6.0)
    buf[i0:i0 + n] += amp * env * sig


def add_soft_brush(buf, sr, start_s, rng, amp=0.032, kick=False):
    i0 = int(start_s * sr)
    dur = 0.12 if kick else 0.065
    n = min(int(dur * sr), len(buf) - i0)
    if n <= 0 or i0 < 0:
        return
    t = np.arange(n) / sr
    if kick:
        # Warm lo-fi pillow thump kick
        f = 55.0 + 75.0 * np.exp(-t * 36.0)
        sig = np.sin(2 * np.pi * np.cumsum(f) / sr) * np.exp(-t * 24.0)
        buf[i0:i0 + n] += amp * 2.4 * sig
    else:
        # Gentle brushed shaker tick
        raw = rng.standard_normal(n)
        hp = np.diff(raw, prepend=0)
        env = np.exp(-t * 58.0)
        buf[i0:i0 + n] += amp * env * hp


def generate_bgm_cozy_32s():
    """32-second seamless dual-section Lo-fi BGM (Section A: Cozy Shop 0-16s, Section B: Dreamy Afternoon 16-32s)."""
    dur = 32.0
    sr = SR_BGM
    buf = np.zeros(int(dur * sr))
    rng = np.random.default_rng(108)

    # Note frequencies helper
    N = {
        "C2": 65.41, "D2": 73.42, "E2": 82.41, "F2": 87.31, "G2": 98.00, "A2": 110.00, "B2": 123.47,
        "C3": 130.81, "D3": 146.83, "E3": 164.81, "F3": 174.61, "G3": 196.00, "A3": 220.00, "B3": 246.94,
        "C4": 261.63, "D4": 293.66, "E4": 329.63, "F4": 349.23, "G4": 392.00, "A4": 440.00, "B4": 493.88,
        "C5": 523.25, "D5": 587.33, "E5": 659.25, "F5": 698.46, "G5": 783.99, "A5": 880.00, "B5": 987.77,
        "C6": 1046.50,
    }

    # 16 bars x 2.0s = 32.0s (BPM = 120, 4 beats/bar, 0.5s/beat)
    chords = [
        # --- Section A (0..16s): Warm Sunny Morning Shop ---
        (0.0,  "C3", [N["C4"], N["E4"], N["G4"], N["B4"], N["D5"]]),   # Cmaj9
        (2.0,  "A2", [N["A3"], N["C4"], N["E4"], N["G4"], N["B4"]]),   # Am9
        (4.0,  "F2", [N["F3"], N["A3"], N["C4"], N["E4"], N["G4"]]),   # Fmaj9
        (6.0,  "G2", [N["G3"], N["B3"], N["D4"], N["F4"], N["A4"]]),   # G9
        (8.0,  "E2", [N["E3"], N["G3"], N["B3"], N["D4"], N["G4"]]),   # Em7
        (10.0, "A2", [N["A3"], N["C4"], N["E4"], N["G4"]]),            # Am7
        (12.0, "D2", [N["D3"], N["F3"], N["A3"], N["C4"], N["E4"]]),   # Dm9
        (14.0, "G2", [N["G3"], N["C4"], N["D4"], N["F4"], N["A4"]]),   # G11sus
        # --- Section B (16..32s): Dreamy Cat Nap Celesta Bridge ---
        (16.0, "F2", [N["F3"], N["A3"], N["C4"], N["E4"], N["A4"]]),   # Fmaj7
        (18.0, "G2", [N["G3"], N["B3"], N["D4"], N["E4"], N["G4"]]),   # G6
        (20.0, "E2", [N["E3"], N["G3"], N["B3"], N["D4"], N["A4"]]),   # Em11
        (22.0, "A2", [N["A3"], N["C4"], N["E4"], N["G4"], N["B4"]]),   # Am9
        (24.0, "D2", [N["D3"], N["F3"], N["A3"], N["C4"], N["E4"]]),   # Dm9
        (26.0, "G2", [N["G3"], N["B3"], N["D4"], N["F4"], N["E5"]]),   # G13
        (28.0, "C3", [N["C4"], N["E4"], N["G4"], N["B4"], N["D5"]]),   # Cmaj9
        (30.0, "G2", [N["G3"], N["B3"], N["D4"], N["F4"], N["A4"]]),   # G9 turnaround
    ]

    for st, bass_k, freqs in chords:
        add_rhodes_chord(buf, sr, st, 2.05, freqs, amp=0.105)
        add_bass_note(buf, sr, st, 1.4, N[bass_k], amp=0.14)
        add_bass_note(buf, sr, st + 1.5, 0.5, N[bass_k] * 1.5, amp=0.075)

    # Section A Kalimba Melody (0..16s)
    mel_a = [
        (0.0, "E5"), (0.5, "G5"), (1.0, "A5"), (1.5, "G5"),
        (2.0, "E5"), (2.5, "D5"), (3.0, "C5"), (3.5, "E5"),
        (4.0, "A5"), (4.5, "G5"), (5.0, "E5"), (5.5, "C5"),
        (6.0, "D5"), (6.5, "E5"), (7.0, "G5"), (7.5, "D5"),
        (8.0, "B4"), (8.5, "D5"), (9.0, "G5"), (9.5, "E5"),
        (10.0, "C5"), (10.5, "E5"), (11.0, "G5"), (11.5, "A5"),
        (12.0, "F5"), (12.5, "E5"), (13.0, "D5"), (13.5, "C5"),
        (14.0, "D5"), (14.5, "E5"), (15.0, "G5"), (15.5, "E5"),
    ]
    for st, k in mel_a:
        add_kalimba_note(buf, sr, st, N[k], amp=0.135, bright=False)

    # Section B Sparkling Celesta / Music-Box Melody (16..32s)
    mel_b = [
        (16.0, "A5"), (16.5, "C6"), (17.0, "A5"), (17.5, "G5"),
        (18.0, "B5"), (18.5, "A5"), (19.0, "G5"), (19.5, "E5"),
        (20.0, "G5"), (20.5, "B5"), (21.0, "A5"), (21.5, "G5"),
        (22.0, "E5"), (22.5, "G5"), (23.0, "C6"), (23.5, "B5"),
        (24.0, "A5"), (24.5, "G5"), (25.0, "F5"), (25.5, "E5"),
        (26.0, "D5"), (26.5, "G5"), (27.0, "B5"), (27.5, "A5"),
        (28.0, "G5"), (28.5, "E5"), (29.0, "C5"), (29.5, "E5"),
        (30.0, "D5"), (30.5, "G5"), (31.0, "E5"), (31.5, "D5"),
    ]
    for st, k in mel_b:
        add_kalimba_note(buf, sr, st, N[k], amp=0.125, bright=True)
        # Gentle octave harmony shimmer every 2s
        if st % 2.0 == 0.0:
            add_kalimba_note(buf, sr, st + 0.25, N[k] * 0.5, amp=0.06, bright=False)

    # Soft Lo-fi Brushed Groove (gentle pulse from bar 5 onward, airy & soothing)
    for bar in range(16):
        b0 = bar * 2.0
        add_soft_brush(buf, sr, b0 + 0.0, rng, amp=0.025, kick=True)
        add_soft_brush(buf, sr, b0 + 0.5, rng, amp=0.018, kick=False)
        add_soft_brush(buf, sr, b0 + 1.0, rng, amp=0.028, kick=False)
        add_soft_brush(buf, sr, b0 + 1.5, rng, amp=0.016, kick=False)

    out_path = os.path.join(ROOT, "audio", "bgm_cozy.wav")
    save_wav_sr(out_path, buf * 0.82, sr)
    print(f"Generated {out_path} ({os.path.getsize(out_path)/1024:.1f} KB)")


def generate_bgm_rush_24s():
    """24-second seamless upbeat cozy bistro groove for Order Rush & Daily Challenge!"""
    dur = 24.0
    sr = SR_BGM
    buf = np.zeros(int(dur * sr))
    rng = np.random.default_rng(209)

    N = {
        "F2": 87.31, "G2": 98.00, "A2": 110.00, "Bb2": 116.54, "C3": 130.81, "D3": 146.83, "E3": 164.81,
        "F3": 174.61, "G3": 196.00, "A3": 220.00, "Bb3": 233.08, "C4": 261.63, "D4": 293.66, "E4": 329.63,
        "F4": 349.23, "G4": 392.00, "A4": 440.00, "Bb4": 466.16, "C5": 523.25, "D5": 587.33, "E5": 659.25,
        "F5": 698.46, "G5": 783.99, "A5": 880.00, "C6": 1046.50,
    }

    # 16 bars x 1.5s = 24.0s (cheerful 160 BPM bistro swing feel in F major!)
    prog = [
        ("F2",  ["F4", "A4", "C5", "E5"]),
        ("D3",  ["D4", "F4", "A4", "C5"]),
        ("G2",  ["G4", "Bb4", "D5", "F5"]),
        ("C3",  ["G4", "Bb4", "C5", "E5"]),
        ("A2",  ["A4", "C5", "E5", "G5"]),
        ("D3",  ["F4", "A4", "C5", "E5"]),
        ("G2",  ["G4", "Bb4", "D5", "F5"]),
        ("C3",  ["E4", "G4", "Bb4", "D5"]),
        ("Bb2", ["Bb4", "D5", "F5", "A5"]),
        ("C3",  ["G4", "C5", "E5", "G5"]),
        ("A2",  ["A4", "C5", "E5", "G5"]),
        ("D3",  ["D4", "F4", "A4", "C5"]),
        ("G2",  ["G4", "Bb4", "D5", "F5"]),
        ("C3",  ["G4", "Bb4", "C5", "E5"]),
        ("F2",  ["F4", "A4", "C5", "G5"]),
        ("C3",  ["E4", "G4", "Bb4", "C5"]),
    ]

    mel_notes = [
        "A5", "G5", "F5", "C5", "D5", "F5", "A5", "G5",
        "Bb4", "D5", "F5", "G5", "E5", "G5", "C6", "A5",
        "C6", "A5", "G5", "E5", "F5", "A5", "G5", "F5",
        "D5", "F5", "A5", "G5", "E5", "D5", "C5", "G5",
        "F5", "A5", "C6", "A5", "G5", "E5", "C5", "G5",
        "A5", "G5", "E5", "C5", "D5", "F5", "A5", "F5",
        "G5", "F5", "D5", "Bb4", "C5", "E5", "G5", "A5",
        "F5", "A5", "C6", "A5", "G5", "F5", "E5", "G5",
    ]

    for bar, (bk, ch) in enumerate(prog):
        b0 = bar * 1.5
        # Bouncy comping chords on beats 1 and 2.5
        add_rhodes_chord(buf, sr, b0, 0.85, [N[k] for k in ch], amp=0.095)
        add_rhodes_chord(buf, sr, b0 + 0.75, 0.72, [N[k] for k in ch], amp=0.075)
        # Walking upbeat bass
        add_bass_note(buf, sr, b0, 0.65, N[bk], amp=0.145)
        add_bass_note(buf, sr, b0 + 0.75, 0.65, N[bk] * 1.498, amp=0.11)
        # Cheerful cafe groove
        add_soft_brush(buf, sr, b0 + 0.0, rng, amp=0.032, kick=True)
        add_soft_brush(buf, sr, b0 + 0.375, rng, amp=0.022, kick=False)
        add_soft_brush(buf, sr, b0 + 0.75, rng, amp=0.028, kick=True)
        add_soft_brush(buf, sr, b0 + 1.125, rng, amp=0.026, kick=False)
        # 4 playful melody notes per bar
        for step in range(4):
            nk = mel_notes[(bar * 4 + step) % len(mel_notes)]
            add_kalimba_note(buf, sr, b0 + step * 0.375, N[nk], amp=0.13, bright=(bar >= 8))

    out_path = os.path.join(ROOT, "audio", "bgm_rush.wav")
    save_wav_sr(out_path, buf * 0.82, sr)
    print(f"Generated {out_path} ({os.path.getsize(out_path)/1024:.1f} KB)")


# ==================== 3 CHAPTER GAMEPLAY BACKGROUNDS (720 x 1280) ====================
def generate_chapter_backgrounds():
    out = os.path.join(ROOT, "textures", "shop")
    W, H = 720, 1280

    # --- Chapter 2: 🍰 Caramel Bakery (`bg_gameplay_bakery.png`) ---
    img = Image.new("RGBA", (W, H), (255, 240, 232, 255))
    draw = ImageDraw.Draw(img, "RGBA")
    for x in range(0, W, 60):
        col = (255, 238, 232, 255) if (x // 60) % 2 == 0 else (255, 228, 222, 255)
        draw.rectangle([x, 0, x + 60, 860], fill=col)
    # Mint & cream bakery scalloped awning at top
    for i in range(9):
        ax = i * 80
        ac = (164, 226, 204, 255) if i % 2 == 0 else (255, 250, 242, 255)
        draw.rectangle([ax, 0, ax + 80, 68], fill=ac)
        draw.pieslice([ax, 38, ax + 80, 98], 0, 180, fill=ac, outline=OUTLINE, width=3)
    # Soft pastel bakery menu/window arches in backdrop
    draw.rounded_rectangle([90, 170, 630, 560], radius=36, fill=(255, 248, 236, 175), outline=(232, 188, 168, 180), width=4)
    # Decorative pastel macaron & heart bokeh dots
    for cx, cy, r, c in [(120, 960, 42, (255, 206, 218, 120)), (610, 940, 52, (186, 236, 212, 120)), (360, 1140, 64, (255, 232, 174, 110))]:
        draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=c)
    # Warm checkered bakery tile floor at bottom
    draw.rectangle([0, 860, W, H], fill=(246, 224, 202, 255))
    draw.line([(0, 860), (W, 860)], fill=(214, 168, 134, 200), width=5)
    for ty in range(860, H, 72):
        for tx in range(0, W, 72):
            tc = (252, 238, 222, 255) if ((tx // 72 + ty // 72) % 2 == 0) else (244, 216, 194, 255)
            draw.rectangle([tx, ty, tx + 72, ty + 72], fill=tc)
    img.save(os.path.join(out, "bg_gameplay_bakery.png"), "PNG")

    # --- Chapter 3: ☕ Vintage Cat Cafe (`bg_gameplay_cafe.png`) ---
    img = Image.new("RGBA", (W, H), (232, 242, 230, 255))
    draw = ImageDraw.Draw(img, "RGBA")
    for x in range(0, W, 56):
        col = (232, 244, 230, 255) if (x // 56) % 2 == 0 else (220, 236, 218, 255)
        draw.rectangle([x, 0, x + 56, 860], fill=col)
    # Arched sunlit French cafe window + warm diagonal sunlight rays
    draw.rounded_rectangle([140, 120, 580, 580], radius=160, fill=(212, 240, 252, 190), outline=(146, 178, 148, 210), width=5)
    draw.polygon([(160, 140), (350, 140), (240, 570), (145, 570)], fill=(255, 255, 240, 85))
    # Hanging botanical ivy garlands along top corners
    for lx, ly in [(44, 64), (92, 92), (144, 58), (576, 62), (628, 94), (676, 64)]:
        draw.ellipse([lx - 26, ly - 16, lx + 26, ly + 18], fill=(142, 198, 148, 185), outline=(92, 142, 98, 170), width=2)
    # Wainscoting & warm walnut wood floor
    draw.rectangle([0, 770, W, 860], fill=(212, 182, 148, 255))
    draw.line([(0, 770), (W, 770)], fill=(158, 122, 90, 210), width=4)
    draw.rectangle([0, 860, W, H], fill=(224, 192, 154, 255))
    for y in range(860, H, 52):
        draw.line([(0, y), (W, y)], fill=(190, 152, 114, 165), width=3)
    img.save(os.path.join(out, "bg_gameplay_cafe.png"), "PNG")

    # --- Chapter 4: ♨️ Sakura Onsen & Starlight Garden (`bg_gameplay_onsen.png`) ---
    img = Image.new("RGBA", (W, H), (252, 236, 228, 255))
    draw = ImageDraw.Draw(img, "RGBA")
    # Warm sakura sunset sky gradient behind shoji screen
    for y in range(0, 860):
        t = y / 860
        draw.line([(0, y), (W, y)], fill=(int(255 - 8 * t), int(224 + 14 * t), int(232 - 6 * t), 255))
    # Shoji lattice window + pastel Mt Fuji silhouette
    draw.rounded_rectangle([72, 120, 648, 560], radius=24, fill=(255, 234, 240, 225), outline=(196, 152, 118, 210), width=5)
    draw.polygon([(140, 555), (360, 250), (580, 555)], fill=(176, 194, 222, 175))
    draw.polygon([(288, 348), (360, 250), (432, 348), (392, 336), (360, 358), (328, 336)], fill=(255, 252, 250, 220))
    for sx in range(180, 600, 110):
        draw.line([(sx, 120), (sx, 560)], fill=(204, 162, 126, 145), width=3)
    draw.line([(72, 340), (648, 340)], fill=(204, 162, 126, 145), width=3)
    # Floating soft sakura petals
    for px, py in [(96, 210), (168, 154), (580, 180), (632, 290), (112, 680), (608, 720), (350, 150)]:
        draw.ellipse([px - 14, py - 9, px + 14, py + 9], fill=(255, 176, 200, 210), outline=(228, 136, 164, 170), width=2)
    # Warm tatami & stone floor
    draw.rectangle([0, 860, W, H], fill=(224, 214, 198, 255))
    draw.line([(0, 860), (W, 860)], fill=(186, 152, 118, 210), width=5)
    for ty in range(880, H, 76):
        for tx in range(20, W, 132):
            ox = tx + (60 if (ty // 76) % 2 else 0)
            if ox + 32 >= W:
                continue
            draw.rounded_rectangle([ox, ty, min(W - 10, ox + 114), ty + 58], radius=14,
                                   fill=(236, 228, 214, 255), outline=(186, 176, 160, 145), width=2)
    img.save(os.path.join(out, "bg_gameplay_onsen.png"), "PNG")
    print("Generated 3 new chapter gameplay theme backgrounds (bakery, cafe, onsen)!")


if __name__ == "__main__":
    generate_bgm_cozy_32s()
    generate_bgm_rush_24s()
    generate_chapter_backgrounds()
    print("v6.5 audiovisual assets generated cleanly!")
