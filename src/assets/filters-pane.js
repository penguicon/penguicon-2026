(() => {
  const expandToggle = document.querySelector("[data-expand-toggle]");
  const expandTargets = Array.from(document.querySelectorAll("[data-expand-target]"));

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
        .map((part) => decodeURIComponent(part).trim().toLowerCase())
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
  const excludeTagContainer = document.querySelector("[data-filters-exclude-tags]");
  const participantContainer = document.querySelector("[data-filters-participants]");
  const authorContainer = document.querySelector("[data-filters-authors]");
  if (!tagContainer && !excludeTagContainer && !participantContainer && !authorContainer) return;

  const filtersHelpToggle = document.querySelector("[data-filters-help-toggle]");
  if (filtersHelpToggle instanceof HTMLButtonElement) {
    const helpPanelId = filtersHelpToggle.getAttribute("aria-controls");
    const helpPanel = helpPanelId ? document.getElementById(helpPanelId) : null;
    if (helpPanel instanceof HTMLElement) {
      const canHover = typeof window !== "undefined" && "matchMedia" in window
        ? window.matchMedia("(hover: hover) and (pointer: fine)")
        : null;
      let pinnedOpen = false;

      const clampHelpPanel = () => {
        if (helpPanel.hidden) return;
        if (typeof window === "undefined") return;
        const styles = window.getComputedStyle(helpPanel);
        if (styles.position !== "absolute") return;

        helpPanel.style.transform = "";
        const rect = helpPanel.getBoundingClientRect();
        const padding = 8;

        if (rect.left < padding) {
          helpPanel.style.transform = `translateX(${padding - rect.left}px)`;
          return;
        }

        const maxRight = window.innerWidth - padding;
        if (rect.right > maxRight) {
          helpPanel.style.transform = `translateX(${maxRight - rect.right}px)`;
        }
      };

      const setHelpOpen = (open) => {
        pinnedOpen = open;
        filtersHelpToggle.setAttribute("aria-expanded", open ? "true" : "false");
        helpPanel.hidden = !open;
        if (open) clampHelpPanel();
      };

      const showHelp = () => {
        if (pinnedOpen) return;
        helpPanel.hidden = false;
        clampHelpPanel();
      };

      const hideHelp = () => {
        if (pinnedOpen) return;
        helpPanel.hidden = true;
        helpPanel.style.transform = "";
      };

      setHelpOpen(false);

      filtersHelpToggle.addEventListener("click", () => {
        setHelpOpen(!pinnedOpen);
      });

      if (canHover && canHover.matches) {
        filtersHelpToggle.addEventListener("mouseenter", showHelp);
        filtersHelpToggle.addEventListener("mouseleave", hideHelp);
        filtersHelpToggle.addEventListener("focus", showHelp);
        filtersHelpToggle.addEventListener("blur", hideHelp);
      }

      document.addEventListener("keydown", (event) => {
        if (!(event instanceof KeyboardEvent)) return;
        if (event.key !== "Escape") return;
        if (!pinnedOpen) return;
        setHelpOpen(false);
        filtersHelpToggle.focus();
      });

      document.addEventListener("click", (event) => {
        if (!pinnedOpen) return;
        const target = event.target;
        if (!(target instanceof Element)) return;
        if (filtersHelpToggle.contains(target)) return;
        if (helpPanel.contains(target)) return;
        setHelpOpen(false);
      });

      window.addEventListener("resize", clampHelpPanel);
    }
  }

  const sectionToggles = Array.from(document.querySelectorAll("[data-filters-section-toggle]"));
  const wireSectionToggle = (toggle) => {
    if (!(toggle instanceof HTMLButtonElement)) return;

    const controls = toggle.getAttribute("aria-controls");
    if (!controls) return;
    const panel = document.getElementById(controls);
    if (!(panel instanceof HTMLElement)) return;

    const setSectionExpanded = (expanded) => {
      toggle.setAttribute("aria-expanded", expanded ? "true" : "false");
      panel.hidden = !expanded;
    };

    const expanded = toggle.getAttribute("aria-expanded") === "true";
    setSectionExpanded(expanded);

    toggle.addEventListener("click", () => {
      const expanded = toggle.getAttribute("aria-expanded") === "true";
      setSectionExpanded(!expanded);
    });
  };

  sectionToggles.forEach((toggle) => wireSectionToggle(toggle));

  const parseList = (value) => {
    const raw = String(value || "").trim();
    if (!raw) return [];

    if (raw.startsWith("[")) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed
            .map((item) => (item == null ? "" : String(item)).trim())
            .filter(Boolean);
        }
        if (typeof parsed === "string") {
          const trimmed = parsed.trim();
          return trimmed ? [trimmed] : [];
        }
      } catch {
        // Fall back to comma-separated parsing.
      }
    }

    return raw
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);
  };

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
      allowEmptyItemValues = false,
      allowNoneToMatchEmptyItemValues = false,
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
      if (activeValues.length === 0) {
        return allowNoneToMatchEmptyItemValues && values.length === 0;
      }
      if (values.length === 0) return allowEmptyItemValues;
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

  const excludeTagGroup = createToggleGroup({
    container: excludeTagContainer,
    itemDatasetKey: "tags",
    valueSelector: "[data-exclude-tag]",
    allSelector: '[data-exclude-tag-toggle="all"]',
    noneSelector: '[data-exclude-tag-toggle="none"]',
    valueDatasetKey: "excludeTag",
    valueSlugDatasetKey: "excludeTagSlug",
  });

  const participantGroup = createToggleGroup({
    container: participantContainer,
    itemDatasetKey: "participants",
    valueSelector: "[data-participant]",
    allSelector: '[data-participant-toggle="all"]',
    noneSelector: '[data-participant-toggle="none"]',
    valueDatasetKey: "participant",
    valueSlugDatasetKey: "participantSlug",
    allowNoneToMatchEmptyItemValues: true,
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
    const excludedTags = excludeTagGroup ? excludeTagGroup.getActiveValues() : [];
    items.forEach((item) => {
      const visible = groups.every((group) => {
        const activeValues = group.getActiveValues();
        return group.itemMatches(item, activeValues);
      });
      if (!visible) {
        item.hidden = true;
        return;
      }

      if (excludedTags.length > 0) {
        const tags = parseList(item.dataset.tags);
        const excluded = tags.some((tag) => excludedTags.includes(tag));
        if (excluded) {
          item.hidden = true;
          return;
        }
      }

      item.hidden = false;
    });

    if (tagGroup) tagGroup.syncAllNoneButtons();
    if (excludeTagGroup) excludeTagGroup.syncAllNoneButtons();
    if (participantGroup) participantGroup.syncAllNoneButtons();
    if (authorGroup) authorGroup.syncAllNoneButtons();
    syncGlobalButtons();
  };

  const preset = parseRoutePresets();
  const hasPreset = preset.tags.length > 0 || preset.participants.length > 0 || preset.authors.length > 0;
  if (hasPreset) {
    const applyPresetToGroup = (group, values) => {
      if (!group || !values.length) return;
      group.valueButtons.forEach((button) => {
        button.setAttribute("aria-pressed", "false");
      });
      group.valueButtons.forEach((button) => {
        const rawSlug = group.valueSlugDatasetKey ? button.dataset[group.valueSlugDatasetKey] : "";
        if (!rawSlug) return;
        const normalizedSlug = rawSlug.trim().toLowerCase();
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
  if (excludeTagGroup) excludeTagGroup.wireEvents(updateVisibility);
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
