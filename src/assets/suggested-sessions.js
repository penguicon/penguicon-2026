(() => {
  const recordsScript = document.querySelector("[data-suggested-session-records]");
  const panel = document.querySelector("[data-suggested-session-panel]");
  const form = document.querySelector("[data-suggested-session-form]");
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
    || !(panel instanceof HTMLElement)
    || !(form instanceof HTMLFormElement)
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

  const buttons = Array.from(document.querySelectorAll("[data-suggested-session-select]"))
    .filter((button) => button instanceof HTMLButtonElement);
  if (!buttons.length) return;

  const sessionItems = Array.from(document.querySelectorAll("[data-suggested-session-item]"))
    .filter((item) => item instanceof HTMLElement);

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

  const setSelectedState = (index) => {
    buttons.forEach((button) => {
      const buttonIndex = Number.parseInt(button.dataset.suggestedSessionIndex || "", 10);
      const selected = buttonIndex === index;
      button.setAttribute("aria-pressed", selected ? "true" : "false");
    });

    sessionItems.forEach((item) => {
      const itemIndex = Number.parseInt(item.dataset.suggestedSessionIndex || "", 10);
      item.classList.toggle("is-selected", itemIndex === index);
    });
  };

  const selectSession = (index) => {
    if (!Number.isInteger(index)) return;
    if (index < 0 || index >= records.length) return;

    const record = records[index];
    if (!record || typeof record !== "object") return;
    const selectedItem = sessionItems.find((item) => {
      const itemIndex = Number.parseInt(item.dataset.suggestedSessionIndex || "", 10);
      return itemIndex === index;
    });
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
    selectedItem.insertAdjacentElement("afterend", panel);
    panel.hidden = false;
    setSelectedState(index);

    if (!nameInput.value.trim()) {
      nameInput.focus();
    }
  };

  buttons.forEach((button) => {
    button.addEventListener("click", () => {
      const index = Number.parseInt(button.dataset.suggestedSessionIndex || "", 10);
      selectSession(index);
    });
  });
})();

(() => {
  const wouldAttendButtons = Array.from(document.querySelectorAll("[data-wouldattend-toggle]"))
    .filter((button) => button instanceof HTMLButtonElement);
  if (!wouldAttendButtons.length) return;

  const bootstrapEndpoint = "/.netlify/functions/wouldattend-bootstrap";
  const submitEndpoint = "/.netlify/functions/wouldattend-submit";
  const storageKey = "penguicon.wouldattend.v1";
  const defaultRefreshIntervalMinutes = 15;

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

  const submitAlert = getSubmitAlert();
  let submitAlertTimerId = 0;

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
    const countElement = countBySessionId.get(sessionId);
    if (!(countElement instanceof HTMLElement)) return;
    const parsed = Number(nextValue);
    const normalizedCount = Number.isFinite(parsed) ? Math.max(0, Math.floor(parsed)) : 0;
    countElement.textContent = String(normalizedCount);
  };

  const setVotedState = (sessionId, voted) => {
    const button = buttonBySessionId.get(sessionId);
    if (!(button instanceof HTMLButtonElement)) return;
    button.setAttribute("aria-pressed", voted ? "true" : "false");
  };

  const votes = parseStoredVotes();
  buttonBySessionId.forEach((_button, sessionId) => {
    setVotedState(sessionId, votes[sessionId] === true);
    setCount(sessionId, 0);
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
          if (!Number.isFinite(count)) return;
          const normalizedCount = Math.max(0, Math.floor(count));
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
      const previouslyVoted = button.getAttribute("aria-pressed") === "true";
      const nextVoted = !previouslyVoted;
      const currentCount = Number(counts[sessionId] || 0);
      const optimisticCount = nextVoted
        ? currentCount + 1
        : Math.max(0, currentCount - 1);

      pending = true;
      button.disabled = true;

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
        showSubmitAlert(`${actionText} Counts update after scheduled rollups (about every ${currentRefreshIntervalMinutes} minutes on production).`, false);
      }

      button.disabled = false;
      pending = false;
    });
  });

  loadSnapshot();
})();
