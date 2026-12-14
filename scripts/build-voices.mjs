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
// These are the Mac app's model versions. Each pair uses the same English passage.
const samples = [
  { voice: "supertonic", label: "Supertonic", version: "v3",
    female: "/audio/supertonic.v3.f1.en.m4a", male: "/audio/supertonic.v3.m1.en.m4a" },
  { voice: "kokoro", label: "Kokoro", version: "82M · ANE v3",
    female: "/audio/kokoro.v3.heart.en.m4a", male: "/audio/kokoro.v3.michael.en.m4a" },
  { voice: "pockettts", label: "PocketTTS", version: "v2.1 · INT8",
    female: "/audio/pockettts.alba.en.m4a", male: "/audio/pockettts.peter.en.m4a" },
  { voice: "phonon", label: "Phonon", version: "31M · EN",
    female: "/audio/phonon.zoey.en.m4a", male: "/audio/phonon.easton.en.m4a" }
];
const passage = previews.en[0].text;
if (previews.en.some(s => s.text !== passage) || !passage.startsWith("Welcome! ")) {
  throw new Error("Check the comparison recordings against the English passage");
}

// Store measured amplitudes so the ordinary site build does not need ffmpeg.
function analyze(src) {
  const file = fileURLToPath(new URL(src.slice(1), root));
  const pcm = execFileSync("ffmpeg", ["-v", "error", "-i", file,
    "-ac", "1", "-f", "s16le", "-"]);
  const peaks = Array(96).fill(0);
  for (let i = 0; i < pcm.length; i += 2) {
    const bar = Math.floor(i * peaks.length / pcm.length);
    peaks[bar] = Math.max(peaks[bar], Math.abs(pcm.readInt16LE(i)));
  }
  const max = Math.max(...peaks);
  if (!max) throw new Error(`Silent recording: ${src}`);
  // The first pause separates “Welcome!” from the second sentence.
  const pauses = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-af",
    "silencedetect=noise=-35dB:d=0.2,ametadata=print:file=-", "-f", "null", "-"], { encoding: "utf8" });
  const secondStart = Number(pauses.match(/silence_end=([\d.]+)/)?.[1]);
  if (!(secondStart > 0 && secondStart < 2)) throw new Error(`Check sentence boundary: ${src}`);
  const duration = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration",
    "-of", "csv=p=0", file]));
  return { duration, secondStart, peaks: peaks.map(value => Math.round(100 * Math.sqrt(value / max))) };
}

const scriptJson = value => JSON.stringify(value).replaceAll("<", "\\u003c");
const peaksFile = "data/voice-waveforms.json";
if (process.argv.includes("--waveforms")) {
  const lines = samples.flatMap(s => [s.female, s.male]).map(src => `  "${src}": ${JSON.stringify(analyze(src))}`);
  await writeFile(new URL(peaksFile, root), "{\n" + lines.join(",\n") + "\n}\n");
}
const waveforms = await json(peaksFile);
for (const sample of samples) {
  for (const choice of ["female", "male"]) {
    const src = sample[choice];
    if (!waveforms[src]) throw new Error(`Missing audio analysis for ${src}`);
    sample[choice] = { src, ...waveforms[src] };
  }
}

for (const locale of locales) {
  const { id, prefix } = locale;
  const t = copy[id];
  const m = await json(`locales/${id}.json`);
  const canonical = localizedUrl(locale, "voices");
  const values = {
    ...t, lang: id, textDirection: locale.textDirection, ogLocale: locale.ogLocale,
    canonical,
    ogAlternates: locale.ogAlternateLocales.map(code => `<meta property="og:locale:alternate" content="${code}">`).join("\n    "),
    schema: scriptJson({
      "@context": "https://schema.org",
      "@type": "CollectionPage",
      url: canonical,
      name: t.title,
      description: t.description,
      inLanguage: id,
      isPartOf: { "@type": "WebSite", name: "LoudScript", url: locale.canonical },
      hasPart: samples.flatMap(sample => ["female", "male"].map(choice => ({
        "@type": "AudioObject",
        name: `${sample.label} ${sample.version} · ${t[choice]}`,
        contentUrl: new URL(sample[choice].src, canonical).href,
        encodingFormat: "audio/mp4",
        duration: `PT${sample[choice].duration}S`,
        inLanguage: "en",
        transcript: passage
      })))
    }),
    alternates: hreflangAlternates("voices").map(([lang, url]) => `<link rel="alternate" hreflang="${lang}" href="${url}">`).join("\n    "),
    languages: languageNavigation("voices", id, locale.languageAria),
    homeUrl: locale.href, homeLabel: m["nav.homeAria"], navigation: m["nav.pageAria"],
    overview: localizedGuideText[id]?.Overview ?? "Overview", download: m["nav.downloadDmg"],
    guides: m["nav.guides"], guide: m["guides.voices.title"],
    passage: passage.replace("Welcome! ", "<span>Welcome!</span> <span>") + "</span>",
    tracks: samples.map(sample => {
      return `<div class="track" data-voice="${sample.voice}">
                    <button class="play" type="button" aria-label="${t.play} · ${sample.label}" hidden>
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4v16l13-8Z"/><path d="M5 4h5v16H5zM14 4h5v16h-5z"/></svg>
                    </button>
                    <div><h2>${sample.label}</h2><small translate="no">${sample.version}</small></div>
                    <audio controls preload="none" lang="en" aria-label="${sample.label}" src="${sample.female.src}"></audio>
                    <div class="wave" hidden>
                        <svg viewBox="0 0 384 48" preserveAspectRatio="none" aria-hidden="true"><path/><path/></svg>
                        <input type="range" min="0" step="0.05" value="0" aria-label="${t.seek} · ${sample.label}">
                    </div>
                    <span class="time" aria-hidden="true"></span>
                </div>`;
    }).join("\n                "),
    recordings: scriptJson({ samples, labels: t })
  };
  const page = template.replace('content="noindex, follow" data-build-only="robots"', 'content="index, follow"')
    .replace(/\{\{(\w+)\}\}/g, (_, key) => {
      if (!values[key]) throw new Error(`Unknown voice token ${key} in ${id}`);
      return values[key];
    });
  await mkdir(new URL(prefix + "voices/", root), { recursive: true });
  await writeFile(new URL(prefix + "voices/index.html", root), page);
}
