const byId = id => document.getElementById(id);
const { samples, labels } = JSON.parse(byId("recordings").textContent);
const mac = byId("mac");
const language = byId("language");
const speed = byId("speed");
const sequence = byId("sequence");
const passage = byId("passage");
const error = byId("error");
const status = byId("share-status");
const fallback = byId("share-url");
const filters = [mac, language, speed];
const engines = [...document.querySelectorAll("[data-engine]")];
const tracks = [...document.querySelectorAll(".track")].map(row => ({
    row,
    voice: row.dataset.voice,
    audio: row.querySelector("audio"),
    play: row.querySelector(".play"),
    wave: row.querySelector(".wave"),
    slider: row.querySelector("input"),
    time: row.querySelector(".time")
}));

// Only accept values in the rendered controls. Shared links omit unrelated query parameters.
const params = new URLSearchParams(location.search);
for (const select of filters) {
    const value = params.get(select.id);
    if ([...select.options].some(option => option.value === value)) select.value = value;
}

function comparisonUrl() {
    const url = new URL(location.pathname, location.origin);
    for (const select of filters) url.searchParams.set(select.id, select.value);
    return url;
}

function updateLinks() {
    status.textContent = "";
    fallback.hidden = true;
    const { search } = comparisonUrl();
    for (const link of document.querySelectorAll(".mac-language-options a")) link.search = search;
}

byId("copy").addEventListener("click", async () => {
    const url = comparisonUrl().href;
    try {
        await navigator.clipboard.writeText(url);
        if (url === comparisonUrl().href) status.textContent = labels.copied;
    } catch {
        if (url !== comparisonUrl().href) return;
        status.textContent = labels.manual;
        fallback.value = url;
        fallback.hidden = false;
        fallback.focus();
        fallback.select();
    }
});

let active;
let playingBoth = false;
let frame;
let highlighted;

function setSequence(on) {
    playingBoth = on;
    sequence.classList.toggle("running", on);
    sequence.querySelector("span").textContent = on ? labels.stop : labels.both;
}

function highlight(index) {
    const word = passage.children[index];
    if (highlighted === word) return;
    highlighted?.classList.remove("current");
    highlighted = word;
    highlighted?.classList.add("current");
}

function clock(seconds) {
    return Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");
}

function draw(track) {
    const { audio, slider, sample, wave, time, play } = track;
    const seconds = audio.currentTime;
    const duration = audio.duration || sample.duration;
    const playing = !audio.paused;
    if (playing !== track.playing) {
        play.classList.toggle("playing", playing);
        track.playing = playing;
        play.setAttribute("aria-label", (playing ? labels.pause : labels.play) + " · " + sample.label);
    }
    if (Number(slider.max) !== duration) slider.max = duration;
    slider.value = seconds;
    const display = clock(seconds) + " / " + clock(duration);
    if (time.textContent !== display) {
        time.textContent = display;
        slider.setAttribute("aria-valuetext", display);
    }
    wave.style.setProperty("--progress", Math.min(100, 100 * seconds / duration) + "%");
    if (active === track) highlight(sample.words.findIndex(w => seconds >= w.start && seconds < w.end));
}

function tick() {
    if (!active || active.audio.paused) return;
    draw(active);
    frame = requestAnimationFrame(tick);
}

function reset() {
    cancelAnimationFrame(frame);
    highlight(-1);
    const previous = active;
    active = null;
    if (!previous) return;
    previous.audio.pause();
    previous.audio.currentTime = 0;
    draw(previous);
}

function failed(track) {
    if (active !== track) return;
    reset();
    setSequence(false);
    error.textContent = track.sample.label + " · " + labels.error;
}

async function start(track) {
    if (active !== track) reset();
    active = track;
    error.textContent = "";
    const { audio } = track;
    if (audio.error) audio.load();
    audio.playbackRate = Number(speed.value);
    try {
        await audio.play();
        cancelAnimationFrame(frame);
        tick();
    } catch (reason) {
        if (reason.name !== "AbortError") failed(track);
    }
}

for (const track of tracks) {
    const { play, audio, wave, slider } = track;
    audio.controls = false;
    wave.hidden = play.hidden = false;
    play.addEventListener("click", () => {
        setSequence(false);
        if (audio.paused) start(track);
        else audio.pause();
    });
    slider.addEventListener("input", () => {
        if (active !== track) {
            reset();
            setSequence(false);
            active = track;
        }
        audio.currentTime = Number(slider.value);
        draw(track);
    });
    audio.addEventListener("pause", () => draw(track));
    audio.addEventListener("error", () => failed(track));
    audio.addEventListener("ended", () => {
        if (active !== track) return;
        reset();
        if (playingBoth && track === tracks[0]) start(tracks[1]);
        else setSequence(false);
    });
}

sequence.addEventListener("click", () => {
    reset();
    setSequence(!playingBoth);
    if (playingBoth) start(tracks[0]);
});

function showRecordings() {
    reset();
    setSequence(false);
    error.textContent = "";
    const matches = [];
    for (const engine of engines) {
        const compatible = mac.value !== "intel" || engine.dataset.intel === "true";
        const sample = samples.find(s => s.voice === engine.dataset.engine && s.lang === language.value);
        if (compatible && sample) matches.push(sample);
        engine.hidden = !compatible || Boolean(sample);
    }
    for (const track of tracks) {
        const sample = matches.find(s => s.voice === track.voice);
        track.row.hidden = !sample;
        if (!sample) continue;
        track.sample = sample;
        track.audio.src = sample.src;
        track.audio.lang = sample.lang;
        track.audio.defaultPlaybackRate = Number(speed.value);
        const bars = sample.peaks.map((peak, i) => {
            const height = Math.max(1, peak * 0.22);
            return `M${4 * i + 2} ${24 - height}v${2 * height}`;
        }).join("");
        for (const path of track.wave.querySelectorAll("path")) path.setAttribute("d", bars);
        draw(track);
    }
    sequence.hidden = matches.length !== 2;
    byId("result").textContent = matches.length === 2 ? "" : matches.length ? labels.single : labels.empty;
    passage.parentElement.hidden = !matches.length;
    if (!matches.length) return;
    const { text, words, lang } = matches[0];
    passage.lang = lang;
    passage.replaceChildren();
    let offset = 0;
    for (const { from, to } of words) {
        const word = document.createElement("span");
        word.textContent = text.slice(from, to);
        passage.append(text.slice(offset, from), word);
        offset = to;
    }
}

for (const select of filters) {
    select.addEventListener("change", () => {
        if (select === speed) {
            for (const { audio } of tracks) audio.defaultPlaybackRate = audio.playbackRate = Number(speed.value);
        } else showRecordings();
        updateLinks();
        history.replaceState(null, "", comparisonUrl());
    });
}
window.addEventListener("pagehide", () => {
    reset();
    setSequence(false);
});
showRecordings();
updateLinks();
document.querySelector(".settings").hidden = false;
