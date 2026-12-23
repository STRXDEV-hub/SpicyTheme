/**
 * SpicyTheme entry point — wires settings, color extraction, Kawarp backdrop,
 * Music-Reactive audio analysis, compatibility guards, player enhancements, and UI.
 *
 * Includes reactive track/cover hydration guard so Spotify 1.3.x delayed metadata
 * updates never leave the background one track behind.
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
import { createPlayerEnhancements, getCoverInfo, readDomNowPlayingCover } from "./playerEnhancements.js";
import { createSettingsUI } from "./settingsUI.js";

const VERSION = typeof __SD_VERSION__ !== "undefined" ? __SD_VERSION__ : "1.2.0";
const COLOR_CACHE_MAX = 200;
const PROBE_DELAYS_MS = [60, 180, 450, 900];
const STALE_COVER_GUARD_MS = 650;
const DOM_FALLBACK_AFTER_MS = 180;
const WATCHER_INTERVAL_MS = 1500;
const MOTION_RETRY_MS = 15000;
const YEAR_LINE_GUARD_MS = 40;
const YEAR_LINE_BAR_SELECTOR = '[data-testid="now-playing-bar"]';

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
    let activeAlbumUri = "";
    let appliedCoverUrl = "";
    let appliedYearLineKey = "";
    let accentResolvedForUri = "";
    let motionAttemptUri = "";
    let motionFailedUri = "";
    let motionRetryAt = 0;

    let previousTrackCoverUrl = "";
    let previousTrackAlbumUri = "";
    let trackChangedAt = 0;
    let probeTimers = [];

    let spicyLyricsVisible = false;
    let settingsUI = null;
    let yearLineObserver = null;
    let yearLineObserverTarget = null;
    let yearLineGuardTimer = null;

    applySettingsToDom(store.get(), document.documentElement);
    document.documentElement.style.setProperty("--warning_message", " ");

    const background = createBackgroundEngine({
        getSettings: () => store.get(),
        onFallbackColor: (hex, coverUrl) => {
            if (isValidHex(hex) && coverUrl === appliedCoverUrl && accentResolvedForUri !== activeTrackUri) {
                accentResolvedForUri = activeTrackUri;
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

    function clearProbeTimers() {
        for (const id of probeTimers) clearTimeout(id);
        probeTimers = [];
    }

    function scheduleHydrationProbes() {
        clearProbeTimers();
        for (const delay of PROBE_DELAYS_MS) {
            const id = setTimeout(() => {
                probeTimers = probeTimers.filter((t) => t !== id);
                syncPlaybackState(null);
            }, delay);
            probeTimers.push(id);
        }
    }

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
            return false;
        }
        const data = await getAudioAnalysis(uri);
        if (uri !== activeTrackUri) return Boolean(data);
        if (!store.get().musicReactive) {
            background.setTrackMotion(null);
            return false;
        }
        background.setTrackMotion(data ? new TrackMotion(data) : null);
        return Boolean(data);
    }

    function requestMotionForTrack(uri) {
        if (!uri || !uri.startsWith("spotify:track:")) return;
        motionAttemptUri = uri;
        motionFailedUri = "";
        motionRetryAt = Date.now() + MOTION_RETRY_MS;
        loadMotionForTrack(uri)
            .then((ok) => {
                if (uri !== activeTrackUri) return;
                if (ok) {
                    motionRetryAt = 0;
                } else {
                    // Transient auth/network errors must not disable music-reactivity
                    // for the rest of the track; 404s are covered by the TTL cache.
                    motionFailedUri = uri;
                    motionRetryAt = Date.now() + MOTION_RETRY_MS;
                }
            })
            .catch(() => {
                if (uri === activeTrackUri) {
                    motionFailedUri = uri;
                    motionRetryAt = Date.now() + MOTION_RETRY_MS;
                }
            });
    }

    function ensureYearLineGuard() {
        enhancements.ensureYearLineMounted();
        if (typeof MutationObserver !== "function") return;
        const bar = document.querySelector(YEAR_LINE_BAR_SELECTOR);
        if (!bar || bar === yearLineObserverTarget) return;
        if (yearLineObserver) yearLineObserver.disconnect();
        yearLineObserverTarget = bar;
        yearLineObserver = new MutationObserver(() => {
            if (yearLineGuardTimer) return;
            yearLineGuardTimer = setTimeout(() => {
                yearLineGuardTimer = null;
                enhancements.ensureYearLineMounted();
            }, YEAR_LINE_GUARD_MS);
        });
        yearLineObserver.observe(bar, { childList: true, subtree: true });
    }

    function syncPlaybackState(overrideState = null) {
        const info = getCoverInfo(overrideState);
        if (!info.uri && !info.coverUrl) return;

        const now = Date.now();
        const trackChanged = Boolean(info.uri && info.uri !== activeTrackUri);

        if (trackChanged) {
            previousTrackCoverUrl = appliedCoverUrl;
            previousTrackAlbumUri = activeAlbumUri;
            trackChangedAt = now;
            activeTrackUri = info.uri;
            activeAlbumUri = info.albumUri;
            accentResolvedForUri = "";
            motionAttemptUri = "";
            motionFailedUri = "";
            motionRetryAt = 0;
            // Never let the previous track's envelope drive a new track / ad.
            background.setTrackMotion(null);
            scheduleHydrationProbes();
        } else if (info.albumUri) {
            activeAlbumUri = info.albumUri;
        }

        const elapsedSinceChange = trackChangedAt > 0 ? now - trackChangedAt : Infinity;
        if (previousTrackCoverUrl && elapsedSinceChange > STALE_COVER_GUARD_MS) {
            // Release guard after grace window so different albums that genuinely share art still paint.
            previousTrackCoverUrl = "";
            previousTrackAlbumUri = "";
        }

        let coverUrl = info.coverUrl;
        const isDifferentAlbum =
            !info.albumUri || !previousTrackAlbumUri || info.albumUri !== previousTrackAlbumUri;
        let isStalePrevCover = Boolean(
            previousTrackCoverUrl && coverUrl === previousTrackCoverUrl && isDifferentAlbum
        );

        if (isStalePrevCover && elapsedSinceChange >= DOM_FALLBACK_AFTER_MS) {
            const domCover = readDomNowPlayingCover();
            if (domCover && domCover !== previousTrackCoverUrl) {
                coverUrl = domCover;
                isStalePrevCover = false;
            }
        }

        if (coverUrl && !isStalePrevCover && coverUrl !== appliedCoverUrl) {
            appliedCoverUrl = coverUrl;
            previousTrackCoverUrl = "";
            previousTrackAlbumUri = "";
            const hasCachedColor = Boolean(info.uri && colorCache.has(info.uri));
            background.setCoverUrl(coverUrl, { needsFallbackColor: !hasCachedColor });
        } else if (previousTrackCoverUrl && coverUrl && coverUrl !== previousTrackCoverUrl) {
            previousTrackCoverUrl = "";
            previousTrackAlbumUri = "";
        }

        const yearLineKey = `${info.uri}::${info.albumUri}::${info.albumTitle}::${info.isAd}::${info.isEpisode}`;
        if (yearLineKey !== appliedYearLineKey) {
            appliedYearLineKey = yearLineKey;
            enhancements.updateForTrack(info, { pulse: trackChanged });
        }
        ensureYearLineGuard();

        if (info.uri && accentResolvedForUri !== info.uri) {
            const reqUri = info.uri;
            resolveTrackAccent({ ...info, coverUrl: isStalePrevCover ? "" : coverUrl })
                .then((ok) => {
                    if (ok && reqUri === activeTrackUri) {
                        accentResolvedForUri = reqUri;
                    }
                })
                .catch(() => {});
        }

        const wantsMotion =
            store.get().musicReactive && Boolean(info.uri) && info.uri.startsWith("spotify:track:");
        if (wantsMotion) {
            if (
                motionAttemptUri !== info.uri ||
                (motionFailedUri === info.uri && now >= motionRetryAt)
            ) {
                requestMotionForTrack(info.uri);
            }
        } else {
            // Ads / podcasts / local files / disabled reactivity must not keep
            // the previous track's envelope active.
            background.setTrackMotion(null);
        }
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
            requestMotionForTrack(activeTrackUri);
        } else if (!next.musicReactive) {
            background.setTrackMotion(null);
        }
    });

    background.init();
    applyAccentColor(DEFAULT_ACCENT, "");
    settingsUI.init();

    document.addEventListener("visibilitychange", () => {
        background.setSuspended("hidden", Boolean(document.hidden));
        if (!document.hidden) syncPlaybackState(null);
    });
    background.setSuspended("hidden", Boolean(document.hidden));

    setupSpicyLyricsObserver((active) => {
        spicyLyricsVisible = active;
        syncSpicyLyricsSuspend();
    });

    setupHiddenCanvasPauser();

    globalThis.Spicetify.Player.addEventListener("songchange", (e) => syncPlaybackState(e?.data));
    globalThis.Spicetify.Player.addEventListener("onplaypause", () => {
        settingsUI.updateStatus(background.getStatus());
        syncPlaybackState(null);
    });

    // Listen directly to Spotify's native PlayerAPI update emitter so metadata/image
    // hydration ticks after `songchange` apply immediately without waiting.
    try {
        const playerApi = globalThis.Spicetify?.Platform?.PlayerAPI ?? globalThis.Spicetify?.Player?.origin;
        playerApi?._events?.addListener?.("update", (e) => syncPlaybackState(e?.data));
    } catch {
        /* ignore */
    }

    // Lightweight safety-net poll (skips when hidden; exits in <0.01ms when unchanged).
    setInterval(() => {
        if (document.hidden) return;
        settingsUI?.ensureMounted?.();
        syncPlaybackState(null);
        ensureYearLineGuard();
    }, WATCHER_INTERVAL_MS);

    syncPlaybackState(null);
    ensureYearLineGuard();

    globalThis.SpicyTheme = {
        version: VERSION,
        openSettings: () => settingsUI.open(),
        closeSettings: () => settingsUI.close(),
        getSettings: () => store.get(),
        setSettings: (patch) => store.update(patch),
        resetSettings: () => store.reset(),
        getStatus: () => ({
            ...background.getStatus(),
            activeTrackUri,
            appliedCoverUrl
        }),
        resync: () => syncPlaybackState(null)
    };
    globalThis.SpicyDynamic = globalThis.SpicyTheme;

    try {
        if (typeof globalThis.Spicetify.showNotification === "function") {
            globalThis.Spicetify.showNotification(`SpicyTheme v${VERSION} active`);
        }
    } catch {
        /* ignore */
    }
}

waitForSpotify(boot);
