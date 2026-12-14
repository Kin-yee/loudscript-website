const byId = id => document.getElementById(id);
const { samples, labels } = JSON.parse(byId("recordings").textContent);
const sequence = byId("sequence");
const passage = byId("passage");
const error = byId("error");
const status = byId("share-status");
const fallback = byId("share-url");
const picker = byId("voice-picker");
let choice = new URLSearchParams(location.search).get("voice") === "male" ? "male" : "female";
const tracks = [...document.querySelectorAll(".track")].map(row => ({
    model: samples.find(s => s.voice === row.dataset.voice),
    audio: row.querySelector("audio"),
    play: row.querySelector(".play"),
    wave: row.querySelector(".wave"),
    slider: row.querySelector("input"),
    time: row.querySelector(".time")
}));

function comparisonUrl() {
    const url = new URL(location.pathname, location.origin);
    if (choice === "male") url.searchParams.set("voice", choice);
    return url;
}

byId("copy").hidden = false;
byId("copy").addEventListener("click", async () => {
    const url = comparisonUrl().href;
    try {
        await navigator.clipboard.writeText(url);
        if (url !== comparisonUrl().href) return;
        status.textContent = labels.copied;
        fallback.hidden = true;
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
let playingAll = false;
let frame;
let highlighted;

// Apple voices stay on the listener’s device. Never substitute a network or third-party voice.
const apple = byId("apple");
const synth = window.speechSynthesis;
let appleVoice;
let utterance;

function findAppleVoice() {
    if (utterance) return;
    const name = choice === "male" ? "Daniel" : "Samantha";
    appleVoice = synth.getVoices().find(v => v.localService && v.lang.startsWith("en-") &&
        v.voiceURI.startsWith("com.apple.voice.") && v.name === name);
    apple.hidden = !appleVoice;
    if (appleVoice) apple.textContent = labels.play + " · " + appleVoice.name;
}

if (synth) {
    synth.addEventListener("voiceschanged", findAppleVoice);
    apple.addEventListener("click", () => {
        const stopping = Boolean(utterance);
        reset();
        setSequence(false);
        if (stopping) return;
        error.textContent = "";
        const speech = new SpeechSynthesisUtterance(passage.textContent);
        speech.voice = appleVoice;
        speech.lang = appleVoice.lang;
        speech.onstart = () => { if (utterance === speech) highlight(0); };
        speech.onboundary = event => {
            if (utterance === speech && event.charIndex > passage.children[0].textContent.length) highlight(1);
        };
        speech.onend = speech.onerror = () => {
            if (utterance !== speech) return;
            utterance = null;
            highlight(-1);
            findAppleVoice();
        };
        utterance = speech;
        apple.textContent = labels.stop + " · " + appleVoice.name;
        synth.speak(speech);
    });
}

function setSequence(on) {
    playingAll = on;
    sequence.classList.toggle("running", on);
    sequence.querySelector("span").textContent = on ? labels.stop : labels.playAll;
}

function highlight(index) {
    const sentence = passage.children[index];
    if (highlighted === sentence) return;
    highlighted?.classList.remove("current");
    highlighted = sentence;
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
        play.setAttribute("aria-label", (playing ? labels.pause : labels.play) + " · " + track.model.label);
    }
    if (Number(slider.max) !== duration) slider.max = duration;
    slider.value = seconds;
    const display = clock(seconds) + " / " + clock(duration);
    if (time.textContent !== display) {
        time.textContent = display;
        slider.setAttribute("aria-valuetext", display);
    }
    wave.style.setProperty("--progress", Math.min(100, 100 * seconds / duration) + "%");
    if (active === track) highlight(seconds < sample.secondStart ? 0 : 1);
}

function tick() {
    if (!active || active.audio.paused) return;
    draw(active);
    frame = requestAnimationFrame(tick);
}

function reset() {
    cancelAnimationFrame(frame);
    if (utterance) {
        utterance = null;
        synth.cancel();
        findAppleVoice();
    }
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
    error.textContent = track.model.label + " · " + labels.error;
}

async function start(track) {
    if (active !== track) reset();
    active = track;
    error.textContent = "";
    const { audio } = track;
    if (audio.error) audio.load();
    try {
        await audio.play();
        cancelAnimationFrame(frame);
        tick();
    } catch (reason) {
        if (reason.name !== "AbortError") failed(track);
    }
}

function loadRecording(track) {
    const { audio, wave, model } = track;
    track.sample = model[choice];
    if (audio.getAttribute("src") !== track.sample.src) {
        audio.src = track.sample.src;
        audio.load();
    }
    const bars = track.sample.peaks.map((peak, i) => {
        const height = Math.max(1, peak * 0.22);
        return `M${4 * i + 2} ${24 - height}v${2 * height}`;
    }).join("");
    for (const path of wave.querySelectorAll("path")) path.setAttribute("d", bars);
    draw(track);
}

function showChoice() {
    for (const input of picker.querySelectorAll("input")) input.checked = input.value === choice;
    for (const track of tracks) loadRecording(track);
    if (synth) findAppleVoice();
    const { search } = comparisonUrl();
    for (const link of document.querySelectorAll(".mac-language-options a")) link.search = search;
}

picker.addEventListener("change", event => {
    reset();
    setSequence(false);
    error.textContent = status.textContent = "";
    fallback.hidden = true;
    choice = event.target.value;
    showChoice();
    history.replaceState(null, "", comparisonUrl());
});

showChoice();
picker.hidden = false;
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
        const next = tracks[tracks.indexOf(track) + 1];
        if (playingAll && next) start(next);
        else setSequence(false);
    });
}

sequence.hidden = false;
sequence.addEventListener("click", () => {
    reset();
    setSequence(!playingAll);
    if (playingAll) start(tracks[0]);
});

window.addEventListener("pagehide", () => {
    reset();
    setSequence(false);
});
