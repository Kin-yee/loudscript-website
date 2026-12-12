import { readFileSync } from "node:fs";

const record = JSON.parse(readFileSync(new URL("../data/latest-mac-release.json", import.meta.url), "utf8"));

export const siteLastModified = record.siteLastModified;
export const guideLastModified = Object.freeze({
  "read-selected-text-aloud-mac": "2026-12-12",
  "screenshot-ocr-text-to-speech-mac": "2026-12-12",
  "offline-text-to-speech-mac": "2026-12-12",
  "best-text-to-speech-app-for-mac": "2026-12-12",
  "read-pdf-aloud-mac": "2026-12-12"
});
export const latestMacRelease = Object.freeze(record.latestMacRelease);
