import { mkdir, readFile, writeFile } from "node:fs/promises";
import { locales, hreflangAlternates, localizedUrl, siteUrl } from "./locales.mjs";
import { guideLastModified } from "./site-metadata.mjs";
import { languageNavigation, localizedGuideText } from "./build-localized-guides.mjs";
import { withoutGuideLayout } from "./guide-layout.mjs";

const root = new URL("../", import.meta.url);
const read = file => readFile(new URL(file, root), "utf8");
const write = (file, content) => writeFile(new URL(file, root), content);
const template = await read("templates/guides.html");
const voiceCopy = JSON.parse(await read("data/voices.json"));
const translations = JSON.parse(await read("data/guide-library.json"));
const previewAlt = "LoudScript showing extracted text on the left, the original PDF on the right and playback controls below.";

const groups = {
  start: ["home", "help"],
  reading: ["selected", "pdf", "capture", "proofread", "papers"],
  voices: ["models", "kokoro", "supertonic", "save"],
  compare: ["chooser", "native", "speechify", "elevenreader", "platform"]
};
const routes = {
  home: "guides",
  help: "help",
  selected: "read-selected-text-aloud-mac",
  pdf: "read-pdf-aloud-mac",
  capture: "screenshot-ocr-text-to-speech-mac",
  proofread: "proofread-manuscript-mac",
  papers: "listen-to-research-papers-mac",
  models: "offline-text-to-speech-mac",
  kokoro: "kokoro-tts-mac",
  supertonic: "supertonic-tts-mac",
  save: "text-to-audio-file-mac",
  chooser: "best-text-to-speech-app-for-mac",
  native: "macos-text-to-speech",
  speechify: "speechify-alternative-mac",
  elevenreader: "elevenreader-mac",
  platform: "loudscript-mac-vs-ios"
};
const icons = {
  home: "M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14",
  help: "M3 7h3m5 0h10M3 17h10m5 0h3M6 4h5v6H6zM13 14h5v6h-5z",
  selected: "M5 8V5h14v3m-7-3v14m-4 0h8",
  pdf: "M5 3h9l5 5v13H5zM14 3v6h5M9 13h6m-6 4h4",
  capture: "M8 3H4v4m12-4h4v4M4 17v4h4m12-4v4h-4M7 10h10M7 14h7",
  proofread: "M4 20l1-5L17 3l4 4L9 19l-5 1ZM14 6l4 4m-5 10h8",
  papers: "M8 3h12v14H8zM4 7v14h12M11 7h6m-6 3h6m-6 3h3",
  models: "M3 10v4m4-8v12m5-15v18m5-14v10m4-7v4",
  kokoro: "M12 20 4 12C-2 5 7 0 12 7c5-7 14-2 8 5Z",
  supertonic: "M3 12h4l3-9 4 18 3-9h4",
  save: "M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
  chooser: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
  native: "M3 4h18v13H3zM12 17v4m-4 0h8",
  speechify: "M4 9v6h4l6 5V4L8 9zM17 8q4 4 0 8m3-11q6 7 0 14",
  elevenreader: "M4 18v-6a8 8 0 0 1 16 0v6M4 13h4v7H5l-1-2m16-5h-4v7h3l1-2",
  platform: "M13 17H2V5h17v3M5 20h6m4-10h7v11h-7z",
  search: "M18 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0Zm-2 6 5 5",
  menu: "M3 6h18M3 12h18M3 18h18"
};
const icon = key => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${icons[key]}"/></svg>`;
const generated = markup => `<!-- LIBRARY_START -->${markup}<!-- LIBRARY_END -->`;
const text = html => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim()
  .replaceAll("&amp;", "&").replaceAll("&quot;", '"').replaceAll("&#39;", "'").replaceAll("&nbsp;", " ");

