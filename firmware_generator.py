"""
TermX Dash Studio — ESP32 / LVGL 9 Firmware Code Generator
===========================================================
Generates a complete, clean, ready-to-compile PlatformIO (and Arduino IDE)
ESP32 C++ project specifically tailored to:
  - Selected ESP32 / ESP32-S3 display board (Waveshare 4.3"/5"/7" with onboard CAN,
    Sunton 5"/7", CYD 3.5", CYD 2.8")
  - Holley Terminator X Max 1 Mbps 29-bit Extended CAN Bus (Big-Endian IEEE-754 float)
  - Every visual page, widget, color, threshold, shift-light RPM, and critical safety alarm
    designed inside TermX Dash Studio
  - Built-in Holley Simulator / Demo fallback when bench-testing without a car
  - SD Card 20Hz CSV datalogger + Drag Strip timer + Peak Recall
  - Built-in Wi-Fi Hotspot Web Configurator + Over-the-Air (OTA) firmware updates
"""

import json
import re
import shutil
from pathlib import Path
from typing import Dict, Any, Optional

from board_profiles import BOARD_PROFILES
from holley_channels import HOLLEY_CHANNELS, CHANNELS_BY_ID
from media_processor import generate_boot_splash_header, list_media_library


def _hex_to_u32(hex_color: str) -> str:
    s = (hex_color or "#38BDF8").strip().lstrip("#")
    if len(s) != 6 or not all(c in "0123456789abcdefABCDEF" for c in s):
        s = "38BDF8"
    return f"0x{s.upper()}"


def _c_str(text: str) -> str:
    return json.dumps(str(text or ""))


def _slug(name: str) -> str:
    s = re.sub(r"[^a-zA-Z0-9_-]+", "_", (name or "termx_dash").strip()).strip("_")
    return s[:40] or "termx_dash"


CHANNEL_ENUM_MAP = {ch["id"]: f"CH_{ch['id'].upper()}" for ch in HOLLEY_CHANNELS}

WIDGET_TYPE_ENUM = {
    "digital": "WTYPE_DIGITAL",
    "gauge_3d_pod": "WTYPE_DIGITAL",
    "arc_gauge": "WTYPE_ARC",
    "gauge_3d_turbine": "WTYPE_ARC",
    "anim_pistons": "WTYPE_ARC",
    "anim_blower": "WTYPE_ARC",
    "anim_liquid_tank": "WTYPE_BAR",
    "logo_badge": "WTYPE_LOGO_BADGE",
    "touch_btn": "WTYPE_TOUCH_BTN",
    "analog_dial": "WTYPE_ANALOG_DIAL",
    "rd_glass_dial": "WTYPE_ANALOG_DIAL",
    "rd_center_shroud": "WTYPE_ARC",
    "rd_gold_halo": "WTYPE_ARC",
    "rd_center_hud": "WTYPE_DIGITAL",
    "rd_clean_stack": "WTYPE_DIGITAL",
    "carbon_diamond_dial": "WTYPE_ANALOG_DIAL",
    "led_bar_slim": "WTYPE_BAR",
    "euro_analog_dial": "WTYPE_ANALOG_DIAL",
    "vice_neon_dial": "WTYPE_ANALOG_DIAL",
    "vice_stars_bar": "WTYPE_SHIFT_BAR",
    "vice_vert_bar": "WTYPE_BAR",
    "vice_radar_rpm": "WTYPE_ARC",
    "silver_purple_dial": "WTYPE_ANALOG_DIAL",
    "silver_hex_pod": "WTYPE_DIGITAL",
    "supra_center_dial": "WTYPE_ANALOG_DIAL",
    "supra_dual_pod": "WTYPE_SEMI_GAUGE",
    "vfd_curve_tach": "WTYPE_SWEPT_TACH",
    "vfd_7seg_box": "WTYPE_DIGITAL",
    "vfd_vert_bar": "WTYPE_BAR",
    "neon_sign": "WTYPE_LOGO_BADGE",
    "combo_lfa_ring": "WTYPE_ARC",
    "combo_bugatti_chrono": "WTYPE_ANALOG_DIAL",
    "combo_porsche_pod": "WTYPE_ANALOG_DIAL",
    "combo_lambo_core": "WTYPE_ARC",
    "gauge_3d_chrono": "WTYPE_ANALOG_DIAL",
    "mustang_65": "WTYPE_ANALOG_DIAL",
    "mustang_fox": "WTYPE_ANALOG_DIAL",
    "mustang_cobra": "WTYPE_ANALOG_DIAL",
    "mustang_s550": "WTYPE_ANALOG_DIAL",
    "retro_aircraft": "WTYPE_ANALOG_DIAL",
    "retro_gto": "WTYPE_ANALOG_DIAL",
    "knight_kitt": "WTYPE_BAR",
    "retro_vfd_80s": "WTYPE_BAR",
    "retro_drum": "WTYPE_BAR",
    "retro_nixie": "WTYPE_DIGITAL",
    "g_meter": "WTYPE_ARC",
    "vintage_ivory": "WTYPE_ANALOG_DIAL",
    "muscle_69": "WTYPE_ANALOG_DIAL",
    "autometer_white": "WTYPE_ANALOG_DIAL",
    "vintage_pod": "WTYPE_SEMI_GAUGE",
    "gnx_square": "WTYPE_ANALOG_DIAL",
    "ribbon_sweep": "WTYPE_BAR",
    "gauge_3d_bar": "WTYPE_BAR",
    "semi_gauge": "WTYPE_SEMI_GAUGE",
    "swept_tach": "WTYPE_SWEPT_TACH",
    "bar_gauge": "WTYPE_BAR",
    "dual_compare": "WTYPE_DUAL",
    "chart": "WTYPE_CHART",
    "status_pill": "WTYPE_PILL",
    "shift_bar": "WTYPE_SHIFT_BAR",
    "drag_timer": "WTYPE_DRAG_TIMER",
    "drag_tree": "WTYPE_DRAG_TIMER",
    "black_box": "WTYPE_DIGITAL",
    "media_video": "WTYPE_MEDIA_VIDEO",
}

OP_ENUM = {
    "<": "OP_LT",
    ">": "OP_GT",
    "<=": "OP_LE",
    ">=": "OP_GE",
}


def generate_firmware_project(
    project: Dict[str, Any],
    out_root: Path,
    media_dir: Optional[Path] = None,
    offline_maps_dir: Optional[Path] = None,
) -> Dict[str, Any]:
    """Generate a full PlatformIO + Arduino-compatible ESP32 project + SD card bundle."""
    board_id = project.get("board_id", "waveshare_s3_5")
    board = BOARD_PROFILES.get(board_id, BOARD_PROFILES["waveshare_s3_5"])
    proj_slug = _slug(project.get("id") or project.get("name") or "termx_dash")
    proj_dir = out_root / proj_slug
    src_dir = proj_dir / "src"
    inc_dir = proj_dir / "include"
    sd_dir = proj_dir / "sd_card_files"
    src_dir.mkdir(parents=True, exist_ok=True)
    inc_dir.mkdir(parents=True, exist_ok=True)
    sd_dir.mkdir(parents=True, exist_ok=True)

    files_written = []

    def write(rel_path: str, content: str):
        p = proj_dir / rel_path
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(content, encoding="utf-8", newline="\n")
        files_written.append(str(p))

    boot_media_id = (project.get("settings") or {}).get("boot_media_id")
    splash_h = (
        generate_boot_splash_header(media_dir, boot_media_id, 320, 192)
        if media_dir
        else "#pragma once\n#define HAS_CUSTOM_BOOT_SPLASH 0\n"
    )

    write("platformio.ini", _gen_platformio_ini(board, project))
    write("include/lv_conf.h", _gen_lv_conf(board))
    write("src/dash_config.h", _gen_dash_config_h(project, board))
    write("src/boot_splash.h", splash_h)
    write("src/holley_can.h", _gen_holley_can_h())
    write("src/holley_can.cpp", _gen_holley_can_cpp())
    write("src/alerts_engine.h", _gen_alerts_engine_h())
    write("src/alerts_engine.cpp", _gen_alerts_engine_cpp())
    write("src/drag_logger.h", _gen_drag_logger_h())
    write("src/drag_logger.cpp", _gen_drag_logger_cpp())
    write("src/media_player.h", _gen_media_player_h())
    write("src/media_player.cpp", _gen_media_player_cpp())
    write("src/display_hal.h", _gen_display_hal_h())
    write("src/display_hal.cpp", _gen_display_hal_cpp(board))
    write("src/ui_engine.h", _gen_ui_engine_h())
    write("src/ui_engine.cpp", _gen_ui_engine_cpp())
    write("src/wifi_portal.h", _gen_wifi_portal_h())
    write("src/wifi_portal.cpp", _gen_wifi_portal_cpp())
    write("src/pro_addons.h", _gen_pro_addons_h())
    write("src/pro_addons.cpp", _gen_pro_addons_cpp())
    write("src/main.cpp", _gen_main_cpp())
    write("WIRING_GUIDE.md", _gen_wiring_guide(board, project))
    write("dash_project.json", json.dumps(project, indent=2))

    # Stage SD card videos & boot MJPEG
    if media_dir and media_dir.exists():
        vid_out = sd_dir / "videos"
        vid_out.mkdir(parents=True, exist_ok=True)
        for item in list_media_library(media_dir):
            mj = media_dir / item["mjpeg_filename"]
            if mj.exists():
                dst = vid_out / item["mjpeg_filename"]
                shutil.copy2(mj, dst)
                files_written.append(str(dst))
                if item["id"] == boot_media_id:
                    boot_dst = sd_dir / "boot.mjpeg"
                    shutil.copy2(mj, boot_dst)
                    files_written.append(str(boot_dst))

    # Stage offline map tiles for microSD card
    if offline_maps_dir and offline_maps_dir.exists():
        maps_dst = sd_dir / "maps"
        for tile in offline_maps_dir.rglob("*.jpg"):
            rel = tile.relative_to(offline_maps_dir)
            target = maps_dst / rel
            target.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(tile, target)
            files_written.append(str(target))

    return {
        "project_slug": proj_slug,
        "output_dir": str(proj_dir),
        "board_id": board_id,
        "board_name": board["name"],
        "file_count": len(files_written),
        "files": [Path(f).relative_to(proj_dir).as_posix() for f in files_written[:60]],
    }


def _gen_platformio_ini(board: dict, project: dict) -> str:
    is_s3 = board["chip"] == "esp32-s3"
    s3_flags = ""
    if is_s3:
        s3_flags = """board_build.arduino.memory_type = qio_opi
board_build.flash_mode = qio
board_build.psram_type = opi
board_upload.flash_size = 16MB
board_build.partitions = default_16MB.csv
build_flags =
    -DBOARD_HAS_PSRAM
    -DARDUINO_USB_CDC_ON_BOOT=1
    -DLV_CONF_INCLUDE_SIMPLE
    -I include
    -DTERMX_BOARD_{board_macro}=1
    -O2""".format(board_macro=board["id"].upper())
    else:
        s3_flags = """board_build.partitions = huge_app.csv
build_flags =
    -DLV_CONF_INCLUDE_SIMPLE
    -I include
    -DTERMX_BOARD_{board_macro}=1
    -O2""".format(board_macro=board["id"].upper())

    extra_libs = ""
    if is_s3:
        extra_libs = """    moononournation/GFX Library for Arduino @ ^1.4.9
    tamctec/TAMC_GT911 @ ^1.0.2
    bitbank2/JPEGDEC @ ^1.6.1"""
    else:
        extra_libs = """    lovyan03/LovyanGFX @ ^1.1.16
    bitbank2/JPEGDEC @ ^1.6.1"""

    if (project.get("settings") or {}).get("ext_shift_enabled"):
        extra_libs += "\n    adafruit/Adafruit NeoPixel @ ^1.12.3"

    return f"""; Auto-generated by TermX Dash Studio for Holley Terminator X Max
; Board: {board['name']} ({board['width']}x{board['height']})
; Build & Flash: pio run -t upload

[env:{board['id']}]
platform = espressif32 @ ^6.9.0
board = {board['pio_board']}
framework = arduino
monitor_speed = 115200
upload_speed = 921600
{s3_flags}

lib_deps =
    lvgl/lvgl @ ^9.2.2
    bblanchon/ArduinoJson @ ^7.2.0
{extra_libs}
"""


def _gen_lv_conf(board: dict) -> str:
    mem_kb = 256 if board["has_psram"] else 64
    return f"""/**
 * TermX Dash Studio — Tuned LVGL 9 Configuration
 * Target: {board['name']} ({board['width']}x{board['height']})
 */
#if 1
#ifndef LV_CONF_H
#define LV_CONF_H

#include <stdint.h>

#define LV_COLOR_DEPTH 16
#define LV_USE_STDLIB_MALLOC LV_STDLIB_BUILTIN
#define LV_MEM_SIZE ({mem_kb}U * 1024U)
#define LV_DEF_REFR_PERIOD 16

#define LV_USE_OS LV_OS_NONE
#define LV_USE_LOG 0

/* Enable crisp motorsport font sizes */
#define LV_FONT_MONTSERRAT_12 1
#define LV_FONT_MONTSERRAT_14 1
#define LV_FONT_MONTSERRAT_16 1
#define LV_FONT_MONTSERRAT_20 1
#define LV_FONT_MONTSERRAT_24 1
#define LV_FONT_MONTSERRAT_28 1
#define LV_FONT_MONTSERRAT_36 1
#define LV_FONT_MONTSERRAT_48 1
#define LV_FONT_DEFAULT &lv_font_montserrat_16

/* Widgets used by TermX Dash UI Engine */
#define LV_USE_ARC 1
#define LV_USE_BAR 1
#define LV_USE_BUTTON 1
#define LV_USE_CANVAS 1
#define LV_USE_CHART 1
#define LV_USE_IMAGE 1
#define LV_USE_LABEL 1
#define LV_USE_LINE 1
#define LV_USE_OBJ 1
#define LV_USE_SCALE 1
#define LV_USE_SLIDER 1
#define LV_USE_SWITCH 1

#define LV_USE_THEME_DEFAULT 1
#define LV_THEME_DEFAULT_DARK 1

#endif /* LV_CONF_H */
#endif
"""


