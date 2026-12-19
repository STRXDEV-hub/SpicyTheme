/**
 * Compatibility & runtime suspension coordinator:
 * - Multi-reason WebGL suspension controller
 * - Auto-detection of Spicy Lyrics page/fullscreen so two WebGL layers never fight
 * - Pauses Spotify's NPV Canvas video while the window is hidden
 */

const NPV_CANVAS_VIDEO_SELECTOR =
    ".canvasVideoContainerNPV video, [data-npv-root] [data-canvas-surface] video, aside video";

export class SuspendController {
    constructor(onChange) {
        this._reasons = new Set();
        this._onChange = typeof onChange === "function" ? onChange : null;
    }

    set(reason, suspended) {
        const had = this._reasons.has(reason);
        const want = Boolean(suspended);
        if (had === want) return this.isSuspended();
        if (want) this._reasons.add(reason);
        else this._reasons.delete(reason);
        if (this._onChange) this._onChange(this.isSuspended(), this.getReasons());
        return this.isSuspended();
    }

    isSuspended() {
        return this._reasons.size > 0;
    }

    getReasons() {
        return Array.from(this._reasons);
    }

    has(reason) {
        return this._reasons.has(reason);
    }
}

export function isSpicyLyricsActive(doc = globalThis.document) {
    if (!doc || typeof doc.querySelector !== "function") return false;
    try {
        if (doc.querySelector(".SpicyLyrics_Fullscreen")) return true;
        const page = doc.querySelector("#SpicyLyricsPage");
        if (page) {
            // Spicy Lyrics may keep the node in the DOM hidden or display:none in some transitions.
            const style = page.style;
            const hidden =
                page.hidden === true ||
                style?.display === "none" ||
                style?.visibility === "hidden";
            if (!hidden) {
                if (typeof page.getBoundingClientRect === "function") {
                    const rect = page.getBoundingClientRect();
                    return Boolean(rect && rect.width > 40 && rect.height > 40);
                }
                return true;
            }
        }
    } catch {
        return false;
    }
    return false;
}

export function setupSpicyLyricsObserver(onStateChange) {
    const doc = globalThis.document;
    if (!doc?.body || typeof MutationObserver !== "function") return () => {};

    let lastState = isSpicyLyricsActive(doc);
    let scheduled = false;

    const check = () => {
        scheduled = false;
        const active = isSpicyLyricsActive(doc);
        if (active !== lastState) {
            lastState = active;
            onStateChange(active);
        }
    };

    const scheduleCheck = () => {
        if (scheduled) return;
        scheduled = true;
        setTimeout(check, 60);
    };

    let pageObserver = null;
    let observedPage = null;

    const attachPageObserver = () => {
        const page = doc.querySelector("#SpicyLyricsPage");
        if (page === observedPage) return;
        if (pageObserver) {
            pageObserver.disconnect();
            pageObserver = null;
        }
        observedPage = page;
        if (page) {
            pageObserver = new MutationObserver(() => scheduleCheck());
            pageObserver.observe(page, {
                attributes: true,
                attributeFilter: ["class", "style", "hidden"]
            });
        }
    };

    const observer = new MutationObserver(() => {
        attachPageObserver();
        scheduleCheck();
    });

    observer.observe(doc.body, {
        childList: true,
        subtree: true
    });
    attachPageObserver();

    let unlistenHistory = null;
    try {
        const history = globalThis.Spicetify?.Platform?.History;
        if (typeof history?.listen === "function") {
            const sub = history.listen(() => scheduleCheck());
            if (typeof sub === "function") unlistenHistory = sub;
        }
    } catch {
        /* ignore */
    }

    onStateChange(lastState);

    return () => {
        observer.disconnect();
        if (pageObserver) pageObserver.disconnect();
        if (unlistenHistory) {
            try {
                unlistenHistory();
            } catch {
                /* ignore */
            }
        }
    };
}

export function setupHiddenCanvasPauser() {
    const doc = globalThis.document;
    if (!doc || typeof doc.addEventListener !== "function") return () => {};

    let pausedByUs = null;

    const onVisibility = () => {
        try {
            if (doc.hidden) {
                const video = doc.querySelector(NPV_CANVAS_VIDEO_SELECTOR);
                if (video && !video.paused && typeof video.pause === "function") {
                    video.pause();
                    pausedByUs = video;
                }
                return;
            }
            const video = pausedByUs;
            pausedByUs = null;
            const isPlaying = globalThis.Spicetify?.Player?.isPlaying?.() ?? false;
            if (video && video.isConnected && video.paused && isPlaying && typeof video.play === "function") {
                video.play().catch(() => {});
            }
        } catch {
            /* ignore */
        }
    };

    doc.addEventListener("visibilitychange", onVisibility);
    return () => doc.removeEventListener("visibilitychange", onVisibility);
}
