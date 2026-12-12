(() => {
    const list = document.querySelector("#feature-list");
    const controls = document.querySelector(".feature-controls");
    if (!list || !controls) return;

    const [previous, next] = controls.querySelectorAll("button");
    const [first, second] = list.children;

    function updateControls() {
        const end = list.scrollWidth - list.clientWidth;
        controls.hidden = end <= 1;
        previous.disabled = list.scrollLeft <= 1;
        next.disabled = list.scrollLeft >= end - 1;
    }

    function move(direction) {
        const step = second.getBoundingClientRect().left - first.getBoundingClientRect().left;
        list.scrollBy({ left: direction * step });
    }

    previous.addEventListener("click", () => move(-1));
    next.addEventListener("click", () => move(1));
    list.addEventListener("scroll", updateControls, { passive: true });
    new ResizeObserver(updateControls).observe(list);
    updateControls();
})();

// Keep native tap and keyboard toggling. A mouse click pins a hover preview.
const badges = document.querySelectorAll(".mac-hero-badges details");
for (const badge of badges) {
    const summary = badge.querySelector("summary");
    let preview = false;

    badge.addEventListener("pointerenter", (event) => {
        if (event.pointerType === "mouse" && !badge.open) {
            preview = true;
            badge.open = true;
        }
    });
    badge.addEventListener("pointerleave", (event) => {
        if (event.pointerType === "mouse" && preview) badge.open = false;
        preview = false;
    });
    summary.addEventListener("click", (event) => {
        if (preview && badge.open) event.preventDefault();
        preview = false;
    });
    summary.addEventListener("focus", () => {
        if (summary.matches(":focus-visible")) badge.open = true;
    });
    summary.addEventListener("blur", () => { badge.open = false; });
}
document.addEventListener("pointerdown", (event) => {
    for (const badge of badges) {
        if (!badge.contains(event.target)) badge.open = false;
    }
});
document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
        for (const badge of badges) badge.open = false;
    }
});
