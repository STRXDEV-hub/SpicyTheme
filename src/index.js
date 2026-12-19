/**
 * SpicyDynamic entry point — wires settings, color extraction, Kawarp backdrop,
 * Music-Reactive audio analysis, compatibility guards, player enhancements, and UI.
 */

import {
    DEFAULT_ACCENT,
    adjustAccentForDarkBg,
    buildColorMatrixSvg,
    createThemeVarWriter,
    isValidHex,
    pickFromPalette
} from "./color.js";
import { applySettingsToDom, createSettingsStore } from "./settings.js";
import { TrackMotion } from "./motion.js";
import { getAudioAnalysis } from "./audioAnalysis.js";
import { setupHiddenCanvasPauser, setupSpicyLyricsObserver } from "./compat.js";
import { createBackgroundEngine } from "./background.js";
import { createPlayerEnhancements, getCoverInfo } from "./playerEnhancements.js";
import { createSettingsUI } from "./settingsUI.js";

const VERSION = typeof __SD_VERSION__ !== "undefined" ? __SD_VERSION__ : "1.0.0";
const COLOR_CACHE_MAX = 200;

function waitForSpotify(cb) {
    if (
        globalThis.Spicetify?.Player &&
        globalThis.Spicetify?.Platform &&
        globalThis.document?.body
    ) {
        cb();
        return;
    }
    setTimeout(() => waitForSpotify(cb), 120);
}

