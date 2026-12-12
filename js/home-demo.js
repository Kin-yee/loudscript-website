const demo = document.querySelector(".mac-demo");

if (demo) {
    const media = demo.querySelector(".mac-demo-media");
    const video = media.querySelector("video");
    const toggle = media.querySelector(".mac-demo-toggle");
    const sound = media.querySelector(".mac-demo-sound");
    const progress = media.querySelector(".mac-demo-progress-bar");
    const cards = [...demo.querySelectorAll(".mac-step-card")];

    let wantsPlay = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let sourceBound = false;
    let pendingSeek = null;
    let lastTime = 0;
    let progressFrame = 0;

    const ensureSource = () => {
        if (sourceBound) return;
        sourceBound = true;
        const isMobile = window.matchMedia("(max-width: 600px)").matches;
        const src = isMobile ? video.dataset.srcMobile : video.dataset.srcDesktop;
        if (src && video.getAttribute("src") !== src) {
            video.src = src;
        }
    };

    const seekTo = (targetTime) => {
        pendingSeek = targetTime;
        if (video.readyState >= 1) {
            video.currentTime = targetTime;
            pendingSeek = null;
        }
    };

    const play = () => {
        ensureSource();
        return video.play().catch(() => {});
    };

    const updateProgress = () => {
        if (progress && Number.isFinite(video.duration) && video.duration > 0) {
            progress.style.transform = `scaleX(${Math.min(1, video.currentTime / video.duration)})`;
        }
    };

    const tickProgress = () => {
        updateProgress();
        if (!video.paused) {
            progressFrame = requestAnimationFrame(tickProgress);
        }
    };

    const showActiveChapter = () => {
        const time = pendingSeek ?? video.currentTime;
        if (pendingSeek === null && !video.muted && time < lastTime - 1) {
            // Re-mute after a full playback cycle so background audio does not loop forever.
            video.muted = true;
        }
        lastTime = video.currentTime;
        for (const card of cards) {
            const active = time >= Number(card.dataset.chapterStart) && time < Number(card.dataset.chapterEnd);
            card.classList.toggle("is-active", active);
            if (active) card.setAttribute("aria-current", "step");
            else card.removeAttribute("aria-current");
        }
        updateProgress();
    };

    const showPlayState = () => {
        const playing = !video.paused;
        media.classList.toggle("is-playing", playing);
        toggle.setAttribute("aria-label", playing ? toggle.dataset.labelPause : toggle.dataset.labelPlay);
        cancelAnimationFrame(progressFrame);
        if (playing) progressFrame = requestAnimationFrame(tickProgress);
        else updateProgress();
    };

    const showSoundState = () => {
        if (!sound) return;
        const unmuted = !video.muted;
        media.classList.toggle("is-unmuted", unmuted);
        sound.setAttribute("aria-label", unmuted ? sound.dataset.labelMute : sound.dataset.labelUnmute);
    };

    video.addEventListener("loadedmetadata", () => {
        if (pendingSeek !== null) {
            video.currentTime = pendingSeek;
            pendingSeek = null;
            showActiveChapter();
        }
    });
    video.addEventListener("playing", () => media.classList.add("is-started"), { once: true });
    video.addEventListener("play", showPlayState);
    video.addEventListener("pause", showPlayState);
    video.addEventListener("volumechange", showSoundState);
    video.addEventListener("timeupdate", showActiveChapter);
    video.addEventListener("seeked", showActiveChapter);

    document.addEventListener("loudscript:audio", (event) => {
        if (event.detail !== "demo" && !video.muted) {
            video.muted = true;
        }
    });

    toggle.addEventListener("click", () => {
        wantsPlay = video.paused;
        if (wantsPlay) play();
        else video.pause();
    });

    if (sound) {
        sound.addEventListener("click", () => {
            video.muted = !video.muted;
            showSoundState();
            if (!video.muted) {
                document.dispatchEvent(new CustomEvent("loudscript:audio", { detail: "demo" }));
                if (video.paused) {
                    wantsPlay = true;
                    play();
                }
            }
        });
        sound.hidden = false;
        showSoundState();
    }

    for (const card of cards) {
        const heading = card.querySelector("h3");
        const button = document.createElement("button");
        button.type = "button";
        button.className = "mac-step-seek";
        button.append(...heading.childNodes);
        heading.append(button);
        button.addEventListener("click", () => {
            wantsPlay = true;
            ensureSource();
            // The chapter controls can still be visible below a scrolled-off video.
            const bounds = media.getBoundingClientRect();
            if (bounds.top < 72 || bounds.bottom > window.innerHeight) {
                media.scrollIntoView({ block: "center" });
            }
            seekTo(Number(card.dataset.chapterStart));
            showActiveChapter();
            play();
        });
    }

    new IntersectionObserver((entries) => {
        if (wantsPlay && entries.at(-1).intersectionRatio >= 0.45) play();
        else video.pause();
    }, { threshold: [0, 0.45] }).observe(media);

    showActiveChapter();
    toggle.hidden = false;
    demo.classList.add("is-enhanced");
}

// Keep the main download within reach once the hero button scrolls away.
const header = document.querySelector(".mac-nav");
const download = document.querySelector(".mac-hero .mac-btn");
if (header && download) {
    new IntersectionObserver(([entry]) => {
        header.classList.toggle("compact", entry.boundingClientRect.bottom <= 80);
    }, { rootMargin: "-80px 0px 0px" }).observe(download);
}

// Existing articles link back to the guide index using this fragment.
function revealGuides() {
    if (location.hash === "#guides") document.querySelector("#guides").open = true;
}
window.addEventListener("hashchange", revealGuides);
revealGuides();
