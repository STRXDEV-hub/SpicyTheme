import test from "node:test";
import assert from "node:assert/strict";
import { clearAudioAnalysisCache, getAudioAnalysis } from "../src/audioAnalysis.js";

function installMocks(fetchImpl) {
    const prevSpicetify = globalThis.Spicetify;
    const prevFetch = globalThis.fetch;
    globalThis.Spicetify = {
        Platform: {
            AuthorizationAPI: {
                getState: () => ({ isAuthorized: true, token: { accessToken: "test-token" } })
            },
            version: "1.0.0"
        }
    };
    globalThis.fetch = fetchImpl;
    clearAudioAnalysisCache();
    return () => {
        clearAudioAnalysisCache();
        if (prevSpicetify === undefined) delete globalThis.Spicetify;
        else globalThis.Spicetify = prevSpicetify;
        if (prevFetch === undefined) delete globalThis.fetch;
        else globalThis.fetch = prevFetch;
    };
}

test("getAudioAnalysis caches positive results and 404 misses", async () => {
    let calls = 0;
    const restore = installMocks(async (url) => {
        calls++;
        if (String(url).includes("missing")) {
            return { status: 404, ok: false, json: async () => ({}) };
        }
        return {
            status: 200,
            ok: true,
            json: async () => ({ track: { id: "ok" }, sections: [], beats: [], segments: [] })
        };
    });
    try {
        assert.equal(await getAudioAnalysis("spotify:track:missing"), null);
        assert.equal(await getAudioAnalysis("spotify:track:missing"), null);
        assert.equal(calls, 1, "404 should be negatively cached");

        const first = await getAudioAnalysis("spotify:track:ok");
        assert.ok(first && Array.isArray(first.sections));
        const second = await getAudioAnalysis("spotify:track:ok");
        assert.equal(second, first, "successful analysis should be cached");
        assert.equal(calls, 2);
    } finally {
        restore();
    }
});

test("getAudioAnalysis does not cache transient server failures", async () => {
    let calls = 0;
    const restore = installMocks(async () => {
        calls++;
        if (calls === 1) return { status: 503, ok: false, json: async () => ({}) };
        return {
            status: 200,
            ok: true,
            json: async () => ({ track: { id: "retry" }, sections: [], beats: [], segments: [] })
        };
    });
    try {
        assert.equal(await getAudioAnalysis("spotify:track:retry"), null);
        const retried = await getAudioAnalysis("spotify:track:retry");
        assert.ok(retried, "transient failure must be retryable");
        assert.equal(calls, 2);
    } finally {
        restore();
    }
});
