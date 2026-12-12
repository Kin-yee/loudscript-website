import { glob, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { releasePages, renderReleasePage, updateMacDownloadLinks } from "./release-pages.mjs";

for (const page of releasePages) {
  await writeFile(new URL(`../${page.output}`, import.meta.url), await renderReleasePage(page), "utf8");
  console.log(`Built ${page.output}`);
}

// Refresh hand-authored pages before the guide builder copies English links to each locale.
const root = new URL("../", import.meta.url);
for await (const path of glob(["*.html", "*/index.html"], { cwd: fileURLToPath(root) })) {
  const file = new URL(path, root);
  const html = await readFile(file, "utf8");
  const updated = updateMacDownloadLinks(html);
  if (updated !== html) await writeFile(file, updated, "utf8");
}
