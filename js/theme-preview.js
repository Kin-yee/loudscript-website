import {
  BUILT_IN_THEMES,
  TOKEN_LABELS,
  V1_TOKENS,
  appImportURL,
  compositedOver,
  contrastChecks,
  decodeThemeFragment,
  describeDecodeError,
  encodeTheme,
  gradientColorAt,
  mixedWith,
  onAccentInk,
  parseHex,
  playButtonStops,
  rgbaToCSS,
  suggestedThemeFileName,
  themeToFileJSON,
  webShareURL
} from "./theme-codec.js?v=7812343c88";

const WAVEFORM_BASE_HEIGHTS = [
  28, 48, 76, 42, 92, 64, 34, 86, 98, 60,
  44, 82, 54, 70, 38, 66, 90, 50, 36, 26
];

const SAMPLE_SENTENCES = [
  "Listening turns long articles, notes, and PDFs into calm focus.",
  "Every sentence lights up in rhythm as LoudScript reads aloud on your Mac.",
  "Click any line in the reading pane to jump straight to that moment.",
  "Custom themes carry their light palette, dark palette, and waveform gradient in a single link."
];

export function initThemePreview(doc = document, win = window) {
  const root = doc.getElementById("theme-studio");
  if (!root) return null;

  const els = {
    banner: doc.getElementById("theme-banner"),
    bannerText: doc.getElementById("theme-banner-text"),
    eyebrow: doc.getElementById("theme-eyebrow"),
    title: doc.getElementById("theme-title"),
    subtitle: doc.getElementById("theme-subtitle"),
    modeToggle: doc.getElementById("theme-mode-toggle"),
    modeLightBtn: doc.getElementById("theme-mode-light"),
    modeDarkBtn: doc.getElementById("theme-mode-dark"),
    modeBadge: doc.getElementById("theme-mode-badge"),
    readerShell: doc.getElementById("theme-reader-shell"),
    chromeTitle: doc.getElementById("theme-chrome-title"),
    chromePill: doc.getElementById("theme-chrome-pill"),
    readingCopy: doc.getElementById("theme-reading-copy"),
    playBtn: doc.getElementById("theme-play-btn"),
    playIcon: doc.getElementById("theme-play-icon"),
    waveform: doc.getElementById("theme-waveform"),
    openAppLink: doc.getElementById("theme-open-app"),
    downloadJsonBtn: doc.getElementById("theme-download-json"),
    copyLinkBtn: doc.getElementById("theme-copy-link"),
    contrastPill: doc.getElementById("theme-contrast-pill"),
    gradientRow: doc.getElementById("theme-gradient-row"),
    gradientBar: doc.getElementById("theme-gradient-bar"),
    gradientStops: doc.getElementById("theme-gradient-stops"),
    swatchGrid: doc.getElementById("theme-swatch-grid"),
    galleryGrid: doc.getElementById("theme-gallery-grid")
  };

  const prefersDark = win.matchMedia("(prefers-color-scheme: dark)");
  const prefersReducedMotion = win.matchMedia("(prefers-reduced-motion: reduce)");

  let currentTheme = BUILT_IN_THEMES[0];
  let currentEncoded = encodeTheme(currentTheme);
  // Keep visitor preference separate from resolved appearance so visiting a single-palette
  // theme (e.g. Dracula) never overwrites their light/dark choice for adaptive themes.
  let preferredAppearance = prefersDark.matches ? "dark" : "light";
  let resolvedAppearance = preferredAppearance;
  let isSharedCustom = false;
  let activeSentence = 1;
  let sentenceSpans = [];
  let isPlaying = false;
  let sentenceTimer = 0;
  let waveTimer = 0;
  let wavePhase = 0;

  function supportedAppearances(theme) {
    const list = [];
    if (theme.light) list.push("light");
    if (theme.dark) list.push("dark");
    return list;
  }

  function resolveAppearance(theme, preferred) {
    const supported = supportedAppearances(theme);
    if (supported.includes(preferred)) return preferred;
    return supported[0] || "dark";
  }

  function appearanceLabel(theme) {
    if (theme.light && theme.dark) return "Light & Dark theme";
    if (theme.light) return "Light-only theme";
    return "Dark-only theme";
  }

  function buildSidebarGlow(palette, appearance) {
    if (!palette.accentGradient) return { gradient: "none", opacity: "0" };
    const peak = appearance === "dark" ? 0.56 : 0.28;
    const reversed = [...palette.accentGradient].reverse();
    const stops = reversed.map((hex, index) => {
      const pos = index / (reversed.length - 1);
      const parsed = parseHex(hex);
      const alpha = peak * (1 - pos);
      return `${rgbaToCSS({ ...parsed, a: alpha })} ${Math.round(pos * 84)}%`;
    });
    return {
      gradient: `radial-gradient(ellipse at 35% 100%, ${stops.join(", ")}, transparent 94%)`,
      opacity: "1"
    };
  }

  function renderWaveform(palette) {
    els.waveform.textContent = "";
    const count = WAVEFORM_BASE_HEIGHTS.length;
    for (let i = 0; i < count; i += 1) {
      const bar = doc.createElement("span");
      bar.className = "theme-waveform-bar";
      const position = i / (count - 1);
      const color = palette.accentGradient
        ? rgbaToCSS(gradientColorAt(palette.accentGradient, position))
        : palette.accent;
      bar.style.backgroundColor = color;
      bar.style.setProperty("--bar-h", `${WAVEFORM_BASE_HEIGHTS[i]}%`);
      els.waveform.append(bar);
    }
  }

  function mountSentencesOnce() {
    if (sentenceSpans.length === SAMPLE_SENTENCES.length) return;
    els.readingCopy.textContent = "";
    sentenceSpans = [];
    SAMPLE_SENTENCES.forEach((sentence, index) => {
      if (index > 0) els.readingCopy.append(doc.createTextNode(" "));
      const span = doc.createElement("span");
      span.className = "theme-sentence";
      span.tabIndex = 0;
      span.setAttribute("role", "button");
      span.textContent = sentence;
      const select = () => {
        activeSentence = index;
        updateSentenceStates();
      };
      span.addEventListener("click", select);
      span.addEventListener("keydown", (event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          select();
        }
      });
      els.readingCopy.append(span);
      sentenceSpans.push(span);
    });
  }

  function updateSentenceStates() {
    mountSentencesOnce();
    const nextStart = (activeSentence + 1) % SAMPLE_SENTENCES.length;
    sentenceSpans.forEach((span, index) => {
      span.classList.toggle("is-past", index < activeSentence);
      span.classList.toggle("is-spoken", index === activeSentence);
      span.classList.toggle("is-next-start", index === nextStart);
      span.setAttribute("aria-pressed", String(index === activeSentence));
    });
  }

  function showCopiedFeedback(button, labelEl, originalLabel) {
    labelEl.textContent = "Copied";
    button.dataset.copied = "true";
    win.setTimeout(() => {
      if (button.dataset.copied === "true") {
        labelEl.textContent = originalLabel;
        delete button.dataset.copied;
      }
    }, 1500);
  }

  function fallbackCopyText(text) {
    if (typeof doc.execCommand !== "function") return false;
    const area = doc.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    doc.body.append(area);
    area.select();
    let ok = false;
    try {
      ok = doc.execCommand("copy");
    } catch {
      ok = false;
    }
    area.remove();
    return ok;
  }

  function copyText(text, button, labelEl, originalLabel) {
    if (win.navigator?.clipboard && typeof win.navigator.clipboard.writeText === "function") {
      win.navigator.clipboard.writeText(text).then(() => {
        showCopiedFeedback(button, labelEl, originalLabel);
      }).catch(() => {
        if (fallbackCopyText(text)) showCopiedFeedback(button, labelEl, originalLabel);
      });
      return;
    }
    if (fallbackCopyText(text)) {
      showCopiedFeedback(button, labelEl, originalLabel);
    }
  }

  function renderSwatches(theme, appearance) {
    const palette = theme[appearance];
    const reading = parseHex(palette.readingBackground);
    const checks = contrastChecks(theme, appearance);
    const textRatio = checks.textRatio.toFixed(1);
    const highlightRatio = checks.highlightRatio.toFixed(1);
    els.contrastPill.textContent = checks.textPasses && checks.highlightPasses
      ? `WCAG contrast OK · Text ${textRatio}:1 · Highlight ${highlightRatio}:1`
      : `Contrast check · Text ${textRatio}:1 · Highlight ${highlightRatio}:1`;

    if (palette.accentGradient) {
      els.gradientRow.hidden = false;
      els.gradientBar.style.background = `linear-gradient(90deg, ${palette.accentGradient.join(", ")})`;
      els.gradientStops.textContent = "";
      for (const stop of palette.accentGradient) {
        const chip = doc.createElement("button");
        chip.type = "button";
        chip.className = "theme-stop-chip";
        chip.textContent = stop;
        chip.title = `Copy ${stop}`;
        chip.addEventListener("click", () => copyText(stop, chip, chip, stop));
        els.gradientStops.append(chip);
      }
    } else {
      els.gradientRow.hidden = true;
    }

    els.swatchGrid.textContent = "";
    for (const token of V1_TOKENS) {
      const hex = palette[token];
      const button = doc.createElement("button");
      button.type = "button";
      button.className = "theme-swatch";
      button.title = `Copy ${hex}`;

      const dot = doc.createElement("span");
      dot.className = "theme-swatch-dot";
      if (token === "spokenHighlight") {
        dot.style.backgroundColor = rgbaToCSS(compositedOver(parseHex(hex), reading));
      } else {
        dot.style.backgroundColor = hex;
      }

      const info = doc.createElement("span");
      info.className = "theme-swatch-info";

      const nameEl = doc.createElement("span");
      nameEl.className = "theme-swatch-name";
      nameEl.textContent = TOKEN_LABELS[token];

      const hexEl = doc.createElement("span");
      hexEl.className = "theme-swatch-hex";
      hexEl.textContent = hex;

      info.append(nameEl, hexEl);
      button.append(dot, info);
      button.addEventListener("click", () => copyText(hex, button, hexEl, hex));
      els.swatchGrid.append(button);
    }
  }

  function applyThemeToReader(theme, appearance) {
    const palette = theme[appearance];
    const shell = els.readerShell;
    const sidebarRGBA = parseHex(palette.sidebarBackground);
    const accentRGBA = parseHex(palette.accent);
    const selectedRow = rgbaToCSS(mixedWith(sidebarRGBA, accentRGBA, 0.18));
    const stops = playButtonStops(palette);
    const playFill = stops.length > 1
      ? `linear-gradient(180deg, ${stops.join(", ")})`
      : palette.accent;
    const onPlay = onAccentInk(theme, appearance);
    const glow = buildSidebarGlow(palette, appearance);

    shell.style.setProperty("--t-accent", palette.accent);
    shell.style.setProperty("--t-secondary-accent", palette.secondaryAccent);
    shell.style.setProperty("--t-spoken-highlight", rgbaToCSS(parseHex(palette.spokenHighlight)));
    shell.style.setProperty("--t-window", palette.windowBackground);
    shell.style.setProperty("--t-reading", palette.readingBackground);
    shell.style.setProperty("--t-sidebar", palette.sidebarBackground);
    shell.style.setProperty("--t-card", palette.cardBackground);
    shell.style.setProperty("--t-text", palette.text);
    shell.style.setProperty("--t-secondary-text", palette.secondaryText);
    shell.style.setProperty("--t-selected-row", selectedRow);
    shell.style.setProperty("--t-play-fill", playFill);
    shell.style.setProperty("--t-on-play", onPlay);
    shell.style.setProperty("--t-sidebar-glow", glow.gradient);
    shell.style.setProperty("--t-sidebar-glow-opacity", glow.opacity);
    shell.style.setProperty("--t-sidebar-footer-bg", palette.accentGradient ? "transparent" : palette.cardBackground);
    shell.style.setProperty("--t-sidebar-footer-ink", palette.accentGradient ? palette.text : palette.secondaryText);

    els.chromeTitle.textContent = `${theme.name} — LoudScript`;
    els.chromePill.textContent = appearance === "dark" ? "Dark" : "Light";

    renderWaveform(palette);
    updateSentenceStates();
    renderSwatches(theme, appearance);
  }

  function renderModeControls(theme, appearance) {
    const adaptive = Boolean(theme.light && theme.dark);
    els.modeToggle.hidden = !adaptive;
    els.modeBadge.hidden = adaptive;
    if (adaptive) {
      els.modeLightBtn.setAttribute("aria-pressed", String(appearance === "light"));
      els.modeDarkBtn.setAttribute("aria-pressed", String(appearance === "dark"));
    } else {
      els.modeBadge.textContent = theme.dark ? "Dark only" : "Light only";
    }
  }

  function renderGallery() {
    els.galleryGrid.textContent = "";
    const tileAppearance = prefersDark.matches ? "dark" : "light";
    for (const preset of BUILT_IN_THEMES) {
      const encoded = encodeTheme(preset);
      const palette = preset[tileAppearance] || preset.dark || preset.light;
      const card = doc.createElement("a");
      card.className = "theme-gallery-card";
      card.href = `#${encoded}`;
      if (encoded === currentEncoded) {
        card.setAttribute("aria-current", "true");
      }

      const tile = doc.createElement("div");
      tile.className = "theme-gallery-tile";
      tile.style.backgroundColor = palette.readingBackground;

      const widths = ["76%", "90%", "58%"];
      widths.forEach((width, idx) => {
        const line = doc.createElement("span");
        line.className = "theme-gallery-line";
        line.style.width = width;
        line.style.backgroundColor = idx === 1
          ? rgbaToCSS(parseHex(palette.spokenHighlight))
          : palette.secondaryText;
        tile.append(line);
      });

      const dot = doc.createElement("span");
      dot.className = "theme-gallery-dot";
      const dotStops = playButtonStops(palette);
      dot.style.background = dotStops.length > 1
        ? `linear-gradient(90deg, ${dotStops.join(", ")})`
        : palette.accent;
      tile.append(dot);

      const head = doc.createElement("div");
      head.className = "theme-gallery-card-head";

      const nameEl = doc.createElement("span");
      nameEl.className = "theme-gallery-card-name";
      nameEl.textContent = preset.name;

      const modeEl = doc.createElement("span");
      modeEl.className = "theme-gallery-card-mode";
      modeEl.textContent = preset.light && preset.dark ? "Light & Dark" : (preset.dark ? "Dark only" : "Light only");

      head.append(nameEl, modeEl);

      const desc = doc.createElement("p");
      desc.className = "theme-gallery-card-desc";
      desc.textContent = preset.tagline;

      card.append(tile, head, desc);
      els.galleryGrid.append(card);
    }
  }

  function renderCurrent() {
    resolvedAppearance = resolveAppearance(currentTheme, preferredAppearance);
    els.eyebrow.textContent = isSharedCustom ? "Shared LoudScript Theme" : "LoudScript Theme Gallery";
    els.title.textContent = currentTheme.name;
    els.subtitle.textContent = isSharedCustom
      ? `${appearanceLabel(currentTheme)} · Preview it live below or open it directly in LoudScript for Mac.`
      : `${currentTheme.tagline || appearanceLabel(currentTheme)} Pick any built-in theme below or share your own from Settings › Appearance.`;
    doc.title = `${currentTheme.name} — LoudScript Theme`;

    els.openAppLink.href = appImportURL(currentEncoded);
    renderModeControls(currentTheme, resolvedAppearance);
    applyThemeToReader(currentTheme, resolvedAppearance);
    renderGallery();
  }

  function setBanner(message) {
    if (!message) {
      els.banner.hidden = true;
      els.bannerText.textContent = "";
    } else {
      els.banner.hidden = false;
      els.bannerText.textContent = message;
    }
  }

  function loadFromLocationHash() {
    const rawHash = win.location.hash;
    if (!rawHash || rawHash === "#") {
      setBanner(null);
      isSharedCustom = false;
      currentTheme = BUILT_IN_THEMES[0];
      currentEncoded = encodeTheme(currentTheme);
      renderCurrent();
      return;
    }

    const result = decodeThemeFragment(rawHash);
    if (!result.ok) {
      setBanner(`${describeDecodeError(result)} Showing LoudScript’s built-in themes instead.`);
      isSharedCustom = false;
      currentTheme = BUILT_IN_THEMES[0];
      currentEncoded = encodeTheme(currentTheme);
      renderCurrent();
      return;
    }

    setBanner(null);
    const matchingBuiltIn = BUILT_IN_THEMES.find((preset) => encodeTheme(preset) === result.encoded);
    isSharedCustom = !matchingBuiltIn;
    currentTheme = matchingBuiltIn || result.theme;
    currentEncoded = result.encoded;
    renderCurrent();
  }

  function updatePlayVisual() {
    els.playBtn.setAttribute("aria-label", isPlaying ? "Pause reading preview" : "Play reading preview");
    els.playBtn.setAttribute("aria-pressed", String(isPlaying));
    els.playIcon.innerHTML = isPlaying
      ? '<rect x="5" y="4" width="4" height="12" rx="1.2" fill="currentColor"/><rect x="11" y="4" width="4" height="12" rx="1.2" fill="currentColor"/>'
      : '<path d="M6.5 4.2a1 1 0 0 1 1.52-.85l8.4 5.8a1 1 0 0 1 0 1.7l-8.4 5.8A1 1 0 0 1 6.5 15.8V4.2Z" fill="currentColor"/>';
  }

  function stopPreviewPlayback() {
    isPlaying = false;
    win.clearInterval(sentenceTimer);
    win.clearInterval(waveTimer);
    sentenceTimer = 0;
    waveTimer = 0;
    updatePlayVisual();
    const bars = els.waveform.querySelectorAll(".theme-waveform-bar");
    bars.forEach((bar, i) => bar.style.setProperty("--bar-h", `${WAVEFORM_BASE_HEIGHTS[i]}%`));
  }

  function startPreviewPlayback() {
    isPlaying = true;
    updatePlayVisual();
    sentenceTimer = win.setInterval(() => {
      activeSentence = (activeSentence + 1) % SAMPLE_SENTENCES.length;
      updateSentenceStates();
    }, 2400);
    if (!prefersReducedMotion.matches) {
      waveTimer = win.setInterval(() => {
        wavePhase += 0.65;
        const bars = els.waveform.querySelectorAll(".theme-waveform-bar");
        bars.forEach((bar, i) => {
          const base = WAVEFORM_BASE_HEIGHTS[i];
          const wave = Math.sin(wavePhase + i * 0.55) * 22;
          const height = Math.max(18, Math.min(100, Math.round(base + wave)));
          bar.style.setProperty("--bar-h", `${height}%`);
        });
      }, 150);
    }
  }

  els.modeLightBtn.addEventListener("click", () => {
    if (!currentTheme.light) return;
    preferredAppearance = "light";
    renderCurrent();
  });

  els.modeDarkBtn.addEventListener("click", () => {
    if (!currentTheme.dark) return;
    preferredAppearance = "dark";
    renderCurrent();
  });

  els.playBtn.addEventListener("click", () => {
    if (isPlaying) stopPreviewPlayback();
    else startPreviewPlayback();
  });

  els.downloadJsonBtn.addEventListener("click", () => {
    const json = themeToFileJSON(currentTheme);
    const blob = new Blob([json], { type: "application/json;charset=utf-8" });
    const url = win.URL.createObjectURL(blob);
    const link = doc.createElement("a");
    link.href = url;
    link.download = suggestedThemeFileName(currentTheme.name);
    doc.body.append(link);
    link.click();
    link.remove();
    win.setTimeout(() => win.URL.revokeObjectURL(url), 1000);
  });

  els.copyLinkBtn.addEventListener("click", () => {
    const label = els.copyLinkBtn.querySelector("span") || els.copyLinkBtn;
    copyText(webShareURL(currentEncoded), els.copyLinkBtn, label, "Copy Share Link");
  });

  win.addEventListener("hashchange", loadFromLocationHash);
  prefersDark.addEventListener("change", () => {
    preferredAppearance = prefersDark.matches ? "dark" : "light";
    renderCurrent();
  });

  updatePlayVisual();
  loadFromLocationHash();

  return {
    loadFromLocationHash,
    stopPreviewPlayback,
    getState: () => ({
      theme: currentTheme,
      encoded: currentEncoded,
      preferredAppearance,
      resolvedAppearance,
      activeSentence,
      sentenceSpans
    })
  };
}

if (typeof document !== "undefined" && typeof window !== "undefined") {
  initThemePreview(document, window);
}
