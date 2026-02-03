(() => {
  const tagContainer = document.querySelector("[data-news-tags]");
  if (!tagContainer) return;

  const buttons = Array.from(tagContainer.querySelectorAll("[data-tag]"));
  const allButton = tagContainer.querySelector("[data-tag-toggle=\"all\"]");
  const noneButton = tagContainer.querySelector("[data-tag-toggle=\"none\"]");
  const posts = Array.from(document.querySelectorAll(".news-article[data-tags]"));

  const getActiveTags = () =>
    buttons
      .filter((btn) => btn.getAttribute("aria-pressed") === "true")
      .map((btn) => btn.dataset.tag);

  const syncAllNoneButtons = () => {
    const activeCount = getActiveTags().length;
    if (allButton) {
      allButton.setAttribute("aria-pressed", activeCount === buttons.length ? "true" : "false");
    }
    if (noneButton) {
      noneButton.setAttribute("aria-pressed", activeCount === 0 ? "true" : "false");
    }
  };

  const updateVisibility = () => {
    const activeTags = getActiveTags();
    posts.forEach((post) => {
      const tags = (post.dataset.tags || "")
        .split(",")
        .map((tag) => tag.trim())
        .filter(Boolean);
      if (activeTags.length === 0) {
        post.hidden = true;
        return;
      }
      const hasMatch = tags.some((tag) => activeTags.includes(tag));
      post.hidden = !hasMatch;
    });
    syncAllNoneButtons();
  };

  const setAll = (pressed) => {
    buttons.forEach((btn) => btn.setAttribute("aria-pressed", pressed ? "true" : "false"));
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

  buttons.forEach((button) => {
    button.addEventListener("click", () => {
      const pressed = button.getAttribute("aria-pressed") === "true";
      button.setAttribute("aria-pressed", pressed ? "false" : "true");
      updateVisibility();
    });
  });

  updateVisibility();
})();
