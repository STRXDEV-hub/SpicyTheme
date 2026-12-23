import test from "node:test";
import assert from "node:assert/strict";
import {
    DEFAULT_SETTINGS,
    SETTINGS_STORAGE_KEY,
    applySettingsToDom,
    createSettingsStore,
    loadSettings,
    sanitizeSettings
} from "../src/settings.js";

function createMemoryStorage() {
    const map = new Map();
    return {
        getItem: (k) => (map.has(k) ? map.get(k) : null),
        setItem: (k, v) => map.set(k, String(v))
    };
}

test("sanitizeSettings clamps out-of-range and invalid fields", () => {
    const clean = sanitizeSettings({
        bgMode: "invalid",
        fpsCap: 144,
        blurPasses: 99,
        saturation: -2,
        brightness: 5,
        vignette: "NaN",
        motionIntensity: 0.1,
        zenMode: "yes"
    });
    assert.equal(SETTINGS_STORAGE_KEY, "spicy-theme:settings:v2");
    assert.equal(DEFAULT_SETTINGS.saturation, 1.55);
    assert.equal(DEFAULT_SETTINGS.brightness, 0.64);
    assert.equal(DEFAULT_SETTINGS.vignette, 0.3);
    assert.equal(clean.bgMode, DEFAULT_SETTINGS.bgMode);
    assert.equal(clean.fpsCap, DEFAULT_SETTINGS.fpsCap);
    assert.equal(clean.blurPasses, 12);
    assert.equal(clean.saturation, 0.8);
    assert.equal(clean.brightness, 1);
    assert.equal(clean.vignette, DEFAULT_SETTINGS.vignette);
    assert.equal(clean.motionIntensity, 0.5);
    assert.equal(clean.zenMode, DEFAULT_SETTINGS.zenMode);
});

test("settings store persists to storage and notifies subscribers", () => {
    const storage = createMemoryStorage();
    const store = createSettingsStore(storage);
    const seen = [];
    const unsub = store.subscribe((s) => seen.push(s));

    store.update({ bgMode: "static", fpsCap: 60, zenMode: true });
    assert.equal(seen.length, 1);
    assert.equal(seen[0].bgMode, "static");
    assert.equal(seen[0].fpsCap, 60);

    // No-op update must not notify
    store.update({ bgMode: "static" });
    assert.equal(seen.length, 1);

    const reloaded = loadSettings(storage);
    assert.equal(reloaded.bgMode, "static");
    assert.equal(reloaded.zenMode, true);
    assert.equal(storage.getItem(SETTINGS_STORAGE_KEY) !== null, true);

    unsub();
    store.reset();
    assert.equal(seen.length, 1);
    assert.equal(store.get().bgMode, DEFAULT_SETTINGS.bgMode);
});

test("loadSettings falls back to legacy spicy-dynamic storage key", () => {
    const storage = createMemoryStorage();
    storage.setItem("spicy-dynamic:settings:v2", JSON.stringify({ bgMode: "static", zenMode: true }));
    const loaded = loadSettings(storage);
    assert.equal(loaded.bgMode, "static");
    assert.equal(loaded.zenMode, true);
});

test("applySettingsToDom sets data attributes and CSS vars", () => {
    const vars = new Map();
    const fakeRoot = {
        dataset: {},
        style: {
            getPropertyValue: (k) => vars.get(k) ?? "",
            setProperty: (k, v) => vars.set(k, v)
        }
    };
    applySettingsToDom(
        {
            ...DEFAULT_SETTINGS,
            bgMode: "color",
            blurPasses: 10,
            saturation: 1.75,
            brightness: 0.55,
            vignette: 0.3,
            zenMode: true
        },
        fakeRoot
    );
    assert.equal(fakeRoot.dataset.sdBgMode, "color");
    assert.equal(fakeRoot.dataset.sdZen, "1");
    assert.equal(fakeRoot.dataset.sdNpvCanvas, "1");
    assert.equal(vars.get("--sd-blur-px"), "70px");
    assert.equal(vars.get("--sd-bg-saturation"), "1.75");
    assert.equal(vars.get("--sd-bg-brightness"), "0.55");
    assert.equal(vars.get("--sd-vignette-opacity"), "0.3");
});

test("sanitizeSettings treats null and empty numeric values as missing, not zero", () => {
    const clean = sanitizeSettings({
        blurPasses: null,
        saturation: "",
        brightness: null,
        vignette: "",
        motionIntensity: null,
        fpsCap: null
    });
    assert.equal(clean.blurPasses, DEFAULT_SETTINGS.blurPasses);
    assert.equal(clean.saturation, DEFAULT_SETTINGS.saturation);
    assert.equal(clean.brightness, DEFAULT_SETTINGS.brightness);
    assert.equal(clean.vignette, DEFAULT_SETTINGS.vignette);
    assert.equal(clean.motionIntensity, DEFAULT_SETTINGS.motionIntensity);
    assert.equal(clean.fpsCap, DEFAULT_SETTINGS.fpsCap);
});
