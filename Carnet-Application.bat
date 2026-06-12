@echo off
chcp 65001 >nul
title Carnet - Application
powershell -NoProfile -Command "try { Invoke-WebRequest -Uri 'http://localhost:5173' -UseBasicParsing -TimeoutSec 3 | Out-Null; Start-Process 'http://localhost:5173' } catch { Write-Host ''; Write-Host 'Le serveur ne repond pas encore.' -ForegroundColor Yellow; Write-Host 'Lancez d''abord Carnet-Serveur.bat et attendez quelques secondes.' ; Start-Sleep 5 }"
