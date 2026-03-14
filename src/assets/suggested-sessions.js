(() => {
  const recordsScript = document.querySelector("[data-suggested-session-records]");
  const list = document.querySelector("[data-suggested-session-list]");
  const panel = document.querySelector("[data-suggested-session-panel]");
  const sortButton = document.querySelector("[data-suggested-session-sort]");
  const titleInput = document.querySelector("[data-suggested-session-title]");
  const descriptionInput = document.querySelector("[data-suggested-session-description]");
  const tagsInput = document.querySelector("[data-suggested-session-tags]");
  const notesInput = document.querySelector("[data-suggested-session-notes]");
  const nameInput = document.querySelector("[data-suggested-session-name]");
  const slugInput = document.querySelector("[data-suggested-session-slug]");
  const sourceInput = document.querySelector("[data-suggested-session-source]");
  const originalTitleInput = document.querySelector("[data-suggested-session-original-title]");
  const originalDescriptionInput = document.querySelector("[data-suggested-session-original-description]");

  if (
    !(recordsScript instanceof HTMLScriptElement)
    || !(list instanceof HTMLElement)
    || !(panel instanceof HTMLElement)
    || !(titleInput instanceof HTMLInputElement)
    || !(descriptionInput instanceof HTMLTextAreaElement)
    || !(tagsInput instanceof HTMLInputElement)
    || !(notesInput instanceof HTMLTextAreaElement)
    || !(nameInput instanceof HTMLInputElement)
    || !(slugInput instanceof HTMLInputElement)
    || !(sourceInput instanceof HTMLInputElement)
    || !(originalTitleInput instanceof HTMLInputElement)
    || !(originalDescriptionInput instanceof HTMLInputElement)
  ) {
    return;
  }

  let records = [];
  try {
    const parsed = JSON.parse(recordsScript.textContent || "[]");
    if (Array.isArray(parsed)) records = parsed;
  } catch {
    return;
  }

  if (!records.length) return;

  const buttons = Array.from(list.querySelectorAll("[data-suggested-session-select]"))
    .filter((button) => button instanceof HTMLButtonElement);
  if (!buttons.length) return;

  const sessionItems = Array.from(list.querySelectorAll("[data-suggested-session-item]"))
    .filter((item) => item instanceof HTMLElement);
  if (records.length !== sessionItems.length) return;

  const toStringValue = (value) => {
    if (value == null) return "";
    return value.toString().trim();
  };

  const asTagArray = (value) => {
    if (Array.isArray(value)) {
      return value
        .map((entry) => toStringValue(entry))
        .filter((entry) => entry.length > 0);
    }
    const single = toStringValue(value);
    return single ? [single] : [];
  };

  const slugify = (value) => {
    return toStringValue(value)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  };

  const getRandomInteger = (maxExclusive) => {
    if (!Number.isInteger(maxExclusive) || maxExclusive <= 0) return 0;
    if (typeof window !== "undefined" && window.crypto && typeof window.crypto.getRandomValues === "function") {
      const values = new Uint32Array(1);
      window.crypto.getRandomValues(values);
      return Math.floor((values[0] / 4294967296) * maxExclusive);
    }
    return Math.floor(Math.random() * maxExclusive);
  };

  const shuffleArray = (items) => {
    const next = items.slice();
    for (let index = next.length - 1; index > 0; index -= 1) {
      const swapIndex = getRandomInteger(index + 1);
      const current = next[index];
      next[index] = next[swapIndex];
      next[swapIndex] = current;
    }
    return next;
  };

  const normalizeSessionId = (value) => {
    return toStringValue(value).toLowerCase();
  };

  const getNumericDatasetValue = (item, key) => {
    const raw = item.dataset[key];
    const parsed = Number.parseInt(raw || "", 10);
    if (!Number.isFinite(parsed)) return 0;
    return parsed;
  };

  const recordBySessionId = new Map();
  const itemBySessionId = new Map();
  const buttonBySessionId = new Map();

  sessionItems.forEach((item, index) => {
    const fallbackSessionId = `suggested-session-${index}`;
    const sessionId = normalizeSessionId(item.dataset.sessionId) || fallbackSessionId;
    item.dataset.sessionId = sessionId;
    item.dataset.randomOrder = "0";
    item.dataset.wouldattendCount = "0";
    itemBySessionId.set(sessionId, item);

    const record = records[index];
    if (record && typeof record === "object") {
      recordBySessionId.set(sessionId, record);
    }

    const button = item.querySelector("[data-suggested-session-select]");
    if (button instanceof HTMLButtonElement) {
      button.dataset.sessionId = sessionId;
      buttonBySessionId.set(sessionId, button);
    }
  });

  if (!recordBySessionId.size || !buttonBySessionId.size) return;

  const shuffledItems = shuffleArray(sessionItems);
  shuffledItems.forEach((item, index) => {
    item.dataset.randomOrder = String(index);
  });

  let selectedSessionId = "";
  let sortMode = "random";

  const movePanelAfterSelectedItem = () => {
    if (!selectedSessionId) return;
    const selectedItem = itemBySessionId.get(selectedSessionId);
    if (!(selectedItem instanceof HTMLElement)) return;
    selectedItem.insertAdjacentElement("afterend", panel);
  };

  const applyCurrentOrder = () => {
    const orderedItems = sessionItems.slice().sort((leftItem, rightItem) => {
      if (sortMode === "wouldattend") {
        const countDifference = getNumericDatasetValue(rightItem, "wouldattendCount")
          - getNumericDatasetValue(leftItem, "wouldattendCount");
        if (countDifference !== 0) return countDifference;
      }
      return getNumericDatasetValue(leftItem, "randomOrder")
        - getNumericDatasetValue(rightItem, "randomOrder");
    });

    const fragment = document.createDocumentFragment();
    orderedItems.forEach((item) => {
      fragment.appendChild(item);
    });
    list.appendChild(fragment);
    movePanelAfterSelectedItem();
  };

  const setSelectedState = (sessionId) => {
    buttons.forEach((button) => {
      const buttonSessionId = normalizeSessionId(button.dataset.sessionId);
      button.setAttribute("aria-pressed", buttonSessionId === sessionId ? "true" : "false");
    });

    sessionItems.forEach((item) => {
      const itemSessionId = normalizeSessionId(item.dataset.sessionId);
      item.classList.toggle("is-selected", itemSessionId === sessionId);
    });
  };

  const selectSession = (sessionId) => {
    const normalizedSessionId = normalizeSessionId(sessionId);
    if (!normalizedSessionId) return;

    const record = recordBySessionId.get(normalizedSessionId);
    if (!record || typeof record !== "object") return;
    const selectedItem = itemBySessionId.get(normalizedSessionId);
    if (!(selectedItem instanceof HTMLElement)) return;

    const title = toStringValue(record.title);
    const description = toStringValue(record.description);
    const tags = asTagArray(record.tags);

    titleInput.value = title;
    descriptionInput.value = description;
    tagsInput.value = tags.join(", ");
    notesInput.value = "";
    slugInput.value = slugify(title);
    sourceInput.value = window.location.pathname || "/suggested-sessions/";
    originalTitleInput.value = title;
    originalDescriptionInput.value = description;
    selectedSessionId = normalizedSessionId;
    movePanelAfterSelectedItem();
    panel.hidden = false;
    setSelectedState(normalizedSessionId);

    if (!nameInput.value.trim()) {
      nameInput.focus();
    }
  };

  buttons.forEach((button) => {
    button.addEventListener("click", () => {
      const sessionId = normalizeSessionId(button.dataset.sessionId);
      selectSession(sessionId);
    });
  });

  if (sortButton instanceof HTMLButtonElement) {
    sortButton.addEventListener("click", () => {
      sortMode = "wouldattend";
      applyCurrentOrder();
    });
  }

  window.addEventListener("wouldattend:countchange", (event) => {
    if (!(event instanceof CustomEvent)) return;
    const sessionId = normalizeSessionId(event.detail?.sessionId);
    if (!sessionId) return;
    const item = itemBySessionId.get(sessionId);
    if (!(item instanceof HTMLElement)) return;

    const count = Number(event.detail?.count);
    const normalizedCount = Number.isFinite(count) ? Math.max(0, Math.floor(count)) : 0;
    item.dataset.wouldattendCount = String(normalizedCount);

    if (sortMode === "wouldattend") {
      applyCurrentOrder();
    }
  });

  applyCurrentOrder();
})();

