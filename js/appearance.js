const appearance = document.querySelector(".appearance");
const root = document.documentElement;
const choices = appearance.querySelectorAll("button[data-mode]");
const themeColors = document.querySelectorAll('meta[name="theme-color"]');

function applyAppearance(mode) {
    if (mode === "system") delete root.dataset.appearance;
    else root.dataset.appearance = mode;

    for (const choice of choices) {
        choice.setAttribute("aria-pressed", String(choice.dataset.mode === mode));
    }
    for (const tag of themeColors) {
        const scheme = tag.dataset.scheme;
        tag.media = mode === "system" ? `(prefers-color-scheme: ${scheme})` : mode === scheme ? "all" : "not all";
    }
}

for (const choice of choices) {
    choice.addEventListener("click", () => {
        const mode = choice.dataset.mode;
        applyAppearance(mode);
        try {
            if (mode === "system") localStorage.removeItem("loudscript.appearance");
            else localStorage.setItem("loudscript.appearance", mode);
        } catch { /* The switch still works when storage is disabled. */ }
    });
}
applyAppearance(root.dataset.appearance ?? "system");
appearance.hidden = false;
