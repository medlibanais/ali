# GROW / PrayerLock: one-shot cloud wrap-up.
# Run from C:\Users\ASUS\Desktop\ali\PrayerLock :
#   powershell -ExecutionPolicy Bypass -File scripts\finish-deploy.ps1
#
# What it does (safe to run again):
#   1. Asks for the DB password, GROQ_API_KEY and FAL_KEY (hidden input, never echoed).
#   2. Makes fresh CRON_SECRET + AVATAR_WEBHOOK_SECRET and sets every function secret.
#   3. Links the cloud project and pushes every migration on main (0001 -> 0046).
#   4. Writes Vault secrets project_url / cron_secret / avatar_webhook_secret (cron + avatar webhook).
#   5. Deploys every Edge Function.
#   6. Backfills quest embeddings (semantic search).
#   7. Verifies the app: npm install, tsc, jest, web export (+ _redirects, .nojekyll).
#   8. Starts the Android dev build on EAS (needed for app lock + voice).
#   9. Opens the one manual page: Auth redirect URLs.

# Native tools print progress on stderr; Windows PowerShell 5.1 would turn that
# into errors under 'Stop', so failures are checked through exit codes instead.
$ErrorActionPreference = 'Continue'
$Ref = 'tdprdtnbcpuukiujbzvf'
$ProjectUrl = "https://$Ref.supabase.co"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root
$script:Problems = @()

