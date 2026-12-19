/**
 * Compatibility & runtime suspension coordinator:
 * - Multi-reason WebGL suspension controller
 * - Auto-detection of Spicy Lyrics FULL page / fullscreen (NEVER triggers on the
 *   small sidebar `#SpicyLyricsPage.CardMode` or tooltip `.TippyMode`!)
 * - Low-overhead observers (zero `subtree: true` observer on `document.body`)
 * - Pauses Spotify's NPV Canvas video while the window is hidden
 */

const NPV_CANVAS_VIDEO_SELECTOR =
    ".canvasVideoContainerNPV video, [data-npv-root] [data-canvas-surface] video, aside video";

const SIDEBAR_CARD_ANCESTORS =
    "aside, #Desktop_PanelContainer_Id, .Root__right-sidebar, #SpicyLyricsNPVCard";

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
        if (doc.body?.classList?.contains?.("SpicyLyrics_Fullscreen")) return true;
        if (doc.querySelector(".SpicyLyrics_Fullscreen")) return true;

        const pages =
            typeof doc.querySelectorAll === "function"
                ? Array.from(doc.querySelectorAll("#SpicyLyricsPage"))
                : [doc.querySelector("#SpicyLyricsPage")].filter(Boolean);

        for (const page of pages) {
            // Ignore the right-sidebar NPV lyrics card and hover tooltip modes!
            if (page.classList?.contains?.("CardMode") || page.classList?.contains?.("TippyMode")) {
                continue;
            }
            if (typeof page.closest === "function" && page.closest(SIDEBAR_CARD_ANCESTORS)) {
                continue;
            }

            const style = page.style;
            if (
                page.hidden === true ||
                style?.display === "none" ||
                style?.visibility === "hidden"
            ) {
                continue;
            }

            if (page.classList?.contains?.("Fullscreen")) return true;

            if (typeof page.getBoundingClientRect === "function") {
                const rect = page.getBoundingClientRect();
                if (rect && rect.width > 160 && rect.height > 160) return true;
                continue;
            }
            return true;
        }
        return false;
    } catch {
        return false;
    }
}

export function setupSpicyLyricsObserver(onStateChange) {
    const doc = globalThis.document;
    if (!doc?.body) return () => {};

    let lastState = isSpicyLyricsActive(doc);
    let scheduled = false;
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
        if (page && typeof MutationObserver === "function") {
            pageObserver = new MutationObserver(() => scheduleCheck());
            pageObserver.observe(page, {
                attributes: true,
                attributeFilter: ["class", "style", "hidden"]
            });
        }
    };

    const check = () => {
        scheduled = false;
        attachPageObserver();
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

    const observers = [];
    if (typeof MutationObserver === "function") {
        // Shallow observer on body catches top-level fullscreen portals & class toggles with minimal cost.
        const bodyObs = new MutationObserver(() => scheduleCheck());
        bodyObs.observe(doc.body, {
            childList: true,
            subtree: false,
            attributes: true,
            attributeFilter: ["class"]
        });
        observers.push(bodyObs);

        const mainView = doc.querySelector("#main-view, .main-view-container");
        if (mainView) {
            const mainObs = new MutationObserver(() => scheduleCheck());
            mainObs.observe(mainView, {
                childList: true,
                subtree: false
            });
            observers.push(mainObs);
        }
    }

    attachPageObserver();
    doc.addEventListener("fullscreenchange", scheduleCheck);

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

    // Lightweight safety check only while no full #SpicyLyricsPage observer is attached.
    const pollId = setInterval(() => {
        if (!doc.hidden && (!observedPage || !observedPage.isConnected)) {
            check();
        }
    }, 1500);

    onStateChange(lastState);

    return () => {
        clearInterval(pollId);
        doc.removeEventListener("fullscreenchange", scheduleCheck);
        for (const obs of observers) obs.disconnect();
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
