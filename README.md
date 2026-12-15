# Gemini Top Bar (GNOME 42 / Ubuntu 22.04)

A lightweight GNOME Shell extension for Ubuntu 22.04 (GNOME 42) that lets you chat with Google Gemini from your top bar and displays the latest response directly in the top header bar.

## Features
- **Top Header Bar Response**: Shows the latest Gemini reply directly in the top panel (configurable max character length).
- **Quick Popup Chat**: Click the top bar widget to open a chat popup with conversation history, prompt input (`Enter` to send), `Copy`, `Clear`, and `Settings`.
- **Configurable**: Set your Gemini API key, model (`gemini-2.5-flash`, `gemini-2.5-pro`, etc.), system prompt, temperature, history limit, and top bar position (`left`, `center`, `right`).

## Installation

```bash
cd gemini-topbar@dinakar3108
chmod +x install.sh
./install.sh
```

Then restart GNOME Shell:
- **X11**: Press `Alt + F2`, type `r`, and press `Enter`.
- **Wayland**: Log out and log back in.

## Configure Your Gemini API Key

```bash
gnome-extensions prefs gemini-topbar@dinakar3108
```

Or click the **Gemini** widget in the top bar and click **Settings**.

