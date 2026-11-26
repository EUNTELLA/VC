:: Created: 2026-11-26 10:49:25
@echo off
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0build_config.ps1"
start "" "index.html"
