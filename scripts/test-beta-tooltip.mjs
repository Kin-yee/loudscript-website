import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { locales } from "./locales.mjs";

const root = new URL("../", import.meta.url);
const css = await readFile(new URL("css/landing.css", root), "utf8");
const mobileCss = css.split("/* Responsive — Mobile */")[1];

function rule(source, selector) {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = source.match(new RegExp(`${escaped}\\s*\\{([^}]+)\\}`));
  assert.ok(match, `Missing CSS rule: ${selector}`);
  return match[1];
}

test("both mobile captions are centered on the badge group", () => {
  assert.match(mobileCss, /^\s*@media \(max-width: 600px\)\s*\{/);
  assert.match(rule(mobileCss, ".mac-hero-badges"), /position:\s*relative;/);
  assert.match(rule(mobileCss, ".mac-badge"), /position:\s*static;/);
});

test("tooltip retains its viewport width bound and desktop positioning", () => {
  const note = rule(css, ".mac-badge-note");
  assert.match(note, /max-width:\s*min\(288px, calc\(100vw - 32px\)\);/);
  assert.match(note, /left:\s*50%;/);
  assert.match(note, /transform:\s*translateX\(-50%\);/);
  assert.match(rule(css, ".mac-badge"), /position:\s*relative;/);
});

test("Free and Beta disclose their own localized notes on every landing page", async () => {
  for (const { id, output } of [...locales, { id: "en", output: "templates/landing.html" }]) {
    const html = await readFile(new URL(output, root), "utf8");
    const messages = JSON.parse(await readFile(new URL("locales/" + id + ".json", root), "utf8"));
    const group = html.match(/<div class="mac-hero-badges">([\s\S]*?)<\/div>/)?.[1];
    assert.ok(group, output);
    for (const key of ["free", "beta"]) {
      const note = messages["hero." + key + "Note"];
      assert.ok(note, output);
      assert.ok(group.includes(`<summary aria-describedby="${key}-note">${messages["hero." + key]}<`), output);
      assert.ok(group.includes(`id="${key}-note" role="tooltip">${note}</span>`), output);
    }
    assert.equal(group.match(/<details [^>]*name="download-info"/g)?.length, 2, output);
  }
});
