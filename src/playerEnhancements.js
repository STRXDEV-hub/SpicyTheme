/**
 * Spotify 1.3.x resilient playback metadata & cover resolver, DOM cover fallback,
 * album/year line enhancer, and track-swap animation pulse.
 */

const BYLINE_SELECTOR = '[data-testid="now-playing-widget-v2-byline"]';
const LEGACY_YEAR_LINE_HOSTS = [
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
const YEAR_RETRY_DELAYS_MS = [1500, 5000, 15000];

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
        uri: item?.uri || albumUri || "",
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

/**
 * Resolves where the album/year line should live.
 * Spotify 1.3.x's `now-playing-widget-v2-byline` is a <span> containing one or
 * more artist links. Appending a <div> inside its first child breaks multi-artist
 * layout and gets wiped by React on every track change. Instead mount right after
 * the whole byline overlay (inside its block container) so it sits on its own
 * line under all artists.
 */
function resolveYearLineTarget() {
    const byline = document.querySelector(BYLINE_SELECTOR);
    if (byline) {
        const overlay =
            typeof byline.closest === "function" ? byline.closest(".main-trackInfo-overlay") : null;
        if (overlay?.parentElement) {
            return { container: overlay.parentElement, after: overlay };
        }
        if (byline.parentElement) {
            return { container: byline.parentElement, after: byline };
        }
    }
    // Ads / podcast states can temporarily omit the artist byline while the
    // track-info overlay remains mounted; keep the line available there.
    const overlay = document.querySelector(".main-trackInfo-overlay");
    if (overlay?.parentElement) {
        return { container: overlay.parentElement, after: overlay };
    }
    for (const sel of LEGACY_YEAR_LINE_HOSTS) {
        const host = document.querySelector(sel);
        if (host) return { container: findTrackTextColumn(host), after: null };
    }
    return null;
}

function extractYear(value) {
    const year = String(value || "").slice(0, 4);
    return /^\d{4}$/.test(year) ? year : "";
}

function getAccessToken() {
    try {
        const sp = globalThis.Spicetify;
        const authState = sp?.Platform?.AuthorizationAPI?.getState?.();
        const token = authState?.token?.accessToken || authState?.accessToken;
        if (typeof token === "string" && token.length > 0) return token;
    } catch {
        /* ignore */
    }
    try {
        const token = globalThis.Spicetify?.Platform?.Session?.accessToken;
        if (typeof token === "string" && token.length > 0) return token;
    } catch {
        /* ignore */
    }
    return null;
}

async function resolveAlbumDate(albumUri) {
    const id = albumUri.split(":")[2];
    try {
        const sp = globalThis.Spicetify;
        if (sp?.GraphQL?.Request && sp?.GraphQL?.Definitions?.getAlbum) {
            const res = await sp.GraphQL.Request(sp.GraphQL.Definitions.getAlbum, {
                uri: albumUri,
                locale: "",
                offset: 0,
                limit: 1
            });
            const year = extractYear(res?.data?.albumUnion?.date?.isoString);
            if (year) return year;
        }
    } catch {
        /* ignore */
    }
    try {
        if (id && globalThis.Spicetify?.CosmosAsync?.get) {
            const res = await globalThis.Spicetify.CosmosAsync.get(`https://api.spotify.com/v1/albums/${id}`);
            const year = extractYear(res?.release_date);
            if (year) return year;
        }
    } catch {
        /* ignore */
    }
    // Direct Web API fallback for sessions where Spicetify's GraphQL/Cosmos
    // wrapper has not finalized yet (Platform token is still available).
    try {
        const token = getAccessToken();
        if (id && token) {
            const res = await fetch(`https://api.spotify.com/v1/albums/${encodeURIComponent(id)}`, {
                headers: { Accept: "application/json", Authorization: `Bearer ${token}` }
            });
            if (res.ok) {
                const json = await res.json();
                const year = extractYear(json?.release_date);
                if (year) return year;
            }
        }
    } catch {
        /* ignore */
    }
    return "";
}

export async function fetchAlbumDate(albumUri) {
    if (!albumUri || !albumUri.includes("spotify:album:")) return "";
    const cached = albumInfoCache.get(albumUri);
    if (cached) return cached;

    const task = resolveAlbumDate(albumUri);
    if (albumInfoCache.size >= MAX_ALBUM_CACHE) {
        const oldest = albumInfoCache.keys().next().value;
        if (oldest !== undefined) albumInfoCache.delete(oldest);
    }
    albumInfoCache.set(albumUri, task);
    const year = await task;
    // Never memoize failures/empty results; a later retry can succeed once
    // Spotify's wrapper or network recovers.
    if (!year && albumInfoCache.get(albumUri) === task) albumInfoCache.delete(albumUri);
    return year;
}

export function createPlayerEnhancements({ getSettings }) {
    let activeTrackUri = "";
    let pulseTimer = null;
    let currentLineHtml = "";
    let currentLineUri = "";
    let retryTimer = null;
    let yearFetchTimer = null;
    let yearFetchToken = 0;

    function cancelMountRetry() {
        if (retryTimer) {
            clearTimeout(retryTimer);
            retryTimer = null;
        }
    }

    function cancelYearFetch() {
        if (yearFetchTimer) {
            clearTimeout(yearFetchTimer);
            yearFetchTimer = null;
        }
        yearFetchToken++;
    }

    function removeYearLine() {
        cancelMountRetry();
        cancelYearFetch();
        const el = document.getElementById("sd-track-year-line");
        if (el) el.remove();
        currentLineHtml = "";
        currentLineUri = "";
    }

    function mountYearLine(html, trackUri) {
        if (!getSettings().showYearLine || trackUri !== activeTrackUri) return false;
        const target = resolveYearLineTarget();
        if (!target?.container) return false;
        let node = document.getElementById("sd-track-year-line");
        if (!node) {
            node = document.createElement("div");
            node.id = "sd-track-year-line";
        }
        if (
            node.parentElement !== target.container ||
            (target.after && node.previousElementSibling !== target.after)
        ) {
            if (target.after) target.after.insertAdjacentElement("afterend", node);
            else target.container.appendChild(node);
        }
        if (node.innerHTML !== html) node.innerHTML = html;
        node.style.display = html ? "" : "none";
        currentLineHtml = html;
        currentLineUri = trackUri;
        return true;
    }

    function renderYearLine(text, trackUri, retriesLeft = 12) {
        if (!getSettings().showYearLine) {
            removeYearLine();
            return;
        }
        if (trackUri !== activeTrackUri) return;
        cancelMountRetry();
        if (mountYearLine(text, trackUri)) return;
        // Remember the pending line so the MutationObserver guard can mount it
        // as soon as Spotify's UI inserts the host (e.g. during ad transitions).
        currentLineHtml = text;
        currentLineUri = trackUri;
        if (retriesLeft > 0) {
            retryTimer = setTimeout(() => {
                retryTimer = null;
                renderYearLine(text, trackUri, retriesLeft - 1);
            }, 300);
        }
    }

    // Re-attach the line after Spotify's React render replaced or moved the
    // now-playing text nodes. Cheap no-op when the line is already in place.
    function ensureYearLineMounted() {
        if (!getSettings().showYearLine || !currentLineHtml || currentLineUri !== activeTrackUri) return;
        const node = document.getElementById("sd-track-year-line");
        if (node?.isConnected) {
            const target = resolveYearLineTarget();
            if (
                target?.container &&
                node.parentElement === target.container &&
                (!target.after || node.previousElementSibling === target.after)
            ) {
                return;
            }
        }
        mountYearLine(currentLineHtml, activeTrackUri);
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

        cancelYearFetch();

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
            const reqUri = coverInfo.uri;
            const reqAlbumUri = coverInfo.albumUri;
            const token = yearFetchToken;
            const tryFetch = (attempt) => {
                fetchAlbumDate(reqAlbumUri).then((year) => {
                    if (token !== yearFetchToken || reqUri !== activeTrackUri || !getSettings().showYearLine) return;
                    if (year) {
                        renderYearLine(
                            `<span>${title}</span><span class="sd-year-dot"> • </span><span>${year}</span>`,
                            reqUri
                        );
                        return;
                    }
                    if (attempt < YEAR_RETRY_DELAYS_MS.length) {
                        yearFetchTimer = setTimeout(() => {
                            yearFetchTimer = null;
                            tryFetch(attempt + 1);
                        }, YEAR_RETRY_DELAYS_MS[attempt]);
                    }
                });
            };
            tryFetch(0);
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
        ensureYearLineMounted,
        syncVisibility,
        dispose: () => {
            if (pulseTimer) clearTimeout(pulseTimer);
            removeYearLine();
        }
    };
}
