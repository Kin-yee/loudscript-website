export const semverPattern = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*)(?:\.(?:0|[1-9]\d*|\d*[A-Za-z-][0-9A-Za-z-]*))*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/;
export const buildPattern = /^(0|[1-9]\d*)$/;
export const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;
export const sha256Pattern = /^[0-9a-f]{64}$/;

export function isValidSemver(value) {
  return typeof value === "string" && semverPattern.test(value);
}

export function isValidBuild(value) {
  return typeof value === "string" && buildPattern.test(value) && Number.isSafeInteger(Number(value));
}

export function isValidIsoDate(value) {
  if (typeof value !== "string" || !isoDatePattern.test(value) || value.startsWith("0000")) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function isValidSha256(value) {
  return typeof value === "string" && sha256Pattern.test(value);
}

export function formatReleaseDate(isoDate) {
  return new Date(`${isoDate}T00:00:00Z`).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC"
  });
}

export function formatFileSizeDisplay(fileSizeBytes) {
  return `${(fileSizeBytes / 1_000_000).toFixed(1)} MB`;
}

export function changelogAnchor(version) {
  return `#version-${version.replaceAll(".", "-")}`;
}

export function isValidHttpsDmgUrl(value, expectedFileName) {
  if (typeof value !== "string" || !value.startsWith("https://") || /[\s<>"'&\\]/.test(value)) {
    return false;
  }
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:" || parsed.username || parsed.password || parsed.search || parsed.hash) {
    return false;
  }
  let fileName;
  try {
    fileName = decodeURIComponent(parsed.pathname.split("/").at(-1) ?? "");
  } catch {
    return false;
  }
  if (fileName.length <= 4 || !fileName.endsWith(".dmg") || fileName.includes("/") || fileName.includes("\\")) {
    return false;
  }
  return expectedFileName === undefined ? true : fileName === expectedFileName;
}
