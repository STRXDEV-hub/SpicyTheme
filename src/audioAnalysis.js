/**
 * Authenticated Spotify audio-analysis fetcher with LRU cache, negative 404 cache,
 * and in-flight request deduplication (modeled after Spicy Lyrics' audioAnalysis.ts).
 */

const MAX_CACHE_ENTRIES = 50;
const MAX_NOT_FOUND_ENTRIES = 100;
const NOT_FOUND_TTL_MS = 6 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 8000;

const analysisCache = new Map(); // trackId -> analysisData
const notFoundCache = new Map(); // trackId -> expiresAtMs
const inFlight = new Map(); // trackId -> Promise<analysisData | null>

function isAudioAnalysisData(data) {
    return (
        !!data &&
        typeof data === "object" &&
        !!data.track &&
        Array.isArray(data.sections) &&
        Array.isArray(data.beats)
    );
}

function getAccessToken() {
    try {
        const authState = globalThis.Spicetify?.Platform?.AuthorizationAPI?.getState?.();
        if (authState?.isAuthorized !== false && authState?.token?.accessToken) {
            return authState.token.accessToken;
        }
    } catch {
        /* ignore */
    }
    try {
        const sessionToken = globalThis.Spicetify?.Platform?.Session?.accessToken;
        if (typeof sessionToken === "string" && sessionToken.length > 0) {
            return sessionToken;
        }
    } catch {
        /* ignore */
    }
    return null;
}

async function tryRefreshToken() {
    try {
        const authApi = globalThis.Spicetify?.Platform?.AuthorizationAPI;
        if (typeof authApi?.getToken === "function") {
            const res = await authApi.getToken({ forceRefresh: true });
            if (res?.accessToken) return res.accessToken;
        }
    } catch {
        /* ignore */
    }
    return getAccessToken();
}

function makeTimeoutSignal(ms) {
    if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
        return { signal: AbortSignal.timeout(ms), cleanup: () => {} };
    }
    if (typeof AbortController === "function") {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), ms);
        return { signal: controller.signal, cleanup: () => clearTimeout(timer) };
    }
    return { signal: undefined, cleanup: () => {} };
}

async function authenticatedFetch(url) {
    const token = getAccessToken();
    if (!token) return null;

    const send = async (bearer) => {
        const { signal, cleanup } = makeTimeoutSignal(REQUEST_TIMEOUT_MS);
        try {
            const headers = {
                Accept: "application/json",
                Authorization: `Bearer ${bearer}`
            };
            const version = globalThis.Spicetify?.Platform?.version;
            const appPlatform = globalThis.Spicetify?.Platform?.PlatformData?.app_platform;
            if (version) headers["Spotify-App-Version"] = version;
            if (appPlatform) headers["App-Platform"] = appPlatform;
            return await fetch(url, { headers, signal });
        } finally {
            cleanup();
        }
    };

    const res = await send(token);
    if (res.status !== 401) return res;

    const refreshed = await tryRefreshToken();
    if (!refreshed || refreshed === token) return res;
    return send(refreshed);
}

function rememberNotFound(trackId) {
    const now = Date.now();
    if (notFoundCache.size >= MAX_NOT_FOUND_ENTRIES) {
        for (const [id, expiresAt] of notFoundCache) {
            if (expiresAt <= now) notFoundCache.delete(id);
        }
        if (notFoundCache.size >= MAX_NOT_FOUND_ENTRIES) {
            const oldest = notFoundCache.keys().next().value;
            if (oldest !== undefined) notFoundCache.delete(oldest);
        }
    }
    notFoundCache.set(trackId, now + NOT_FOUND_TTL_MS);
}

function storeAnalysis(trackId, data) {
    if (analysisCache.size >= MAX_CACHE_ENTRIES) {
        const oldest = analysisCache.keys().next().value;
        if (oldest !== undefined) analysisCache.delete(oldest);
    }
    analysisCache.set(trackId, data);
}

export async function getAudioAnalysis(uri) {
    if (!uri || typeof uri !== "string") return null;
    if (!uri.startsWith("spotify:track:")) return null;

    const trackId = uri.split(":")[2];
    if (!trackId) return null;

    const missUntil = notFoundCache.get(trackId);
    if (missUntil && missUntil > Date.now()) return null;
    if (missUntil) notFoundCache.delete(trackId);

    const cached = analysisCache.get(trackId);
    if (cached) return cached;

    if (inFlight.has(trackId)) return inFlight.get(trackId);

    const url = `https://spclient.wg.spotify.com/audio-attributes/v1/audio-analysis/${encodeURIComponent(trackId)}?format=json`;
    const task = (async () => {
        try {
            const res = await authenticatedFetch(url);
            if (!res) return null;
            if (res.status === 404) {
                rememberNotFound(trackId);
                return null;
            }
            if (!res.ok) return null;
            const json = await res.json();
            if (!isAudioAnalysisData(json)) return null;
            storeAnalysis(trackId, json);
            return json;
        } catch {
            return null;
        } finally {
            inFlight.delete(trackId);
        }
    })();

    inFlight.set(trackId, task);
    return task;
}

export function clearAudioAnalysisCache() {
    analysisCache.clear();
    notFoundCache.clear();
    inFlight.clear();
}
