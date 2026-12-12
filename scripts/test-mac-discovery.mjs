import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { latestMacRelease } from "./site-metadata.mjs";

const read = (file) => readFile(new URL("../" + file, import.meta.url), "utf8");

test("Mac DMG Click is attached to the current release only, without requiring analytics", async () => {
  const page = await read("download/index.html");
  assert.match(page, /<script defer src="\/js\/mac-download\.js\?v=[a-f0-9]+"><\/script>/);
  const links = page.match(/<a [^>]*data-download-version=[^>]+>/g);
  assert.equal(links?.length, 1);
  assert.ok(links[0].includes('href="' + latestMacRelease.downloadUrl + '"'));
  const listeners = {};
  const link = { addEventListener(type, handler) { listeners[type] = handler; } };
  const window = {};
  const document = { querySelector(selector) {
    assert.equal(selector, "a[data-download-version]");
    return link;
  } };
  runInNewContext(await read("js/mac-download.js"), { document, window });
  assert.doesNotThrow(() => listeners.click({ type: "click" }));
  const events = [];
  window.plausible = (...args) => events.push(args);
  listeners.click({ type: "click", defaultPrevented: true });
  listeners.auxclick({ type: "auxclick", button: 2 });
  assert.deepEqual(events, []);
  listeners.click({ type: "click" });
  listeners.auxclick({ type: "auxclick", button: 1 });
  assert.deepEqual(events, [["Mac DMG Click"], ["Mac DMG Click"]]);
});

test("voice comparisons use the advertised recordings and matching transcripts", async () => {
  const samples = JSON.parse(await read("data/voice-samples.json"));
  const english = samples.en.find(s => s.voice === "kokoro");
  const mandarin = samples["zh-Hans"].find(s => s.voice === "kokoro");
  const supertonic = samples.en.find(s => s.voice === "supertonic");
  assert.equal(english.text, supertonic.text);
  for (const [route, clips] of [
    ["macos-text-to-speech", [english, supertonic]],
    ["kokoro-tts-mac", [english, mandarin]]
  ]) {
    const page = await read(route + "/index.html");
    for (const clip of clips) {
      assert.ok(page.includes(clip.text), route + " lacks the transcript for " + clip.src);
      assert.ok([...page.matchAll(/<audio\b[^>]+>/g)].some(([tag]) =>
        tag.includes('src="' + clip.src + '"') && tag.includes('preload="none"') && tag.includes("controls")));
    }
  }
});
