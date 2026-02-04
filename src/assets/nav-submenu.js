(() => {
  const submenuContainers = Array.from(document.querySelectorAll("[data-nav-submenu]"));
  if (!submenuContainers.length) return;

  const submenuBar = document.querySelector("[data-nav-submenu-bar]");
  const submenuBarList = document.querySelector("[data-nav-submenu-bar-list]");
  const mobileMedia = typeof window !== "undefined" && "matchMedia" in window
    ? window.matchMedia("(max-width: 700px)")
    : null;

  const getParts = (container) => {
    const toggle = container.querySelector("[data-nav-submenu-toggle]");
    const panel = container.querySelector("[data-nav-submenu-panel]");
    if (!(toggle instanceof HTMLElement) || !(panel instanceof HTMLElement)) {
      return null;
    }

    return { toggle, panel };
  };

  const isMobile = () => {
    if (!mobileMedia) return false;
    return mobileMedia.matches;
  };

  const clearBar = () => {
    if (!(submenuBar instanceof HTMLElement) || !(submenuBarList instanceof HTMLElement)) return;
    submenuBar.hidden = true;
    submenuBarList.innerHTML = "";
  };

  const syncBarFromPanel = (panel) => {
    if (!(submenuBar instanceof HTMLElement) || !(submenuBarList instanceof HTMLElement)) return;
    submenuBarList.innerHTML = "";

    const links = Array.from(panel.querySelectorAll("a"));
    links.forEach((link) => {
      if (!(link instanceof HTMLAnchorElement)) return;
      const listItem = document.createElement("li");
      const cloned = link.cloneNode(true);
      if (!(cloned instanceof HTMLAnchorElement)) return;
      listItem.appendChild(cloned);
      submenuBarList.appendChild(listItem);
    });

    submenuBar.hidden = submenuBarList.children.length === 0;
  };

  const setExpanded = (container, expanded) => {
    const parts = getParts(container);
    if (!parts) return;

    parts.toggle.setAttribute("aria-expanded", expanded ? "true" : "false");
    if (!isMobile()) {
      parts.panel.hidden = !expanded;
    } else {
      parts.panel.hidden = true;
      if (expanded) {
        syncBarFromPanel(parts.panel);
      }
    }
  };

  const closeAll = (exceptContainer = null) => {
    submenuContainers.forEach((container) => {
      if (exceptContainer && container === exceptContainer) return;
      setExpanded(container, false);
    });
    if (!exceptContainer) {
      clearBar();
    }
  };

  submenuContainers.forEach((container) => {
    const parts = getParts(container);
    if (!parts) return;

    setExpanded(container, false);

    parts.toggle.addEventListener("click", () => {
      const expanded = parts.toggle.getAttribute("aria-expanded") === "true";
      closeAll(container);
      if (!expanded) {
        setExpanded(container, true);
        return;
      }

      setExpanded(container, false);
      if (isMobile()) {
        clearBar();
      }
    });

    parts.toggle.addEventListener("keydown", (event) => {
      if (!(event instanceof KeyboardEvent)) return;
      if (event.key !== "Escape") return;
      setExpanded(container, false);
      if (isMobile()) {
        clearBar();
      }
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

  if (mobileMedia) {
    mobileMedia.addEventListener("change", () => {
      closeAll();
      submenuContainers.forEach((container) => {
        const parts = getParts(container);
        if (!parts) return;
        parts.toggle.setAttribute("aria-expanded", "false");
        parts.panel.hidden = true;
      });
    });
  }

  if (submenuBarList instanceof HTMLElement) {
    submenuBarList.addEventListener("click", (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      if (!target.closest("a")) return;
      closeAll();
    });
  }
})();