def _gen_dash_config_h(project: dict, board: dict) -> str:
    settings = project.get("settings", {})
    shift = project.get("shift_light", {})
    alerts = project.get("alerts", [])
    pages = project.get("pages", [])

    # Channel enum
    enum_lines = []
    for idx, ch in enumerate(HOLLEY_CHANNELS):
        enum_lines.append(f"    {CHANNEL_ENUM_MAP[ch['id']]} = {idx},")
    enum_lines.append(f"    CH_COUNT = {len(HOLLEY_CHANNELS)}")

    # Channel metadata table
    meta_lines = []
    for ch in HOLLEY_CHANNELS:
        can_id = f"0x{ch['can_id']:08X}UL"
        derived = "true" if ch.get("derived") else "false"
        is_flag = "true" if ch.get("is_flag") else "false"
        meta_lines.append(
            f"    {{ {can_id}, {_c_str(ch['short'])}, {_c_str(ch['unit'])}, "
            f"{int(ch['decimals'])}, {float(ch['min']):.2f}f, {float(ch['max']):.2f}f, "
            f"{_hex_to_u32(ch['default_color'])}, {derived}, {is_flag} }},"
        )

    # Pages & Widgets
    page_defs = []
    widget_arrays = []
    for p_idx, page in enumerate(pages):
        w_lines = []
        for w in page.get("widgets", []):
            wtype = WIDGET_TYPE_ENUM.get(w.get("type", "digital"), "WTYPE_DIGITAL")
            ch_enum = CHANNEL_ENUM_MAP.get(w.get("channel", "rpm"), "CH_RPM")
            sec_ch = CHANNEL_ENUM_MAP.get(w.get("secondary_channel", ""), "CH_COUNT")
            ch_meta = CHANNELS_BY_ID.get(w.get("channel", "rpm"), HOLLEY_CHANNELS[0])
            wmin = float(w.get("min", ch_meta["min"]))
            wmax = float(w.get("max", ch_meta["max"]))
            redline = float(w.get("redline", shift.get("shift_rpm", 6500)))
            show_peak = "true" if w.get("show_peak") else "false"
            popup_only = "true" if w.get("popup_only") else "false"
            btn_gpio = int(w.get("btn_gpio") or 0)
            _act_map = {"relay": 0, "night_mode": 1, "sd_log": 2, "reset_peaks": 3, "holley_log": 4}
            btn_action = _act_map.get(w.get("btn_action", "relay"), 0)
            w_bg = _hex_to_u32(w.get("bg_color") or settings.get("theme_card", "#111622"))
            w_bezel = _hex_to_u32(w.get("bezel_color") or settings.get("theme_border", "#243044"))
            w_text = _hex_to_u32(w.get("text_color") or settings.get("theme_text", "#F8FAFC"))
            w_needle = _hex_to_u32(w.get("needle_color") or settings.get("theme_needle", "#EF4444"))
            w_lines.append(
                f"    {{ {wtype}, {ch_enum}, {sec_ch}, {_c_str(w.get('label', ch_meta['short']))}, "
                f"{int(w.get('x', 0))}, {int(w.get('y', 0))}, {int(w.get('w', 120))}, {int(w.get('h', 80))}, "
                f"{_hex_to_u32(w.get('color', ch_meta['default_color']))}, "
                f"{w_bg}, {w_bezel}, {w_text}, {w_needle}, "
                f"{wmin:.2f}f, {wmax:.2f}f, {redline:.2f}f, {show_peak}, {popup_only}, {btn_gpio}, {btn_action} }},"
            )
        widget_arrays.append(
            f"static const WidgetConfig PAGE_{p_idx}_WIDGETS[] = {{\n"
            + ("\n".join(w_lines) if w_lines else "    { WTYPE_DIGITAL, CH_RPM, CH_COUNT, \"RPM\", 10, 10, 140, 80, 0xEF4444, 0x111622, 0x243044, 0xF8FAFC, 0xEF4444, 0, 8000, 6500, false, false, 0, 0 },")
            + "\n};\n"
        )
        w_count = max(1, len(w_lines))
        page_defs.append(
            f"    {{ {_c_str(page.get('name', f'PAGE {p_idx+1}'))}, PAGE_{p_idx}_WIDGETS, {w_count} }},"
        )

    # Alerts
    alert_lines = []
    for a in alerts:
        ch_enum = CHANNEL_ENUM_MAP.get(a.get("channel", "oil_psi"), "CH_OIL_PSI")
        op_enum = OP_ENUM.get(a.get("op", "<"), "OP_LT")
        g_ch = CHANNEL_ENUM_MAP.get(a.get("gate_channel") or "", "CH_COUNT")
        g_op = OP_ENUM.get(a.get("gate_op") or ">", "OP_GT")
        g_val = float(a.get("gate_value") or 0.0)
        is_crit = "true" if a.get("severity") == "critical" else "false"
        en = "true" if a.get("enabled", True) else "false"
        fl = "true" if a.get("flash_screen", False) else "false"
        bz = "true" if a.get("buzzer", False) else "false"
        alert_lines.append(
            f"    {{ {_c_str(a.get('name', 'ALERT'))}, {ch_enum}, {op_enum}, {float(a.get('threshold', 0)):.2f}f, "
            f"{g_ch}, {g_op}, {g_val:.2f}f, {is_crit}, {en}, {fl}, {bz} }},"
        )

    return f"""#pragma once
/**
 * AUTO-GENERATED BY TERMX DASH STUDIO
 * Project : {project.get('name', 'TermX Dash')}
 * Board   : {board['name']} ({board['width']}x{board['height']})
 * ECU     : Holley Terminator X Max (1 Mbps 29-bit Extended CAN, Big-Endian IEEE-754)
 */

#include <stdint.h>
#include <stdbool.h>

/* ---------------- Hardware Board Configuration ---------------- */
#define SCREEN_WIDTH        {int(board['width'])}
#define SCREEN_HEIGHT       {int(board['height'])}
#define CAN_TX_PIN          {int(board['can_tx_pin'])}
#define CAN_RX_PIN          {int(board['can_rx_pin'])}
#define CAN_BAUD_RATE       {int(settings.get('can_baud', 1000000))}UL
#define HOLLEY_CAN_MASK     0xFFFFF800UL
#define BUZZER_PIN          {int(board['buzzer_pin'])}
#define SD_CS_PIN           {int(board['sd_cs_pin'])}
#define BACKLIGHT_PIN       {int(board['backlight_pin'])}
#define I2C_SDA_PIN         {int(board['i2c_sda'])}
#define I2C_SCL_PIN         {int(board['i2c_scl'])}

/* ---------------- Runtime & Wi-Fi Portal Settings ---------------- */
#define WIFI_AP_ENABLED     {"true" if settings.get("wifi_ap_enabled", True) else "false"}
#define WIFI_AP_SSID        {_c_str(settings.get("wifi_ssid", "TermX-Dash"))}
#define WIFI_AP_PASS        {_c_str(settings.get("wifi_pass", "holley1234"))}
#define DEMO_FALLBACK       {"true" if settings.get("demo_fallback", True) else "false"}
#define DEMO_TIMEOUT_MS     {int(settings.get("demo_timeout_ms", 2500))}UL
#define SD_LOG_HZ           {int(settings.get("sd_log_hz", 20))}
#define AUTO_LOG_ON_LAUNCH  {"true" if settings.get("auto_log_on_launch", True) else "false"}
#define DEFAULT_BRIGHTNESS  {int(settings.get("day_brightness", settings.get("brightness", 95)))}
#define NIGHT_BRIGHTNESS    {int(settings.get("night_brightness", 35))}
#define HEADLIGHT_DIM_PIN   {int(settings.get("headlight_gpio", 11))}
#define FUEL_TANK_GALLONS   {float(settings.get("fuel_tank_gallons", 18.0)):.1f}f
#define FUEL_SOURCE_MODE    {1 if settings.get("fuel_source") == "esp32_adc" else (2 if settings.get("fuel_source") == "ads1115_i2c" else 0)}
#define FUEL_ADC_PIN        {int(settings.get("fuel_adc_pin", 6))}
#define FUEL_PULLUP_OHMS    {float(settings.get("fuel_pullup_ohms", 100.0)):.1f}f
#define FUEL_EMPTY_OHMS     {float(settings.get("fuel_empty_ohms", 0.0)):.1f}f
#define FUEL_FULL_OHMS      {float(settings.get("fuel_full_ohms", 90.0)):.1f}f
#define FUEL_SMOOTH_SEC     {float(settings.get("fuel_smooth_sec", 5.0)):.1f}f
#define BOOT_DURATION_MS    {int(float(settings.get("boot_duration_sec", 4)) * 1000)}UL

/* ---------------- Theme Colors ---------------- */
#define THEME_BG_HEX        {_hex_to_u32(settings.get("theme_bg", "#07090D"))}
#define THEME_CARD_HEX      {_hex_to_u32(settings.get("theme_card", "#111622"))}
#define THEME_BORDER_HEX    {_hex_to_u32(settings.get("theme_border", "#1F2937"))}
#define THEME_ACCENT_HEX    {_hex_to_u32(settings.get("theme_accent", "#EF4444"))}
#define THEME_NEEDLE_HEX    {_hex_to_u32(settings.get("theme_needle", "#EF4444"))}
#define THEME_BEZEL_HEX     {_hex_to_u32(settings.get("theme_bezel", "#94A3B8"))}
#define THEME_TEXT_HEX      {_hex_to_u32(settings.get("theme_text", "#F8FAFC"))}

/* ---------------- Shift Light Configuration ---------------- */
#define SHIFT_ENABLED       {"true" if shift.get("enabled", True) else "false"}
#define SHIFT_START_RPM     {int(shift.get("start_rpm", 4800))}
#define SHIFT_MID_RPM       {int(shift.get("mid_rpm", 5800))}
#define SHIFT_POINT_RPM     {int(shift.get("shift_rpm", 6600))}
#define SHIFT_REDLINE_RPM   {int(shift.get("redline_rpm", 7000))}
#define SHIFT_LED_COUNT     {int(shift.get("led_count", 14))}

/* ---------------- Pro Hardware Add-Ons (LED Shift Bar · 10Hz GPS · Steering Buttons) ---------------- */
#define EXT_SHIFT_ENABLED   {1 if settings.get("ext_shift_enabled") else 0}
#define EXT_SHIFT_PIN       {int(settings.get("ext_shift_pin", 19))}
#define EXT_SHIFT_LEDS      {int(settings.get("ext_shift_leds", 16))}
#define EXT_SHIFT_BRIGHT    {int(settings.get("ext_shift_bright", 75))}

#define GPS_ENABLED         {1 if settings.get("gps_enabled") else 0}
#define GPS_RX_PIN          {int(settings.get("gps_rx_pin", 44))}
#define GPS_TX_PIN          {int(settings.get("gps_tx_pin", 43))}
#define GPS_USE_FOR_MPH     {1 if settings.get("gps_use_for_mph", True) else 0}

#define SW_BTN_ENABLED      {1 if settings.get("sw_btn_enabled") else 0}
#define SW_BTN_PAGE_PIN     {int(settings.get("sw_btn_page_pin", 105))}
#define SW_BTN_LOG_PIN      {int(settings.get("sw_btn_log_pin", 106))}

/* ---------------- Holley Channel Enum ---------------- */
enum HolleyChannelId : uint8_t {{
{chr(10).join(enum_lines)}
}};

struct ChannelMeta {{
    uint32_t    can_id;
    const char* short_name;
    const char* unit;
    uint8_t     decimals;
    float       min_val;
    float       max_val;
    uint32_t    default_color;
    bool        derived;
    bool        is_flag;
}};

static const ChannelMeta CHANNEL_META[CH_COUNT] = {{
{chr(10).join(meta_lines)}
}};

/* ---------------- Widget Definitions ---------------- */
enum WidgetType : uint8_t {{
    WTYPE_DIGITAL = 0,
    WTYPE_ARC,
    WTYPE_ANALOG_DIAL,
    WTYPE_SEMI_GAUGE,
    WTYPE_SWEPT_TACH,
    WTYPE_BAR,
    WTYPE_DUAL,
    WTYPE_CHART,
    WTYPE_PILL,
    WTYPE_SHIFT_BAR,
    WTYPE_DRAG_TIMER,
    WTYPE_MEDIA_VIDEO,
    WTYPE_LOGO_BADGE,
    WTYPE_TOUCH_BTN
}};

struct WidgetConfig {{
    WidgetType      type;
    HolleyChannelId channel;
    HolleyChannelId secondary_channel;
    const char*     label;
    int16_t         x;
    int16_t         y;
    int16_t         w;
    int16_t         h;
    uint32_t        color;
    uint32_t        bg_color;
    uint32_t        bezel_color;
    uint32_t        text_color;
    uint32_t        needle_color;
    float           min_val;
    float           max_val;
    float           redline;
    bool            show_peak;
    bool            popup_only;
    uint8_t         btn_gpio;
    uint8_t         btn_action; // 0=relay, 1=night_mode, 2=sd_log, 3=reset_peaks, 4=holley_log
}};

struct PageConfig {{
    const char*         name;
    const WidgetConfig* widgets;
    uint8_t             widget_count;
}};

{chr(10).join(widget_arrays)}
static const PageConfig DASH_PAGES[] = {{
{chr(10).join(page_defs)}
}};
static const uint8_t DASH_PAGE_COUNT = sizeof(DASH_PAGES) / sizeof(DASH_PAGES[0]);

/* ---------------- Safety Alert Rules ---------------- */
enum AlertOp : uint8_t {{
    OP_LT = 0,
    OP_GT,
    OP_LE,
    OP_GE
}};

struct AlertRule {{
    const char*     name;
    HolleyChannelId channel;
    AlertOp         op;
    float           threshold;
    HolleyChannelId gate_channel;
    AlertOp         gate_op;
    float           gate_value;
    bool            critical;
    bool            enabled;
    bool            flash_screen;
    bool            buzzer;
}};

static const AlertRule ALERT_RULES[] = {{
{chr(10).join(alert_lines)}
}};
static const uint8_t ALERT_RULE_COUNT = sizeof(ALERT_RULES) / sizeof(ALERT_RULES[0]);
"""


def _gen_holley_can_h() -> str:
    return """#pragma once
#include <Arduino.h>
#include "dash_config.h"

struct TelemetryState {
    float    values[CH_COUNT];
    float    peaks[CH_COUNT];
    float    leanest_boost_afr;
    float    min_hot_oil;
    float    gps_mph;
    bool     gps_fix;
    uint32_t last_rx_ms;
    uint32_t frames_per_sec;
    uint32_t total_frames;
    bool     can_online;
    bool     demo_mode;
};

class HolleyCanBus {
public:
    bool begin();
    void poll();
    void resetPeaks();
    void setForceDemo(bool force);
    const TelemetryState& state() const { return _state; }

private:
    TelemetryState _state{};
    uint32_t _fps_counter = 0;
    uint32_t _fps_window_ms = 0;
    uint32_t _demo_start_ms = 0;
    bool _twai_started = false;
    bool _force_demo = false;

    void decodeHolleyFrame(uint32_t ext_id, const uint8_t* data, uint8_t dlc);
    void updateDerivedChannels();
    void stepDemoSimulator();
    static float readBigEndianFloat(const uint8_t* b);
};

extern HolleyCanBus holleyCan;
"""


