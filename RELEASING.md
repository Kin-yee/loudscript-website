# Mac website releases

Release facts live in `data/latest-mac-release.json`. Do not hand-edit generated pages, and commit generated static outputs with each release.

1. Prepend the release in `changelog.html` (keeping only the latest three entries `open`) and `appcast.xml`.
2. Update the release record from the finished DMG, rebuild, and validate:

```sh
node scripts/set-latest-mac-release.mjs --version 0.1.39 --build 41 --released 2026-10-27 --dmg /abs/path/LoudScript-0.1.39.dmg --download-url https://github.com/hoyelam/loudscript-website/releases/download/loudscript-mac-v0.1.39/LoudScript-0.1.39.dmg
npm test
```

`npm run build` cannot author changelog notes or appcast entries; fix drift at the source and rerun `npm test`. Check committed files without rebuilding via `node scripts/validate-localized-site.mjs`.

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
