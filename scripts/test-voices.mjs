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

test("localized search and sharing metadata describe all eight English recordings", async () => {
  const transcript = JSON.parse(await read("data/voice-samples.json")).en[0].text;
  for (const locale of locales) {
    const { id, prefix } = locale;
    const html = await read(prefix + "voices/index.html");
    const canonical = localizedUrl(locale, "voices");
    const { title, description } = copy[id];
    assert.ok(html.includes(`<title>${title} | LoudScript</title>`), id);
    for (const tag of ['name="description"', 'property="og:description"', 'name="twitter:description"']) {
      assert.ok(html.includes(`<meta ${tag} content="${description}">`), id);
    }
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
    assert.equal(schema.url, canonical);
    assert.equal(schema.inLanguage, id);
    assert.equal(schema.description, description);
    assert.equal(schema.hasPart.length, 8);
    for (const sample of samples) {
      assert.ok(description.includes(sample.label), id);
      for (const choice of ["female", "male"]) {
        const clip = sample[choice];
        const audio = schema.hasPart.find(item => item.contentUrl === new URL(clip.src, canonical).href);
        assert.equal(audio["@type"], "AudioObject");
        assert.ok(audio.name.includes(sample.label) && audio.name.includes(copy[id][choice]));
        assert.equal(audio.duration, `PT${clip.duration}S`);
        assert.equal(audio.inLanguage, "en");
        assert.equal(audio.transcript, transcript);
      }
    }
  }
});

test("all four models read the same two sentences with native audio fallback and a single voice selector", async () => {
  const sources = JSON.parse(await read("data/voice-samples.json"));
  const text = page.match(/<p id="passage"[^>]*>(.*?)<\/p>/)[1];
  assert.equal(text.match(/<span>/g).length, 2);
  assert.equal(text.replace(/<[^>]*>/g, ""), sources.en[0].text);
  assert.doesNotMatch(page, /<select|data-intel|data-engine|Mac processor/);
  assert.deepEqual(samples.map(s => s.label), ["Supertonic", "Kokoro", "PocketTTS", "Phonon"]);
  assert.equal(page.match(/role="radiogroup"/g).length, 1);
  assert.deepEqual([...page.matchAll(/name="voice" value="(\w+)"/g)].map(m => m[1]), ["female", "male"]);
  assert.deepEqual(samples.map(s => s.version), ["v3", "82M · ANE v3", "v2.1 · INT8", "31M · EN"]);
  const sourcesUsed = new Set();
  for (const { label, version, female, male } of samples) {
    assert.ok(page.includes(`<h2>${label}</h2><small translate="no">${version}</small>`));
    assert.ok(page.includes(`<audio controls preload="none" lang="en" aria-label="${label}" src="${female.src}"`));
    for (const { peaks, duration, secondStart, src } of [female, male]) {
      sourcesUsed.add(src);
      assert.ok((await stat(new URL(src.slice(1), root))).size > 0);
      assert.ok(secondStart > 0 && secondStart < 2 && duration > secondStart);
      assert.equal(peaks.length, 96);
      assert.equal(Math.max(...peaks), 100);
      assert.ok(peaks.every(p => p >= 0));
    }
  }
  assert.equal(sourcesUsed.size, 8);
  assert.ok(page.includes("Alba MacKenna"));
  assert.ok(page.includes("Peter Yearsley"));
  assert.ok(page.includes("Zoey / Easton"));
});

