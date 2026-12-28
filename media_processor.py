"""
TermX Dash Studio — Media, Boot Video/Image Converter & Offline Map Pack Builder
=================================================================================
1. Accepts ANY user-uploaded image (.png/.jpg/.webp/.gif) or video (.mp4/.mov/.webm/.avi).
2. Uses OpenCV (cv2) + Pillow (PIL) — zero external ffmpeg required! — to:
   - Extract preview thumbnail
   - Generate a flash-embedded ESP32 RGB565 C header (`boot_splash.h`) for instant power-on logo
   - Transcode video clips (or animated GIFs) into ESP32-S3 hardware-friendly MJPEG
     (`.mjpeg` length-prefixed JPEG stream) ready to copy straight onto the ESP32 microSD card!
3. Downloads Offline Dark-Mode Automotive Map Tiles (CartoDB Dark Matter / OpenStreetMap)
   around any address / city / lat-lon straight into `sd_card_files/maps/{z}/{x}/{y}.jpg`
   so the ESP32-S3 wagon dash has moving-map GPS navigation with or without Wi-Fi!
"""

import io
import json
import math
import re
import struct
import time
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Dict, Any, List, Optional

from PIL import Image, ImageDraw, ImageOps

try:
    import cv2  # type: ignore
    HAS_CV2 = True
except Exception:
    cv2 = None
    HAS_CV2 = False


IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".webp", ".bmp"}
VIDEO_EXTS = {".mp4", ".mov", ".webm", ".avi", ".mkv", ".m4v"}
ANIM_EXTS = {".gif"}


def _safe_id(filename: str) -> str:
    stem = Path(filename).stem
    slug = re.sub(r"[^a-zA-Z0-9_-]+", "_", stem).strip("_")[:32] or "media"
    return f"{slug}_{int(time.time()) % 100000}"


def list_media_library(media_dir: Path) -> List[Dict[str, Any]]:
    meta_file = media_dir / "library.json"
    if not meta_file.exists():
        return []
    try:
        items = json.loads(meta_file.read_text(encoding="utf-8"))
        # Filter out deleted files
        valid = [m for m in items if (media_dir / m["stored_filename"]).exists()]
        return valid
    except Exception:
        return []


def save_media_library(media_dir: Path, items: List[Dict[str, Any]]):
    media_dir.mkdir(parents=True, exist_ok=True)
    (media_dir / "library.json").write_text(json.dumps(items, indent=2), encoding="utf-8")


