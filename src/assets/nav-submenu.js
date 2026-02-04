(() => {
  const submenuContainers = Array.from(document.querySelectorAll("[data-nav-submenu]"));
  if (!submenuContainers.length) return;

  const getParts = (container) => {
    const toggle = container.querySelector("[data-nav-submenu-toggle]");
    const panel = container.querySelector("[data-nav-submenu-panel]");
    if (!(toggle instanceof HTMLElement) || !(panel instanceof HTMLElement)) {
      return null;
    }

    return { toggle, panel };
  };

  const setExpanded = (container, expanded) => {
    const parts = getParts(container);
    if (!parts) return;

    parts.toggle.setAttribute("aria-expanded", expanded ? "true" : "false");
    parts.panel.hidden = !expanded;
  };

  const closeAll = (exceptContainer = null) => {
    submenuContainers.forEach((container) => {
      if (exceptContainer && container === exceptContainer) return;
      setExpanded(container, false);
    });
  };

  submenuContainers.forEach((container) => {
    const parts = getParts(container);
    if (!parts) return;

    setExpanded(container, false);

    parts.toggle.addEventListener("click", () => {
      const expanded = parts.toggle.getAttribute("aria-expanded") === "true";
      closeAll(container);
      setExpanded(container, !expanded);
    });

    parts.toggle.addEventListener("keydown", (event) => {
      if (!(event instanceof KeyboardEvent)) return;
      if (event.key !== "Escape") return;
      setExpanded(container, false);
      parts.toggle.focus();
    });

    parts.panel.addEventListener("keydown", (event) => {
      if (!(event instanceof KeyboardEvent)) return;
      if (event.key !== "Escape") return;
      setExpanded(container, false);
      parts.toggle.focus();
    });

    parts.panel.addEventListener("click", (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (!target.closest("a")) return;
      setExpanded(container, false);
    });
  });

  document.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof Element)) return;

    const clickedInside = submenuContainers.some((container) => container.contains(target));
    if (clickedInside) return;

    closeAll();
  });

  document.addEventListener("keydown", (event) => {
    if (!(event instanceof KeyboardEvent)) return;
    if (event.key !== "Escape") return;
    closeAll();
  });
})();

