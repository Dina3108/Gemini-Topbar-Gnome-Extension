#!/usr/bin/env bash
set -euo pipefail

UUID="gemini-topbar@dinakar3108"
SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEST_DIR="$HOME/.local/share/gnome-shell/extensions/$UUID"

SHELL_VER="$(gnome-shell --version | awk '{print $3}' | cut -d. -f1)"
echo "Detected GNOME Shell major version: $SHELL_VER"

echo "Compiling GSettings schema..."
glib-compile-schemas "$SRC_DIR/schemas"

mkdir -p "$HOME/.local/share/gnome-shell/extensions"
rm -rf "$HOME/.local/share/gnome-shell/extensions/chatgpt-topbar@dinakar3108" "$DEST_DIR"

if [ "${SHELL_VER:-42}" -ge 45 ]; then
    echo "Installing GNOME 45+ (ESM) build to $DEST_DIR..."
    mkdir -p "$DEST_DIR/schemas"
    cp "$SRC_DIR/gnome-45-plus/extension.js" "$DEST_DIR/extension.js"
    cp "$SRC_DIR/gnome-45-plus/prefs.js" "$DEST_DIR/prefs.js"
    cp "$SRC_DIR/gnome-45-plus/metadata.json" "$DEST_DIR/metadata.json"
    cp "$SRC_DIR/stylesheet.css" "$DEST_DIR/stylesheet.css"
    cp "$SRC_DIR/schemas/org.gnome.shell.extensions.gemini-topbar.gschema.xml" "$DEST_DIR/schemas/"
    cp "$SRC_DIR/schemas/gschemas.compiled" "$DEST_DIR/schemas/"
else
    echo "Linking GNOME 42–44 build to $DEST_DIR..."
    ln -sfn "$SRC_DIR" "$DEST_DIR"
fi

echo "Enabling extension..."
gnome-extensions enable "$UUID" || true

echo ""
echo "Done! Next steps:"
echo "1. Restart GNOME Shell:"
echo "   - On X11: press Alt+F2, type 'r', and press Enter."
echo "   - On Wayland: log out and log back in once."
echo "2. Open extension settings to add your Gemini API key:"
echo "   gnome-extensions prefs $UUID"
