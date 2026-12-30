"""
Generate a 60-frame (15 FPS, 4.0 sec) seamlessly looping 800x480 animated boot video
of the user's cartoon 1989 Turbo Camaro:
  1. Waving / rippling American Flag in the wind (cloth wave + moving fabric shadows)
  2. Roaring animated hood-exit turbo flame (electric-blue core + surging orange/yellow licks + flying embers + hood firelight flicker)
  3. Massive rolling burnout tire smoke + spinning rear Weld ProStar drag wheel + glowing asphalt sparks + subtle V8 burnout shudder
Outputs:
  - media_uploads/camaro_89_burnout_boot.gif
  - media_uploads/camaro_89_burnout_boot.mjpeg (ESP32-S3 SD boot video)
  - media_uploads/camaro_89_burnout_boot_thumb.jpg
  - updates media_uploads/library.json
"""

import io
import json
import math
import struct
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

ROOT = Path(__file__).resolve().parent
SRC_IMG = ROOT / "studio_ui" / "board_photos" / "welcome_camaro.jpg"
MEDIA_DIR = ROOT / "media_uploads"

W, H = 800, 480
FRAMES = 36
FPS = 14


def build_polygon_mask(pts, blur_radius=6):
    m = Image.new("L", (W, H), 0)
    ImageDraw.Draw(m).polygon(pts, fill=255)
    if blur_radius > 0:
        m = m.filter(ImageFilter.GaussianBlur(blur_radius))
    return np.asarray(m, dtype=np.float32) / 255.0


def bilinear_sample(arr, xs, ys):
    xs = np.clip(xs, 0, W - 1.001)
    ys = np.clip(ys, 0, H - 1.001)
    x0 = xs.astype(np.int32)
    y0 = ys.astype(np.int32)
    x1 = np.minimum(x0 + 1, W - 1)
    y1 = np.minimum(y0 + 1, H - 1)
    fx = (xs - x0)[..., None]
    fy = (ys - y0)[..., None]
    top = arr[y0, x0] * (1.0 - fx) + arr[y0, x1] * fx
    bot = arr[y1, x0] * (1.0 - fx) + arr[y1, x1] * fx
    return top * (1.0 - fy) + bot * fy


