(() => {
  const form = document.querySelector("[data-feedback-form]");
  if (!(form instanceof HTMLFormElement)) return;

  const status = form.querySelector("[data-feedback-form-status]");
  const submitButton = form.querySelector("button[type='submit']");

  /**
   * @param {string} message
   */
  const showStatus = (message) => {
    if (!(status instanceof HTMLElement)) return;
    status.textContent = message;
    status.hidden = !message;
  };

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    if (submitButton instanceof HTMLButtonElement) {
      submitButton.disabled = true;
    }
    showStatus("Sending feedback...");

    try {
      const formData = new FormData(form);
      const response = await fetch("/", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams(formData).toString(),
      });

      if (!response.ok) {
        throw new Error(`Form submission failed with status ${response.status}.`);
      }

      const successPath = form.getAttribute("action") || "/feedback/thanks/";
      window.location.assign(successPath);
    } catch (error) {
      console.error("[feedback-form] Submission failed.", error);
      showStatus("We could not send your feedback right now. Please try again.");
      if (submitButton instanceof HTMLButtonElement) {
        submitButton.disabled = false;
      }
    }
  });
})();
