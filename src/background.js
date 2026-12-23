/**
 * Backdrop engine: manages #sd-bg-root with 4 seamless modes:
 * - dynamic: bundled @kawarp/core WebGL Kawase warp + Music-Reactive MotionClock
 * - static:  double-buffered Spicy Lyrics Exp_RefinedBackground overhang blur
 * - color:   layered deep + wash + dark fade driven by cover accent palette
 * - off:     solid base canvas
 *
 * Single 128x128 offscreen canvas decode per cover URL feeds BOTH Kawarp and
 * fallback palette extraction (no duplicate downloads, no Vibrant.min.js).
 */

import Kawarp from "@kawarp/core";
import { extractDominantColorFromCanvas, getLuminance, isRedDominantHex, isValidHex } from "./color.js";
import { MotionClock } from "./motion.js";
import { SuspendController } from "./compat.js";

const COVER_CACHE_MAX = 24;
const MAX_BACKING_PIXELS = 550000;
const MIN_BACKING_W = 320;
const MIN_BACKING_H = 180;
const TRANSITION_MS = 750;

export function resolveBgMode(settingsMode, kawarpFailed) {
    // A failed WebGL init on Dynamic mode falls back to the Static Blur layer.
    return kawarpFailed && settingsMode === "dynamic" ? "static" : settingsMode;
}

function readPlayerStateFallback(spicetify) {
    try {
        return spicetify?.Platform?.PlayerAPI?._state ?? spicetify?.Player?.data ?? null;
    } catch {
        return null;
    }
}

export function readPlaybackSnapshot(spicetify = globalThis.Spicetify) {
    let playing = false;
    let positionMs = 0;
    let resolved = false;

    // Spicetify's Player wrapper can throw while its internal _state is not
    // hydrated yet (very common during Spotify startup / track switches).
    // Never let that kill the render loop; fall back to Platform.PlayerAPI.
    try {
        playing = spicetify?.Player?.isPlaying?.() === true;
        resolved = true;
    } catch {
        /* state not ready yet */
    }
    try {
        const progress = spicetify?.Player?.getProgress?.();
        if (Number.isFinite(progress)) positionMs = progress;
    } catch {
        /* state not ready yet */
    }

    if (!resolved || positionMs === 0) {
        const state = readPlayerStateFallback(spicetify);
        if (state && typeof state.isPaused === "boolean") {
            if (!resolved) playing = !state.isPaused;
            if (positionMs === 0 && Number.isFinite(state.positionAsOfTimestamp)) {
                const elapsed =
                    !state.isPaused && Number.isFinite(state.timestamp)
                        ? Math.max(0, Date.now() - state.timestamp)
                        : 0;
                positionMs = state.positionAsOfTimestamp + elapsed;
            }
        }
    }
    return { playing, positionMs };
}