def _gen_holley_can_cpp() -> str:
    return """#include "holley_can.h"
#include "driver/twai.h"
#include <Wire.h>
#include <math.h>
#include <string.h>

HolleyCanBus holleyCan;

static float g_fuel_smooth_pct = -1.0f;
static uint32_t g_last_fuel_ms = 0;

/* Read direct voltage-divider fuel tank sender (ESP32 ADC1 pin OR ADS1115 I2C 0x48 A0) */
static bool readDirectFuelPercent(float& out_pct) {
#if FUEL_SOURCE_MODE == 0
    (void)out_pct;
    return false;
#else
    float v = -1.0f;
  #if FUEL_SOURCE_MODE == 1
    if (FUEL_ADC_PIN < 0) return false;
    uint32_t mv_sum = 0;
    for (int i = 0; i < 8; i++) mv_sum += analogReadMilliVolts(FUEL_ADC_PIN);
    v = (mv_sum / 8.0f) / 1000.0f;
  #elif FUEL_SOURCE_MODE == 2
    // Direct zero-dependency I2C single-shot read of ADS1115 @ 0x48 (AIN0, +/-4.096V PGA)
    Wire.beginTransmission(0x48);
    Wire.write(0x01); // Config register
    Wire.write(0xC3); // Single-shot, AIN0 vs GND, +/-4.096V
    Wire.write(0x83); // 128 SPS
    if (Wire.endTransmission() != 0) return false;
    delay(9);
    Wire.beginTransmission(0x48);
    Wire.write(0x00); // Conversion register
    if (Wire.endTransmission() != 0) return false;
    if (Wire.requestFrom(0x48, 2) != 2) return false;
    int16_t raw = ((int16_t)Wire.read() << 8) | Wire.read();
    if (raw < 0) raw = 0;
    v = (raw * 4.096f) / 32768.0f;
  #endif
    if (v < 0.0f || v >= 3.24f) return false; // Open wire / disconnected sender guard
    float r_sender = (FUEL_PULLUP_OHMS * v) / (3.30f - v);
    float span = FUEL_FULL_OHMS - FUEL_EMPTY_OHMS;
    if (fabsf(span) < 1.0f) return false;
    float pct = ((r_sender - FUEL_EMPTY_OHMS) / span) * 100.0f;
    if (pct < 0.0f) pct = 0.0f;
    if (pct > 100.0f) pct = 100.0f;
    out_pct = pct;
    return true;
#endif
}

float HolleyCanBus::readBigEndianFloat(const uint8_t* b) {
    uint32_t raw = ((uint32_t)b[0] << 24) |
                   ((uint32_t)b[1] << 16) |
                   ((uint32_t)b[2] << 8)  |
                   ((uint32_t)b[3]);
    float f = 0.0f;
    memcpy(&f, &raw, sizeof(float));
    return isfinite(f) ? f : 0.0f;
}

bool HolleyCanBus::begin() {
    memset(&_state, 0, sizeof(_state));
    _state.values[CH_BARO] = 101.3f;
    _state.values[CH_AFR_TARGET] = 14.2f;
    _state.values[CH_AFR1] = 14.2f;
    _state.values[CH_BATT] = 14.1f;
    _state.leanest_boost_afr = 0.0f;
    _state.min_hot_oil = 999.0f;
    _demo_start_ms = millis();
    _fps_window_ms = millis();
#if GPS_ENABLED
    Serial2.begin(9600, SERIAL_8N1, GPS_RX_PIN, GPS_TX_PIN);
    Serial.printf("[GPS] 10Hz UART GPS listening on RX=%d TX=%d\\n", GPS_RX_PIN, GPS_TX_PIN);
#endif
#if FUEL_SOURCE_MODE == 1
    if (FUEL_ADC_PIN >= 0) {
        analogReadResolution(12);
        analogSetPinAttenuation(FUEL_ADC_PIN, ADC_11db);
    }
#elif FUEL_SOURCE_MODE == 2
    Wire.begin(I2C_SDA_PIN, I2C_SCL_PIN);
#endif

    twai_general_config_t g_config = TWAI_GENERAL_CONFIG_DEFAULT(
        (gpio_num_t)CAN_TX_PIN,
        (gpio_num_t)CAN_RX_PIN,
        TWAI_MODE_LISTEN_ONLY   // Safe passive monitor on Holley CAN bus!
    );
    g_config.rx_queue_len = 64;

    twai_timing_config_t t_config = TWAI_TIMING_CONFIG_1MBITS();
    twai_filter_config_t f_config = TWAI_FILTER_CONFIG_ACCEPT_ALL();

    if (twai_driver_install(&g_config, &t_config, &f_config) == ESP_OK) {
        if (twai_start() == ESP_OK) {
            _twai_started = true;
            Serial.printf("[HOLLEY CAN] TWAI started @ 1Mbps (TX=%d RX=%d)\\n", CAN_TX_PIN, CAN_RX_PIN);
        }
    } else {
        Serial.println("[HOLLEY CAN] TWAI init failed - running Demo Simulator");
    }
    return _twai_started;
}

void HolleyCanBus::resetPeaks() {
    for (int i = 0; i < CH_COUNT; i++) {
        _state.peaks[i] = _state.values[i];
    }
    _state.leanest_boost_afr = 0.0f;
    _state.min_hot_oil = 999.0f;
}

void HolleyCanBus::setForceDemo(bool force) {
    _force_demo = force;
}

void HolleyCanBus::decodeHolleyFrame(uint32_t ext_id, const uint8_t* data, uint8_t dlc) {
    if (dlc < 4) return;
    uint32_t masked = ext_id & HOLLEY_CAN_MASK;
    float val = readBigEndianFloat(data);

    switch (masked) {
        case 0x1E005000UL: _state.values[CH_RPM]            = val; break;
        case 0x1E009000UL: _state.values[CH_INJ_PW]         = val; break;
        case 0x1E00D000UL: _state.values[CH_INJ_DUTY]       = val; break;
        case 0x1E015000UL: _state.values[CH_AFR_TARGET]     = val; break;
        case 0x1E019000UL: _state.values[CH_AFR1]           = val; break;
        case 0x1E01D000UL: _state.values[CH_AFR2]           = val; break;
        case 0x1E045000UL: _state.values[CH_FUEL_FLOW]      = val; break;
        case 0x1E055000UL: _state.values[CH_VE1]            = val; break;
        case 0x1E059000UL: _state.values[CH_TIMING]         = val; break;
        case 0x1E05D000UL: _state.values[CH_KNOCK_RET]      = val; break;
        case 0x1E071000UL: _state.values[CH_MAP_KPA]        = val; break;
        case 0x1E075000UL: _state.values[CH_TPS]            = val; break;
        case 0x1E079000UL: _state.values[CH_IAT]            = val; break;
        case 0x1E07D000UL: _state.values[CH_CLT]            = val; break;
        case 0x1E081000UL: _state.values[CH_BARO]           = (val > 50.0f ? val : 101.3f); break;
        case 0x1E085000UL: _state.values[CH_BATT]           = val; break;
        case 0x1E089000UL: _state.values[CH_OIL_PSI]        = val; break;
        case 0x1E08D000UL: _state.values[CH_FUEL_PSI]       = val; break;
        case 0x1E095000UL: _state.values[CH_RPM_LIMITER]    = val; break;
        case 0x1E0B1000UL: _state.values[CH_FAN1]           = val; break;
        case 0x1E0B5000UL: _state.values[CH_FAN2]           = val; break;
        case 0x1E0B9000UL: _state.values[CH_FUEL_PUMP2]     = val; break;
        case 0x1E0C5000UL: _state.values[CH_SENSOR_WARN]    = val; break;
        case 0x1E21D000UL: _state.values[CH_BOOST_TARGET]   = val; break;
        case 0x1E221000UL: _state.values[CH_TRANSBRAKE]     = val; break;
        case 0x1E36D000UL: _state.values[CH_GEAR]           = val; break;
        case 0x1E371000UL: _state.values[CH_VSS]            = val; break;
        case 0x1E385000UL: _state.values[CH_TRANS_TEMP]     = val; break;
        case 0x1E419000UL: _state.values[CH_LAUNCH_CTRL]    = val; break;
        case 0x1E76D000UL: _state.values[CH_STAGING1]       = val; break;
        case 0x1E77D000UL: _state.values[CH_TRACTION_PCT]   = val; break;
        case 0x1E7C9000UL: _state.values[CH_TRANS_LINE_PSI] = val; break;
        case 0x1E7CD000UL: _state.values[CH_RACE_LAUNCH]    = val; break;
        case 0x1E0A1000UL: _state.values[CH_AC_ON]          = val; break;
        case 0x1E501000UL: _state.values[CH_FUEL_LEVEL]     = val; break;
        case 0x1E505000UL: _state.values[CH_ETHANOL_PCT]    = val; break;
        case 0x1E509000UL: _state.values[CH_TURN_LEFT]      = val; break;
        case 0x1E50D000UL: _state.values[CH_TURN_RIGHT]     = val; break;
        case 0x1E511000UL: _state.values[CH_HIGH_BEAM]      = val; break;
        default: break;
    }
}

void HolleyCanBus::updateDerivedChannels() {
    static uint32_t last_trip_ms = 0;
    uint32_t now = millis();
    float dt_hr = (last_trip_ms > 0) ? ((now - last_trip_ms) / 3600000.0f) : 0.0f;
    last_trip_ms = now;

    float baro = _state.values[CH_BARO] > 60.0f ? _state.values[CH_BARO] : 101.325f;
    _state.values[CH_BOOST_PSI] = (_state.values[CH_MAP_KPA] - baro) * 0.1450377f;
    _state.values[CH_AFR_ERROR] = _state.values[CH_AFR1] - _state.values[CH_AFR_TARGET];
    _state.values[CH_TRIP_MILES] += _state.values[CH_VSS] * dt_hr;
    float gph = _state.values[CH_FUEL_FLOW] / 6.2f;
    _state.values[CH_MPG] = (_state.values[CH_VSS] > 3.0f && gph > 0.3f) ? (_state.values[CH_VSS] / gph) : 0.0f;
    _state.values[CH_FUEL_RANGE] = (_state.values[CH_FUEL_LEVEL] / 100.0f) * FUEL_TANK_GALLONS * 16.0f;

    for (int i = 0; i < CH_COUNT; i++) {
        if (_state.values[i] > _state.peaks[i]) {
            _state.peaks[i] = _state.values[i];
        }
    }
    // Black Box Safety Recall: Leanest AFR while under >= 4 PSI boost, Lowest Oil PSI while hot & running
    if (_state.values[CH_BOOST_PSI] > 4.0f && _state.values[CH_AFR1] > 8.0f && _state.values[CH_AFR1] < 20.0f) {
        if (_state.values[CH_AFR1] > _state.leanest_boost_afr) {
            _state.leanest_boost_afr = _state.values[CH_AFR1];
        }
    }
    if (_state.values[CH_RPM] > 650.0f && _state.values[CH_CLT] > 140.0f && _state.values[CH_OIL_PSI] > 0.5f) {
        if (_state.values[CH_OIL_PSI] < _state.min_hot_oil) {
            _state.min_hot_oil = _state.values[CH_OIL_PSI];
        }
    }
}

#if GPS_ENABLED
static char g_nmea_buf[128];
static uint8_t g_nmea_idx = 0;
static void pollGpsNmea(TelemetryState& st) {
    while (Serial2.available()) {
        char c = (char)Serial2.read();
        if (c == '\\n') {
            g_nmea_buf[g_nmea_idx] = 0;
            g_nmea_idx = 0;
            // Parse $GPRMC or $GNRMC: field 2 = status ('A'=fix), field 7 = speed in knots
            if (strncmp(g_nmea_buf, "$GPRMC,", 7) == 0 || strncmp(g_nmea_buf, "$GNRMC,", 7) == 0) {
                int field = 0;
                char status = 'V';
                char knots_str[16] = {0};
                const char* p = g_nmea_buf;
                while (*p) {
                    const char* comma = strchr(p, ',');
                    size_t len = comma ? (size_t)(comma - p) : strlen(p);
                    if (field == 2 && len >= 1) status = p[0];
                    if (field == 7 && len > 0 && len < sizeof(knots_str)) {
                        memcpy(knots_str, p, len);
                        knots_str[len] = 0;
                    }
                    if (!comma) break;
                    p = comma + 1;
                    field++;
                }
                st.gps_fix = (status == 'A');
                if (st.gps_fix) {
                    float mph = atof(knots_str) * 1.1507794f;
                    st.gps_mph = (mph < 1.2f) ? 0.0f : mph;
                }
            }
        } else if (c != '\\r' && g_nmea_idx < sizeof(g_nmea_buf) - 1) {
            g_nmea_buf[g_nmea_idx++] = c;
        }
    }
}
#endif

void HolleyCanBus::poll() {
    uint32_t now = millis();

    if (_twai_started && !_force_demo) {
        twai_message_t msg;
        int burst = 0;
        while (burst < 48 && twai_receive(&msg, 0) == ESP_OK) {
            burst++;
            if (msg.extd && !msg.rtr) {
                decodeHolleyFrame(msg.identifier, msg.data, msg.data_length_code);
                _state.last_rx_ms = now;
                _state.total_frames++;
                _fps_counter++;
            }
        }
    }

    if (now - _fps_window_ms >= 1000) {
        _state.frames_per_sec = _fps_counter;
        _fps_counter = 0;
        _fps_window_ms = now;
    }

    _state.can_online = (!_force_demo && _state.total_frames > 0 && (now - _state.last_rx_ms) < DEMO_TIMEOUT_MS);

    if (!_state.can_online && DEMO_FALLBACK) {
        _state.demo_mode = true;
        stepDemoSimulator();
    } else {
        _state.demo_mode = false;
    }

#if FUEL_SOURCE_MODE > 0
    // Sample direct fuel tank sender every 100ms with anti-slosh exponential smoothing
    if (now - g_last_fuel_ms >= 100) {
        float dt = (g_last_fuel_ms > 0) ? ((now - g_last_fuel_ms) / 1000.0f) : 0.1f;
        g_last_fuel_ms = now;
        float raw_pct = 0.0f;
        if (readDirectFuelPercent(raw_pct)) {
            float tau = FUEL_SMOOTH_SEC > 0.5f ? FUEL_SMOOTH_SEC : 0.5f;
            float alpha = dt / (tau + dt);
            g_fuel_smooth_pct = (g_fuel_smooth_pct < 0.0f) ? raw_pct : (g_fuel_smooth_pct + alpha * (raw_pct - g_fuel_smooth_pct));
            if (!_state.demo_mode || _state.can_online) {
                _state.values[CH_FUEL_LEVEL] = g_fuel_smooth_pct;
            }
        }
    }
#endif

#if GPS_ENABLED
    pollGpsNmea(_state);
    if (GPS_USE_FOR_MPH && _state.gps_fix && (!_state.demo_mode) && _state.values[CH_VSS] < 1.0f) {
        _state.values[CH_VSS] = _state.gps_mph;
    }
#endif

    updateDerivedChannels();
}

/* Realistic Turbo LS + 4L80E Terminator X Max bench demo cycle */
void HolleyCanBus::stepDemoSimulator() {
    float t = fmodf((millis() - _demo_start_ms) / 1000.0f, 16.0f);
    float rpm = 920.0f, boost = -8.2f, vss = 0.0f, tps = 4.0f, gear = 1.0f;
    float tb = 0.0f, two_step = 0.0f, lim = 0.0f;

    if (t < 3.0f) {
        // Idle
        rpm = 900.0f + sinf(t * 7.0f) * 35.0f;
        boost = -8.5f;
        tps = 3.0f;
    } else if (t < 5.2f) {
        // On the transbrake building boost on 2-step!
        float p = (t - 3.0f) / 2.2f;
        tb = 1.0f;
        two_step = 1.0f;
        rpm = 3800.0f + sinf(t * 55.0f) * 140.0f;
        boost = -2.0f + p * 12.5f;
        tps = 100.0f;
    } else if (t < 11.8f) {
        // WOT 1-2-3 pull!
        float run = t - 5.2f;
        if (run < 2.2f) {
            gear = 1.0f;
            rpm = 4200.0f + (run / 2.2f) * 2650.0f;
            vss = (run / 2.2f) * 56.0f;
        } else if (run < 4.5f) {
            gear = 2.0f;
            float u = (run - 2.2f) / 2.3f;
            rpm = 4900.0f + u * 2000.0f;
            vss = 56.0f + u * 48.0f;
        } else {
            gear = 3.0f;
            float u = (run - 4.5f) / 2.1f;
            rpm = 5100.0f + u * 1850.0f;
            vss = 104.0f + u * 38.0f;
        }
        boost = 16.8f + sinf(run * 6.0f) * 0.6f;
        tps = 100.0f;
        if (rpm > 6800.0f) lim = 1.0f;
    } else {
        // Decel / coast down
        float d = (t - 11.8f) / 4.2f;
        gear = 3.0f;
        rpm = 5200.0f * (1.0f - d * 0.80f);
        vss = 142.0f * (1.0f - d * 0.92f);
        boost = -10.5f;
        tps = 0.0f;
    }

    _state.values[CH_RPM]            = rpm;
    _state.values[CH_BARO]           = 101.3f;
    _state.values[CH_MAP_KPA]        = 101.3f + (boost / 0.1450377f);
    _state.values[CH_BOOST_TARGET]   = 17.0f;
    _state.values[CH_TPS]            = tps;
    _state.values[CH_VSS]            = vss;
    _state.values[CH_GEAR]           = gear;
    _state.values[CH_AFR_TARGET]     = boost > 2.0f ? 11.50f : 14.30f;
    _state.values[CH_AFR1]           = _state.values[CH_AFR_TARGET] + sinf(t * 5.0f) * 0.14f;
    _state.values[CH_AFR2]           = _state.values[CH_AFR1] + 0.06f;
    _state.values[CH_OIL_PSI]        = 28.0f + (rpm / 7000.0f) * 44.0f;
    _state.values[CH_FUEL_PSI]       = 58.0f + (boost > 0 ? boost : 0.0f);
    _state.values[CH_CLT]            = 186.0f + sinf(t * 0.4f) * 3.0f;
    _state.values[CH_IAT]            = 88.0f + (boost > 0 ? boost * 1.6f : 0.0f);
    _state.values[CH_TRANS_TEMP]     = 172.0f + (tb > 0.5f ? 8.0f : 0.0f);
    _state.values[CH_TRANS_LINE_PSI] = 95.0f + tps * 1.15f;
    _state.values[CH_BATT]           = 14.2f;
    _state.values[CH_TIMING]         = boost > 2.0f ? 15.5f : 28.0f;
    _state.values[CH_KNOCK_RET]      = 0.0f;
    _state.values[CH_INJ_DUTY]       = (rpm / 7200.0f) * (boost > 0 ? 78.0f : 12.0f);
    _state.values[CH_INJ_PW]         = 2.1f + (_state.values[CH_INJ_DUTY] / 100.0f) * 14.0f;
    _state.values[CH_VE1]            = 62.0f + (tps * 0.42f);
    _state.values[CH_TRANSBRAKE]     = tb;
    _state.values[CH_LAUNCH_CTRL]    = two_step;
    _state.values[CH_RPM_LIMITER]    = lim;
    _state.values[CH_FAN1]           = _state.values[CH_CLT] > 185.0f ? 1.0f : 0.0f;
    _state.values[CH_FUEL_PUMP2]     = boost > 4.0f ? 1.0f : 0.0f;
}
"""


def _gen_alerts_engine_h() -> str:
    return """#pragma once
#include <Arduino.h>
#include "dash_config.h"
#include "holley_can.h"

struct ActiveAlert {
    bool        active;
    bool        critical;
    bool        flash_screen;
    bool        buzzer;
    const char* name;
    float       value;
    const char* unit;
};

class AlertsEngine {
public:
    void begin();
    void update(const TelemetryState& st);
    void acknowledge();
    const ActiveAlert& topAlert() const { return _top; }

private:
    ActiveAlert _top{};
    uint32_t _ack_until_ms = 0;
    uint32_t _trigger_since[32] = {0};

    static bool checkOp(float v, AlertOp op, float target);
};

extern AlertsEngine alertsEngine;
"""


def _gen_alerts_engine_cpp() -> str:
    return """#include "alerts_engine.h"

AlertsEngine alertsEngine;

void AlertsEngine::begin() {
    if (BUZZER_PIN >= 0) {
        pinMode(BUZZER_PIN, OUTPUT);
        digitalWrite(BUZZER_PIN, LOW);
    }
}

void AlertsEngine::acknowledge() {
    _ack_until_ms = millis() + 8000;
}

bool AlertsEngine::checkOp(float v, AlertOp op, float target) {
    switch (op) {
        case OP_LT: return v < target;
        case OP_GT: return v > target;
        case OP_LE: return v <= target;
        case OP_GE: return v >= target;
        default: return false;
    }
}

void AlertsEngine::update(const TelemetryState& st) {
    uint32_t now = millis();
    ActiveAlert best{};
    best.active = false;

    for (uint8_t i = 0; i < ALERT_RULE_COUNT && i < 32; i++) {
        const AlertRule& r = ALERT_RULES[i];
        if (!r.enabled) continue;

        bool gate_ok = true;
        if (r.gate_channel < CH_COUNT) {
            gate_ok = checkOp(st.values[r.gate_channel], r.gate_op, r.gate_value);
        }

        bool tripped = gate_ok && checkOp(st.values[r.channel], r.op, r.threshold);
        if (tripped) {
            if (_trigger_since[i] == 0) _trigger_since[i] = now;
            // 350ms debounce to prevent false spikes
            if (now - _trigger_since[i] >= 350) {
                if (!best.active || (r.critical && !best.critical)) {
                    best.active = true;
                    best.critical = r.critical;
                    best.flash_screen = r.flash_screen;
                    best.buzzer = r.buzzer;
                    best.name = r.name;
                    best.value = st.values[r.channel];
                    best.unit = CHANNEL_META[r.channel].unit;
                }
            }
        } else {
            _trigger_since[i] = 0;
        }
    }

    if (now < _ack_until_ms && !best.critical) {
        best.active = false;
    }
    _top = best;

    if (BUZZER_PIN >= 0) {
        if (_top.active && _top.buzzer && now >= _ack_until_ms) {
            bool pulse = ((now / (_top.critical ? 160 : 400)) % 2) == 0;
            digitalWrite(BUZZER_PIN, pulse ? HIGH : LOW);
        } else {
            digitalWrite(BUZZER_PIN, LOW);
        }
    }
}
"""