function boot() {
    const store = createSettingsStore();
    const writer = createThemeVarWriter(document.documentElement);
    const colorCache = new Map();

    let appliedHex = null;
    let activeTrackUri = "";
    let spicyLyricsVisible = false;
    let settingsUI = null;

    applySettingsToDom(store.get(), document.documentElement);
    document.documentElement.style.setProperty("--warning_message", " ");

    const background = createBackgroundEngine({
        getSettings: () => store.get(),
        onFallbackColor: (hex, coverUrl) => {
            // Only apply fallback color if this cover is still active and extractor didn't win.
            if (isValidHex(hex) && getCoverInfo().coverUrl === coverUrl) {
                applyAccentColor(hex, activeTrackUri);
            }
        },
        onStatusChange: (status) => {
            settingsUI?.updateStatus(status);
        }
    });

    const enhancements = createPlayerEnhancements({
        getSettings: () => store.get()
    });

    settingsUI = createSettingsUI({
        store,
        getStatus: () => background.getStatus()
    });

    function cacheColor(uri, hex) {
        if (!uri || !isValidHex(hex)) return;
        if (colorCache.size >= COLOR_CACHE_MAX) {
            const oldest = colorCache.keys().next().value;
            if (oldest !== undefined) colorCache.delete(oldest);
        }
        colorCache.set(uri, hex);
    }

    function applyAccentColor(rawHex, trackUri) {
        const safeHex = isValidHex(rawHex) ? rawHex : DEFAULT_ACCENT;
        if (trackUri) cacheColor(trackUri, safeHex);

        const tuned = adjustAccentForDarkBg(safeHex);
        if (appliedHex === tuned.hex) return;
        appliedHex = tuned.hex;

        background.setAccent(tuned.hex);

        writer.setMany({
            "--spice-button": tuned.hex,
            "--spice-rgb-button": tuned.rgb.join(","),
            "--spice-button-active": tuned.activeHex,
            "--spice-rgb-button-active": tuned.activeRgb.join(","),
            "--spice-text": "#ffffff",
            "--spice-rgb-text": "255,255,255",
            "--spice-subtext": "#b8bac2",
            "--spice-rgb-subtext": "184,186,194",
            "--spice-selected-row": tuned.activeHex,
            "--spice-rgb-selected-row": tuned.activeRgb.join(","),
            "--sd-accent": tuned.hex,
            "--sd-accent-rgb": tuned.rgb.join(","),
            "--sd-accent-active": tuned.activeHex,
            "--sd-glow-rgb": tuned.glowRgb.join(","),
            "--sd-deep-rgb": tuned.deepRgb.join(","),
            "--sd-wash-rgb": tuned.washRgb.join(","),
            "--colormatrix": buildColorMatrixSvg(tuned.hex)
        });
    }

    async function resolveTrackAccent(info) {
        const { uri, albumUri, coverUrl, isLocal, isAd } = info;
        if (isLocal || isAd) return false;

        if (uri && colorCache.has(uri)) {
            applyAccentColor(colorCache.get(uri), uri);
            return true;
        }

        const sp = globalThis.Spicetify;
        if (typeof sp?.colorExtractor === "function") {
            try {
                if (uri) {
                    const pal = await sp.colorExtractor(uri);
                    const hex = pickFromPalette(pal);
                    if (hex) {
                        if (uri === activeTrackUri) applyAccentColor(hex, uri);
                        return true;
                    }
                }
                if (albumUri && albumUri !== uri) {
                    const albumPal = await sp.colorExtractor(albumUri);
                    const hex = pickFromPalette(albumPal);
                    if (hex) {
                        if (uri === activeTrackUri) applyAccentColor(hex, uri);
                        return true;
                    }
                }
            } catch {
                /* fall through */
            }
        }

        try {
            if (uri && sp?.GraphQL?.Request && sp?.GraphQL?.Definitions?.fetchExtractedColorForTrackEntity) {
                const res = await sp.GraphQL.Request(
                    sp.GraphQL.Definitions.fetchExtractedColorForTrackEntity,
                    { uri }
                );
                const hex = res?.data?.trackUnion?.albumOfTrack?.coverArt?.extractedColors?.colorDark?.hex;
                if (isValidHex(hex)) {
                    if (uri === activeTrackUri) applyAccentColor(hex.trim(), uri);
                    return true;
                }
            }
        } catch {
            /* fall through */
        }

        const fallback = background.getCoverFallbackColor(coverUrl);
        if (fallback && uri === activeTrackUri) {
            applyAccentColor(fallback, uri);
            return true;
        }
        return false;
    }

    async function loadMotionForTrack(uri) {
        if (!store.get().musicReactive || !uri || !uri.startsWith("spotify:track:")) {
            background.setTrackMotion(null);
            return;
        }
        const data = await getAudioAnalysis(uri);
        if (uri !== activeTrackUri) return;
        background.setTrackMotion(data ? new TrackMotion(data) : null);
    }

    function handleSongChange(retries = 0) {
        const info = getCoverInfo();
        if (!info.uri && !info.coverUrl && retries < 6) {
            setTimeout(() => handleSongChange(retries + 1), 220);
            return;
        }

        activeTrackUri = info.uri;
        enhancements.updateForTrack(info);

        if (info.coverUrl) {
            const hasCachedColor = Boolean(info.uri && colorCache.has(info.uri));
            background.setCoverUrl(info.coverUrl, { needsFallbackColor: !hasCachedColor });
        }

        resolveTrackAccent(info).catch(() => {});
        loadMotionForTrack(info.uri).catch(() => {});
    }

    function syncSpicyLyricsSuspend() {
        const shouldPause = store.get().autoPauseSpicyLyrics && spicyLyricsVisible;
        background.setSuspended("spicy-lyrics", shouldPause);
    }

    store.subscribe((next) => {
        applySettingsToDom(next, document.documentElement);
        background.applySettings(next);
        enhancements.syncVisibility();
        settingsUI.syncControls(next);
        syncSpicyLyricsSuspend();
        if (next.musicReactive && activeTrackUri) {
            loadMotionForTrack(activeTrackUri).catch(() => {});
        } else if (!next.musicReactive) {
            background.setTrackMotion(null);
        }
    });

    background.init();
    applyAccentColor(DEFAULT_ACCENT, "");
    settingsUI.init();

    document.addEventListener("visibilitychange", () => {
        background.setSuspended("hidden", Boolean(document.hidden));
    });
    background.setSuspended("hidden", Boolean(document.hidden));

    setupSpicyLyricsObserver((active) => {
        spicyLyricsVisible = active;
        syncSpicyLyricsSuspend();
    });

    setupHiddenCanvasPauser();

    globalThis.Spicetify.Player.addEventListener("songchange", () => handleSongChange(0));
    globalThis.Spicetify.Player.addEventListener("onplaypause", () => {
        settingsUI.updateStatus(background.getStatus());
    });

    handleSongChange(0);

    globalThis.SpicyDynamic = {
        version: VERSION,
        openSettings: () => settingsUI.open(),
        closeSettings: () => settingsUI.close(),
        getSettings: () => store.get(),
        setSettings: (patch) => store.update(patch),
        resetSettings: () => store.reset(),
        getStatus: () => background.getStatus()
    };

    try {
        if (typeof globalThis.Spicetify.showNotification === "function") {
            globalThis.Spicetify.showNotification(`SpicyDynamic v${VERSION} active`);
        }
    } catch {
        /* ignore */
    }
}

waitForSpotify(boot);
