const command = document.querySelector(".mac-command code");
const copyButton = document.querySelector(".mac-command button");

if (command && copyButton && navigator.clipboard?.writeText) {
    const label = copyButton.textContent;
    let reset;
    copyButton.hidden = false;
    copyButton.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(command.textContent);
            copyButton.textContent = copyButton.dataset.copied;
        } catch {
            copyButton.textContent = copyButton.dataset.manual;
        }
        clearTimeout(reset);
        reset = setTimeout(() => { copyButton.textContent = label; }, 2500);
    });
}
