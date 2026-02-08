(() => {
  /**
   * @typedef {"participants" | "schedule" | "vendors"} EditTarget
   */

  /**
   * @typedef {"create" | "update"} EditMode
   */

  /**
   * @typedef {{
   *   target: EditTarget;
   *   mode: EditMode;
   *   fields: string[];
   *   labelField: string;
   *   matchField: string;
   *   booleanFields: string[];
   *   arrayFields: string[];
   * }} TargetConfig
   */

  /** @type {Record<EditTarget, TargetConfig>} */
  const targetConfigs = {
    participants: {
      target: "participants",
      mode: "update",
      fields: ["name", "guestofhonor", "filename", "description", "website1", "website2"],
      labelField: "name",
      matchField: "filename",
      booleanFields: ["guestofhonor"],
      arrayFields: [],
    },
    schedule: {
      target: "schedule",
      mode: "update",
      fields: ["title", "datetime", "room", "AV", "programparticipants", "tags", "description", "published"],
      labelField: "title",
      matchField: "title",
      booleanFields: ["published"],
      arrayFields: ["programparticipants", "tags"],
    },
    vendors: {
      target: "vendors",
      mode: "update",
      fields: ["business_name", "contact_person", "category", "description"],
      labelField: "business_name",
      matchField: "business_name",
      booleanFields: [],
      arrayFields: [],
    },
  };

  /**
   * @param {unknown} value
   * @returns {string}
   */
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

  /**
   * @param {string} input
   * @returns {string}
   */
  const fnv1a64Hex = (input) => {
    const encoder = new TextEncoder();
    const data = encoder.encode(input);
    let hash = 0xcbf29ce484222325n;
    const prime = 0x100000001b3n;

    data.forEach((byte) => {
      hash ^= BigInt(byte);
      hash = (hash * prime) & 0xffffffffffffffffn;
    });

    return hash.toString(16).padStart(16, "0");
  };

  /**
   * @param {unknown} record
   * @param {TargetConfig} config
   * @returns {string}
   */
  const computeRecordKey = (record, config) => {
    /** @type {Record<string, unknown>} */
    const normalized = {};

    config.fields.forEach((field) => {
      const value = record && typeof record === "object" && field in record ? /** @type {Record<string, unknown>} */ (record)[field] : "";
      if (config.booleanFields.includes(field)) {
        normalized[field] = Boolean(value);
        return;
      }
      if (config.arrayFields.includes(field)) {
        const list = Array.isArray(value) ? value : value != null ? [value] : [];
        normalized[field] = list.map((item) => (item == null ? "" : String(item))).map((item) => item.trim()).filter((item) => item.length > 0);
        return;
      }
      normalized[field] = value == null ? "" : String(value);
    });

    return fnv1a64Hex(JSON.stringify(normalized));
  };

  /**
   * @param {unknown} record
   * @param {string} field
   * @returns {string}
   */
  const recordFieldAsString = (record, field) => {
    if (!record || typeof record !== "object") return "";
    if (!(field in record)) return "";
    const value = /** @type {Record<string, unknown>} */ (record)[field];
    return value == null ? "" : String(value);
  };

  /**
   * @param {unknown} record
   * @param {TargetConfig} config
   * @param {number} index
   * @returns {{ index: number; label: string; matchValue: string; expectedKey: string; hashKey: string; sortKey: string; searchText: string }}
   */
  const buildIndexOptionData = (record, config, index) => {
    const rawLabelValue = record && typeof record === "object" && config.labelField in record
      ? /** @type {Record<string, unknown>} */ (record)[config.labelField]
      : `Item ${index + 1}`;
    const baseLabel = rawLabelValue == null ? `Item ${index + 1}` : String(rawLabelValue);
    const matchValue = recordFieldAsString(record, config.matchField).trim();
    const expectedKey = computeRecordKey(record, config);

    let label = baseLabel.trim() || `Item ${index + 1}`;

    if (config.target === "participants") {
      const name = recordFieldAsString(record, "name").trim() || label;
      const filename = recordFieldAsString(record, "filename").trim() || matchValue;
      const guestofhonor = record && typeof record === "object" && "guestofhonor" in record
        ? Boolean(/** @type {Record<string, unknown>} */ (record)["guestofhonor"])
        : false;

      label = `${name}${guestofhonor ? " (GoH)" : ""}${filename ? ` — ${filename}` : ""}`;
    } else if (config.target === "schedule") {
      const datetime = recordFieldAsString(record, "datetime").trim();
      const room = recordFieldAsString(record, "room").trim();
      const published = record && typeof record === "object" && "published" in record
        ? Boolean(/** @type {Record<string, unknown>} */ (record)["published"])
        : false;

      /** @type {string[]} */
      const metaParts = [];
      metaParts.push(datetime ? datetime : "unscheduled");
      if (room) metaParts.push(room);
      metaParts.push(published ? "published" : "draft");

      label = `${label} — ${metaParts.join(" • ")}`;
    } else if (config.target === "vendors") {
      const category = recordFieldAsString(record, "category").trim();
      label = `${label}${category ? ` — ${category}` : ""}`;
    }

    const hashKey = slugifyValue(matchValue || baseLabel || `item-${index + 1}`);
    const sortKey = baseLabel.trim().toLowerCase();
    const searchText = `${label} ${matchValue}`.trim().toLowerCase();

    return {
      index,
      label,
      matchValue,
      expectedKey,
      hashKey,
      sortKey,
      searchText,
    };
  };

  /**
   * @param {string | null} value
   * @returns {number | null}
   */
  const parseOptionalIndex = (value) => {
    if (value == null) return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = Number.parseInt(trimmed, 10);
    return Number.isFinite(parsed) ? parsed : null;
  };

  /**
   * @param {HTMLElement | null} element
   * @returns {unknown}
   */
  const parseJsonElement = (element) => {
    if (!(element instanceof HTMLScriptElement)) return null;
    const raw = element.textContent;
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  };

  /**
   * @param {string} value
   * @returns {string[]}
   */
  const splitListText = (value) => {
    if (!value) return [];
    return value
      .split(/\r?\n|,/g)
      .map((item) => item.trim())
      .filter((item) => item.length > 0);
  };

  /**
   * @typedef {{
   *   field: string;
   *   textarea: HTMLTextAreaElement;
   *   setValues: (values: string[]) => void;
   * }} ListPicker
   */

  /**
   * @param {HTMLTextAreaElement} textarea
   * @param {string} field
   * @param {string[]} options
   * @returns {ListPicker}
   */
  const createListPicker = (textarea, field, options) => {
    const normalizeKey = (value) => value.trim().toLowerCase();

    /** @type {Map<string, string>} */
    const canonicalByKey = new Map();
    options
      .map((item) => (item == null ? "" : String(item)).trim())
      .filter((item) => item.length > 0)
      .sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }))
      .forEach((item) => {
        const key = normalizeKey(item);
        if (!key || canonicalByKey.has(key)) return;
        canonicalByKey.set(key, item);
      });

    /** @type {Map<string, string>} */
    let selectedByKey = new Map();

    const wrapper = document.createElement("div");
    wrapper.className = "edit-list-picker";
    wrapper.dataset.field = field;

    const chips = document.createElement("div");
    chips.className = "edit-list-picker__chips";
    wrapper.append(chips);

    const input = document.createElement("input");
    input.type = "text";
    input.autocomplete = "off";
    input.spellcheck = false;
    input.className = "edit-list-picker__input";
    input.id = textarea.id ? `${textarea.id}-picker` : `edit-list-picker-${field}-${Math.random().toString(16).slice(2)}`;
    input.placeholder = field === "tags"
      ? "Add a tag and press Enter"
      : field === "programparticipants"
        ? "Add a participant and press Enter"
        : "Add an item and press Enter";
    wrapper.append(input);

    const suggestions = document.createElement("div");
    suggestions.className = "edit-list-picker__suggestions";
    suggestions.hidden = true;
    wrapper.append(suggestions);

    const fieldWrapper = textarea.closest(".edit-field");
    const label = fieldWrapper ? fieldWrapper.querySelector("label") : null;
    if (label instanceof HTMLLabelElement) {
      label.htmlFor = input.id;
    } else {
      input.setAttribute("aria-label", field === "tags" ? "Add a tag" : field === "programparticipants" ? "Add a participant" : "Add an item");
    }

    textarea.hidden = true;
    textarea.setAttribute("aria-hidden", "true");
    textarea.parentNode?.insertBefore(wrapper, textarea);

    /**
     * @returns {string[]}
     */
    const selectedValues = () => Array.from(selectedByKey.values());

    const syncTextarea = () => {
      textarea.value = selectedValues().join("\n");
    };

    const renderChips = () => {
      while (chips.firstChild) chips.removeChild(chips.firstChild);

      selectedValues().forEach((value) => {
        const chip = document.createElement("span");
        chip.className = "edit-chip";
        chip.textContent = value;

        const button = document.createElement("button");
        button.type = "button";
        button.className = "edit-chip__remove";
        button.textContent = "×";
        button.setAttribute("aria-label", `Remove ${value}`);
        button.addEventListener("click", () => {
          const key = normalizeKey(value);
          if (selectedByKey.has(key)) {
            selectedByKey.delete(key);
            renderChips();
            syncTextarea();
            input.focus();
          }
        });

        chip.append(button);
        chips.append(chip);
      });
    };

    /**
     * @param {string[]} values
     * @returns {void}
     */
    const setValues = (values) => {
      /** @type {Map<string, string>} */
      const next = new Map();
      values.forEach((raw) => {
        const trimmed = raw == null ? "" : String(raw).trim();
        if (!trimmed) return;
        const key = normalizeKey(trimmed);
        if (!key || next.has(key)) return;
        const canonical = canonicalByKey.get(key) || trimmed;
        next.set(key, canonical);
      });

      selectedByKey = next;
      renderChips();
      syncTextarea();
    };

    const closeSuggestions = () => {
      suggestions.hidden = true;
      while (suggestions.firstChild) suggestions.removeChild(suggestions.firstChild);
      suggestions.dataset.activeIndex = "";
    };

    /**
     * @param {string} query
     * @returns {void}
     */
    const renderSuggestions = (query) => {
      const trimmed = query.trim().toLowerCase();
      closeSuggestions();
      if (!trimmed) return;

      const available = Array.from(canonicalByKey.values()).filter((value) => {
        const key = normalizeKey(value);
        return !selectedByKey.has(key) && value.toLowerCase().includes(trimmed);
      });

      const limited = available.slice(0, 8);
      if (limited.length === 0) return;

      suggestions.hidden = false;
      suggestions.dataset.activeIndex = "-1";

      limited.forEach((value, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "edit-list-picker__suggestion";
        button.textContent = value;
        button.dataset.value = value;
        button.dataset.index = String(index);
        button.addEventListener("click", () => {
          setValues([...selectedValues(), value]);
          input.value = "";
          closeSuggestions();
          input.focus();
        });
        suggestions.append(button);
      });
    };

    /**
     * @param {number} nextIndex
     * @returns {void}
     */
    const setActiveSuggestion = (nextIndex) => {
      const buttons = Array.from(suggestions.querySelectorAll("button")).filter((el) => el instanceof HTMLButtonElement);
      if (buttons.length === 0) return;

      const clamped = Math.max(0, Math.min(nextIndex, buttons.length - 1));
      suggestions.dataset.activeIndex = String(clamped);
      buttons.forEach((button, index) => {
        if (!(button instanceof HTMLButtonElement)) return;
        button.classList.toggle("is-active", index === clamped);
      });
    };

    /**
     * @param {string} raw
     * @returns {void}
     */
    const addFromRawText = (raw) => {
      const next = selectedValues().slice();
      splitListText(raw).forEach((value) => {
        const key = normalizeKey(value);
        const canonical = canonicalByKey.get(key) || value;
        if (!key || selectedByKey.has(key)) return;
        next.push(canonical);
      });
      setValues(next);
    };

    input.addEventListener("input", () => {
      renderSuggestions(input.value);
    });

    suggestions.addEventListener("mousedown", (event) => {
      event.preventDefault();
    });

    input.addEventListener("blur", () => {
      closeSuggestions();
    });

    input.addEventListener("paste", (event) => {
      const text = event.clipboardData?.getData("text") || "";
      if (!text) return;
      if (!/[\n,]/.test(text)) return;
      event.preventDefault();
      addFromRawText(text);
      input.value = "";
      closeSuggestions();
    });

    input.addEventListener("keydown", (event) => {
      if (event.key === "Tab") {
        closeSuggestions();
        return;
      }

      if (event.key === "Escape") {
        closeSuggestions();
        return;
      }

      if (event.key === "ArrowDown") {
        if (suggestions.hidden) {
          renderSuggestions(input.value);
        }
        if (!suggestions.hidden) {
          const currentIndex = Number.parseInt(suggestions.dataset.activeIndex || "-1", 10);
          setActiveSuggestion(currentIndex + 1);
          event.preventDefault();
        }
        return;
      }

      if (event.key === "ArrowUp" && !suggestions.hidden) {
        const currentIndex = Number.parseInt(suggestions.dataset.activeIndex || "-1", 10);
        setActiveSuggestion(currentIndex - 1);
        event.preventDefault();
        return;
      }

      if (event.key === "Backspace" && !input.value) {
        const current = selectedValues();
        if (current.length > 0) {
          const last = current[current.length - 1];
          const key = normalizeKey(last);
          if (selectedByKey.has(key)) {
            selectedByKey.delete(key);
            renderChips();
            syncTextarea();
            event.preventDefault();
          }
        }
        return;
      }

      if (event.key !== "Enter") return;
      event.preventDefault();

      if (!suggestions.hidden) {
        const currentIndex = Number.parseInt(suggestions.dataset.activeIndex || "-1", 10);
        const active = suggestions.querySelector(`button[data-index="${currentIndex}"]`);
        if (active instanceof HTMLButtonElement && active.dataset.value) {
          addFromRawText(active.dataset.value);
          input.value = "";
          closeSuggestions();
          return;
        }
      }

      if (!input.value.trim()) return;
      addFromRawText(input.value);
      input.value = "";
      closeSuggestions();
    });

    setValues(splitListText(textarea.value));

    return {
      field,
      textarea,
      setValues,
    };
  };

  /**
   * @param {HTMLFormElement} form
   * @param {string} field
   * @param {TargetConfig} config
   * @returns {unknown}
   */
  const readFieldValue = (form, field, config) => {
    const element = form.elements.namedItem(field);

    if (config.booleanFields.includes(field)) {
      return element instanceof HTMLInputElement ? Boolean(element.checked) : false;
    }

    if (config.arrayFields.includes(field)) {
      const text = element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement ? element.value : "";
      return text
        .split(/\r?\n|,/g)
        .map((item) => item.trim())
        .filter((item) => item.length > 0);
    }

    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) {
      return element.value;
    }

    return "";
  };

  /**
   * @param {HTMLFormElement} form
   * @param {string} field
   * @param {unknown} value
   * @param {TargetConfig} config
   * @returns {void}
   */
  const writeFieldValue = (form, field, value, config) => {
    const element = form.elements.namedItem(field);

    if (config.booleanFields.includes(field)) {
      if (element instanceof HTMLInputElement) element.checked = Boolean(value);
      return;
    }

    if (config.arrayFields.includes(field)) {
      const list = Array.isArray(value) ? value : value != null ? [value] : [];
      const joined = list.map((item) => (item == null ? "" : String(item))).filter((item) => item.length > 0).join("\n");
      if (element instanceof HTMLTextAreaElement || element instanceof HTMLInputElement) element.value = joined;
      return;
    }

    const stringValue = value == null ? "" : String(value);
    if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement || element instanceof HTMLSelectElement) {
      element.value = stringValue;
    }
  };

  /**
   * @param {HTMLFormElement} form
   * @param {TargetConfig} config
   * @returns {void}
   */
  const clearRecordFields = (form, config) => {
    config.fields.forEach((field) => writeFieldValue(form, field, "", config));
  };

  /**
   * @param {HTMLFormElement} form
   * @param {unknown[]} records
   * @param {TargetConfig} config
   * @returns {void}
   */
  const populateIndexOptions = (form, records, config) => {
    const indexSelect = form.elements.namedItem("index");
    if (!(indexSelect instanceof HTMLSelectElement)) return;

    while (indexSelect.options.length > 1) {
      indexSelect.remove(1);
    }

    const optionData = records.map((record, index) => buildIndexOptionData(record, config, index));

    optionData.sort((a, b) => {
      if (a.sortKey && b.sortKey) {
        const diff = a.sortKey.localeCompare(b.sortKey, undefined, { sensitivity: "base" });
        if (diff) return diff;
      } else if (a.sortKey) {
        return -1;
      } else if (b.sortKey) {
        return 1;
      }
      return a.index - b.index;
    });

    optionData.forEach((item) => {
      const option = document.createElement("option");
      option.value = String(item.index);
      option.textContent = item.label;
      option.dataset.matchValue = item.matchValue;
      option.dataset.expectedKey = item.expectedKey;
      option.dataset.hashKey = item.hashKey;
      option.dataset.searchText = item.searchText;
      indexSelect.append(option);
    });
  };

  /**
   * @param {HTMLElement} status
   * @param {"idle" | "working" | "success" | "error"} state
   * @param {string} message
   * @param {{ mergeRequestUrl?: string; commitUrl?: string; targetProject?: string; targetBranch?: string } | null} details
   * @returns {void}
   */
  const setStatus = (status, state, message, details) => {
    status.dataset.state = state;
    while (status.firstChild) status.removeChild(status.firstChild);

    const paragraph = document.createElement("p");
    paragraph.textContent = message;
    status.append(paragraph);

    if (details?.mergeRequestUrl || details?.commitUrl) {
      const link = document.createElement("a");
      link.href = details.mergeRequestUrl || details.commitUrl || "#";
      link.textContent = details.mergeRequestUrl ? "Open merge request" : "Open commit";
      link.rel = "noopener noreferrer";

      const wrapper = document.createElement("p");
      wrapper.append(link);
      status.append(wrapper);
    }

    if (details?.targetProject || details?.targetBranch) {
      const debug = document.createElement("p");
      debug.className = "edit-status__debug";
      const projectLabel = details.targetProject || "(unknown)";
      const branchLabel = details.targetBranch || "(unknown)";
      debug.textContent = `Target: ${projectLabel} / ${branchLabel}`;
      status.append(debug);
    }
  };

  /**
   * @param {HTMLFormElement} form
   * @param {unknown[]} records
   * @param {TargetConfig} config
   * @returns {void}
   */
  const wireForm = (form, records, config) => {
    populateIndexOptions(form, records, config);

    const modeSelect = form.elements.namedItem("mode");
    const indexSelect = form.elements.namedItem("index");
    const searchInput = form.querySelector("[data-edit-search]");
    const searchMeta = form.querySelector("[data-edit-search-meta]");
    const status = form.querySelector("[data-edit-status]");
    const submitButton = form.querySelector("button[type='submit']");
    const rememberToken = form.elements.namedItem("rememberToken");
    const tokenEl = form.elements.namedItem("editToken");

    if (!(modeSelect instanceof HTMLSelectElement)) return;
    if (!(indexSelect instanceof HTMLSelectElement)) return;
    if (searchMeta && !(searchMeta instanceof HTMLElement)) return;
    if (!(status instanceof HTMLElement)) return;
    if (!(submitButton instanceof HTMLButtonElement)) return;

    const editTokenInput = tokenEl instanceof HTMLInputElement ? tokenEl : null;
    const rememberTokenInput = rememberToken instanceof HTMLInputElement ? rememberToken : null;

    const storageKey = "penguiconEditToken";

    /**
     * @param {string} key
     * @returns {string | null}
     */
    const safeStorageGet = (key) => {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    };

    /**
     * @param {string} key
     * @param {string} value
     * @returns {boolean}
     */
    const safeStorageSet = (key, value) => {
      try {
        window.localStorage.setItem(key, value);
        return true;
      } catch {
        return false;
      }
    };

    /**
     * @param {string} key
     * @returns {void}
     */
    const safeStorageRemove = (key) => {
      try {
        window.localStorage.removeItem(key);
      } catch {
        return;
      }
    };

    if (editTokenInput && rememberTokenInput) {
      const storedToken = safeStorageGet(storageKey);
      if (storedToken && !editTokenInput.value) {
        editTokenInput.value = storedToken;
        rememberTokenInput.checked = true;
      }
    }

    /** @type {Map<string, string[]>} */
    const optionsByField = new Map();
    Array.from(form.querySelectorAll("script[data-edit-options]")).forEach((element) => {
      if (!(element instanceof HTMLScriptElement)) return;
      const field = element.getAttribute("data-edit-options");
      if (!field) return;
      const parsed = parseJsonElement(element);
      if (!Array.isArray(parsed)) return;
      const list = parsed
        .map((item) => (item == null ? "" : String(item)).trim())
        .filter((item) => item.length > 0);
      optionsByField.set(field, list);
    });

    /** @type {ListPicker[]} */
    const listPickers = [];
    Array.from(form.querySelectorAll("textarea[data-edit-list-picker]")).forEach((element) => {
      if (!(element instanceof HTMLTextAreaElement)) return;
      const field = element.getAttribute("data-edit-list-picker") || element.name;
      if (!field) return;
      const options = optionsByField.get(field) || [];
      listPickers.push(createListPicker(element, field, options));
    });

    const syncListPickers = () => {
      listPickers.forEach((picker) => {
        picker.setValues(splitListText(picker.textarea.value));
      });
    };

    let selectedMatchValue = "";
    let selectedExpectedKey = "";

    const updateHashFromSelection = () => {
      const selectedOption = indexSelect.selectedOptions.length ? indexSelect.selectedOptions[0] : null;
      const hashKey = selectedOption instanceof HTMLOptionElement ? selectedOption.dataset.hashKey || "" : "";
      const nextUrl = hashKey
        ? `${window.location.pathname}${window.location.search}#${hashKey}`
        : `${window.location.pathname}${window.location.search}`;
      if (window.history && typeof window.history.replaceState === "function") {
        window.history.replaceState(null, "", nextUrl);
        return;
      }
      window.location.hash = hashKey ? `#${hashKey}` : "";
    };

    const applyHashSelection = () => {
      const rawHash = window.location.hash;
      const hashKey = rawHash && rawHash.length > 1 ? rawHash.slice(1) : "";
      if (!hashKey) return;

      const option = Array.from(indexSelect.options).slice(1).find((option) => option.dataset.hashKey === hashKey);
      if (!option) return;

      indexSelect.value = option.value;
      modeSelect.value = "update";
    };

    const applyMode = (mode) => {
      const isUpdate = mode === "update";
      indexSelect.disabled = !isUpdate;
      if (searchInput instanceof HTMLInputElement) searchInput.disabled = !isUpdate;
      if (!isUpdate) {
        indexSelect.value = "";
        if (searchInput instanceof HTMLInputElement) searchInput.value = "";
        Array.from(indexSelect.options).slice(1).forEach((option) => {
          option.hidden = false;
        });
        if (searchMeta instanceof HTMLElement) searchMeta.textContent = "";
        clearRecordFields(form, config);
        selectedMatchValue = "";
        selectedExpectedKey = "";
        syncListPickers();
        updateHashFromSelection();
      }
    };

    const applySelectedIndex = () => {
      const selectedIndex = parseOptionalIndex(indexSelect.value);
      if (selectedIndex == null || selectedIndex < 0 || selectedIndex >= records.length) {
        clearRecordFields(form, config);
        selectedMatchValue = "";
        selectedExpectedKey = "";
        syncListPickers();
        return;
      }

      const record = records[selectedIndex];
      if (!record || typeof record !== "object") {
        clearRecordFields(form, config);
        selectedMatchValue = "";
        selectedExpectedKey = "";
        syncListPickers();
        return;
      }

      config.fields.forEach((field) => {
        const value = field in record ? /** @type {Record<string, unknown>} */ (record)[field] : "";
        writeFieldValue(form, field, value, config);
      });

      selectedMatchValue = config.matchField in record ? String(/** @type {Record<string, unknown>} */ (record)[config.matchField] ?? "") : "";
      selectedExpectedKey = computeRecordKey(record, config);
      syncListPickers();
    };

    const endpoint = form.getAttribute("data-edit-endpoint") || "/.netlify/functions/edit-yaml";

    applyHashSelection();
    applyMode(modeSelect.value === "create" ? "create" : "update");
    applySelectedIndex();
    setStatus(status, "idle", "Ready.", null);

    modeSelect.addEventListener("change", () => {
      const mode = modeSelect.value === "create" ? "create" : "update";
      applyMode(mode);
    });

    indexSelect.addEventListener("change", () => {
      if (indexSelect.value) modeSelect.value = "update";
      applyMode("update");
      applySelectedIndex();
      updateHashFromSelection();
    });

    if (searchInput instanceof HTMLInputElement) {
      searchInput.addEventListener("input", () => {
        const query = searchInput.value.trim().toLowerCase();
        let visibleCount = 0;
        const totalCount = Math.max(0, indexSelect.options.length - 1);

        Array.from(indexSelect.options).slice(1).forEach((option) => {
          const text = (option.dataset.searchText || option.textContent || "").toLowerCase();
          const isVisible = !query || text.includes(query);
          option.hidden = !isVisible;
          if (isVisible) visibleCount += 1;
        });

        if (searchMeta instanceof HTMLElement) {
          searchMeta.textContent = query ? `Matches: ${visibleCount} of ${totalCount}` : "";
        }

        const selectedOption = indexSelect.selectedOptions.length ? indexSelect.selectedOptions[0] : null;
        if (selectedOption && selectedOption.hidden) {
          indexSelect.value = "";
          clearRecordFields(form, config);
          selectedMatchValue = "";
          selectedExpectedKey = "";
          syncListPickers();
          updateHashFromSelection();
        }
      });
    }

    if (config.target === "participants") {
      const nameInput = form.elements.namedItem("name");
      const filenameInput = form.elements.namedItem("filename");

      if (nameInput instanceof HTMLInputElement && filenameInput instanceof HTMLInputElement) {
        let filenameEdited = false;

        filenameInput.addEventListener("input", () => {
          filenameEdited = true;
        });

        modeSelect.addEventListener("change", () => {
          if (modeSelect.value === "create") filenameEdited = false;
        });

        nameInput.addEventListener("input", () => {
          if (modeSelect.value !== "create") return;
          if (filenameEdited && filenameInput.value.trim()) return;
          filenameInput.value = slugifyValue(nameInput.value);
        });
      }
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();

      const mode = modeSelect.value === "create" ? "create" : "update";
      const index = mode === "update" ? parseOptionalIndex(indexSelect.value) : null;

      if (mode === "update" && index == null) {
        setStatus(status, "error", "Select an item to update.", null);
        return;
      }

      /** @type {Record<string, unknown>} */
      const record = {};
      config.fields.forEach((field) => {
        record[field] = readFieldValue(form, field, config);
      });

      const editToken = editTokenInput ? editTokenInput.value : "";
      if (rememberTokenInput) {
        if (rememberTokenInput.checked && editToken) {
          safeStorageSet(storageKey, editToken);
        } else {
          safeStorageRemove(storageKey);
        }
      }

      const summaryEl = form.elements.namedItem("summary");
      const summary = summaryEl instanceof HTMLInputElement ? summaryEl.value : "";

      submitButton.disabled = true;
      setStatus(status, "working", "Submitting…", null);

      try {
        const match = mode === "update"
          ? {
            field: config.matchField,
            value: selectedMatchValue,
          }
          : null;
        const response = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            target: config.target,
            mode,
            index,
            record,
            match,
            expectedKey: mode === "update" ? selectedExpectedKey : "",
            editToken,
            summary,
          }),
        });

        const contentType = response.headers.get("content-type") || "";
        const body = contentType.includes("application/json") ? await response.json() : await response.text();

        if (!response.ok) {
          const message =
            body && typeof body === "object" && "error" in body ? String(body.error) : typeof body === "string" ? body : "Request failed.";
          setStatus(status, "error", message, null);
          return;
        }

        if (body && typeof body === "object" && ("mergeRequestUrl" in body || "commitUrl" in body)) {
          const bodyRecord = /** @type {Record<string, unknown>} */ (body);
          const hasMergeRequestField = "mergeRequestUrl" in bodyRecord;
          const hasCommitField = "commitUrl" in bodyRecord;
          const mergeRequestUrl = typeof bodyRecord.mergeRequestUrl === "string" ? bodyRecord.mergeRequestUrl.trim() : "";
          const commitUrl = typeof bodyRecord.commitUrl === "string" ? bodyRecord.commitUrl.trim() : "";
          const targetProject = typeof bodyRecord.targetProject === "string" ? bodyRecord.targetProject.trim() : "";
          const targetBranch = typeof bodyRecord.targetBranch === "string"
            ? bodyRecord.targetBranch.trim()
            : typeof bodyRecord.branch === "string"
              ? bodyRecord.branch.trim()
              : "";
          const isDirectCommit = hasCommitField && !hasMergeRequestField;
          const successMessage = mergeRequestUrl
            ? "Merge request created. The site will update after it is merged."
            : isDirectCommit || commitUrl
              ? "Commit created. It can take a minute for the site to rebuild."
              : "Update submitted. It can take a minute for the site to rebuild.";

          if (isDirectCommit) {
            if (mode === "create") {
              records.push(record);
              modeSelect.value = "update";
              applyMode("update");
            } else if (index != null && index >= 0 && index < records.length) {
              const existing = records[index];
              records[index] = existing && typeof existing === "object" && !Array.isArray(existing)
                ? { ...existing, ...record }
                : record;
            }

            populateIndexOptions(form, records, config);
            if (searchInput instanceof HTMLInputElement) {
              searchInput.value = "";
              searchInput.dispatchEvent(new Event("input"));
            }

            const nextIndex = mode === "create" ? records.length - 1 : index;
            if (nextIndex != null) {
              indexSelect.value = String(nextIndex);
              applySelectedIndex();
              updateHashFromSelection();
            }
          }

          setStatus(status, "success", successMessage, {
            mergeRequestUrl: mergeRequestUrl || undefined,
            commitUrl: commitUrl || undefined,
            targetProject: targetProject || undefined,
            targetBranch: targetBranch || undefined,
          });
          return;
        }

        setStatus(status, "success", "Update submitted. It can take a minute for the site to rebuild.", null);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unexpected error.";
        setStatus(status, "error", message, null);
      } finally {
        submitButton.disabled = false;
      }
    });
  };

  /**
   * @typedef {{
   *   path: string;
   *   label: string;
   *   body: string;
   * }} EditablePage
   */

  /**
   * @param {string} text
   * @returns {string}
   */
  const normalizeHashText = (text) => {
    return text.replace(/\r\n/g, "\n");
  };

  /**
   * @param {string} text
   * @returns {string}
   */
  const computeTextKey = (text) => {
    return fnv1a64Hex(normalizeHashText(text));
  };

  /**
   * @param {unknown} raw
   * @returns {EditablePage[]}
   */
  const normalizeEditablePages = (raw) => {
    if (!Array.isArray(raw)) return [];

    return raw
      .map((item) => {
        if (!item || typeof item !== "object" || Array.isArray(item)) return null;
        const record = /** @type {Record<string, unknown>} */ (item);
        const pagePath = "path" in record ? String(record.path || "") : "";
        const label = "label" in record ? String(record.label || "") : "";
        const body = "body" in record ? String(record.body || "") : "";
        if (!pagePath.trim() || !label.trim()) return null;
        return {
          path: pagePath,
          label,
          body,
        };
      })
      .filter((item) => Boolean(item));
  };

  /**
   * @param {HTMLFormElement} form
   * @param {EditablePage[]} pages
   * @returns {void}
   */
  const wirePageForm = (form, pages) => {
    const indexSelect = form.elements.namedItem("index");
    const bodyEl = form.elements.namedItem("body");
    const searchInput = form.querySelector("[data-edit-search]");
    const searchMeta = form.querySelector("[data-edit-search-meta]");
    const pathMeta = form.querySelector("[data-edit-page-path]");
    const status = form.querySelector("[data-edit-status]");
    const submitButton = form.querySelector("button[type='submit']");
    const rememberToken = form.elements.namedItem("rememberToken");
    const tokenEl = form.elements.namedItem("editToken");

    if (!(indexSelect instanceof HTMLSelectElement)) return;
    if (!(bodyEl instanceof HTMLTextAreaElement)) return;
    if (searchMeta && !(searchMeta instanceof HTMLElement)) return;
    if (pathMeta && !(pathMeta instanceof HTMLElement)) return;
    if (!(status instanceof HTMLElement)) return;
    if (!(submitButton instanceof HTMLButtonElement)) return;

    const editTokenInput = tokenEl instanceof HTMLInputElement ? tokenEl : null;
    const rememberTokenInput = rememberToken instanceof HTMLInputElement ? rememberToken : null;

    const storageKey = "penguiconEditToken";

    /**
     * @param {string} key
     * @returns {string | null}
     */
    const safeStorageGet = (key) => {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    };

    /**
     * @param {string} key
     * @param {string} value
     * @returns {boolean}
     */
    const safeStorageSet = (key, value) => {
      try {
        window.localStorage.setItem(key, value);
        return true;
      } catch {
        return false;
      }
    };

    /**
     * @param {string} key
     * @returns {void}
     */
    const safeStorageRemove = (key) => {
      try {
        window.localStorage.removeItem(key);
      } catch {
        return;
      }
    };

    if (editTokenInput && rememberTokenInput) {
      const storedToken = safeStorageGet(storageKey);
      if (storedToken && !editTokenInput.value) {
        editTokenInput.value = storedToken;
        rememberTokenInput.checked = true;
      }
    }

    while (indexSelect.options.length > 1) {
      indexSelect.remove(1);
    }

    const optionData = pages
      .map((page, index) => ({
        index,
        label: page.label || page.path,
        path: page.path,
        hashKey: slugifyValue(page.path),
        searchText: `${page.label} ${page.path}`.toLowerCase(),
      }))
      .sort((a, b) => a.label.localeCompare(b.label, undefined, { sensitivity: "base" }));

    optionData.forEach((item) => {
      const option = document.createElement("option");
      option.value = String(item.index);
      option.textContent = item.label;
      option.dataset.hashKey = item.hashKey;
      option.dataset.searchText = item.searchText;
      indexSelect.append(option);
    });

    let selectedPageIndex = -1;
    let selectedPath = "";
    let selectedExpectedKey = "";

    const updateHashFromSelection = () => {
      const selectedOption = indexSelect.selectedOptions.length ? indexSelect.selectedOptions[0] : null;
      const hashKey = selectedOption instanceof HTMLOptionElement ? selectedOption.dataset.hashKey || "" : "";
      const nextUrl = hashKey
        ? `${window.location.pathname}${window.location.search}#${hashKey}`
        : `${window.location.pathname}${window.location.search}`;
      if (window.history && typeof window.history.replaceState === "function") {
        window.history.replaceState(null, "", nextUrl);
        return;
      }
      window.location.hash = hashKey ? `#${hashKey}` : "";
    };

    const applyHashSelection = () => {
      const rawHash = window.location.hash;
      const hashKey = rawHash && rawHash.length > 1 ? rawHash.slice(1) : "";
      if (!hashKey) return;

      const option = Array.from(indexSelect.options).slice(1).find((option) => option.dataset.hashKey === hashKey);
      if (!option) return;

      indexSelect.value = option.value;
    };

    const clearSelection = () => {
      selectedPageIndex = -1;
      selectedPath = "";
      selectedExpectedKey = "";
      if (pathMeta instanceof HTMLElement) pathMeta.textContent = "";
      bodyEl.value = "";
      updateHashFromSelection();
    };

    const applySelectedPage = () => {
      const selectedIndex = parseOptionalIndex(indexSelect.value);
      if (selectedIndex == null || selectedIndex < 0 || selectedIndex >= pages.length) {
        clearSelection();
        return;
      }

      const page = pages[selectedIndex];
      selectedPageIndex = selectedIndex;
      selectedPath = page.path;
      selectedExpectedKey = computeTextKey(page.body);
      if (pathMeta instanceof HTMLElement) pathMeta.textContent = page.path;
      bodyEl.value = page.body;
    };

    const endpoint = form.getAttribute("data-edit-endpoint") || "/.netlify/functions/edit-markdown";

    applyHashSelection();
    applySelectedPage();
    setStatus(status, "idle", "Ready.", null);

    indexSelect.addEventListener("change", () => {
      applySelectedPage();
      updateHashFromSelection();
    });

    if (searchInput instanceof HTMLInputElement) {
      searchInput.addEventListener("input", () => {
        const query = searchInput.value.trim().toLowerCase();
        let visibleCount = 0;
        const totalCount = Math.max(0, indexSelect.options.length - 1);

        Array.from(indexSelect.options).slice(1).forEach((option) => {
          const text = (option.dataset.searchText || option.textContent || "").toLowerCase();
          const isVisible = !query || text.includes(query);
          option.hidden = !isVisible;
          if (isVisible) visibleCount += 1;
        });

        if (searchMeta instanceof HTMLElement) {
          searchMeta.textContent = query ? `Matches: ${visibleCount} of ${totalCount}` : "";
        }

        const selectedOption = indexSelect.selectedOptions.length ? indexSelect.selectedOptions[0] : null;
        if (selectedOption && selectedOption.hidden) {
          indexSelect.value = "";
          clearSelection();
        }
      });
    }

    form.addEventListener("submit", async (event) => {
      event.preventDefault();

      if (selectedPageIndex < 0 || !selectedPath) {
        setStatus(status, "error", "Select a page to update.", null);
        return;
      }

      const editToken = editTokenInput ? editTokenInput.value : "";
      if (rememberTokenInput) {
        if (rememberTokenInput.checked && editToken) {
          safeStorageSet(storageKey, editToken);
        } else {
          safeStorageRemove(storageKey);
        }
      }

      const summaryEl = form.elements.namedItem("summary");
      const summary = summaryEl instanceof HTMLInputElement ? summaryEl.value : "";

      submitButton.disabled = true;
      setStatus(status, "working", "Submitting…", null);

      try {
        const response = await fetch(endpoint, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            path: selectedPath,
            body: bodyEl.value,
            expectedKey: selectedExpectedKey,
            editToken,
            summary,
          }),
        });

        const contentType = response.headers.get("content-type") || "";
        const body = contentType.includes("application/json") ? await response.json() : await response.text();

        if (!response.ok) {
          const message =
            body && typeof body === "object" && "error" in body ? String(body.error) : typeof body === "string" ? body : "Request failed.";
          setStatus(status, "error", message, null);
          return;
        }

        if (body && typeof body === "object" && ("mergeRequestUrl" in body || "commitUrl" in body)) {
          const bodyRecord = /** @type {Record<string, unknown>} */ (body);
          const hasMergeRequestField = "mergeRequestUrl" in bodyRecord;
          const hasCommitField = "commitUrl" in bodyRecord;
          const mergeRequestUrl = typeof bodyRecord.mergeRequestUrl === "string" ? bodyRecord.mergeRequestUrl.trim() : "";
          const commitUrl = typeof bodyRecord.commitUrl === "string" ? bodyRecord.commitUrl.trim() : "";
          const targetProject = typeof bodyRecord.targetProject === "string" ? bodyRecord.targetProject.trim() : "";
          const targetBranch = typeof bodyRecord.targetBranch === "string"
            ? bodyRecord.targetBranch.trim()
            : typeof bodyRecord.branch === "string"
              ? bodyRecord.branch.trim()
              : "";
          const isDirectCommit = hasCommitField && !hasMergeRequestField;
          const successMessage = mergeRequestUrl
            ? "Merge request created. The site will update after it is merged."
            : isDirectCommit || commitUrl
              ? "Commit created. It can take a minute for the site to rebuild."
              : "Update submitted. It can take a minute for the site to rebuild.";

          if (isDirectCommit && selectedPageIndex >= 0 && selectedPageIndex < pages.length) {
            pages[selectedPageIndex].body = bodyEl.value;
            selectedExpectedKey = computeTextKey(pages[selectedPageIndex].body);
          }

          setStatus(status, "success", successMessage, {
            mergeRequestUrl: mergeRequestUrl || undefined,
            commitUrl: commitUrl || undefined,
            targetProject: targetProject || undefined,
            targetBranch: targetBranch || undefined,
          });
          return;
        }

        setStatus(status, "success", "Update submitted. It can take a minute for the site to rebuild.", null);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Unexpected error.";
        setStatus(status, "error", message, null);
      } finally {
        submitButton.disabled = false;
      }
    });
  };

  document.addEventListener("DOMContentLoaded", () => {
    const forms = Array.from(document.querySelectorAll("form[data-edit-form]")).filter((form) => form instanceof HTMLFormElement);

    forms.forEach((form) => {
      const target = form.getAttribute("data-edit-target");
      if (!target || !(target in targetConfigs)) return;

      const config = /** @type {TargetConfig} */ (targetConfigs[/** @type {EditTarget} */ (target)]);
      const recordsElement = form.querySelector("script[data-edit-records]");
      const records = parseJsonElement(recordsElement);
      const recordList = Array.isArray(records) ? records : [];

      wireForm(/** @type {HTMLFormElement} */ (form), recordList, config);
    });

    const pageForms = Array.from(document.querySelectorAll("form[data-edit-page-form]")).filter((form) => form instanceof HTMLFormElement);

    pageForms.forEach((form) => {
      const pagesElement = form.querySelector("script[data-edit-pages]");
      const pages = normalizeEditablePages(parseJsonElement(pagesElement));
      wirePageForm(/** @type {HTMLFormElement} */ (form), pages);
    });
  });
})();
