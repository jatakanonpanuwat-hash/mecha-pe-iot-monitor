@echo off
rem run-dev.bat - start backend (:5000) and frontend (:3000) in separate windows (dev machine)
title MECHA PE IoT Monitor dev
cd /d "%~dp0"
if not exist backend\node_modules (
  echo Installing backend packages for the first time...
  pushd backend & call npm install & popd
)
if not exist frontend\node_modules (
  echo Installing frontend packages for the first time...
  pushd frontend & call npm install & popd
)
start "Monitor backend :5000 (close to stop)" cmd /k "cd /d %~dp0backend && npm run dev"
start "Monitor frontend :3000 (close to stop)" cmd /k "cd /d %~dp0frontend && npm start"
echo.
echo Backend : http://localhost:5000/MECHA-PE-IOT-MONITOR/api/health
echo Frontend: http://localhost:3000/MECHA-PE-IOT-MONITOR/
echo Close the two server windows to stop. If a port is busy, close the other program and run this file again.
echo.
pause
