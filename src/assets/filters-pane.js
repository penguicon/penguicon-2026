(() => {
  const expandToggle = document.querySelector("[data-expand-toggle]");
  const expandTargets = Array.from(document.querySelectorAll("[data-expand-target]"));

  const setExpanded = (expanded) => {
    if (expandToggle) {
      expandToggle.setAttribute("aria-pressed", expanded ? "true" : "false");
    }

    expandTargets.forEach((target) => {
      target.classList.toggle("is-collapsed", !expanded);
    });
  };

  if (expandToggle && expandTargets.length) {
    setExpanded(true);
    expandToggle.addEventListener("click", () => {
      const expanded = expandToggle.getAttribute("aria-pressed") === "true";
      setExpanded(!expanded);
    });
  }

  const tagContainer = document.querySelector("[data-filters-tags]");
  if (!tagContainer) return;

  const tagButtons = Array.from(tagContainer.querySelectorAll("[data-tag]"));
  const allButton = tagContainer.querySelector('[data-tag-toggle="all"]');
  const noneButton = tagContainer.querySelector('[data-tag-toggle="none"]');
  const items = Array.from(document.querySelectorAll("[data-filter-item][data-tags]"));

  const getActiveTags = () =>
    tagButtons
      .filter((button) => button.getAttribute("aria-pressed") === "true")
      .map((button) => button.dataset.tag);

  const syncAllNoneButtons = () => {
    const activeCount = getActiveTags().length;
    if (allButton) {
      allButton.setAttribute("aria-pressed", activeCount === tagButtons.length ? "true" : "false");
    }
    if (noneButton) {
      noneButton.setAttribute("aria-pressed", activeCount === 0 ? "true" : "false");
    }
  };

  const updateVisibility = () => {
    const activeTags = getActiveTags();
    items.forEach((item) => {
      const tags = (item.dataset.tags || "")
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean);

      if (activeTags.length === 0) {
        item.hidden = true;
        return;
      }

      const hasMatch = tags.some((tag) => activeTags.includes(tag));
      item.hidden = !hasMatch;
    });

    syncAllNoneButtons();
  };

  const setAll = (pressed) => {
    tagButtons.forEach((button) => {
      button.setAttribute("aria-pressed", pressed ? "true" : "false");
    });
    updateVisibility();
  };

  if (allButton) {
    allButton.addEventListener("click", () => {
      setAll(true);
    });
  }

  if (noneButton) {
    noneButton.addEventListener("click", () => {
      setAll(false);
    });
  }

  tagButtons.forEach((button) => {
    button.addEventListener("click", () => {
      const pressed = button.getAttribute("aria-pressed") === "true";
      button.setAttribute("aria-pressed", pressed ? "false" : "true");
      updateVisibility();
    });
  });

  updateVisibility();
})();

