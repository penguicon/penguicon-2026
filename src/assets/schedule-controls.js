(() => {
  const list = document.querySelector("[data-schedule-list]");
  if (!list) return;

  const toggle = document.querySelector("[data-schedule-toggle]");
  const setExpanded = (expanded) => {
    if (!toggle) return;
    toggle.setAttribute("aria-pressed", expanded ? "true" : "false");
    list.classList.toggle("schedule-list--collapsed", !expanded);
  };

  if (toggle) {
    setExpanded(true);
    toggle.addEventListener("click", () => {
      const expanded = toggle.getAttribute("aria-pressed") === "true";
      setExpanded(!expanded);
    });
  }

  const tagContainer = document.querySelector("[data-schedule-tags]");
  if (!tagContainer) return;

  const buttons = Array.from(tagContainer.querySelectorAll("[data-tag]"));
  const items = Array.from(list.querySelectorAll(".schedule-item[data-tags]"));

  const getActiveTags = () =>
    buttons
      .filter((button) => button.getAttribute("aria-pressed") === "true")
      .map((button) => button.dataset.tag);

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
  };

  buttons.forEach((button) => {
    button.addEventListener("click", () => {
      const pressed = button.getAttribute("aria-pressed") === "true";
      button.setAttribute("aria-pressed", pressed ? "false" : "true");
      updateVisibility();
    });
  });

  updateVisibility();
})();
