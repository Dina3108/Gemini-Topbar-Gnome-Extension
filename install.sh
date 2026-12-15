#!/usr/bin/env bash
set -euo pipefail

UUID="gemini-topbar@dinakar3108"
SRC_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
DEST_DIR="$HOME/.local/share/gnome-shell/extensions/$UUID"

echo "Compiling GSettings schema..."
glib-compile-schemas "$SRC_DIR/schemas"

echo "Linking extension to $DEST_DIR..."
mkdir -p "$HOME/.local/share/gnome-shell/extensions"
rm -rf "$HOME/.local/share/gnome-shell/extensions/chatgpt-topbar@dinakar3108" "$DEST_DIR"
ln -sfn "$SRC_DIR" "$DEST_DIR"

echo "Enabling extension..."
gnome-extensions enable "$UUID" || true

echo ""
echo "Done! Next steps:"
echo "1. Restart GNOME Shell:"
echo "   - On X11: press Alt+F2, type 'r', and press Enter."
echo "   - On Wayland: log out and log back in."
echo "2. Open extension settings to add your Gemini API key:"
echo "   gnome-extensions prefs $UUID"

