@echo off
setlocal

set "SRC=C:\Users\pmpiy\Documents\Codex\2026-04-25"
set "DST=C:\Users\pmpiy\Documents\Codex\buy & sell"

cd /d "C:\Users\pmpiy\Documents\Codex"

:retry
powershell -NoProfile -ExecutionPolicy Bypass -Command "if (-not (Test-Path -LiteralPath '%DST%')) { try { Move-Item -LiteralPath '%SRC%' -Destination '%DST%' -ErrorAction Stop; exit 0 } catch { exit 1 } } else { exit 0 }"
if errorlevel 1 (
  timeout /t 2 /nobreak >nul
  goto retry
)

endlocal
