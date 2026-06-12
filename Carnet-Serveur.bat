@echo off
chcp 65001 >nul
title Carnet - Serveur
cd /d "%~dp0"

echo ===========================================
echo    CARNET - Demarrage du serveur
echo ===========================================
echo.

if not exist "node_modules" (
  echo Premiere utilisation : installation des dependances...
  call npm install
)
if not exist "server\node_modules" (
  echo Installation des dependances du serveur...
  call npm install --prefix server
  call npm run --prefix server generate
)

echo.
echo Le serveur va demarrer. LAISSEZ CETTE FENETRE OUVERTE.
echo Application : http://localhost:5173
echo Le navigateur s'ouvrira automatiquement dans quelques secondes.
echo Pour arreter le serveur : fermez cette fenetre.
echo.

start "" /b powershell -NoProfile -Command "Start-Sleep 7; Start-Process 'http://localhost:5173'"

call npm run dev

echo.
echo Le serveur s'est arrete.
pause
