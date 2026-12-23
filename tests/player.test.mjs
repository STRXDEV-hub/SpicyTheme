import test from "node:test";
import assert from "node:assert/strict";
import {
    createPlayerEnhancements,
    extractCoverUrlFromItem,
    fetchAlbumDate,
    getCoverInfo,
    toHttpCover
} from "../src/playerEnhancements.js";

test("toHttpCover converts spotify:image URIs and upgrades DJ 300px artwork", () => {
    assert.equal(
        toHttpCover("spotify:image:ab67616d0000b273123456"),
        "https://i.scdn.co/image/ab67616d0000b273123456"
    );
    assert.equal(
        toHttpCover("https://seeded-session-images.scdn.co/v1/img/Your-DJ-Cover-Art-300.png"),
        "https://seeded-session-images.scdn.co/v1/img/Your-DJ-Cover-Art-1280.png"
    );
});

test("extractCoverUrlFromItem prioritizes item.images labels over metadata", () => {
    const item = {
        uri: "spotify:track:new",
        images: [
            { label: "small", url: "https://i.scdn.co/image/small-new" },
            { label: "large", url: "spotify:image:large-new" },
            { label: "xlarge", url: "spotify:image:xlarge-new" }
        ],
        metadata: {
            image_xlarge_url: "spotify:image:stale-prev"
        }
    };
    assert.equal(extractCoverUrlFromItem(item), "https://i.scdn.co/image/xlarge-new");
});

test("extractCoverUrlFromItem falls back to album.images, show.images, then metadata", () => {
    assert.equal(
        extractCoverUrlFromItem({
            album: { images: [{ url: "https://i.scdn.co/image/a1", width: 64 }, { url: "https://i.scdn.co/image/a2", width: 640 }] }
        }),
        "https://i.scdn.co/image/a2"
    );
    assert.equal(
        extractCoverUrlFromItem({
            show: { images: [{ label: "standard", url: "spotify:image:show1" }] }
        }),
        "https://i.scdn.co/image/show1"
    );
    assert.equal(
        extractCoverUrlFromItem({
            metadata: { image_large_url: "spotify:image:meta-large" }
        }),
        "https://i.scdn.co/image/meta-large"
    );
});

test("getCoverInfo reads overrideState album info and handles delayed hydration sequence", () => {
    const track1 = getCoverInfo({
        item: {
            uri: "spotify:track:1",
            album: { uri: "spotify:album:1", name: "Album One" },
            images: [{ label: "large", url: "spotify:image:cover1" }]
        }
    });
    assert.equal(track1.uri, "spotify:track:1");
    assert.equal(track1.albumUri, "spotify:album:1");
    assert.equal(track1.albumTitle, "Album One");
    assert.equal(track1.coverUrl, "https://i.scdn.co/image/cover1");

    // Simulate Spotify 1.3.14 initial songchange tick: new URI with stale cover from track 1
    const staleTick = getCoverInfo({
        item: {
            uri: "spotify:track:2",
            metadata: { image_xlarge_url: "spotify:image:cover1", album_uri: "spotify:album:2", album_title: "Album Two" }
        }
    });
    assert.equal(staleTick.uri, "spotify:track:2");
    assert.equal(staleTick.coverUrl, track1.coverUrl);

    // Subsequent update tick hydrates the real cover for track 2
    const hydratedTick = getCoverInfo({
        item: {
            uri: "spotify:track:2",
            images: [{ label: "large", url: "spotify:image:cover2" }],
            metadata: { album_uri: "spotify:album:2", album_title: "Album Two" }
        }
    });
    assert.equal(hydratedTick.coverUrl, "https://i.scdn.co/image/cover2");
    assert.notEqual(hydratedTick.coverUrl, track1.coverUrl);
});

test("getCoverInfo falls back to albumUri when item.uri is empty", () => {
    const info = getCoverInfo({
        item: {
            uri: "",
            album: { uri: "spotify:album:fallback", name: "Fallback Album", images: [{ label: "large", url: "spotify:image:cover" }] }
        }
    });
    assert.equal(info.uri, "spotify:album:fallback");
    assert.equal(info.albumTitle, "Fallback Album");
    assert.equal(info.coverUrl, "https://i.scdn.co/image/cover");
});

