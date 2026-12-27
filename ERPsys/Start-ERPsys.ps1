$ErrorActionPreference = "Stop"
Set-Location -Path $PSScriptRoot

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "   ERPsys - Launcher & Environment Setup  " -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""

# 1. Check .env & ensure JWT_ACCESS_SECRET is set
if (-not (Test-Path ".env")) {
  if (Test-Path ".env.example") {
    Copy-Item ".env.example" ".env"
    Write-Host "[!] Created .env from .env.example." -ForegroundColor Yellow
  } else {
    Write-Host "[X] Missing .env and .env.example!" -ForegroundColor Red
    Read-Host "Press Enter to exit"
    exit 1
  }
}

$envRaw = Get-Content ".env" -Raw
if ($envRaw -notmatch 'JWT_ACCESS_SECRET=' -or $envRaw -match 'replace-with-secure-random-secret') {
  $secret = node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"
  if ($LASTEXITCODE -eq 0 -and -not [string]::IsNullOrWhiteSpace($secret)) {
    if ($envRaw -match 'JWT_ACCESS_SECRET=') {
      $envRaw = $envRaw -replace 'JWT_ACCESS_SECRET="[^"]*"', "JWT_ACCESS_SECRET=`"$secret`""
      Set-Content -Path ".env" -Value $envRaw -NoNewline
    } else {
      Add-Content -Path ".env" -Value "`nJWT_ACCESS_SECRET=`"$secret`""
    }
    Write-Host "[OK] Generated strong JWT_ACCESS_SECRET in .env." -ForegroundColor Green
  }
}

# 2. Check node_modules
if (-not (Test-Path "node_modules")) {
  Write-Host "[*] Installing npm dependencies..." -ForegroundColor Yellow
  npm install
  if ($LASTEXITCODE -ne 0) {
    Write-Host "[X] npm install failed." -ForegroundColor Red
    Read-Host "Press Enter to exit"
    exit 1
  }
}

# 3. Ensure Docker Desktop is running
function Test-DockerReady {
  try {
    docker info *> $null
    return ($LASTEXITCODE -eq 0)
  } catch {
    return $false
  }
}

if (-not (Test-DockerReady)) {
  $dockerExe = "C:\Program Files\Docker\Docker\Docker Desktop.exe"
  if (Test-Path $dockerExe) {
    Write-Host "[*] Starting Docker Desktop..." -ForegroundColor Yellow
    Start-Process -FilePath $dockerExe
  } else {
    Write-Host "[!] Docker is not running and Docker Desktop.exe was not found at default path." -ForegroundColor Red
    Write-Host "    Please start Docker Desktop manually, then re-run this script." -ForegroundColor Yellow
    Read-Host "Press Enter to exit"
    exit 1
  }

  $maxWait = 90
  $waited = 0
  while (-not (Test-DockerReady)) {
    if ($waited -ge $maxWait) {
      Write-Host "[X] Timed out waiting for Docker Desktop to become ready." -ForegroundColor Red
      Read-Host "Press Enter to exit"
      exit 1
    }
    Start-Sleep -Seconds 3
    $waited += 3
    Write-Host "    Waiting for Docker engine... ($waited s)" -ForegroundColor DarkGray
  }
}
Write-Host "[OK] Docker Desktop is running." -ForegroundColor Green

# 4. Start PostgreSQL & Adminer containers
Write-Host "[*] Starting PostgreSQL & Adminer containers..." -ForegroundColor Yellow
docker compose up -d
if ($LASTEXITCODE -ne 0) {
  Write-Host "[X] docker compose up -d failed." -ForegroundColor Red
  Read-Host "Press Enter to exit"
  exit 1
}

# Wait for PostgreSQL health
Write-Host "[*] Waiting for PostgreSQL (localhost:5433)..." -ForegroundColor Yellow
$pgReady = $false
for ($i = 0; $i -lt 30; $i++) {
  docker exec erpsys_postgres pg_isready -U erpsys -d erpsys_db *> $null
  if ($LASTEXITCODE -eq 0) {
    $pgReady = $true
    break
  }
  Start-Sleep -Seconds 2
}
if (-not $pgReady) {
  Write-Host "[X] PostgreSQL did not become ready in time." -ForegroundColor Red
  Read-Host "Press Enter to exit"
  exit 1
}
Write-Host "[OK] PostgreSQL is ready." -ForegroundColor Green

