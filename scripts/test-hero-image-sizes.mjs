// Run with: node --test scripts/test-hero-image-sizes.mjs
import assert from "node:assert/strict";
import { access, readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { locales } from "./locales.mjs";

const defaultRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const root = process.env.SITE_ROOT ? path.resolve(process.env.SITE_ROOT) : defaultRoot;
const pages = ["templates/landing.html", ...locales.map((locale) => locale.output)];
const candidates = [
  ["images/home/shortcut-sky.webp", 1672, 941],
  ["images/home/demo-mac-poster-720.webp", 720, 406],
  ["images/home/demo-mac-poster.webp", 1440, 810]
];

function webpDimensions(bytes) {
  assert.equal(bytes.subarray(0, 4).toString(), "RIFF", "WebP has RIFF header");
  assert.equal(bytes.subarray(8, 12).toString(), "WEBP", "WebP has WEBP signature");
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const type = bytes.subarray(offset, offset + 4).toString();
    const size = bytes.readUInt32LE(offset + 4);
    const data = offset + 8;
    if (type === "VP8 ") return [bytes.readUInt16LE(data + 6) & 0x3fff, bytes.readUInt16LE(data + 8) & 0x3fff];
    if (type === "VP8L") {
      const bits = bytes.readUInt32LE(data + 1);
      return [(bits & 0x3fff) + 1, ((bits >> 14) & 0x3fff) + 1];
    }
    if (type === "VP8X") return [1 + bytes.readUIntLE(data + 4, 3), 1 + bytes.readUIntLE(data + 7, 3)];
    offset = data + size + (size % 2);
  }
  throw new Error("WebP dimensions chunk not found");
}

test("the shortcut sky is prioritized and the demo loads a responsive poster on every landing page", async () => {
  for (const page of pages) {
    const html = await readFile(path.join(root, page), "utf8");
    const hero = html.match(/<section class="mac-hero">([\s\S]*?)<\/section>/)?.[1];
    assert.ok(hero, page);
    const images = hero.match(/<img\b[^>]*>/g) ?? [];
    assert.equal(images.length, 1, page);
    assert.match(images[0], /src="\/images\/home\/shortcut-sky\.webp"/, page);
    assert.match(images[0], /width="1672" height="941"/, page);
    assert.match(images[0], /fetchpriority="high"/, page);
    assert.doesNotMatch(images[0], /loading="lazy"/, page);
    assert.match(hero, /class="ov-keys"[^>]+aria-keyshortcuts="Alt\+Meta\+R"/, page);

    const media = html.match(/<figure class="mac-demo-media">([\s\S]*?)<\/figure>/)?.[1];
    assert.ok(media, page);
    assert.match(media, /<source media="\(max-width: 600px\)" srcset="\/images\/home\/demo-mac-poster-720\.webp">/, page);
    assert.match(media, /<img src="\/images\/home\/demo-mac-poster\.webp"[^>]+width="1440" height="810" loading="lazy"/, page);
    assert.match(media, /<video [^>]+preload="none"[^>]+data-src-mobile="\/images\/home\/demo-mac-720\.mp4"/, page);
  }
});

test("sky and poster images exist and match their declared dimensions", async () => {
  for (const [relativePath, width, height] of candidates) {
    const file = path.join(root, relativePath);
    await access(file);
    assert.deepEqual(webpDimensions(await readFile(file)), [width, height], relativePath);
  }
});
