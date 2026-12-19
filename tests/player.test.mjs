import test from "node:test";
import assert from "node:assert/strict";
import { extractCoverUrlFromItem, getCoverInfo, toHttpCover } from "../src/playerEnhancements.js";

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
