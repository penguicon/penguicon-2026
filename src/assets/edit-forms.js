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
      fields: ["title", "datetime", "room", "programparticipants", "tags", "description", "published"],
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
   * @param {{ mergeRequestUrl?: string; commitUrl?: string } | null} details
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
      link.rel = "noreferrer";

      const wrapper = document.createElement("p");
      wrapper.append(link);
      status.append(wrapper);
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

    if (editTokenInput && rememberTokenInput) {
      const storedToken = window.localStorage.getItem("penguiconEditToken");
      if (storedToken && !editTokenInput.value) {
        editTokenInput.value = storedToken;
        rememberTokenInput.checked = true;
      }
    }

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
        updateHashFromSelection();
      }
    };

    const applySelectedIndex = () => {
      const selectedIndex = parseOptionalIndex(indexSelect.value);
      if (selectedIndex == null || selectedIndex < 0 || selectedIndex >= records.length) {
        clearRecordFields(form, config);
        selectedMatchValue = "";
        selectedExpectedKey = "";
        return;
      }

      const record = records[selectedIndex];
      if (!record || typeof record !== "object") {
        clearRecordFields(form, config);
        selectedMatchValue = "";
        selectedExpectedKey = "";
        return;
      }

      config.fields.forEach((field) => {
        const value = field in record ? /** @type {Record<string, unknown>} */ (record)[field] : "";
        writeFieldValue(form, field, value, config);
      });

      selectedMatchValue = config.matchField in record ? String(/** @type {Record<string, unknown>} */ (record)[config.matchField] ?? "") : "";
      selectedExpectedKey = computeRecordKey(record, config);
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
          window.localStorage.setItem("penguiconEditToken", editToken);
        } else {
          window.localStorage.removeItem("penguiconEditToken");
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
          const hasMergeRequestUrl = "mergeRequestUrl" in bodyRecord;
          const hasCommitUrl = "commitUrl" in bodyRecord;
          const mergeRequestUrl = hasMergeRequestUrl && typeof bodyRecord.mergeRequestUrl === "string" ? bodyRecord.mergeRequestUrl : "";
          const commitUrl = hasCommitUrl && typeof bodyRecord.commitUrl === "string" ? bodyRecord.commitUrl : "";
          const isDirectCommit = hasCommitUrl && !hasMergeRequestUrl;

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

          setStatus(status, "success", hasMergeRequestUrl ? "Merge request created. The site will update after it is merged." : "Commit created. It can take a minute for the site to rebuild.", {
            mergeRequestUrl: mergeRequestUrl || undefined,
            commitUrl: commitUrl || undefined,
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
  });
})();