def main():
    MEDIA_DIR.mkdir(parents=True, exist_ok=True)
    base_pil = ImageOps.fit(Image.open(SRC_IMG).convert("RGB"), (W, H), Image.Resampling.LANCZOS)
    base = np.asarray(base_pil, dtype=np.float32)

    yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

    # 1) Soft mask covering ONLY the waving American Flag behind the Camaro roofline/hood
    flag_mask = build_polygon_mask([
        (362, 12), (555, 34), (766, 62), (796, 250),
        (742, 266), (620, 218), (528, 178), (446, 142), (382, 134),
    ], blur_radius=5)
    # Ramp wave amplitude smoothly from 0 at the flagpole (x=362) to 1.0 at the fly end (x=760)
    pole_dist = np.clip((xx - 362.0) / 380.0, 0.0, 1.0)
    flag_amp = flag_mask * (0.15 + 0.85 * (pole_dist ** 0.85))

    # 2) Soft mask covering ONLY the painted fire pixels exiting the hood dump pipe (never warps the roofline!)
    flame_poly = build_polygon_mask([
        (382, 204), (394, 186), (366, 130), (318, 56), (242, 34),
        (232, 92), (288, 152), (344, 198), (368, 208),
    ], blur_radius=6)
    is_fire_px = (
        ((base[..., 0] > 165) & ((base[..., 0] - base[..., 2]) > 55))
        | ((base[..., 2] > 185) & (base[..., 1] > 170))
    ).astype(np.float32)
    is_fire_soft = np.asarray(
        Image.fromarray((is_fire_px * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(3)),
        dtype=np.float32,
    ) / 255.0
    flame_mask = flame_poly * is_fire_soft

    # 3) Rear wheel mask (perspective ellipse centered at (103, 315)) for high-speed spin blur!
    rw_cx, rw_cy, rw_rx, rw_ry = 103.0, 315.0, 23.0, 50.0
    rw_dist = ((xx - rw_cx) / rw_rx) ** 2 + ((yy - rw_cy) / rw_ry) ** 2
    rw_mask = np.clip((1.0 - rw_dist) * 4.0, 0.0, 1.0)

    # 4) Pre-seeded deterministic particle lists so the 60-frame animation loops 100% SEAMLESSLY!
    rng = np.random.default_rng(1989)

    # Burnout smoke puffs erupting from rear tire patch (104, 362) and rolling up/back to left
    smoke_particles = []
    for _ in range(34):
        smoke_particles.append({
            "phase": float(rng.uniform(0.0, 1.0)),
            "vx": float(rng.uniform(-165.0, -42.0)),
            "vy": float(rng.uniform(-195.0, -68.0)),
            "r0": float(rng.uniform(14.0, 26.0)),
            "r1": float(rng.uniform(54.0, 94.0)),
            "ox": float(rng.uniform(-22.0, 28.0)),
            "oy": float(rng.uniform(-14.0, 14.0)),
            "bright": float(rng.uniform(0.84, 1.0)),
        })

    # Bottom foreground rolling burnout mist
    ground_smoke = []
    for _ in range(14):
        ground_smoke.append({
            "phase": float(rng.uniform(0.0, 1.0)),
            "vx": float(rng.uniform(-210.0, -90.0)),
            "y0": float(rng.uniform(376.0, 458.0)),
            "r": float(rng.uniform(32.0, 68.0)),
        })

    # Flying hood-exit turbo sparks / embers streaming up-left from pipe mouth (380, 198)
    turbo_sparks = []
    for _ in range(44):
        turbo_sparks.append({
            "phase": float(rng.uniform(0.0, 1.0)),
            "angle": float(rng.uniform(2.08, 2.74)),  # Up-left jet cone!
            "speed": float(rng.uniform(145.0, 310.0)),
            "size": float(rng.uniform(1.6, 3.8)),
            "wobble": float(rng.uniform(6.0, 22.0)),
            "hot": bool(rng.random() > 0.35),
        })

    # Shooting asphalt burnout sparks from rear tire contact patch (106, 368)
    tire_sparks = []
    for _ in range(26):
        tire_sparks.append({
            "phase": float(rng.uniform(0.0, 1.0)),
            "vx": float(rng.uniform(75.0, 220.0)),
            "vy": float(rng.uniform(-34.0, 38.0)),
            "ox": float(rng.uniform(-24.0, 30.0)),
            "oy": float(rng.uniform(-6.0, 12.0)),
            "size": float(rng.uniform(1.5, 3.4)),
        })

    frames_rgb = []
    mjpeg_chunks = []

    print(f"Rendering {FRAMES} animated 800x480 frames of your 1989 Turbo Camaro...")

    for f in range(FRAMES):
        t = f / float(FRAMES)  # 0.0 -> 1.0 seamless periodic loop!
        ang = t * 2.0 * math.pi

        # --- A. SEAMLESS CLOTH WAVE ON THE AMERICAN FLAG + TURBULENT FLAME HEAT WARP ---
        wave1 = np.sin(xx * 0.036 - ang * 2.0)
        wave2 = np.sin(xx * 0.072 - ang * 3.0 + yy * 0.014)
        dy_flag = (wave1 * 6.5 + wave2 * 2.4) * flag_amp
        dx_flag = np.cos(xx * 0.036 - ang * 2.0) * 2.8 * flag_amp

        # Up-left surging flame turbulence inside the painted flame plume
        flame_turb = (
            np.sin((xx * 0.065 + yy * 0.075) + ang * 4.0) * 5.2
            + np.cos((xx * 0.11 - yy * 0.09) + ang * 6.0) * 2.8
        ) * flame_mask
        dx_flame = flame_turb * 0.65
        dy_flame = flame_turb * 0.85

        # Subtle V8 burnout torque vibration on the car (0.8px crisp pulse)
        car_shake_y = math.sin(ang * 8.0) * 0.85 * (1.0 - flag_mask)

        src_x = xx + dx_flag + dx_flame
        src_y = yy + dy_flag + dy_flame + car_shake_y
        warped = bilinear_sample(base, src_x, src_y)

        # Realistic moving cloth highlight & shadow folds sweeping across the American Flag!
        fold_shade = 1.0 + (np.cos(xx * 0.036 - ang * 2.0) * 0.16 + np.cos(xx * 0.072 - ang * 3.0) * 0.06) * flag_amp
        warped = warped * fold_shade[..., None]

        # Flickering firelight glow reflecting onto the gunmetal cowl hood & windshield
        flicker = 0.72 + 0.28 * math.sin(ang * 6.0) + 0.18 * math.cos(ang * 11.0 + 0.8)
        hood_dist = ((xx - 376.0) / 88.0) ** 2 + ((yy - 216.0) / 48.0) ** 2
        hood_glow = np.exp(-hood_dist * 1.6) * (0.20 * flicker)
        warped[..., 0] += hood_glow * 255.0
        warped[..., 1] += hood_glow * 125.0
        warped[..., 2] += hood_glow * 30.0

        # Glowing hot asphalt skid-mark pulse beneath the car
        skid_dist = ((xx - 195.0) / 115.0) ** 2 + ((yy - 414.0) / 18.0) ** 2
        skid_glow = np.exp(-skid_dist * 2.0) * (0.26 + 0.16 * math.sin(ang * 5.0 + 1.2))
        warped[..., 0] += skid_glow * 255.0
        warped[..., 1] += skid_glow * 95.0

        # --- B. HIGH-SPEED SPINNING REAR WELD PROSTAR WHEEL ---
        if True:
            # Radial spoke shimmer rotating rapidly around (103, 315)
            dx_w = (xx - rw_cx) / rw_rx
            dy_w = (yy - rw_cy) / rw_ry
            theta_w = np.arctan2(dy_w, dx_w)
            rad_w = np.sqrt(dx_w * dx_w + dy_w * dy_w)
            ring_zone = np.exp(-((rad_w - 0.54) / 0.22) ** 2) * rw_mask
            spoke_glint = (0.5 + 0.5 * np.sin(theta_w * 5.0 - ang * 10.0)) ** 3
            warped[..., 0] = np.clip(warped[..., 0] + ring_zone * spoke_glint * 95.0, 0, 255)
            warped[..., 1] = np.clip(warped[..., 1] + ring_zone * spoke_glint * 100.0, 0, 255)
            warped[..., 2] = np.clip(warped[..., 2] + ring_zone * spoke_glint * 110.0, 0, 255)

        frame_pil = Image.fromarray(np.clip(warped, 0, 255).astype(np.uint8), "RGB").convert("RGBA")

        # --- C. BILLOWING ANIMATED BURNOUT TIRE SMOKE LAYER ---
        smoke_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        sd = ImageDraw.Draw(smoke_layer)

        for sp in smoke_particles:
            u = (t + sp["phase"]) % 1.0
            # Ease-out billow upward & left from rear tire contact patch (106, 366)
            px = 104.0 + sp["ox"] + sp["vx"] * (u ** 0.85) + math.sin(u * 6.0 + sp["phase"] * 12.0) * 14.0
            py = 360.0 + sp["oy"] + sp["vy"] * (u ** 0.92)
            r = sp["r0"] + (sp["r1"] - sp["r0"]) * u
            # Fade in fast, billow thick, fade out gently
            alpha = math.sin(min(1.0, u * 1.15) * math.pi) * (1.0 - 0.35 * u)
            a_int = int(max(0, min(145, alpha * 148)))
            if a_int > 4:
                # Warm firelit tint near tire/left edge, bright white-blue smoke higher up
                lum = int(218 * sp["bright"] + 25 * (1.0 - u))
                r_c = min(255, lum + int(18 * (1.0 - u)))
                g_c = min(255, lum + int(6 * (1.0 - u)))
                b_c = min(255, lum + 12)
                sd.ellipse([px - r, py - r * 0.82, px + r, py + r * 0.82], fill=(r_c, g_c, b_c, a_int))

        for gs in ground_smoke:
            u = (t + gs["phase"]) % 1.0
            px = 240.0 + gs["vx"] * u
            py = gs["y0"] + math.sin(u * math.pi * 2.0) * 6.0
            r = gs["r"] * (0.7 + 0.55 * u)
            a_int = int(math.sin(u * math.pi) * 105)
            if a_int > 4:
                sd.ellipse([px - r * 1.3, py - r * 0.55, px + r * 1.3, py + r * 0.55], fill=(226, 232, 240, a_int))

        smoke_layer = smoke_layer.filter(ImageFilter.GaussianBlur(8))
        frame_pil = Image.alpha_composite(frame_pil, smoke_layer)

        # --- D. ROARING LIVE HOOD-EXIT TURBO FLAME + FLYING SPARKS & EMBERS ---
        fx_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        fd = ImageDraw.Draw(fx_layer)

        # Dynamic flame surge length (pulses hard like a 2-step / turbo antilag!)
        surge = 0.82 + 0.34 * math.sin(ang * 4.0) + 0.22 * math.sin(ang * 9.0 + 1.1)
        mx, my = 381.0, 198.0  # Exact mouth of the chrome hood-exit pipe!
        dir_x, dir_y = -0.64, -0.77

        # Outer roaring orange-red flame tongues
        for k in range(7):
            frac = k / 6.0
            dist = (18.0 + frac * 118.0) * surge
            wob = math.sin(ang * 6.0 - frac * 5.2 + k * 0.9) * (6.0 + frac * 16.0)
            cx = mx + dir_x * dist + wob * 0.75
            cy = my + dir_y * dist - wob * 0.35
            rad = (24.0 * (1.0 - frac * 0.65)) * (0.9 + 0.2 * surge)
            if frac < 0.28:
                # Electric-blue / white-hot turbo jet core right at pipe mouth!
                col = (96, 210, 255, int(195 * (1.0 - frac)))
                fd.ellipse([cx - rad * 0.85, cy - rad * 0.85, cx + rad * 0.85, cy + rad * 0.85], fill=col)
                fd.ellipse([cx - rad * 0.45, cy - rad * 0.45, cx + rad * 0.45, cy + rad * 0.45], fill=(245, 252, 255, 220))
            elif frac < 0.65:
                col = (255, int(195 - frac * 110), 28, int(185 * (1.0 - frac * 0.45)))
                fd.ellipse([cx - rad, cy - rad, cx + rad, cy + rad], fill=col)
            else:
                col = (255, 82, 12, int(155 * (1.0 - frac * 0.6)))
                fd.ellipse([cx - rad * 0.9, cy - rad * 0.9, cx + rad * 0.9, cy + rad * 0.9], fill=col)

        fx_glow = fx_layer.filter(ImageFilter.GaussianBlur(7))
        frame_pil = Image.alpha_composite(frame_pil, fx_glow)

        # Crisp sleek aerodynamic embers & burnout sparks (glowing tapered streaks, zero chunky dots!)
        spark_layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
        spd = ImageDraw.Draw(spark_layer)

        for spk in turbo_sparks:
            u = (t + spk["phase"]) % 1.0
            dist = spk["speed"] * (u ** 0.88)
            vx = math.cos(spk["angle"])
            vy = math.sin(spk["angle"])
            sx = mx + vx * dist + math.sin(u * 9.0 + spk["phase"] * 10.0) * spk["wobble"] * u
            sy = my - vy * dist
            streak = 9.0 + spk["size"] * 3.2
            tx = sx - vx * streak
            ty = sy + vy * streak
            alpha = int(max(0, min(255, (1.0 - u) * 255 * min(1.0, u * 6.0))))
            if alpha > 14:
                col = (255, 225, 110, alpha) if spk["hot"] else (255, 105, 20, alpha)
                spd.line([(tx, ty), (sx, sy)], fill=col, width=2)
                spd.line([(sx - vx * 3.0, sy + vy * 3.0), (sx, sy)], fill=(255, 252, 225, alpha), width=2)

        for ts in tire_sparks:
            u = (t + ts["phase"]) % 1.0
            sx = 108.0 + ts["ox"] + ts["vx"] * u
            sy = 368.0 + ts["oy"] + ts["vy"] * u + 42.0 * (u * u)
            tx = sx - ts["vx"] * 0.08
            ty = sy - (ts["vy"] + 42.0 * u) * 0.08
            alpha = int(max(0, min(255, (1.0 - u) * 245 * min(1.0, u * 8.0))))
            if alpha > 14:
                spd.line([(tx, ty), (sx, sy)], fill=(255, 130, 28, alpha), width=2)
                spd.line([(sx - ts["vx"] * 0.025, sy - (ts["vy"] + 42.0 * u) * 0.025), (sx, sy)], fill=(255, 245, 180, alpha), width=1)

        spark_glow = spark_layer.filter(ImageFilter.GaussianBlur(1.4))
        frame_pil = Image.alpha_composite(frame_pil, spark_glow)
        frame_pil = Image.alpha_composite(frame_pil, spark_layer).convert("RGB")
        frames_rgb.append(frame_pil)

        # Encode length-prefixed JPEG frame for ESP32-S3 hardware MJPEG playback
        jbuf = io.BytesIO()
        frame_pil.save(jbuf, format="JPEG", quality=76)
        jpg = jbuf.getvalue()
        mjpeg_chunks.append(struct.pack("<I", len(jpg)) + jpg)

    # Save animated GIF (fast-loading shared adaptive palette + optimize=True!)
    gif_path = MEDIA_DIR / "camaro_89_burnout_boot.gif"
    mjpeg_path = MEDIA_DIR / "camaro_89_burnout_boot.mjpeg"
    thumb_path = MEDIA_DIR / "camaro_89_burnout_boot_thumb.jpg"

    pal_img = frames_rgb[0].quantize(colors=192, method=Image.Quantize.MEDIANCUT)
    gif_frames = [fr.quantize(palette=pal_img, dither=Image.Dither.NONE) for fr in frames_rgb]
    gif_frames[0].save(
        gif_path,
        save_all=True,
        append_images=gif_frames[1:],
        duration=int(1000 / FPS),
        loop=0,
        optimize=True,
    )
    mjpeg_path.write_bytes(b"".join(mjpeg_chunks))
    ImageOps.fit(frames_rgb[10], (320, 192), Image.Resampling.LANCZOS).save(thumb_path, format="JPEG", quality=88)

    # Update media_uploads/library.json
    lib_path = MEDIA_DIR / "library.json"
    items = json.loads(lib_path.read_text(encoding="utf-8")) if lib_path.exists() else []
    items = [m for m in items if m.get("id") != "camaro_89_burnout_boot"]
    entry = {
        "id": "camaro_89_burnout_boot",
        "name": "1989 Turbo Camaro Animated Burnout, Flame & USA Flag (800x480)",
        "kind": "gif",
        "stored_filename": "camaro_89_burnout_boot.gif",
        "thumb_filename": "camaro_89_burnout_boot_thumb.jpg",
        "mjpeg_filename": "camaro_89_burnout_boot.mjpeg",
        "url": "/media/camaro_89_burnout_boot.gif",
        "thumb_url": "/media/camaro_89_burnout_boot_thumb.jpg",
        "size_kb": round(gif_path.stat().st_size / 1024.0, 1),
        "mjpeg_kb": round(mjpeg_path.stat().st_size / 1024.0, 1),
        "frames": FRAMES,
        "fps": FPS,
        "duration_sec": round(FRAMES / float(FPS), 1),
        "resolution": "800x480",
    }
    items.insert(0, entry)
    lib_path.write_text(json.dumps(items, indent=2), encoding="utf-8")

    # Also save 3 key sample frames to scratch for quick visual QC
    scratch = Path(r"C:\Users\greg\.gemini\antigravity\brain\14fe182a-1c3b-475d-a716-d5e1f47ef397\scratch")
    if scratch.exists():
        frames_rgb[0].save(scratch / "camaro_anim_f00.jpg", quality=90)
        frames_rgb[12].save(scratch / "camaro_anim_f20.jpg", quality=90)
        frames_rgb[24].save(scratch / "camaro_anim_f40.jpg", quality=90)

    print(f"DONE! GIF: {entry['size_kb']} KB | ESP32 MJPEG: {entry['mjpeg_kb']} KB | {FRAMES} frames @ {FPS} FPS")


if __name__ == "__main__":
    main()
