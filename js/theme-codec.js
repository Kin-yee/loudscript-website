// Compact, versioned, zero-backend LoudScript theme codec.
// Wire-compatible with App/Sources/Theming/ThemeURLCodec.swift and ThemeFile.swift.

export const CURRENT_VERSION = 1;
export const MAXIMUM_ENCODED_LENGTH = 4096;
export const MAXIMUM_NAME_LENGTH = 40;
export const MAXIMUM_NAME_BYTE_COUNT = 2048;
export const WEB_BASE_URL = "https://loudscript.app/theme/";
export const APP_BASE_URL = "loudscript://theme";
export const FILE_NAME_SUFFIX = ".loudscript-theme.json";

export const V1_TOKENS = Object.freeze([
  "accent",
  "secondaryAccent",
  "spokenHighlight",
  "windowBackground",
  "readingBackground",
  "sidebarBackground",
  "cardBackground",
  "text",
  "secondaryText"
]);

export const TOKEN_LABELS = Object.freeze({
  accent: "Accent",
  secondaryAccent: "Secondary accent",
  spokenHighlight: "Spoken highlight",
  windowBackground: "Window background",
  readingBackground: "Reading background",
  sidebarBackground: "Sidebar background",
  cardBackground: "Card background",
  text: "Text",
  secondaryText: "Secondary text"
});

const OPAQUE_HEX_PATTERN = /^#[0-9A-F]{6}$/;
const ALPHA_HEX_PATTERN = /^#[0-9A-F]{6}([0-9A-F]{2})?$/;
const BASE64URL_PATTERN = /^[A-Za-z0-9_-]+$/;
const utf8Encoder = new TextEncoder();
const utf8Decoder = new TextDecoder("utf-8", { fatal: true });
const graphemeSegmenter = typeof Intl !== "undefined" && typeof Intl.Segmenter === "function"
  ? new Intl.Segmenter("en", { granularity: "grapheme" })
  : null;

function countGraphemes(text) {
  if (graphemeSegmenter) {
    let count = 0;
    for (const _ of graphemeSegmenter.segment(text)) count += 1;
    return count;
  }
  return Array.from(text).length;
}

const SWIFT_TRIM_PATTERN = /^[\p{White_Space}]+|[\p{White_Space}]+$/gu;
const INVISIBLE_CHAR_PATTERN = /^[\p{Default_Ignorable_Code_Point}\p{Mn}\p{Me}\p{Zs}\p{Cf}\p{White_Space}]$/u;

function isForbiddenCodePoint(cp) {
  // C0/C1 controls, DEL, line/paragraph separators, and Unicode bidi embedding/isolate controls.
  if (cp <= 0x1F || (cp >= 0x7F && cp <= 0x9F)) return true;
  if (cp === 0x2028 || cp === 0x2029) return true;
  if (cp >= 0x202A && cp <= 0x202E) return true;
  if (cp >= 0x2066 && cp <= 0x2069) return true;
  return false;
}

function isVisibleChar(char, cp) {
  if (cp === 0x2800) return false;
  return !INVISIBLE_CHAR_PATTERN.test(char);
}

export function validateThemeName(raw) {
  if (typeof raw !== "string") return { ok: false, problem: "empty" };
  const trimmed = raw.replace(SWIFT_TRIM_PATTERN, "");
  if (!trimmed) return { ok: false, problem: "empty" };
  let hasVisible = false;
  for (const char of trimmed) {
    const cp = char.codePointAt(0);
    if (isForbiddenCodePoint(cp)) return { ok: false, problem: "forbidden_character" };
    if (isVisibleChar(char, cp)) hasVisible = true;
  }
  if (countGraphemes(trimmed) > MAXIMUM_NAME_LENGTH) return { ok: false, problem: "too_long" };
  if (utf8Encoder.encode(trimmed).length > MAXIMUM_NAME_BYTE_COUNT) return { ok: false, problem: "too_large" };
  if (!hasVisible) return { ok: false, problem: "invisible" };
  return { ok: true, name: trimmed };
}