(() => {
  const wouldAttendButtons = Array.from(document.querySelectorAll("[data-wouldattend-toggle]"))
    .filter((button) => button instanceof HTMLButtonElement);
  if (!wouldAttendButtons.length) return;

  const bootstrapEndpoint = "/.netlify/functions/wouldattend-bootstrap";
  const submitEndpoint = "/.netlify/functions/wouldattend-submit";
  const storageKey = "penguicon.wouldattend.v1";
  const defaultRefreshIntervalMinutes = 15;
  const wouldAttendCookieName = "wouldattend_id";
  const wouldAttendCookieMaxAgeSeconds = 60 * 60 * 24 * 365;

  const toStringValue = (value) => {
    if (value == null) return "";
    return value.toString().trim();
  };

  const normalizeSessionId = (value) => {
    const raw = toStringValue(value).toLowerCase();
    if (!raw) return "";
    const slug = raw
      .replace(/['"]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    if (!slug) return "";
    if (slug.length > 120) return "";
    return slug;
  };

  const parseStoredVotes = () => {
    if (typeof window === "undefined" || !window.localStorage) return {};
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
      const next = {};
      Object.keys(parsed).forEach((key) => {
        const sessionId = normalizeSessionId(key);
        if (!sessionId) return;
        next[sessionId] = parsed[key] === true;
      });
      return next;
    } catch {
      return {};
    }
  };

  const persistStoredVotes = (votes) => {
    if (typeof window === "undefined" || !window.localStorage) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(votes));
    } catch {
      // Ignore storage failures.
    }
  };

  const parseCookies = () => {
    const result = {};
    if (typeof document === "undefined") return result;
    const rawCookie = toStringValue(document.cookie);
    if (!rawCookie) return result;

    rawCookie.split(";").forEach((pair) => {
      const equalsIndex = pair.indexOf("=");
      if (equalsIndex <= 0) return;
      const rawName = pair.slice(0, equalsIndex).trim();
      const rawValue = pair.slice(equalsIndex + 1).trim();
      if (!rawName) return;
      try {
        result[rawName] = decodeURIComponent(rawValue);
      } catch {
        result[rawName] = rawValue;
      }
    });

    return result;
  };

  const isValidWouldAttendCookieValue = (value) => {
    return /^[a-f0-9]{32}$/i.test(toStringValue(value));
  };

  const hasWouldAttendCookie = () => {
    const cookies = parseCookies();
    const cookieValue = cookies[wouldAttendCookieName];
    return isValidWouldAttendCookieValue(cookieValue);
  };

  const generateVoterId = () => {
    if (typeof window === "undefined" || !window.crypto || typeof window.crypto.getRandomValues !== "function") {
      return "";
    }
    const bytes = new Uint8Array(16);
    window.crypto.getRandomValues(bytes);
    return Array.from(bytes)
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("");
  };

  const setWouldAttendCookie = () => {
    if (typeof document === "undefined") return false;
    const voterId = generateVoterId();
    if (!isValidWouldAttendCookieValue(voterId)) return false;
    const useSecure = typeof window !== "undefined"
      && window.location
      && window.location.protocol === "https:";
    const securePart = useSecure ? "; Secure" : "";
    document.cookie = `${wouldAttendCookieName}=${encodeURIComponent(voterId)}; Path=/; Max-Age=${wouldAttendCookieMaxAgeSeconds}; SameSite=Lax${securePart}`;
    return hasWouldAttendCookie();
  };

  const getSubmitAlert = () => {
    const existing = document.querySelector("[data-wouldattend-submit-alert]");
    if (existing instanceof HTMLElement) return existing;

    const alert = document.createElement("p");
    alert.className = "wouldattend-submit-alert";
    alert.setAttribute("data-wouldattend-submit-alert", "");
    alert.setAttribute("role", "status");
    alert.setAttribute("aria-live", "polite");
    alert.hidden = true;
    document.body.appendChild(alert);
    return alert;
  };

  const getCookieConsentToast = () => {
    const existing = document.querySelector("[data-wouldattend-cookie-toast]");
    if (existing instanceof HTMLElement) return existing;

    const toast = document.createElement("section");
    toast.className = "wouldattend-cookie-toast";
    toast.setAttribute("data-wouldattend-cookie-toast", "");
    toast.setAttribute("role", "alertdialog");
    toast.setAttribute("aria-modal", "true");
    toast.setAttribute("aria-label", "Wouldattend cookie consent");
    toast.hidden = true;

    const closeButton = document.createElement("button");
    closeButton.type = "button";
    closeButton.className = "wouldattend-cookie-toast__close";
    closeButton.setAttribute("data-wouldattend-cookie-close", "");
    closeButton.setAttribute("aria-label", "Close");
    closeButton.textContent = "x";

    const message = document.createElement("p");
    message.className = "wouldattend-cookie-toast__message";
    message.id = "wouldattend-cookie-toast-message";
    message.textContent = "Upvoting makes it necessary to set a cookie.";
    toast.setAttribute("aria-describedby", message.id);

    const actions = document.createElement("div");
    actions.className = "wouldattend-cookie-toast__actions";

    const acceptButton = document.createElement("button");
    acceptButton.type = "button";
    acceptButton.className = "button";
    acceptButton.setAttribute("data-wouldattend-cookie-accept", "");
    acceptButton.textContent = "Accept";

    const denyButton = document.createElement("button");
    denyButton.type = "button";
    denyButton.className = "button";
    denyButton.setAttribute("data-wouldattend-cookie-deny", "");
    denyButton.textContent = "Deny";

    actions.appendChild(acceptButton);
    actions.appendChild(denyButton);
    toast.appendChild(closeButton);
    toast.appendChild(message);
    toast.appendChild(actions);
    document.body.appendChild(toast);
    return toast;
  };

  const submitAlert = getSubmitAlert();
  let submitAlertTimerId = 0;
  let cookieConsentPromise = null;

  const showSubmitAlert = (message, isError) => {
    if (!(submitAlert instanceof HTMLElement)) return;
    submitAlert.textContent = message;
    submitAlert.setAttribute("aria-live", isError ? "assertive" : "polite");
    submitAlert.classList.toggle("is-error", isError);
    submitAlert.hidden = false;
    submitAlert.classList.add("is-visible");
    if (submitAlertTimerId) {
      window.clearTimeout(submitAlertTimerId);
    }
    submitAlertTimerId = window.setTimeout(() => {
      submitAlert.classList.remove("is-visible");
      submitAlert.hidden = true;
    }, 5000);
  };

  const requestCookieConsent = () => {
    if (hasWouldAttendCookie()) return Promise.resolve(true);
    if (cookieConsentPromise) return cookieConsentPromise;

    const toast = getCookieConsentToast();
    if (!(toast instanceof HTMLElement)) return Promise.resolve(false);
    const acceptButton = toast.querySelector("[data-wouldattend-cookie-accept]");
    const denyButton = toast.querySelector("[data-wouldattend-cookie-deny]");
    const closeButton = toast.querySelector("[data-wouldattend-cookie-close]");

    if (
      !(acceptButton instanceof HTMLButtonElement)
      || !(denyButton instanceof HTMLButtonElement)
      || !(closeButton instanceof HTMLButtonElement)
    ) {
      return Promise.resolve(false);
    }

    const previouslyFocusedElement = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;

    cookieConsentPromise = new Promise((resolve) => {
      let settled = false;
      const cleanup = () => {
        acceptButton.removeEventListener("click", handleAccept);
        denyButton.removeEventListener("click", handleReject);
        closeButton.removeEventListener("click", handleReject);
        document.removeEventListener("keydown", handleKeydown);
      };
      const hideToast = () => {
        toast.classList.remove("is-visible");
        toast.hidden = true;
      };
      const restoreFocus = () => {
        if (!(previouslyFocusedElement instanceof HTMLElement)) return;
        if (!previouslyFocusedElement.isConnected) return;
        previouslyFocusedElement.focus();
      };
      const settle = (accepted) => {
        if (settled) return;
        settled = true;
        cleanup();
        hideToast();
        restoreFocus();
        resolve(accepted);
      };
      const handleAccept = () => {
        settle(setWouldAttendCookie());
      };
      const handleReject = () => {
        settle(false);
      };
      const handleKeydown = (event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          settle(false);
          return;
        }
        if (event.key !== "Tab") return;

        const focusable = [closeButton, acceptButton, denyButton].filter((element) => !element.disabled);
        if (!focusable.length) return;

        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const activeElement = document.activeElement;

        if (event.shiftKey) {
          if (activeElement === first || !toast.contains(activeElement)) {
            event.preventDefault();
            last.focus();
          }
          return;
        }

        if (activeElement === last || !toast.contains(activeElement)) {
          event.preventDefault();
          first.focus();
        }
      };

      acceptButton.addEventListener("click", handleAccept);
      denyButton.addEventListener("click", handleReject);
      closeButton.addEventListener("click", handleReject);
      document.addEventListener("keydown", handleKeydown);

      toast.hidden = false;
      toast.classList.add("is-visible");
      acceptButton.focus();
    }).finally(() => {
      cookieConsentPromise = null;
    });

    return cookieConsentPromise;
  };

  const buttonBySessionId = new Map();
  const countBySessionId = new Map();
  wouldAttendButtons.forEach((button) => {
    const sessionId = normalizeSessionId(button.dataset.sessionId);
    if (!sessionId) return;
    button.dataset.sessionId = sessionId;
    buttonBySessionId.set(sessionId, button);
    const countElement = button.querySelector("[data-wouldattend-count]")
      || button.parentElement?.querySelector("[data-wouldattend-count]");
    if (countElement instanceof HTMLElement) {
      countBySessionId.set(sessionId, countElement);
    }
  });
  if (!buttonBySessionId.size) return;

  const setCount = (sessionId, nextValue) => {
    const parsed = Number(nextValue);
    const normalizedCount = Number.isFinite(parsed) ? Math.max(0, Math.floor(parsed)) : 0;
    const countElement = countBySessionId.get(sessionId);
    if (countElement instanceof HTMLElement) {
      countElement.textContent = String(normalizedCount);
    }
    window.dispatchEvent(new CustomEvent("wouldattend:countchange", {
      detail: {
        sessionId,
        count: normalizedCount,
      },
    }));
  };

  const setVotedState = (sessionId, voted) => {
    const button = buttonBySessionId.get(sessionId);
    if (!(button instanceof HTMLButtonElement)) return;
    button.setAttribute("aria-pressed", voted ? "true" : "false");
  };

  const votes = parseStoredVotes();
  buttonBySessionId.forEach((_button, sessionId) => {
    setVotedState(sessionId, votes[sessionId] === true);
  });

  const sessionIds = Array.from(buttonBySessionId.keys());
  const counts = {};
  let currentRefreshIntervalMinutes = defaultRefreshIntervalMinutes;

  const loadSnapshot = async () => {
    const query = new URLSearchParams({
      sessionIds: sessionIds.join(","),
    });

    try {
      const response = await fetch(`${bootstrapEndpoint}?${query.toString()}`, {
        method: "GET",
        headers: {
          Accept: "application/json",
        },
      });
      if (!response.ok) return;

      const payload = await response.json();
      const payloadRefreshIntervalMinutes = Number(payload?.refreshIntervalMinutes);
      if (Number.isFinite(payloadRefreshIntervalMinutes) && payloadRefreshIntervalMinutes > 0) {
        currentRefreshIntervalMinutes = Math.floor(payloadRefreshIntervalMinutes);
      }
      const payloadCounts = payload && typeof payload === "object" && payload.sessionCounts && typeof payload.sessionCounts === "object"
        ? payload.sessionCounts
        : null;
      if (payloadCounts) {
        sessionIds.forEach((sessionId) => {
          const count = Number(payloadCounts[sessionId]);
          const normalizedCount = Number.isFinite(count)
            ? Math.max(0, Math.floor(count))
            : 0;
          counts[sessionId] = normalizedCount;
          setCount(sessionId, normalizedCount);
        });
      }
    } catch {
      // Keep existing local state if bootstrap fails.
    }
  };

  const submitVote = async (sessionId, setVoted) => {
    const response = await fetch(submitEndpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({
        sessionId,
        setVoted,
      }),
    });

    if (!response.ok) {
      let details = "";
      try {
        details = (await response.text()).trim();
      } catch {
        details = "";
      }
      console.error("[wouldattend] submit failed", {
        status: response.status,
        details: details.slice(0, 500),
      });
      return { ok: false };
    }

    const payload = await response.json();
    if (!payload || typeof payload !== "object") return { ok: false };

    const voted = payload.voted === true;
    return { ok: true, voted };
  };

  buttonBySessionId.forEach((button, sessionId) => {
    let pending = false;
    button.addEventListener("click", async () => {
      if (pending) return;
      pending = true;
      const previouslyVoted = button.getAttribute("aria-pressed") === "true";
      const nextVoted = !previouslyVoted;

      if (nextVoted && !hasWouldAttendCookie()) {
        const consentAccepted = await requestCookieConsent();
        if (!consentAccepted) {
          pending = false;
          return;
        }
        if (!hasWouldAttendCookie()) {
          showSubmitAlert("Could not set cookie. Please allow cookies and try again.", true);
          pending = false;
          return;
        }
      }

      button.disabled = true;

      const currentCount = Number(counts[sessionId] || 0);
      const optimisticCount = nextVoted
        ? currentCount + 1
        : Math.max(0, currentCount - 1);

      try {
        setVotedState(sessionId, nextVoted);
        setCount(sessionId, optimisticCount);
        counts[sessionId] = optimisticCount;
        votes[sessionId] = nextVoted;
        persistStoredVotes(votes);

        const result = await submitVote(sessionId, nextVoted);
        if (!result.ok) {
          setVotedState(sessionId, previouslyVoted);
          setCount(sessionId, currentCount);
          counts[sessionId] = currentCount;
          votes[sessionId] = previouslyVoted;
          persistStoredVotes(votes);
          showSubmitAlert("Could not save your wouldattend. Please try again.", true);
        } else {
          setVotedState(sessionId, result.voted);
          votes[sessionId] = result.voted;
          persistStoredVotes(votes);
          const actionText = result.voted ? "Wouldattend saved." : "Wouldattend removed.";
          showSubmitAlert(`${actionText} Counts update about every ${currentRefreshIntervalMinutes} minutes.`, false);
        }
      } catch (error) {
        setVotedState(sessionId, previouslyVoted);
        setCount(sessionId, currentCount);
        counts[sessionId] = currentCount;
        votes[sessionId] = previouslyVoted;
        persistStoredVotes(votes);
        showSubmitAlert("Could not save your wouldattend. Please try again.", true);
        console.error("[wouldattend] submit threw", error);
      } finally {
        button.disabled = false;
        pending = false;
      }
    });
  });

  loadSnapshot();
})();
