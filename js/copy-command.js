const command = document.querySelector(".mac-command code");
const copyButton = document.querySelector(".mac-command button");

if (command && copyButton && navigator.clipboard?.writeText) {
    const feedback = document.querySelector('.mac-curl-note [role="status"]');
    let reset;
    copyButton.hidden = false;
    copyButton.addEventListener("click", async () => {
        try {
            await navigator.clipboard.writeText(command.textContent);
            feedback.textContent = copyButton.dataset.copied;
        } catch {
            feedback.textContent = copyButton.dataset.manual;
        }
        clearTimeout(reset);
        reset = setTimeout(() => { feedback.textContent = ""; }, 2500);
    });
}