function bytesToBase64URL(bytes) {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function base64URLToBytes(encoded) {
  if (!encoded || !BASE64URL_PATTERN.test(encoded)) return null;
  const remainder = encoded.length % 4;
  if (remainder === 1) return null;
  let base64 = encoded.replaceAll("-", "+").replaceAll("_", "/");
  if (remainder === 2) base64 += "==";
  else if (remainder === 3) base64 += "=";
  let binary;
  try {
    binary = atob(base64);
  } catch {
    return null;
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  // Enforce canonical unpadded base64url (reject non-zero trailing pad bits).
  if (bytesToBase64URL(bytes) !== encoded) return null;
  return bytes;
}

function toHexByte(value) {
  return value.toString(16).toUpperCase().padStart(2, "0");
}

function rgbToHex(r, g, b) {
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
}

function rgbaToHex(r, g, b, a) {
  return a === 255 ? rgbToHex(r, g, b) : `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}${toHexByte(a)}`;
}

export function parseHex(hex) {
  if (typeof hex !== "string") return null;
  const upper = hex.toUpperCase();
  if (!ALPHA_HEX_PATTERN.test(upper)) return null;
  const r = parseInt(upper.slice(1, 3), 16) / 255;
  const g = parseInt(upper.slice(3, 5), 16) / 255;
  const b = parseInt(upper.slice(5, 7), 16) / 255;
  const a = upper.length === 9 ? parseInt(upper.slice(7, 9), 16) / 255 : 1;
  return { r, g, b, a };
}

function parseHexBytes(hex, allowsAlpha) {
  if (typeof hex !== "string") return null;
  const upper = hex.toUpperCase();
  const valid = allowsAlpha ? ALPHA_HEX_PATTERN.test(upper) : OPAQUE_HEX_PATTERN.test(upper);
  if (!valid) return null;
  const r = parseInt(upper.slice(1, 3), 16);
  const g = parseInt(upper.slice(3, 5), 16);
  const b = parseInt(upper.slice(5, 7), 16);
  const a = upper.length === 9 ? parseInt(upper.slice(7, 9), 16) : 255;
  return allowsAlpha ? [r, g, b, a] : [r, g, b];
}

function appendPaletteBytes(palette, out) {
  for (const token of V1_TOKENS) {
    const allowsAlpha = token === "spokenHighlight";
    const channels = parseHexBytes(palette[token], allowsAlpha);
    if (!channels) throw new Error(`Invalid colour for token ${token}`);
    out.push(...channels);
  }
  const stops = Array.isArray(palette.accentGradient) ? palette.accentGradient : null;
  if (stops && stops.length > 0) {
    if (stops.length < 2 || stops.length > 6) throw new Error("Gradient must have 2 to 6 stops");
    out.push(stops.length);
    for (const stop of stops) {
      const channels = parseHexBytes(stop, false);
      if (!channels) throw new Error("Invalid gradient stop colour");
      out.push(...channels);
    }
  } else {
    out.push(0);
  }
}

export function encodeTheme(theme) {
  const nameCheck = validateThemeName(theme?.name);
  if (!nameCheck.ok) throw new Error(`Invalid theme name: ${nameCheck.problem}`);
  const hasLight = Boolean(theme.light);
  const hasDark = Boolean(theme.dark);
  if (!hasLight && !hasDark) throw new Error("Theme must include light or dark palette");

  const nameBytes = utf8Encoder.encode(nameCheck.name);
  const bytes = [];
  let flags = 0;
  if (hasLight) flags |= 0x01;
  if (hasDark) flags |= 0x02;
  bytes.push(flags);
  bytes.push((nameBytes.length >> 8) & 0xFF, nameBytes.length & 0xFF);
  for (const b of nameBytes) bytes.push(b);

  if (hasLight) appendPaletteBytes(theme.light, bytes);
  if (hasDark) appendPaletteBytes(theme.dark, bytes);

  return `v${CURRENT_VERSION}.${bytesToBase64URL(new Uint8Array(bytes))}`;
}

function unpackPalette(bytes, state, appearance) {
  const palette = {};
  for (const token of V1_TOKENS) {
    const allowsAlpha = token === "spokenHighlight";
    const needed = allowsAlpha ? 4 : 3;
    if (state.offset + needed > bytes.length) {
      return { ok: false, errorCode: "not_a_theme" };
    }
    const r = bytes[state.offset];
    const g = bytes[state.offset + 1];
    const b = bytes[state.offset + 2];
    if (allowsAlpha) {
      const a = bytes[state.offset + 3];
      palette[token] = rgbaToHex(r, g, b, a);
    } else {
      palette[token] = rgbToHex(r, g, b);
    }
    state.offset += needed;
  }
  if (state.offset >= bytes.length) {
    return { ok: false, errorCode: "not_a_theme" };
  }
  const stopCount = bytes[state.offset];
  state.offset += 1;
  if (stopCount !== 0) {
    if (stopCount < 2 || stopCount > 6) {
      return { ok: false, errorCode: "invalid_gradient", appearance };
    }
    if (state.offset + stopCount * 3 > bytes.length) {
      return { ok: false, errorCode: "not_a_theme" };
    }
    const stops = [];
    for (let i = 0; i < stopCount; i += 1) {
      stops.push(rgbToHex(bytes[state.offset], bytes[state.offset + 1], bytes[state.offset + 2]));
      state.offset += 3;
    }
    palette.accentGradient = stops;
  }
  return { ok: true, palette };
}

function validatePaletteObject(palette, appearance) {
  if (!palette || typeof palette !== "object") {
    return { ok: false, errorCode: "not_a_theme" };
  }
  const normalized = {};
  for (const token of V1_TOKENS) {
    const raw = palette[token];
    if (typeof raw !== "string") {
      return { ok: false, errorCode: "invalid_color", token, appearance };
    }
    const upper = raw.toUpperCase();
    const allowsAlpha = token === "spokenHighlight";
    if (!ALPHA_HEX_PATTERN.test(upper)) {
      return { ok: false, errorCode: "invalid_color", token, appearance };
    }
    if (!allowsAlpha && upper.length === 9 && upper.slice(7, 9) !== "FF") {
      return { ok: false, errorCode: "translucent_color", token, appearance };
    }
    normalized[token] = upper.length === 9 && upper.slice(7, 9) === "FF" ? upper.slice(0, 7) : upper;
  }
  if (palette.accentGradient !== undefined && palette.accentGradient !== null) {
    if (!Array.isArray(palette.accentGradient)
      || palette.accentGradient.length < 2
      || palette.accentGradient.length > 6) {
      return { ok: false, errorCode: "invalid_gradient", appearance };
    }
    const stops = [];
    for (const stop of palette.accentGradient) {
      if (typeof stop !== "string" || !OPAQUE_HEX_PATTERN.test(stop.toUpperCase())) {
        return { ok: false, errorCode: "invalid_gradient", appearance };
      }
      stops.push(stop.toUpperCase());
    }
    normalized.accentGradient = stops;
  }
  return { ok: true, palette: normalized };
}

export function describeDecodeError(error) {
  switch (error.errorCode) {
    case "too_large":
      return "This theme link is too large to be a valid LoudScript theme.";
    case "newer_version":
      return "This theme was created by a newer version of LoudScript. Update LoudScript to open it.";
    case "invalid_name":
      return "This shared theme has an invalid name and can’t be loaded.";
    case "no_palettes":
      return "This shared theme doesn’t contain any light or dark colours.";
    case "invalid_gradient":
      return "This shared theme has an invalid accent gradient.";
    case "invalid_color":
    case "translucent_color":
      return "This shared theme contains an invalid colour value.";
    default:
      return "This link doesn’t contain a valid LoudScript theme. It may be incomplete or corrupted.";
  }
}

export function decodeThemeFragment(rawFragment) {
  const fragment = typeof rawFragment === "string" && rawFragment.startsWith("#")
    ? rawFragment.slice(1)
    : rawFragment;

  if (typeof fragment !== "string" || !fragment) {
    return { ok: false, errorCode: "empty" };
  }
  if (utf8Encoder.encode(fragment).length > MAXIMUM_ENCODED_LENGTH) {
    return { ok: false, errorCode: "too_large" };
  }

  const dot = fragment.indexOf(".");
  if (dot <= 1) {
    return { ok: false, errorCode: "not_a_theme" };
  }
  const versionPrefix = fragment.slice(0, dot);
  const payload = fragment.slice(dot + 1);
  if (!/^v[1-9][0-9]*$/.test(versionPrefix)) {
    return { ok: false, errorCode: "not_a_theme" };
  }
  if (!payload || !BASE64URL_PATTERN.test(payload)) {
    return { ok: false, errorCode: "not_a_theme" };
  }

  const versionDigits = versionPrefix.slice(1);
  const version = Number(versionDigits);
  if (!Number.isSafeInteger(version) || version > CURRENT_VERSION) {
    return { ok: false, errorCode: "newer_version" };
  }
  if (version !== 1) {
    return { ok: false, errorCode: "not_a_theme" };
  }

  const bytes = base64URLToBytes(payload);
  if (!bytes || bytes.length < 3) {
    return { ok: false, errorCode: "not_a_theme" };
  }

  const flags = bytes[0];
  if ((flags & 0xFC) !== 0) {
    return { ok: false, errorCode: "not_a_theme" };
  }
  const hasLight = (flags & 0x01) !== 0;
  const hasDark = (flags & 0x02) !== 0;
  if (!hasLight && !hasDark) {
    return { ok: false, errorCode: "no_palettes" };
  }

  const nameLength = (bytes[1] << 8) | bytes[2];
  const state = { offset: 3 };
  if (state.offset + nameLength > bytes.length) {
    return { ok: false, errorCode: "not_a_theme" };
  }

  let rawName;
  try {
    rawName = utf8Decoder.decode(bytes.subarray(state.offset, state.offset + nameLength));
  } catch {
    return { ok: false, errorCode: "not_a_theme" };
  }
  state.offset += nameLength;

  const unpacked = { name: rawName };
  if (hasLight) {
    const light = unpackPalette(bytes, state, "light");
    if (!light.ok) return light;
    unpacked.light = light.palette;
  }
  if (hasDark) {
    const dark = unpackPalette(bytes, state, "dark");
    if (!dark.ok) return dark;
    unpacked.dark = dark.palette;
  }
  if (state.offset !== bytes.length) {
    return { ok: false, errorCode: "not_a_theme" };
  }

  // Final validation mirroring ThemeFile.decode.
  const nameCheck = validateThemeName(unpacked.name);
  if (!nameCheck.ok) {
    return { ok: false, errorCode: "invalid_name", problem: nameCheck.problem };
  }
  const theme = { name: nameCheck.name };
  if (unpacked.light) {
    const validatedLight = validatePaletteObject(unpacked.light, "light");
    if (!validatedLight.ok) return validatedLight;
    theme.light = validatedLight.palette;
  }
  if (unpacked.dark) {
    const validatedDark = validatePaletteObject(unpacked.dark, "dark");
    if (!validatedDark.ok) return validatedDark;
    theme.dark = validatedDark.palette;
  }
  if (!theme.light && !theme.dark) {
    return { ok: false, errorCode: "no_palettes" };
  }

  return {
    ok: true,
    theme,
    encoded: fragment
  };
}

function sortedPaletteJSON(palette) {
  const keys = Object.keys(palette).sort();
  const out = {};
  for (const key of keys) {
    out[key] = palette[key];
  }
  return out;
}

export function themeToFileJSON(theme) {
  const document = {};
  if (theme.dark) document.dark = sortedPaletteJSON(theme.dark);
  document.format = "loudscript.theme";
  if (theme.light) document.light = sortedPaletteJSON(theme.light);
  document.name = theme.name;
  document.version = CURRENT_VERSION;
  return `${JSON.stringify(document, null, 2)}\n`;
}

export function suggestedThemeFileName(name) {
  let base = Array.from(name, (ch) => ("/\\:".includes(ch) ? "-" : ch)).join("");
  while (utf8Encoder.encode(`${base}${FILE_NAME_SUFFIX}`.normalize("NFD")).length > 255) {
    const chars = Array.from(base);
    if (!chars.length) break;
    chars.pop();
    base = chars.join("");
  }
  base = base.replace(/^[. ]+|[. ]+$/g, "");
  return `${base || "Theme"}${FILE_NAME_SUFFIX}`;
}

export function webShareURL(themeOrEncoded) {
  const encoded = typeof themeOrEncoded === "string" ? themeOrEncoded : encodeTheme(themeOrEncoded);
  return `${WEB_BASE_URL}#${encoded}`;
}

export function appImportURL(themeOrEncoded) {
  const encoded = typeof themeOrEncoded === "string" ? themeOrEncoded : encodeTheme(themeOrEncoded);
  return `${APP_BASE_URL}#${encoded}`;
}

// MARK: - Colour & Contrast Math (mirrors Theming/ThemeModel.swift & ThemeRendering.swift)

export function compositedOver(top, bottom) {
  const blend = (t, b) => t * top.a + b * (1 - top.a);
  return { r: blend(top.r, bottom.r), g: blend(top.g, bottom.g), b: blend(top.b, bottom.b), a: 1 };
}

export function mixedWith(a, b, amount) {
  const mix = (s, e) => s + (e - s) * amount;
  return { r: mix(a.r, b.r), g: mix(a.g, b.g), b: mix(a.b, b.b), a: mix(a.a, b.a) };
}

export function rgbaToCSS(color) {
  const r = Math.round(color.r * 255);
  const g = Math.round(color.g * 255);
  const b = Math.round(color.b * 255);
  if (color.a >= 0.999) return rgbToHex(r, g, b);
  return `rgba(${r}, ${g}, ${b}, ${Number(color.a.toFixed(3))})`;
}

function relativeLuminance(color) {
  const linear = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * linear(color.r) + 0.7152 * linear(color.g) + 0.0722 * linear(color.b);
}

export function contrastRatio(a, b) {
  const l1 = relativeLuminance(a);
  const l2 = relativeLuminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function gradientColorAt(stops, position) {
  const parsed = stops.map(parseHex);
  const clamped = Number.isFinite(position) ? Math.min(Math.max(position, 0), 1) : 0;
  const scaled = clamped * (parsed.length - 1);
  const index = Math.min(Math.floor(scaled), parsed.length - 2);
  const fraction = scaled - index;
  return mixedWith(parsed[index], parsed[index + 1], fraction);
}

export function playButtonStops(palette) {
  if (!palette.accentGradient) return [palette.accent];
  const stops = palette.accentGradient;
  return stops.slice(Math.floor((stops.length - 1) / 2));
}

export function onAccentInk(theme, appearance) {
  const palettes = [theme.light, theme.dark].filter(Boolean);
  const candidates = [];
  for (const p of palettes) {
    candidates.push(parseHex(p.readingBackground), parseHex(p.text));
  }
  let darkInk = { r: 0, g: 0, b: 0, a: 1 };
  let minLum = Infinity;
  for (const c of candidates) {
    const lum = relativeLuminance(c);
    if (lum < minLum) {
      minLum = lum;
      darkInk = c;
    }
  }
  const white = { r: 1, g: 1, b: 1, a: 1 };
  const activePalette = theme[appearance] || palettes[0];
  const fills = playButtonStops(activePalette).map(parseHex);
  const worstContrast = (candidate) => Math.min(...fills.map((fill) => contrastRatio(fill, candidate)));
  return rgbaToCSS(worstContrast(darkInk) > worstContrast(white) ? darkInk : white);
}

export function contrastChecks(theme, appearance) {
  const palette = theme[appearance] || theme.light || theme.dark;
  const reading = parseHex(palette.readingBackground);
  const text = parseHex(palette.text);
  const spoken = compositedOver(parseHex(palette.spokenHighlight), reading);
  const textRatio = contrastRatio(text, reading);
  const highlightRatio = contrastRatio(text, spoken);
  return {
    textRatio,
    textPasses: textRatio >= 4.5,
    highlightRatio,
    highlightPasses: highlightRatio >= 4.5
  };
}

// MARK: - Built-in LoudScript Themes (matches App/Sources/Theming/BuiltInThemes.swift)

export const BUILT_IN_THEMES = Object.freeze([
  {
    id: "neon_coast",
    name: "Neon Coast",
    tagline: "Vibrant magenta and cyan with a sunset waveform gradient.",
    light: {
      accent: "#D6247F",
      secondaryAccent: "#0B8F96",
      spokenHighlight: "#FF4FA042",
      windowBackground: "#FFF4EF",
      readingBackground: "#FFFAF6",
      sidebarBackground: "#FFE6E3",
      cardBackground: "#FFE1E6",
      text: "#2B1055",
      secondaryText: "#7B5E9E",
      accentGradient: ["#335DCE", "#843FC5", "#DD39B8", "#FE6477", "#FF9347"]
    },
    dark: {
      accent: "#FF4FA0",
      secondaryAccent: "#00E5FF",
      spokenHighlight: "#DD39B866",
      windowBackground: "#170628",
      readingBackground: "#190A2C",
      sidebarBackground: "#1F0A36",
      cardBackground: "#2A1247",
      text: "#F8ECFF",
      secondaryText: "#B7A0D4",
      accentGradient: ["#335DCE", "#843FC5", "#DD39B8", "#FE6477", "#FF9347"]
    }
  },
  {
    id: "classic",
    name: "Classic",
    tagline: "LoudScript’s signature warm orange accent on crisp neutral surfaces.",
    light: {
      accent: "#ED8634",
      secondaryAccent: "#ED8634",
      spokenHighlight: "#ED863459",
      windowBackground: "#FDFDFD",
      readingBackground: "#FFFFFF",
      sidebarBackground: "#EEEBE8",
      cardBackground: "#F2EEEB",
      text: "#1A1A1A",
      secondaryText: "#7C7C7C"
    },
    dark: {
      accent: "#ED8634",
      secondaryAccent: "#ED8634",
      spokenHighlight: "#ED863459",
      windowBackground: "#1C1C1C",
      readingBackground: "#1E1E1E",
      sidebarBackground: "#252526",
      cardBackground: "#282828",
      text: "#F2F2F2",
      secondaryText: "#9A9A9A"
    }
  },
  {
    id: "paper",
    name: "Paper",
    tagline: "Warm book-paper ivory in light mode, espresso ink at night.",
    light: {
      accent: "#B4532A",
      secondaryAccent: "#2F6F62",
      spokenHighlight: "#F4C84280",
      windowBackground: "#F6EFE0",
      readingBackground: "#FBF6EA",
      sidebarBackground: "#EFE6D3",
      cardBackground: "#ECE2CC",
      text: "#2E2A22",
      secondaryText: "#7B7263"
    },
    dark: {
      accent: "#E0A458",
      secondaryAccent: "#7FB8A8",
      spokenHighlight: "#E0A45852",
      windowBackground: "#1C1914",
      readingBackground: "#1F1C17",
      sidebarBackground: "#232019",
      cardBackground: "#2D2820",
      text: "#EDE6D6",
      secondaryText: "#A39A88"
    }
  },
  {
    id: "solarized",
    name: "Solarized",
    tagline: "Precision low-fatigue contrast tuned for long reading sessions.",
    light: {
      accent: "#268BD2",
      secondaryAccent: "#2AA198",
      spokenHighlight: "#B589004D",
      windowBackground: "#FDF6E3",
      readingBackground: "#FDF6E3",
      sidebarBackground: "#EEE8D5",
      cardBackground: "#EEE8D5",
      text: "#073642",
      secondaryText: "#586E75"
    },
    dark: {
      accent: "#268BD2",
      secondaryAccent: "#2AA198",
      spokenHighlight: "#B589004D",
      windowBackground: "#002B36",
      readingBackground: "#002B36",
      sidebarBackground: "#073642",
      cardBackground: "#073642",
      text: "#EEE8D5",
      secondaryText: "#93A1A1"
    }
  },
  {
    id: "nord",
    name: "Nord",
    tagline: "Calm arctic blues and frost-tinted highlights.",
    light: {
      accent: "#5E81AC",
      secondaryAccent: "#B48EAD",
      spokenHighlight: "#88C0D073",
      windowBackground: "#ECEFF4",
      readingBackground: "#ECEFF4",
      sidebarBackground: "#E5E9F0",
      cardBackground: "#D8DEE9",
      text: "#2E3440",
      secondaryText: "#4C566A"
    },
    dark: {
      accent: "#88C0D0",
      secondaryAccent: "#B48EAD",
      spokenHighlight: "#88C0D04D",
      windowBackground: "#2E3440",
      readingBackground: "#2E3440",
      sidebarBackground: "#3B4252",
      cardBackground: "#3B4252",
      text: "#ECEFF4",
      secondaryText: "#A9B2C3"
    }
  },
  {
    id: "dracula",
    name: "Dracula",
    tagline: "Dark-only violet and pink gradient built for late-night reading.",
    dark: {
      accent: "#BD93F9",
      secondaryAccent: "#8BE9FD",
      spokenHighlight: "#FF79C64D",
      windowBackground: "#282A36",
      readingBackground: "#282A36",
      sidebarBackground: "#21222C",
      cardBackground: "#343746",
      text: "#F8F8F2",
      secondaryText: "#A4ACCB",
      accentGradient: ["#BD93F9", "#FF79C6"]
    }
  }
]);
