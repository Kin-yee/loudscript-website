import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import test from "node:test";
import { locales, hreflangAlternates, localizedUrl } from "./locales.mjs";

const root = new URL("../", import.meta.url);
const read = file => readFile(new URL(file, root), "utf8");
const sitemap = await read("sitemap.xml");
const labels = JSON.parse(await read("data/guide-library.json"));

for (const locale of locales) {
  test(`${locale.id} guide links, search hits and section navigation resolve`, async () => {
    const folder = `${locale.prefix}guides/`;
    const home = await read(locale.output);
    assert.ok(home.match(/<header class="mac-nav">[\s\S]*?<\/header>/)[0].includes(`href="/${folder}"`));
    const hub = await read(folder + "index.html");
    assert.ok(hub.includes(`<h1>${labels[locale.id].title}</h1>`));
    assert.deepEqual(Object.keys(labels[locale.id]).sort(), Object.keys(labels.en).sort());
    assert.ok(!hub.includes("undefined"));
    // The Mac release job only commits changes to its existing list of release pages.
    assert.ok(hub.includes('href="https://loudscript.app/LoudScript.dmg" download'));
    assert.ok(!hub.includes("data-download-version"));
    const url = localizedUrl(locale, "guides");
    assert.ok(hub.includes(`rel="canonical" href="${url}"`));
    assert.ok(sitemap.includes(`<loc>${url}</loc>`));
    const meta = property => hub.match(new RegExp(`<meta (?:property|name)="${property}" content="([^"]*)">`))?.[1];
    assert.equal(meta("og:url"), url);
    assert.ok(meta("og:title")?.trim());
    assert.equal(meta("og:title"), hub.match(/<title>([^<]+)<\/title>/)[1]);
    const schema = JSON.parse(hub.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    assert.equal(schema["@type"], "CollectionPage");
    assert.equal(schema.url, url);
    for (const [lang, href] of hreflangAlternates("guides")) {
      assert.ok(hub.includes(`hreflang="${lang}" href="${href}"`));
    }

    const pages = new Map();
    for (const [, href, lang, key] of hub.matchAll(/<a href="\/([^"]+)" hreflang="([^"]+)" data-guide="([^"]+)"/g)) {
      assert.ok(lang === "en" || lang === locale.id);
      if (lang !== "en") assert.ok(href.startsWith(locale.prefix));
      const html = await read(href + "index.html");
      assert.ok(html.includes(`data-guide="${key}" aria-current="page"`), href);
      assert.equal(html.match(/class="guide-side"/g)?.length, 1, href);
      if (key !== "home") pages.set(key, html);
    }
    const index = JSON.parse(await read(folder + "search.json"));
    assert.deepEqual(new Set(index.map(entry => entry.key)), new Set(pages.keys()));
    for (const { key, id, title } of index) {
      assert.ok(title.trim());
      if (!id) continue;
      const article = pages.get(key);
      assert.ok(article.includes(`<h2 id="${id}">`), title);
      assert.ok(article.includes(`href="#${id}"`), title);
    }
  });
}

test("each guide hub has its own title", async () => {
  const titles = await Promise.all(locales.map(async ({ prefix }) =>
    (await read(prefix + "guides/index.html")).match(/<title>([^<]+)<\/title>/)[1]));
  assert.equal(new Set(titles).size, titles.length, titles.join(" / "));
});

test("guide sidebars ship in the state guides.js keeps on load, so the article never shifts", async () => {
  const files = (await readdir(root, { recursive: true })).filter(file => file.endsWith("index.html"));
  let sidebars = 0;
  for (const file of files) {
    const sidebar = (await read(file)).match(/<aside class="guide-side">[\s\S]*?<\/aside>/)?.[0];
    if (!sidebar) continue;
    sidebars++;
    const tag = name => sidebar.match(new RegExp(`<\\w+ (?:id|class)="${name}"[^>]*>`))[0];
    assert.match(tag("guide-toggle"), /aria-expanded="false"/, file);
    for (const name of ["guide-toggle", "guide-search", "guide-topics"]) {
      assert.doesNotMatch(tag(name), /\shidden[\s>]/, `${file} ${name}`);
    }
  }
  assert.ok(sidebars > 0);
});

test("English workflow guides are linked from every hub and stay independent of versioned releases", async () => {
  for (const route of ["proofread-manuscript-mac", "listen-to-research-papers-mac", "supertonic-tts-mac"]) {
    const page = await read(route + "/index.html");
    assert.ok(page.includes('href="https://loudscript.app/LoudScript.dmg" download'), route);
    assert.ok(!page.includes("data-download-version"), route);
    for (const { id, prefix } of locales) {
      const hub = await read(prefix + "guides/index.html");
      const article = hub.match(/<article class="seo-page">([\s\S]*?)<\/article>/)[1];
      const link = article.match(new RegExp(`<a href="/${route}/" hreflang="en">.*?</a>`));
      assert.ok(link, `${id} hub lacks ${route}`);
      assert.equal(link[0].includes(">EN</small>"), id !== "en", route);
    }
  }
});