// Drive the real controller without a browser dependency.
const script = await read("js/voices.js");
function player(search = "?mac=intel&speed=2") {
  const element = () => ({
    classList: { toggle() {}, add() { this.current = true; }, remove() { this.current = false; } }, style: { setProperty() {} },
    setAttribute() {}, addEventListener(name, handler) { this["on" + name] = handler; },
    children: [], append() {}, replaceChildren() {}, parentElement: {},
    querySelector: element, querySelectorAll: () => [], focus() {}, select() {}
  });
  const ids = Object.fromEntries([...page.matchAll(/ id="([^"]+)"/g)].map(([, id]) => [id, element()]));
  ids.recordings.textContent = recordings(page);
  ids.passage.children = [element(), element()];
  const inputs = [{ value: "female" }, { value: "male" }];
  ids["voice-picker"].querySelectorAll = () => inputs;
  const rows = [...page.matchAll(/data-voice="(\w+)"/g)].map(([, voice]) => {
    const audio = { ...element(), currentTime: 0, paused: true,
      getAttribute() { return this.src; }, load() { this.currentTime = 0; },
      async play() { this.paused = false; }, pause() { this.paused = true; } };
    const play = element(), input = element();
    return { dataset: { voice }, audio, play, input, querySelector: key => ({ audio, ".play": play, input }[key] ?? element()) };
  });
  const document = {
    getElementById: id => ids[id], createElement: element, querySelector: element,
    querySelectorAll: key => key === ".track" ? rows : []
  };
  const navigator = {};
  runInNewContext(script, {
    document, navigator, window: element(), URL, URLSearchParams, history: { replaceState() {} },
    location: { pathname: "/de/voices/", origin: "https://loudscript.app", search },
    requestAnimationFrame() {}, cancelAnimationFrame() {}
  });
  return { ids, rows, navigator, inputs };
}

test("seeking highlights entire sentences until the recording ends", () => {
  const { ids, rows } = player();
  for (const { input, audio } of rows) {
    for (const seconds of [0.2, 1.8, 3.9]) {
      input.value = seconds;
      input.oninput();
      assert.deepEqual(ids.passage.children.map(node => Boolean(node.classList.current)),
        seconds < 1 ? [true, false] : [false, true]);
    }
    audio.onended();
    assert.ok(ids.passage.children.every(node => !node.classList.current));
  }
});

test("play all hands off between four models, manual playback is exclusive and errors stop playback", () => {
  const { ids, rows } = player();
  ids.sequence.onclick();
  for (const row of rows) {
    assert.deepEqual(rows.filter(track => !track.audio.paused), [row]);
    row.audio.onended();
  }
  assert.ok(rows.every(row => row.audio.paused));
  rows[2].play.onclick();
  rows[3].play.onclick();
  assert.ok(rows[2].audio.paused);
  rows[3].audio.onerror();
  assert.ok(rows[3].audio.paused);
  assert.ok(ids.error.textContent.includes(copy.en.error));
});

test("sharing preserves the locale, drops obsolete settings and handles clipboard denial", async () => {
  const { ids, navigator } = player();
  let link;
  navigator.clipboard = { async writeText(value) { link = value; } };
  await ids.copy.onclick();
  assert.equal(link, "https://loudscript.app/de/voices/");
  assert.equal(ids["share-status"].textContent, copy.en.copied);
  navigator.clipboard = undefined;
  await ids.copy.onclick();
  assert.equal(ids["share-url"].value, link);
  assert.equal(ids["share-url"].hidden, false);
});

test("switching voices stops the sequence, replaces every recording and shares the selected voice", async () => {
  const { ids, rows, navigator, inputs } = player("?voice=invalid");
  const sources = () => rows.map(row => row.audio.src);
  assert.deepEqual(sources(), samples.map(s => s.female.src));
  ids.sequence.onclick();
  ids["voice-picker"].onchange({ target: inputs[1] });
  assert.ok(rows.every(row => row.audio.paused && row.audio.currentTime === 0));
  assert.deepEqual(sources(), samples.map(s => s.male.src));
  assert.deepEqual(inputs.map(i => i.checked), [false, true]);
  let url;
  navigator.clipboard = { async writeText(value) { url = new URL(value); } };
  await ids.copy.onclick();
  assert.equal(url.href, "https://loudscript.app/de/voices/?voice=male");
  assert.deepEqual(player(url.search).rows.map(row => row.audio.src), sources());
  ids["voice-picker"].onchange({ target: inputs[0] });
  assert.deepEqual(sources(), samples.map(s => s.female.src));
});
