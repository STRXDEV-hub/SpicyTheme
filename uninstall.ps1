$ErrorActionPreference = "Stop"

$userdata = (spicetify path userdata).Trim()
$themeDir = Join-Path $userdata "Themes\SpicyTheme"
$extFile = Join-Path $userdata "Extensions\spicy-theme.js"

spicetify config current_theme " " color_scheme " " extensions spicy-theme.js-
if (Test-Path $themeDir) { Remove-Item -Recurse -Force $themeDir }
if (Test-Path $extFile) { Remove-Item -Force $extFile }
spicetify apply

Write-Host "SpicyTheme uninstalled." -ForegroundColor Green
