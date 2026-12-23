import test from "node:test";
import assert from "node:assert/strict";
import { formatStatusText } from "../src/settingsUI.js";

test("formatStatusText labels WebGL fallback before generic static mode", () => {
    assert.equal(
        formatStatusText({
            bgMode: "static",
            suspended: true,
            suspendReasons: ["error", "mode-off"],
            fpsCap: 30,
            musicReactive: true,
            trackAnalyzed: false
        }),
        "Fallback • Static"
    );
    assert.equal(
        formatStatusText({
            bgMode: "static",
            suspended: true,
            suspendReasons: ["mode-off"],
            fpsCap: 30,
            musicReactive: true,
            trackAnalyzed: false
        }),
        "Static Blur Active"
    );
    assert.equal(
        formatStatusText({
            bgMode: "dynamic",
            suspended: true,
            suspendReasons: ["spicy-lyrics"],
            fpsCap: 30,
            musicReactive: true,
            trackAnalyzed: true
        }),
        "Paused • Spicy Lyrics"
    );
    assert.equal(
        formatStatusText({
            bgMode: "dynamic",
            suspended: false,
            suspendReasons: [],
            fpsCap: 30,
            musicReactive: true,
            trackAnalyzed: true
        }),
        "WebGL • 30 FPS • Music-Reactive"
    );
    assert.equal(
        formatStatusText({
            bgMode: "dynamic",
            suspended: false,
            suspendReasons: [],
            fpsCap: 60,
            musicReactive: false,
            trackAnalyzed: false
        }),
        "WebGL • 60 FPS • Smooth Warp"
    );
});
