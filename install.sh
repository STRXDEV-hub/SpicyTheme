#!/usr/bin/env sh
set -eu

if ! command -v spicetify >/dev/null 2>&1; then
    echo "Error: spicetify CLI not found in PATH." >&2
    exit 1
fi

USERDATA="$(spicetify path userdata)"
THEME_DIR="$USERDATA/Themes/SpicyDynamic"
EXT_DIR="$USERDATA/Extensions"
REPO_RAW="https://raw.githubusercontent.com/STRXDEV-hub/spicy-dynamic-theme/main"

mkdir -p "$THEME_DIR" "$EXT_DIR"

echo "Downloading SpicyDynamic files..."
for f in user.css color.ini manifest.json; do
    curl -fsSL "$REPO_RAW/$f" -o "$THEME_DIR/$f"
done
curl -fsSL "$REPO_RAW/spicy-dynamic.js" -o "$EXT_DIR/spicy-dynamic.js"

echo "Configuring Spicetify..."
spicetify config current_theme SpicyDynamic color_scheme SpicyDark inject_css 1 replace_colors 1
spicetify config extensions default-dynamic.js-
spicetify config extensions Vibrant.min.js-
spicetify config extensions spicy-dynamic.js
spicetify apply

echo "SpicyDynamic installed and applied!"
