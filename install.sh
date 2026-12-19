#!/usr/bin/env sh
set -eu

if ! command -v spicetify >/dev/null 2>&1; then
    echo "Error: spicetify CLI not found in PATH." >&2
    exit 1
fi

USERDATA="$(spicetify path userdata)"
THEME_DIR="$USERDATA/Themes/SpicyTheme"
EXT_DIR="$USERDATA/Extensions"
REPO_RAW="https://raw.githubusercontent.com/STRXDEV-hub/SpicyTheme/main"

mkdir -p "$THEME_DIR" "$EXT_DIR"

echo "Downloading SpicyTheme files..."
for f in user.css color.ini manifest.json; do
    curl -fsSL "$REPO_RAW/$f" -o "$THEME_DIR/$f"
done
curl -fsSL "$REPO_RAW/spicy-theme.js" -o "$EXT_DIR/spicy-theme.js"

echo "Configuring Spicetify..."
spicetify config current_theme SpicyTheme color_scheme SpicyDark inject_css 1 replace_colors 1
spicetify config extensions default-dynamic.js-
spicetify config extensions Vibrant.min.js-
spicetify config extensions spicy-dynamic.js-
spicetify config extensions spicy-theme.js
spicetify apply

echo "SpicyTheme installed and applied!"
