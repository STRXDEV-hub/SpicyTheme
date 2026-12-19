import test from "node:test";
import assert from "node:assert/strict";
import {
    adjustAccentForDarkBg,
    buildColorMatrixSvg,
    extractDominantColorFromCanvas,
    getLuminance,
    hexToRgb,
    hslToRgb,
    isRedDominantHex,
    isValidHex,
    pickFromPalette,
    rgbToHex,
    rgbToHsl
} from "../src/color.js";

test("hex/rgb/hsl roundtrip and validation", () => {
    assert.equal(isValidHex("#1db954"), true);
    assert.equal(isValidHex("#FFF"), false);
    assert.deepEqual(hexToRgb("#1db954"), [29, 185, 84]);
    assert.equal(rgbToHex([29, 185, 84]), "#1db954");

    const hsl = rgbToHsl([66, 135, 245]);
    const rgb = hslToRgb(hsl).map((n) => Math.round(n));
    assert.ok(Math.abs(rgb[0] - 66) <= 1);
    assert.ok(Math.abs(rgb[1] - 135) <= 1);
    assert.ok(Math.abs(rgb[2] - 245) <= 1);
});

test("adjustAccentForDarkBg lifts dark colors for readable contrast", () => {
    const dark = adjustAccentForDarkBg("#0a1220");
    assert.ok(isValidHex(dark.hex));
    assert.ok(dark.luma >= 0.35, `expected lifted luma, got ${dark.luma}`);
    assert.equal(dark.deepRgb.length, 3);
    assert.equal(dark.washRgb.length, 3);
    assert.equal(dark.glowRgb.length, 3);
});

test("isRedDominantHex detects strong reds without flagging warm oranges/pinks falsely", () => {
    assert.equal(isRedDominantHex("#e01b1b"), true);
    assert.equal(isRedDominantHex("#1db954"), false);
    assert.equal(isRedDominantHex("#3a6ff8"), false);
});

test("pickFromPalette obeys key priority and case-insensitivity", () => {
    assert.equal(pickFromPalette({ dark_vibrant: "#112233", vibrant: "#44aa88" }), "#44aa88");
    assert.equal(pickFromPalette({ DESATURATED: "#778899", invalid: "nope" }), "#778899");
    assert.equal(pickFromPalette({}), null);
});

test("buildColorMatrixSvg encodes normalized RGB feColorMatrix URI", () => {
    const uri = buildColorMatrixSvg("#1db954");
    assert.ok(uri.startsWith('url("data:image/svg+xml;charset=utf-8,'));
    assert.ok(uri.includes("#sd"));
    const decoded = decodeURIComponent(uri);
    assert.ok(decoded.includes("feColorMatrix"));
});

test("extractDominantColorFromCanvas favors saturated mid-luminance pixels", () => {
    // 100 pixels: 80 dark gray + 20 vivid cyan (#00c8ff)
    const pixels = new Uint8ClampedArray(100 * 4);
    for (let i = 0; i < 80; i++) {
        pixels[i * 4] = 20;
        pixels[i * 4 + 1] = 20;
        pixels[i * 4 + 2] = 20;
        pixels[i * 4 + 3] = 255;
    }
    for (let i = 80; i < 100; i++) {
        pixels[i * 4] = 0;
        pixels[i * 4 + 1] = 200;
        pixels[i * 4 + 2] = 255;
        pixels[i * 4 + 3] = 255;
    }
    const hex = extractDominantColorFromCanvas({ data: pixels });
    assert.equal(hex, "#00c8ff");
    assert.ok(getLuminance(hex) > 0.5);
});