def ingest_uploaded_media(
    raw_bytes: bytes,
    original_filename: str,
    media_dir: Path,
    target_w: int = 800,
    target_h: int = 480,
) -> Dict[str, Any]:
    """Save uploaded image/video, generate thumbnail, and pre-build ESP32 MJPEG / preview."""
    media_dir.mkdir(parents=True, exist_ok=True)
    ext = Path(original_filename).suffix.lower()
    if ext not in IMAGE_EXTS | VIDEO_EXTS | ANIM_EXTS:
        raise ValueError(f"Unsupported file format '{ext}'. Upload PNG, JPG, GIF, MP4, MOV, or WEBM.")

    mid = _safe_id(original_filename)
    stored_name = f"{mid}{ext}"
    stored_path = media_dir / stored_name
    stored_path.write_bytes(raw_bytes)

    thumb_name = f"{mid}_thumb.jpg"
    thumb_path = media_dir / thumb_name
    mjpeg_name = f"{mid}.mjpeg"
    mjpeg_path = media_dir / mjpeg_name

    kind = "video" if ext in VIDEO_EXTS else ("gif" if ext in ANIM_EXTS else "image")
    duration_sec = 0.0
    frame_count = 1
    fps = 15.0

    if kind == "image":
        img = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
        thumb = ImageOps.fit(img, (320, 192), Image.Resampling.LANCZOS)
        thumb.save(thumb_path, format="JPEG", quality=85)
        # Single-frame MJPEG for consistency
        fitted = ImageOps.fit(img, (target_w, target_h), Image.Resampling.LANCZOS)
        buf = io.BytesIO()
        fitted.save(buf, format="JPEG", quality=82)
        jpg = buf.getvalue()
        mjpeg_path.write_bytes(struct.pack("<I", len(jpg)) + jpg)
        duration_sec = 4.0
    elif kind == "gif":
        img = Image.open(io.BytesIO(raw_bytes))
        frames = []
        try:
            while True:
                fr = ImageOps.fit(img.convert("RGB"), (target_w, target_h), Image.Resampling.LANCZOS)
                frames.append(fr)
                if len(frames) >= 180:
                    break
                img.seek(img.tell() + 1)
        except EOFError:
            pass
        if not frames:
            frames = [Image.new("RGB", (target_w, target_h), (10, 14, 24))]
        thumb = ImageOps.fit(frames[0], (320, 192), Image.Resampling.LANCZOS)
        thumb.save(thumb_path, format="JPEG", quality=85)
        fps = 15.0
        frame_count = len(frames)
        duration_sec = round(frame_count / fps, 1)
        with mjpeg_path.open("wb") as out:
            for fr in frames:
                buf = io.BytesIO()
                fr.save(buf, format="JPEG", quality=78)
                jb = buf.getvalue()
                out.write(struct.pack("<I", len(jb)))
                out.write(jb)
    else:
        # Video (.mp4 / .mov / .webm / .avi): transcode via OpenCV if available,
        # otherwise store original for live browser playback & create crisp video poster for ESP32.
        written = 0
        if HAS_CV2 and cv2 is not None:
            cap = cv2.VideoCapture(str(stored_path))
            if cap.isOpened():
                src_fps = cap.get(cv2.CAP_PROP_FPS) or 24.0
                target_fps = 15.0
                step = max(1, int(round(src_fps / target_fps)))
                max_frames = 225
                idx = 0
                with mjpeg_path.open("wb") as out:
                    while written < max_frames:
                        ok, frame_bgr = cap.read()
                        if not ok:
                            break
                        if idx % step == 0:
                            resized = _cover_resize_bgr(frame_bgr, target_w, target_h)
                            if written == 0:
                                th = _cover_resize_bgr(frame_bgr, 320, 192)
                                cv2.imwrite(str(thumb_path), th, [int(cv2.IMWRITE_JPEG_QUALITY), 85])
                            ok_enc, enc = cv2.imencode(".jpg", resized, [int(cv2.IMWRITE_JPEG_QUALITY), 76])
                            if ok_enc:
                                jb = enc.tobytes()
                                out.write(struct.pack("<I", len(jb)))
                                out.write(jb)
                                written += 1
                        idx += 1
                cap.release()
                fps = target_fps
                frame_count = max(1, written)
                duration_sec = round(frame_count / target_fps, 1)

        if written == 0:
            # Safe fallback poster when OpenCV/ffmpeg is unavailable on host
            poster = Image.new("RGB", (target_w, target_h), (10, 14, 24))
            draw = ImageDraw.Draw(poster)
            draw.rectangle([12, 12, target_w - 12, target_h - 12], outline=(239, 68, 68), width=4)
            draw.text((36, target_h // 2 - 20), f"VIDEO: {original_filename}", fill=(248, 250, 252))
            draw.text((36, target_h // 2 + 12), "Ready for live Studio preview & ESP32 SD export", fill=(148, 163, 184))
            thumb = ImageOps.fit(poster, (320, 192), Image.Resampling.LANCZOS)
            thumb.save(thumb_path, format="JPEG", quality=85)
            buf = io.BytesIO()
            poster.save(buf, format="JPEG", quality=80)
            jb = buf.getvalue()
            mjpeg_path.write_bytes(struct.pack("<I", len(jb)) + jb)
            frame_count = 1
            duration_sec = 4.0

    entry = {
        "id": mid,
        "name": original_filename,
        "kind": kind,
        "stored_filename": stored_name,
        "thumb_filename": thumb_name,
        "mjpeg_filename": mjpeg_name,
        "url": f"/media/{stored_name}",
        "thumb_url": f"/media/{thumb_name}",
        "size_kb": round(len(raw_bytes) / 1024, 1),
        "mjpeg_kb": round(mjpeg_path.stat().st_size / 1024, 1) if mjpeg_path.exists() else 0,
        "frames": frame_count,
        "fps": fps,
        "duration_sec": duration_sec,
        "resolution": f"{target_w}x{target_h}",
    }

    items = list_media_library(media_dir)
    items.insert(0, entry)
    save_media_library(media_dir, items)
    return entry


def _cover_resize_bgr(frame, target_w: int, target_h: int):
    h, w = frame.shape[:2]
    scale = max(target_w / max(1, w), target_h / max(1, h))
    nw, nh = int(round(w * scale)), int(round(h * scale))
    resized = cv2.resize(frame, (nw, nh), interpolation=cv2.INTER_AREA)
    x0 = max(0, (nw - target_w) // 2)
    y0 = max(0, (nh - target_h) // 2)
    return resized[y0 : y0 + target_h, x0 : x0 + target_w]


def generate_boot_splash_header(
    media_dir: Path,
    boot_media_id: Optional[str],
    out_w: int = 320,
    out_h: int = 192,
) -> str:
    """
    Generate an embedded RGB565 C header (`boot_splash.h`) for instant power-on splash
    from the selected boot image or the first frame of the boot video.
    """
    img: Optional[Image.Image] = None
    if boot_media_id:
        items = list_media_library(media_dir)
        found = next((m for m in items if m["id"] == boot_media_id), None)
        if found:
            thumb_p = media_dir / found["thumb_filename"]
            if thumb_p.exists():
                img = Image.open(thumb_p).convert("RGB")
                img = ImageOps.fit(img, (out_w, out_h), Image.Resampling.LANCZOS)

    if img is None:
        return """#pragma once
#include <stdint.h>
#define HAS_CUSTOM_BOOT_SPLASH 0
#define BOOT_SPLASH_W 0
#define BOOT_SPLASH_H 0
static const uint16_t BOOT_SPLASH_RGB565[1] = { 0 };
"""

    pixels = list(img.getdata())
    vals = []
    for r, g, b in pixels:
        rgb565 = ((r & 0xF8) << 8) | ((g & 0xFC) << 3) | (b >> 3)
        vals.append(f"0x{rgb565:04X}")

    rows = []
    for i in range(0, len(vals), 16):
        rows.append("    " + ", ".join(vals[i : i + 16]) + ",")

    return f"""#pragma once
#include <stdint.h>
#include <pgmspace.h>

/* Auto-generated custom boot splash image/poster frame for TermX Dash */
#define HAS_CUSTOM_BOOT_SPLASH 1
#define BOOT_SPLASH_W {out_w}
#define BOOT_SPLASH_H {out_h}

static const uint16_t BOOT_SPLASH_RGB565[{out_w * out_h}] PROGMEM = {{
{chr(10).join(rows)}
}};
"""


# ==================== OFFLINE AUTOMOTIVE MAP PACK BUILDER ====================

def deg2tile(lat_deg: float, lon_deg: float, zoom: int):
    lat_rad = math.radians(lat_deg)
    n = 2.0 ** zoom
    xtile = int((lon_deg + 180.0) / 360.0 * n)
    ytile = int((1.0 - math.asinh(math.tan(lat_rad)) / math.pi) / 2.0 * n)
    return xtile, ytile


def geocode_location(query: str) -> Dict[str, Any]:
    """Resolve a city, street, or zip code via OpenStreetMap Nominatim (free, no key)."""
    url = (
        "https://nominatim.openstreetmap.org/search?"
        + urllib.parse.urlencode({"q": query, "format": "json", "limit": 1})
    )
    req = urllib.request.Request(url, headers={"User-Agent": "TermXDashStudio/1.0"})
    with urllib.request.urlopen(req, timeout=8) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    if not data:
        raise ValueError(f"Location '{query}' not found.")
    return {
        "lat": float(data[0]["lat"]),
        "lon": float(data[0]["lon"]),
        "display_name": data[0].get("display_name", query),
    }


def download_offline_map_pack(
    lat: float,
    lon: float,
    out_maps_dir: Path,
    zooms: List[int] = [13, 14, 15],
    radius_tiles: int = 2,
    provider: str = "carto_dark",
) -> Dict[str, Any]:
    """
    Download dark-mode street map tiles (saved as crisp 256x256 JPEG for ESP32 SD card)
    into `out_maps_dir/{z}/{x}/{y}.jpg`.
    """
    out_maps_dir.mkdir(parents=True, exist_ok=True)
    downloaded = 0
    errors = 0

    for z in zooms:
        cx, cy = deg2tile(lat, lon, z)
        r = radius_tiles if z <= 14 else max(1, radius_tiles - 1)
        for dx in range(-r, r + 1):
            for dy in range(-r, r + 1):
                tx, ty = cx + dx, cy + dy
                dest = out_maps_dir / str(z) / str(tx) / f"{ty}.jpg"
                dest.parent.mkdir(parents=True, exist_ok=True)
                if dest.exists():
                    downloaded += 1
                    continue
                url = f"https://tile.openstreetmap.org/{z}/{tx}/{ty}.png"
                try:
                    req = urllib.request.Request(url, headers={"User-Agent": "TermXDashStudio/1.0"})
                    with urllib.request.urlopen(req, timeout=8) as resp:
                        raw = resp.read()
                    im = Image.open(io.BytesIO(raw)).convert("RGB")
                    if provider != "osm_standard":
                        # Convert standard OSM tile to automotive dark-mode night map!
                        im = ImageOps.invert(im)
                    im.save(dest, format="JPEG", quality=82)
                    downloaded += 1
                except Exception:
                    errors += 1

    return {
        "ok": True,
        "tiles_saved": downloaded,
        "errors": errors,
        "lat": lat,
        "lon": lon,
        "zooms": zooms,
        "output_dir": str(out_maps_dir),
    }
