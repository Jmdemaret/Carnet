# launch.ps1 — Demarre le Carnet de suivi (front Vite + API Fastify) en local.
#
# Ne pas lancer directement : double-clique sur
#   Lancer-bulletin.bat  -> vraies donnees (dev.db)
#   Lancer-demo.bat      -> bac a sable (demo.db, donnees de demonstration)
param([switch]$Demo)

$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot

$db = if ($Demo) { "file:./demo.db" } else { "file:./dev.db" }
$env:DATABASE_URL = $db
if ([string]::IsNullOrEmpty($env:JWT_SECRET)) { $env:JWT_SECRET = "carnet-local-secret-change-me" }
$env:API_PORT = "3001"

Write-Host "=== Carnet de suivi - demarrage local ===" -ForegroundColor Green
Write-Host ("Base de donnees : {0}" -f $db) -ForegroundColor Cyan

# 1) Dependances (premiere fois seulement)
if (-not (Test-Path "node_modules")) { Write-Host "Installation des dependances (front)..."; npm install }
if (-not (Test-Path "server/node_modules")) { Write-Host "Installation des dependances (serveur)..."; npm install --prefix server }

# 2) Base de donnees : migrations ADDITIVES (jamais de reset). Le seed ne
#    s'applique QU'EN mode demo -> dev.db (vraies donnees) n'est jamais ecrase.
Push-Location server
try {
  npx prisma generate | Out-Null
  npx prisma migrate deploy
  if ($Demo) {
    Write-Host "Chargement des donnees de demo..."
    node prisma/seed.js
    # Enrichissement : classes supplementaires, horaire, presences, corriges.
    node prisma/seed-demo.js
  }
} finally { Pop-Location }

# 3) Ollama (necessaire pour la LECTURE des copies, Phase 1 & 2)
try {
  Invoke-WebRequest -UseBasicParsing "http://127.0.0.1:11434/api/tags" -TimeoutSec 2 | Out-Null
  Write-Host "Ollama : detecte (lecture des copies disponible)." -ForegroundColor Green
} catch {
  Write-Host "Ollama non detecte (port 11434)." -ForegroundColor Yellow
  Write-Host "  Le reste fonctionne, mais la LECTURE des copies echouera tant qu'Ollama" -ForegroundColor Yellow
  Write-Host "  n'est pas lance : 'ollama serve' puis 'ollama pull llama3.2-vision'." -ForegroundColor Yellow
}

# 4) Ouvre le navigateur des que le front repond
Start-Job {
  for ($i = 0; $i -lt 40; $i++) {
    try {
      Invoke-WebRequest -UseBasicParsing "http://127.0.0.1:5173" -TimeoutSec 1 | Out-Null
      Start-Process "http://127.0.0.1:5173"
      break
    } catch { Start-Sleep -Milliseconds 700 }
  }
} | Out-Null

if ($Demo) { Write-Host "Connexion demo : camille.lambert@carnet.be / carnet2026 (classe 3e B)" -ForegroundColor Cyan }
Write-Host "App : http://127.0.0.1:5173" -ForegroundColor Green
Write-Host "Ferme cette fenetre (ou Ctrl+C) pour tout arreter." -ForegroundColor Yellow

# 5) Lance front + API ensemble (bloque ; logs visibles dans cette fenetre)
npm run dev
