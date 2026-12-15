import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { locales, localizedLocales } from "./locales.mjs";
import { updateMacDownloadLinks } from "./release-pages.mjs";
import { latestMacRelease } from "./site-metadata.mjs";

const read = (file) => readFile(new URL("../" + file, import.meta.url), "utf8");

test("public Mac downloads link directly to the current DMG without JavaScript", async () => {
  const sitemap = await read("sitemap.xml");
  const landingPages = new Set(locales.map(locale => locale.output));
  for (const [, url] of sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)) {
    const file = new URL(url).pathname.replace(/\/$/, "/index.html").slice(1);
    const html = await read(file);
    assert.doesNotMatch(html, /<a\b[^>]*href="(?:https:\/\/loudscript\.app)?\/download\/?[?#"]/, file);
    const links = html.match(/<a\b[^>]*data-download-version=[^>]*>/g) ?? [];
    if (landingPages.has(file)) assert.equal(links.length, 3, file);
    if (file === "download/index.html") assert.equal(links.length, 1, file);
    if (links.length && html.includes("plausible.io/js/")) {
      assert.match(html, /<script defer src="\/js\/mac-download\.js\?v=[a-f0-9]+"><\/script>/, file);
    }
    for (const link of links) {
      assert.ok(link.includes(`href="${latestMacRelease.downloadUrl}"`), file);
      assert.ok(link.includes(`data-download-version="${latestMacRelease.version}"`), file);
      assert.doesNotMatch(link, /hreflang=/, file);
    }
  }
});

test("the curl copy button uses the displayed command and handles unavailable or denied clipboard access", async () => {
  const script = await read("js/copy-command.js");
  const html = await read("index.html");
  const command = { textContent: html.match(/<div class="mac-command">\s*<code[^>]*>(.*?)<\/code>/)[1].replace(/<[^>]+>/g, "") };
  const feedback = { textContent: "" };
  const button = {
    hidden: true, dataset: { copied: "Copied", manual: "Copy manually" },
    addEventListener(type, handler) { this[type] = handler; }
  };
  const document = { querySelector(selector) {
    return { ".mac-command code": command, ".mac-command button": button, '.mac-curl-note [role="status"]': feedback }[selector];
  } };
  runInNewContext(script, { document, navigator: {} });
  assert.equal(button.hidden, true);

  let copied, reset;
  const clipboard = { async writeText(value) { copied = value; } };
  runInNewContext(script, {
    document, navigator: { clipboard }, clearTimeout() {}, setTimeout(fn) { reset = fn; }
  });
  assert.equal(button.hidden, false);
  await button.click();
  assert.equal(copied, "curl -fLO https://loudscript.app/LoudScript.dmg");
  assert.equal(feedback.textContent, button.dataset.copied);
  reset();
  assert.equal(feedback.textContent, "");
  clipboard.writeText = async () => { throw new Error("Permission denied"); };
  await button.click();
  assert.equal(feedback.textContent, button.dataset.manual);
});

test("release builds refresh every marked link and leave other downloads alone", () => {
  const old = '<a href="https://example.com/old.dmg" download data-download-version="0.0.1">Mac</a>';
  const current = `<a href="${latestMacRelease.downloadUrl}" download data-download-version="${latestMacRelease.version}">Mac</a>`;
  const other = '<a href="/example.dmg">Example</a>';
  assert.equal(updateMacDownloadLinks(old + other + old), current + other + current);
});

test("Mac DMG Click tracks each release link without requiring analytics", async () => {
  const listeners = [{}, {}];
  const window = {};
  const document = { querySelectorAll(selector) {
    assert.equal(selector, 'a[data-download-version], a[href="https://loudscript.app/LoudScript.dmg"]');
    return listeners.map(handlers => ({ addEventListener(type, handler) { handlers[type] = handler; } }));
  } };
  runInNewContext(await read("js/mac-download.js"), { document, window });
  assert.doesNotThrow(() => listeners[0].click({ type: "click" }));
  const events = [];
  window.plausible = (...args) => events.push(args);
  listeners[0].click({ type: "click", defaultPrevented: true });
  listeners[1].auxclick({ type: "auxclick", button: 2 });
  assert.deepEqual(events, []);
  listeners[0].click({ type: "click" });
  listeners[1].auxclick({ type: "auxclick", button: 1 });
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
    ["kokoro-tts-mac", [english, mandarin]],
    ["supertonic-tts-mac", [supertonic, samples.es.find(s => s.voice === "supertonic")]]
  ]) {
    const page = await read(route + "/index.html");
    for (const clip of clips) {
      assert.ok(page.includes(clip.text), route + " lacks the transcript for " + clip.src);
      assert.ok([...page.matchAll(/<audio\b[^>]+>/g)].some(([tag]) =>
        tag.includes('src="' + clip.src + '"') && tag.includes('preload="none"') && tag.includes("controls")));
    }
  }
});