test("year line mounts after the artist overlay and remounts after React wipes the widget", () => {
    class FakeElement {
        constructor(tag, doc) {
            this.tagName = tag.toUpperCase();
            this.ownerDocument = doc;
            this.id = "";
            this.parentElement = null;
            this.children = [];
            this.style = { display: "" };
            this.innerHTML = "";
            this.dataset = {};
            this.textContent = "";
        }
        get isConnected() {
            let node = this;
            while (node.parentElement) node = node.parentElement;
            return node === this.ownerDocument.documentElement;
        }
        get previousElementSibling() {
            const parent = this.parentElement;
            if (!parent) return null;
            const index = parent.children.indexOf(this);
            return index > 0 ? parent.children[index - 1] : null;
        }
        appendChild(child) {
            if (child.parentElement) child.remove();
            child.parentElement = this;
            this.children.push(child);
            return child;
        }
        insertAdjacentElement(position, child) {
            if (position !== "afterend" || !this.parentElement) return null;
            if (child.parentElement) child.remove();
            const parent = this.parentElement;
            const index = parent.children.indexOf(this);
            child.parentElement = parent;
            parent.children.splice(index + 1, 0, child);
            return child;
        }
        remove() {
            if (!this.parentElement) return;
            const parent = this.parentElement;
            parent.children = parent.children.filter((c) => c !== this);
            this.parentElement = null;
        }
        closest() {
            return null;
        }
    }

    const doc = {
        documentElement: null,
        body: null,
        _byline: null,
        createElement(tag) {
            return new FakeElement(tag, doc);
        },
        querySelector(selector) {
            if (selector === '[data-testid="now-playing-widget-v2-byline"]') return doc._byline;
            if (selector === ".main-trackInfo-overlay") return doc._overlay;
            return null;
        },
        getElementById(id) {
            const visit = (node) => {
                if (node.id === id) return node;
                for (const child of node.children) {
                    const found = visit(child);
                    if (found) return found;
                }
                return null;
            };
            return visit(doc.documentElement);
        }
    };
    doc.documentElement = new FakeElement("html", doc);
    doc.body = new FakeElement("body", doc);
    doc.documentElement.appendChild(doc.body);
    const stack = new FakeElement("div", doc);
    const overlay = new FakeElement("div", doc);
    const byline = new FakeElement("span", doc);
    byline.closest = (selector) => (selector === ".main-trackInfo-overlay" ? overlay : null);
    overlay.appendChild(byline);
    stack.appendChild(overlay);
    doc.body.appendChild(stack);
    doc._byline = byline;
    doc._overlay = overlay;

    const prevDocument = globalThis.document;
    globalThis.document = doc;
    let settings = { showYearLine: true };
    const enhancements = createPlayerEnhancements({ getSettings: () => settings });
    try {
        enhancements.updateForTrack(
            {
                uri: "spotify:track:t1",
                albumUri: "",
                albumTitle: "Album <One>",
                isAd: false,
                isEpisode: false,
                meta: {}
            },
            { pulse: false }
        );
        const node = doc.getElementById("sd-track-year-line");
        assert.ok(node, "year line should be mounted");
        assert.equal(node.parentElement, stack);
        assert.equal(node.previousElementSibling, overlay);
        assert.equal(node.innerHTML, "<span>Album &lt;One&gt;</span>");

        // Ensure repeated checks do not duplicate or move the node.
        enhancements.ensureYearLineMounted();
        assert.equal(stack.children.filter((c) => c.id === "sd-track-year-line").length, 1);

        // Simulate React replacing the widget content on track change.
        overlay.remove();
        node.remove();
        const newOverlay = new FakeElement("div", doc);
        const newByline = new FakeElement("span", doc);
        newByline.closest = (selector) => (selector === ".main-trackInfo-overlay" ? newOverlay : null);
        newOverlay.appendChild(newByline);
        stack.appendChild(newOverlay);
        doc._byline = newByline;
        doc._overlay = newOverlay;

        enhancements.ensureYearLineMounted();
        let remounted = doc.getElementById("sd-track-year-line");
        assert.ok(remounted, "year line must remount after React wipes the widget");
        assert.equal(remounted.parentElement, stack);
        assert.equal(remounted.previousElementSibling, newOverlay);
        assert.equal(remounted.innerHTML, "<span>Album &lt;One&gt;</span>");

        // Simulate the host being absent during a track/ad transition: remember
        // the pending content and mount once the overlay appears again.
        remounted.remove();
        newOverlay.remove();
        doc._byline = null;
        doc._overlay = null;
        enhancements.ensureYearLineMounted();
        enhancements.updateForTrack(
            {
                uri: "spotify:track:t2",
                albumUri: "",
                albumTitle: "Advertisement",
                isAd: false,
                isEpisode: false,
                meta: {}
            },
            { pulse: false }
        );
        assert.equal(doc.getElementById("sd-track-year-line"), null);

        const adOverlay = new FakeElement("div", doc);
        stack.appendChild(adOverlay);
        doc._overlay = adOverlay;
        enhancements.ensureYearLineMounted();
        remounted = doc.getElementById("sd-track-year-line");
        assert.ok(remounted, "pending year line must mount once the overlay exists");
        assert.equal(remounted.previousElementSibling, adOverlay);
        assert.equal(remounted.innerHTML, "<span>Advertisement</span>");

        settings = { showYearLine: false };
        enhancements.syncVisibility();
        assert.equal(doc.getElementById("sd-track-year-line"), null);
    } finally {
        enhancements.dispose();
        if (prevDocument === undefined) delete globalThis.document;
        else globalThis.document = prevDocument;
    }
});

test("fetchAlbumDate falls back to the Web API and never caches failures", async () => {
    const prevSpicetify = globalThis.Spicetify;
    const prevFetch = globalThis.fetch;
    let fetchCalls = 0;
    globalThis.Spicetify = {
        GraphQL: {
            Request: async () => {
                throw new Error("graphql unavailable");
            },
            Definitions: { getAlbum: {} }
        },
        Platform: {
            AuthorizationAPI: { getState: () => ({ token: { accessToken: "test-token" } }) }
        }
    };
    try {
        globalThis.fetch = async (url, init) => {
            fetchCalls++;
            assert.match(String(url), /api\.spotify\.com\/v1\/albums\/albumFallback/);
            assert.equal(init.headers.Authorization, "Bearer test-token");
            return { ok: true, json: async () => ({ release_date: "1999-05-01" }) };
        };
        assert.equal(await fetchAlbumDate("spotify:album:albumFallback"), "1999");
        assert.equal(await fetchAlbumDate("spotify:album:albumFallback"), "1999");
        assert.equal(fetchCalls, 1, "successful lookup must be cached");

        globalThis.fetch = async () => {
            fetchCalls++;
            return { ok: false, status: 503, json: async () => ({}) };
        };
        assert.equal(await fetchAlbumDate("spotify:album:albumFailure"), "");
        assert.equal(await fetchAlbumDate("spotify:album:albumFailure"), "");
        assert.equal(fetchCalls, 3, "failed lookups must not be cached");
    } finally {
        if (prevSpicetify === undefined) delete globalThis.Spicetify;
        else globalThis.Spicetify = prevSpicetify;
        globalThis.fetch = prevFetch;
    }
});
