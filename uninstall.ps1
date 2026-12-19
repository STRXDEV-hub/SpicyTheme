$ErrorActionPreference = "Stop"

$userdata = (spicetify path userdata).Trim()
$themeDir = Join-Path $userdata "Themes\SpicyDynamic"
$extFile = Join-Path $userdata "Extensions\spicy-dynamic.js"

spicetify config current_theme " " color_scheme " " extensions spicy-dynamic.js-
if (Test-Path $themeDir) { Remove-Item -Recurse -Force $themeDir }
if (Test-Path $extFile) { Remove-Item -Force $extFile }
spicetify apply

Write-Host "SpicyDynamic uninstalled." -ForegroundColor Green
