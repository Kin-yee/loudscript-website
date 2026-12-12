# Mac website releases

Release facts live in `data/latest-mac-release.json`. Do not hand-edit generated pages, `changelog.html`, or `appcast.xml` for a normal release, and commit the generated static outputs with each release.

The Mac release lane (`fastlane/lib/release_website.rb`, `prepare!`) handles a normal release end to end. It renders `changelog.html`, copies `appcast.xml`, runs `scripts/set-latest-mac-release.mjs`, builds the site, and runs `npm test`.

If you need to update the release record manually after `changelog.html` and `appcast.xml` are already in place, run:

```sh
node scripts/set-latest-mac-release.mjs --version 0.1.39 --build 41 --released 2026-10-27 --dmg /abs/path/LoudScript-0.1.39.dmg --download-url https://github.com/hoyelam/loudscript-website/releases/download/loudscript-mac-v0.1.39/LoudScript-0.1.39.dmg
npm test
```

`npm run build` cannot author changelog notes or appcast entries. Fix release drift through the Mac release lane and rerun `npm test`. To check committed files without rebuilding, run `node scripts/validate-localized-site.mjs`.

`npm run build` generates `/llms.txt` from `templates/_llms.txt`. Keep the leading underscore so GitHub Pages excludes the raw template from the published site.

Mac download links point straight to the DMG. The build refreshes the `href` and `data-download-version` of marked links in hand-authored HTML before generating localized guides. The landing and download templates use release tokens. When adding a page with a direct download, include its generated path in the Mac release allowlist in `fastlane/lib/release_website.rb`. Keep `/download/` available for search, verification instructions, and existing links.

## Homebrew Cask sync

`LoudScript-mac/packaging/homebrew/Casks/loudscript.rb` tracks the same version
and SHA-256 stored in `data/latest-mac-release.json`. The Mac release lane
syncs it automatically on public notarized releases to `hoyelam/loudscript-website`.
Publish the cask starting from `0.1.55` or later (the first release bundling
`Contents/MacOS/loudscript`). To sync a separate tap checkout manually from the
release record, run from `LoudScript-mac`:

```sh
bundle exec fastlane mac sync_homebrew_cask version:0.1.55 sha256:<sha256> cask_path:/abs/path/homebrew-tap/Casks/loudscript.rb
```

Do not add a Homebrew install command to `templates/download.html` until the
tap (`Kin-yee/homebrew-tap`) or an official `homebrew/homebrew-cask` pull
request is live and verified. Once live, add an install block under `#install`
in `templates/download.html` and run `npm test`:

```html
<h3>Install with Homebrew</h3>
<code class="seo-code">brew install --cask kin-yee/tap/loudscript</code>
```

## Short DMG URL

The Guides hubs and homepage curl command use `https://loudscript.app/LoudScript.dmg`. A separate Cloudflare Worker in `_workers/dmg.mjs` serves only that route. It reads the published `data/latest-mac-release.json` and returns a temporary redirect to the versioned GitHub asset. Normal releases require no Worker deployment. Keep the hubs on this stable URL so a release does not change files outside the Mac release allowlist. Keep the versioned DMG URL in the release record and appcast.

If the redirect code changes, run `npm test`, then check the Worker bundle from the website root with the workspace CLI.

```sh
../LoudScript-API/node_modules/.bin/wrangler deploy _workers/dmg.mjs --no-autoconfig --name loudscript-dmg-redirect --compatibility-date 2026-12-12 --route 'https://loudscript.app/LoudScript.dmg' --strict --dry-run
```

For an approved production update, omit `--dry-run`. Verify that `curl -fLO https://loudscript.app/LoudScript.dmg` downloads a file matching the published SHA-256.