# 5. Initialize schema (if empty), apply idempotent migration, RLS, and seed
$hasTenantTable = docker exec erpsys_postgres psql -U erpsys -d erpsys_db -tAc "SELECT to_regclass('public.""Tenant""');"
if ([string]::IsNullOrWhiteSpace($hasTenantTable)) {
  Write-Host "[*] First-time database setup: pushing Prisma schema..." -ForegroundColor Yellow
  npx prisma db push
}

$migrationPaths = @(
  (Join-Path $PSScriptRoot "prisma\migrations\20261205_security_and_integrity\migration.sql"),
  (Join-Path $PSScriptRoot "prisma\migrations\20261214_schedule_activities\migration.sql"),
  (Join-Path $PSScriptRoot "prisma\migrations\20261226_enterprise_platform_customer\migration.sql"),
  (Join-Path $PSScriptRoot "prisma\migrations\20261226_rls_role_permission\migration.sql"),
  (Join-Path $PSScriptRoot "prisma\migrations\20261226_customer_mfa_and_attachments\migration.sql"),
  (Join-Path $PSScriptRoot "prisma\migrations\20261227_perf_indexes_and_trgm\migration.sql"),
  (Join-Path $PSScriptRoot "prisma\migrations\20261228_outbox_events\migration.sql")
)
foreach ($migrationPath in $migrationPaths) {
  if (Test-Path $migrationPath) {
    Write-Host "[*] Applying migration: $migrationPath" -ForegroundColor Yellow
    Get-Content $migrationPath -Raw | docker exec -i erpsys_postgres psql -U erpsys -d erpsys_db | Out-Null
  }
}

$rlsPath = Join-Path $PSScriptRoot "prisma\rls_policies.sql"
if (Test-Path $rlsPath) {
  Write-Host "[*] Applying PostgreSQL RLS policies..." -ForegroundColor Yellow
  Get-Content $rlsPath -Raw | docker exec -i erpsys_postgres psql -U erpsys -d erpsys_db | Out-Null
}

Write-Host "[*] Running database seed (idempotent)..." -ForegroundColor Yellow
npm run db:seed
if ($LASTEXITCODE -ne 0) {
  Write-Host "[!] db:seed returned a warning/error. Check output above." -ForegroundColor Yellow
}
Write-Host "[*] Seeding comprehensive construction catalog (idempotent)..." -ForegroundColor Yellow
npm run db:seed:catalog
if ($LASTEXITCODE -ne 0) {
  Write-Host "[!] db:seed:catalog returned a warning/error. Check output above." -ForegroundColor Yellow
}

# 6. Start Next.js dev server in a new window if port 3000 is not already listening
$port3000InUse = (Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue)
if ($port3000InUse) {
  Write-Host "[OK] Next.js server is already running on http://localhost:3000" -ForegroundColor Green
} else {
  Write-Host "[*] Starting Next.js dev server in a new window..." -ForegroundColor Yellow
  Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$PSScriptRoot'; npm run dev"

  Write-Host "[*] Waiting for http://localhost:3000/api/health..." -ForegroundColor Yellow
  $appReady = $false
  for ($i = 0; $i -lt 30; $i++) {
    try {
      $resp = Invoke-WebRequest -Uri "http://localhost:3000/api/health" -UseBasicParsing -TimeoutSec 2
      if ($resp.StatusCode -eq 200) {
        $appReady = $true
        break
      }
    } catch {
      # keep waiting
    }
    Start-Sleep -Seconds 2
  }
  if ($appReady) {
    Write-Host "[OK] ERPsys server is up and healthy!" -ForegroundColor Green
  } else {
    Write-Host "[!] Server is still starting in the other window." -ForegroundColor Yellow
  }
}

# 7. Open browser
Write-Host ""
Write-Host "Opening ERPsys in your browser..." -ForegroundColor Cyan
Write-Host "  - App:     http://localhost:3000" -ForegroundColor White
Write-Host "  - Adminer: http://localhost:8080" -ForegroundColor White
Write-Host ""
Start-Process "http://localhost:3000"