function Step($msg) { Write-Host ''; Write-Host "=== $msg ===" -ForegroundColor Cyan }
function Ok($msg) { Write-Host "OK   $msg" -ForegroundColor Green }
function Warn($msg) { Write-Host "WARN $msg" -ForegroundColor Yellow; $script:Problems += $msg }
function Run($what) {
  # Runs a native command (script block) and stops on a non-zero exit code.
  & $what
  if ($LASTEXITCODE -ne 0) { throw "Failed: $what (exit $LASTEXITCODE)" }
}
function Read-Secret($prompt) {
  $s = Read-Host $prompt -AsSecureString
  $b = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($s)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($b) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($b) }
}
function New-RandomSecret {
  $bytes = New-Object byte[] 32
  [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  return (($bytes | ForEach-Object { $_.ToString('x2') }) -join '')
}
function Write-NoBom($path, $text) {
  [IO.File]::WriteAllText($path, $text, (New-Object Text.UTF8Encoding $false))
}
function SqlLit($s) { return "'" + ($s -replace "'", "''") + "'" }

if (-not (Test-Path 'supabase\migrations')) { throw "Run this from C:\Users\ASUS\Desktop\ali\PrayerLock" }

# ---------------------------------------------------------------- 1. inputs
Step '1/9 Secrets (typing is hidden; leave a key blank to keep the one already set)'
$DbPw = Read-Secret '>> PASTE Supabase DATABASE PASSWORD (Dashboard > Project Settings > Database)'
if ([string]::IsNullOrWhiteSpace($DbPw)) { throw 'The database password is required.' }
$Groq = Read-Secret '>> PASTE GROQ_API_KEY (console.groq.com/keys) or Enter to keep current'
$Fal = Read-Secret '>> PASTE FAL_KEY (fal.ai/dashboard/keys) or Enter to keep current'
$CronSecret = New-RandomSecret
$WebhookSecret = New-RandomSecret

# ---------------------------------------------------------------- CLI login
Step 'Supabase CLI login check'
Run { npm install --no-audit --no-fund --silent }
npx supabase projects list *> $null
if ($LASTEXITCODE -ne 0) {
  Write-Host 'A browser opens to log in to Supabase. Come back here after.'
  Run { npx supabase login }
}
Run { npx supabase link --project-ref $Ref -p $DbPw }
Ok 'linked to cloud project'

# ---------------------------------------------------------------- 2. function secrets
Step '2/9 Edge Function secrets'
$envFile = Join-Path $env:TEMP ('grow-secrets-' + [guid]::NewGuid().ToString('N') + '.env')
$lines = @("CRON_SECRET=$CronSecret", "AVATAR_WEBHOOK_SECRET=$WebhookSecret")
if (-not [string]::IsNullOrWhiteSpace($Groq)) { $lines += "GROQ_API_KEY=$Groq" }
if (-not [string]::IsNullOrWhiteSpace($Fal)) { $lines += "FAL_KEY=$Fal" }
try {
  Write-NoBom $envFile (($lines -join "`n") + "`n")
  Run { npx supabase secrets set --env-file $envFile --project-ref $Ref }
} finally { Remove-Item $envFile -Force -ErrorAction SilentlyContinue }
$names = @()
try { $names = (npx supabase secrets list --project-ref $Ref -o json | Out-String | ConvertFrom-Json) | ForEach-Object { $_.name } } catch { }
foreach ($n in 'GROQ_API_KEY', 'FAL_KEY', 'CRON_SECRET', 'AVATAR_WEBHOOK_SECRET') {
  if ($names -contains $n) { Ok "secret $n set" } else { Warn "secret $n is missing (run again and paste it)" }
}

# ---------------------------------------------------------------- 3. migrations
Step '3/9 Database migrations (all of main, incl. 0043-0046)'
Run { npx supabase db push --linked --include-all -p $DbPw --yes }
Ok 'migrations pushed'

# ---------------------------------------------------------------- 4. vault
Step '4/9 Vault secrets for cron jobs and avatar webhook'
$sqlFile = Join-Path $env:TEMP ('grow-vault-' + [guid]::NewGuid().ToString('N') + '.sql')
$vaultSql = @"
do `$`$
declare r record;
begin
  for r in select * from (values
      ('project_url', $(SqlLit $ProjectUrl)),
      ('cron_secret', $(SqlLit $CronSecret)),
      ('avatar_webhook_secret', $(SqlLit $WebhookSecret))
    ) as v(n, s)
  loop
    if exists (select 1 from vault.secrets where name = r.n) then
      perform vault.update_secret((select id from vault.secrets where name = r.n limit 1), r.s);
    else
      perform vault.create_secret(r.s, r.n);
    end if;
  end loop;
end
`$`$;
"@
try {
  Write-NoBom $sqlFile $vaultSql
  Run { npx supabase db query --linked -f $sqlFile }
} finally { Remove-Item $sqlFile -Force -ErrorAction SilentlyContinue }
npx supabase db query --linked "select name from vault.secrets where name in ('project_url','cron_secret','avatar_webhook_secret') order by name"
npx supabase db query --linked "select jobname, schedule from cron.job order by jobname"
Ok 'vault secrets written'

# ---------------------------------------------------------------- 5. functions
Step '5/9 Deploy every Edge Function'
Run { npx supabase functions deploy --project-ref $Ref --use-api }
Run { npx supabase functions list --project-ref $Ref }
Ok 'functions deployed'

# ---------------------------------------------------------------- 6. embeddings
Step '6/9 Semantic search backfill'
$anon = $null
if (Test-Path 'mobile\.env') {
  $m = Select-String -Path 'mobile\.env' -Pattern '^EXPO_PUBLIC_SUPABASE_ANON_KEY=(.+)$' | Select-Object -First 1
  if ($m) { $anon = $m.Matches[0].Groups[1].Value.Trim().Trim('"') }
}
if (-not $anon) { Warn 'mobile\.env has no EXPO_PUBLIC_SUPABASE_ANON_KEY; skipped the embeddings backfill' }
else {
  $headers = @{ apikey = $anon; Authorization = "Bearer $anon"; 'x-cron-secret' = $CronSecret; 'Content-Type' = 'application/json' }
  $done = $false
  for ($i = 1; $i -le 6 -and -not $done; $i++) {
    try {
      $r = Invoke-RestMethod -Uri "$ProjectUrl/functions/v1/generate-embeddings" -Method Post -Headers $headers -Body '{}' -TimeoutSec 150 -ErrorAction Stop
      Write-Host "pass $i : embedded=$($r.embedded) failed=$($r.failed) remaining=$($r.remaining)"
      if ([int]$r.remaining -le 0) { $done = $true }
    } catch { Warn "embeddings pass $i failed: $($_.Exception.Message)"; break }
  }
  if ($done) { Ok 'all quests embedded' }
}

# ---------------------------------------------------------------- 7. verify app
Step '7/9 Verify the app (tsc, jest, web export)'
Push-Location mobile
try {
  Run { npm install --no-audit --no-fund }
  Run { npx tsc --noEmit }
  Ok 'tsc: 0 errors'
  Run { npx jest --silent }
  Ok 'jest: all tests pass'
  if (Test-Path dist) { Remove-Item dist -Recurse -Force }
  Run { npx expo export -p web }
  if (-not (Test-Path 'dist\_redirects')) { Write-NoBom 'dist\_redirects' "/* /index.html 200`n" }
  if (-not (Test-Path 'dist\.nojekyll')) { Write-NoBom 'dist\.nojekyll' '' }
  if (Test-Path 'netlify.toml') { Copy-Item netlify.toml dist\netlify.toml -Force }
  if ((Test-Path 'dist\index.html') -and (Test-Path 'dist\_redirects') -and (Test-Path 'dist\.nojekyll')) {
    Ok 'web export ready in mobile\dist (drag it to Netlify)'
  } else { Warn 'web export is missing index.html, _redirects or .nojekyll' }
} finally { Pop-Location }

# ---------------------------------------------------------------- 8. android build
Step '8/9 Android dev build on EAS (runs in the cloud, link printed below)'
Push-Location mobile
try {
  npx eas-cli build -p android --profile development --non-interactive --no-wait
  if ($LASTEXITCODE -ne 0) { Warn 'EAS build did not start. Run: npx eas-cli login, then this step again from the mobile folder.' }
} finally { Pop-Location }

# ---------------------------------------------------------------- 9. manual
Step '9/9 The one manual step: Auth redirect URLs (password reset link)'
Write-Host 'A browser page opens. Under "Redirect URLs" make sure these two exist, then Save:'
Write-Host '   prayerlock://**' -ForegroundColor White
Write-Host '   https://<your-netlify-site>.netlify.app/**' -ForegroundColor White
Start-Process "https://supabase.com/dashboard/project/$Ref/auth/url-configuration"

Write-Host ''
if ($script:Problems.Count -eq 0) {
  Write-Host 'ALL DONE. The cloud is fully deployed and the app checks pass.' -ForegroundColor Green
} else {
  Write-Host 'DONE WITH WARNINGS:' -ForegroundColor Yellow
  $script:Problems | ForEach-Object { Write-Host " - $_" -ForegroundColor Yellow }
}