test("Mac fact links in llms.txt resolve to published pages and existing sections", async () => {
  const summary = await read("llms.txt");
  const sitemap = await read("sitemap.xml");
  const pages = new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url));
  const links = [...summary.matchAll(/\[[^\]]+\]\((https:\/\/loudscript\.app\/[^)]*)\)/g)];
  assert.ok(links.some(([, href]) => href.includes("#")), "missing section references");
  for (const [, href] of links) {
    const { origin, pathname, hash } = new URL(href);
    assert.ok(pages.has(origin + pathname), href);
    if (!hash) continue;
    const html = await read(pathname.replace(/\/$/, "/index.html").slice(1));
    assert.ok(html.includes('id="' + hash.slice(1) + '"'), href);
  }
});

test("llms.txt lists every English page in the sitemap", async () => {
  // The theme editor is an interactive tool, not documentation an assistant should cite.
  const unlisted = new Set(["https://loudscript.app/theme/"]);
  const localized = new RegExp(`^https://loudscript\\.app/(?:${localizedLocales.map(locale => locale.slug).join("|")})/`);
  const summary = await read("llms.txt");
  const sitemap = await read("sitemap.xml");
  const listed = new Set([...summary.matchAll(/\]\((https:\/\/loudscript\.app\/[^)#]*)\)/g)].map(([, href]) => href));
  const missing = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url)
    .filter(url => !localized.test(url) && !unlisted.has(url) && !listed.has(url));
  assert.deepEqual(missing, []);
});

test("Mac app schema matches localized features and PDF limits are visible in each FAQ", async () => {
  for (const locale of locales) {
    const copy = JSON.parse(await read("locales/" + locale.id + ".json"));
    const html = await read(locale.output);
    const schema = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    const app = schema["@graph"].find(item => item["@type"] === "SoftwareApplication");
    for (const key of ["selectedText", "export"]) {
      assert.ok(app.featureList.includes(copy["schema.feature." + key]), locale.id + " " + key);
    }
    const audio = copy["schema.feature.export"];
    for (const term of ["Apple", "Supertonic", "WAV"]) assert.ok(audio.includes(term), locale.id);
    const pdf = copy["faq.pdf.answer"];
    assert.ok(pdf.includes("50") && pdf.includes("75") && html.includes(pdf), locale.id);
  }
});

test("every localized engine table distinguishes WAV export from playback", async () => {
  for (const locale of locales) {
    const html = await read(locale.prefix + "offline-text-to-speech-mac/index.html");
    const table = html.match(/<section [^>]*aria-labelledby="comparison"[\s\S]*?<\/table>/)[0];
    const rows = [...table.matchAll(/<th scope="row">([^<]+)<\/th>([\s\S]*?)<\/tr>/g)];
    assert.equal(rows.length, 5, locale.id);
    for (const [, engine, row] of rows) {
      const cells = [...row.matchAll(/<td>([^<]+)<\/td>/g)];
      assert.equal(cells.length, 5, locale.id + " " + engine);
      assert.equal(cells.at(-1)[1] === "WAV", /Apple|Supertonic/.test(engine), locale.id + " " + engine);
    }
  }
});

test("Mac export limit agrees across the audio guide and the machine-readable summary", async () => {
  const guide = await read("text-to-audio-file-mac/index.html");
  const section = guide.match(/<h2 id="audio-limits">[\s\S]*?<\/section>/)[0];
  const summary = await read("llms.txt");
  const reference = summary.split("\n").find(line => line.includes("/text-to-audio-file-mac/#audio-limits"));
  for (const source of [section, reference]) assert.match(source, /100,000 UTF-16 code units/);
});
