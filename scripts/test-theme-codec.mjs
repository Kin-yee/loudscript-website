import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { latestMacRelease } from "./site-metadata.mjs";
import {
  BUILT_IN_THEMES,
  MAXIMUM_ENCODED_LENGTH,
  appImportURL,
  contrastChecks,
  decodeThemeFragment,
  describeDecodeError,
  encodeTheme,
  suggestedThemeFileName,
  themeToFileJSON,
  validateThemeName,
  webShareURL
} from "../js/theme-codec.js";
import { initThemePreview } from "../js/theme-preview.js";

const siteRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Exact wire-format golden vectors shared with LoudScript-mac ThemeURLCodecTests.swift.
const SWIFT_GOLDEN_VECTORS = Object.freeze({
  neon_coast: "v1.AwAKTmVvbiBDb2FzdNYkfwuPlv9PoEL_9O__-vb_5uP_4eYrEFV7Xp4FM13OhD_F3Tm4_mR3_5NH_0-gAOX_3Tm4ZhcGKBkKLB8KNioSR_js_7eg1AUzXc6EP8XdObj-ZHf_k0c",
  classic: "v1.AwAHQ2xhc3NpY-2GNO2GNO2GNFn9_f3____u6-jy7usaGhp8fHwA7YY07YY07YY0WRwcHB4eHiUlJigoKPLy8pqamgA",
  paper: "v1.AwAFUGFwZXK0Uyovb2L0yEKA9u_g-_bq7-bT7OLMLioie3JjAOCkWH-4qOCkWFIcGRQfHBcjIBktKCDt5tajmogA",
  solarized: "v1.AwAJU29sYXJpemVkJovSKqGYtYkATf324_324-7o1e7o1Qc2QlhudQAmi9IqoZi1iQBNACs2ACs2BzZCBzZC7ujVk6GhAA",
  nord: "v1.AwAETm9yZF6BrLSOrYjA0HPs7_Ts7_Tl6fDY3ukuNEBMVmoAiMDQtI6tiMDQTS40QC40QDtCUjtCUuzv9KmywwA",
  dracula: "v1.AgAHRHJhY3VsYb2T-Yvp_f95xk0oKjYoKjYhIiw0N0b4-PKkrMsCvZP5_3nG"
});

test("all built-in themes match Swift golden vectors and round-trip identically", () => {
  for (const preset of BUILT_IN_THEMES) {
    const encoded = encodeTheme(preset);
    assert.equal(encoded, SWIFT_GOLDEN_VECTORS[preset.id], `${preset.name} must match Swift wire format`);
    assert.match(encoded, /^v1\.[A-Za-z0-9_-]+$/);
    assert.ok(encoded.length < 200, `${preset.name} should be compact (got ${encoded.length})`);

    const decoded = decodeThemeFragment(`#${encoded}`);
    assert.equal(decoded.ok, true, `${preset.name} should decode cleanly`);
    assert.equal(decoded.theme.name, preset.name);
    assert.deepEqual(decoded.theme.light, preset.light);
    assert.deepEqual(decoded.theme.dark, preset.dark);
    assert.equal(encodeTheme(decoded.theme), encoded);
    assert.equal(webShareURL(decoded.encoded), `https://loudscript.app/theme/#${encoded}`);
    assert.equal(appImportURL(decoded.encoded), `loudscript://theme#${encoded}`);
  }
});

test("light-only, dark-only, and gradient themes round-trip and export valid JSON", () => {
  const lightOnly = {
    name: "Morning Desk ☀️",
    light: { ...BUILT_IN_THEMES.find((t) => t.id === "paper").light }
  };
  const darkOnly = {
    name: "Midnight Studio",
    dark: {
      ...BUILT_IN_THEMES.find((t) => t.id === "dracula").dark,
      accentGradient: ["#335DCE", "#843FC5", "#DD39B8", "#FE6477", "#FF9347", "#FFE66D"]
    }
  };

  for (const sample of [lightOnly, darkOnly]) {
    const encoded = encodeTheme(sample);
    const decoded = decodeThemeFragment(encoded);
    assert.equal(decoded.ok, true);
    assert.deepEqual(decoded.theme, sample);

    const parsedJSON = JSON.parse(themeToFileJSON(decoded.theme));
    assert.equal(parsedJSON.format, "loudscript.theme");
    assert.equal(parsedJSON.version, 1);
    assert.equal(parsedJSON.name, sample.name);
    assert.deepEqual(parsedJSON.light, sample.light);
    assert.deepEqual(parsedJSON.dark, sample.dark);
  }
});