function searchEntries(key, article) {
  const sections = article.split(/<h2 id="/);
  const title = sections.shift().match(/<h1>(.*?)<\/h1>/s)?.[1];
  if (!title) throw new Error(`Missing heading in ${key}`);
  return [
    { key, title: text(title) },
    ...sections.map(section => {
      const [, id, heading, body] = section.match(/^([^"]+)">(.*?)<\/h2>(.*)$/s);
      return { key, id, title: text(heading), body: text(body) };
    })
  ];
}

for (const locale of locales) {
  const { id, prefix } = locale;
  const labels = { ...translations[id], kokoro: "Kokoro", supertonic: "Supertonic", speechify: "Speechify", elevenreader: "ElevenReader" };
  const m = JSON.parse(await read(`locales/${id}.json`));
  const localized = key => key === "home" || Object.hasOwn(guideLastModified, routes[key]);
  const href = key => `/${localized(key) ? prefix : ""}${routes[key]}/`;
  const target = key => `href="${href(key)}" hreflang="${localized(key) ? id : "en"}"`;
  const badge = key => localized(key) || id === "en" ? "" : ` <small aria-label="${m["fallback.englishPage"]}">EN</small>`;
  const directory = `${prefix}guides/`;
  const canonical = localizedUrl(locale, "guides");
  await mkdir(new URL(directory, root), { recursive: true });

  const linkList = keys => keys.map(key => `
                <a ${target(key)}>${icon(key)}${m[`guides.${key}.title`] ?? labels[key]}${badge(key)}<span aria-hidden="true">→</span></a>`).join("");
  const values = {
    ...labels,
    lang: id, textDirection: locale.textDirection, canonical,
    alternates: hreflangAlternates("guides").map(([lang, url]) => `<link rel="alternate" hreflang="${lang}" href="${url}">`).join("\n    "),
    ogLocale: locale.ogLocale,
    ogAlternates: locale.ogAlternateLocales.map(code => `<meta property="og:locale:alternate" content="${code}">`).join("\n    "),
    imageAlt: id === "en" ? previewAlt : localizedGuideText[id][previewAlt],
    schema: JSON.stringify({
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      url: canonical,
      name: labels.title,
      description: labels.intro,
      inLanguage: id,
      isPartOf: { "@id": `${siteUrl}/#website` },
      breadcrumb: {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "LoudScript", item: locale.canonical },
          { "@type": "ListItem", position: 2, name: m["nav.guides"], item: canonical }
        ]
      }
    }).replaceAll("<", "\\u003c"),
    languages: languageNavigation("guides", id, locale.languageAria),
    homeUrl: locale.href, libraryUrl: href("home"), selectedUrl: href("selected"),
    overview: localizedGuideText[id]?.Overview ?? "Overview",
    homeLabel: m["nav.homeAria"], navigation: m["nav.pageAria"], support: m["nav.support"], guides: m["nav.guides"],
    download: m["nav.downloadDmg"],
    selected: m["guides.selected.title"],
    tasks: ["pdf", "capture", "models", "save"].map(key => `
                <a ${target(key)} class="task-${key}">
                    ${icon(key)}<strong>${m[`features.${key}.title`]}${badge(key)}</strong>
                    <span>${m[`features.${key}.body`]}</span>
                </a>`).join(""),
    moreGuides: linkList(["proofread", "papers", "supertonic"]),
    comparisons: `<a href="/${prefix}voices/" hreflang="${id}">${icon("models")}${voiceCopy[id].heading}<span aria-hidden="true">→</span></a>` + linkList(groups.compare)
  };
  const hub = template.replace('content="noindex, follow" data-build-only="robots"', 'content="index, follow"')
    .replace(/\{\{(\w+)\}\}/g, (_, key) => {
      if (!values[key]) throw new Error(`Unknown library token ${key} in ${id}`);
      return values[key];
    });
  const index = [];
  for (const key of Object.keys(routes)) {
    const file = href(key).slice(1) + "index.html";
    const source = key === "home" ? hub : withoutGuideLayout(await read(file));
    const article = source.match(/<article class="seo-page">([\s\S]*?)<\/article>/)?.[1];
    if (!article) throw new Error(`Missing article in ${file}`);
    const entries = key === "home" ? [] : searchEntries(key, article);
    index.push(...entries);
    if (id !== "en" && !localized(key)) continue;

    const nav = Object.entries(groups).map(([group, entries]) => `
                    <div class="guide-group">
                        <b>${labels[group]}</b>
                        ${entries.map(item => `<a ${target(item)} data-guide="${item}"${item === key ? ' aria-current="page"' : ""}>${icon(item)}${labels[item]}${badge(item)}</a>`).join("\n                        ")}
                    </div>`).join("");
    const sidebar = `
        <aside class="guide-side">
            <div class="guide-tools">
                <button class="guide-toggle" type="button" aria-controls="guide-topics" aria-expanded="true" hidden>${icon("menu")}${localizedGuideText[id]?.Guides ?? m["nav.guides"]}</button>
                <label class="guide-search" hidden>${icon("search")}<input type="search" aria-label="${labels.search}" placeholder="${labels.search}" autocomplete="off" aria-keyshortcuts="Meta+k Control+k"><kbd aria-hidden="true">⌘ K</kbd></label>
            </div>
            <nav id="guide-topics" aria-label="${m["guides.label"]}">${nav}
            </nav>
            <div class="guide-results" hidden></div>
            <p class="guide-empty" role="status" hidden>${labels.empty}</p>
        </aside>
        `;
    const head = `
    <script>
        try {
            const saved = localStorage.getItem("loudscript.appearance");
            if (saved === "light" || saved === "dark") document.documentElement.dataset.appearance = saved;
        } catch { /* Follow the system. */ }
    </script>
    <link rel="stylesheet" href="/css/guides.css">
    <script defer src="/js/guides.js"></script>
    `;
    const sections = entries.filter(entry => entry.id);
    const outline = sections.length ? generated(`
        <nav class="guide-outline" aria-label="${labels.outline}">
            <b>${labels.outline}</b>
            ${sections.map(({ id, title }) => `<a href="#${id}">${title.replaceAll("&", "&amp;").replaceAll("<", "&lt;")}</a>`).join("\n            ")}
        </nav>`) : "";
    const html = source.replace("</head>", generated(head) + "</head>")
      .replace('<article class="seo-page">', generated(sidebar) + '<article class="seo-page">')
      .replace("</article>", "</article>" + outline);
    await write(file, html);
  }
  await write(directory + "search.json", JSON.stringify(index) + "\n");
}
