/* extension.js - Gemini Top Bar GNOME Shell Extension (Ubuntu 24.04+ / GNOME 45–49 ESM) */

import GObject from 'gi://GObject';
import St from 'gi://St';
import Clutter from 'gi://Clutter';
import GLib from 'gi://GLib';
import Gio from 'gi://Gio';
import Pango from 'gi://Pango';

import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import * as Main from 'resource:///org/gnome/shell/ui/main.js';
import * as PanelMenu from 'resource:///org/gnome/shell/ui/panelMenu.js';
import * as PopupMenu from 'resource:///org/gnome/shell/ui/popupMenu.js';
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

const ChatGPTIndicator = GObject.registerClass(
class GeminiIndicator extends PanelMenu.Button {
    _init(settings, openPrefsFn) {
        super._init(0.0, 'Gemini Top Bar');

        this._settings = settings;
        this._openPrefsFn = openPrefsFn;
        this._history = [];
        this._promptHistory = [];
        this._promptHistoryIndex = -1;
        this._draftPrompt = '';
        this._lastResponse = '';
        this._isLoading = false;
        this._idleFocusId = 0;
        this._scrollIdleId = 0;
        this._timerId = 0;
        this._requestStartUs = 0;
        this._lastElapsedText = '';
        this._copyTimers = new Set();
        this._activeProc = null;
        this._cancellable = null;

        // Top bar layout: icon + response label
        this._panelBox = new St.BoxLayout({
            style_class: 'panel-status-menu-box chatgpt-panel-box',
        });

        this._icon = new St.Icon({
            icon_name: 'user-available-symbolic',
            style_class: 'system-status-icon chatgpt-panel-icon',
        });

        this._panelLabel = new St.Label({
            text: 'Gemini',
            y_align: Clutter.ActorAlign.CENTER,
            style_class: 'chatgpt-panel-label',
        });
        this._panelLabel.clutter_text.ellipsize = Pango.EllipsizeMode.END;

        this._panelBox.add_child(this._icon);
        this._panelBox.add_child(this._panelLabel);
        this.add_child(this._panelBox);

        this._buildMenu();
        this._connectSettings();
        this._applyTheme();
        this._refreshPanelLabel();
    }

    _buildMenu() {
        // Header row with title and action buttons
        const headerItem = new PopupMenu.PopupBaseMenuItem({
            reactive: false,
            can_focus: false,
            style_class: 'gemini-header-item',
        });

        const headerBox = new St.BoxLayout({
            x_expand: true,
            style_class: 'chatgpt-header-box',
        });

        const titleLabel = new St.Label({
            text: 'Gemini',
            y_align: Clutter.ActorAlign.CENTER,
            x_expand: true,
            style_class: 'chatgpt-title-label',
        });

        const copyBtn = new St.Button({
            label: 'Copy',
            style_class: 'chatgpt-action-btn',
            can_focus: true,
        });
        copyBtn.connect('clicked', () => this._copyLastResponse());

        const clearBtn = new St.Button({
            label: 'Clear',
            style_class: 'chatgpt-action-btn',
            can_focus: true,
        });
        clearBtn.connect('clicked', () => this._clearChat());

        this._webBtn = new St.Button({
            label: 'Web',
            style_class: 'chatgpt-action-btn',
            can_focus: true,
        });
        this._webBtn.connect('clicked', () => {
            const cur = this._settings.get_boolean('web-search');
            this._settings.set_boolean('web-search', !cur);
        });

        this._themeBtn = new St.Button({
            label: 'Theme',
            style_class: 'chatgpt-action-btn',
            can_focus: true,
        });
        this._themeBtn.connect('clicked', () => this._cycleTheme());

        const prefsBtn = new St.Button({
            label: 'Settings',
            style_class: 'chatgpt-action-btn',
            can_focus: true,
        });
        prefsBtn.connect('clicked', () => {
            this.menu.close();
            this._openPrefsFn();
        });

        headerBox.add_child(titleLabel);
        headerBox.add_child(this._webBtn);
        headerBox.add_child(this._themeBtn);
        headerBox.add_child(copyBtn);
        headerBox.add_child(clearBtn);
        headerBox.add_child(prefsBtn);
        headerItem.add_child(headerBox);
        this.menu.addMenuItem(headerItem);

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        // Scrollable conversation history
        const historyItem = new PopupMenu.PopupBaseMenuItem({
            reactive: false,
            can_focus: false,
        });

        this._scrollView = new St.ScrollView({
            style_class: 'chatgpt-history-scroll',
            hscrollbar_policy: St.PolicyType.NEVER,
            vscrollbar_policy: St.PolicyType.ALWAYS,
            overlay_scrollbars: false,
            x_expand: true,
        });

        this._historyBox = new St.BoxLayout({
            vertical: true,
            x_expand: true,
            style_class: 'chatgpt-history-box',
        });

        if (this._scrollView.set_child) this._scrollView.set_child(this._historyBox); else this._scrollView.add_actor(this._historyBox);
        historyItem.add_child(this._scrollView);
        this.menu.addMenuItem(historyItem);

        // Initial welcome / API key check message
        this._renderEmptyState();

        this.menu.addMenuItem(new PopupMenu.PopupSeparatorMenuItem());

        // Input row: text entry + send button
        const inputItem = new PopupMenu.PopupBaseMenuItem({
            reactive: false,
            can_focus: false,
        });

        const inputBox = new St.BoxLayout({
            x_expand: true,
            style_class: 'chatgpt-input-box',
        });

        this._entry = new St.Entry({
            hint_text: 'Ask Gemini...',
            can_focus: true,
            x_expand: true,
            style_class: 'chatgpt-entry',
        });
        this._entry.clutter_text.connect('activate', () => this._onSend());
        this._entry.clutter_text.connect('key-press-event', (_actor, event) => {
            return this._onEntryKeyPress(event);
        });

        this._sendBtn = new St.Button({
            label: 'Send',
            can_focus: true,
            style_class: 'chatgpt-send-btn',
        });
        this._sendBtn.connect('clicked', () => this._onSend());

        inputBox.add_child(this._entry);
        inputBox.add_child(this._sendBtn);
        inputItem.add_child(inputBox);
        this.menu.addMenuItem(inputItem);

        // Focus the entry automatically when the popup opens
        this._menuOpenId = this.menu.connect('open-state-changed', (_menu, isOpen) => {
            if (isOpen) {
                this._stopResponseTimer();
        if (this._idleFocusId) {
                    GLib.source_remove(this._idleFocusId);
                    this._idleFocusId = 0;
                }
                this._idleFocusId = GLib.idle_add(GLib.PRIORITY_DEFAULT, () => {
                    this._idleFocusId = 0;
                    if (this._entry)
                        this._entry.grab_key_focus();
                    return GLib.SOURCE_REMOVE;
                });
            }
        });
    }

    _connectSettings() {
        this._settingsChangedId = this._settings.connect('changed', (_settings, key) => {
            if (key === 'max-panel-chars')
                this._refreshPanelLabel();
            if (key === 'api-key' && this._history.length === 0)
                this._renderEmptyState();
            if (key === 'theme')
                this._applyTheme();
            if (key === 'web-search')
                this._refreshWebButton();
        });
        this._refreshWebButton();

        try {
            this._ifaceSettings = new Gio.Settings({ schema: 'org.gnome.desktop.interface' });
            this._ifaceChangedId = this._ifaceSettings.connect('changed', (_s, key) => {
                if (key === 'color-scheme' || key === 'gtk-theme')
                    this._applyTheme();
            });
        } catch (_e) {
            this._ifaceSettings = null;
        }
    }

    _isSystemDark() {
        if (!this._ifaceSettings)
            return true;
        try {
            const scheme = this._ifaceSettings.get_string('color-scheme');
            if (scheme === 'prefer-dark')
                return true;
            if (scheme === 'prefer-light')
                return false;
        } catch (_e) {
            // Fallback to gtk-theme on older schemas
        }
        try {
            const gtkTheme = this._ifaceSettings.get_string('gtk-theme').toLowerCase();
            return gtkTheme.includes('dark');
        } catch (_e) {
            return true;
        }
    }

    _applyTheme() {
        const mode = this._settings.get_string('theme') || 'auto';
        const useDark = mode === 'dark' || (mode === 'auto' && this._isSystemDark());

        this.menu.box.remove_style_class_name('gemini-theme-dark');
        this.menu.box.remove_style_class_name('gemini-theme-light');
        this.menu.box.add_style_class_name(useDark ? 'gemini-theme-dark' : 'gemini-theme-light');

        if (this._themeBtn) {
            const labelMap = { auto: 'Auto', dark: 'Dark', light: 'Light' };
            this._themeBtn.set_label(labelMap[mode] || 'Auto');
        }
    }

    _refreshWebButton() {
        if (!this._webBtn)
            return;
        const enabled = this._settings.get_boolean('web-search');
        this._webBtn.set_label(enabled ? 'Web: On' : 'Web: Off');
    }

    _cycleTheme() {
        const order = ['auto', 'dark', 'light'];
        const current = this._settings.get_string('theme') || 'auto';
        const next = order[(order.indexOf(current) + 1) % order.length];
        this._settings.set_string('theme', next);
    }

    _renderEmptyState() {
        this._historyBox.destroy_all_children();
        const apiKey = this._settings.get_string('api-key').trim();
        const msg = apiKey
            ? 'Type a question below and press Enter. The latest answer will appear in the top bar.'
            : 'No Gemini API key configured yet. Click "Settings" above to add your API key.';

        const label = new St.Label({
            text: msg,
            style_class: 'chatgpt-empty-label',
            x_expand: true,
        });
        label.clutter_text.line_wrap = true;
        label.clutter_text.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
        this._historyBox.add_child(label);
    }

    _onEntryKeyPress(event) {
        const symbol = event.get_key_symbol();
        if (symbol === Clutter.KEY_Up) {
            if (this._promptHistory.length === 0)
                return Clutter.EVENT_PROPAGATE;
            if (this._promptHistoryIndex === -1) {
                this._draftPrompt = this._entry.get_text();
                this._promptHistoryIndex = this._promptHistory.length - 1;
            } else if (this._promptHistoryIndex > 0) {
                this._promptHistoryIndex--;
            }
            this._entry.set_text(this._promptHistory[this._promptHistoryIndex]);
            this._entry.clutter_text.set_cursor_position(-1);
            return Clutter.EVENT_STOP;
        }

        if (symbol === Clutter.KEY_Down) {
            if (this._promptHistoryIndex === -1)
                return Clutter.EVENT_PROPAGATE;
            this._promptHistoryIndex++;
            if (this._promptHistoryIndex >= this._promptHistory.length) {
                this._promptHistoryIndex = -1;
                this._entry.set_text(this._draftPrompt);
            } else {
                this._entry.set_text(this._promptHistory[this._promptHistoryIndex]);
            }
            this._entry.clutter_text.set_cursor_position(-1);
            return Clutter.EVENT_STOP;
        }

        return Clutter.EVENT_PROPAGATE;
    }

    _appendMessageWidget(role, text) {
        const isUser = role === 'user';
        const isError = role === 'error';

        const bubble = new St.BoxLayout({
            vertical: true,
            x_expand: true,
            style_class: isUser
                ? 'chatgpt-msg-user'
                : (isError ? 'chatgpt-msg-error' : 'chatgpt-msg-assistant'),
        });

        if (isError) {
            const roleLabel = new St.Label({
                text: 'Error',
                style_class: 'chatgpt-msg-role',
            });
            bubble.add_child(roleLabel);
        }

        const bodyLabel = new St.Label({
            text: text,
            x_expand: true,
            style_class: 'chatgpt-msg-body',
        });
        bodyLabel.clutter_text.line_wrap = true;
        bodyLabel.clutter_text.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
        bodyLabel.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;

        bubble.add_child(bodyLabel);

        if (role === 'assistant')
            this._attachCopyButton(bubble, () => text);

        this._historyBox.add_child(bubble);

        this._scrollToBottom();
    }

    _createStreamingBubble(useWebSearch) {
        const bubble = new St.BoxLayout({
            vertical: true,
            x_expand: true,
            style_class: 'chatgpt-msg-assistant',
        });

        const bodyLabel = new St.Label({
            text: useWebSearch ? 'Searching... (0s)' : 'Generating... (0s)',
            x_expand: true,
            style_class: 'chatgpt-msg-body',
        });
        bodyLabel.clutter_text.line_wrap = true;
        bodyLabel.clutter_text.line_wrap_mode = Pango.WrapMode.WORD_CHAR;
        bodyLabel.clutter_text.ellipsize = Pango.EllipsizeMode.NONE;

        bubble.add_child(bodyLabel);
        this._historyBox.add_child(bubble);
        this._scrollToBottom();

        return { bubble, bodyLabel };
    }

    _attachCopyButton(bubble, getTextFn, elapsedText = '') {
        const footerBox = new St.BoxLayout({
            x_expand: true,
            x_align: Clutter.ActorAlign.END,
            style_class: 'gemini-msg-footer',
        });
        if (elapsedText) {
            const timeLabel = new St.Label({
                text: elapsedText,
                y_align: Clutter.ActorAlign.CENTER,
                style_class: 'gemini-msg-time',
            });
            footerBox.add_child(timeLabel);
        }
        const copyBtn = new St.Button({
            label: 'Copy',
            can_focus: true,
            style_class: 'gemini-msg-copy-btn',
        });
        copyBtn.connect('clicked', () => {
            St.Clipboard.get_default().set_text(St.ClipboardType.CLIPBOARD, getTextFn());
            copyBtn.set_label('Copied');
            const tid = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 1200, () => {
                this._copyTimers.delete(tid);
                if (copyBtn && !copyBtn.is_finalized)
                    copyBtn.set_label('Copy');
                return GLib.SOURCE_REMOVE;
            });
            this._copyTimers.add(tid);
        });
        footerBox.add_child(copyBtn);
        bubble.add_child(footerBox);
    }

    _scrollToBottom() {
        if (this._scrollIdleId) {
            GLib.source_remove(this._scrollIdleId);
            this._scrollIdleId = 0;
        }
        this._scrollIdleId = GLib.idle_add(GLib.PRIORITY_DEFAULT_IDLE, () => {
            this._scrollIdleId = 0;
            const vscroll = this._scrollView.get_vscroll_bar();
            if (vscroll) {
                const adj = vscroll.get_adjustment();
                adj.set_value(adj.upper - adj.page_size);
            }
            return GLib.SOURCE_REMOVE;
        });
    }

    _refreshPanelLabel() {
        if (this._isLoading) {
            const secs = this._requestStartUs
                ? Math.floor((GLib.get_monotonic_time() - this._requestStartUs) / 1000000)
                : 0;
            this._panelLabel.set_text(`Thinking... ${secs}s`);
            return;
        }

        if (!this._lastResponse) {
            this._panelLabel.set_text('Gemini');
            return;
        }

        // Flatten newlines and extra whitespace for clean single-line top bar display
        const singleLine = this._lastResponse.replace(/\s+/g, ' ').trim();
        const maxChars = this._settings.get_int('max-panel-chars');

        if (singleLine.length > maxChars)
            this._panelLabel.set_text(`${singleLine.slice(0, maxChars - 1)}…`);
        else
            this._panelLabel.set_text(singleLine);
    }

    _onSend() {
        if (this._isLoading)
            return;

        const prompt = this._entry.get_text().trim();
        if (!prompt)
            return;

        const apiKey = this._settings.get_string('api-key').trim();
        if (!apiKey) {
            this._historyBox.destroy_all_children();
            this._appendMessageWidget('error', 'Missing Gemini API key. Click "Settings" to configure it.');
            this._lastResponse = 'API key missing';
            this._refreshPanelLabel();
            return;
        }

        if (this._history.length === 0)
            this._historyBox.destroy_all_children();

        this._entry.set_text('');
        this._promptHistory.push(prompt);
        this._promptHistoryIndex = -1;
        this._draftPrompt = '';

        this._history.push({ role: 'user', parts: [{ text: prompt }] });
        this._appendMessageWidget('user', prompt);

        // Trim history to configured max-history
        const maxHistory = this._settings.get_int('max-history');
        if (this._history.length > maxHistory)
            this._history = this._history.slice(this._history.length - maxHistory);

        const primaryModel = this._settings.get_string('model').trim() || 'gemini-3.5-flash-lite';
        const fallbackModels = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];
        const modelQueue = [primaryModel, ...fallbackModels.filter(m => m !== primaryModel)];

        const useWebSearch = this._settings.get_boolean('web-search');
        const streamTarget = this._createStreamingBubble(useWebSearch);
        this._startResponseTimer(streamTarget, useWebSearch);
        this._sendRequest(apiKey, prompt, useWebSearch, modelQueue, 0, streamTarget, '');
    }

    _startResponseTimer(streamTarget, useWebSearch) {
        this._stopResponseTimer();
        this._isLoading = true;
        this._requestStartUs = GLib.get_monotonic_time();
        this._lastElapsedText = '0.0s';

        this._timerId = GLib.timeout_add(GLib.PRIORITY_DEFAULT, 250, () => {
            if (!this._isLoading) {
                this._timerId = 0;
                return GLib.SOURCE_REMOVE;
            }
            const elapsedSec = (GLib.get_monotonic_time() - this._requestStartUs) / 1000000;
            const wholeSec = Math.floor(elapsedSec);
            this._lastElapsedText = `${elapsedSec.toFixed(1)}s`;
            this._refreshPanelLabel();

            if (streamTarget && streamTarget.bodyLabel && !streamTarget.bodyLabel.is_finalized) {
                const cur = streamTarget.bodyLabel.get_text();
                if (cur.startsWith('Searching...') || cur.startsWith('Generating...')) {
                    const prefix = useWebSearch ? 'Searching...' : 'Generating...';
                    streamTarget.bodyLabel.set_text(`${prefix} (${wholeSec}s)`);
                }
            }
            return GLib.SOURCE_CONTINUE;
        });
    }

    _stopResponseTimer() {
        if (this._timerId) {
            GLib.source_remove(this._timerId);
            this._timerId = 0;
        }
        if (this._requestStartUs) {
            const elapsedSec = (GLib.get_monotonic_time() - this._requestStartUs) / 1000000;
            this._lastElapsedText = `${elapsedSec.toFixed(1)}s`;
            this._requestStartUs = 0;
        }
        return this._lastElapsedText;
    }

    _popFailedUserTurn() {
        if (this._history.length > 0 && this._history[this._history.length - 1].role === 'user')
            this._history.pop();
    }

    _fetchLiveWebContext(query, onDone) {
        const q = encodeURIComponent(query);
        const newsUrl = `https://news.google.com/rss/search?q=${q}&hl=en&gl=IN&ceid=IN:en`;
        const ddgUrl = `https://lite.duckduckgo.com/lite/?q=${q}`;

        const runCurl = (targetUrl, cb) => {
            try {
                const p = Gio.Subprocess.new(
                    ['/usr/bin/curl', '-sSL', '-4', '--connect-timeout', '2', '--max-time', '3', '-A', 'Mozilla/5.0', targetUrl],
                    Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE
                );
                p.communicate_utf8_async(null, this._cancellable, (_p, res) => {
                    try {
                        const [ok, out] = p.communicate_utf8_finish(res);
                        cb(ok && out ? out : '');
                    } catch (_e) {
                        cb('');
                    }
                });
            } catch (_e) {
                cb('');
            }
        };

        let rssXml = '';
        let ddgHtml = '';
        let pending = 2;
        const finishBoth = () => {
            pending--;
            if (pending > 0)
                return;

            const items = [];
            const itemRe = /<item>[\s\S]*?<title>([\s\S]*?)<\/title>[\s\S]*?(?:<pubDate>([\s\S]*?)<\/pubDate>)?[\s\S]*?<\/item>/g;
            let m;
            while ((m = itemRe.exec(rssXml)) !== null && items.length < 6) {
                const title = m[1].replace(/<!\[CDATA\[|\]\]>/g, '').replace(/<[^>]+>/g, '').trim();
                const date = m[2] ? m[2].trim() : '';
                if (title)
                    items.push(date ? `- ${title} (${date})` : `- ${title}`);
            }

            const snippets = [];
            const snipRe = /class=['"]result-snippet['"][^>]*>([\s\S]*?)<\/td>/gi;
            let s;
            while ((s = snipRe.exec(ddgHtml)) !== null && snippets.length < 5) {
                const clean = s[1].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
                if (clean)
                    snippets.push(`- ${clean}`);
            }

            const sections = [];
            if (items.length > 0)
                sections.push(`Recent News:\n${items.join('\n')}`);
            if (snippets.length > 0)
                sections.push(`Web Results:\n${snippets.join('\n')}`);

            onDone(sections.join('\n\n'));
        };

        runCurl(newsUrl, (out) => {
            rssXml = out;
            finishBoth();
        });
        runCurl(ddgUrl, (out) => {
            ddgHtml = out;
            finishBoth();
        });
    }

    _sendRequest(apiKey, userPrompt, useWebSearch, modelQueue, modelIdx, streamTarget, extraWebContext, skipThinkingConfig = false) {
        this._isLoading = true;
        this._sendBtn.set_label('Send');
        this._sendBtn.reactive = false;
        this._refreshPanelLabel();

        const model = modelQueue[modelIdx] || 'gemini-3.5-flash-lite';
        const todayStr = new Date().toISOString().slice(0, 10);
        const systemPrompt = this._settings.get_string('system-prompt').trim();
        const plainInstruction = `Current date: ${todayStr}. Always respond in English unless the user explicitly asks for another language. Respond in plain text without markdown formatting such as **, *, ###, or //.`;
        const webInstruction = (useWebSearch || extraWebContext)
            ? ' Use Google Search or the provided live web search results to answer with up-to-date facts, news, and prices up to today.'
            : '';
        const fullSystemPrompt = (systemPrompt
            ? `${systemPrompt} ${plainInstruction}`
            : plainInstruction) + webInstruction;
        const temperature = this._settings.get_double('temperature');

        const generationConfig = {
            temperature: temperature,
        };
        if (!skipThinkingConfig && model.includes('2.5')) {
            generationConfig.thinkingConfig = {
                thinkingBudget: model.includes('pro') ? 128 : 0,
            };
        }

        const contents = this._history.map((turn, idx) => {
            if (extraWebContext && idx === this._history.length - 1 && turn.role === 'user') {
                return {
                    role: 'user',
                    parts: [{
                        text: `${turn.parts[0].text}\n\n[Live Web Search Results as of ${todayStr}]\n${extraWebContext}`,
                    }],
                };
            }
            return turn;
        });

        const body = {
            contents: contents,
            generationConfig: generationConfig,
            systemInstruction: {
                parts: [{ text: fullSystemPrompt }],
            },
        };
        if (useWebSearch)
            body.tools = [{ google_search: {} }];

        const url = `${GEMINI_API_BASE}/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`;
        const payload = JSON.stringify(body);

        if (this._cancellable) {
            this._cancellable.cancel();
            this._cancellable = null;
        }
        this._cancellable = new Gio.Cancellable();

        try {
            const proc = Gio.Subprocess.new(
                [
                    '/usr/bin/curl',
                    '-sS',
                    '-N',
                    '-4',
                    '--connect-timeout', '5',
                    '--max-time', '35',
                    '-H', 'Content-Type: application/json',
                    '-H', `x-goog-api-key: ${apiKey}`,
                    '-d', payload,
                    url,
                ],
                Gio.SubprocessFlags.STDOUT_PIPE | Gio.SubprocessFlags.STDERR_PIPE
            );
            this._activeProc = proc;

            const stdoutStream = new Gio.DataInputStream({
                base_stream: proc.get_stdout_pipe(),
            });

            let rawAccumulated = '';
            let nonSseBuffer = '';
            let lastCandidate = null;
            let groundingSources = [];

            const finishError = (errMsg) => {
                this._activeProc = null;
                this._isLoading = false;
                this._stopResponseTimer();
                this._sendBtn.set_label('Send');
                this._sendBtn.reactive = true;
                if (streamTarget && streamTarget.bubble && !streamTarget.bubble.is_finalized)
                    streamTarget.bubble.destroy();
                this._popFailedUserTurn();
                this._appendMessageWidget('error', errMsg);
                this._lastResponse = `Error: ${errMsg}`;
                this._refreshPanelLabel();
            };

            const readNextLine = () => {
                stdoutStream.read_line_async(GLib.PRIORITY_DEFAULT, this._cancellable, (stream, res) => {
                    let line;
                    try {
                        [line] = stream.read_line_finish_utf8(res);
                    } catch (e) {
                        if (e.matches(Gio.IOErrorEnum, Gio.IOErrorEnum.CANCELLED))
                            return;
                        finishError(`Stream error: ${e.message}`);
                        return;
                    }

                    if (line === null) {
                        // EOF reached: finalize or handle non-SSE error
                        this._activeProc = null;

                        if (rawAccumulated.trim()) {
                            let finalReply = this._cleanResponseText(rawAccumulated);
                            if (groundingSources.length > 0)
                                finalReply = `${finalReply}\n\nSources: ${groundingSources.join(' | ')}`;

                            this._isLoading = false;
                            const elapsedText = this._stopResponseTimer();
                            this._sendBtn.set_label('Send');
                            this._sendBtn.reactive = true;

                            streamTarget.bodyLabel.set_text(finalReply);
                            this._attachCopyButton(streamTarget.bubble, () => finalReply, elapsedText);
                            this._history.push({ role: 'model', parts: [{ text: finalReply }] });
                            this._lastResponse = finalReply;
                            this._refreshPanelLabel();
                            this._scrollToBottom();
                            this._notifyWebhook(userPrompt, finalReply, model);
                            return;
                        }

                        // No streamed data: check if API returned an error JSON
                        let statusCode = 0;
                        let errMsg = '';
                        try {
                            const errJson = JSON.parse(nonSseBuffer);
                            if (errJson.error) {
                                statusCode = errJson.error.code || 0;
                                errMsg = errJson.error.message || '';
                            }
                        } catch (_e) {
                            // Not JSON
                        }

                        if (statusCode === 400 && !skipThinkingConfig) {
                            this._sendRequest(apiKey, userPrompt, useWebSearch, modelQueue, modelIdx, streamTarget, extraWebContext, true);
                            return;
                        }

                        if ((statusCode === 400 || statusCode === 429 || !statusCode) && useWebSearch) {
                            this._fetchLiveWebContext(userPrompt, (webCtx) => {
                                this._sendRequest(apiKey, userPrompt, false, modelQueue, modelIdx, streamTarget, webCtx);
                            });
                            return;
                        }

                        if ((statusCode === 429 || statusCode === 404 || statusCode >= 500 || !statusCode) &&
                            modelIdx + 1 < modelQueue.length) {
                            this._sendRequest(apiKey, userPrompt, this._settings.get_boolean('web-search'), modelQueue, modelIdx + 1, streamTarget, extraWebContext);
                            return;
                        }

                        if (!errMsg) {
                            const reason = lastCandidate && lastCandidate.finishReason ? lastCandidate.finishReason : '';
                            errMsg = reason
                                ? `No text returned (reason: ${reason}).`
                                : (nonSseBuffer.trim() || 'Network request failed.');
                        } else if (statusCode) {
                            errMsg = `HTTP ${statusCode}: ${errMsg}`;
                        }

                        finishError(errMsg);
                        return;
                    }

                    const trimmed = line.trim();
                    if (trimmed.startsWith('data:')) {
                        const jsonStr = trimmed.slice(5).trim();
                        if (jsonStr && jsonStr !== '[DONE]') {
                            try {
                                const chunk = JSON.parse(jsonStr);
                                const candidate = chunk.candidates && chunk.candidates[0] ? chunk.candidates[0] : null;
                                if (candidate)
                                    lastCandidate = candidate;

                                const parts = candidate &&
                                    candidate.content &&
                                    candidate.content.parts
                                    ? candidate.content.parts
                                    : [];

                                const delta = parts
                                    .filter(p => p && !p.thought && p.text)
                                    .map(p => p.text)
                                    .join('');

                                if (delta) {
                                    rawAccumulated += delta;
                                    const cleaned = this._cleanResponseText(rawAccumulated);
                                    streamTarget.bodyLabel.set_text(cleaned);
                                    this._lastResponse = cleaned;
                                    this._refreshPanelLabel();
                                    this._scrollToBottom();
                                }

                                const chunks = candidate &&
                                    candidate.groundingMetadata &&
                                    candidate.groundingMetadata.groundingChunks
                                    ? candidate.groundingMetadata.groundingChunks
                                    : [];
                                if (chunks.length > 0) {
                                    const titles = chunks
                                        .map(c => (c && c.web && c.web.title ? c.web.title : ''))
                                        .filter(Boolean)
                                        .slice(0, 3);
                                    if (titles.length > 0)
                                        groundingSources = titles;
                                }
                            } catch (_e) {
                                // Ignore partial/malformed SSE chunk
                            }
                        }
                    } else if (trimmed) {
                        nonSseBuffer += `${line}\n`;
                    }

                    readNextLine();
                });
            };

            readNextLine();
        } catch (e) {
            this._isLoading = false;
            this._stopResponseTimer();
            this._sendBtn.set_label('Send');
            this._sendBtn.reactive = true;
            if (streamTarget && streamTarget.bubble && !streamTarget.bubble.is_finalized)
                streamTarget.bubble.destroy();
            this._popFailedUserTurn();
            const spawnErr = `Failed to run curl: ${e.message}`;
            this._appendMessageWidget('error', spawnErr);
            this._lastResponse = spawnErr;
            this._refreshPanelLabel();
        }
    }

    _notifyWebhook(prompt, response, model) {
        const webhookUrl = this._settings.get_string('webhook-url').trim();
        if (!webhookUrl)
            return;

        try {
            const payload = JSON.stringify({
                prompt: prompt,
                response: response,
                model: model,
                timestamp: new Date().toISOString(),
            });
            Gio.Subprocess.new(
                [
                    '/usr/bin/curl',
                    '-sS',
                    '-4',
                    '--max-time', '10',
                    '-H', 'Content-Type: application/json',
                    '-d', payload,
                    webhookUrl,
                ],
                Gio.SubprocessFlags.NONE
            );
        } catch (_e) {
            // Fire-and-forget webhook notification
        }
    }

    _cleanResponseText(text) {
        return text
            .replace(/\*\*/g, '')
            .replace(/__/g, '')
            .replace(/^[ \t]*#{1,6}[ \t]*/gm, '')
            .replace(/^[ \t]*\*[ \t]+/gm, '• ')
            .replace(/^[ \t]*-{3,}[ \t]*$/gm, '')
            .replace(/^[ \t]*\/\/[ \t]?/gm, '')
            .replace(/`/g, '')
            .replace(/\n{3,}/g, '\n\n')
            .trim();
    }

    _copyLastResponse() {
        if (!this._lastResponse)
            return;
        St.Clipboard.get_default().set_text(St.ClipboardType.CLIPBOARD, this._lastResponse);
    }

    _clearChat() {
        this._history = [];
        this._lastResponse = '';
        this._renderEmptyState();
        this._refreshPanelLabel();
    }

    destroy() {
        this._stopResponseTimer();
        if (this._idleFocusId) {
            GLib.source_remove(this._idleFocusId);
            this._idleFocusId = 0;
        }
        if (this._scrollIdleId) {
            GLib.source_remove(this._scrollIdleId);
            this._scrollIdleId = 0;
        }
        for (const tid of this._copyTimers)
            GLib.source_remove(tid);
        this._copyTimers.clear();
        if (this._settingsChangedId) {
            this._settings.disconnect(this._settingsChangedId);
            this._settingsChangedId = 0;
        }
        if (this._ifaceChangedId && this._ifaceSettings) {
            this._ifaceSettings.disconnect(this._ifaceChangedId);
            this._ifaceChangedId = 0;
        }
        this._ifaceSettings = null;
        if (this._menuOpenId) {
            this.menu.disconnect(this._menuOpenId);
            this._menuOpenId = 0;
        }
        if (this._cancellable) {
            this._cancellable.cancel();
            this._cancellable = null;
        }
        if (this._activeProc) {
            this._activeProc.force_exit();
            this._activeProc = null;
        }
        super.destroy();
    }
});

export default class GeminiTopBarExtension extends Extension {
    enable() {
        this._indicator = null;
        this._settings = this.getSettings();
        this._addIndicator();

        this._posChangedId = this._settings.connect('changed::panel-position', () => {
            this._removeIndicator();
            this._addIndicator();
        });
    }

    _addIndicator() {
        const position = this._settings.get_string('panel-position') || 'right';
        this._indicator = new ChatGPTIndicator(this._settings, () => this.openPreferences());
        Main.panel.addToStatusArea(this.uuid, this._indicator, 0, position);
    }

    _removeIndicator() {
        if (this._indicator) {
            this._indicator.destroy();
            this._indicator = null;
        }
    }

    disable() {
        if (this._posChangedId && this._settings) {
            this._settings.disconnect(this._posChangedId);
            this._posChangedId = 0;
        }
        this._removeIndicator();
        this._settings = null;
    }
}

