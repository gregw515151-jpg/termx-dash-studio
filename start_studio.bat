@echo off
title TermX Dash Studio - Holley Terminator X Max ESP32 Builder
cd /d "%~dp0"
echo Starting TermX Dash Studio on http://127.0.0.1:8765 ...
start "" http://127.0.0.1:8765
python studio_server.py
pause
