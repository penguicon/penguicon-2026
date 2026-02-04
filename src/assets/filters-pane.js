(() => {
  const expandToggle = document.querySelector("[data-expand-toggle]");
  const expandTargets = Array.from(document.querySelectorAll("[data-expand-target]"));

  const slugifyValue = (value) => {
    if (!value) return "";
    return value
      .toString()
      .toLowerCase()
      .trim()
      .replace(/['"]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  };

  const parseRoutePresets = () => {
    const preset = { tags: [], participants: [], authors: [] };
    if (typeof window === "undefined") return preset;

    const segments = window.location.pathname.split("/").filter(Boolean);
    if (!segments.length) return preset;

    const baseSegment = segments[0];
    if (baseSegment !== "news" && baseSegment !== "schedule") return preset;

    const normalizeValues = (raw) => {
      if (!raw) return [];
      return raw
        .split("+")
        .map((part) => slugifyValue(decodeURIComponent(part)))
        .filter(Boolean);
    };

    for (let index = 1; index < segments.length - 1; index += 2) {
      const key = segments[index];
      const value = segments[index + 1];
      if (!value) continue;

      if (key === "tags" || key === "tag") {
        preset.tags.push(...normalizeValues(value));
      } else if (key === "participants" || key === "participant") {
        preset.participants.push(...normalizeValues(value));
      } else if (key === "authors" || key === "author") {
        preset.authors.push(...normalizeValues(value));
      }
    }

    preset.tags = Array.from(new Set(preset.tags));
    preset.participants = Array.from(new Set(preset.participants));
    preset.authors = Array.from(new Set(preset.authors));
    return preset;
  };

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
      valueSlugDatasetKey,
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
      valueSlugDatasetKey,
    };
  };

  const tagGroup = createToggleGroup({
    container: tagContainer,
    itemDatasetKey: "tags",
    valueSelector: "[data-tag]",
    allSelector: '[data-tag-toggle="all"]',
    noneSelector: '[data-tag-toggle="none"]',
    valueDatasetKey: "tag",
    valueSlugDatasetKey: "tagSlug",
  });

  const participantGroup = createToggleGroup({
    container: participantContainer,
    itemDatasetKey: "participants",
    valueSelector: "[data-participant]",
    allSelector: '[data-participant-toggle="all"]',
    noneSelector: '[data-participant-toggle="none"]',
    valueDatasetKey: "participant",
    valueSlugDatasetKey: "participantSlug",
  });

  const authorGroup = createToggleGroup({
    container: authorContainer,
    itemDatasetKey: "authors",
    valueSelector: "[data-author]",
    allSelector: '[data-author-toggle="all"]',
    noneSelector: '[data-author-toggle="none"]',
    valueDatasetKey: "author",
    valueSlugDatasetKey: "authorSlug",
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

  const preset = parseRoutePresets();
  const hasPreset = preset.tags.length > 0 || preset.participants.length > 0 || preset.authors.length > 0;
  if (hasPreset) {
    allValueButtons.forEach((button) => {
      button.setAttribute("aria-pressed", "false");
    });

    const applyPresetToGroup = (group, values) => {
      if (!group || !values.length) return;
      group.valueButtons.forEach((button) => {
        const rawSlug = group.valueSlugDatasetKey ? button.dataset[group.valueSlugDatasetKey] : "";
        const normalizedSlug = rawSlug ? slugifyValue(rawSlug) : slugifyValue(button.textContent || "");
        if (values.includes(normalizedSlug)) {
          button.setAttribute("aria-pressed", "true");
        }
      });
    };

    applyPresetToGroup(tagGroup, preset.tags);
    applyPresetToGroup(participantGroup, preset.participants);
    applyPresetToGroup(authorGroup, preset.authors);
  }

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