test("Unicode theme name validation matches Swift ThemeName rules", () => {
  // Default-ignorable and invisible-only names must be rejected.
  for (const invisible of ["\uFFA0", "\u2060", "\uFEFF", "\u3164", "\u2800", "\uFE0F", "\u115F", "\u0301"]) {
    const check = validateThemeName(invisible);
    assert.equal(check.ok, false, `expected invisible refusal for U+${invisible.codePointAt(0).toString(16)}`);
    assert.equal(check.problem, "invisible");
  }

  // Leading/trailing U+0085 (NEL) is trimmed like Swift's .whitespacesAndNewlines.
  const nel = validateThemeName("\u0085Harbour\u0085");
  assert.deepEqual(nel, { ok: true, name: "Harbour" });

  // Leading U+FEFF is NOT trimmed, matching Swift's .whitespacesAndNewlines.
  const bomPrefixed = validateThemeName("\uFEFFHarbour");
  assert.deepEqual(bomPrefixed, { ok: true, name: "\uFEFFHarbour" });

  // 40 family emoji graphemes fit; 41 fail too_long.
  const family = "👨‍👩‍👧‍👦";
  assert.equal(validateThemeName(family.repeat(40)).ok, true);
  assert.deepEqual(validateThemeName(family.repeat(41)), { ok: false, problem: "too_long" });
});

test("rejects empty, invalid, oversized, and future-version fragments safely", () => {
  assert.equal(decodeThemeFragment("").errorCode, "empty");
  assert.equal(decodeThemeFragment("#").errorCode, "empty");

  const oversized = `v1.${"A".repeat(MAXIMUM_ENCODED_LENGTH)}`;
  assert.equal(decodeThemeFragment(oversized).errorCode, "too_large");

  for (const future of ["v2.AAAA", "v99.AbCdEf_-", "v999999999999999999999999.AAAA"]) {
    const result = decodeThemeFragment(future);
    assert.equal(result.ok, false);
    assert.equal(result.errorCode, "newer_version");
    assert.match(describeDecodeError(result), /newer version/i);
  }

  for (const malformed of [
    "not-a-theme",
    "v0.AAAA",
    "v01.AAAA",
    "v1.",
    "v1.bad+chars/",
    "v1.A",
    "v1.AA",
    "v2.not valid!",
    "%76%31.AAAA"
  ]) {
    const result = decodeThemeFragment(malformed);
    assert.equal(result.ok, false, malformed);
    assert.equal(result.errorCode, "not_a_theme", malformed);
  }
});

test("rejects reserved flags, no palettes, trailing bytes, bad gradients, and invalid names", () => {
  const toB64Url = (arr) => Buffer.from(arr).toString("base64url");

  assert.equal(
    decodeThemeFragment(`v1.${toB64Url([0x00, 0x00, 0x04, 0x54, 0x65, 0x73, 0x74])}`).errorCode,
    "no_palettes"
  );

  const valid = encodeTheme(BUILT_IN_THEMES[0]);
  const validBytes = Buffer.from(valid.slice(3), "base64url");
  const reserved = Buffer.from(validBytes);
  reserved[0] |= 0x04;
  assert.equal(decodeThemeFragment(`v1.${reserved.toString("base64url")}`).errorCode, "not_a_theme");

  const trailing = Buffer.concat([validBytes, Buffer.from([0x00])]);
  assert.equal(decodeThemeFragment(`v1.${trailing.toString("base64url")}`).errorCode, "not_a_theme");

  const truncated = validBytes.subarray(0, validBytes.length - 1);
  assert.equal(decodeThemeFragment(`v1.${truncated.toString("base64url")}`).errorCode, "not_a_theme");

  const oneStop = Buffer.concat([
    Buffer.from([0x01, 0x00, 0x04]),
    Buffer.from("Test", "utf8"),
    Buffer.alloc(28, 0x22),
    Buffer.from([1, 0x11, 0x22, 0x33])
  ]);
  assert.equal(decodeThemeFragment(`v1.${oneStop.toString("base64url")}`).errorCode, "invalid_gradient");

  const bidiName = Buffer.from("\u202EEvil", "utf8");
  const bidiPayload = Buffer.concat([
    Buffer.from([0x01, (bidiName.length >> 8) & 0xFF, bidiName.length & 0xFF]),
    bidiName,
    Buffer.alloc(28, 0x22),
    Buffer.from([0])
  ]);
  assert.equal(decodeThemeFragment(`v1.${bidiPayload.toString("base64url")}`).errorCode, "invalid_name");

  const emptyNamePayload = Buffer.concat([
    Buffer.from([0x01, 0x00, 0x00]),
    Buffer.alloc(28, 0x22),
    Buffer.from([0])
  ]);
  assert.equal(decodeThemeFragment(`v1.${emptyNamePayload.toString("base64url")}`).errorCode, "invalid_name");
});

