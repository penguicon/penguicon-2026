(() => {
  const form = document.querySelector("[data-hotel-confirmation-form]");
  const input = document.querySelector("[data-hotel-confirmation-input]");
  const submitButton = document.querySelector("[data-hotel-confirmation-submit]");
  const result = document.querySelector("[data-hotel-confirmation-result]");

  if (
    !(form instanceof HTMLFormElement)
    || !(input instanceof HTMLInputElement)
    || !(submitButton instanceof HTMLButtonElement)
    || !(result instanceof HTMLElement)
  ) {
    return;
  }

  const endpoint = "/.netlify/functions/hotel-confirmation-check";
  const confirmationNumberPattern = /^\d{8}$/;

  const normalizeDigits = (value) => {
    return value.replace(/\D+/g, "").slice(0, 8);
  };

  const setResult = (message, state) => {
    result.textContent = message;
    result.classList.remove("is-error", "is-match", "is-miss", "is-pending");
    if (state === "error") result.classList.add("is-error");
    if (state === "match") result.classList.add("is-match");
    if (state === "miss") result.classList.add("is-miss");
    if (state === "pending") result.classList.add("is-pending");
    result.hidden = false;
  };

  const clearResult = () => {
    result.textContent = "";
    result.classList.remove("is-error", "is-match", "is-miss", "is-pending");
    result.hidden = true;
  };

  input.addEventListener("input", () => {
    const normalized = normalizeDigits(input.value);
    if (input.value !== normalized) {
      input.value = normalized;
    }
    input.setCustomValidity("");
    clearResult();
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();

    const confirmationNumber = normalizeDigits(input.value);
    input.value = confirmationNumber;

    if (!confirmationNumberPattern.test(confirmationNumber)) {
      const errorMessage = "Please enter exactly 8 digits.";
      input.setCustomValidity(errorMessage);
      input.reportValidity();
      setResult(errorMessage, "error");
      return;
    }

    input.setCustomValidity("");
    submitButton.disabled = true;
    setResult("Checking confirmation number...", "pending");

    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ confirmationNumber }),
      });
      const payload = await response.json();
      const message = typeof payload?.message === "string"
        ? payload.message
        : typeof payload?.error === "string"
          ? payload.error
        : "Unexpected response from confirmation check.";

      if (!response.ok) {
        setResult(message, "error");
        return;
      }

      const inBlock = payload?.inBlock === true;
      setResult(message, inBlock ? "match" : "miss");
    } catch {
      setResult("Unable to check confirmation number right now. Please try again.", "error");
    } finally {
      submitButton.disabled = false;
    }
  });
})();
