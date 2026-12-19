import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(resolve(root, "package.json"), "utf8"));

const banner = `/*!
 * SpicyDynamic v${pkg.version}
 * Spicy Lyrics-inspired dynamic Kawarp blur theme & extension for Spicetify
 * Rework of JulienMaille/spicetify-dynamic-theme styled after Spikerko/spicy-lyrics
 * Bundled offline with @kawarp/core — MIT License
 */`;

const result = await build({
    entryPoints: [resolve(root, "src/index.js")],
    outfile: resolve(root, "spicy-dynamic.js"),
    bundle: true,
    format: "iife",
    platform: "browser",
    target: ["chrome120"],
    minifySyntax: true,
    minifyWhitespace: false,
    minifyIdentifiers: false,
    legalComments: "inline",
    banner: { js: banner },
    define: {
        __SD_VERSION__: JSON.stringify(pkg.version)
    },
    logLevel: "info",
    metafile: true
});

const outBytes = Object.values(result.metafile.outputs)[0]?.bytes ?? 0;
console.log(`Built spicy-dynamic.js (${(outBytes / 1024).toFixed(1)} KB)`);
