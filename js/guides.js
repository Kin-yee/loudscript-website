(() => {
    const sidebar = document.querySelector(".guide-side");
    const toggle = sidebar.querySelector(".guide-toggle");
    const topics = sidebar.querySelector("#guide-topics");
    const input = sidebar.querySelector("input");
    const results = sidebar.querySelector(".guide-results");
    const empty = sidebar.querySelector(".guide-empty");
    const narrow = matchMedia("(max-width: 800px)");
    const links = new Map([...topics.querySelectorAll("a")].map(link => [link.dataset.guide, link]));
    const titles = [...links].map(([key, link]) => ({ key, title: link.textContent.trim() }));
    let entries = titles;
    let expanded = false;

    const normalize = value => value.toLocaleLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "");
    function render() {
        const query = normalize(input.value.trim());
        toggle.hidden = !narrow.matches;
        toggle.setAttribute("aria-expanded", String(!query && expanded));
        topics.hidden = !!query || (narrow.matches && !expanded);
        results.hidden = !query;
        empty.hidden = true;
        results.replaceChildren();
        if (!query) return;

        const terms = query.split(/\s+/);
        const matches = entries.map(entry => {
            const heading = normalize(entry.title);
            const content = normalize(links.get(entry.key).textContent + " " + entry.title + " " + (entry.body || ""));
            const score = heading.includes(query) ? 2 : terms.every(term => content.includes(term)) ? 1 : 0;
            return { entry, score };
        }).filter(match => match.score).sort((a, b) => b.score - a.score);
        empty.hidden = matches.length > 0;
        for (const { entry } of matches) {
            const topic = links.get(entry.key);
            const link = document.createElement("a");
            link.href = topic.href;
            link.hreflang = topic.hreflang;
            if (entry.id) {
                link.hash = entry.id;
                const category = document.createElement("small");
                category.textContent = topic.textContent;
                link.append(category);
            }
            link.append(entry.title);
            results.append(link);
        }
        results.scrollTop = 0;
    }

    // The full index stays on the site and loads only when someone starts searching.
    input.addEventListener("focus", async () => {
        try {
            const response = await fetch(new URL("search.json", links.get("home").href));
            if (response.ok) {
                const index = await response.json();
                entries = index.filter(entry => links.has(entry.key));
                render();
            }
        } catch { /* The sidebar titles remain searchable offline. */ }
    }, { once: true });
    input.addEventListener("input", render);
    input.addEventListener("keydown", event => {
        if (event.key === "Enter") results.querySelector("a")?.click();
        if (event.key === "ArrowDown") {
            event.preventDefault();
            results.querySelector("a")?.focus();
        }
    });
    results.addEventListener("keydown", event => {
        if (event.key !== "ArrowUp" && event.key !== "ArrowDown") return;
        const link = event.target.closest("a");
        if (!link) return;
        event.preventDefault();
        const next = event.key === "ArrowUp" ? link.previousElementSibling ?? input : link.nextElementSibling;
        next?.focus();
    });
    function close() {
        input.value = "";
        expanded = false;
        render();
    }
    toggle.addEventListener("click", () => {
        expanded = !!input.value || !expanded;
        input.value = "";
        render();
    });
    document.addEventListener("keydown", event => {
        if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
            event.preventDefault();
            input.focus();
            input.select();
        } else if (event.key === "Escape" && sidebar.contains(document.activeElement)) {
            close();
            input.focus();
        }
    });
    results.addEventListener("click", event => {
        const link = event.target.closest("a");
        if (link && link.pathname === location.pathname && link.hash) {
            event.preventDefault();
            close();
            location.hash = link.hash;
        }
    });
    narrow.addEventListener("change", render);
    if (!navigator.platform.includes("Mac")) sidebar.querySelector("kbd").textContent = "Ctrl K";
    input.parentElement.hidden = false;
    render();
})();

const outline = document.querySelector(".guide-outline");
if (outline) {
    const anchors = [...outline.querySelectorAll("a")];
    const headings = anchors.map(link => document.getElementById(link.hash.slice(1)));
    function updateOutline() {
        const current = headings.findLastIndex(heading => heading.getBoundingClientRect().top <= 130);
        const active = anchors[current];
        if (active === outline.querySelector("[aria-current]")) return;
        outline.querySelector("[aria-current]")?.removeAttribute("aria-current");
        active?.setAttribute("aria-current", "location");
    }
    document.addEventListener("scroll", updateOutline, { passive: true });
    updateOutline();
}
