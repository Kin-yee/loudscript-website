# Website localization

## Sources

Locale configuration lives in `scripts/locales.mjs`. Edit shared landing markup in `templates/landing.html`, landing copy in `locales/<id>.json`, non-Chinese guide translations in `locales/guides-<id>.json`, and Chinese guide translations in `scripts/build-localized-guides.mjs`. Run `npm test` to rebuild and validate, and commit the generated static HTML and `sitemap.xml`.

Protected product, engine, and literal command tokens (`LoudScript`, `macOS`, `Apple`, `Supertonic`, `Kokoro`, `PocketTTS`, `Phonon`, `Read with LoudScript`) stay unchanged in translations and are enforced by `scripts/validate-localized-site.mjs`. The validator also enforces `hreflang="en"` and the `EN` badge on localized landing links to `/changelog.html`, `/support.html`, `/tos.html`, and `/privacy.html`, and enforces `hreflang="en"` on localized guide links to English-only guides, `/support.html`, and `/privacy.html`. As a copy convention, also name the language in localized guide link text pointing to English-only pages.

## Voice comparison

Edit `templates/voices.html` and `data/voices.json` for the localized `/voices/` pages. Their headings also link from the landing pages and guide hubs. All eight recordings use the same English passage. The homepage retains its separate multilingual previews.

The shared selector defaults to Female. A link ending in `?voice=male` selects Male. The captions follow the versions in the Mac app’s `SpeechModelDomain.swift`.

| Model | Female | Male |
| --- | --- | --- |
| Supertonic v3 | F1 | M1 |
| Kokoro 82M ANE v3 | Heart | Michael |
| PocketTTS v2.1 INT8 | Alba MacKenna | Peter Yearsley |
| Phonon 31M English | Zoey | Easton |

The previews were synthesized locally with the app’s Supertonic ONNX pipeline and FluidAudio configurations, trimmed, level-matched and encoded as mono AAC at 24 kHz. Keep the credits and license links in the template. The optional Apple preview uses Samantha or Daniel when the browser exposes the corresponding local system voice.

After changing a recording, verify the transcript and run `node scripts/build-voices.mjs --waveforms` with ffmpeg and ffprobe installed. Check the sentence transition after “Welcome!” and commit `data/voice-waveforms.json` so regular builds need no audio tools. Run `npm run build` and `npm test`.

## Guide library

Edit the guide hub in `templates/guides.html` and its localized labels in `data/guide-library.json`. The library also reuses translated titles and descriptions from each landing locale. To add a topic, register its route, group and icon in `scripts/build-guide-library.mjs`. The builder uses the localized routes in `guideLastModified` and marks English-only links with EN.

Run `npm run build` before `npm test`. The library step adds navigation to each article and indexes its HTML headings and section text in each locale’s `guides/search.json`. Keep article edits outside the generated `LIBRARY_START` and `LIBRARY_END` markers. Give each section a stable `<h2 id="…">` for search and outline links.

## Regional tone and glossaries

### Traditional Chinese (`zh-Hant`)
Use Apple Taiwan terminology.

| English | Traditional Chinese |
| --- | --- |
| Selected Text | 選取文字 |
| Screen OCR | 截圖 OCR |
| PDF Reading | PDF 朗讀 |
| Reading History | 朗讀歷史 |
| Voice & Playback | 語音與播放 |
| Background Playback | 背景播放 |
| Local voices | 本機語音 |
| Apple silicon | Apple 晶片 |
| AI formatting | AI 格式化 |
| Privacy | 隱私權 |
| Email | 電子郵件 |
| Details | 詳細資訊 |

### Simplified Chinese (`zh-Hans`)
Use Apple China terminology.

| English | Simplified Chinese |
| --- | --- |
| Selected Text | 所选文本 |
| Screen OCR | 截屏 OCR |
| PDF Reading | PDF 朗读 |
| Reading History | 朗读历史记录 |
| Voice & Playback | 语音与播放 |
| Background Playback | 后台播放 |
| Local voices | 本地语音 |
| Apple silicon | Apple 芯片 |
| Intel-based Mac | 基于 Intel 的 Mac |
| AI formatting | AI 格式化 |
| Accessibility | 辅助功能 |
| Screen Recording & System Audio | 录屏与系统录音 |
| Text to Speech | 文本转语音 |
| Highlight | 高亮标记 |
| Privacy | 隐私 |
| Email | 电子邮件 |
| Details | 详细信息 |

### German (`de`)
Use Apple Germany terminology and address readers informally with `du`.

| English | German |
| --- | --- |
| Selected Text | Ausgewählter Text |
| Screen OCR | Bildschirm-OCR |
| PDF Reading | PDF vorlesen |
| Reading History | Leseverlauf |
| Voice & Playback | Stimme & Wiedergabe |
| Background Playback | Wiedergabe im Hintergrund |
| Local voices | Lokale Stimmen |
| Apple silicon | Apple-Chip |
| AI formatting | KI-Formatierung |
| Accessibility | Bedienungshilfen |
| Screen Recording | Bildschirmaufnahme |
| System Settings | Systemeinstellungen |
| Spoken Content | Lesen & Sprechen |
| Text to Speech | Text-to-Speech / Text vorlesen |
| Highlight | Hervorheben |
| Privacy | Datenschutz |

### Spanish (`es`)
Use Apple Spain terminology and address readers informally with `tú`.