def _gen_drag_logger_h() -> str:
    return """#pragma once
#include <Arduino.h>
#include "holley_can.h"

struct DragSlip {
    bool  armed;
    bool  running;
    float elapsed_s;
    float dist_ft;
    float t_60ft;
    float t_0_60;
    float t_60_130;
    float t_330ft;
    float t_eighth;
    float mph_eighth;
    float t_quarter;
    float mph_quarter;
    float max_mph;
};

struct LogSample {
    uint32_t ms;
    float rpm;
    float boost;
    float afr;
    float oil;
    float vss;
};

struct SlipHistoryEntry {
    float t_0_60;
    float t_60_130;
    float t_60ft;
    float t_eighth;
    float mph_eighth;
    float t_quarter;
    float mph_quarter;
};

static const uint8_t LOG_RING_SIZE = 120;
static const uint8_t SLIP_HIST_MAX = 8;

class DragAndLogger {
public:
    void begin();
    void update(const TelemetryState& st);
    void armDrag();
    void toggleLogging();
    bool isLogging() const { return _logging; }
    bool sdReady() const { return _sd_ok; }
    const DragSlip& slip() const { return _slip; }
    const char* currentLogFile() const { return _log_filename; }
    uint8_t ringCount() const { return _ring_count; }
    const LogSample& ringAt(uint8_t i) const {
        uint8_t start = (_ring_count < LOG_RING_SIZE) ? 0 : _ring_head;
        return _ring[(start + i) % LOG_RING_SIZE];
    }
    uint8_t slipHistoryCount() const { return _hist_count; }
    const SlipHistoryEntry& slipHistoryAt(uint8_t i) const { return _hist[i]; }

private:
    DragSlip _slip{};
    float _t_at_60 = 0.0f;
    uint32_t _last_step_ms = 0;
    uint32_t _last_log_ms = 0;
    uint32_t _last_ring_ms = 0;
    bool _prev_tb = false;
    bool _sd_ok = false;
    bool _logging = false;
    char _log_filename[48] = {0};
    LogSample _ring[LOG_RING_SIZE]{};
    uint8_t _ring_head = 0;
    uint8_t _ring_count = 0;
    SlipHistoryEntry _hist[SLIP_HIST_MAX]{};
    uint8_t _hist_count = 0;

    void startLogFile();
    void stopLogFile();
    void writeLogRow(const TelemetryState& st);
    void saveSlipToHistory();
};

extern DragAndLogger dragLogger;
"""


def _gen_drag_logger_cpp() -> str:
    return """#include "drag_logger.h"
#include <SD.h>
#include <SPI.h>

DragAndLogger dragLogger;
static File logFile;

void DragAndLogger::begin() {
    _slip.armed = true;
    _last_step_ms = millis();
    if (SD_CS_PIN >= 0) {
        _sd_ok = SD.begin(SD_CS_PIN);
        Serial.printf("[SD] %s (CS=%d)\\n", _sd_ok ? "Mounted" : "Not inserted", SD_CS_PIN);
    }
}

void DragAndLogger::armDrag() {
    memset(&_slip, 0, sizeof(_slip));
    _t_at_60 = 0.0f;
    _slip.armed = true;
}

void DragAndLogger::saveSlipToHistory() {
    if (_slip.t_0_60 <= 0.0f && _slip.t_eighth <= 0.0f) return;
    SlipHistoryEntry e{};
    e.t_0_60 = _slip.t_0_60;
    e.t_60_130 = _slip.t_60_130;
    e.t_60ft = _slip.t_60ft;
    e.t_eighth = _slip.t_eighth;
    e.mph_eighth = _slip.mph_eighth;
    e.t_quarter = _slip.t_quarter;
    e.mph_quarter = _slip.mph_quarter;
    if (_hist_count < SLIP_HIST_MAX) {
        _hist[_hist_count++] = e;
    } else {
        memmove(&_hist[0], &_hist[1], sizeof(SlipHistoryEntry) * (SLIP_HIST_MAX - 1));
        _hist[SLIP_HIST_MAX - 1] = e;
    }
    if (_sd_ok) {
        bool exists = SD.exists("/slips.csv");
        File sf = SD.open("/slips.csv", FILE_APPEND);
        if (sf) {
            if (!exists) sf.println("ms,0_60,60_130,60ft,eighth_et,eighth_mph,quarter_et,quarter_mph");
            sf.printf("%lu,%.2f,%.2f,%.2f,%.2f,%.1f,%.2f,%.1f\\n",
                (unsigned long)millis(), e.t_0_60, e.t_60_130, e.t_60ft,
                e.t_eighth, e.mph_eighth, e.t_quarter, e.mph_quarter);
            sf.close();
        }
    }
}

void DragAndLogger::toggleLogging() {
    if (_logging) stopLogFile();
    else startLogFile();
}

void DragAndLogger::startLogFile() {
    if (!_sd_ok || _logging) return;
    snprintf(_log_filename, sizeof(_log_filename), "/termx_%lu.csv", (unsigned long)(millis() / 1000));
    logFile = SD.open(_log_filename, FILE_WRITE);
    if (logFile) {
        logFile.println("ms,rpm,boost_psi,afr1,afr_tgt,oil_psi,fuel_psi,clt,iat,trans_f,timing,knock,tps,vss,gear,batt");
        _logging = true;
        Serial.printf("[SD] Logging started -> %s\\n", _log_filename);
    }
}

void DragAndLogger::stopLogFile() {
    if (!_logging) return;
    if (logFile) {
        logFile.flush();
        logFile.close();
    }
    _logging = false;
    Serial.println("[SD] Logging stopped");
}

void DragAndLogger::writeLogRow(const TelemetryState& st) {
    if (!_logging || !logFile) return;
    logFile.printf(
        "%lu,%.0f,%.2f,%.2f,%.2f,%.1f,%.1f,%.1f,%.1f,%.1f,%.1f,%.1f,%.1f,%.1f,%.0f,%.2f\\n",
        (unsigned long)millis(),
        st.values[CH_RPM], st.values[CH_BOOST_PSI], st.values[CH_AFR1], st.values[CH_AFR_TARGET],
        st.values[CH_OIL_PSI], st.values[CH_FUEL_PSI], st.values[CH_CLT], st.values[CH_IAT],
        st.values[CH_TRANS_TEMP], st.values[CH_TIMING], st.values[CH_KNOCK_RET],
        st.values[CH_TPS], st.values[CH_VSS], st.values[CH_GEAR], st.values[CH_BATT]
    );
}

void DragAndLogger::update(const TelemetryState& st) {
    uint32_t now = millis();
    float dt = (now - _last_step_ms) / 1000.0f;
    _last_step_ms = now;
    if (dt <= 0.0f || dt > 0.5f) dt = 0.02f;

    bool tb_now = st.values[CH_TRANSBRAKE] > 0.5f;
    float mph = st.values[CH_VSS];

    // Auto-arm when sitting stopped or on transbrake
    if (tb_now && mph < 2.0f) {
        armDrag();
    }

    // Launch detected: transbrake released OR speed crosses 2 mph while armed
    bool launched = (_prev_tb && !tb_now) || (_slip.armed && !_slip.running && mph > 2.5f && st.values[CH_TPS] > 40.0f);
    if (launched) {
        armDrag();
        _slip.armed = false;
        _slip.running = true;
        if (AUTO_LOG_ON_LAUNCH && _sd_ok && !_logging) startLogFile();
    }
    _prev_tb = tb_now;

    if (_slip.running) {
        _slip.elapsed_s += dt;
        float fps = mph * 1.4666667f;
        _slip.dist_ft += fps * dt;
        if (mph > _slip.max_mph) _slip.max_mph = mph;

        if (_slip.t_60ft == 0.0f && _slip.dist_ft >= 60.0f)    _slip.t_60ft = _slip.elapsed_s;
        if (_slip.t_0_60 == 0.0f && mph >= 60.0f) {
            _slip.t_0_60 = _slip.elapsed_s;
            _t_at_60 = _slip.elapsed_s;
        }
        if (_slip.t_60_130 == 0.0f && _t_at_60 > 0.0f && mph >= 130.0f) {
            _slip.t_60_130 = _slip.elapsed_s - _t_at_60;
        }
        if (_slip.t_330ft == 0.0f && _slip.dist_ft >= 330.0f)  _slip.t_330ft = _slip.elapsed_s;
        if (_slip.t_eighth == 0.0f && _slip.dist_ft >= 660.0f) {
            _slip.t_eighth = _slip.elapsed_s;
            _slip.mph_eighth = mph;
        }
        if (_slip.t_quarter == 0.0f && _slip.dist_ft >= 1320.0f) {
            _slip.t_quarter = _slip.elapsed_s;
            _slip.mph_quarter = mph;
            _slip.running = false;
            saveSlipToHistory();
        }
        if (_slip.elapsed_s > 25.0f || (mph < 5.0f && _slip.elapsed_s > 3.0f)) {
            _slip.running = false;
            saveSlipToHistory();
        }
    }

    // 4Hz live ring buffer (last 30 sec) for Phone Datalog Graph Viewer at 192.168.4.1
    if (now - _last_ring_ms >= 250) {
        _last_ring_ms = now;
        LogSample& s = _ring[_ring_head];
        s.ms = now;
        s.rpm = st.values[CH_RPM];
        s.boost = st.values[CH_BOOST_PSI];
        s.afr = st.values[CH_AFR1];
        s.oil = st.values[CH_OIL_PSI];
        s.vss = st.values[CH_VSS];
        _ring_head = (_ring_head + 1) % LOG_RING_SIZE;
        if (_ring_count < LOG_RING_SIZE) _ring_count++;
    }

    uint32_t log_period = 1000 / (SD_LOG_HZ > 0 ? SD_LOG_HZ : 20);
    if (_logging && (now - _last_log_ms >= log_period)) {
        _last_log_ms = now;
        writeLogRow(st);
    }
}
"""


def _gen_display_hal_h() -> str:
    return """#pragma once
#include <lvgl.h>

bool displayHalBegin();
void displayHalSetBrightness(uint8_t pct);
"""


def _gen_display_hal_cpp(board: dict) -> str:
    is_s3 = board["chip"] == "esp32-s3"
    if is_s3:
        return """#include "display_hal.h"
#include "dash_config.h"
#include <Arduino.h>
#include <Arduino_GFX_Library.h>
#include <TAMC_GT911.h>

/* Waveshare / Sunton ESP32-S3 800x480 RGB Parallel Display HAL */
static Arduino_ESP32RGBPanel *rgbpanel = new Arduino_ESP32RGBPanel(
    5 /* DE */, 3 /* VSYNC */, 46 /* HSYNC */, 7 /* PCLK */,
    1 /* R0 */, 2 /* R1 */, 42 /* R2 */, 41 /* R3 */, 40 /* R4 */,
    39 /* G0 */, 0 /* G1 */, 45 /* G2 */, 48 /* G3 */, 47 /* G4 */, 21 /* G5 */,
    14 /* B0 */, 38 /* B1 */, 18 /* B2 */, 17 /* B3 */, 10 /* B4 */,
    0, 8, 4, 8, 0, 8, 4, 8, 1, 16000000
);
static Arduino_RGB_Display *gfx = new Arduino_RGB_Display(SCREEN_WIDTH, SCREEN_HEIGHT, rgbpanel, 0, true);
static TAMC_GT911 ts(I2C_SDA_PIN, I2C_SCL_PIN, -1, -1, SCREEN_WIDTH, SCREEN_HEIGHT);

static lv_color_t *buf1 = nullptr;

static void my_disp_flush(lv_display_t *disp, const lv_area_t *area, uint8_t *px_map) {
    uint32_t w = lv_area_get_width(area);
    uint32_t h = lv_area_get_height(area);
    gfx->draw16bitRGBBitmap(area->x1, area->y1, (uint16_t *)px_map, w, h);
    lv_display_flush_ready(disp);
}

static void my_touch_read(lv_indev_t *indev, lv_indev_data_t *data) {
    ts.read();
    if (ts.isTouched) {
        data->state = LV_INDEV_STATE_PRESSED;
        data->point.x = ts.points[0].x;
        data->point.y = ts.points[0].y;
    } else {
        data->state = LV_INDEV_STATE_RELEASED;
    }
}

bool displayHalBegin() {
    gfx->begin();
    gfx->fillScreen(0x0000);
    ts.begin();
    ts.setRotation(ROTATION_NORMAL);

    lv_init();
    lv_display_t *disp = lv_display_create(SCREEN_WIDTH, SCREEN_HEIGHT);
    size_t buf_bytes = SCREEN_WIDTH * 60 * sizeof(lv_color_t);
    buf1 = (lv_color_t *)heap_caps_malloc(buf_bytes, MALLOC_CAP_SPIRAM | MALLOC_CAP_8BIT);
    if (!buf1) buf1 = (lv_color_t *)malloc(buf_bytes);
    lv_display_set_buffers(disp, buf1, nullptr, buf_bytes, LV_DISPLAY_RENDER_MODE_PARTIAL);
    lv_display_set_flush_cb(disp, my_disp_flush);

    lv_indev_t *indev = lv_indev_create();
    lv_indev_set_type(indev, LV_INDEV_TYPE_POINTER);
    lv_indev_set_read_cb(indev, my_touch_read);

    displayHalSetBrightness(DEFAULT_BRIGHTNESS);
    return true;
}

void displayHalSetBrightness(uint8_t pct) {
    if (BACKLIGHT_PIN >= 0) {
        pinMode(BACKLIGHT_PIN, OUTPUT);
        analogWrite(BACKLIGHT_PIN, map(pct, 0, 100, 15, 255));
    }
}
"""
    else:
        return """#include "display_hal.h"
#include "dash_config.h"
#include <Arduino.h>
#include <LovyanGFX.hpp>

/* ESP32 Cheap Yellow Display (CYD 2.8" ILI9341 / 3.5" ST7796) LovyanGFX HAL */
class LGFX_CYD : public lgfx::LGFX_Device {
    lgfx::Panel_ILI9341 _panel;
    lgfx::Bus_SPI       _bus;
    lgfx::Touch_XPT2046 _touch;
public:
    LGFX_CYD() {
        auto b = _bus.config();
        b.spi_host = HSPI_HOST;
        b.freq_write = 55000000;
        b.pin_sclk = 14; b.pin_mosi = 13; b.pin_miso = 12; b.pin_dc = 2;
        _bus.config(b);
        _panel.setBus(&_bus);

        auto p = _panel.config();
        p.pin_cs = 15; p.pin_rst = -1;
        p.panel_width = 240; p.panel_height = 320;
        _panel.config(p);

        auto t = _touch.config();
        t.spi_host = VSPI_HOST;
        t.pin_sclk = 25; t.pin_mosi = 32; t.pin_miso = 39; t.pin_cs = 33;
        t.x_min = 300; t.x_max = 3900; t.y_min = 200; t.y_max = 3700;
        _touch.config(t);
        _panel.setTouch(&_touch);
        setPanel(&_panel);
    }
};

static LGFX_CYD tft;
static lv_color_t buf1[SCREEN_WIDTH * 24];

static void my_disp_flush(lv_display_t *disp, const lv_area_t *area, uint8_t *px_map) {
    uint32_t w = lv_area_get_width(area);
    uint32_t h = lv_area_get_height(area);
    tft.startWrite();
    tft.setAddrWindow(area->x1, area->y1, w, h);
    tft.writePixels((lgfx::rgb565_t *)px_map, w * h);
    tft.endWrite();
    lv_display_flush_ready(disp);
}

static void my_touch_read(lv_indev_t *indev, lv_indev_data_t *data) {
    uint16_t tx = 0, ty = 0;
    if (tft.getTouch(&tx, &ty)) {
        data->state = LV_INDEV_STATE_PRESSED;
        data->point.x = tx;
        data->point.y = ty;
    } else {
        data->state = LV_INDEV_STATE_RELEASED;
    }
}

bool displayHalBegin() {
    tft.init();
    tft.setRotation(1);
    tft.fillScreen(0x0000);

    lv_init();
    lv_display_t *disp = lv_display_create(SCREEN_WIDTH, SCREEN_HEIGHT);
    lv_display_set_buffers(disp, buf1, nullptr, sizeof(buf1), LV_DISPLAY_RENDER_MODE_PARTIAL);
    lv_display_set_flush_cb(disp, my_disp_flush);

    lv_indev_t *indev = lv_indev_create();
    lv_indev_set_type(indev, LV_INDEV_TYPE_POINTER);
    lv_indev_set_read_cb(indev, my_touch_read);

    displayHalSetBrightness(DEFAULT_BRIGHTNESS);
    return true;
}

void displayHalSetBrightness(uint8_t pct) {
    if (BACKLIGHT_PIN >= 0) {
        pinMode(BACKLIGHT_PIN, OUTPUT);
        analogWrite(BACKLIGHT_PIN, map(pct, 0, 100, 20, 255));
    }
}
"""


def _gen_ui_engine_h() -> str:
    return """#pragma once
#include <lvgl.h>
#include "dash_config.h"
#include "holley_can.h"
#include "alerts_engine.h"
#include "drag_logger.h"

class DashUiEngine {
public:
    void begin();
    void render(const TelemetryState& st, const ActiveAlert& alert, const DragSlip& slip);
    void nextPage();
    void prevPage();
    void setPage(uint8_t idx);
    void requestPage(uint8_t idx) { _pending_page = (int8_t)(idx % DASH_PAGE_COUNT); }
    uint8_t currentPage() const { return _page_idx; }
    uint8_t pageCount() const { return DASH_PAGE_COUNT; }
    bool isNightMode() const;
    void setNightMode(bool on);

private:
    struct RuntimeWidget {
        const WidgetConfig* cfg;
        lv_obj_t* root;
        lv_obj_t* val_lbl;
        lv_obj_t* sub_lbl;
        lv_obj_t* meter;      // arc, bar, or chart
        lv_chart_series_t* series;
        lv_obj_t* leds[20];
        uint8_t led_count;
    };

    uint8_t _page_idx = 0;
    volatile int8_t _pending_page = -1;
    uint8_t _widget_count = 0;
    RuntimeWidget _widgets[28];

    lv_obj_t* _screen = nullptr;
    lv_obj_t* _page_container = nullptr;
    lv_obj_t* _footer = nullptr;
    lv_obj_t* _status_lbl = nullptr;
    lv_obj_t* _rec_btn_lbl = nullptr;
    lv_obj_t* _alert_banner = nullptr;
    lv_obj_t* _alert_lbl = nullptr;
    uint32_t _last_chart_ms = 0;

    void buildPage(uint8_t idx);
    void buildFooter();
    void buildAlertBanner();
    static void formatVal(char* out, size_t n, HolleyChannelId ch, float v);
};

extern DashUiEngine dashUi;
"""


