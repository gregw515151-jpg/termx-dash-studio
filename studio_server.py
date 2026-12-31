"""
TermX Dash Studio — Local FastAPI Backend Server
=================================================
Serves the Visual Holley Terminator X Max ESP32 Dashboard Designer,
Themes & Artwork Presets, Boot Video/Image Library, LVGL 9 / Holley CAN Firmware
Generator, ZIP Exporter, and One-Click USB Flasher.
"""

import io
import json
import os
import zipfile
from pathlib import Path
from typing import Any, Dict

from fastapi import FastAPI, HTTPException, Request, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from board_profiles import BOARD_PROFILES
from holley_channels import HOLLEY_CHANNELS
from templates import TEMPLATES, THEMES, BG_STYLES, CARD_STYLES, get_template
from firmware_generator import generate_firmware_project
from media_processor import (
    list_media_library,
    save_media_library,
    ingest_uploaded_media,
)
from flasher import (
    get_toolchain_status,
    list_serial_ports,
    install_toolchain_stream,
    build_or_flash_stream,
)

BASE_DIR = Path(__file__).resolve().parent
UI_DIR = BASE_DIR / "studio_ui"
PROJECTS_DIR = BASE_DIR / "projects"
GENERATED_DIR = BASE_DIR / "generated_firmware"
MEDIA_DIR = BASE_DIR / "media_uploads"

for d in (PROJECTS_DIR, GENERATED_DIR, MEDIA_DIR):
    d.mkdir(parents=True, exist_ok=True)

IS_CLOUD = bool(
    os.environ.get("RENDER")
    or os.environ.get("RAILWAY_ENVIRONMENT")
    or os.environ.get("FLY_APP_NAME")
    or os.environ.get("CLOUD_MODE")
)

# Ensure the custom WAGON Bomb Boot animation exists on fresh cloud containers
if not (MEDIA_DIR / "wagon_bomb_boot.gif").exists():
    try:
        from generate_wagon_bomb_boot import render_all
        render_all()
    except Exception as _exc:
        print(f"[STARTUP] Skipping auto WAGON boot generation: {_exc}")

app = FastAPI(title="TermX Dash Studio — Holley Terminator X Max ESP32 Builder")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class ProjectPayload(BaseModel):
    project: Dict[str, Any]


class FlashPayload(BaseModel):
    project: Dict[str, Any]
    com_port: str | None = None
    upload: bool = False


@app.get("/health")
def api_health():
    return {"ok": True, "cloud_mode": IS_CLOUD}


@app.get("/api/meta")
def api_meta():
    return {
        "cloud_mode": IS_CLOUD,
        "boards": list(BOARD_PROFILES.values()),
        "channels": HOLLEY_CHANNELS,
        "themes": list(THEMES.values()),
        "bg_styles": BG_STYLES,
        "card_styles": CARD_STYLES,
        "templates": [
            {
                "id": t["id"],
                "name": t["name"],
                "description": t["description"],
                "board_id": t["board_id"],
                "width": t["width"],
                "height": t["height"],
                "page_count": len(t["pages"]),
                "preview": {
                    "settings": t["settings"],
                    "page": t["pages"][0] if t["pages"] else {"id": "p0", "name": "DASH", "widgets": []},
                    "shift_light": t.get("shift_light", {}),
                },
            }
            for t in TEMPLATES.values()
        ],
        "toolchain": get_toolchain_status(),
    }


@app.get("/api/template/{template_id}")
def api_get_template(template_id: str):
    return get_template(template_id)


@app.get("/api/projects")
def api_list_projects():
    saved = []
    for p in sorted(PROJECTS_DIR.glob("*.json")):
        try:
            data = json.loads(p.read_text(encoding="utf-8"))
            saved.append({
                "filename": p.name,
                "id": data.get("id", p.stem),
                "name": data.get("name", p.stem),
                "board_id": data.get("board_id", "waveshare_s3_5"),
                "page_count": len(data.get("pages", [])),
            })
        except Exception:
            continue
    return {"projects": saved}


@app.post("/api/projects/save")
def api_save_project(payload: ProjectPayload):
    proj = payload.project
    slug = "".join(c if c.isalnum() or c in ("-", "_") else "_" for c in str(proj.get("id") or proj.get("name") or "my_dash")).strip("_") or "my_dash"
    proj["id"] = slug
    out_file = PROJECTS_DIR / f"{slug}.json"
    out_file.write_text(json.dumps(proj, indent=2), encoding="utf-8")
    return {"ok": True, "path": str(out_file), "id": slug}


