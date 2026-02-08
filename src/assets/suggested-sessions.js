(() => {
  const recordsScript = document.querySelector("[data-suggested-session-records]");
  const panel = document.querySelector("[data-suggested-session-panel]");
  const form = document.querySelector("[data-suggested-session-form]");
  const titleInput = document.querySelector("[data-suggested-session-title]");
  const descriptionInput = document.querySelector("[data-suggested-session-description]");
  const tagsInput = document.querySelector("[data-suggested-session-tags]");
  const notesInput = document.querySelector("[data-suggested-session-notes]");
  const nameInput = document.querySelector("[data-suggested-session-name]");
  const slugInput = document.querySelector("[data-suggested-session-slug]");
  const sourceInput = document.querySelector("[data-suggested-session-source]");
  const originalTitleInput = document.querySelector("[data-suggested-session-original-title]");
  const originalDescriptionInput = document.querySelector("[data-suggested-session-original-description]");

  if (
    !(recordsScript instanceof HTMLScriptElement)
    || !(panel instanceof HTMLElement)
    || !(form instanceof HTMLFormElement)
    || !(titleInput instanceof HTMLInputElement)
    || !(descriptionInput instanceof HTMLTextAreaElement)
    || !(tagsInput instanceof HTMLInputElement)
    || !(notesInput instanceof HTMLTextAreaElement)
    || !(nameInput instanceof HTMLInputElement)
    || !(slugInput instanceof HTMLInputElement)
    || !(sourceInput instanceof HTMLInputElement)
    || !(originalTitleInput instanceof HTMLInputElement)
    || !(originalDescriptionInput instanceof HTMLInputElement)
  ) {
    return;
  }

  let records = [];
  try {
    const parsed = JSON.parse(recordsScript.textContent || "[]");
    if (Array.isArray(parsed)) records = parsed;
  } catch {
    return;
  }

  if (!records.length) return;

  const buttons = Array.from(document.querySelectorAll("[data-suggested-session-select]"))
    .filter((button) => button instanceof HTMLButtonElement);
  if (!buttons.length) return;

  const sessionItems = Array.from(document.querySelectorAll("[data-suggested-session-item]"))
    .filter((item) => item instanceof HTMLElement);

  const toStringValue = (value) => {
    if (value == null) return "";
    return value.toString().trim();
  };

  const asTagArray = (value) => {
    if (Array.isArray(value)) {
      return value
        .map((entry) => toStringValue(entry))
        .filter((entry) => entry.length > 0);
    }
    const single = toStringValue(value);
    return single ? [single] : [];
  };

  const slugify = (value) => {
    return toStringValue(value)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  };

  const setSelectedState = (index) => {
    buttons.forEach((button) => {
      const buttonIndex = Number.parseInt(button.dataset.suggestedSessionIndex || "", 10);
      const selected = buttonIndex === index;
      button.setAttribute("aria-pressed", selected ? "true" : "false");
    });

    sessionItems.forEach((item) => {
      const itemIndex = Number.parseInt(item.dataset.suggestedSessionIndex || "", 10);
      item.classList.toggle("is-selected", itemIndex === index);
    });
  };

  const selectSession = (index) => {
    if (!Number.isInteger(index)) return;
    if (index < 0 || index >= records.length) return;

    const record = records[index];
    if (!record || typeof record !== "object") return;
    const selectedItem = sessionItems.find((item) => {
      const itemIndex = Number.parseInt(item.dataset.suggestedSessionIndex || "", 10);
      return itemIndex === index;
    });
    if (!(selectedItem instanceof HTMLElement)) return;

    const title = toStringValue(record.title);
    const description = toStringValue(record.description);
    const tags = asTagArray(record.tags);

    titleInput.value = title;
    descriptionInput.value = description;
    tagsInput.value = tags.join(", ");
    notesInput.value = "";
    slugInput.value = slugify(title);
    sourceInput.value = window.location.pathname || "/suggested-sessions/";
    originalTitleInput.value = title;
    originalDescriptionInput.value = description;
    selectedItem.insertAdjacentElement("afterend", panel);
    panel.hidden = false;
    setSelectedState(index);

    if (!nameInput.value.trim()) {
      nameInput.focus();
    }
  };

  buttons.forEach((button) => {
    button.addEventListener("click", () => {
      const index = Number.parseInt(button.dataset.suggestedSessionIndex || "", 10);
      selectSession(index);
    });
  });
})();
