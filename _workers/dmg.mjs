import { isValidSemver } from "../scripts/release-validation.mjs";

const record = "https://loudscript.app/data/latest-mac-release.json";

export default {
  async fetch(request) {
    if (request.url !== "https://loudscript.app/LoudScript.dmg") {
      return new Response(null, { status: 404 });
    }
    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response(null, { status: 405, headers: { Allow: "GET, HEAD" } });
    }

    try {
      const response = await fetch(record, { redirect: "manual", signal: AbortSignal.timeout(5000) });
      if (!response.ok) throw new Error(`Release record returned ${response.status}`);
      const { version, downloadUrl } = (await response.json()).latestMacRelease;
      const asset = `loudscript-website/releases/download/loudscript-mac-v${version}/LoudScript-${version}.dmg`;
      if (!isValidSemver(version) || !["hoyelam", "Kin-yee"].some(owner =>
        downloadUrl === `https://github.com/${owner}/${asset}`
      )) throw new Error("Unexpected release asset");

      return new Response(null, {
        status: 302,
        headers: { Location: downloadUrl, "Cache-Control": "no-store" }
      });
    } catch (error) {
      console.error({ event: "dmg_lookup_failed", message: error.message });
      return new Response(null, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "60" } });
    }
  }
};
