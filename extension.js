/* extension.js - Hot-reloading loader for Gemini Top Bar (GNOME 42 / Wayland) */

'use strict';

const ByteArray = imports.byteArray;
const { GLib } = imports.gi;
const ExtensionUtils = imports.misc.extensionUtils;

const Me = ExtensionUtils.getCurrentExtension();

class HotReloadExtension {
    constructor() {
        this._instance = null;
    }

    enable() {
        const corePath = Me.dir.get_child('core.js').get_path();
        const [ok, bytes] = GLib.file_get_contents(corePath);
        if (!ok)
            throw new Error(`Failed to read ${corePath}`);

        const source = ByteArray.toString(bytes);
        const factory = new Function('imports', source);
        this._instance = factory(imports);
        this._instance.enable();
    }

    disable() {
        if (this._instance) {
            this._instance.disable();
            this._instance = null;
        }
    }
}

function init() {
    return new HotReloadExtension();
}
