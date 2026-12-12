import { createHash } from "node:crypto";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Cloudflare caches /css and /js for hours but HTML for minutes, so a returning
// browser can pair new markup with an old stylesheet or an old imported ES module.
// Content hashes on relative JS module imports and HTML asset references make
// every deploy fetch the exact files its markup and scripts were written against.
const siteRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const htmlAssetReference = /(["'])\/?((?:css|js)\/[\w.-]+\.(?:css|js)|images\/loudscript-icon-\d+\.webp|favicon\.ico|favicon-\d+x\d+\.png|apple-touch-icon\.png)(?:\?v=[0-9a-f]*)?\1/g;
const jsImportReference = /(\bfrom\s*)(["'])\.\/([\w.-]+\.js)(?:\?v=[0-9a-f]*)?\2/g;
const skippedDirectories = new Set([".git", "node_modules"]);

async function filesWithExtension(directory, extension) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const entryPath = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      return skippedDirectories.has(entry.name) ? [] : filesWithExtension(entryPath, extension);
    }
    return entry.name.endsWith(extension) ? [entryPath] : [];
  }));
  return nested.flat();
}

const hashes = new Map();
async function assetHash(assetPath) {
  if (!hashes.has(assetPath)) {
    const contents = await readFile(path.join(siteRoot, assetPath));
    hashes.set(assetPath, createHash("sha256").update(contents).digest("hex").slice(0, 10));
  }
  return hashes.get(assetPath);
}

async function versionJsImports(source) {
  const references = [...source.matchAll(jsImportReference)];
  if (!references.length) return source;
  const versions = await Promise.all(references.map(([, , , fileName]) => assetHash(`js/${fileName}`)));
  let index = 0;
  return source.replace(
    jsImportReference,
    (_, prefix, quote, fileName) => `${prefix}${quote}./${fileName}?v=${versions[index++]}${quote}`
  );
}

async function versionHtml(html) {
  const references = [...html.matchAll(htmlAssetReference)];
  const versions = await Promise.all(references.map(([, , assetPath]) => assetHash(assetPath)));
  let index = 0;
  return html.replace(
    htmlAssetReference,
    (_, quote, assetPath) => `${quote}/${assetPath}?v=${versions[index++]}${quote}`
  );
}

const checkOnly = process.argv.includes("--check");
const stale = [];

// Step 1: Version relative ES module imports inside js/*.js before hashing entry modules for HTML.
const jsFiles = await filesWithExtension(path.join(siteRoot, "js"), ".js");
for (const file of jsFiles) {
  const source = await readFile(file, "utf8");
  const updated = await versionJsImports(source);
  if (updated === source) continue;
  if (checkOnly) {
    stale.push(path.relative(siteRoot, file));
  } else {
    await writeFile(file, updated);
    hashes.delete(path.relative(siteRoot, file));
  }
}

// Step 2: Version styles, scripts and app icons in all HTML files.
for (const file of await filesWithExtension(siteRoot, ".html")) {
  const html = await readFile(file, "utf8");
  const updated = await versionHtml(html);
  if (updated === html) continue;
  if (checkOnly) stale.push(path.relative(siteRoot, file));
  else await writeFile(file, updated);
}

if (stale.length > 0) {
  console.error(`Stale asset references; run npm run build:\n${stale.join("\n")}`);
  process.exit(1);
}
