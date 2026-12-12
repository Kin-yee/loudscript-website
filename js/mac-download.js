// Keep the general outbound goal intact. Only release links count here.
function trackDownload(event) {
  if (event.defaultPrevented || (event.type === "auxclick" && event.button !== 1)) return;
  window.plausible?.("Mac DMG Click");
}

for (const link of document.querySelectorAll('a[data-download-version], a[href="https://loudscript.app/LoudScript.dmg"]')) {
  link.addEventListener("click", trackDownload);
  link.addEventListener("auxclick", trackDownload);
}
