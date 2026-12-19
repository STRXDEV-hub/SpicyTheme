/**
 * Music-driven clock inspired by Spicy Lyrics' BackgroundMotion.ts.
 * Pure math: typed arrays, zero per-frame allocations, no DOM dependencies.
 */

export const PAUSED_RATE = 0.1;
export const RATE_QUIET = 0.66;
export const RATE_LOUD = 2.76;
export const RATE_UNANALYZED = 1.44;
export const NEUTRAL_ENERGY = 0.35;

export const ENERGY_ATTACK = 1.1;
export const ENERGY_RELEASE = 2.8;
export const ENERGY_LEAD = 0.6;
export const ENERGY_LOW_PERCENTILE = 0.1;
export const ENERGY_HIGH_PERCENTILE = 0.95;
export const MIN_ENERGY_RANGE_DB = 6;

export const SCALE_PER_ENERGY = 0.025;
export const PLAY_EASE = 0.6;
export const FOLLOW_EASE = 0.8;
export const CALM_EASE = 0.2;
export const MAX_FRAME_STEP = 0.1;

function weightedPercentile(values, p) {
    const finite = values.filter(([v, w]) => Number.isFinite(v) && w > 0);
    if (finite.length === 0) return -20;
    finite.sort((a, b) => a[0] - b[0]);
    const total = finite.reduce((sum, [, w]) => sum + w, 0);
    let acc = 0;
    for (const [v, w] of finite) {
        acc += w;
        if (acc >= total * p) return v;
    }
    return finite[finite.length - 1][0];
}

function upperBound(arr, t) {
    let lo = 0;
    let hi = arr.length;
    while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (arr[mid] <= t) lo = mid + 1;
        else hi = mid;
    }
    return lo;
}

export class TrackMotion {
    constructor(data) {
        const segments = Array.isArray(data?.segments) ? data.segments : [];
        const sections = Array.isArray(data?.sections) ? data.sections : [];

        this.envTime = new Float64Array(segments.length * 3);
        this.envLoudness = new Float32Array(segments.length * 3);

        for (let i = 0; i < segments.length; i++) {
            const s = segments[i];
            const next = segments[i + 1];
            const start = Number(s.start) || 0;
            const duration = Math.max(0, Number(s.duration) || 0);
            const maxTime = Math.min(Math.max(Number(s.loudness_max_time) || 0, 0), duration);
            const startDb = Number.isFinite(s.loudness_start) ? s.loudness_start : -20;
            const maxDb = Number.isFinite(s.loudness_max) ? s.loudness_max : startDb;
            const endDb = next && Number.isFinite(next.loudness_start)
                ? next.loudness_start
                : Number.isFinite(s.loudness_end)
                    ? s.loudness_end
                    : startDb;

            const base = i * 3;
            this.envTime[base] = start;
            this.envLoudness[base] = startDb;
            this.envTime[base + 1] = start + maxTime;
            this.envLoudness[base + 1] = maxDb;
            this.envTime[base + 2] = start + duration;
            this.envLoudness[base + 2] = endDb;
        }

        this.sectionStart = Float64Array.from(sections, (s) => Number(s.start) || 0);
        this.sectionLoudness = Float32Array.from(sections, (s) => (Number.isFinite(s.loudness) ? s.loudness : -20));

        const levels = segments.length > 0
            ? segments.map((s) => [s.loudness_max, s.duration])
            : sections.map((s) => [s.loudness, s.duration]);

        const quiet = weightedPercentile(levels, ENERGY_LOW_PERCENTILE);
        const loud = weightedPercentile(levels, ENERGY_HIGH_PERCENTILE);
        const mid = (quiet + loud) / 2;
        const half = Math.max(loud - quiet, MIN_ENERGY_RANGE_DB) / 2;

        this.quietDb = mid - half;
        this.loudDb = mid + half;
        this.envCursor = 0;
        this.sectionCursor = 0;
    }

    energyAt(t) {
        const db = this.envTime.length > 0 ? this._envelopeAt(t) : this._sectionLoudnessAt(t);
        if (db === null) return 0;
        const norm = (db - this.quietDb) / (this.loudDb - this.quietDb);
        return Math.min(1, Math.max(0, norm));
    }

    _envelopeAt(t) {
        const times = this.envTime;
        if (t < times[0] || t >= times[times.length - 1]) return null;
        let i = this.envCursor;
        if (i >= times.length - 1 || times[i] > t || t - times[i] > 2) {
            i = Math.max(0, upperBound(times, t) - 1);
        } else {
            while (i < times.length - 2 && times[i + 1] <= t) i++;
        }
        this.envCursor = i;
        const span = times[i + 1] - times[i];
        const f = span > 0 ? (t - times[i]) / span : 0;
        return this.envLoudness[i] + (this.envLoudness[i + 1] - this.envLoudness[i]) * f;
    }

    _sectionLoudnessAt(t) {
        const starts = this.sectionStart;
        if (starts.length === 0 || t < starts[0]) return null;
        let i = this.sectionCursor;
        if (i >= starts.length || starts[i] > t) i = 0;
        while (i < starts.length - 1 && starts[i + 1] <= t) i++;
        this.sectionCursor = i;
        return this.sectionLoudness[i];
    }
}

const ease = (dt, tau) => 1 - Math.exp(-dt / tau);

export class MotionClock {
    constructor() {
        this.time = 0;
        this.scale = 1;
        this.rate = RATE_UNANALYZED;
        this.energy = NEUTRAL_ENERGY;
        this.play = 0;
        this.follow = 0;
        this.calm = 0;
    }

    seed(time) {
        if (Number.isFinite(time)) this.time = time;
    }

    step({ dt: rawDt, position = 0, playing = false, reducedMotion = false, calm = false, track = null, intensity = 1.4 }) {
        const dt = Math.min(Math.max(Number(rawDt) || 0, 0), MAX_FRAME_STEP);
        const safeIntensity = Number.isFinite(intensity) ? Math.min(2.5, Math.max(0.5, intensity)) : 1.4;

        this.play += ((playing && !reducedMotion ? 1 : 0) - this.play) * ease(dt, PLAY_EASE);
        this.follow += ((track ? 1 : 0) - this.follow) * ease(dt, FOLLOW_EASE);
        this.calm += ((calm ? 1 : 0) - this.calm) * ease(dt, CALM_EASE);

        const moving = this.play * (1 - this.calm);
        const target = track ? track.energyAt(Math.max(0, position) + ENERGY_LEAD) : NEUTRAL_ENERGY;

        if (dt > 0) {
            const tau = target > this.energy ? ENERGY_ATTACK : ENERGY_RELEASE;
            this.energy += (target - this.energy) * ease(dt, tau);
        }

        const musicRate = RATE_QUIET + (RATE_LOUD - RATE_QUIET) * this.energy;
        const playingRate = (RATE_UNANALYZED + (musicRate - RATE_UNANALYZED) * this.follow) * safeIntensity;
        this.rate = PAUSED_RATE + (playingRate - PAUSED_RATE) * moving;
        this.time += dt * this.rate;
        this.scale = 1 + SCALE_PER_ENERGY * this.energy * safeIntensity * moving * this.follow;
        return this;
    }
}
