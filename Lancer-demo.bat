@echo off
REM Lance le Carnet de suivi en mode DEMO (demo.db, donnees de demonstration).
REM Vos vraies donnees (dev.db) ne sont pas touchees. Double-cliquez sur ce fichier.
pwsh -NoExit -ExecutionPolicy Bypass -File "%~dp0launch.ps1" -Demo