test("suggested file name sanitizes path separators and contrast checks pass for built-ins", () => {
  assert.equal(suggestedThemeFileName("../../Harbour: Night"), "-..-Harbour- Night.loudscript-theme.json");
  assert.equal(suggestedThemeFileName("..."), "Theme.loudscript-theme.json");

  for (const preset of BUILT_IN_THEMES) {
    if (preset.light) {
      const checks = contrastChecks(preset, "light");
      assert.equal(checks.textPasses, true, `${preset.name} light text contrast`);
    }
    if (preset.dark) {
      const checks = contrastChecks(preset, "dark");
      assert.equal(checks.textPasses, true, `${preset.name} dark text contrast`);
    }
  }
});

test("Mac help links to the theme gallery without a shared-theme payload", async () => {
  const help = await readFile(path.join(siteRoot, "help", "index.html"), "utf8");
  assert.match(help, /<a\b[^>]*\bhref="\/theme\/"[^>]*>[^<]*theme[^<]*<\/a>/i);
});

test("theme/index.html preserves zero-backend privacy and links versioned assets", async () => {
  const html = await readFile(path.join(siteRoot, "theme", "index.html"), "utf8");
  const previewJs = await readFile(path.join(siteRoot, "js", "theme-preview.js"), "utf8");

  // Privacy regression guard: never load Plausible or external analytics that capture location.href/hash or deep links.
  assert.doesNotMatch(html, /plausible\.io/i);
  assert.doesNotMatch(html, /<script[^>]+src=["']https?:\/\//i);

  assert.match(html, /<link rel="canonical" href="https:\/\/loudscript\.app\/theme\/">/);
  assert.match(html, /<meta name="robots" content="index, follow">/);
  assert.match(html, /id="theme-open-app"\s+href="loudscript:\/\/theme#v1\.[A-Za-z0-9_-]+"/);
  assert.ok(html.includes(`href="${latestMacRelease.downloadUrl}"`));
  assert.match(html, /id="theme-download-json"/);
  assert.match(html, /id="theme-gallery-grid"/);
  assert.match(html, /\/js\/theme-preview\.js\?v=[0-9a-f]+/);
  assert.match(html, /\/css\/theme-preview\.css\?v=[0-9a-f]+/);
  assert.match(previewJs, /from\s+["']\.\/theme-codec\.js\?v=[0-9a-f]+["']/);
});

test("theme-preview controller handles hashchange, invalid banner, single-palette mode preference, and in-place sentence focus", () => {
  function makeElement(tagName, id = "") {
    const classes = new Set();
    const attrs = new Map();
    const listeners = new Map();
    const props = new Map();
    const el = {
      tagName,
      id,
      hidden: false,
      href: "",
      title: "",
      tabIndex: -1,
      dataset: {},
      children: [],
      _textContent: "",
      innerHTML: "",
      style: {
        setProperty: (k, v) => props.set(k, v),
        getPropertyValue: (k) => props.get(k) || ""
      },
      classList: {
        add: (c) => classes.add(c),
        remove: (c) => classes.delete(c),
        toggle: (c, force) => (force ? classes.add(c) : classes.delete(c)),
        contains: (c) => classes.has(c)
      },
      setAttribute: (k, v) => attrs.set(k, String(v)),
      getAttribute: (k) => attrs.get(k) ?? null,
      addEventListener: (type, fn) => {
        if (!listeners.has(type)) listeners.set(type, []);
        listeners.get(type).push(fn);
      },
      dispatch: (type, event = {}) => {
        for (const fn of listeners.get(type) || []) fn(event);
      },
      append: (...nodes) => el.children.push(...nodes),
      remove: () => {},
      querySelector: () => null,
      querySelectorAll: () => []
    };
    Object.defineProperty(el, "textContent", {
      get: () => el._textContent,
      set: (value) => {
        el._textContent = String(value);
        if (value === "") el.children = [];
      }
    });
    return el;
  }

  const ids = [
    "theme-studio", "theme-banner", "theme-banner-text", "theme-eyebrow", "theme-title",
    "theme-subtitle", "theme-mode-toggle", "theme-mode-light", "theme-mode-dark",
    "theme-mode-badge", "theme-reader-shell", "theme-chrome-title", "theme-chrome-pill",
    "theme-reading-copy", "theme-play-btn", "theme-play-icon", "theme-waveform",
    "theme-open-app", "theme-download-json", "theme-copy-link", "theme-contrast-pill",
    "theme-gradient-row", "theme-gradient-bar", "theme-gradient-stops",
    "theme-swatch-grid", "theme-gallery-grid"
  ];
  const byId = new Map(ids.map((id) => [id, makeElement("div", id)]));
  const winListeners = new Map();
  const doc = {
    title: "",
    body: makeElement("body"),
    getElementById: (id) => byId.get(id) || null,
    createElement: (tag) => makeElement(tag),
    createTextNode: (text) => ({ nodeType: 3, text })
  };
  const win = {
    location: { hash: "" },
    navigator: {},
    URL: { createObjectURL: () => "blob:test", revokeObjectURL: () => {} },
    matchMedia: () => ({ matches: false, addEventListener: () => {} }), // prefers light
    setTimeout: () => 0,
    setInterval: () => 1,
    clearInterval: () => {},
    addEventListener: (type, fn) => {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    }
  };

  const controller = initThemePreview(doc, win);
  assert.ok(controller);
  assert.equal(byId.get("theme-banner").hidden, true);
  assert.equal(controller.getState().preferredAppearance, "light");
  assert.equal(controller.getState().resolvedAppearance, "light");

  // Keep sentence DOM node identity across clicks (preserves keyboard focus).
  const initialSpans = [...controller.getState().sentenceSpans];
  assert.equal(initialSpans.length, 4);
  initialSpans[2].dispatch("click");
  assert.equal(controller.getState().activeSentence, 2);
  assert.strictEqual(controller.getState().sentenceSpans[2], initialSpans[2]);
  assert.equal(initialSpans[2].getAttribute("aria-pressed"), "true");

  // Switch via hashchange to Dracula (dark-only): locks to dark, preserves preferredAppearance === "light".
  win.location.hash = `#${SWIFT_GOLDEN_VECTORS.dracula}`;
  for (const fn of winListeners.get("hashchange") || []) fn();
  assert.equal(byId.get("theme-title").textContent, "Dracula");
  assert.equal(byId.get("theme-mode-toggle").hidden, true);
  assert.equal(byId.get("theme-mode-badge").hidden, false);
  assert.equal(controller.getState().resolvedAppearance, "dark");
  assert.equal(controller.getState().preferredAppearance, "light");

  // Switch back to Paper (adaptive): restores light preference automatically!
  win.location.hash = `#${SWIFT_GOLDEN_VECTORS.paper}`;
  for (const fn of winListeners.get("hashchange") || []) fn();
  assert.equal(byId.get("theme-title").textContent, "Paper");
  assert.equal(byId.get("theme-mode-toggle").hidden, false);
  assert.equal(controller.getState().resolvedAppearance, "light");

  // Invalid / future version hash shows banner and degrades gracefully to built-in gallery.
  win.location.hash = "#v2.AAAA";
  for (const fn of winListeners.get("hashchange") || []) fn();
  assert.equal(byId.get("theme-banner").hidden, false);
  assert.match(byId.get("theme-banner-text").textContent, /newer version/i);
  assert.equal(byId.get("theme-title").textContent, "Neon Coast");
});