@app.get("/api/projects/{slug}")
def api_load_project(slug: str):
    target = PROJECTS_DIR / f"{slug}.json"
    if not target.exists():
        raise HTTPException(status_code=404, detail="Project not found")
    return json.loads(target.read_text(encoding="utf-8"))


# ==================== BOOT VIDEO / IMAGE & ARTWORK LIBRARY ====================

@app.get("/api/media/list")
def api_media_list():
    return {"items": list_media_library(MEDIA_DIR)}


@app.post("/api/media/upload")
async def api_media_upload(
    request: Request,
    filename: str = Query("upload.mp4"),
    w: int = Query(800),
    h: int = Query(480),
):
    raw = await request.body()
    if not raw:
        raise HTTPException(status_code=400, detail="Empty file upload")
    if len(raw) > 25 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="File too large (max 25 MB)")
    try:
        item = ingest_uploaded_media(raw, filename, MEDIA_DIR, target_w=w, target_h=h)
        return {"ok": True, "item": item}
    except Exception as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@app.delete("/api/media/{media_id}")
def api_media_delete(media_id: str):
    items = list_media_library(MEDIA_DIR)
    keep = []
    for item in items:
        if item["id"] == media_id:
            for k in ("stored_filename", "thumb_filename", "mjpeg_filename"):
                p = MEDIA_DIR / item.get(k, "")
                if p.exists() and p.is_file():
                    p.unlink(missing_ok=True)
        else:
            keep.append(item)
    save_media_library(MEDIA_DIR, keep)
    return {"ok": True}


# ==================== FIRMWARE GENERATION & USB FLASHER ====================

@app.post("/api/firmware/generate")
def api_generate_firmware(payload: ProjectPayload):
    result = generate_firmware_project(payload.project, GENERATED_DIR, media_dir=MEDIA_DIR)
    return {"ok": True, **result}


@app.post("/api/firmware/download-zip")
def api_download_firmware_zip(payload: ProjectPayload):
    result = generate_firmware_project(payload.project, GENERATED_DIR, media_dir=MEDIA_DIR)
    proj_dir = Path(result["output_dir"])
    mem = io.BytesIO()
    with zipfile.ZipFile(mem, "w", zipfile.ZIP_DEFLATED) as zf:
        for file_path in proj_dir.rglob("*"):
            if file_path.is_file():
                zf.write(file_path, arcname=f"{result['project_slug']}/{file_path.relative_to(proj_dir).as_posix()}")
    mem.seek(0)
    headers = {"Content-Disposition": f'attachment; filename="{result["project_slug"]}_esp32_firmware.zip"'}
    return StreamingResponse(mem, media_type="application/zip", headers=headers)


@app.get("/api/ports")
def api_ports():
    return {"ports": list_serial_ports(), "toolchain": get_toolchain_status()}


@app.post("/api/toolchain/install")
async def api_install_toolchain():
    return StreamingResponse(install_toolchain_stream(), media_type="text/plain")


@app.post("/api/firmware/build-flash")
async def api_build_flash(payload: FlashPayload):
    result = generate_firmware_project(payload.project, GENERATED_DIR, media_dir=MEDIA_DIR)
    proj_dir = Path(result["output_dir"])

    async def stream():
        yield f"=== Generated ESP32 firmware + SD video bundle in {proj_dir} ({result['file_count']} files) ===\n"
        yield f"=== Target Board: {result['board_name']} ===\n\n"
        async for line in build_or_flash_stream(proj_dir, upload=payload.upload, com_port=payload.com_port):
            yield line

    return StreamingResponse(stream(), media_type="text/plain")


@app.get("/")
def serve_index():
    return FileResponse(UI_DIR / "index.html")


app.mount("/static", StaticFiles(directory=str(UI_DIR)), name="static")
app.mount("/media", StaticFiles(directory=str(MEDIA_DIR)), name="media")


if __name__ == "__main__":
    import uvicorn
    port = int(os.environ.get("PORT", "8765"))
    host = os.environ.get("HOST", "0.0.0.0" if (IS_CLOUD or os.environ.get("PORT")) else "127.0.0.1")
    print("\n========================================================")
    print("  TermX Dash Studio — Holley Terminator X Max ESP32")
    print(f"  Listening on: http://{host}:{port}  (cloud={IS_CLOUD})")
    print("========================================================\n")
    uvicorn.run(app, host=host, port=port, log_level="info")
