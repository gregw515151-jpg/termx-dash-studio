"""
Generate a badass 800x480 15fps animated "WAGON" Bomb-Drop & Explosion Boot Video
=================================================================================
Outputs:
  - media_uploads/wagon_bomb_boot.gif       (for browser Boot Preview & sharing)
  - media_uploads/wagon_bomb_boot.mjpeg     (ESP32-S3 microSD /boot.mjpeg stream)
  - media_uploads/wagon_bomb_boot_thumb.jpg (hero peak-explosion frame + boot_splash.h)
  - Registers entry in media_uploads/library.json
"""

import io
import json
import math
import random
import struct
from pathlib import Path
from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 800, 480
FPS = 15
TOTAL_FRAMES = 68  # ~4.5 seconds

def _load_font(candidates, size):
    for p in candidates:
        try:
            if Path(p).exists():
                return ImageFont.truetype(p, size)
        except Exception:
            continue
    try:
        return ImageFont.load_default(size=size)
    except TypeError:
        return ImageFont.load_default()

IMPACT_CANDIDATES = [
    r"C:\Windows\Fonts\impact.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
]
SUB_CANDIDATES = [
    r"C:\Windows\Fonts\bahnschrift.ttf",
    r"C:\Windows\Fonts\arialbd.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
]

MEDIA_DIR = Path(__file__).resolve().parent / "media_uploads"
MEDIA_DIR.mkdir(parents=True, exist_ok=True)


def clamp(v, lo, hi):
    return max(lo, min(hi, v))


def lerp(a, b, t):
    return a + (b - a) * clamp(t, 0.0, 1.0)


def make_particles():
    rng = random.Random(42069)
    sparks = []
    for _ in range(110):
        ang = rng.uniform(0, math.tau)
        spd = rng.uniform(110, 560)
        size = rng.uniform(2.5, 7.5)
        col = rng.choice([
            (255, 250, 210),
            (255, 200, 60),
            (255, 115, 20),
            (239, 50, 30),
        ])
        sparks.append((ang, spd, size, col, rng.uniform(0.6, 1.6)))

    smoke = []
    for _ in range(42):
        ang = rng.uniform(-math.pi, 0) if rng.random() < 0.7 else rng.uniform(0, math.tau)
        spd = rng.uniform(35, 240)
        r0 = rng.uniform(22, 68)
        smoke.append((ang, spd, r0, rng.uniform(0.0, 0.45), rng.choice([0, 1, 2])))

    embers = []
    for _ in range(55):
        embers.append((
            rng.uniform(40, W - 40),
            rng.uniform(H * 0.45, H + 40),
            rng.uniform(35, 115),
            rng.uniform(-28, 28),
            rng.uniform(2.0, 5.0),
            rng.uniform(0, math.tau),
        ))
    return sparks, smoke, embers