export function createBackgroundEngine({ getSettings, onFallbackColor, onStatusChange }) {
    const coverCache = new Map(); // httpUrl -> { dataUrl, imageData, fallbackHex }
    const motionClock = new MotionClock();
    const reducedMotionQuery =
        typeof window !== "undefined" && typeof window.matchMedia === "function"
            ? window.matchMedia("(prefers-reduced-motion: reduce)")
            : { matches: false };

    let activeSettings = getSettings();
    let hasLoadedRealCover = false;

    let rootEl = null;
    let canvasEl = null;
    let staticLayerEl = null;
    let colorLayerEl = null;
    let vignetteEl = null;

    let kawarp = null;
    let kawarpFailed = false;
    let rafId = null;
    let lastFrameMs = 0;
    let lastMotionMs = 0;
    let running = false;
    let renderErrorCount = 0;
    const MAX_RENDER_ERRORS = 3;

    let currentCoverUrl = null;
    let currentDataUrl = null;
    let currentImageData = null;
    let appliedKawarpUrl = null;
    let currentAccentHex = "#1db954";
    let currentTrackMotion = null;
    let activeStaticSlide = null;
    let pendingDecodeUrl = null;
    let resizeTimer = null;

    let decodeCanvas = null;
    let decodeCtx = null;

    const suspend = new SuspendController(() => {
        syncLoop();
        emitStatus();
    });

    function getDecodeContext() {
        if (!decodeCanvas) {
            decodeCanvas = document.createElement("canvas");
            decodeCanvas.width = 128;
            decodeCanvas.height = 128;
            decodeCtx = decodeCanvas.getContext("2d", { willReadFrequently: true });
        }
        return decodeCtx;
    }

    function ensureDom() {
        if (rootEl && rootEl.isConnected) return rootEl;
        const doc = document;
        const existing = doc.getElementById("sd-bg-root");
        if (existing) {
            rootEl = existing;
            canvasEl = existing.querySelector("#sd-kawarp-canvas");
            staticLayerEl = existing.querySelector("#sd-static-layer");
            colorLayerEl = existing.querySelector("#sd-color-layer");
            vignetteEl = existing.querySelector("#sd-vignette-layer");
            return rootEl;
        }

        rootEl = doc.createElement("div");
        rootEl.id = "sd-bg-root";
        rootEl.setAttribute("aria-hidden", "true");

        canvasEl = doc.createElement("canvas");
        canvasEl.id = "sd-kawarp-canvas";

        staticLayerEl = doc.createElement("div");
        staticLayerEl.id = "sd-static-layer";

        colorLayerEl = doc.createElement("div");
        colorLayerEl.id = "sd-color-layer";

        vignetteEl = doc.createElement("div");
        vignetteEl.id = "sd-vignette-layer";

        rootEl.append(canvasEl, staticLayerEl, colorLayerEl, vignetteEl);
        if (doc.body?.firstChild) doc.body.insertBefore(rootEl, doc.body.firstChild);
        else if (doc.body) doc.body.appendChild(rootEl);
        else doc.documentElement.appendChild(rootEl);

        fitCanvas();
        window.addEventListener("resize", onResize, { passive: true });
        return rootEl;
    }

    function onResize() {
        if (resizeTimer) clearTimeout(resizeTimer);
        resizeTimer = setTimeout(() => {
            resizeTimer = null;
            fitCanvas();
        }, 150);
    }

    function fitCanvas() {
        if (!canvasEl) return;
        const w = window.innerWidth || 1280;
        const h = window.innerHeight || 720;
        const dpr = Math.min(2, window.devicePixelRatio || 1);
        let pw = (w * dpr) / 2;
        let ph = (h * dpr) / 2;
        const cap = Math.sqrt(MAX_BACKING_PIXELS / Math.max(1, pw * ph));
        if (cap < 1) {
            pw *= cap;
            ph *= cap;
        }
        const cw = Math.max(MIN_BACKING_W, Math.round(pw));
        const ch = Math.max(MIN_BACKING_H, Math.round(ph));
        if (canvasEl.width === cw && canvasEl.height === ch) return;
        canvasEl.width = cw;
        canvasEl.height = ch;
        if (kawarp) {
            try {
                kawarp.resize();
            } catch {
                /* ignore */
            }
        }
    }

    function getEffectiveMode() {
        return resolveBgMode(activeSettings.bgMode, kawarpFailed);
    }

    function syncBgModeDataset() {
        const root = document.documentElement;
        if (!root) return;
        const mode = getEffectiveMode();
        if (root.dataset.sdBgMode !== mode) root.dataset.sdBgMode = mode;
    }

    function computeTintIntensity(hex) {
        const luma = isValidHex(hex) ? getLuminance(hex) : 0.45;
        if (isRedDominantHex(hex)) return 0.18;
        if (luma <= 0.75) return 0;
        return Math.min(0.22, ((luma - 0.75) / 0.25) * 0.22);
    }

    function ensureKawarp() {
        if (kawarp) return kawarp;
        if (kawarpFailed) return null;
        ensureDom();
        const s = activeSettings;
        try {
            kawarp = new Kawarp(canvasEl, {
                warpIntensity: 1.0,
                blurPasses: s.blurPasses,
                animationSpeed: 0.1,
                transitionDuration: 0,
                saturation: 1.5,
                dithering: 0.008,
                tintColor: [0, 0, 0],
                tintIntensity: computeTintIntensity(currentAccentHex),
                scale: 1
            });
            // Feed the current image immediately if it decoded before WebGL initialized.
            if (currentImageData) {
                kawarp.loadFromImageData(currentImageData);
                appliedKawarpUrl = currentCoverUrl;
                hasLoadedRealCover = true;
                kawarp.transitionDuration = TRANSITION_MS;
            } else if (currentDataUrl) {
                kawarp.loadBase64(currentDataUrl).catch(() => {});
                appliedKawarpUrl = currentCoverUrl;
                hasLoadedRealCover = true;
                kawarp.transitionDuration = TRANSITION_MS;
            }
            return kawarp;
        } catch (err) {
            kawarpFailed = true;
            suspend.set("error", true);
            console.warn("[SpicyTheme] WebGL Kawarp init failed, falling back to static blur:", err);
            syncBgModeDataset();
            emitStatus();
            return null;
        }
    }

    function renderFrameNow(nowMs) {
        if (!kawarp) return;
        const s = activeSettings;
        const dt = lastMotionMs > 0 ? (nowMs - lastMotionMs) / 1000 : 0.016;
        lastMotionMs = nowMs;
        const { playing, positionMs } = readPlaybackSnapshot();

        if (s.musicReactive) {
            motionClock.step({
                dt,
                position: positionMs / 1000,
                playing,
                reducedMotion: reducedMotionQuery.matches,
                calm: false,
                track: currentTrackMotion,
                intensity: s.motionIntensity
            });
            if (Math.abs(kawarp.scale - motionClock.scale) > 0.0005) {
                kawarp.scale = motionClock.scale;
            }
            kawarp.renderFrame(motionClock.time);
        } else {
            const targetSpeed = playing && !reducedMotionQuery.matches ? 0.85 * s.motionIntensity : 0.1;
            if (kawarp.animationSpeed !== targetSpeed) kawarp.animationSpeed = targetSpeed;
            if (kawarp.scale !== 1) kawarp.scale = 1;
            kawarp.renderFrame();
        }
    }

    function loop(nowMs) {
        if (!running) return;
        rafId = requestAnimationFrame(loop);
        const frameBudget = 1000 / Math.max(15, activeSettings.fpsCap || 30);
        if (lastFrameMs > 0 && nowMs - lastFrameMs < frameBudget - 1) return;
        lastFrameMs = nowMs;
        try {
            renderFrameNow(nowMs);
            renderErrorCount = 0;
        } catch (err) {
            renderErrorCount++;
            if (renderErrorCount === 1) {
                console.warn("[SpicyTheme] Kawarp render error:", err);
            }
            if (renderErrorCount >= MAX_RENDER_ERRORS) {
                // Only consecutive failures are treated as fatal; a single transient
                // exception (e.g. Player state not ready) must never freeze the backdrop.
                console.warn("[SpicyTheme] Kawarp render failed repeatedly, suspending:", err);
                stopLoop();
                suspend.set("error", true);
            }
        }
    }

    function startLoop() {
        if (running) return;
        const k = ensureKawarp();
        if (!k) return;
        running = true;
        renderErrorCount = 0;
        lastFrameMs = 0;
        lastMotionMs = performance.now();
        // Render one immediate frame so switching modes or resuming feels instant.
        try {
            k.renderFrame(activeSettings.musicReactive ? motionClock.time : undefined);
        } catch {
            /* ignore */
        }
        rafId = requestAnimationFrame(loop);
    }

    function stopLoop() {
        if (!running) return;
        running = false;
        if (rafId !== null) {
            cancelAnimationFrame(rafId);
            rafId = null;
        }
    }

    function syncLoop() {
        const wantDynamic = activeSettings.bgMode === "dynamic" && !kawarpFailed;
        suspend.set("mode-off", !wantDynamic);
        if (suspend.isSuspended()) {
            stopLoop();
        } else {
            startLoop();
        }
    }

    function crossfadeStaticSlide(dataUrl) {
        ensureDom();
        if (!staticLayerEl || !dataUrl) return;
        const prev = activeStaticSlide;
        const slide = document.createElement("div");
        slide.className = "sd-static-slide sd-pending";
        slide.style.setProperty("--sd-cover-image", `url("${dataUrl}")`);
        staticLayerEl.appendChild(slide);

        // Force frame commit before triggering fade/settle animation.
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                slide.classList.remove("sd-pending");
                slide.classList.add("sd-transition-in");
                if (prev && prev !== slide) {
                    prev.classList.remove("sd-transition-in");
                    prev.classList.add("sd-transition-away");
                    setTimeout(() => {
                        if (prev.parentNode === staticLayerEl) prev.remove();
                    }, 620);
                }
            });
        });
        activeStaticSlide = slide;

        // Safety cap: never leave more than 2 slides mounted after rapid skips.
        while (staticLayerEl.children.length > 2) {
            const first = staticLayerEl.firstElementChild;
            if (first && first !== activeStaticSlide) first.remove();
            else break;
        }
    }

    function applyCoverEntry({ dataUrl, imageData }, sourceUrl = currentCoverUrl) {
        currentDataUrl = dataUrl;
        currentImageData = imageData || null;
        const s = activeSettings;
        if (kawarp) {
            if (sourceUrl && sourceUrl === appliedKawarpUrl) {
                // Already uploaded to WebGL; avoid restarting a redundant crossfade.
            } else {
                const instant = !hasLoadedRealCover || suspend.isSuspended() || !running;
                try {
                    const targetTint = computeTintIntensity(currentAccentHex);
                    if (kawarp.tintIntensity !== targetTint) {
                        kawarp.tintIntensity = targetTint;
                    }
                    // When suspended or showing the very first cover, use duration 0 so
                    // Kawarp renders 100% of the NEW cover immediately instead of freezing
                    // at blendFactor=0 (100% previous cover!).
                    kawarp.transitionDuration = instant ? 0 : TRANSITION_MS;

                    if (imageData && typeof kawarp.loadFromImageData === "function") {
                        kawarp.loadFromImageData(imageData);
                        appliedKawarpUrl = sourceUrl;
                        hasLoadedRealCover = true;
                        renderFrameNow(performance.now());
                        kawarp.transitionDuration = TRANSITION_MS;
                    } else if (dataUrl) {
                        appliedKawarpUrl = sourceUrl;
                        kawarp.loadBase64(dataUrl).then(() => {
                            hasLoadedRealCover = true;
                            renderFrameNow(performance.now());
                            kawarp.transitionDuration = TRANSITION_MS;
                        }).catch(() => {
                            kawarp.transitionDuration = TRANSITION_MS;
                        });
                    }
                } catch {
                    try {
                        kawarp.transitionDuration = TRANSITION_MS;
                    } catch {
                        /* ignore */
                    }
                }
            }
        } else if (s.bgMode === "dynamic" && !suspend.isSuspended()) {
            ensureKawarp();
        }

        if (getEffectiveMode() === "static") {
            crossfadeStaticSlide(dataUrl);
        } else if (activeStaticSlide) {
            // Keep the CSS var fresh so switching to Static Blur later is instantaneous.
            activeStaticSlide.style.setProperty("--sd-cover-image", `url("${dataUrl}")`);
        }
    }

    function setCoverUrl(httpUrl, { needsFallbackColor = false } = {}) {
        ensureDom();
        if (!httpUrl || !/^https?:/i.test(httpUrl)) return;
        currentCoverUrl = httpUrl;
        pendingDecodeUrl = httpUrl;

        const cached = coverCache.get(httpUrl);
        if (cached) {
            applyCoverEntry(cached, httpUrl);
            if (needsFallbackColor && cached.fallbackHex && onFallbackColor) {
                onFallbackColor(cached.fallbackHex, httpUrl);
            }
            return;
        }

        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => {
            try {
                const cx = getDecodeContext();
                if (!cx || !decodeCanvas) return;
                const size = 128;
                const iw = img.naturalWidth || size;
                const ih = img.naturalHeight || size;
                const scale = Math.max(size / iw, size / ih);
                const dw = iw * scale;
                const dh = ih * scale;
                cx.clearRect(0, 0, size, size);
                cx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);

                const dataUrl = decodeCanvas.toDataURL("image/jpeg", 0.84);
                let imageData = null;
                let fallbackHex = null;
                try {
                    imageData = cx.getImageData(0, 0, size, size);
                    fallbackHex = extractDominantColorFromCanvas(imageData);
                } catch {
                    /* ignore */
                }

                const entry = { dataUrl, imageData, fallbackHex };
                if (coverCache.size >= COVER_CACHE_MAX) {
                    const oldest = coverCache.keys().next().value;
                    if (oldest !== undefined) coverCache.delete(oldest);
                }
                coverCache.set(httpUrl, entry);

                if (pendingDecodeUrl !== httpUrl) return;
                applyCoverEntry(entry, httpUrl);
                if (needsFallbackColor && fallbackHex && onFallbackColor) {
                    onFallbackColor(fallbackHex, httpUrl);
                }
            } catch {
                /* ignore CORS/canvas decode failures */
            }
        };
        img.onerror = () => {
            /* keep previous frame — never flash black */
        };
        img.src = httpUrl;
    }

    function setAccent(hex) {
        if (!isValidHex(hex)) return;
        currentAccentHex = hex;
        if (kawarp) {
            try {
                kawarp.tintColor = [0, 0, 0];
                kawarp.tintIntensity = computeTintIntensity(hex);
            } catch {
                /* ignore */
            }
        }
    }

    function setTrackMotion(trackMotion) {
        const next = trackMotion || null;
        if (currentTrackMotion === next) return;
        currentTrackMotion = next;
        emitStatus();
    }

    function applySettings(settings) {
        activeSettings = settings || getSettings();
        ensureDom();
        if (kawarp) {
            try {
                if (kawarp.blurPasses !== activeSettings.blurPasses) kawarp.blurPasses = activeSettings.blurPasses;
                if (kawarp.saturation !== 1.5) kawarp.saturation = 1.5;
                kawarp.tintIntensity = computeTintIntensity(currentAccentHex);
            } catch {
                /* ignore */
            }
        }
        if (getEffectiveMode() === "static" && currentDataUrl && !activeStaticSlide) {
            crossfadeStaticSlide(currentDataUrl);
        } else if (getEffectiveMode() === "static" && currentDataUrl && activeStaticSlide) {
            activeStaticSlide.style.setProperty("--sd-cover-image", `url("${currentDataUrl}")`);
        }
        syncBgModeDataset();
        syncLoop();
        emitStatus();
    }

    function getStatus() {
        const s = activeSettings;
        return {
            bgMode: getEffectiveMode(),
            running,
            suspended: suspend.isSuspended(),
            suspendReasons: suspend.getReasons(),
            fpsCap: s.fpsCap,
            trackAnalyzed: currentTrackMotion !== null,
            musicReactive: s.musicReactive,
            kawarpFailed,
            hasCover: Boolean(currentDataUrl),
            coverUrl: currentCoverUrl
        };
    }

    function emitStatus() {
        if (typeof onStatusChange === "function") {
            try {
                onStatusChange(getStatus());
            } catch {
                /* ignore */
            }
        }
    }

    function setSuspended(reason, isSuspended) {
        suspend.set(reason, isSuspended);
    }

    function getCoverFallbackColor(httpUrl) {
        return coverCache.get(httpUrl)?.fallbackHex ?? null;
    }

    function dispose() {
        stopLoop();
        window.removeEventListener("resize", onResize);
        if (resizeTimer) clearTimeout(resizeTimer);
        if (kawarp) {
            try {
                kawarp.dispose();
            } catch {
                /* ignore */
            }
            kawarp = null;
        }
        if (rootEl && rootEl.parentNode) rootEl.remove();
    }

    return {
        init: () => {
            ensureDom();
            syncBgModeDataset();
            syncLoop();
            emitStatus();
        },
        setCoverUrl,
        setAccent,
        setTrackMotion,
        setSuspended,
        applySettings,
        getStatus,
        getCoverFallbackColor,
        dispose
    };
}
