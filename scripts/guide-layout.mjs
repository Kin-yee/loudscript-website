// Article HTML also serves as the English source for the localization pass.
// Only translate the original content, never the navigation from a prior build.
export function withoutGuideLayout(html) {
  return html.replace(/<!-- LIBRARY_START -->[\s\S]*?<!-- LIBRARY_END -->/g, "");
}