def draw_carbon_bg():
    img = Image.new("RGB", (W, H), (6, 8, 13))
    d = ImageDraw.Draw(img)
    # Subtle diagonal carbon weave
    for y in range(0, H, 8):
        for x in range((y // 4) % 2 * 8, W, 16):
            d.rectangle([x, y, x + 7, y + 3], fill=(14, 18, 26))
    # Subtle horizon floor line
    d.rectangle([0, int(H * 0.78), W, H], fill=(10, 12, 18))
    d.line([(0, int(H * 0.78)), (W, int(H * 0.78))], fill=(60, 24, 24), width=2)
    return img


def draw_bomb(layer: Image.Image, cx: float, cy: float, scale: float, t: float):
    """Draw a badass glossy hot-rod WWII aerial bomb nose-down with red hazard band & sparking fuse."""
    d = ImageDraw.Draw(layer)
    s = scale

    # Tail fins (crimson & steel)
    fin_top = cy - 92 * s
    fin_bot = cy - 42 * s
    # Left & right swept fins
    d.polygon([
        (cx - 12 * s, fin_bot),
        (cx - 38 * s, fin_top + 6 * s),
        (cx - 30 * s, fin_top - 10 * s),
        (cx - 8 * s, fin_top + 10 * s),
    ], fill=(185, 28, 28, 255), outline=(255, 120, 100, 255))
    d.polygon([
        (cx + 12 * s, fin_bot),
        (cx + 38 * s, fin_top + 6 * s),
        (cx + 30 * s, fin_top - 10 * s),
        (cx + 8 * s, fin_top + 10 * s),
    ], fill=(185, 28, 28, 255), outline=(255, 120, 100, 255))
    # Fin box ring
    d.rectangle([cx - 32 * s, fin_top - 4 * s, cx + 32 * s, fin_top + 8 * s], fill=(70, 78, 92, 255), outline=(210, 220, 235, 255))

    # Main teardrop steel bomb body
    d.ellipse([cx - 34 * s, cy - 52 * s, cx + 34 * s, cy + 56 * s], fill=(24, 29, 38, 255), outline=(145, 160, 180, 255), width=max(1, int(2.5 * s)))
    # Glossy chrome specular reflection on left flank
    d.ellipse([cx - 24 * s, cy - 38 * s, cx - 8 * s, cy + 28 * s], fill=(90, 105, 128, 175))
    d.ellipse([cx - 20 * s, cy - 30 * s, cx - 13 * s, cy + 12 * s], fill=(220, 232, 248, 180))

    # Red + Yellow hazard bands across belly
    d.rectangle([cx - 33 * s, cy - 6 * s, cx + 33 * s, cy + 12 * s], fill=(220, 38, 38, 255))
    d.rectangle([cx - 31 * s, cy + 12 * s, cx + 31 * s, cy + 18 * s], fill=(250, 204, 21, 255))

    # Pointed nose detonator cone
    d.polygon([
        (cx - 12 * s, cy + 48 * s),
        (cx + 12 * s, cy + 48 * s),
        (cx, cy + 68 * s),
    ], fill=(239, 68, 68, 255), outline=(255, 230, 180, 255))

    # Sputtering flame/sparks off tail while falling
    rng = random.Random(int(t * 1000))
    for _ in range(14):
        sx = cx + rng.uniform(-16 * s, 16 * s)
        sy = fin_top - rng.uniform(4 * s, 68 * s)
        sr = rng.uniform(2 * s, 6 * s)
        col = rng.choice([(255, 255, 220, 240), (255, 190, 40, 230), (255, 70, 20, 210)])
        d.ellipse([sx - sr, sy - sr, sx + sr, sy + sr], fill=col)


def draw_chrome_wagon_text(base: Image.Image, progress: float, t: float, shake_x: int, shake_y: int):
    """Draw massive beveled metallic/molten 'WAGON' emblem bursting out of the explosion."""
    if progress <= 0.0:
        return

    # Scale punch-in from 0.25 -> 1.08 -> 1.0
    if progress < 0.35:
        u = progress / 0.35
        sc = 0.25 + 0.85 * (1 - (1 - u) ** 3)
    elif progress < 0.55:
        u = (progress - 0.35) / 0.20
        sc = 1.10 - 0.10 * u
    else:
        sc = 1.0

    font_size = max(28, int(146 * sc))
    font = _load_font(IMPACT_CANDIDATES, font_size)
    text = "W A G O N"

    # Measure text
    tmp = ImageDraw.Draw(base)
    bbox = tmp.textbbox((0, 0), text, font=font)
    tw = bbox[2] - bbox[0]
    th = bbox[3] - bbox[1]
    tx = (W - tw) // 2 + shake_x
    ty = int(H * 0.44 - th / 2) + shake_y

    # 1. Fiery crimson/orange outer glow layer
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    for off in range(-6, 7, 3):
        gd.text((tx + off, ty + off), text, font=font, fill=(255, 75, 15, 175))
    glow = glow.filter(ImageFilter.GaussianBlur(radius=14))
    base.alpha_composite(glow)

    # 2. Heavy 3D steel drop extrusion
    txt_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    td = ImageDraw.Draw(txt_layer)
    for depth in range(9, 0, -1):
        shade = 35 + depth * 7
        td.text((tx + depth, ty + depth), text, font=font, fill=(shade, 14, 14, 245))

    # 3. Chrome / Molten Steel Gradient Fill masked to the WAGON text!
    mask = Image.new("L", (W, H), 0)
    md = ImageDraw.Draw(mask)
    md.text((tx, ty), text, font=font, fill=255)

    grad = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gp = grad.load()
    # Metallic sheen sweep position across letters
    sheen_x = ((t - 1.5) * 420) % (W + 260) - 130
    for y in range(max(0, ty - 4), min(H, ty + th + 24)):
        yf = clamp((y - ty) / max(1, th), 0.0, 1.0)
        # Classic horizon chrome reflection: bright silver top -> ice white mid -> dark gunmetal horizon -> fiery amber bottom!
        if yf < 0.42:
            r = int(lerp(245, 255, yf / 0.42))
            g = int(lerp(248, 255, yf / 0.42))
            b = int(lerp(255, 255, yf / 0.42))
        elif yf < 0.54:
            r, g, b = 120, 132, 150
        elif yf < 0.78:
            u = (yf - 0.54) / 0.24
            r = int(lerp(185, 255, u))
            g = int(lerp(160, 170, u))
            b = int(lerp(145, 70, u))
        else:
            u = (yf - 0.78) / 0.22
            r = int(lerp(255, 235, u))
            g = int(lerp(130, 55, u))
            b = int(lerp(30, 20, u))
        for x in range(max(0, tx - 4), min(W, tx + tw + 12)):
            dist = abs((x - (y - ty) * 0.45) - sheen_x)
            boost = int(max(0, 1 - dist / 48) * 120)
            gp[x, y] = (min(255, r + boost), min(255, g + boost), min(255, b + boost), 255)

    # Crisp outline + composite gradient fill
    td.text((tx, ty), text, font=font, fill=(255, 240, 200, 255), stroke_width=3, stroke_fill=(255, 100, 25, 255))
    txt_layer.paste(grad, (0, 0), mask)
    base.alpha_composite(txt_layer)

    # 4. Sleek Motorsport Subtitle & Accent Bars
    if progress > 0.35:
        sub_alpha = int(clamp((progress - 0.35) / 0.25, 0, 1) * 255)
        sub_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        sd = ImageDraw.Draw(sub_layer)
        sub_font = _load_font(SUB_CANDIDATES, 24)
        sub_txt = "HOLLEY TERMINATOR X MAX  ·  STREET WEAPON"
        sb = sd.textbbox((0, 0), sub_txt, font=sub_font)
        sw = sb[2] - sb[0]
        sy = ty + th + 34
        # Crimson accent bar cleanly below WAGON
        bar_w = int(lerp(40, tw + 24, clamp((progress - 0.35) / 0.25, 0, 1)))
        sd.rectangle([(W - bar_w) // 2, sy - 10, (W + bar_w) // 2, sy - 6], fill=(239, 68, 68, sub_alpha))
        sd.text(((W - sw) // 2, sy + 2), sub_txt, font=sub_font, fill=(248, 250, 252, sub_alpha))
        base.alpha_composite(sub_layer)


def render_all():
    bg_base = draw_carbon_bg()
    sparks, smoke, embers = make_particles()
    frames_rgb = []
    mjpeg_chunks = []
    hero_thumb = None

    impact_t = 1.12  # Bomb hits at 1.12s!

    for idx in range(TOTAL_FRAMES):
        t = idx / FPS
        frame = bg_base.copy().convert("RGBA")

        # Camera shake right after impact
        shake_x, shake_y = 0, 0
        if impact_t <= t < impact_t + 0.65:
            mag = int(20 * (1.0 - (t - impact_t) / 0.65))
            rng_s = random.Random(idx * 91)
            shake_x = rng_s.randint(-mag, mag)
            shake_y = rng_s.randint(-mag, mag)

        fx_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        fd = ImageDraw.Draw(fx_layer)

        # PHASE 1: BOMB DROPPING FROM SKY (0.0s -> 1.12s)
        if t < impact_t:
            u = t / impact_t
            # Accelerating gravity curve!
            by = lerp(-120, H * 0.72, u * u)
            bx = W / 2 + math.sin(u * 14) * (1 - u) * 8

            # Dramatic red target crosshair on impact zone
            cx, cy = W // 2, int(H * 0.76)
            pulse = 1.0 + 0.15 * math.sin(t * 25)
            rx = int(95 * (1.2 - u * 0.6) * pulse)
            ry = int(26 * (1.2 - u * 0.6) * pulse)
            fd.ellipse([cx - rx, cy - ry, cx + rx, cy + ry], outline=(239, 68, 68, 210), width=3)
            fd.line([(cx - rx - 18, cy), (cx + rx + 18, cy)], fill=(239, 68, 68, 170), width=2)

            # Blazing vertical speed streaks behind bomb
            for k in range(7):
                ox = (k - 3) * 14
                streak_len = 90 + u * 260
                fd.line([(bx + ox, by - 55), (bx + ox, by - 55 - streak_len)], fill=(255, 140, 40, int(90 + 120 * u)), width=3)

            draw_bomb(fx_layer, bx, by, scale=1.05 + u * 0.25, t=t)

        # PHASE 2: EXPLOSION, SHOCKWAVE, FIREBALL & WAGON REVEAL (1.12s -> 4.5s)
        else:
            dt = t - impact_t
            cx = W // 2 + shake_x
            cy = int(H * 0.68) + shake_y

            # Dark billowing smoke clouds expanding behind fireball
            smoke_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
            sd_l = ImageDraw.Draw(smoke_layer)
            for ang, spd, r0, delay, shade_idx in smoke:
                st = dt - delay
                if st <= 0:
                    continue
                dist = spd * (st ** 0.65)
                px = cx + math.cos(ang) * dist * 1.45
                py = cy + math.sin(ang) * dist * 0.92 - st * 34
                rad = r0 * (0.9 + st * 0.72)
                fade = clamp(1.0 - st / 3.2, 0.0, 1.0)
                if shade_idx == 0:
                    col = (24, 14, 14, int(215 * fade))
                elif shade_idx == 1:
                    col = (110, 28, 12, int(190 * fade))
                else:
                    col = (46, 20, 16, int(200 * fade))
                sd_l.ellipse([px - rad, py - rad, px + rad, py + rad], fill=col)
            smoke_layer = smoke_layer.filter(ImageFilter.GaussianBlur(radius=14))
            frame.alpha_composite(smoke_layer)

            # Volumetric Multi-Puff Hollywood Fireball (blurred organic cloud puffs!)
            fire_fade = clamp(1.0 - dt / 2.2, 0.0, 1.0)
            if fire_fade > 0.01:
                fire_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
                fl = ImageDraw.Draw(fire_layer)
                rng_f = random.Random(777)
                # 28 organic billowing fireball lobes rising in a mushroom blast
                for p_i in range(28):
                    p_ang = rng_f.uniform(-math.pi, 0.15)
                    p_rad_dist = rng_f.uniform(10, 165) * clamp(dt * 1.9, 0.15, 1.45)
                    p_size = rng_f.uniform(36, 92) * (0.75 + clamp(dt, 0, 1.2) * 0.65)
                    px = cx + math.cos(p_ang) * p_rad_dist * 1.35
                    py = cy + math.sin(p_ang) * p_rad_dist * 0.9 - dt * 28
                    tier = p_i % 3
                    if tier == 0:
                        col = (210, 32, 12, int(215 * fire_fade))
                    elif tier == 1:
                        col = (255, 118, 18, int(225 * fire_fade))
                    else:
                        col = (255, 225, 115, int(210 * clamp(fire_fade * 1.15, 0, 1)))
                    fl.ellipse([px - p_size, py - p_size * 0.85, px + p_size, py + p_size * 0.85], fill=col)
                # White-hot blast core right at ground zero
                if dt < 0.75:
                    core_r = 120 * (1.0 - dt / 0.85) + 45
                    core_a = int(clamp(1.0 - dt / 0.75, 0, 1) * 245)
                    fl.ellipse([cx - core_r * 1.3, cy - core_r * 0.8, cx + core_r * 1.3, cy + core_r * 0.6],
                               fill=(255, 248, 210, core_a))
                fire_layer = fire_layer.filter(ImageFilter.GaussianBlur(radius=18))
                frame.alpha_composite(fire_layer)

            # Expanding golden plasma shockwave ring!
            if dt < 0.95:
                sw_r = 45 + dt * 780
                sw_alpha = int(clamp(1.0 - dt / 0.95, 0, 1) * 240)
                fd.ellipse([cx - sw_r, cy - sw_r * 0.38, cx + sw_r, cy + sw_r * 0.38],
                           outline=(255, 215, 100, sw_alpha), width=max(2, int(12 * (1 - dt))))

            # High-velocity blast sparks streaking outward
            for ang, spd, size, col, life in sparks:
                if dt > life:
                    continue
                f = dt / life
                px = cx + math.cos(ang) * spd * dt
                py = cy + math.sin(ang) * spd * dt + 140 * dt * dt
                prev_x = cx + math.cos(ang) * spd * max(0, dt - 0.06)
                prev_y = cy + math.sin(ang) * spd * max(0, dt - 0.06) + 140 * max(0, dt - 0.06) ** 2
                alpha = int((1.0 - f) * 255)
                fd.line([(prev_x, prev_y), (px, py)], fill=(col[0], col[1], col[2], alpha), width=max(1, int(size * (1 - f * 0.6))))

            fx_blur = fx_layer.filter(ImageFilter.GaussianBlur(radius=4))
            frame.alpha_composite(fx_blur)
            frame.alpha_composite(fx_layer)

            # Initial blinding white impact flash (first 0.28s)
            if dt < 0.28:
                flash_a = int((1.0 - dt / 0.28) ** 1.6 * 245)
                flash_img = Image.new("RGBA", (W, H), (255, 248, 225, flash_a))
                frame.alpha_composite(flash_img)

            # Floating glowing embers rising across the screen after blast
            if dt > 0.35:
                em_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
                ed = ImageDraw.Draw(em_layer)
                et = dt - 0.35
                for ex0, ey0, vy, vx, es, phase in embers:
                    ex = (ex0 + vx * et + math.sin(et * 4 + phase) * 18) % W
                    ey = ey0 - vy * et
                    if 0 <= ey <= H:
                        flicker = 0.65 + 0.35 * math.sin(et * 14 + phase)
                        ed.ellipse([ex - es, ey - es, ex + es, ey + es],
                                   fill=(255, int(130 + 90 * flicker), 30, int(230 * flicker)))
                frame.alpha_composite(em_layer)

            # Giant Chrome & Fire "W A G O N" Reveal!
            if dt > 0.14:
                draw_chrome_wagon_text(frame, clamp((dt - 0.14) / 1.1, 0, 1), t, shake_x, shake_y)

        if t < impact_t:
            frame.alpha_composite(fx_layer)

        # Fade out cleanly on last 6 frames into gauges
        if idx >= TOTAL_FRAMES - 6:
            fade_a = int(((idx - (TOTAL_FRAMES - 6)) / 6.0) * 230)
            frame.alpha_composite(Image.new("RGBA", (W, H), (5, 7, 11, fade_a)))

        rgb = frame.convert("RGB")
        frames_rgb.append(rgb)

        # Encode JPEG frame for ESP32-S3 /boot.mjpeg
        jb = io.BytesIO()
        rgb.save(jb, format="JPEG", quality=80)
        jbytes = jb.getvalue()
        mjpeg_chunks.append(struct.pack("<I", len(jbytes)) + jbytes)

        # Save dramatic peak-explosion + WAGON reveal frame (#27, ~1.8s) as thumbnail & boot_splash.h hero!
        if idx == 27:
            hero_thumb = rgb.copy()

    # Save files
    gif_path = MEDIA_DIR / "wagon_bomb_boot.gif"
    mjpeg_path = MEDIA_DIR / "wagon_bomb_boot.mjpeg"
    thumb_path = MEDIA_DIR / "wagon_bomb_boot_thumb.jpg"

    # Quantize nicely for crisp GIF playback
    frames_rgb[0].save(
        gif_path,
        save_all=True,
        append_images=frames_rgb[1:],
        duration=int(1000 / FPS),
        loop=0,
        optimize=False,
    )
    mjpeg_path.write_bytes(b"".join(mjpeg_chunks))
    if hero_thumb:
        hero_thumb.resize((320, 192), Image.Resampling.LANCZOS).save(thumb_path, format="JPEG", quality=88)

    # Register in library.json
    lib_file = MEDIA_DIR / "library.json"
    items = []
    if lib_file.exists():
        try:
            items = [x for x in json.loads(lib_file.read_text(encoding="utf-8")) if x.get("id") != "wagon_bomb_boot"]
        except Exception:
            items = []

    entry = {
        "id": "wagon_bomb_boot",
        "name": "WAGON Bomb Drop & Explosion (800x480)",
        "kind": "gif",
        "stored_filename": "wagon_bomb_boot.gif",
        "thumb_filename": "wagon_bomb_boot_thumb.jpg",
        "mjpeg_filename": "wagon_bomb_boot.mjpeg",
        "url": "/media/wagon_bomb_boot.gif",
        "thumb_url": "/media/wagon_bomb_boot_thumb.jpg",
        "size_kb": round(gif_path.stat().st_size / 1024, 1),
        "mjpeg_kb": round(mjpeg_path.stat().st_size / 1024, 1),
        "frames": TOTAL_FRAMES,
        "fps": FPS,
        "duration_sec": round(TOTAL_FRAMES / FPS, 1),
        "resolution": f"{W}x{H}",
    }
    items.insert(0, entry)
    lib_file.write_text(json.dumps(items, indent=2), encoding="utf-8")

    print(f"SUCCESS! Rendered {TOTAL_FRAMES} frames:")
    print(f"  GIF   : {gif_path} ({entry['size_kb']} KB)")
    print(f"  MJPEG : {mjpeg_path} ({entry['mjpeg_kb']} KB — ready for ESP32 microSD /boot.mjpeg!)")
    print(f"  THUMB : {thumb_path}")


if __name__ == "__main__":
    render_all()