def _gen_ui_engine_cpp() -> str:
    return """#include "ui_engine.h"
#include <Wire.h>
#include <stdio.h>

DashUiEngine dashUi;

static bool g_night_mode = false;
static bool g_relay_state[49] = {false};
static uint8_t g_pcf8574_out = 0xFF; // Active-high / open-drain PCF8574 @ 0x20 (btn_gpio 100..107 = P0..P7)

static bool toggleOutputPin(uint8_t pin) {
    if (pin >= 100 && pin <= 107) {
        uint8_t bit = pin - 100;
        g_pcf8574_out ^= (1u << bit);
        Wire.beginTransmission(0x20);
        Wire.write(g_pcf8574_out);
        Wire.endTransmission();
        return ((g_pcf8574_out & (1u << bit)) == 0);
    } else if (pin > 0 && pin < 49) {
        pinMode(pin, OUTPUT);
        g_relay_state[pin] = !g_relay_state[pin];
        digitalWrite(pin, g_relay_state[pin] ? HIGH : LOW);
        return g_relay_state[pin];
    }
    return false;
}

static void on_touch_relay_btn(lv_event_t* e) {
    const WidgetConfig* cfg = (const WidgetConfig*)lv_event_get_user_data(e);
    if (!cfg) return;
    lv_obj_t* btn = (lv_obj_t*)lv_event_get_target(e);
    if (cfg->btn_action == 1 || (cfg->btn_action == 0 && cfg->btn_gpio == 0)) {
        g_night_mode = !g_night_mode;
        extern void displayHalSetBrightness(uint8_t pct);
        displayHalSetBrightness(g_night_mode ? NIGHT_BRIGHTNESS : DEFAULT_BRIGHTNESS);
        lv_obj_set_style_bg_color(btn, lv_color_hex(g_night_mode ? cfg->color : 0x1E2636), 0);
    } else if (cfg->btn_action == 2) {
        dragLogger.toggleLogging();
        lv_obj_set_style_bg_color(btn, lv_color_hex(dragLogger.isLogging() ? 0xDC2626 : 0x1E2636), 0);
    } else if (cfg->btn_action == 3) {
        holleyCan.resetPeaks();
        dragLogger.armDrag();
    } else if (cfg->btn_action == 4) {
        // Trigger REAL Holley Terminator X Max internal datalog (grounds spare Holley Input via relay/PCF8574) + Dash SD log!
        bool on = (cfg->btn_gpio > 0) ? toggleOutputPin(cfg->btn_gpio) : !dragLogger.isLogging();
        dragLogger.toggleLogging();
        lv_obj_set_style_bg_color(btn, lv_color_hex(on ? 0xDC2626 : 0x1E2636), 0);
    } else {
        bool on = toggleOutputPin(cfg->btn_gpio);
        lv_obj_set_style_bg_color(btn, lv_color_hex(on ? cfg->color : 0x1E2636), 0);
    }
}

static void on_prev_page(lv_event_t* e) { dashUi.prevPage(); }
static void on_next_page(lv_event_t* e) { dashUi.nextPage(); }
static void on_toggle_rec(lv_event_t* e) { dragLogger.toggleLogging(); }
static void on_reset_peaks(lv_event_t* e) { holleyCan.resetPeaks(); dragLogger.armDrag(); }
static void on_ack_alert(lv_event_t* e) { alertsEngine.acknowledge(); }

void DashUiEngine::formatVal(char* out, size_t n, HolleyChannelId ch, float v) {
    if (ch == CH_GEAR) {
        int g = (int)(v + 0.5f);
        if (g <= 0) snprintf(out, n, "N");
        else snprintf(out, n, "%d", g);
        return;
    }
    uint8_t dec = CHANNEL_META[ch].decimals;
    if (dec == 0) snprintf(out, n, "%.0f", v);
    else if (dec == 1) snprintf(out, n, "%.1f", v);
    else snprintf(out, n, "%.2f", v);
}

void DashUiEngine::begin() {
    _screen = lv_screen_active();
    lv_obj_set_style_bg_color(_screen, lv_color_hex(THEME_BG_HEX), 0);
    lv_obj_set_style_bg_opa(_screen, LV_OPA_COVER, 0);
    lv_obj_remove_flag(_screen, LV_OBJ_FLAG_SCROLLABLE);

    _page_container = lv_obj_create(_screen);
    lv_obj_set_pos(_page_container, 0, 0);
    lv_obj_set_size(_page_container, SCREEN_WIDTH, SCREEN_HEIGHT - 36);
    lv_obj_set_style_bg_opa(_page_container, LV_OPA_TRANSP, 0);
    lv_obj_set_style_border_width(_page_container, 0, 0);
    lv_obj_set_style_pad_all(_page_container, 0, 0);
    lv_obj_remove_flag(_page_container, LV_OBJ_FLAG_SCROLLABLE);

    buildFooter();
    buildAlertBanner();
    buildPage(0);
}

void DashUiEngine::buildFooter() {
    _footer = lv_obj_create(_screen);
    lv_obj_set_pos(_footer, 0, SCREEN_HEIGHT - 36);
    lv_obj_set_size(_footer, SCREEN_WIDTH, 36);
    lv_obj_set_style_bg_color(_footer, lv_color_hex(0x0B101A), 0);
    lv_obj_set_style_border_width(_footer, 1, 0);
    lv_obj_set_style_border_side(_footer, LV_BORDER_SIDE_TOP, 0);
    lv_obj_set_style_border_color(_footer, lv_color_hex(THEME_BORDER_HEX), 0);
    lv_obj_set_style_radius(_footer, 0, 0);
    lv_obj_set_style_pad_all(_footer, 4, 0);
    lv_obj_remove_flag(_footer, LV_OBJ_FLAG_SCROLLABLE);

    auto makeBtn = [&](const char* txt, int x, int w, uint32_t bg, lv_event_cb_t cb) {
        lv_obj_t* b = lv_button_create(_footer);
        lv_obj_set_pos(b, x, 0);
        lv_obj_set_size(b, w, 26);
        lv_obj_set_style_bg_color(b, lv_color_hex(bg), 0);
        lv_obj_set_style_radius(b, 5, 0);
        lv_obj_add_event_cb(b, cb, LV_EVENT_CLICKED, nullptr);
        lv_obj_t* l = lv_label_create(b);
        lv_label_set_text(l, txt);
        lv_obj_set_style_text_font(l, &lv_font_montserrat_12, 0);
        lv_obj_center(l);
        return l;
    };

    makeBtn("< PAGE", 6, 66, 0x1E293B, on_prev_page);
    makeBtn("PAGE >", 78, 66, 0x1E293B, on_next_page);
    _rec_btn_lbl = makeBtn("LOG", SCREEN_WIDTH - 150, 68, 0x7F1D1D, on_toggle_rec);
    makeBtn("PEAK", SCREEN_WIDTH - 76, 68, 0x1E293B, on_reset_peaks);

    _status_lbl = lv_label_create(_footer);
    lv_obj_set_style_text_font(_status_lbl, &lv_font_montserrat_12, 0);
    lv_obj_set_style_text_color(_status_lbl, lv_color_hex(0x94A3B8), 0);
    lv_label_set_text(_status_lbl, "HOLLEY CAN | DEMO");
    lv_obj_align(_status_lbl, LV_ALIGN_CENTER, 0, 0);
}

void DashUiEngine::buildAlertBanner() {
    _alert_banner = lv_obj_create(_screen);
    lv_obj_set_pos(_alert_banner, 20, 12);
    lv_obj_set_size(_alert_banner, SCREEN_WIDTH - 40, 56);
    lv_obj_set_style_bg_color(_alert_banner, lv_color_hex(0xDC2626), 0);
    lv_obj_set_style_border_color(_alert_banner, lv_color_hex(0xFEF08A), 0);
    lv_obj_set_style_border_width(_alert_banner, 3, 0);
    lv_obj_set_style_radius(_alert_banner, 10, 0);
    lv_obj_add_flag(_alert_banner, LV_OBJ_FLAG_HIDDEN);
    lv_obj_add_event_cb(_alert_banner, on_ack_alert, LV_EVENT_CLICKED, nullptr);

    _alert_lbl = lv_label_create(_alert_banner);
    lv_obj_set_style_text_color(_alert_lbl, lv_color_hex(0xFFFFFF), 0);
    lv_obj_set_style_text_font(_alert_lbl, &lv_font_montserrat_24, 0);
    lv_obj_center(_alert_lbl);
}

void DashUiEngine::nextPage() { setPage((_page_idx + 1) % DASH_PAGE_COUNT); }
void DashUiEngine::prevPage() { setPage((_page_idx + DASH_PAGE_COUNT - 1) % DASH_PAGE_COUNT); }
void DashUiEngine::setPage(uint8_t idx) {
    _page_idx = idx % DASH_PAGE_COUNT;
    buildPage(_page_idx);
}
bool DashUiEngine::isNightMode() const { return g_night_mode; }
void DashUiEngine::setNightMode(bool on) {
    g_night_mode = on;
    extern void displayHalSetBrightness(uint8_t pct);
    displayHalSetBrightness(g_night_mode ? NIGHT_BRIGHTNESS : DEFAULT_BRIGHTNESS);
}

void DashUiEngine::buildPage(uint8_t idx) {
    lv_obj_clean(_page_container);
    _widget_count = 0;

    const PageConfig& page = DASH_PAGES[idx];
    for (uint8_t i = 0; i < page.widget_count && _widget_count < 28; i++) {
        const WidgetConfig& cfg = page.widgets[i];
        RuntimeWidget& rw = _widgets[_widget_count++];
        memset(&rw, 0, sizeof(rw));
        rw.cfg = &cfg;

        lv_obj_t* card = lv_obj_create(_page_container);
        lv_obj_set_pos(card, cfg.x, cfg.y);
        lv_obj_set_size(card, cfg.w, cfg.h);
        lv_obj_set_style_bg_color(card, lv_color_hex(cfg.bg_color), 0);
        lv_obj_set_style_border_color(card, lv_color_hex(cfg.bezel_color), 0);
        lv_obj_set_style_border_width(card, 1, 0);
        lv_obj_set_style_radius(card, 10, 0);
        lv_obj_set_style_pad_all(card, 6, 0);
        lv_obj_remove_flag(card, LV_OBJ_FLAG_SCROLLABLE);
        rw.root = card;

        if (cfg.type == WTYPE_SHIFT_BAR) {
            rw.led_count = SHIFT_LED_COUNT > 20 ? 20 : SHIFT_LED_COUNT;
            int gap = 4;
            int led_w = (cfg.w - 14 - gap * (rw.led_count - 1)) / rw.led_count;
            if (led_w < 6) led_w = 6;
            for (uint8_t l = 0; l < rw.led_count; l++) {
                lv_obj_t* led = lv_obj_create(card);
                lv_obj_set_pos(led, 2 + l * (led_w + gap), 2);
                lv_obj_set_size(led, led_w, cfg.h - 16);
                lv_obj_set_style_bg_color(led, lv_color_hex(0x1E293B), 0);
                lv_obj_set_style_border_width(led, 0, 0);
                lv_obj_set_style_radius(led, 4, 0);
                rw.leds[l] = led;
            }
        } else if (cfg.type == WTYPE_ARC || cfg.type == WTYPE_ANALOG_DIAL || cfg.type == WTYPE_SEMI_GAUGE) {
            int sz = (cfg.w < cfg.h ? cfg.w : cfg.h) - 14;
            if (cfg.type == WTYPE_ANALOG_DIAL) {
                lv_obj_set_style_radius(card, LV_RADIUS_CIRCLE, 0);
                lv_obj_set_style_border_width(card, 4, 0);
                lv_obj_set_style_border_color(card, lv_color_hex(cfg.bezel_color), 0);
            }
            lv_obj_t* arc = lv_arc_create(card);
            lv_obj_set_size(arc, sz, sz);
            lv_obj_center(arc);
            lv_arc_set_rotation(arc, cfg.type == WTYPE_SEMI_GAUGE ? 180 : 135);
            lv_arc_set_bg_angles(arc, 0, cfg.type == WTYPE_SEMI_GAUGE ? 180 : 270);
            lv_arc_set_range(arc, (int32_t)(cfg.min_val * 10), (int32_t)(cfg.max_val * 10));
            lv_obj_remove_style(arc, nullptr, LV_PART_KNOB);
            lv_obj_remove_flag(arc, LV_OBJ_FLAG_CLICKABLE);
            lv_obj_set_style_arc_width(arc, 14, LV_PART_MAIN);
            lv_obj_set_style_arc_width(arc, 14, LV_PART_INDICATOR);
            lv_obj_set_style_arc_color(arc, lv_color_hex(0x1E293B), LV_PART_MAIN);
            lv_obj_set_style_arc_color(arc, lv_color_hex(cfg.type == WTYPE_ANALOG_DIAL ? cfg.needle_color : cfg.color), LV_PART_INDICATOR);
            rw.meter = arc;

            rw.val_lbl = lv_label_create(card);
            lv_obj_set_style_text_font(rw.val_lbl, cfg.w >= 200 ? &lv_font_montserrat_36 : &lv_font_montserrat_24, 0);
            lv_obj_set_style_text_color(rw.val_lbl, lv_color_hex(cfg.text_color), 0);
            lv_obj_align(rw.val_lbl, LV_ALIGN_CENTER, 0, -4);

            lv_obj_t* lbl = lv_label_create(card);
            lv_label_set_text(lbl, cfg.label);
            lv_obj_set_style_text_font(lbl, &lv_font_montserrat_14, 0);
            lv_obj_set_style_text_color(lbl, lv_color_hex(cfg.color), 0);
            lv_obj_align(lbl, LV_ALIGN_BOTTOM_MID, 0, -4);
        } else if (cfg.type == WTYPE_BAR || cfg.type == WTYPE_SWEPT_TACH) {
            lv_obj_t* lbl = lv_label_create(card);
            lv_label_set_text(lbl, cfg.label);
            lv_obj_set_style_text_font(lbl, &lv_font_montserrat_12, 0);
            lv_obj_set_style_text_color(lbl, lv_color_hex(0x94A3B8), 0);
            lv_obj_align(lbl, LV_ALIGN_TOP_LEFT, 2, 0);

            rw.val_lbl = lv_label_create(card);
            lv_obj_set_style_text_font(rw.val_lbl, &lv_font_montserrat_20, 0);
            lv_obj_set_style_text_color(rw.val_lbl, lv_color_hex(0xF8FAFC), 0);
            lv_obj_align(rw.val_lbl, LV_ALIGN_TOP_RIGHT, -2, -2);

            lv_obj_t* bar = lv_bar_create(card);
            lv_obj_set_size(bar, cfg.w - 16, cfg.h - 36);
            lv_obj_align(bar, LV_ALIGN_BOTTOM_MID, 0, -2);
            lv_bar_set_range(bar, (int32_t)(cfg.min_val * 10), (int32_t)(cfg.max_val * 10));
            lv_obj_set_style_bg_color(bar, lv_color_hex(0x1E293B), LV_PART_MAIN);
            lv_obj_set_style_bg_color(bar, lv_color_hex(cfg.color), LV_PART_INDICATOR);
            rw.meter = bar;
        } else if (cfg.type == WTYPE_CHART) {
            lv_obj_t* lbl = lv_label_create(card);
            lv_label_set_text(lbl, cfg.label);
            lv_obj_set_style_text_font(lbl, &lv_font_montserrat_12, 0);
            lv_obj_set_style_text_color(lbl, lv_color_hex(cfg.color), 0);
            lv_obj_align(lbl, LV_ALIGN_TOP_LEFT, 2, 0);

            rw.val_lbl = lv_label_create(card);
            lv_obj_set_style_text_font(rw.val_lbl, &lv_font_montserrat_16, 0);
            lv_obj_set_style_text_color(rw.val_lbl, lv_color_hex(0xF8FAFC), 0);
            lv_obj_align(rw.val_lbl, LV_ALIGN_TOP_RIGHT, -2, -2);

            lv_obj_t* ch = lv_chart_create(card);
            lv_obj_set_size(ch, cfg.w - 16, cfg.h - 32);
            lv_obj_align(ch, LV_ALIGN_BOTTOM_MID, 0, -2);
            lv_chart_set_type(ch, LV_CHART_TYPE_LINE);
            lv_chart_set_point_count(ch, 60);
            lv_chart_set_range(ch, LV_CHART_AXIS_PRIMARY_Y, (int32_t)(cfg.min_val * 10), (int32_t)(cfg.max_val * 10));
            lv_obj_set_style_bg_color(ch, lv_color_hex(0x07090D), 0);
            lv_obj_set_style_border_color(ch, lv_color_hex(0x1F2937), 0);
            lv_obj_set_style_size(ch, 0, 0, LV_PART_INDICATOR);
            rw.meter = ch;
            rw.series = lv_chart_add_series(ch, lv_color_hex(cfg.color), LV_CHART_AXIS_PRIMARY_Y);
        } else if (cfg.type == WTYPE_PILL) {
            lv_obj_set_style_radius(card, 16, 0);
            rw.val_lbl = lv_label_create(card);
            lv_label_set_text(rw.val_lbl, cfg.label);
            lv_obj_set_style_text_font(rw.val_lbl, &lv_font_montserrat_14, 0);
            lv_obj_set_style_text_color(rw.val_lbl, lv_color_hex(0x64748B), 0);
            lv_obj_center(rw.val_lbl);
        } else if (cfg.type == WTYPE_DRAG_TIMER) {
            lv_obj_t* lbl = lv_label_create(card);
            lv_label_set_text(lbl, cfg.label);
            lv_obj_set_style_text_font(lbl, &lv_font_montserrat_14, 0);
            lv_obj_set_style_text_color(lbl, lv_color_hex(cfg.color), 0);
            lv_obj_align(lbl, LV_ALIGN_TOP_LEFT, 4, 2);

            rw.val_lbl = lv_label_create(card);
            lv_obj_set_style_text_font(rw.val_lbl, &lv_font_montserrat_20, 0);
            lv_obj_set_style_text_color(rw.val_lbl, lv_color_hex(0xF8FAFC), 0);
            lv_obj_align(rw.val_lbl, LV_ALIGN_TOP_LEFT, 6, 30);
        } else if (cfg.type == WTYPE_LOGO_BADGE) {
            lv_obj_set_style_bg_opa(card, LV_OPA_TRANSP, 0);
            lv_obj_set_style_border_width(card, 0, 0);
            rw.val_lbl = lv_label_create(card);
            lv_label_set_text(rw.val_lbl, cfg.label);
            lv_obj_set_style_text_font(rw.val_lbl, &lv_font_montserrat_24, 0);
            lv_obj_set_style_text_color(rw.val_lbl, lv_color_hex(cfg.color), 0);
            lv_obj_center(rw.val_lbl);
        } else if (cfg.type == WTYPE_TOUCH_BTN) {
            lv_obj_t* b = lv_button_create(card);
            lv_obj_set_size(b, cfg.w - 8, cfg.h - 8);
            lv_obj_center(b);
            lv_obj_set_style_bg_color(b, lv_color_hex(0x1E2636), 0);
            lv_obj_set_style_radius(b, 8, 0);
            lv_obj_add_event_cb(b, on_touch_relay_btn, LV_EVENT_CLICKED, (void*)&cfg);
            rw.val_lbl = lv_label_create(b);
            lv_label_set_text(rw.val_lbl, cfg.label);
            lv_obj_set_style_text_font(rw.val_lbl, &lv_font_montserrat_14, 0);
            lv_obj_center(rw.val_lbl);
        } else if (cfg.type == WTYPE_MEDIA_VIDEO) {
            extern void mediaAttachVideoCanvas(lv_obj_t* parent, int w, int h);
            mediaAttachVideoCanvas(card, cfg.w - 12, cfg.h - 12);

            lv_obj_t* hdr = lv_label_create(card);
            lv_label_set_text(hdr, cfg.label);
            lv_obj_set_style_text_font(hdr, &lv_font_montserrat_14, 0);
            lv_obj_set_style_text_color(hdr, lv_color_hex(cfg.color), 0);
            lv_obj_set_style_bg_color(hdr, lv_color_hex(0x070B12), 0);
            lv_obj_set_style_bg_opa(hdr, LV_OPA_70, 0);
            lv_obj_align(hdr, LV_ALIGN_TOP_LEFT, 6, 4);
            rw.val_lbl = hdr;
        } else {
            // WTYPE_DIGITAL or WTYPE_DUAL
            lv_obj_t* lbl = lv_label_create(card);
            lv_label_set_text(lbl, cfg.label);
            lv_obj_set_style_text_font(lbl, &lv_font_montserrat_12, 0);
            lv_obj_set_style_text_color(lbl, lv_color_hex(0x94A3B8), 0);
            lv_obj_align(lbl, LV_ALIGN_TOP_LEFT, 2, 0);

            rw.val_lbl = lv_label_create(card);
            const lv_font_t* fnt = &lv_font_montserrat_28;
            if (cfg.h >= 120 && cfg.w >= 160) fnt = &lv_font_montserrat_48;
            else if (cfg.h >= 85) fnt = &lv_font_montserrat_36;
            else if (cfg.h < 60) fnt = &lv_font_montserrat_20;
            lv_obj_set_style_text_font(rw.val_lbl, fnt, 0);
            lv_obj_set_style_text_color(rw.val_lbl, lv_color_hex(cfg.color), 0);
            lv_obj_align(rw.val_lbl, LV_ALIGN_CENTER, 0, cfg.type == WTYPE_DUAL ? -8 : 4);

            rw.sub_lbl = lv_label_create(card);
            lv_obj_set_style_text_font(rw.sub_lbl, &lv_font_montserrat_12, 0);
            lv_obj_set_style_text_color(rw.sub_lbl, lv_color_hex(0x64748B), 0);
            lv_obj_align(rw.sub_lbl, LV_ALIGN_BOTTOM_RIGHT, -2, 0);
        }
    }
}

void DashUiEngine::render(const TelemetryState& st, const ActiveAlert& alert, const DragSlip& slip) {
    if (_pending_page >= 0) {
        uint8_t target = (uint8_t)_pending_page;
        _pending_page = -1;
        setPage(target);
    }
    uint32_t now = millis();
    bool push_chart = (now - _last_chart_ms >= 80);
    if (push_chart) _last_chart_ms = now;

    char buf[96];
    char sub[64];

    for (uint8_t i = 0; i < _widget_count; i++) {
        RuntimeWidget& rw = _widgets[i];
        const WidgetConfig& cfg = *rw.cfg;
        float v = st.values[cfg.channel];

        if (cfg.type == WTYPE_SHIFT_BAR) {
            float rpm = st.values[CH_RPM];
            bool flash_all = (rpm >= SHIFT_POINT_RPM) && (((now / 90) % 2) == 0);
            for (uint8_t l = 0; l < rw.led_count; l++) {
                float frac = (float)(l + 1) / (float)rw.led_count;
                float thresh = SHIFT_START_RPM + frac * (SHIFT_POINT_RPM - SHIFT_START_RPM);
                uint32_t col = 0x1E293B;
                if (flash_all) {
                    col = 0xEF4444;
                } else if (rpm >= thresh) {
                    if (frac < 0.50f) col = 0x22C55E;
                    else if (frac < 0.80f) col = 0xF59E0B;
                    else col = 0xEF4444;
                }
                lv_obj_set_style_bg_color(rw.leds[l], lv_color_hex(col), 0);
            }
        } else if (cfg.type == WTYPE_ARC || cfg.type == WTYPE_ANALOG_DIAL || cfg.type == WTYPE_SEMI_GAUGE) {
            lv_arc_set_value(rw.meter, (int32_t)(v * 10.0f));
            formatVal(buf, sizeof(buf), cfg.channel, v);
            lv_label_set_text(rw.val_lbl, buf);
        } else if (cfg.type == WTYPE_BAR || cfg.type == WTYPE_SWEPT_TACH) {
            lv_bar_set_value(rw.meter, (int32_t)(v * 10.0f), LV_ANIM_OFF);
            formatVal(buf, sizeof(buf), cfg.channel, v);
            lv_label_set_text(rw.val_lbl, buf);
            uint32_t ind = (v >= cfg.redline) ? 0xEF4444 : cfg.color;
            lv_obj_set_style_bg_color(rw.meter, lv_color_hex(ind), LV_PART_INDICATOR);
        } else if (cfg.type == WTYPE_CHART) {
            formatVal(buf, sizeof(buf), cfg.channel, v);
            lv_label_set_text(rw.val_lbl, buf);
            if (push_chart && rw.series) {
                lv_chart_set_next_value(rw.meter, rw.series, (int32_t)(v * 10.0f));
            }
        } else if (cfg.type == WTYPE_PILL) {
            bool on = v > 0.5f;
            if (cfg.popup_only) {
                if (on) lv_obj_remove_flag(rw.root, LV_OBJ_FLAG_HIDDEN);
                else lv_obj_add_flag(rw.root, LV_OBJ_FLAG_HIDDEN);
            }
            lv_obj_set_style_bg_color(rw.root, lv_color_hex(on ? cfg.color : THEME_CARD_HEX), 0);
            lv_obj_set_style_text_color(rw.val_lbl, lv_color_hex(on ? 0x05070B : 0x64748B), 0);
        } else if (cfg.type == WTYPE_DRAG_TIMER) {
            snprintf(buf, sizeof(buf),
                "STATUS: %s\\n"
                "0-60 MPH : %5.2fs\\n"
                "60 FT    : %5.2fs\\n"
                "330 FT   : %5.2fs\\n"
                "1/8 MILE : %5.2fs @ %.0f\\n"
                "1/4 MILE : %5.2fs @ %.0f",
                slip.running ? "RUNNING" : (slip.armed ? "ARMED" : "DONE"),
                slip.t_0_60, slip.t_60ft, slip.t_330ft,
                slip.t_eighth, slip.mph_eighth,
                slip.t_quarter, slip.mph_quarter
            );
            lv_label_set_text(rw.val_lbl, buf);
        } else if (cfg.type == WTYPE_LOGO_BADGE || cfg.type == WTYPE_TOUCH_BTN) {
            // Static crest / touch relay button handled by click event
        } else if (cfg.type == WTYPE_MEDIA_VIDEO) {
            extern void mediaStepVideoFrame();
            mediaStepVideoFrame();
        } else {
            formatVal(buf, sizeof(buf), cfg.channel, v);
            lv_label_set_text(rw.val_lbl, buf);
            if (cfg.type == WTYPE_DUAL && cfg.secondary_channel < CH_COUNT) {
                float tgt = st.values[cfg.secondary_channel];
                snprintf(sub, sizeof(sub), "TGT %.2f (%.2f)", tgt, v - tgt);
                lv_label_set_text(rw.sub_lbl, sub);
            } else if (cfg.show_peak) {
                char pk[24];
                formatVal(pk, sizeof(pk), cfg.channel, st.peaks[cfg.channel]);
                snprintf(sub, sizeof(sub), "PK %s %s", pk, CHANNEL_META[cfg.channel].unit);
                lv_label_set_text(rw.sub_lbl, sub);
            } else {
                lv_label_set_text(rw.sub_lbl, CHANNEL_META[cfg.channel].unit);
            }
        }
    }

    // Footer status
    snprintf(buf, sizeof(buf), "%s  |  %s  |  %lu fps  |  192.168.4.1",
        DASH_PAGES[_page_idx].name,
        st.can_online ? "HOLLEY CAN LIVE" : "DEMO SIM",
        (unsigned long)st.frames_per_sec
    );
    lv_label_set_text(_status_lbl, buf);
    lv_label_set_text(_rec_btn_lbl, dragLogger.isLogging() ? "REC *" : "LOG");

    // Alert Banner
    if (alert.active) {
        lv_obj_remove_flag(_alert_banner, LV_OBJ_FLAG_HIDDEN);
        snprintf(buf, sizeof(buf), "! %s: %.1f %s !", alert.name, alert.value, alert.unit);
        lv_label_set_text(_alert_lbl, buf);
        bool flash = alert.flash_screen && (((now / 180) % 2) == 0);
        lv_obj_set_style_bg_color(_alert_banner, lv_color_hex(flash ? 0xEF4444 : 0x7F1D1D), 0);
    } else {
        lv_obj_add_flag(_alert_banner, LV_OBJ_FLAG_HIDDEN);
    }
}
"""


