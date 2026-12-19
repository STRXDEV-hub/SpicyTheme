/**
 * Pure color utilities, dark-mode accent tuning, SVG colormatrix builder,
 * zero-dependency canvas color extractor, and batched CSS var writer.
 */

export const HEX_RE = /^#[0-9a-f]{6}$/i;
export const EXTRACTOR_KEYS = Object.freeze([
    "VIBRANT",
    "VIBRANT_NON_ALARMING",
    "PROMINENT",
    "LIGHT_VIBRANT",
    "DESATURATED",
    "DARK_VIBRANT"
]);

export const DEFAULT_ACCENT = "#1db954";

export function isValidHex(hex) {
    return typeof hex === "string" && HEX_RE.test(hex.trim());
}

export function hexToRgb(hex) {
    if (!isValidHex(hex)) return [29, 185, 84];
    const clean = hex.trim();
    return [
        parseInt(clean.slice(1, 3), 16),
        parseInt(clean.slice(3, 5), 16),
        parseInt(clean.slice(5, 7), 16)
    ];
}

function clampByte(v) {
    return Math.min(255, Math.max(0, Math.round(Number(v) || 0)));
}

export function rgbToHex([r, g, b]) {
    const rgb = (clampByte(r) << 16) | (clampByte(g) << 8) | clampByte(b);
    return "#" + (0x1000000 + rgb).toString(16).slice(1);
}

export function rgbToHsl([r, g, b]) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const l = (max + min) / 2;
    let h = 0;
    let s = 0;

    if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
        else if (max === gn) h = (bn - rn) / d + 2;
        else h = (rn - gn) / d + 4;
        h /= 6;
    }

    return [h, s, l];
}

export function hslToRgb([h, s, l]) {
    if (s === 0) {
        const v = l * 255;
        return [v, v, v];
    }
    const hue2rgb = (p, q, t) => {
        let tn = t;
        if (tn < 0) tn += 1;
        if (tn > 1) tn -= 1;
        if (tn < 1 / 6) return p + (q - p) * 6 * tn;
        if (tn < 1 / 2) return q;
        if (tn < 2 / 3) return p + (q - p) * (2 / 3 - tn) * 6;
        return p;
    };
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    return [
        hue2rgb(p, q, h + 1 / 3) * 255,
        hue2rgb(p, q, h) * 255,
        hue2rgb(p, q, h - 1 / 3) * 255
    ];
}

export function getLuminance(hex) {
    const [r, g, b] = hexToRgb(hex);
    return Math.min(1, Math.max(0, (r * 0.299 + g * 0.587 + b * 0.114) / 255));
}

export function isRedDominantHex(hex) {
    if (!isValidHex(hex)) return false;
    const [r, g, b] = hexToRgb(hex);
    return r >= 150 && r - g >= 65 && r - b >= 65 && r > g * 1.65 && r > b * 1.65;
}

/**
 * Ensures the extracted accent color stays legible and rich on dark #0A0A0D surfaces
 * and derives companion wash/deep tones for Color Wash mode.
 */
export function adjustAccentForDarkBg(inputHex) {
    const raw = isValidHex(inputHex) ? inputHex.trim().toLowerCase() : DEFAULT_ACCENT;
    const [h, s, l] = rgbToHsl(hexToRgb(raw));

    // Keep accent bright enough for buttons/icons against dark surfaces without bleaching.
    const accentS = s < 0.08 ? s : Math.min(0.88, Math.max(0.32, s));
    const accentL = Math.min(0.72, Math.max(0.52, l));
    const accentHex = rgbToHex(hslToRgb([h, accentS, accentL]));
    const accentRgb = hexToRgb(accentHex);

    const activeHex = rgbToHex(hslToRgb([h, Math.min(0.92, accentS * 1.05), Math.min(0.8, accentL + 0.07)]));
    const deepRgb = hslToRgb([h, Math.min(0.65, s * 0.85), 0.11]).map(clampByte);
    const washRgb = hslToRgb([h, Math.min(0.78, s * 0.95), 0.28]).map(clampByte);
    const glowRgb = hslToRgb([h, Math.min(0.85, accentS), Math.min(0.62, accentL)]).map(clampByte);

    return {
        hex: accentHex,
        rgb: accentRgb,
        activeHex,
        activeRgb: hexToRgb(activeHex),
        deepRgb,
        washRgb,
        glowRgb,
        luma: getLuminance(accentHex)
    };
}