| English | Spanish |
| --- | --- |
| Selected Text | Texto seleccionado |
| Screen OCR | OCR de capturas |
| PDF Reading | Lectura de PDF |
| Reading History | Historial de lectura |
| Voice & Playback | Voz y reproducción |
| Background Playback | Reproducción en segundo plano |
| Speech engine | Motor de voz |
| Local voices | Voces locales |
| Apple silicon | Chip de Apple |
| AI formatting | Formato con IA |
| Accessibility | Accesibilidad |
| Screen Recording & System Audio | Grabación de pantalla y del audio del sistema |
| System Settings | Ajustes del Sistema |
| Spoken Content | Lectura y voz |
| Text to Speech | Texto a voz |
| Privacy | Privacidad |

### French (`fr`)
Use Apple France terminology and address readers formally with `vous`.

| English | French |
| --- | --- |
| Selected Text | Texte sélectionné |
| Screen OCR | OCR de capture d’écran |
| PDF Reading | Lecture de PDF |
| Reading History | Historique de lecture |
| Voice & Playback | Voix et lecture |
| Background Playback | Lecture en arrière-plan |
| Speech engine | Moteur vocal |
| Local voices | Voix locales |
| Apple silicon | Puce Apple |
| AI formatting | Mise en forme par IA |
| Accessibility | Accessibilité |
| Screen Recording & System Audio | Enregistrement de l’écran et des sons du système |
| System Settings | Réglages Système |
| Spoken Content | Lire et énoncer |
| Speak Selection | Énoncer la sélection |
| Text to Speech | Synthèse vocale |
| Privacy | Confidentialité |

### Japanese (`ja`)
Use current Apple Japan terminology in polite, concise Japanese.

| English | Japanese |
| --- | --- |
| Selected Text | 選択したテキスト |
| Screen OCR | 画面OCR / スクリーンショットOCR |
| PDF Reading | PDF読み上げ |
| Reading History | 読み上げ履歴 |
| Voice & Playback | 音声と再生 |
| Background Playback | バックグラウンド再生 |
| Speech engine | 音声エンジン |
| Local voices | ローカル音声 |
| Apple silicon | Appleシリコン |
| AI formatting | AI整形 |
| Accessibility | アクセシビリティ |
| Screen Recording & System Audio | 画面収録とシステムオーディオ録音 |
| System Settings | システム設定 |
| Spoken Content | リーダーと読み上げ |
| Speak Selection | 選択項目を読み上げる |
| System Voice | システムの声 |
| Text to Speech | テキスト読み上げ / 音声読み上げ |
| Privacy | プライバシー |

### Dutch (`nl`)
Use current Apple Netherlands terminology and address readers informally with `je`.

| English | Dutch |
| --- | --- |
| Selected Text | Geselecteerde tekst |
| Screen OCR | Scherm-OCR / OCR van schermafbeeldingen |
| PDF Reading | Pdf’s voorlezen |
| Reading History | Leesgeschiedenis |
| Voice & Playback | Stem en afspelen |
| Background Playback | Afspelen op de achtergrond |
| Speech engine | Spraakengine |
| Local voices | Lokale stemmen |
| Apple silicon | Apple silicon |
| AI formatting | AI-opmaak |
| Accessibility | Toegankelijkheid |
| Screen Recording & System Audio | Scherm- en systeemaudio-opname |
| System Settings | Systeeminstellingen |
| Spoken Content | Lezen en spreken |
| Speak Selection | Spreek selectie uit |
| Text to Speech | Tekst-naar-spraak |
| Privacy | Privacy |

## Adding a locale

1. Register the canonical BCP 47 locale in `scripts/locales.mjs` and add its `hreflang` link in `templates/landing.html`.
2. Copy `locales/en.json` to `locales/<id>.json` and add guide translations in `locales/guides-<id>.json` (wired in `scripts/build-localized-guides.mjs`), plus voice sample mapping in `data/voice-samples.json`.
3. Run `npm test`, inspect desktop and mobile layouts, and obtain native-speaker approval before deploying.

## Manual SEO launch steps

1. Deploy generated locale pages before, or atomically with, the updated `sitemap.xml`.
2. Confirm every live localized URL returns HTTP 200 with self-referencing canonicals and reciprocal `hreflang` links matching the live sitemap.
3. Submit `sitemap.xml` in Google Search Console and Bing Webmaster Tools; inspect new localized URLs and request indexing if discovery is delayed.
4. Monitor Search Console impressions for `tekst-naar-spraak voor Mac`, `geselecteerde tekst voorlezen op Mac`, `schermafbeelding OCR Mac`, `offline tekst-naar-spraak voor Mac`, `Mac テキスト読み上げ`, `Mac 選択したテキスト 読み上げ`, `Mac スクリーンショット OCR`, `Mac オフライン 音声読み上げ`, `synthèse vocale pour Mac`, `lire du texte sélectionné sur Mac`, `OCR de capture d’écran sur Mac`, `synthèse vocale hors ligne sur Mac`, `texto a voz para Mac`, `leer texto seleccionado en Mac`, `OCR de capturas en Mac`, `texto a voz sin conexión para Mac`, `Text auf dem Mac vorlesen`, `Offline Text-to-Speech Mac`, `Mac 文本转语音`, `Mac 文字转语音`, `Mac 文字轉語音`, and related PDF/OCR queries before adjusting keyword targeting.
