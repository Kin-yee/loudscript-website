import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { locales, hreflangAlternates, localizedUrl } from "./locales.mjs";

const root = new URL("../", import.meta.url);
const read = file => readFile(new URL(file, root), "utf8");
const copy = JSON.parse(await read("data/voices.json"));
const sitemap = await read("sitemap.xml");
const page = await read("voices/index.html");
const recordings = html => html.match(/<script id="recordings" type="application\/json">(.*?)<\/script>/)[1];
const { samples } = JSON.parse(recordings(page));

test("voice comparisons are discoverable in every locale with reciprocal alternates", async () => {
  for (const locale of locales) {
    const { id, prefix } = locale;
    const html = await read(prefix + "voices/index.html");
    const canonical = localizedUrl(locale, "voices");
    const entry = sitemap.split("<url>").find(block => block.includes(`<loc>${canonical}</loc>`));
    assert.ok(entry && html.includes(`rel="canonical" href="${canonical}"`), id);
    for (const [lang, url] of hreflangAlternates("voices")) {
      const link = `rel="alternate" hreflang="${lang}" href="${url}"`;
      assert.ok(html.includes(link) && entry.includes(link), link);
    }
    for (const file of [locale.output, prefix + "guides/index.html"]) {
      assert.ok((await read(file)).includes(`href="/${prefix}voices/"`), file);
    }
    assert.ok(html.includes(`href="/${prefix}offline-text-to-speech-mac/"`));
    assert.ok(html.includes(`<h1>${copy[id].heading}</h1>`));
    assert.deepEqual(Object.keys(copy[id]).sort(), Object.keys(copy.en).sort());
    assert.deepEqual(JSON.parse(recordings(html)), { samples, labels: copy[id] });
  }
});

test("only genuine matching previews have players, with native audio fallback", async () => {
  const sources = JSON.parse(await read("data/voice-samples.json"));
  assert.deepEqual(new Set(samples.map(s => s.src)), new Set(Object.values(sources).flat().map(s => s.src)));
  for (const { peaks, duration, ...clip } of samples) {
    assert.ok((await stat(new URL(clip.src.slice(1), root))).size > 0);
    assert.deepEqual(clip, Object.values(sources).flat().find(s => s.src === clip.src));
    assert.ok(duration >= clip.words.at(-1).end);
    assert.equal(peaks.length, 96);
    assert.equal(Math.max(...peaks), 100);
    assert.ok(peaks.every(p => p >= 0));
  }
  assert.equal(sources.en[0].text, sources.en[1].text);
  assert.ok(page.includes(sources.en[0].text));
  assert.deepEqual([...page.matchAll(/<audio controls preload="none"[^>]*src="([^"]+)"/g)].map(m => m[1]),
    sources.en.map(s => s.src));
  assert.match(page, /data-engine="pockettts" data-intel="true"><strong>PocketTTS/);
  assert.match(page, /data-engine="phonon" data-intel="false"><strong>Phonon/);
});

// Drive the real controller without a browser dependency. Use the generated choices and engine matrix.
const script = await read("js/voices.js");
function player(search = "") {
  const element = () => ({
    classList: { toggle() {}, add() {}, remove() {} }, style: { setProperty() {} },
    setAttribute() {}, addEventListener(name, handler) { this["on" + name] = handler; },
    children: [], append() {}, replaceChildren() {}, parentElement: {},
    querySelector: element, querySelectorAll: () => [], focus() {}, select() {}
  });
  const ids = Object.fromEntries([...page.matchAll(/ id="([^"]+)"/g)].map(([, id]) => [id, element()]));
  ids.recordings.textContent = recordings(page);
  for (const [, id, content] of page.matchAll(/<select id="(\w+)">(.*?)<\/select>/gs)) {
    const options = [...content.matchAll(/<option value="([^"]+)"([^>]*)>/g)].map(([, value, attrs]) =>
      ({ value, selected: attrs.includes("selected") }));
    Object.assign(ids[id], { id, options, value: (options.find(o => o.selected) ?? options[0]).value });
  }
  const engines = [...page.matchAll(/data-engine="(\w+)" data-intel="(\w+)"/g)].map(([, engine, intel]) =>
    ({ dataset: { engine, intel } }));
  const rows = [...page.matchAll(/data-voice="(\w+)"/g)].map(([, voice]) => {
    const audio = { ...element(), currentTime: 0, paused: true,
      async play() { this.paused = false; }, pause() { this.paused = true; } };
    const play = element();
    return { dataset: { voice }, audio, play, querySelector: key => ({ audio, ".play": play }[key] ?? element()) };
  });
  const document = {
    getElementById: id => ids[id], createElement: element, querySelector: element,
    querySelectorAll: key => ({ ".track": rows, "[data-engine]": engines }[key] ?? [])
  };
  const navigator = {};
  runInNewContext(script, {
    document, navigator, window: element(), URL, URLSearchParams, history: { replaceState() {} },
    location: { pathname: "/de/voices/", origin: "https://loudscript.app", search },
    requestAnimationFrame() {}, cancelAnimationFrame() {}
  });
  return { ids, rows, engines, navigator };
}

test("filters stop playback and distinguish incompatible engines, language gaps and unavailable previews", () => {
  const { ids, rows, engines } = player("?mac=bogus&speed=99&language=none");
  assert.deepEqual([ids.mac.value, ids.speed.value, ids.language.value], ["all", "1", "en"]);
  rows[1].play.onclick();
  ids.mac.value = "intel";
  ids.mac.onchange();
  assert.ok(rows[1].audio.paused);
  assert.deepEqual(rows.map(row => row.hidden), [false, true]);
  assert.deepEqual(engines.filter(e => !e.hidden).map(e => e.dataset.engine), ["pockettts"]);
  ids.language.value = "zh-Hans";
  ids.language.onchange();
  assert.ok(rows.every(row => row.hidden));
  assert.equal(ids.result.textContent, copy.en.empty);
  ids.mac.value = "silicon";
  ids.mac.onchange();
  assert.equal(rows[1].audio.src, "/audio/kokoro.82m.zh.m4a");
  assert.equal(ids.result.textContent, copy.en.single);
});

test("play both hands off, speed changes apply immediately and manual playback is exclusive", () => {
  const { ids, rows: [a, b] } = player();
  ids.sequence.onclick();
  assert.equal(a.audio.paused, false);
  ids.speed.value = "1.5";
  ids.speed.onchange();
  assert.equal(a.audio.playbackRate, 1.5);
  a.audio.onended();
  assert.equal(b.audio.paused, false);
  assert.equal(b.audio.playbackRate, 1.5);
  a.play.onclick();
  assert.ok(b.audio.paused);
  a.audio.onerror();
  assert.ok(a.audio.paused);
  assert.ok(ids.error.textContent.includes(copy.en.error));
});

test("sharing preserves localized settings, drops unrelated parameters and handles clipboard denial", async () => {
  const { ids, navigator } = player("?language=fr&mac=intel&speed=1.25&other=omit");
  let link;
  navigator.clipboard = { async writeText(value) { link = value; } };
  await ids.copy.onclick();
  assert.equal(link, "https://loudscript.app/de/voices/?mac=intel&language=fr&speed=1.25");
  assert.equal(ids["share-status"].textContent, copy.en.copied);
  navigator.clipboard = undefined;
  await ids.copy.onclick();
  assert.equal(ids["share-url"].value, link);
  assert.equal(ids["share-url"].hidden, false);
});
