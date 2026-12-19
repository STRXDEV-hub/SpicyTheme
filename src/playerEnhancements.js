/**
 * Spotify 1.3.x resilient playback metadata resolver, album/year line enhancer,
 * and track-swap animation pulse.
 */

const YEAR_LINE_HOSTS = [
    '[data-testid="now-playing-widget-v2-byline"]',
    '[data-testid="now-playing-widget"]',
    ".main-trackInfo-container:not(#upcomingSongDiv)"
];

const albumInfoCache = new Map();
const MAX_ALBUM_CACHE = 80;

export function getPlaybackState() {
    try {
        const sp = globalThis.Spicetify;
        return sp?.Player?.data ?? sp?.Platform?.PlayerAPI?._state ?? null;
    } catch {
        return null;
    }
}

export function getPlaybackItem() {
    const state = getPlaybackState();
    return state?.item ?? state?.track ?? null;
}

export function toHttpCover(url) {
    if (!url || typeof url !== "string") return "";
    if (/^spotify:image:/i.test(url)) {
        return url.replace(/^spotify:image:/i, "https://i.scdn.co/image/");
    }
    return url;
}

export function getCoverInfo() {
    const item = getPlaybackItem();
    const meta = item?.metadata ?? {};
    const candidates = [meta.image_xlarge_url, meta.image_large_url, meta.image_url].filter(Boolean);
    return {
        uri: item?.uri ?? meta.album_uri ?? "",
        albumUri: meta.album_uri ?? "",
        albumTitle: meta.album_title ?? "",
        coverUrl: toHttpCover(candidates[0] || ""),
        isLocal: Boolean(item?.isLocal) || String(item?.uri || "").startsWith("spotify:local"),
        isAd: item?.provider === "ad" || String(item?.uri || "").startsWith("spotify:ad"),
        isEpisode: item?.type === "episode",
        meta
    };
}

function escapeHtml(str) {
    return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function findTrackTextColumn(host) {
    if (!host?.children) return host;
    for (const child of host.children) {
        if (child.id === "sd-track-year-line") continue;
        const tid = child.getAttribute?.("data-testid") || "";
        if (/cover/i.test(tid)) continue;
        if ((child.textContent || "").trim().length > 0) return child;
    }
    return host;
}

function resolveYearLineHost() {
    for (const sel of YEAR_LINE_HOSTS) {
        const el = document.querySelector(sel);
        if (el) return el;
    }
    return null;
}

async function fetchAlbumDate(albumUri) {
    if (!albumUri || !albumUri.includes("spotify:album:")) return "";
    if (albumInfoCache.has(albumUri)) return albumInfoCache.get(albumUri);

    const task = (async () => {
        try {
            const sp = globalThis.Spicetify;
            if (sp?.GraphQL?.Request && sp?.GraphQL?.Definitions?.getAlbum) {
                const res = await sp.GraphQL.Request(sp.GraphQL.Definitions.getAlbum, {
                    uri: albumUri,
                    locale: "",
                    offset: 0,
                    limit: 1
                });
                const iso = res?.data?.albumUnion?.date?.isoString;
                if (iso) {
                    const year = String(iso).slice(0, 4);
                    if (/^\d{4}$/.test(year)) return year;
                }
            }
        } catch {
            /* ignore */
        }
        try {
            const id = albumUri.split(":")[2];
            if (id && globalThis.Spicetify?.CosmosAsync?.get) {
                const res = await globalThis.Spicetify.CosmosAsync.get(`https://api.spotify.com/v1/albums/${id}`);
                const rel = res?.release_date;
                if (rel) {
                    const year = String(rel).slice(0, 4);
                    if (/^\d{4}$/.test(year)) return year;
                }
            }
        } catch {
            /* ignore */
        }
        return "";
    })();

    if (albumInfoCache.size >= MAX_ALBUM_CACHE) {
        const oldest = albumInfoCache.keys().next().value;
        if (oldest !== undefined) albumInfoCache.delete(oldest);
    }
    albumInfoCache.set(albumUri, task);
    return task;
}

export function createPlayerEnhancements({ getSettings }) {
    let activeTrackUri = "";
    let pulseTimer = null;

    function removeYearLine() {
        const el = document.getElementById("sd-track-year-line");
        if (el) el.remove();
    }

    function renderYearLine(text, trackUri, retries = 0) {
        if (!getSettings().showYearLine) {
            removeYearLine();
            return;
        }
        if (trackUri !== activeTrackUri) return;
        const host = resolveYearLineHost();
        if (!host) {
            if (retries < 12) setTimeout(() => renderYearLine(text, trackUri, retries + 1), 300);
            return;
        }
        const column = findTrackTextColumn(host);
        let node = document.getElementById("sd-track-year-line");
        if (!node) {
            node = document.createElement("div");
            node.id = "sd-track-year-line";
        }
        if (node.parentElement !== column) {
            column.appendChild(node);
        }
        node.innerHTML = text;
        node.style.display = text ? "" : "none";
    }

    function triggerTrackSwapPulse() {
        const root = document.documentElement;
        if (!root) return;
        root.dataset.sdTrackSwap = "1";
        if (pulseTimer) clearTimeout(pulseTimer);
        pulseTimer = setTimeout(() => {
            root.removeAttribute("data-sd-track-swap");
            pulseTimer = null;
        }, 650);
    }

    function updateForTrack(coverInfo) {
        activeTrackUri = coverInfo.uri;
        triggerTrackSwapPulse();

        if (!getSettings().showYearLine) {
            removeYearLine();
            return;
        }

        if (coverInfo.isAd) {
            renderYearLine("<span>Advertisement</span>", coverInfo.uri);
            return;
        }

        if (coverInfo.isEpisode) {
            const publisher = escapeHtml(coverInfo.meta["show.publisher"] || "Podcast");
            renderYearLine(`<span>${publisher}</span>`, coverInfo.uri);
            return;
        }

        const title = escapeHtml(coverInfo.albumTitle);
        if (!title) {
            removeYearLine();
            return;
        }

        renderYearLine(`<span>${title}</span>`, coverInfo.uri);

        if (coverInfo.albumUri && !coverInfo.isLocal) {
            fetchAlbumDate(coverInfo.albumUri).then((year) => {
                if (!year || coverInfo.uri !== activeTrackUri || !getSettings().showYearLine) return;
                renderYearLine(`<span>${title}</span><span class="sd-year-dot"> • </span><span>${year}</span>`, coverInfo.uri);
            });
        }
    }

    function syncVisibility() {
        if (!getSettings().showYearLine) {
            removeYearLine();
        } else if (activeTrackUri) {
            updateForTrack(getCoverInfo());
        }
    }

    return {
        updateForTrack,
        syncVisibility,
        dispose: () => {
            if (pulseTimer) clearTimeout(pulseTimer);
            removeYearLine();
        }
    };
}
