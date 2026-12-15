/* prefs.js - Preferences UI for Gemini Top Bar (GNOME 45–49 / ESM) */

import Adw from 'gi://Adw';
import Gtk from 'gi://Gtk';
import Gio from 'gi://Gio';
import { ExtensionPreferences } from 'resource:///org/gnome/Shell/Extensions/js/extensions/prefs.js';

export default class GeminiTopBarPreferences extends ExtensionPreferences {
    fillPreferencesWindow(window) {
        const settings = this.getSettings();

        const page = new Adw.PreferencesPage({
            title: 'General',
            icon_name: 'preferences-system-symbolic',
        });
        window.add(page);

        // --- Gemini Account / API Group ---
        const apiGroup = new Adw.PreferencesGroup({
            title: 'Gemini Account',
            description: 'Configure your Google Gemini API key and model.',
        });
        page.add(apiGroup);

        const apiKeyRow = new Adw.ActionRow({
            title: 'Gemini API Key',
            subtitle: 'Stored locally in GNOME settings (GSettings)',
        });
        const apiKeyEntry = new Gtk.PasswordEntry({
            show_peek_icon: true,
            valign: Gtk.Align.CENTER,
            hexpand: true,
            placeholder_text: 'AIza...',
        });
        apiKeyEntry.set_text(settings.get_string('api-key'));
        apiKeyEntry.connect('changed', () => {
            settings.set_string('api-key', apiKeyEntry.get_text().trim());
        });
        apiKeyRow.add_suffix(apiKeyEntry);
        apiKeyRow.activatable_widget = apiKeyEntry;
        apiGroup.add(apiKeyRow);

        const modelRow = new Adw.ActionRow({
            title: 'Model',
            subtitle: 'e.g. gemini-3.5-flash-lite, gemini-3.8-flash',
        });
        const modelEntry = new Gtk.Entry({
            valign: Gtk.Align.CENTER,
            hexpand: true,
        });
        settings.bind('model', modelEntry, 'text', Gio.SettingsBindFlags.DEFAULT);
        modelRow.add_suffix(modelEntry);
        modelRow.activatable_widget = modelEntry;
        apiGroup.add(modelRow);

        const sysPromptRow = new Adw.ActionRow({
            title: 'System Prompt',
            subtitle: 'Instruction guiding response style',
        });
        const sysPromptEntry = new Gtk.Entry({
            valign: Gtk.Align.CENTER,
            hexpand: true,
        });
        settings.bind('system-prompt', sysPromptEntry, 'text', Gio.SettingsBindFlags.DEFAULT);
        sysPromptRow.add_suffix(sysPromptEntry);
        sysPromptRow.activatable_widget = sysPromptEntry;
        apiGroup.add(sysPromptRow);

        const tempRow = new Adw.ActionRow({
            title: 'Temperature',
            subtitle: '0.0 (focused) to 2.0 (creative)',
        });
        const tempSpin = new Gtk.SpinButton({
            adjustment: new Gtk.Adjustment({
                lower: 0.0,
                upper: 2.0,
                step_increment: 0.1,
                page_increment: 0.5,
            }),
            digits: 1,
            valign: Gtk.Align.CENTER,
        });
        settings.bind('temperature', tempSpin, 'value', Gio.SettingsBindFlags.DEFAULT);
        tempRow.add_suffix(tempSpin);
        tempRow.activatable_widget = tempSpin;
        apiGroup.add(tempRow);

        const webSearchRow = new Adw.ActionRow({
            title: 'Real-Time Web Search',
            subtitle: 'Use Google Search grounding for live internet information',
        });
        const webSearchSwitch = new Gtk.Switch({
            valign: Gtk.Align.CENTER,
        });
        settings.bind('web-search', webSearchSwitch, 'active', Gio.SettingsBindFlags.DEFAULT);
        webSearchRow.add_suffix(webSearchSwitch);
        webSearchRow.activatable_widget = webSearchSwitch;
        apiGroup.add(webSearchRow);

        const webhookRow = new Adw.ActionRow({
            title: 'Webhook URL (Optional)',
            subtitle: 'POST prompt & response JSON to an external webhook',
        });
        const webhookEntry = new Gtk.Entry({
            valign: Gtk.Align.CENTER,
            hexpand: true,
            placeholder_text: 'https://...',
        });
        settings.bind('webhook-url', webhookEntry, 'text', Gio.SettingsBindFlags.DEFAULT);
        webhookRow.add_suffix(webhookEntry);
        webhookRow.activatable_widget = webhookEntry;
        apiGroup.add(webhookRow);

        // --- Top Bar Appearance Group ---
        const uiGroup = new Adw.PreferencesGroup({
            title: 'Top Bar Display',
            description: 'Customize how responses appear in the GNOME top header bar.',
        });
        page.add(uiGroup);

        const maxCharsRow = new Adw.ActionRow({
            title: 'Max Top Bar Characters',
            subtitle: 'Length of response shown directly in the top bar',
        });
        const maxCharsSpin = new Gtk.SpinButton({
            adjustment: new Gtk.Adjustment({
                lower: 12,
                upper: 150,
                step_increment: 1,
                page_increment: 5,
            }),
            valign: Gtk.Align.CENTER,
        });
        settings.bind('max-panel-chars', maxCharsSpin, 'value', Gio.SettingsBindFlags.DEFAULT);
        maxCharsRow.add_suffix(maxCharsSpin);
        maxCharsRow.activatable_widget = maxCharsSpin;
        uiGroup.add(maxCharsRow);

        const positions = ['left', 'center', 'right'];
        const posRow = new Adw.ActionRow({
            title: 'Top Bar Position',
            subtitle: 'Where the widget appears in the top panel',
        });
        const posModel = Gtk.StringList.new(['Left', 'Center', 'Right']);
        const posDropDown = new Gtk.DropDown({
            model: posModel,
            valign: Gtk.Align.CENTER,
        });
        const currentPos = settings.get_string('panel-position');
        const currentIdx = positions.indexOf(currentPos);
        posDropDown.set_selected(currentIdx >= 0 ? currentIdx : 2);
        posDropDown.connect('notify::selected', () => {
            const idx = posDropDown.get_selected();
            if (idx >= 0 && idx < positions.length)
                settings.set_string('panel-position', positions[idx]);
        });
        posRow.add_suffix(posDropDown);
        posRow.activatable_widget = posDropDown;
        uiGroup.add(posRow);

        const historyRow = new Adw.ActionRow({
            title: 'Conversation History Limit',
            subtitle: 'Number of recent messages kept as context',
        });
        const historySpin = new Gtk.SpinButton({
            adjustment: new Gtk.Adjustment({
                lower: 2,
                upper: 40,
                step_increment: 2,
                page_increment: 4,
            }),
            valign: Gtk.Align.CENTER,
        });
        settings.bind('max-history', historySpin, 'value', Gio.SettingsBindFlags.DEFAULT);
        historyRow.add_suffix(historySpin);
        historyRow.activatable_widget = historySpin;
        uiGroup.add(historyRow);

        const themes = ['auto', 'dark', 'light'];
        const themeRow = new Adw.ActionRow({
            title: 'Popup Theme',
            subtitle: 'Follow Ubuntu dark/light mode or force a theme',
        });
        const themeModel = Gtk.StringList.new(['Auto (System)', 'Dark', 'Light']);
        const themeDropDown = new Gtk.DropDown({
            model: themeModel,
            valign: Gtk.Align.CENTER,
        });
        const currentTheme = settings.get_string('theme');
        const themeIdx = themes.indexOf(currentTheme);
        themeDropDown.set_selected(themeIdx >= 0 ? themeIdx : 0);
        themeDropDown.connect('notify::selected', () => {
            const idx = themeDropDown.get_selected();
            if (idx >= 0 && idx < themes.length)
                settings.set_string('theme', themes[idx]);
        });
        themeRow.add_suffix(themeDropDown);
        themeRow.activatable_widget = themeDropDown;
        uiGroup.add(themeRow);
    }
}
