@echo off
setlocal
cd /d "%~dp0"
python preview.py
if errorlevel 1 pause