export function pickFromPalette(palette) {
    if (!palette || typeof palette !== "object") return null;
    const upper = {};
    for (const key of Object.keys(palette)) {
        upper[key.toUpperCase()] = palette[key];
    }
    for (const key of EXTRACTOR_KEYS) {
        const val = upper[key];
        if (typeof val === "string" && isValidHex(val.trim())) {
            return val.trim().toLowerCase();
        }
    }
    return null;
}

/**
 * Generates an SVG feColorMatrix data URI that remaps Spotify's hardcoded green
 * animated equalizer/heart icons to the active track accent color.
 */
export function buildColorMatrixSvg(hex) {
    const [r, g, b] = hexToRgb(hex);
    const rn = (r / 255).toFixed(3);
    const gn = (g / 255).toFixed(3);
    const bn = (b / 255).toFixed(3);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg"><filter id="sd"><feColorMatrix type="matrix" values="0 0 0 0 ${rn} 0 0 0 0 ${gn} 0 0 0 0 ${bn} 0 0 0 1 0"/></filter></svg>`;
    return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}#sd")`;
}

/**
 * Zero-dependency fallback dominant color extractor operating on raw ImageData pixels.
 * Replaces Vibrant.min.js by bucketing quantized hues weighted by saturation & mid-luminance.
 */
export function extractDominantColorFromCanvas(imageData) {
    const data = imageData?.data;
    if (!data || data.length < 4) return null;

    const bucketCount = 36;
    const weights = new Float64Array(bucketCount);
    const sumR = new Float64Array(bucketCount);
    const sumG = new Float64Array(bucketCount);
    const sumB = new Float64Array(bucketCount);

    let fallbackR = 0;
    let fallbackG = 0;
    let fallbackB = 0;
    let fallbackCount = 0;

    // Sample stride keeps cost tiny even if caller passes a larger canvas (e.g. 128x128).
    const totalPixels = Math.floor(data.length / 4);
    const stride = totalPixels > 1600 ? Math.max(1, Math.floor(totalPixels / 1024)) : 1;

    for (let p = 0; p < totalPixels; p += stride) {
        const i = p * 4;
        const a = data[i + 3];
        if (a < 180) continue;
        const r = data[i];
        const g = data[i + 1];
        const b = data[i + 2];

        fallbackR += r;
        fallbackG += g;
        fallbackB += b;
        fallbackCount++;

        const [h, s, l] = rgbToHsl([r, g, b]);
        // Skip near-black, near-white, and desaturated grays for accent buckets.
        if (l < 0.1 || l > 0.9 || s < 0.12) continue;

        const midBias = 1 - Math.abs(l - 0.52) * 1.4;
        const weight = Math.max(0.05, s * s * Math.max(0.2, midBias));
        const bucket = Math.min(bucketCount - 1, Math.floor(h * bucketCount));

        weights[bucket] += weight;
        sumR[bucket] += r * weight;
        sumG[bucket] += g * weight;
        sumB[bucket] += b * weight;
    }

    let bestBucket = -1;
    let bestWeight = 0;
    for (let i = 0; i < bucketCount; i++) {
        if (weights[i] > bestWeight) {
            bestWeight = weights[i];
            bestBucket = i;
        }
    }

    if (bestBucket >= 0 && bestWeight > 0) {
        return rgbToHex([
            sumR[bestBucket] / bestWeight,
            sumG[bestBucket] / bestWeight,
            sumB[bestBucket] / bestWeight
        ]);
    }

    if (fallbackCount > 0) {
        return rgbToHex([fallbackR / fallbackCount, fallbackG / fallbackCount, fallbackB / fallbackCount]);
    }
    return null;
}

/**
 * Coalesces multiple CSS custom property updates into one animation frame
 * and skips unchanged inline values to avoid unnecessary style recalculations.
 */
export function createThemeVarWriter(root = globalThis.document?.documentElement) {
    let pending = null;
    let queued = false;

    const flush = () => {
        queued = false;
        const batch = pending;
        pending = null;
        if (!batch || batch.size === 0 || !root?.style) return;
        const style = root.style;
        for (const [name, value] of batch) {
            if (style.getPropertyValue(name) === value) continue;
            style.setProperty(name, value);
        }
    };

    return {
        set(name, value) {
            if (!pending) pending = new Map();
            pending.set(name, String(value));
            if (queued) return;
            queued = true;
            const schedule =
                typeof globalThis.requestAnimationFrame === "function"
                    ? globalThis.requestAnimationFrame.bind(globalThis)
                    : (cb) => setTimeout(cb, 16);
            schedule(flush);
        },
        setMany(entries) {
            if (!entries) return;
            for (const [name, value] of Object.entries(entries)) {
                this.set(name, value);
            }
        },
        flushNow: flush
    };
}
