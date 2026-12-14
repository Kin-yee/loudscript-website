import { execFileSync } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { locales, hreflangAlternates, localizedUrl } from "./locales.mjs";
import { languageNavigation, localizedGuideText } from "./build-localized-guides.mjs";

const root = new URL("../", import.meta.url);
const read = file => readFile(new URL(file, root), "utf8");
const json = async file => JSON.parse(await read(file));
const template = await read("templates/voices.html");
const copy = await json("data/voices.json");
const previews = await json("data/voice-samples.json");
const engines = [
  { id: "supertonic", name: "Supertonic", intel: true },
  { id: "kokoro", name: "Kokoro", intel: false },
  { id: "pockettts", name: "PocketTTS", intel: true },
  { id: "phonon", name: "Phonon", intel: false }
];

// Store measured amplitudes so the ordinary site build does not need ffmpeg.
function waveform(src) {
  const pcm = execFileSync("ffmpeg", ["-v", "error", "-i", fileURLToPath(new URL(src.slice(1), root)),
    "-ac", "1", "-f", "s16le", "-"]);
  const peaks = Array(96).fill(0);
  for (let i = 0; i < pcm.length; i += 2) {
    const bar = Math.floor(i * peaks.length / pcm.length);
    peaks[bar] = Math.max(peaks[bar], Math.abs(pcm.readInt16LE(i)));
  }
  const max = Math.max(...peaks);
  if (!max) throw new Error(`Silent recording: ${src}`);
  return peaks.map(value => Math.round(100 * Math.sqrt(value / max)));
}

// Both Chinese pages use the same audio. Keep the transcript of the spoken wording.
const samples = [...new Map(Object.values(previews).flat().filter(s => s.lang !== "zh-Hant")
  .map(s => [s.src, s])).values()];
const peaksFile = "data/voice-waveforms.json";
if (process.argv.includes("--waveforms")) {
  const lines = samples.map(({ src }) => `  "${src}": ${JSON.stringify(waveform(src))}`);
  await writeFile(new URL(peaksFile, root), "{\n" + lines.join(",\n") + "\n}\n");
}
const peaks = await json(peaksFile);
for (const sample of samples) {
  const { src, lang, text } = sample;
  if (!peaks[src] || samples.some(s => s.lang === lang && s.text !== text)) {
    throw new Error(`Missing waveform or mismatched passage: ${src}`);
  }
  sample.peaks = peaks[src];
  sample.duration = (await json(src.replace("/audio/", "data/voice-samples/").replace(".m4a", ".json"))).duration;
}
const english = samples.filter(s => s.lang === "en");
const languageIds = [...new Set(samples.map(s => s.lang))];

for (const locale of locales) {
  const { id, prefix } = locale;
  const t = copy[id];
  const m = await json(`locales/${id}.json`);
  const compatibility = engine => engine.intel ? `Intel · ${t.silicon}` : t.silicon;
  const values = {
    ...t, lang: id, textDirection: locale.textDirection, ogLocale: locale.ogLocale,
    canonical: localizedUrl(locale, "voices"),
    alternates: hreflangAlternates("voices").map(([lang, url]) => `<link rel="alternate" hreflang="${lang}" href="${url}">`).join("\n    "),
    languages: languageNavigation("voices", id, locale.languageAria),
    homeUrl: locale.href, homeLabel: m["nav.homeAria"], navigation: m["nav.pageAria"],
    overview: localizedGuideText[id]?.Overview ?? "Overview", download: m["nav.downloadDmg"],
    guides: m["nav.guides"], guide: m["guides.voices.title"],
    options: languageIds.map(lang => `<option value="${lang}" lang="${lang}">${lang === "zh-Hans" ? "普通话" : locales.find(l => l.id === lang).nativeLabel}</option>`).join(""),
    speeds: [0.75, 1, 1.25, 1.5, 1.75, 2].map(rate =>
      `<option value="${rate}"${rate === 1 ? " selected" : ""}>${rate.toLocaleString(id)}×</option>`).join(""),
    passage: english[0].text,
    tracks: english.map(sample => {
      const engine = engines.find(e => e.id === sample.voice);
      return `<div class="track" data-voice="${engine.id}">
                    <button class="play" type="button" aria-label="${t.play} · ${engine.name}" hidden>
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8Z"/><path d="M5 4h5v16H5zM14 4h5v16h-5z"/></svg>
                    </button>
                    <div><h2>${engine.name}</h2><small>${compatibility(engine)}</small></div>
                    <audio controls preload="none" lang="en" aria-label="${engine.name}" src="${sample.src}"></audio>
                    <div class="wave" hidden>
                        <svg viewBox="0 0 384 48" preserveAspectRatio="none" aria-hidden="true"><path/><path/></svg>
                        <input type="range" min="0" step="0.05" value="0" aria-label="${t.seek} · ${engine.name}">
                    </div>
                    <span class="time" aria-hidden="true"></span>
                </div>`;
    }).join("\n                "),
    missingRows: engines.map(engine =>
      `<li data-engine="${engine.id}" data-intel="${engine.intel}"${english.some(s => s.voice === engine.id) ? " hidden" : ""}><strong>${engine.name}</strong> <span>${compatibility(engine)}</span></li>`).join(""),
    recordings: JSON.stringify({ samples, labels: t }).replaceAll("<", "\\u003c")
  };
  const page = template.replace('content="noindex, follow" data-build-only="robots"', 'content="index, follow"')
    .replace(/\{\{(\w+)\}\}/g, (_, key) => {
      if (!values[key]) throw new Error(`Unknown voice token ${key} in ${id}`);
      return values[key];
    });
  await mkdir(new URL(prefix + "voices/", root), { recursive: true });
  await writeFile(new URL(prefix + "voices/index.html", root), page);
}