def _gen_wifi_portal_h() -> str:
    return """#pragma once

class WifiPortal {
public:
    void begin();
    void handleClient();
};

extern WifiPortal wifiPortal;
"""


def _gen_wifi_portal_cpp() -> str:
    return """#include "wifi_portal.h"
#include "dash_config.h"
#include "holley_can.h"
#include "drag_logger.h"
#include "display_hal.h"
#include "ui_engine.h"
#include <WiFi.h>
#include <WebServer.h>
#include <Update.h>
#include <SD.h>

WifiPortal wifiPortal;
static WebServer server(80);
static bool portal_ready = false;
static File g_boot_upload_file;

static const char PORTAL_HTML[] PROGMEM = R"rawliteral(
<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<title>TermX Wagon Dash — Phone Control</title>
<style>
body{background:#090d14;color:#f8fafc;font-family:system-ui,sans-serif;margin:0;padding:14px;max-width:560px;margin:0 auto}
.card{background:#111827;border:1px solid #1f2937;border-radius:12px;padding:14px;margin-bottom:12px}
h1{color:#ef4444;margin:0 0 4px;font-size:20px}
.sub{color:#94a3b8;font-size:12px;margin-bottom:12px}
h3{margin:0 0 10px;font-size:14px;color:#38bdf8;text-transform:uppercase;letter-spacing:.6px}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.tile{background:#090d14;border:1px solid #1e293b;border-radius:8px;padding:8px 10px}
.lbl{font-size:11px;color:#94a3b8;font-weight:700}
.val{font-size:24px;font-weight:900;font-variant-numeric:tabular-nums}
.row{display:flex;flex-wrap:wrap;gap:8px}
button{background:#1e293b;color:#f8fafc;border:1px solid #334155;padding:10px 14px;border-radius:8px;font-weight:800;cursor:pointer;font-size:13px}
button.pri{background:#ef4444;border-color:#ef4444;color:#fff}
button.active{background:#0284c7;border-color:#38bdf8;color:#fff}
input[type=range]{width:100%;accent-color:#38bdf8}
input[type=file]{width:100%;color:#cbd5e1;margin-bottom:10px}
.msg{font-size:12px;color:#4ade80;margin-top:8px}
</style></head><body>
<h1>TERMX WAGON DASH</h1>
<div class="sub">Phone Wi-Fi Control · Holley Terminator X Max · 192.168.4.1</div>

<div class="card">
  <h3>1. Switch Dash Layout / Page</h3>
  <div class="row" id="pages">Loading pages...</div>
</div>

<div class="card">
  <h3>2. Live Holley Telemetry</h3>
  <div class="grid" id="live">Connecting to CAN...</div>
</div>

<div class="card">
  <h3>2B. Live Phone Datalog Graph (RPM · Boost · AFR · Oil PSI)</h3>
  <canvas id="logGraph" width="600" height="210" style="width:100%;height:190px;background:#05080f;border:1px solid #1e293b;border-radius:8px;display:block"></canvas>
  <div class="sub" style="margin:6px 0 0">
    <span style="color:#ef4444;font-weight:800">■ RPM</span> &nbsp;
    <span style="color:#38bdf8;font-weight:800">■ BOOST PSI</span> &nbsp;
    <span style="color:#22c55e;font-weight:800">■ WIDEBAND AFR</span> &nbsp;
    <span style="color:#f59e0b;font-weight:800">■ OIL PSI</span>
  </div>
</div>

<div class="card">
  <h3>2C. Black Box Peak Recall &amp; Drag Slips (0-60 / 60-130 / 1/4)</h3>
  <div class="grid" id="peaks">Loading peaks...</div>
  <div id="slips" style="margin-top:10px;font-size:12px;color:#cbd5e1">No completed passes yet — launch to record 0-60 / 60-130 / 1/4-mile!</div>
</div>

<div class="card">
  <h3>3. Brightness, Night Mode &amp; Tools</h3>
  <div style="margin-bottom:10px">
    <div class="lbl">SCREEN BRIGHTNESS: <b id="brVal">95%</b></div>
    <input type="range" id="brSlider" min="15" max="100" value="95" oninput="setBright(this.value)">
  </div>
  <div class="row">
    <button onclick="post('/api/night')">Toggle Day / Night</button>
    <button onclick="post('/api/reset_peaks')">Reset Peaks / 0-60</button>
    <button onclick="post('/api/toggle_log')">Start / Stop SD Log</button>
  </div>
  <div class="msg" id="ctlMsg"></div>
</div>

<div class="card">
  <h3>4. Update Layout / Theme Over Wi-Fi (OTA .bin)</h3>
  <div class="sub">Compile a new layout in TermX Dash Studio, send <code>firmware.bin</code> to your phone, and flash here — no USB cable needed!</div>
  <form method="POST" action="/ota" enctype="multipart/form-data">
    <input type="file" name="firmware" accept=".bin" required>
    <button class="pri" type="submit">Flash New Layout Over Wi-Fi</button>
  </form>
</div>

<div class="card">
  <h3>5. Upload New Boot Video (.mjpeg to MicroSD)</h3>
  <form method="POST" action="/api/upload_boot" enctype="multipart/form-data">
    <input type="file" name="bootfile" accept=".mjpeg" required>
    <button type="submit">Upload Boot Video to SD</button>
  </form>
</div>

<script>
async function post(url){
  const r = await fetch(url,{method:'POST'});
  document.getElementById('ctlMsg').textContent = await r.text();
  loadPages();
}
async function setBright(v){
  document.getElementById('brVal').textContent = v + '%';
  await fetch('/api/brightness?v='+v,{method:'POST'});
}
async function loadPages(){
  const d = await (await fetch('/api/pages')).json();
  document.getElementById('pages').innerHTML = d.pages.map((name,i)=>
    `<button class="${i===d.current?'active':''}" onclick="post('/api/page?i=${i}')">${i+1}. ${name}</button>`
  ).join('');
}
loadPages();
setInterval(async()=>{
  try{
    const d=await (await fetch('/api/live')).json();
    document.getElementById('live').innerHTML=
      `<div class="tile"><div class="lbl">RPM</div><div class="val">${d.rpm.toFixed(0)}</div></div>`+
      `<div class="tile"><div class="lbl">MPH</div><div class="val">${d.vss.toFixed(0)}</div></div>`+
      `<div class="tile"><div class="lbl">BOOST PSI</div><div class="val">${d.boost.toFixed(1)}</div></div>`+
      `<div class="tile"><div class="lbl">WIDEBAND AFR</div><div class="val">${d.afr.toFixed(2)}</div></div>`+
      `<div class="tile"><div class="lbl">FUEL TANK</div><div class="val">${d.fuel_lvl.toFixed(0)}%</div></div>`+
      `<div class="tile"><div class="lbl">OIL PSI</div><div class="val">${d.oil.toFixed(0)}</div></div>`+
      `<div class="tile"><div class="lbl">COOLANT</div><div class="val">${d.clt.toFixed(0)}°F</div></div>`+
      `<div class="tile"><div class="lbl">TRANS</div><div class="val">${d.trans.toFixed(0)}°F</div></div>`;
  }catch(e){}
},350);

async function refreshAnalytics(){
  try{
    const lg = await (await fetch('/api/log_tail')).json();
    const cv = document.getElementById('logGraph');
    if(cv && lg.samples && lg.samples.length > 1){
      const ctx = cv.getContext('2d');
      const W = cv.width, H = cv.height;
      ctx.fillStyle='#05080f'; ctx.fillRect(0,0,W,H);
      ctx.strokeStyle='#1e293b'; ctx.lineWidth=1;
      for(let i=1;i<4;i++){ ctx.beginPath(); ctx.moveTo(0,H*i/4); ctx.lineTo(W,H*i/4); ctx.stroke(); }
      const drawLine=(fn,minV,maxV,col)=>{
        ctx.strokeStyle=col; ctx.lineWidth=2; ctx.beginPath();
        lg.samples.forEach((s,i)=>{
          const x = (i/(lg.samples.length-1))*W;
          const pct = Math.max(0,Math.min(1,(fn(s)-minV)/(maxV-minV)));
          const y = H - 8 - pct*(H-16);
          if(i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
        });
        ctx.stroke();
      };
      drawLine(s=>s[0],0,7500,'#ef4444');
      drawLine(s=>s[1],-15,28,'#38bdf8');
      drawLine(s=>s[2],10,16.5,'#22c55e');
      drawLine(s=>s[3],0,90,'#f59e0b');
    }
    const pk = await (await fetch('/api/peaks')).json();
    document.getElementById('peaks').innerHTML =
      `<div class="tile"><div class="lbl">MAX RPM</div><div class="val">${pk.max_rpm.toFixed(0)}</div></div>`+
      `<div class="tile"><div class="lbl">PEAK BOOST</div><div class="val">${pk.max_boost.toFixed(1)}</div></div>`+
      `<div class="tile"><div class="lbl">LEANEST @ BST</div><div class="val" style="color:${pk.leanest_afr>12.4?'#ef4444':'#4ade80'}">${pk.leanest_afr>0?pk.leanest_afr.toFixed(2):'--'}</div></div>`+
      `<div class="tile"><div class="lbl">MIN HOT OIL</div><div class="val" style="color:${pk.min_oil<25&&pk.min_oil>0?'#ef4444':'#fbbf24'}">${pk.min_oil<900?pk.min_oil.toFixed(0)+' psi':'--'}</div></div>`+
      `<div class="tile"><div class="lbl">MAX COOLANT</div><div class="val">${pk.max_clt.toFixed(0)}°F</div></div>`+
      `<div class="tile"><div class="lbl">MAX IAT / TRN</div><div class="val">${pk.max_iat.toFixed(0)}/${pk.max_trans.toFixed(0)}°</div></div>`;
    const sl = await (await fetch('/api/slips')).json();
    if(sl.runs && sl.runs.length){
      document.getElementById('slips').innerHTML = sl.runs.slice().reverse().map((r,idx)=>
        `<div style="padding:6px 8px;margin-top:4px;background:#090d14;border:1px solid #1e293b;border-radius:6px"><b>Run #${sl.runs.length-idx}:</b> 0-60: <b>${r.z60?r.z60.toFixed(2)+'s':'--'}</b> · 60-130: <b>${r.s60130?r.s60130.toFixed(2)+'s':'--'}</b> · 60ft: <b>${r.s60ft?r.s60ft.toFixed(2)+'s':'--'}</b> · 1/8: <b>${r.e8?r.e8.toFixed(2)+'s@'+r.m8.toFixed(0):'--'}</b> · 1/4: <b>${r.q4?r.q4.toFixed(2)+'s@'+r.mq.toFixed(0):'--'}</b></div>`
      ).join('');
    }
  }catch(e){}
}
refreshAnalytics();
setInterval(refreshAnalytics, 1200);
</script></body></html>
)rawliteral";

void WifiPortal::begin() {
    if (!WIFI_AP_ENABLED) return;
    WiFi.mode(WIFI_AP);
    WiFi.softAP(WIFI_AP_SSID, WIFI_AP_PASS);

    server.on("/", HTTP_GET, []() { server.send(200, "text/html", PORTAL_HTML); });
    server.on("/api/pages", HTTP_GET, []() {
        String out = "{\"current\":";
        out += String(dashUi.currentPage());
        out += ",\"pages\":[";
        for (uint8_t i = 0; i < DASH_PAGE_COUNT; i++) {
            if (i > 0) out += ",";
            out += "\"";
            out += String(DASH_PAGES[i].name);
            out += "\"";
        }
        out += "]}";
        server.send(200, "application/json", out);
    });
    server.on("/api/page", HTTP_POST, []() {
        int idx = server.hasArg("i") ? server.arg("i").toInt() : 0;
        if (idx < 0) idx = 0;
        dashUi.requestPage((uint8_t)idx);
        server.send(200, "text/plain", String("Switched dash to page ") + String(idx + 1));
    });
    server.on("/api/brightness", HTTP_POST, []() {
        int v = server.hasArg("v") ? server.arg("v").toInt() : DEFAULT_BRIGHTNESS;
        if (v < 15) v = 15;
        if (v > 100) v = 100;
        displayHalSetBrightness((uint8_t)v);
        server.send(200, "text/plain", String("Brightness set to ") + String(v) + "%");
    });
    server.on("/api/night", HTTP_POST, []() {
        bool next = !dashUi.isNightMode();
        dashUi.setNightMode(next);
        server.send(200, "text/plain", next ? "Night Mode ON" : "Day Mode ON");
    });
    server.on("/api/live", HTTP_GET, []() {
        const auto& s = holleyCan.state();
        char json[320];
        snprintf(json, sizeof(json),
            "{\"rpm\":%.1f,\"vss\":%.1f,\"boost\":%.2f,\"afr\":%.2f,\"fuel_lvl\":%.1f,\"oil\":%.1f,\"fuel\":%.1f,\"clt\":%.1f,\"trans\":%.1f,\"can\":%s}",
            s.values[CH_RPM], s.values[CH_VSS], s.values[CH_BOOST_PSI], s.values[CH_AFR1],
            s.values[CH_FUEL_LEVEL], s.values[CH_OIL_PSI], s.values[CH_FUEL_PSI], s.values[CH_CLT],
            s.values[CH_TRANS_TEMP], s.can_online ? "true" : "false"
        );
        server.send(200, "application/json", json);
    });
    server.on("/api/reset_peaks", HTTP_POST, []() {
        holleyCan.resetPeaks();
        dragLogger.armDrag();
        server.send(200, "text/plain", "Peaks & 0-60 Timer Reset!");
    });
    server.on("/api/toggle_log", HTTP_POST, []() {
        dragLogger.toggleLogging();
        server.send(200, "text/plain", dragLogger.isLogging() ? "SD Datalogging STARTED" : "SD Datalogging STOPPED");
    });
    server.on("/api/log_tail", HTTP_GET, []() {
        String out = "{\"samples\":[";
        uint8_t n = dragLogger.ringCount();
        char row[72];
        for (uint8_t i = 0; i < n; i++) {
            const auto& s = dragLogger.ringAt(i);
            if (i > 0) out += ",";
            snprintf(row, sizeof(row), "[%.0f,%.1f,%.2f,%.0f,%.0f]", s.rpm, s.boost, s.afr, s.oil, s.vss);
            out += row;
        }
        out += "]}";
        server.send(200, "application/json", out);
    });
    server.on("/api/peaks", HTTP_GET, []() {
        const auto& s = holleyCan.state();
        char json[260];
        snprintf(json, sizeof(json),
            "{\"max_rpm\":%.0f,\"max_boost\":%.2f,\"leanest_afr\":%.2f,\"min_oil\":%.1f,\"max_clt\":%.1f,\"max_iat\":%.1f,\"max_trans\":%.1f,\"can_fps\":%lu,\"gps_fix\":%s}",
            s.peaks[CH_RPM], s.peaks[CH_BOOST_PSI], s.leanest_boost_afr, s.min_hot_oil,
            s.peaks[CH_CLT], s.peaks[CH_IAT], s.peaks[CH_TRANS_TEMP],
            (unsigned long)s.frames_per_sec, s.gps_fix ? "true" : "false"
        );
        server.send(200, "application/json", json);
    });
    server.on("/api/slips", HTTP_GET, []() {
        String out = "{\"runs\":[";
        uint8_t n = dragLogger.slipHistoryCount();
        char row[160];
        for (uint8_t i = 0; i < n; i++) {
            const auto& r = dragLogger.slipHistoryAt(i);
            if (i > 0) out += ",";
            snprintf(row, sizeof(row),
                "{\"z60\":%.2f,\"s60130\":%.2f,\"s60ft\":%.2f,\"e8\":%.2f,\"m8\":%.1f,\"q4\":%.2f,\"mq\":%.1f}",
                r.t_0_60, r.t_60_130, r.t_60ft, r.t_eighth, r.mph_eighth, r.t_quarter, r.mph_quarter
            );
            out += row;
        }
        out += "]}";
        server.send(200, "application/json", out);
    });
    server.on("/api/upload_boot", HTTP_POST,
        []() {
            server.send(200, "text/plain", "Boot video saved to /boot.mjpeg! Rebooting to play...");
            delay(500);
            ESP.restart();
        },
        []() {
            HTTPUpload& upload = server.upload();
            if (upload.status == UPLOAD_FILE_START) {
                if (SD.exists("/boot.mjpeg")) SD.remove("/boot.mjpeg");
                g_boot_upload_file = SD.open("/boot.mjpeg", FILE_WRITE);
            } else if (upload.status == UPLOAD_FILE_WRITE) {
                if (g_boot_upload_file) g_boot_upload_file.write(upload.buf, upload.currentSize);
            } else if (upload.status == UPLOAD_FILE_END) {
                if (g_boot_upload_file) g_boot_upload_file.close();
            }
        }
    );
    server.on("/ota", HTTP_POST,
        []() {
            server.send(200, "text/plain", Update.hasError() ? "OTA FAIL — Check .bin file" : "OTA OK! Rebooting into your new dash layout...");
            delay(600);
            ESP.restart();
        },
        []() {
            HTTPUpload& upload = server.upload();
            if (upload.status == UPLOAD_FILE_START) {
                Update.begin(UPDATE_SIZE_UNKNOWN);
            } else if (upload.status == UPLOAD_FILE_WRITE) {
                Update.write(upload.buf, upload.currentSize);
            } else if (upload.status == UPLOAD_FILE_END) {
                Update.end(true);
            }
        }
    );
    server.begin();
    portal_ready = true;
    Serial.printf("[WIFI] AP '%s' live at http://%s\\n", WIFI_AP_SSID, WiFi.softAPIP().toString().c_str());
}

void WifiPortal::handleClient() {
    if (portal_ready) server.handleClient();
}
"""


