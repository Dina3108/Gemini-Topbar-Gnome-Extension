# Gemini Topbar GNOME Extension

A fast, lightweight GNOME Shell extension for **Ubuntu 22.04 – 26.04+ (GNOME 42 – 49)** that lets you chat with Google Gemini directly from your top header bar, stream responses in real time, and display the latest answer right in the panel.

## Screenshots

| Dark Mode (Top Bar Popup) | Light Mode (Popup Chat) |
| :---: | :---: |
| ![Gemini Topbar Dark Mode](assets/dark-mode-v3.jpg) | ![Gemini Topbar Light Mode](assets/light-mode-v3.jpg) |

## Features
- **Top Header Bar Response**: Displays the latest Gemini reply directly in the GNOME top panel (with configurable max character length and live `Thinking... Xs` timer).
- **Real-Time Streaming**: Streams responses word-by-word via Gemini SSE (`streamGenerateContent`), with elapsed response time (`e.g. 2.8s`) and a `Copy` button on every response.
- **Real-Time Web Search & Webhooks**: Built-in `Web: On/Off` toggle using Google Search grounding (with automatic live web fallback) plus optional webhook notifications.
- **Dark & Light Mode**: Automatically follows your Ubuntu system theme or switches manually (`Auto` / `Dark` / `Light`) using the `Saira` font family.
- **Prompt History**: Press `↑` / `↓` in the input box to recall previous prompts.
- **Wayland Hot Reload**: Includes `reload.sh` (`core.js` dynamic loader) so UI, CSS, and code updates reload in 0.5s without logging out.

## Installation

```bash
git clone https://github.com/Dina3108/Gemini-Topbar-Gnome-Extension.git
cd Gemini-Topbar-Gnome-Extension
chmod +x install.sh reload.sh
./install.sh
```

Then restart GNOME Shell once (`Alt+F2` → `r` → `Enter` on X11, or log out and back in on Wayland).

## Configure Your Gemini API Key

```bash
gnome-extensions prefs gemini-topbar@dinakar3108
```

Or click **Gemini** in the top bar → **Settings**.

## Reload Changes (Without Logging Out on Wayland)

```bash
./reload.sh
```
