# SpicyDynamic

A clean-room rework of [JulienMaille/spicetify-dynamic-theme](https://github.com/JulienMaille/spicetify-dynamic-theme), redesigned and optimized with the blur engine, aesthetics, and motion feel of [Spikerko/spicy-lyrics](https://github.com/Spikerko/spicy-lyrics).

## Features

- **Offline Bundled `@kawarp/core` WebGL Blur** — Smooth Kawase blur + domain warping + dithering (`0.008`) compiled directly into `spicy-dynamic.js` (~110 KB). Zero CDN requests, zero `Vibrant.min.js`.
- **4 Background Modes** — Switch live between:
  - **Dynamic**: WebGL Kawarp fluid warp
  - **Static Blur**: Double-buffered overhang blur with Spicy Lyrics-style fade + scale settle (`1.035 → 1`)
  - **Color Wash**: Deep + highlight gradient wash derived from album art
  - **Off**: Clean dark minimal base
- **Music-Reactive Motion** — Ports Spicy Lyrics' `TrackMotion` & `MotionClock` with Spotify audio analysis so background speed and subtle zoom follow track energy and ease smoothly on pause.
- **Auto-Pause with Spicy Lyrics** — Automatically suspends our WebGL loop whenever Spicy Lyrics is open/fullscreen so two shaders never compete on the GPU. Also pauses Spotify's hidden NPV Canvas `<video>` when the window is minimized.
- **Pure Dark-Only Translucent UI** — Deep dark translucent panels, crisp subtle borders, zero fullscreen CSS `backdrop-filter` lag on scroll containers, and zero fragile hashed Spotify class names.
- **NPV Canvas Glow & Mask** — Gradient mask and subtle radial accent glow on the right Now Playing View panel.
- **Enhanced Player Bar** — Glassy bar, album cover ambient glow, accent progress bar, track-swap pulse, and optional album/release-year line.
- **Zen / Compact Mode** — Hides upgrade/promo clutter and softens idle navigation chrome.
- **Built-In Settings Panel** — Dark frosted glass modal with live preview, FPS cap (`15 / 30 / 60`), blur, saturation, brightness, vignette, motion intensity, and instant reset.

## Shortcuts & Controls

| Shortcut / Control | Action |
|---|---|
| `Ctrl+Shift+D` | Open / close SpicyDynamic Settings |
| `Alt+Z` | Toggle Zen / Compact Mode |
| Topbar sliders icon | Open SpicyDynamic Settings |
| Topbar expand icon | Toggle Zen Mode |
| Profile menu → `SpicyDynamic Settings` | Guaranteed fallback entry |

## Install

### Windows (PowerShell)

```powershell
Invoke-WebRequest -UseBasicParsing "https://raw.githubusercontent.com/STRXDEV-hub/spicy-dynamic-theme/main/install.ps1" | Invoke-Expression
```

### Linux / macOS (Bash)

```bash
curl -fsSL https://raw.githubusercontent.com/STRXDEV-hub/spicy-dynamic-theme/main/install.sh | sh
```

### Manual Install

1. Copy `user.css`, `color.ini`, and `manifest.json` into `<spicetify userdata>/Themes/SpicyDynamic/`.
2. Copy `spicy-dynamic.js` into `<spicetify userdata>/Extensions/spicy-dynamic.js`.
3. Run:
   ```bash
   spicetify config current_theme SpicyDynamic color_scheme SpicyDark inject_css 1 replace_colors 1
   spicetify config extensions spicy-dynamic.js
   spicetify apply
   ```

## Uninstall

### Windows (PowerShell)

```powershell
Invoke-WebRequest -UseBasicParsing "https://raw.githubusercontent.com/STRXDEV-hub/spicy-dynamic-theme/main/uninstall.ps1" | Invoke-Expression
```

### Linux / macOS (Bash)

```bash
curl -fsSL https://raw.githubusercontent.com/STRXDEV-hub/spicy-dynamic-theme/main/uninstall.sh | sh
```

## Development

```bash
npm install
npm run build   # Bundles src/ + @kawarp/core into spicy-dynamic.js
npm test        # Runs Node unit & bundle sanity tests
```

## Credits

- Base concept: [JulienMaille/spicetify-dynamic-theme](https://github.com/JulienMaille/spicetify-dynamic-theme)
- Blur aesthetic, motion math & NPV style inspiration: [Spikerko/spicy-lyrics](https://github.com/Spikerko/spicy-lyrics)
- WebGL Kawase warp renderer: [`@kawarp/core`](https://github.com/better-lyrics/kawarp)
