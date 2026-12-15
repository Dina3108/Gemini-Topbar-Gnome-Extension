#!/usr/bin/env bash
set -euo pipefail

UUID="gemini-topbar@dinakar3108"
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

echo "Compiling GSettings schema..."
glib-compile-schemas "$DIR/schemas"

echo "Reloading $UUID..."
gnome-extensions disable "$UUID" || true
sleep 0.5
gnome-extensions enable "$UUID"

echo "Reload complete!"

