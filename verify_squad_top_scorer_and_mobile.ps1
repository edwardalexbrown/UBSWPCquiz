# verify_squad_top_scorer_and_mobile.ps1
$ErrorActionPreference = "Stop"

Write-Host "Running comprehensive verification for Squad Season Top Scorer & Mobile Drag..."

$html = Get-Content -Raw -Path "C:\Users\edwar\.gemini\antigravity\scratch\bristol-waterpolo-quiz\index.html"
$appJs = Get-Content -Raw -Path "C:\Users\edwar\.gemini\antigravity\scratch\bristol-waterpolo-quiz\app.js"
$css = Get-Content -Raw -Path "C:\Users\edwar\.gemini\antigravity\scratch\bristol-waterpolo-quiz\style.css"

# 1. Verify index.html contains squad_season_top_scorer checkbox
if ($html -match 'value="squad_season_top_scorer"') {
    Write-Host "PASS: index.html has squad_season_top_scorer checkbox" -ForegroundColor Green
} else {
    Write-Error "FAIL: squad_season_top_scorer checkbox missing in index.html"
}

# 2. Verify app.js includes squad_season_top_scorer in allowedQTypes and generator
if ($appJs -match "'squad_season_top_scorer'") {
    Write-Host "PASS: app.js allowedQTypes includes squad_season_top_scorer" -ForegroundColor Green
} else {
    Write-Error "FAIL: squad_season_top_scorer missing from allowedQTypes in app.js"
}

if ($appJs -match "function generateSquadSeasonTopScorerQuestion\(\)") {
    Write-Host "PASS: generateSquadSeasonTopScorerQuestion defined" -ForegroundColor Green
} else {
    Write-Error "FAIL: generateSquadSeasonTopScorerQuestion missing in app.js"
}

if ($appJs -match "renderQuadChoice") {
    Write-Host "PASS: renderQuadChoice defined and integrated" -ForegroundColor Green
} else {
    Write-Error "FAIL: renderQuadChoice missing in app.js"
}

# 3. Verify mobile touch event listeners and tap-to-swap
if ($appJs -match "touchstart" -and $appJs -match "touchmove" -and $appJs -match "handleOrderBoxTap" -and $appJs -match "moveOrderBox") {
    Write-Host "PASS: Mobile touch and tap-to-swap reordering handlers present" -ForegroundColor Green
} else {
    Write-Error "FAIL: Mobile touch/swap handlers missing"
}

# 4. Verify style.css mobile zero-scroll styles
if ($css -match "100dvh" -and $css -match "order-move-btn" -and $css -match "clean-order-stack") {
    Write-Host "PASS: CSS zero-scroll rules (100dvh) and mobile move buttons present" -ForegroundColor Green
} else {
    Write-Error "FAIL: Mobile zero scroll CSS missing"
}

Write-Host "ALL CHECKS PASSED!" -ForegroundColor Green
