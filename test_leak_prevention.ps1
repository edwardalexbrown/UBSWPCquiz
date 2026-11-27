# test_leak_prevention.ps1
$ErrorActionPreference = "Stop"

Write-Host "Verifying leak prevention and squad filtering in quiz questions..."

$appJs = Get-Content -Raw -Path "C:\Users\edwar\.gemini\antigravity\scratch\bristol-waterpolo-quiz\app.js"

# 1. squadMatchesActive helper exists
if ($appJs -match "function squadMatchesActive\(") {
    Write-Host "PASS: squadMatchesActive helper is defined" -ForegroundColor Green
} else {
    Write-Error "FAIL: squadMatchesActive helper missing"
}

# 2. generateMatchTriviaQuestion checks squadMatchesActive
if ($appJs -match "function generateMatchTriviaQuestion\(\)\s*\{[\s\S]*?squadMatchesActive\(m\.team\)") {
    Write-Host "PASS: generateMatchTriviaQuestion filters by squadMatchesActive" -ForegroundColor Green
} else {
    Write-Error "FAIL: generateMatchTriviaQuestion does not filter by active squad"
}

# 3. generateTeamGoalDifferentialQuestion checks squadMatchesActive
if ($appJs -match "function generateTeamGoalDifferentialQuestion\(\)\s*\{[\s\S]*?squadMatchesActive\(d\.team\)") {
    Write-Host "PASS: generateTeamGoalDifferentialQuestion filters by squadMatchesActive" -ForegroundColor Green
} else {
    Write-Error "FAIL: generateTeamGoalDifferentialQuestion does not filter by active squad"
}

# 4. generateTeamRecordQuestion checks squadMatchesActive
if ($appJs -match "function generateTeamRecordQuestion\(\)\s*\{[\s\S]*?squadMatchesActive\(s\.team\)") {
    Write-Host "PASS: generateTeamRecordQuestion filters by squadMatchesActive" -ForegroundColor Green
} else {
    Write-Error "FAIL: generateTeamRecordQuestion does not filter by active squad"
}

# 5. generateScoreBuilderQuestion checks squadMatchesActive
if ($appJs -match "function generateScoreBuilderQuestion\(\)\s*\{[\s\S]*?squadMatchesActive\(m\.team\)") {
    Write-Host "PASS: generateScoreBuilderQuestion filters by squadMatchesActive" -ForegroundColor Green
} else {
    Write-Error "FAIL: generateScoreBuilderQuestion does not filter by active squad"
}

# 6. generateSquadSeasonWinRateQuestion guards gender
if ($appJs -match "getSquadGender\(t1\.name\) !== getSquadGender\(t2\.name\)") {
    Write-Host "PASS: generateSquadSeasonWinRateQuestion strictly isolates genders" -ForegroundColor Green
} else {
    Write-Error "FAIL: squad season win rate cross-gender guard missing"
}

Write-Host "ALL CHECKS PASSED!" -ForegroundColor Green
