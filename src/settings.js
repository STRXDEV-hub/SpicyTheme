/**
 * SpicyTheme settings store — pure logic + DOM projection.
 */

export const SETTINGS_STORAGE_KEY = "spicy-theme:settings:v2";
const LEGACY_STORAGE_KEY = "spicy-dynamic:settings:v2";

export const BG_MODES = Object.freeze(["dynamic", "static", "color", "off"]);
export const FPS_CAPS = Object.freeze([15, 30, 60]);

export const DEFAULT_SETTINGS = Object.freeze({
    bgMode: "dynamic",
    fpsCap: 30,
    blurPasses: 8,
    saturation: 1.55,
    brightness: 0.64,
    vignette: 0.3,
    musicReactive: true,
    motionIntensity: 1.4,
    npvCanvasStyle: true,
    enhancedPlayerBar: true,
    zenMode: false,
    autoPauseSpicyLyrics: true,
    showYearLine: true
});

function clampNumber(value, min, max, fallback) {
    if (value === null || value === undefined) return fallback;
    if (typeof value === "string" && value.trim() === "") return fallback;
    const n = Number(value);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
}

function roundTo(value, decimals) {
    const f = 10 ** decimals;
    return Math.round(value * f) / f;
}

export function sanitizeSettings(raw) {
    const src = raw && typeof raw === "object" ? raw : {};
    const bgMode = BG_MODES.includes(src.bgMode) ? src.bgMode : DEFAULT_SETTINGS.bgMode;
    const rawFps = Number(src.fpsCap);
    const fpsCap = FPS_CAPS.includes(rawFps) ? rawFps : DEFAULT_SETTINGS.fpsCap;

    return {
        bgMode,
        fpsCap,
        blurPasses: Math.round(clampNumber(src.blurPasses, 4, 12, DEFAULT_SETTINGS.blurPasses)),
        saturation: roundTo(clampNumber(src.saturation, 0.8, 2.4, DEFAULT_SETTINGS.saturation), 2),
        brightness: roundTo(clampNumber(src.brightness, 0.25, 1.0, DEFAULT_SETTINGS.brightness), 2),
        vignette: roundTo(clampNumber(src.vignette, 0, 1, DEFAULT_SETTINGS.vignette), 2),
        musicReactive: typeof src.musicReactive === "boolean" ? src.musicReactive : DEFAULT_SETTINGS.musicReactive,
        motionIntensity: roundTo(clampNumber(src.motionIntensity, 0.5, 2.5, DEFAULT_SETTINGS.motionIntensity), 2),
        npvCanvasStyle: typeof src.npvCanvasStyle === "boolean" ? src.npvCanvasStyle : DEFAULT_SETTINGS.npvCanvasStyle,
        enhancedPlayerBar: typeof src.enhancedPlayerBar === "boolean" ? src.enhancedPlayerBar : DEFAULT_SETTINGS.enhancedPlayerBar,
        zenMode: typeof src.zenMode === "boolean" ? src.zenMode : DEFAULT_SETTINGS.zenMode,
        autoPauseSpicyLyrics:
            typeof src.autoPauseSpicyLyrics === "boolean" ? src.autoPauseSpicyLyrics : DEFAULT_SETTINGS.autoPauseSpicyLyrics,
        showYearLine: typeof src.showYearLine === "boolean" ? src.showYearLine : DEFAULT_SETTINGS.showYearLine
    };
}

export function loadSettings(storage = globalThis.localStorage) {
    try {
        if (!storage || typeof storage.getItem !== "function") return { ...DEFAULT_SETTINGS };
        const raw = storage.getItem(SETTINGS_STORAGE_KEY) || storage.getItem(LEGACY_STORAGE_KEY);
        if (!raw) return { ...DEFAULT_SETTINGS };
        return sanitizeSettings(JSON.parse(raw));
    } catch {
        return { ...DEFAULT_SETTINGS };
    }
}

export function saveSettings(settings, storage = globalThis.localStorage) {
    const clean = sanitizeSettings(settings);
    try {
        if (storage && typeof storage.setItem === "function") {
            storage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(clean));
        }
    } catch {
        /* ignore storage quota / privacy mode errors */
    }
    return clean;
}

export function applySettingsToDom(settings, root = globalThis.document?.documentElement) {
    if (!root) return;
    const s = sanitizeSettings(settings);
    const dataset = root.dataset || {};

    if (dataset.sdBgMode !== s.bgMode) dataset.sdBgMode = s.bgMode;
    const npvVal = s.npvCanvasStyle ? "1" : "0";
    if (dataset.sdNpvCanvas !== npvVal) dataset.sdNpvCanvas = npvVal;
    const playerVal = s.enhancedPlayerBar ? "1" : "0";
    if (dataset.sdPlayerEnhanced !== playerVal) dataset.sdPlayerEnhanced = playerVal;
    const zenVal = s.zenMode ? "1" : "0";
    if (dataset.sdZen !== zenVal) dataset.sdZen = zenVal;

    const style = root.style;
    if (!style || typeof style.setProperty !== "function") return;
    const setVar = (name, val) => {
        if (style.getPropertyValue(name) !== val) style.setProperty(name, val);
    };

    setVar("--sd-blur-px", `${s.blurPasses * 7}px`);
    setVar("--sd-bg-saturation", String(s.saturation));
    setVar("--sd-bg-brightness", String(s.brightness));
    setVar("--sd-vignette-opacity", String(s.vignette));
}

export function createSettingsStore(storage = globalThis.localStorage) {
    let current = loadSettings(storage);
    const listeners = new Set();

    return {
        get() {
            return { ...current };
        },
        update(patch) {
            const next = sanitizeSettings({ ...current, ...(patch || {}) });
            const changed = Object.keys(DEFAULT_SETTINGS).some((k) => next[k] !== current[k]);
            if (!changed) return { ...current };
            current = saveSettings(next, storage);
            for (const fn of listeners) {
                try {
                    fn({ ...current });
                } catch {
                    /* isolate subscriber errors */
                }
            }
            return { ...current };
        },
        reset() {
            return this.update(DEFAULT_SETTINGS);
        },
        subscribe(fn) {
            listeners.add(fn);
            return () => listeners.delete(fn);
        }
    };
}
