export const siteUrl = "https://loudscript.app";

const baseLocales = [
  {
    id: "en",
    slug: "",
    textDirection: "ltr",
    ogLocale: "en_US",
    nativeLabel: "English",
    navLabelKey: "nav.english",
    languageAria: "Language selection",
    guideKey: "en",
    primaryKeyword: "text-to-speech",
    openingKeyword: "text-to-speech"
  },
  {
    id: "zh-Hant",
    slug: "zh-hant",
    textDirection: "ltr",
    ogLocale: "zh_TW",
    nativeLabel: "繁體中文",
    navLabelKey: "nav.chinese",
    languageAria: "語言選擇",
    guideKey: "zhHant",
    primaryKeyword: "文字轉語音",
    openingKeyword: "文字轉語音"
  },
  {
    id: "zh-Hans",
    slug: "zh-hans",
    textDirection: "ltr",
    ogLocale: "zh_CN",
    nativeLabel: "简体中文",
    navLabelKey: "nav.simplifiedChinese",
    languageAria: "语言选择",
    guideKey: "zhHans",
    primaryKeyword: "文本转语音",
    openingKeyword: "文本转语音"
  },
  {
    id: "de",
    slug: "de",
    textDirection: "ltr",
    ogLocale: "de_DE",
    nativeLabel: "Deutsch",
    navLabelKey: "nav.german",
    languageAria: "Sprachauswahl",
    guideKey: "de",
    primaryKeyword: "Text auf dem Mac vorlesen",
    openingKeyword: "vorlesen"
  },
  {
    id: "es",
    slug: "es",
    textDirection: "ltr",
    ogLocale: "es_ES",
    nativeLabel: "Español",
    navLabelKey: "nav.spanish",
    languageAria: "Selección de idioma",
    guideKey: "es",
    primaryKeyword: "texto a voz para Mac",
    openingKeyword: "texto a voz"
  },
  {
    id: "fr",
    slug: "fr",
    textDirection: "ltr",
    ogLocale: "fr_FR",
    nativeLabel: "Français",
    navLabelKey: "nav.french",
    languageAria: "Sélection de la langue",
    guideKey: "fr",
    primaryKeyword: "synthèse vocale pour Mac",
    openingKeyword: "synthèse vocale"
  },
  {
    id: "ja",
    slug: "ja",
    textDirection: "ltr",
    ogLocale: "ja_JP",
    nativeLabel: "日本語",
    navLabelKey: "nav.japanese",
    languageAria: "言語を選択",
    guideKey: "ja",
    primaryKeyword: "テキスト読み上げ",
    openingKeyword: "テキスト読み上げ"
  },
  {
    id: "nl",
    slug: "nl",
    textDirection: "ltr",
    ogLocale: "nl_NL",
    nativeLabel: "Nederlands",
    navLabelKey: "nav.dutch",
    languageAria: "Taalkeuze",
    guideKey: "nl",
    primaryKeyword: "tekst-naar-spraak voor Mac",
    openingKeyword: "tekst-naar-spraak"
  }
];

export const locales = Object.freeze(
  baseLocales.map((entry) => Object.freeze({
    ...entry,
    lang: entry.id,
    htmlLang: entry.id,
    pathPrefix: entry.slug ? `/${entry.slug}` : "",
    prefix: entry.slug ? `${entry.slug}/` : "",
    href: entry.slug ? `/${entry.slug}/` : "/",
    output: entry.slug ? `${entry.slug}/index.html` : "index.html",
    canonical: entry.slug ? `${siteUrl}/${entry.slug}/` : `${siteUrl}/`,
    ogAlternateLocales: Object.freeze(
      baseLocales.filter((other) => other.id !== entry.id).map((other) => other.ogLocale)
    )
  }))
);

export const localizedLocales = Object.freeze(
  locales.filter((locale) => locale.id !== "en")
);

export function localizedUrl(localeOrPrefix, route = "") {
  const pathPrefix = typeof localeOrPrefix === "string" ? localeOrPrefix : localeOrPrefix.pathPrefix;
  return `${siteUrl}${pathPrefix}/${route ? `${route}/` : ""}`;
}

export function hreflangAlternates(route = "") {
  return [
    ...locales.map((locale) => [locale.lang, localizedUrl(locale, route)]),
    ["x-default", localizedUrl(locales[0], route)]
  ];
}
