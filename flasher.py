"""
ESP32 Toolchain Manager, COM Port Scanner & One-Click USB Flasher
=================================================================
Handles:
  - Detecting Windows COM ports (ESP32-S3 Native USB, CP210x, CH340, FTDI)
  - Checking / one-click installing PlatformIO + pyserial + esptool
  - Streaming real-time build (`pio run`) and USB upload (`pio run -t upload`) logs
"""

import asyncio
import shutil
import subprocess
import sys
from pathlib import Path
from typing import AsyncIterator, Dict, Any, List


def find_pio_executable() -> str | None:
    """Locate PlatformIO CLI either on PATH or alongside current Python Scripts folder."""
    found = shutil.which("pio") or shutil.which("platformio")
    if found:
        return found
    py_dir = Path(sys.executable).parent
    for candidate in [
        py_dir / "Scripts" / "pio.exe",
        py_dir / "pio.exe",
        Path.home() / ".platformio" / "penv" / "Scripts" / "pio.exe",
    ]:
        if candidate.exists():
            return str(candidate)
    return None


def get_toolchain_status() -> Dict[str, Any]:
    pio = find_pio_executable()
    has_serial = False
    has_esptool = False
    try:
        import serial  # noqa
        has_serial = True
    except Exception:
        pass
    try:
        import esptool  # noqa
        has_esptool = True
    except Exception:
        pass
    return {
        "python": sys.executable,
        "pio_installed": pio is not None,
        "pio_path": pio,
        "pyserial_installed": has_serial,
        "esptool_installed": has_esptool,
        "ready_to_flash": pio is not None,
    }


def list_serial_ports() -> List[Dict[str, Any]]:
    """Detect connected Windows COM ports (uses pyserial if installed, else PowerShell WMI fallback)."""
    ports: List[Dict[str, Any]] = []
    try:
        import serial.tools.list_ports as lp
        for p in lp.comports():
            desc = p.description or ""
            is_esp = any(
                k in desc.upper()
                for k in ("ESP32", "JTAG", "CP210", "CH340", "CH910", "SILABS", "USB SERIAL", "FTDI")
            )
            ports.append({
                "port": p.device,
                "description": desc,
                "hwid": p.hwid or "",
                "likely_esp32": is_esp,
            })
        return sorted(ports, key=lambda x: (not x["likely_esp32"], x["port"]))
    except Exception:
        pass

    # Fallback via Windows PowerShell CIM query (works even before pyserial is installed!)
    try:
        cmd = [
            "powershell",
            "-NoProfile",
            "-Command",
            "Get-CimInstance Win32_PnPEntity | Where-Object { $_.Name -match '\\(COM\\d+\\)' } | "
            "Select-Object Name, DeviceID | ConvertTo-Json -Compress",
        ]
        res = subprocess.run(cmd, capture_output=True, text=True, timeout=5)
        if res.returncode == 0 and res.stdout.strip():
            import json, re
            data = json.loads(res.stdout)
            if isinstance(data, dict):
                data = [data]
            for item in data:
                name = item.get("Name", "")
                m = re.search(r"\((COM\d+)\)", name)
                if m:
                    is_esp = any(
                        k in name.upper()
                        for k in ("ESP32", "JTAG", "CP210", "CH340", "CH910", "SILABS", "USB SERIAL", "FTDI")
                    )
                    ports.append({
                        "port": m.group(1),
                        "description": name,
                        "hwid": item.get("DeviceID", ""),
                        "likely_esp32": is_esp,
                    })
    except Exception:
        pass
    return sorted(ports, key=lambda x: (not x["likely_esp32"], x["port"]))


async def stream_command(cmd: List[str], cwd: Path | None = None) -> AsyncIterator[str]:
    """Run a subprocess asynchronously and yield combined stdout/stderr lines."""
    yield f"$ {' '.join(cmd)}\n"
    try:
        proc = await asyncio.create_subprocess_exec(
            *cmd,
            cwd=str(cwd) if cwd else None,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.STDOUT,
        )
        assert proc.stdout is not None
        while True:
            line = await proc.stdout.readline()
            if not line:
                break
            yield line.decode("utf-8", errors="replace")
        rc = await proc.wait()
        yield f"\n[EXIT CODE: {rc}]\n"
    except Exception as exc:
        yield f"\n[ERROR] {exc}\n"


async def install_toolchain_stream() -> AsyncIterator[str]:
    """Install PlatformIO + pyserial + esptool via pip."""
    cmd = [sys.executable, "-m", "pip", "install", "--upgrade", "platformio", "pyserial", "esptool"]
    async for chunk in stream_command(cmd):
        yield chunk


async def build_or_flash_stream(project_dir: Path, upload: bool = False, com_port: str | None = None) -> AsyncIterator[str]:
    pio = find_pio_executable()
    if not pio:
        yield "[ERROR] PlatformIO (pio) is not installed yet. Click 'Install ESP32 Toolchain' first!\n"
        return
    if not (project_dir / "platformio.ini").exists():
        yield f"[ERROR] platformio.ini not found in {project_dir}. Click 'Generate Firmware' first.\n"
        return

    cmd = [pio, "run"]
    if upload:
        cmd += ["-t", "upload"]
        if com_port:
            cmd += ["--upload-port", com_port]

    async for chunk in stream_command(cmd, cwd=project_dir):
        yield chunk
