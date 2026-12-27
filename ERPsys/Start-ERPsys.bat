@echo off
cd /d "%~dp0"
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0Start-ERPsys.ps1"
if %ERRORLEVEL% NEQ 0 (
  echo.
  echo Failed to start ERPsys. Check the messages above.
  pause
)
