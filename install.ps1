$ErrorActionPreference = "Stop"

$spicetifyCmd = Get-Command spicetify -ErrorAction SilentlyContinue
if (-not $spicetifyCmd) {
    Write-Error "Spicetify CLI not found in PATH. Install Spicetify first: https://spicetify.app"
    exit 1
}

$userdata = (spicetify path userdata).Trim()
$themeDir = Join-Path $userdata "Themes\SpicyDynamic"
$extDir = Join-Path $userdata "Extensions"
$repoRaw = "https://raw.githubusercontent.com/STRXDEV-hub/spicy-dynamic-theme/main"

New-Item -ItemType Directory -Force -Path $themeDir | Out-Null
New-Item -ItemType Directory -Force -Path $extDir | Out-Null

Write-Host "Downloading SpicyDynamic files..." -ForegroundColor Cyan
foreach ($f in @("user.css", "color.ini", "manifest.json")) {
    Invoke-WebRequest -UseBasicParsing "$repoRaw/$f" -OutFile (Join-Path $themeDir $f)
}
Invoke-WebRequest -UseBasicParsing "$repoRaw/spicy-dynamic.js" -OutFile (Join-Path $extDir "spicy-dynamic.js")

Write-Host "Configuring Spicetify..." -ForegroundColor Cyan
spicetify config current_theme SpicyDynamic color_scheme SpicyDark inject_css 1 replace_colors 1
spicetify config extensions default-dynamic.js-
spicetify config extensions Vibrant.min.js-
spicetify config extensions spicy-dynamic.js
spicetify apply

Write-Host "SpicyDynamic installed and applied!" -ForegroundColor Green
