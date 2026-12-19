#!/usr/bin/env sh
set -eu

USERDATA="$(spicetify path userdata)"
THEME_DIR="$USERDATA/Themes/SpicyDynamic"
EXT_FILE="$USERDATA/Extensions/spicy-dynamic.js"

spicetify config current_theme " " color_scheme " " extensions spicy-dynamic.js-
rm -rf "$THEME_DIR" "$EXT_FILE"
spicetify apply

echo "SpicyDynamic uninstalled."
