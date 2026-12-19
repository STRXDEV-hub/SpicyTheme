import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { SuspendController, isSpicyLyricsActive } from "../src/compat.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

test("SuspendController tracks multiple independent reasons", () => {
    const events = [];
    const ctrl = new SuspendController((suspended, reasons) => {
        events.push({ suspended, reasons });
    });

    assert.equal(ctrl.isSuspended(), false);
    ctrl.set("hidden", true);
    ctrl.set("spicy-lyrics", true);
    assert.equal(ctrl.isSuspended(), true);
    assert.deepEqual(ctrl.getReasons().sort(), ["hidden", "spicy-lyrics"]);

    // Lifting one reason keeps it suspended until all are lifted
    ctrl.set("hidden", false);
    assert.equal(ctrl.isSuspended(), true);
    ctrl.set("spicy-lyrics", false);
    assert.equal(ctrl.isSuspended(), false);
    assert.equal(events.length, 4);
});

test("isSpicyLyricsActive detects visible Spicy Lyrics page and ignores hidden or collapsed ones", () => {
    const makeDoc = (map) => ({
        querySelector: (sel) => map[sel] ?? null
    });

    assert.equal(isSpicyLyricsActive(makeDoc({})), false);
    assert.equal(isSpicyLyricsActive(makeDoc({ "#SpicyLyricsPage": { hidden: false, style: {} } })), true);
    assert.equal(
        isSpicyLyricsActive(
            makeDoc({
                "#SpicyLyricsPage": {
                    hidden: false,
                    style: {},
                    getBoundingClientRect: () => ({ width: 800, height: 600 })
                }
            })
        ),
        true
    );
    assert.equal(
        isSpicyLyricsActive(
            makeDoc({
                "#SpicyLyricsPage": {
                    hidden: false,
                    style: {},
                    getBoundingClientRect: () => ({ width: 0, height: 0 })
                }
            })
        ),
        false
    );
    assert.equal(isSpicyLyricsActive(makeDoc({ "#SpicyLyricsPage": { hidden: true, style: {} } })), false);
    assert.equal(isSpicyLyricsActive(makeDoc({ "#SpicyLyricsPage": { hidden: false, style: { display: "none" } } })), false);
    assert.equal(isSpicyLyricsActive(makeDoc({ ".SpicyLyrics_Fullscreen": {} })), true);
});

test("built spicy-dynamic.js bundle exists, parses cleanly, and has zero CDN imports", () => {
    const bundlePath = resolve(root, "spicy-dynamic.js");
    assert.ok(existsSync(bundlePath), "spicy-dynamic.js must exist — run npm run build first");
    const code = readFileSync(bundlePath, "utf8");
    assert.ok(code.length > 20_000, "bundle looks unexpectedly tiny");
    assert.doesNotMatch(code, /cdn\.jsdelivr\.net/i);
    assert.doesNotMatch(code, /unpkg\.com/i);
    assert.doesNotMatch(code, /Vibrant\.min\.js/i);
    // Syntax parse check without executing
    assert.doesNotThrow(() => new Function(code));
});
