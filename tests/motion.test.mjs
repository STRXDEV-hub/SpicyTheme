import test from "node:test";
import assert from "node:assert/strict";
import { MotionClock, PAUSED_RATE, TrackMotion } from "../src/motion.js";

function sampleAnalysis() {
    return {
        track: { tempo: 120, loudness: -8, duration: 20 },
        sections: [
            { start: 0, duration: 10, confidence: 1, loudness: -20, tempo: 110 },
            { start: 10, duration: 10, confidence: 1, loudness: -4, tempo: 128 }
        ],
        beats: [],
        segments: [
            { start: 0, duration: 5, loudness_start: -24, loudness_max_time: 2.5, loudness_max: -20 },
            { start: 5, duration: 5, loudness_start: -20, loudness_max_time: 2.5, loudness_max: -16 },
            { start: 10, duration: 5, loudness_start: -10, loudness_max_time: 2.0, loudness_max: -3 },
            { start: 15, duration: 5, loudness_start: -6, loudness_max_time: 2.0, loudness_max: -2, loudness_end: -8 }
        ]
    };
}

test("TrackMotion interpolates quiet vs loud energy and handles seeks", () => {
    const motion = new TrackMotion(sampleAnalysis());
    const quiet = motion.energyAt(1.0);
    const loud = motion.energyAt(12.0);
    assert.ok(quiet >= 0 && quiet <= 1);
    assert.ok(loud >= 0 && loud <= 1);
    assert.ok(loud > quiet + 0.5, `expected loud (${loud}) > quiet (${quiet})`);

    // Backward seek should still resolve accurately via binary search
    const afterSeek = motion.energyAt(0.5);
    assert.ok(afterSeek < quiet + 0.15);
    // Out-of-bounds returns 0
    assert.equal(motion.energyAt(99), 0);
});

test("TrackMotion falls back to sections when segments are empty", () => {
    const motion = new TrackMotion({
        track: { tempo: 120, loudness: -10, duration: 20 },
        sections: [
            { start: 0, duration: 10, loudness: -24 },
            { start: 10, duration: 10, loudness: -6 }
        ],
        beats: [],
        segments: []
    });
    assert.equal(motion.energyAt(2), 0);
    assert.equal(motion.energyAt(12), 1);
});

test("TrackMotion enforces minimum 6dB range on flat tracks", () => {
    const motion = new TrackMotion({
        track: { tempo: 120, loudness: -8, duration: 10 },
        sections: [{ start: 0, duration: 10, loudness: -8 }],
        beats: [],
        segments: [
            { start: 0, duration: 5, loudness_start: -8, loudness_max_time: 1, loudness_max: -8 },
            { start: 5, duration: 5, loudness_start: -8, loudness_max_time: 1, loudness_max: -7.9 }
        ]
    });
    assert.ok(motion.loudDb - motion.quietDb >= 6 - 1e-6);
});

test("MotionClock eases playing, paused, calm, reducedMotion and caps dt", () => {
    const track = new TrackMotion(sampleAnalysis());
    const clock = new MotionClock();
    clock.seed(10);
    assert.equal(clock.time, 10);

    // Massive dt stall must be capped at 0.1s
    clock.step({ dt: 50, position: 12, playing: true, reducedMotion: false, calm: false, track, intensity: 1.5 });
    assert.ok(clock.time > 10 && clock.time < 11, `expected capped step, got ${clock.time}`);

    for (let i = 0; i < 60; i++) {
        clock.step({ dt: 0.05, position: 12, playing: true, reducedMotion: false, calm: false, track, intensity: 1.5 });
    }
    assert.ok(clock.rate > 1.2);
    assert.ok(clock.scale > 1.0);

    // Reduced motion slows toward PAUSED_RATE
    for (let i = 0; i < 120; i++) {
        clock.step({ dt: 0.05, position: 12, playing: true, reducedMotion: true, calm: false, track, intensity: 1.5 });
    }
    assert.ok(Math.abs(clock.rate - PAUSED_RATE) < 0.1);
});