def _gen_main_cpp() -> str:
    return """/**
 * TermX Dash Firmware — Holley Terminator X Max ESP32 Digital Dash
 * Dual-core architecture:
 *   Core 0: 1 Mbps Holley TWAI CAN Bus RX + SD Card Logging + Wi-Fi OTA Portal
 *   Core 1: 60 FPS LVGL 9 Touch UI + Shift Lights + Safety Alarms
 */
#include <Arduino.h>
#include <lvgl.h>
#include "dash_config.h"
#include "display_hal.h"
#include "holley_can.h"
#include "alerts_engine.h"
#include "drag_logger.h"
#include "ui_engine.h"
#include "wifi_portal.h"
#include "media_player.h"
#include "pro_addons.h"

static void canAndCommsTask(void* param) {
    for (;;) {
        holleyCan.poll();
        dragLogger.update(holleyCan.state());
        proAddons.update(holleyCan.state());
        wifiPortal.handleClient();
        vTaskDelay(pdMS_TO_TICKS(5));
    }
}

void setup() {
    Serial.begin(115200);
    delay(250);
    Serial.println("\\n=== TermX Dash — Holley Terminator X Max ESP32 ===");

    displayHalBegin();
    dragLogger.begin();      // Mount microSD first so /boot.mjpeg is ready!
    mediaPlayerBegin();
    mediaPlayBootSplash();
    holleyCan.begin();
    alertsEngine.begin();
    proAddons.begin();
    dashUi.begin();
    // Key-On Needle Sweep & Lamp Test Ceremony (0 -> MAX -> Live over 1.2s!)
    {
        TelemetryState sweepSt{};
        ActiveAlert noAlert{};
        DragSlip noSlip{};
        for (int step = 0; step <= 40; step++) {
            float f = sinf((float)step / 40.0f * 3.14159f);
            for (int c = 0; c < CH_COUNT; c++) {
                sweepSt.values[c] = CHANNEL_META[c].is_flag
                    ? (f > 0.2f ? 1.0f : 0.0f)
                    : (CHANNEL_META[c].min_val + f * (CHANNEL_META[c].max_val - CHANNEL_META[c].min_val));
            }
            dashUi.render(sweepSt, noAlert, noSlip);
            lv_tick_inc(28);
            lv_timer_handler();
            delay(28);
        }
    }
    wifiPortal.begin();

    xTaskCreatePinnedToCore(canAndCommsTask, "TermX_CAN", 8192, nullptr, 2, nullptr, 0);
}

void loop() {
    static uint32_t last_tick = 0;
    static uint32_t last_ui = 0;
    uint32_t now = millis();

    lv_tick_inc(now - last_tick);
    last_tick = now;

    if (now - last_ui >= 25) { // 40Hz crisp gauge update
        last_ui = now;
        const auto& st = holleyCan.state();
        alertsEngine.update(st);
        dashUi.render(st, alertsEngine.topAlert(), dragLogger.slip());
    }

    lv_timer_handler();
    delay(4);
}
"""


def _gen_pro_addons_h() -> str:
    return """#pragma once
#include <Arduino.h>
#include "holley_can.h"

class ProAddonsManager {
public:
    void begin();
    void update(const TelemetryState& st);

private:
    uint32_t _last_led_ms = 0;
    uint32_t _last_btn_ms = 0;
    bool _prev_page_pressed = false;
    bool _prev_log_pressed = false;
    uint32_t _log_press_start_ms = 0;
    bool _log_long_fired = false;

    bool readButtonPin(uint8_t pin);
};

extern ProAddonsManager proAddons;
"""


def _gen_pro_addons_cpp() -> str:
    return """#include "pro_addons.h"
#include "dash_config.h"
#include "ui_engine.h"
#include "drag_logger.h"
#include <Wire.h>
#if EXT_SHIFT_ENABLED
#include <Adafruit_NeoPixel.h>
static Adafruit_NeoPixel g_shiftStrip(EXT_SHIFT_LEDS, EXT_SHIFT_PIN, NEO_GRB + NEO_KHZ800);
#endif

ProAddonsManager proAddons;

bool ProAddonsManager::readButtonPin(uint8_t pin) {
    if (pin >= 100 && pin <= 107) {
        uint8_t bit = pin - 100;
        if (Wire.requestFrom(0x20, 1) == 1) {
            uint8_t val = Wire.read();
            return ((val & (1u << bit)) == 0); // Active-LOW momentary switch to GND
        }
        return false;
    } else if (pin < 49) {
        return digitalRead(pin) == LOW;
    }
    return false;
}

void ProAddonsManager::begin() {
#if EXT_SHIFT_ENABLED
    g_shiftStrip.begin();
    g_shiftStrip.setBrightness((uint8_t)((EXT_SHIFT_BRIGHT * 255) / 100));
    g_shiftStrip.clear();
    g_shiftStrip.show();
    Serial.printf("[SHIFT BAR] WS2812B ready: %d LEDs on GPIO %d\\n", EXT_SHIFT_LEDS, EXT_SHIFT_PIN);
#endif
#if SW_BTN_ENABLED
    if (SW_BTN_PAGE_PIN < 49) pinMode(SW_BTN_PAGE_PIN, INPUT_PULLUP);
    if (SW_BTN_LOG_PIN < 49) pinMode(SW_BTN_LOG_PIN, INPUT_PULLUP);
    if (SW_BTN_PAGE_PIN >= 100 || SW_BTN_LOG_PIN >= 100) {
        Wire.begin(I2C_SDA_PIN, I2C_SCL_PIN);
    }
    Serial.printf("[SW BTNS] Steering-wheel buttons ready (Page=%d, Log/Reset=%d)\\n", SW_BTN_PAGE_PIN, SW_BTN_LOG_PIN);
#endif
}

void ProAddonsManager::update(const TelemetryState& st) {
    uint32_t now = millis();

#if EXT_SHIFT_ENABLED
    if (now - _last_led_ms >= 25) {
        _last_led_ms = now;
        float rpm = st.values[CH_RPM];
        if (rpm >= SHIFT_POINT_RPM) {
            bool flash = ((now / 75) % 2) == 0;
            uint32_t col = flash ? g_shiftStrip.Color(255, 0, 20) : g_shiftStrip.Color(0, 90, 255);
            for (int i = 0; i < EXT_SHIFT_LEDS; i++) g_shiftStrip.setPixelColor(i, col);
        } else if (rpm < SHIFT_START_RPM) {
            g_shiftStrip.clear();
        } else {
            float frac = (rpm - SHIFT_START_RPM) / (float)(SHIFT_POINT_RPM - SHIFT_START_RPM);
            int lit = (int)(frac * EXT_SHIFT_LEDS + 0.5f);
            for (int i = 0; i < EXT_SHIFT_LEDS; i++) {
                if (i < lit) {
                    float p = (float)i / (float)EXT_SHIFT_LEDS;
                    uint32_t col = (p < 0.45f)
                        ? g_shiftStrip.Color(0, 230, 50)
                        : (p < 0.78f ? g_shiftStrip.Color(255, 165, 0) : g_shiftStrip.Color(255, 25, 25));
                    g_shiftStrip.setPixelColor(i, col);
                } else {
                    g_shiftStrip.setPixelColor(i, 0);
                }
            }
        }
        g_shiftStrip.show();
    }
#endif

#if SW_BTN_ENABLED
    if (now - _last_btn_ms >= 35) {
        _last_btn_ms = now;
        bool page_down = readButtonPin(SW_BTN_PAGE_PIN);
        if (page_down && !_prev_page_pressed) {
            dashUi.requestPage((uint8_t)((dashUi.currentPage() + 1) % dashUi.pageCount()));
        }
        _prev_page_pressed = page_down;

        bool log_down = readButtonPin(SW_BTN_LOG_PIN);
        if (log_down && !_prev_log_pressed) {
            _log_press_start_ms = now;
            _log_long_fired = false;
        } else if (log_down && !_log_long_fired && (now - _log_press_start_ms >= 1500)) {
            _log_long_fired = true;
            holleyCan.resetPeaks();
            dragLogger.armDrag();
            Serial.println("[SW BTNS] Long-press -> Peaks & Drag Timer Reset!");
        } else if (!log_down && _prev_log_pressed && !_log_long_fired) {
            dragLogger.toggleLogging();
        }
        _prev_log_pressed = log_down;
    }
#endif
}
"""


