/**
 * Spotify 1.3.x resilient playback metadata & cover resolver, DOM cover fallback,
 * album/year line enhancer, and track-swap animation pulse.
 */

const YEAR_LINE_HOSTS = [
    '[data-testid="now-playing-widget-v2-byline"]',
    '[data-testid="now-playing-widget"]',
    ".main-trackInfo-container:not(#upcomingSongDiv)"
];

const IMAGE_LABEL_PRIORITY = ["xlarge", "large", "standard", "default", "small"];
const DOM_COVER_SELECTORS = [
    '[data-testid="now-playing-widget"] img',
    '[data-testid="CoverSlotCollapsed__container"] img',
    ".main-nowPlayingWidget-coverArt img"
];

const albumInfoCache = new Map();
const MAX_ALBUM_CACHE = 80;

export function getPlaybackState(overrideState = null) {
    if (overrideState && typeof overrideState === "object") {
        return overrideState;
    }
    try {
        const sp = globalThis.Spicetify;
        return sp?.Player?.data ?? sp?.Platform?.PlayerAPI?._state ?? sp?.Player?.origin?._state ?? null;
    } catch {
        return null;
    }
}

export function getPlaybackItem(overrideState = null) {
    const state = getPlaybackState(overrideState);
    return state?.item ?? state?.track ?? null;
}

export function toHttpCover(url) {
    if (!url || typeof url !== "string") return "";
    let out = url.trim();
    if (/^spotify:image:/i.test(out)) {
        out = out.replace(/^spotify:image:/i, "https://i.scdn.co/image/");
    }
    if (out.includes("/Your-DJ-Cover-Art-300.png")) {
        out = out.replace("/Your-DJ-Cover-Art-300.png", "/Your-DJ-Cover-Art-1280.png");
    }
    return out;
}

function pickBestImageEntry(imageList) {
    if (!Array.isArray(imageList) || imageList.length === 0) return "";
    const valid = imageList.filter((entry) => entry && typeof (entry.url || entry.uri) === "string" && (entry.url || entry.uri).trim().length > 0);
    if (valid.length === 0) return "";

    for (const label of IMAGE_LABEL_PRIORITY) {
        const match = valid.find((entry) => String(entry.label || "").toLowerCase() === label);
        if (match) return match.url || match.uri;
    }

    let largest = null;
    let largestWidth = -1;
    for (const entry of valid) {
        const w = Number(entry.width) || 0;
        if (w > largestWidth) {
            largestWidth = w;
            largest = entry;
        }
    }
    return largest ? largest.url || largest.uri : valid[0].url || valid[0].uri;
}

/**
 * Resolves the highest-resolution cover URL from a Spotify playback item.
 * Checks Spotify 1.3.x `item.images` / `item.album.images` / `item.show.images` first
 * (hydrated immediately on track switch), then falls back to `item.metadata.image_*`.
 */
export function extractCoverUrlFromItem(item) {
    if (!item || typeof item !== "object") return "";

    const lists = [item.images, item.album?.images, item.show?.images];
    for (const list of lists) {
        const picked = pickBestImageEntry(list);
        if (picked) return toHttpCover(picked);
    }

    const meta = item.metadata ?? {};
    const metaCandidates = [meta.image_xlarge_url, meta.image_large_url, meta.image_url];
    for (const candidate of metaCandidates) {
        if (typeof candidate === "string" && candidate.trim().length > 0) {
            return toHttpCover(candidate);
        }
    }
    return "";
}

export function readDomNowPlayingCover(doc = globalThis.document) {
    if (!doc || typeof doc.querySelector !== "function") return "";
    try {
        for (const sel of DOM_COVER_SELECTORS) {
            const img = doc.querySelector(sel);
            const src = img?.currentSrc || img?.src || "";
            if (typeof src === "string" && /^https?:/i.test(src.trim())) {
                return toHttpCover(src);
            }
        }
    } catch {
        /* ignore */
    }
    return "";
}

export function getCoverInfo(overrideState = null) {
    const item = getPlaybackItem(overrideState);
    const meta = item?.metadata ?? {};
    const albumUri = item?.album?.uri ?? meta.album_uri ?? "";
    const albumTitle = item?.album?.name ?? meta.album_title ?? "";
    return {
        uri: item?.uri ?? albumUri ?? "",
        albumUri,
        albumTitle,
        coverUrl: extractCoverUrlFromItem(item),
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

    function updateForTrack(coverInfo, { pulse = true } = {}) {
        activeTrackUri = coverInfo.uri;
        if (pulse) triggerTrackSwapPulse();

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
            updateForTrack(getCoverInfo(), { pulse: false });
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
