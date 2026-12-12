import assert from "node:assert/strict";
import test from "node:test";
import worker from "../_workers/dmg.mjs";
import { latestMacRelease } from "./site-metadata.mjs";

const url = "https://loudscript.app/LoudScript.dmg";

test("the DMG alias follows the published release for GET and HEAD", async t => {
  const fetchRecord = t.mock.method(globalThis, "fetch", async target => {
    assert.equal(target, "https://loudscript.app/data/latest-mac-release.json");
    return Response.json({ latestMacRelease });
  });
  for (const method of ["GET", "HEAD"]) {
    const response = await worker.fetch(new Request(url, { method }));
    assert.equal(response.status, 302);
    assert.equal(response.headers.get("location"), latestMacRelease.downloadUrl);
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
  assert.equal(fetchRecord.mock.callCount(), 2);
});

test("unrelated URLs and methods never reach the release lookup", async t => {
  const fetchRecord = t.mock.method(globalThis, "fetch", async () => {});
  assert.equal((await worker.fetch(new Request(url + ".html"))).status, 404);
  assert.equal((await worker.fetch(new Request(url, { method: "POST" }))).status, 405);
  assert.equal(fetchRecord.mock.callCount(), 0);
});

test("an invalid or unavailable release never redirects to an unverified URL", async t => {
  for (const result of [
    new Response(null, { status: 404 }),
    new Response("not JSON"),
    Response.json({ latestMacRelease: { ...latestMacRelease, downloadUrl: "https://example.com/other.dmg" } }),
    Response.json({ latestMacRelease: { ...latestMacRelease, version: "0.0.0" } })
  ]) {
    const mock = t.mock.method(globalThis, "fetch", async () => result);
    const response = await worker.fetch(new Request(url));
    assert.equal(response.status, 503);
    assert.equal(response.headers.get("location"), null);
    mock.mock.restore();
  }
});