def _gen_wiring_guide(board: dict, project: dict) -> str:
    wiring_md = "\n".join(f"- {w}" for w in board["wiring"])
    return f"""# Wiring Guide — {project.get('name', 'TermX Dash')}

## Target Display Board
- **Board:** {board['name']}
- **Resolution:** {board['width']} × {board['height']}
- **CAN TX Pin:** GPIO {board['can_tx_pin']}
- **CAN RX Pin:** GPIO {board['can_rx_pin']}
- **Onboard CAN Transceiver:** {"YES (Direct CANH/CANL terminals!)" if board['has_builtin_can'] else "NO (Use 3.3V SN65HVD230 or TJA1051 transceiver)"}

## Holley Terminator X Max CAN Bus Connection (4-Pin Main CAN Plug)
Holley EFI uses a **1 Mbps, 29-bit Extended CAN Bus** (JST JWPF 4-pin or Deutsch DTM depending on splitter):
- **CAN High:** Orange / Black stripe
- **CAN Low:** Solid Orange
- **12V Switched Ignition:** Red / White (use a dedicated **12V-to-5V 3A automotive buck converter** — NEVER wire 12V directly to ESP32 5V!)
- **Ground:** Black / White

### Board-Specific Connections
{wiring_md}

## Holley Terminator X Software Checklist
1. Open your Holley Terminator X V2/V3 software.
2. Connect a Holley CAN Splitter (`558-465`) if you want to keep your 3.5" handheld plugged in alongside this ESP32 dash.
3. No special output config is required for standard Terminator X broadcast telemetry — the ECU continuously broadcasts 1 Mbps 29-bit CAN frames as soon as key-on power is applied!
4. Bench testing without the car? Power the ESP32 over USB-C — after 2.5 seconds with no CAN traffic, the built-in **Turbo LS + 4L80E Demo Simulator** automatically wakes up so you can test every screen and gauge!
"""


def _gen_media_player_h() -> str:
    return """#pragma once
#include <Arduino.h>
#include <lvgl.h>

void mediaPlayerBegin();
void mediaPlayBootSplash();
void mediaAttachVideoCanvas(lv_obj_t* parent, int w, int h);
void mediaStepVideoFrame();
"""


def _gen_media_player_cpp() -> str:
    return """#include "media_player.h"
#include "dash_config.h"
#include "boot_splash.h"
#include <SD.h>
#include <JPEGDEC.h>
#include <lvgl.h>

static JPEGDEC jpeg;
static lv_obj_t* g_vid_canvas = nullptr;
static uint16_t* g_vid_buf = nullptr;
static int g_vid_w = 0, g_vid_h = 0;
static File g_vid_file;
static uint32_t g_last_vid_ms = 0;
static uint8_t* g_jpg_tmp = nullptr;
static const size_t MAX_JPG_BYTES = 96 * 1024;

static int jpegDrawToCanvas(JPEGDRAW *pDraw) {
    if (!g_vid_buf) return 0;
    for (int row = 0; row < pDraw->iHeight; row++) {
        int dy = pDraw->y + row;
        if (dy < 0 || dy >= g_vid_h) continue;
        int copy_w = pDraw->iWidth;
        if (pDraw->x + copy_w > g_vid_w) copy_w = g_vid_w - pDraw->x;
        if (copy_w <= 0) continue;
        memcpy(&g_vid_buf[dy * g_vid_w + pDraw->x], &pDraw->pPixels[row * pDraw->iWidth], copy_w * 2);
    }
    return 1;
}

static bool decodeNextMjpegFrame(File& f) {
    if (!f || !g_jpg_tmp) return false;
    uint32_t frame_len = 0;
    if (f.read((uint8_t*)&frame_len, 4) != 4 || frame_len == 0 || frame_len > MAX_JPG_BYTES) {
        f.seek(0);
        if (f.read((uint8_t*)&frame_len, 4) != 4 || frame_len == 0 || frame_len > MAX_JPG_BYTES) return false;
    }
    if (f.read(g_jpg_tmp, frame_len) != frame_len) return false;
    if (jpeg.openRAM(g_jpg_tmp, frame_len, jpegDrawToCanvas)) {
        jpeg.setPixelType(RGB565_LITTLE_ENDIAN);
        jpeg.decode(0, 0, 0);
        jpeg.close();
        return true;
    }
    return false;
}

void mediaPlayerBegin() {
    g_jpg_tmp = (uint8_t*)heap_caps_malloc(MAX_JPG_BYTES, MALLOC_CAP_SPIRAM | MALLOC_CAP_8BIT);
    if (!g_jpg_tmp) g_jpg_tmp = (uint8_t*)malloc(MAX_JPG_BYTES);
    Serial.printf("[MEDIA] Flash boot splash: %s | SD /boot.mjpeg ready\\n", HAS_CUSTOM_BOOT_SPLASH ? "YES" : "DEFAULT");
}

void mediaPlayBootSplash() {
    lv_obj_t* scr = lv_screen_active();
    lv_obj_set_style_bg_color(scr, lv_color_hex(0x04060A), 0);

    // 1) If /boot.mjpeg exists on microSD, play full-motion boot video!
    if (SD.exists("/boot.mjpeg")) {
        mediaAttachVideoCanvas(scr, SCREEN_WIDTH, SCREEN_HEIGHT);
        File bf = SD.open("/boot.mjpeg", FILE_READ);
        uint32_t start = millis();
        while (bf && (millis() - start < BOOT_DURATION_MS)) {
            if (decodeNextMjpegFrame(bf) && g_vid_canvas) {
                lv_obj_invalidate(g_vid_canvas);
            }
            lv_tick_inc(66);
            lv_timer_handler();
            delay(50);
        }
        if (bf) bf.close();
        lv_obj_clean(scr);
        g_vid_canvas = nullptr;
        return;
    }

    // 2) Otherwise render flash-embedded custom RGB565 boot splash image!
#if HAS_CUSTOM_BOOT_SPLASH
    static lv_image_dsc_t splash_dsc;
    splash_dsc.header.magic = LV_IMAGE_HEADER_MAGIC;
    splash_dsc.header.cf = LV_COLOR_FORMAT_RGB565;
    splash_dsc.header.w = BOOT_SPLASH_W;
    splash_dsc.header.h = BOOT_SPLASH_H;
    splash_dsc.data_size = sizeof(BOOT_SPLASH_RGB565);
    splash_dsc.data = (const uint8_t*)BOOT_SPLASH_RGB565;
    lv_obj_t* img = lv_image_create(scr);
    lv_image_set_src(img, &splash_dsc);
    lv_obj_center(img);
#else
    lv_obj_t* title = lv_label_create(scr);
    lv_label_set_text(title, "TERMX STREET WAGON DASH");
    lv_obj_set_style_text_font(title, &lv_font_montserrat_28, 0);
    lv_obj_set_style_text_color(title, lv_color_hex(0xEF4444), 0);
    lv_obj_center(title);
#endif

    uint32_t start = millis();
    uint32_t dur = BOOT_DURATION_MS > 6000 ? 6000 : BOOT_DURATION_MS;
    while (millis() - start < dur) {
        lv_tick_inc(16);
        lv_timer_handler();
        delay(16);
    }
    lv_obj_clean(scr);
}

void mediaAttachVideoCanvas(lv_obj_t* parent, int w, int h) {
    if (g_vid_buf) { free(g_vid_buf); g_vid_buf = nullptr; }
    g_vid_w = w; g_vid_h = h;
    size_t bytes = (size_t)w * (size_t)h * 2;
    g_vid_buf = (uint16_t*)heap_caps_malloc(bytes, MALLOC_CAP_SPIRAM | MALLOC_CAP_8BIT);
    if (!g_vid_buf) return;
    memset(g_vid_buf, 0, bytes);
    g_vid_canvas = lv_canvas_create(parent);
    lv_canvas_set_buffer(g_vid_canvas, g_vid_buf, w, h, LV_COLOR_FORMAT_RGB565);
    lv_obj_center(g_vid_canvas);

    if (g_vid_file) g_vid_file.close();
    if (SD.exists("/boot.mjpeg")) g_vid_file = SD.open("/boot.mjpeg", FILE_READ);
}

void mediaStepVideoFrame() {
    if (!g_vid_canvas || !g_vid_file) return;
    uint32_t now = millis();
    if (now - g_last_vid_ms < 66) return;
    g_last_vid_ms = now;
    if (decodeNextMjpegFrame(g_vid_file)) {
        lv_obj_invalidate(g_vid_canvas);
    }
}
"""


def _gen_nav_maps_h() -> str:
    return """#pragma once
#include <Arduino.h>
#include <lvgl.h>

void navMapsBegin();
void navAttachCanvas(lv_obj_t* parent, int w, int h);
void navUpdateAndRender();
void navSetPhoneTurn(const String& turn, const String& dist, float lat, float lon);
String navGetBannerText();
"""


def _gen_nav_maps_cpp() -> str:
    return """#include "nav_maps.h"
#include "dash_config.h"
#include <SD.h>
#include <JPEGDEC.h>
#include <TinyGPSPlus.h>
#include <math.h>

static TinyGPSPlus gps;
static HardwareSerial gpsSerial(2);
static JPEGDEC mapJpeg;

static lv_obj_t* g_map_canvas = nullptr;
static uint16_t* g_map_buf = nullptr;
static int g_map_w = 0, g_map_h = 0;
static int g_tile_off_x = 0, g_tile_off_y = 0;
static uint8_t* g_tile_jpg = nullptr;

static String g_turn = "GPS Street Map Active";
static String g_dist = "Offline SD Tiles";
static double g_lat = MAPS_HOME_LAT;
static double g_lon = MAPS_HOME_LON;
static int    g_sats = 0;
static int    g_last_px = -99999, g_last_py = -99999;
static uint32_t g_last_draw_ms = 0;

static int mapTileDrawCb(JPEGDRAW *pDraw) {
    if (!g_map_buf) return 0;
    for (int r = 0; r < pDraw->iHeight; r++) {
        int dy = g_tile_off_y + pDraw->y + r;
        if (dy < 0 || dy >= g_map_h) continue;
        for (int c = 0; c < pDraw->iWidth; c++) {
            int dx = g_tile_off_x + pDraw->x + c;
            if (dx >= 0 && dx < g_map_w) {
                g_map_buf[dy * g_map_w + dx] = pDraw->pPixels[r * pDraw->iWidth + c];
            }
        }
    }
    return 1;
}

static void drawRedChevron(int cx, int cy) {
    if (!g_map_buf) return;
    for (int dy = -10; dy <= 10; dy++) {
        int half_w = (dy + 10) / 2;
        for (int dx = -half_w; dx <= half_w; dx++) {
            int px = cx + dx, py = cy + dy;
            if (px >= 0 && px < g_map_w && py >= 0 && py < g_map_h) {
                g_map_buf[py * g_map_w + px] = 0xF800; // Bright Red RGB565
            }
        }
    }
}

void navMapsBegin() {
    g_tile_jpg = (uint8_t*)heap_caps_malloc(65536, MALLOC_CAP_SPIRAM | MALLOC_CAP_8BIT);
    if (!g_tile_jpg) g_tile_jpg = (uint8_t*)malloc(65536);
    gpsSerial.begin(GPS_BAUD_RATE, SERIAL_8N1, GPS_UART_RX_PIN, GPS_UART_TX_PIN);
    Serial.printf("[MAPS] GPS UART2 ready (RX=%d) | Home %.4f, %.4f\\n", GPS_UART_RX_PIN, g_lat, g_lon);
}

void navAttachCanvas(lv_obj_t* parent, int w, int h) {
    if (g_map_buf) { free(g_map_buf); g_map_buf = nullptr; }
    g_map_w = w; g_map_h = h;
    size_t bytes = (size_t)w * (size_t)h * 2;
    g_map_buf = (uint16_t*)heap_caps_malloc(bytes, MALLOC_CAP_SPIRAM | MALLOC_CAP_8BIT);
    if (!g_map_buf) return;
    memset(g_map_buf, 0x08, bytes);
    g_map_canvas = lv_canvas_create(parent);
    lv_canvas_set_buffer(g_map_canvas, g_map_buf, w, h, LV_COLOR_FORMAT_RGB565);
    lv_obj_center(g_map_canvas);
    g_last_px = -99999;
}

void navSetPhoneTurn(const String& turn, const String& dist, float lat, float lon) {
    g_turn = turn;
    g_dist = dist;
    if (fabs(lat) > 0.1f && fabs(lon) > 0.1f) {
        g_lat = lat;
        g_lon = lon;
    }
    g_last_px = -99999;
}

void navUpdateAndRender() {
    while (gpsSerial.available()) {
        gps.encode(gpsSerial.read());
    }
    if (gps.location.isValid()) {
        g_lat = gps.location.lat();
        g_lon = gps.location.lng();
        g_sats = gps.satellites.value();
    }
    if (!g_map_canvas || !g_map_buf || !g_tile_jpg) return;

    uint32_t now = millis();
    if (now - g_last_draw_ms < 250) return;
    g_last_draw_ms = now;

    int z = MAPS_DEFAULT_ZOOM;
    double n = pow(2.0, z);
    double fx = ((g_lon + 180.0) / 360.0) * n;
    double lat_rad = g_lat * M_PI / 180.0;
    double fy = ((1.0 - log(tan(lat_rad) + 1.0 / cos(lat_rad)) / M_PI) / 2.0) * n;
    int tx = (int)floor(fx);
    int ty = (int)floor(fy);
    int off_x = (int)((fx - tx) * 256.0);
    int off_y = (int)((fy - ty) * 256.0);

    // Smoothly re-render whenever the wagon moves >= 4 map pixels (~15 ft)
    int world_px = tx * 256 + off_x;
    int world_py = ty * 256 + off_y;
    if (abs(world_px - g_last_px) < 4 && abs(world_py - g_last_py) < 4) return;
    g_last_px = world_px; g_last_py = world_py;

    memset(g_map_buf, 0x08, (size_t)g_map_w * (size_t)g_map_h * 2);

    // Composite 3x3 surrounding 256x256 dark street tiles from /maps/{z}/{x}/{y}.jpg on microSD
    char path[64];
    for (int dx = -1; dx <= 1; dx++) {
        for (int dy = -1; dy <= 1; dy++) {
            snprintf(path, sizeof(path), "/maps/%d/%d/%d.jpg", z, tx + dx, ty + dy);
            if (!SD.exists(path)) continue;
            File tf = SD.open(path, FILE_READ);
            if (!tf) continue;
            size_t sz = tf.size();
            if (sz > 0 && sz < 65536 && tf.read(g_tile_jpg, sz) == sz) {
                g_tile_off_x = (g_map_w / 2) - off_x + dx * 256;
                g_tile_off_y = (g_map_h / 2) - off_y + dy * 256;
                if (mapJpeg.openRAM(g_tile_jpg, sz, mapTileDrawCb)) {
                    mapJpeg.setPixelType(RGB565_LITTLE_ENDIAN);
                    mapJpeg.decode(0, 0, 0);
                    mapJpeg.close();
                }
            }
            tf.close();
        }
    }

    drawRedChevron(g_map_w / 2, g_map_h / 2);
    lv_obj_invalidate(g_map_canvas);
}

String navGetBannerText() {
    char buf[160];
    snprintf(buf, sizeof(buf), "%s | %s | GPS %d SAT (%.4f, %.4f)",
        g_turn.c_str(), g_dist.c_str(), g_sats, g_lat, g_lon);
    return String(buf);
}
"""


