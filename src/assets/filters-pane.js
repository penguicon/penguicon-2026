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
  const participantContainer = document.querySelector("[data-filters-participants]");
  const authorContainer = document.querySelector("[data-filters-authors]");
  if (!tagContainer && !participantContainer && !authorContainer) return;

  const parseList = (value) =>
    String(value || "")
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);

  const items = Array.from(document.querySelectorAll("[data-filter-item]"));

  const createToggleGroup = (options) => {
    const {
      container,
      itemDatasetKey,
      valueSelector,
      allSelector,
      noneSelector,
      valueDatasetKey,
    } = options;

    if (!container) return null;

    const valueButtons = Array.from(container.querySelectorAll(valueSelector));
    const allButton = container.querySelector(allSelector);
    const noneButton = container.querySelector(noneSelector);

    const getActiveValues = () =>
      valueButtons
        .filter((button) => button.getAttribute("aria-pressed") === "true")
        .map((button) => button.dataset[valueDatasetKey]);

    const syncAllNoneButtons = () => {
      const activeCount = getActiveValues().length;
      if (allButton) {
        allButton.setAttribute("aria-pressed", activeCount === valueButtons.length ? "true" : "false");
      }
      if (noneButton) {
        noneButton.setAttribute("aria-pressed", activeCount === 0 ? "true" : "false");
      }
    };

    const setAll = (pressed, onChange) => {
      valueButtons.forEach((button) => {
        button.setAttribute("aria-pressed", pressed ? "true" : "false");
      });
      onChange();
    };

    const wireEvents = (onChange) => {
      if (allButton) {
        allButton.addEventListener("click", () => {
          setAll(true, onChange);
        });
      }

      if (noneButton) {
        noneButton.addEventListener("click", () => {
          setAll(false, onChange);
        });
      }

      valueButtons.forEach((button) => {
        button.addEventListener("click", () => {
          const pressed = button.getAttribute("aria-pressed") === "true";
          button.setAttribute("aria-pressed", pressed ? "false" : "true");
          onChange();
        });
      });
    };

    const itemMatches = (item, activeValues) => {
      const values = parseList(item.dataset[itemDatasetKey]);
      return values.some((value) => activeValues.includes(value));
    };

    return {
      valueButtons,
      getActiveValues,
      syncAllNoneButtons,
      wireEvents,
      itemMatches,
    };
  };

  const tagGroup = createToggleGroup({
    container: tagContainer,
    itemDatasetKey: "tags",
    valueSelector: "[data-tag]",
    allSelector: '[data-tag-toggle="all"]',
    noneSelector: '[data-tag-toggle="none"]',
    valueDatasetKey: "tag",
  });

  const participantGroup = createToggleGroup({
    container: participantContainer,
    itemDatasetKey: "participants",
    valueSelector: "[data-participant]",
    allSelector: '[data-participant-toggle="all"]',
    noneSelector: '[data-participant-toggle="none"]',
    valueDatasetKey: "participant",
  });

  const authorGroup = createToggleGroup({
    container: authorContainer,
    itemDatasetKey: "authors",
    valueSelector: "[data-author]",
    allSelector: '[data-author-toggle="all"]',
    noneSelector: '[data-author-toggle="none"]',
    valueDatasetKey: "author",
  });

  const globalContainer = document.querySelector("[data-filters-global]");
  const globalAllButton = globalContainer ? globalContainer.querySelector('[data-global-toggle="all"]') : null;
  const globalNoneButton = globalContainer ? globalContainer.querySelector('[data-global-toggle="none"]') : null;
  const groups = [tagGroup, participantGroup, authorGroup].filter(Boolean);
  const allValueButtons = groups.flatMap((group) => group.valueButtons);

  const syncGlobalButtons = () => {
    if (!globalAllButton && !globalNoneButton) return;

    const activeCount = allValueButtons.filter((button) => button.getAttribute("aria-pressed") === "true").length;
    const totalCount = allValueButtons.length;

    if (globalAllButton) {
      globalAllButton.setAttribute("aria-pressed", totalCount > 0 && activeCount === totalCount ? "true" : "false");
    }
    if (globalNoneButton) {
      globalNoneButton.setAttribute("aria-pressed", totalCount > 0 && activeCount === 0 ? "true" : "false");
    }
  };

  const setAllGroups = (pressed) => {
    allValueButtons.forEach((button) => {
      button.setAttribute("aria-pressed", pressed ? "true" : "false");
    });
    updateVisibility();
  };

  const updateVisibility = () => {
    items.forEach((item) => {
      const visible = groups.some((group) => {
        const activeValues = group.getActiveValues();
        if (activeValues.length === 0) return false;
        return group.itemMatches(item, activeValues);
      });
      item.hidden = !visible;
    });

    if (tagGroup) tagGroup.syncAllNoneButtons();
    if (participantGroup) participantGroup.syncAllNoneButtons();
    if (authorGroup) authorGroup.syncAllNoneButtons();
    syncGlobalButtons();
  };

  if (tagGroup) tagGroup.wireEvents(updateVisibility);
  if (participantGroup) participantGroup.wireEvents(updateVisibility);
  if (authorGroup) authorGroup.wireEvents(updateVisibility);
  if (globalAllButton) {
    globalAllButton.addEventListener("click", () => {
      setAllGroups(true);
    });
  }
  if (globalNoneButton) {
    globalNoneButton.addEventListener("click", () => {
      setAllGroups(false);
    });
  }

  updateVisibility();
})();
