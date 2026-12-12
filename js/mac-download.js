// Keep the general outbound goal intact. Only the release link counts here.
const dmg = document.querySelector("a[data-download-version]");
function trackDownload(event) {
  if (event.defaultPrevented || (event.type === "auxclick" && event.button !== 1)) return;
  window.plausible?.("Mac DMG Click");
}
dmg?.addEventListener("click", trackDownload);
dmg?.addEventListener("auxclick", trackDownload);
