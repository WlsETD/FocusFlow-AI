@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>&1
if not errorlevel 1 (
  node -e "fetch('http://127.0.0.1:8732/runtime-config.js',{signal:AbortSignal.timeout(1500)}).then(r=>r.text()).then(s=>process.exit(s.trim()==='window.focusFlowBackend = true;'?0:1)).catch(()=>process.exit(1))"
  if not errorlevel 1 (
    start "" "http://127.0.0.1:8732/"
    exit /b 0
  )
)
python preview.py
if errorlevel 1 pause
