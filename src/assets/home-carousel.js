// @ts-check

/**
 * @typedef {{
 *   index: number;
 *   src: string;
 *   width: number;
 *   height: number;
 * }} LoadedCarouselImage
 */

/**
 * @typedef {{
 *   kind: "single";
 *   image: LoadedCarouselImage;
 *   currentIndex: number;
 * } | {
 *   kind: "pair";
 *   left: LoadedCarouselImage;
 *   right: LoadedCarouselImage;
 *   currentIndex: number;
 * }} CarouselDisplayItem
 */

/**
 * @param {unknown} value
 * @returns {value is string}
 */
const isString = (value) => {
  return typeof value === "string";
};

/**
 * @param {string} value
 * @returns {string}
 */
const trimString = (value) => {
  return value.trim();
};

/**
 * @param {string} value
 * @returns {boolean}
 */
const hasText = (value) => {
  return value.length > 0;
};

/**
 * @param {string | null} rawJson
 * @returns {string[]}
 */
const parseImageUrls = (rawJson) => {
  if (!rawJson) return [];

  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isString)
      .map(trimString)
      .filter(hasText);
  } catch {
    return [];
  }
};

/**
 * @param {string} value
 * @returns {string}
 */
const normalizeImageUrl = (value) => {
  const trimmed = value.trim();
  if (!trimmed) return "";

  try {
    const resolved = new URL(trimmed, window.location.origin);
    return resolved.pathname;
  } catch {
    return trimmed;
  }
};

/**
 * @param {string} value
 * @returns {string}
 */
const slugifyForAnchor = (value) => {
  return value
    .toLowerCase()
    .replace(/^\/+/, "")
    .replace(/%[0-9a-f]{2}/gi, "-")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
};

/**
 * @param {string} value
 * @returns {string}
 */
const hashString = (value) => {
  let hash = 0;
  for (let index = 0; index < value.length; index += 1) {
    hash = ((hash << 5) - hash + value.charCodeAt(index)) | 0;
  }
  return Math.abs(hash).toString(36);
};

/**
 * @param {string} imageUrl
 * @returns {string}
 */
const galleryPhotoAnchorId = (imageUrl) => {
  const normalized = normalizeImageUrl(imageUrl);
  if (!normalized) return "";

  const slug = slugifyForAnchor(normalized) || "image";
  const hash = hashString(normalized);
  return `gallery-photo-${slug}-${hash}`;
};

/**
 * @param {number} count
 * @param {number} excludedIndex
 * @returns {number[]}
 */
const buildIndexPool = (count, excludedIndex) => {
  /** @type {number[]} */
  const pool = [];

  for (let index = 0; index < count; index += 1) {
    if (index === excludedIndex) continue;
    pool.push(index);
  }

  return pool;
};

/**
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
const randomBetween = (min, max) => {
  const span = max - min + 1;
  return Math.floor(Math.random() * span) + min;
};

/**
 * @param {string} src
 * @param {number} index
 * @returns {Promise<LoadedCarouselImage>}
 */
const preloadImage = (src, index) => {
  return new Promise((resolve, reject) => {
    const image = new Image();
    let settled = false;

    /**
     * @param {() => void} callback
     * @returns {void}
     */
    const finish = (callback) => {
      if (settled) return;
      settled = true;
      image.onload = null;
      image.onerror = null;
      callback();
    };

    image.decoding = "async";
    image.fetchPriority = "low";

    image.onload = () => {
      const decodePromise = typeof image.decode === "function"
        ? image.decode()
        : Promise.resolve();

      decodePromise
        .catch(() => undefined)
        .finally(() => {
          const width = image.naturalWidth || image.width || 0;
          const height = image.naturalHeight || image.height || 0;
          finish(() => resolve({
            index,
            src,
            width,
            height,
          }));
        });
    };

    image.onerror = () => {
      finish(() => reject(new Error(`Failed to load image: ${src}`)));
    };

    image.src = src;
  });
};

/**
 * @param {LoadedCarouselImage} image
 * @returns {boolean}
 */
const isPortraitImage = (image) => {
  return image.height > image.width;
};

/**
 * @param {string} durationValue
 * @returns {number}
 */
const transitionMsFromCss = (durationValue) => {
  const trimmed = durationValue.trim();
  if (!trimmed) return 0;
  if (trimmed.endsWith("ms")) {
    return Number.parseFloat(trimmed);
  }
  if (trimmed.endsWith("s")) {
    return Number.parseFloat(trimmed) * 1000;
  }
  return 0;
};

/**
 * @param {HTMLElement} element
 * @returns {number}
 */
const maxTransitionDuration = (element) => {
  const styles = window.getComputedStyle(element);
  const durations = styles.transitionDuration.split(",").map(transitionMsFromCss);
  const delays = styles.transitionDelay.split(",").map(transitionMsFromCss);
  const count = Math.max(durations.length, delays.length);

  let maxValue = 0;
  for (let index = 0; index < count; index += 1) {
    const duration = durations[index % durations.length] ?? 0;
    const delay = delays[index % delays.length] ?? 0;
    maxValue = Math.max(maxValue, duration + delay);
  }

  return maxValue;
};

/**
 * @param {HTMLElement} element
 * @returns {Promise<void>}
 */
const waitForTransition = (element) => {
  const transitionDuration = maxTransitionDuration(element);
  if (transitionDuration <= 0) {
    return Promise.resolve();
  }

  return new Promise((resolve) => {
    let settled = false;

    /**
     * @returns {void}
     */
    const cleanup = () => {
      if (settled) return;
      settled = true;
      element.removeEventListener("transitionend", onTransitionEnd);
      window.clearTimeout(timeoutId);
      resolve();
    };

    /**
     * @param {TransitionEvent} event
     * @returns {void}
     */
    const onTransitionEnd = (event) => {
      if (event.target !== element) return;
      cleanup();
    };

    element.addEventListener("transitionend", onTransitionEnd);
    const timeoutId = window.setTimeout(cleanup, transitionDuration + 80);
  });
};

/**
 * @param {() => void} task
 * @returns {void}
 */
const queueIdleWork = (task) => {
  const requestIdleCallback = window.requestIdleCallback;

  if (typeof requestIdleCallback === "function") {
    requestIdleCallback(task, { timeout: 1200 });
    return;
  }

  window.setTimeout(task, 0);
};

/**
 * @param {HTMLElement} target
 * @param {(isIntersecting: boolean) => void} onChange
 * @returns {IntersectionObserver | null}
 */
const observeViewport = (target, onChange) => {
  if (typeof IntersectionObserver !== "function") {
    return null;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      const entry = entries[0];
      onChange(Boolean(entry && entry.isIntersecting));
    },
    {
      root: null,
      rootMargin: "300px 0px",
      threshold: 0.1,
    },
  );

  observer.observe(target);
  return observer;
};

(() => {
  const carousel = document.querySelector("[data-home-carousel]");
  if (!(carousel instanceof HTMLElement)) return;

  const stage = carousel.querySelector("[data-home-carousel-stage]");
  const overlay = carousel.querySelector("[data-home-carousel-overlay]");
  const singleImage = carousel.querySelector("[data-home-carousel-single]");
  const pair = carousel.querySelector("[data-home-carousel-pair]");
  const pairLeft = carousel.querySelector("[data-home-carousel-pair-left]");
  const pairRight = carousel.querySelector("[data-home-carousel-pair-right]");
  const imageManifest = carousel.querySelector("[data-home-carousel-images]");

  if (
    !(stage instanceof HTMLElement)
    || !(overlay instanceof HTMLElement)
    || !(singleImage instanceof HTMLImageElement)
    || !(pair instanceof HTMLElement)
    || !(pairLeft instanceof HTMLImageElement)
    || !(pairRight instanceof HTMLImageElement)
    || !(imageManifest instanceof HTMLScriptElement)
  ) {
    return;
  }

  const backButtonElement = carousel.querySelector("[data-home-carousel-back]");
  const forwardButtonElement = carousel.querySelector("[data-home-carousel-forward]");
  const liveButtonElement = carousel.querySelector("[data-home-carousel-live]");
  const timerElement = carousel.querySelector("[data-home-carousel-timer]");
  const timerBarElement = carousel.querySelector("[data-home-carousel-timer-bar]");

  const backButton = backButtonElement instanceof HTMLButtonElement ? backButtonElement : null;
  const forwardButton = forwardButtonElement instanceof HTMLButtonElement ? forwardButtonElement : null;
  const liveButton = liveButtonElement instanceof HTMLButtonElement ? liveButtonElement : null;
  const timerBar = timerBarElement instanceof HTMLElement ? timerBarElement : null;
  const timer = timerElement instanceof HTMLElement ? timerElement : null;

  const imageUrls = parseImageUrls(imageManifest.textContent);
  if (!imageUrls.length) return;

  const pauseStorageKey = "penguicon_home_carousel_paused";
  const galleryPageUrl = "/gallery/";
  const minAutoDelayMs = 5200;
  const maxAutoDelayMs = 10500;

  let currentIndex = -1;
  let remainingIndices = buildIndexPool(imageUrls.length, currentIndex);
  /** @type {LoadedCarouselImage | null} */
  let pendingPortrait = null;
  let hasStarted = false;
  let isTransitioning = false;
  let isInViewport = false;
  let isStartQueued = false;
  let isPausedByUser = false;
  /** @type {number | null} */
  let cycleTimer = null;
  /** @type {number | null} */
  let timerAnimationFrame = null;
  let timerStartMs = 0;
  let timerDurationMs = 0;
  /** @type {CarouselDisplayItem[]} */
  let displayHistory = [];
  let historyCursor = -1;

  /**
   * @param {boolean} isPaused
   * @returns {void}
   */
  const persistPausePreference = (isPaused) => {
    try {
      window.localStorage.setItem(pauseStorageKey, isPaused ? "1" : "0");
    } catch {
      return;
    }
  };

  /**
   * @returns {boolean}
   */
  const readPausePreference = () => {
    try {
      return window.localStorage.getItem(pauseStorageKey) === "1";
    } catch {
      return false;
    }
  };

  /**
   * @param {number} progress
   * @returns {void}
   */
  const setTimerProgress = (progress) => {
    if (!timerBar) return;
    const clamped = Math.max(0, Math.min(1, progress));
    timerBar.style.transform = `scaleX(${clamped})`;
  };

  /**
   * @returns {void}
   */
  const stopTimerAnimation = () => {
    if (timerAnimationFrame === null) return;
    window.cancelAnimationFrame(timerAnimationFrame);
    timerAnimationFrame = null;
  };

  /**
   * @returns {void}
   */
  const clearVisualTimer = () => {
    stopTimerAnimation();
    timerStartMs = 0;
    timerDurationMs = 0;
    setTimerProgress(0);
  };

  /**
   * @param {number} durationMs
   * @returns {void}
   */
  const startVisualTimer = (durationMs) => {
    if (!timer) return;

    clearVisualTimer();
    if (durationMs <= 0) return;

    timerStartMs = window.performance.now();
    timerDurationMs = durationMs;
    setTimerProgress(0);

    /**
     * @param {number} now
     * @returns {void}
     */
    const tick = (now) => {
      if (timerDurationMs <= 0) {
        setTimerProgress(1);
        timerAnimationFrame = null;
        return;
      }

      const elapsed = now - timerStartMs;
      const progress = elapsed / timerDurationMs;
      setTimerProgress(progress);

      if (
        progress < 1
        && cycleTimer !== null
        && !isPausedByUser
        && !document.hidden
        && isInViewport
      ) {
        timerAnimationFrame = window.requestAnimationFrame(tick);
        return;
      }

      timerAnimationFrame = null;
    };

    timerAnimationFrame = window.requestAnimationFrame(tick);
  };

  /**
   * @returns {void}
   */
  const clearCycleTimer = () => {
    if (cycleTimer !== null) {
      window.clearTimeout(cycleTimer);
      cycleTimer = null;
    }
    clearVisualTimer();
  };

  /**
   * @returns {void}
   */
  const syncLiveButton = () => {
    if (!liveButton) return;
    liveButton.setAttribute("aria-pressed", isPausedByUser ? "true" : "false");
    liveButton.textContent = isPausedByUser ? "Live" : "Pause";
    liveButton.setAttribute(
      "aria-label",
      isPausedByUser
        ? "Resume automatic random carousel rotation"
        : "Pause automatic carousel rotation",
    );
  };

  /**
   * @returns {void}
   */
  const syncControlState = () => {
    if (backButton) {
      backButton.disabled = isTransitioning || historyCursor <= 0;
    }
    if (forwardButton) {
      forwardButton.disabled = isTransitioning;
    }
    if (liveButton) {
      liveButton.disabled = isTransitioning;
    }
  };

  /**
   * @returns {number}
   */
  const pickNextIndex = () => {
    if (!remainingIndices.length) {
      remainingIndices = buildIndexPool(imageUrls.length, currentIndex);
    }

    if (!remainingIndices.length) return -1;

    const randomPosition = Math.floor(Math.random() * remainingIndices.length);
    const selected = remainingIndices.splice(randomPosition, 1)[0];
    return typeof selected === "number" ? selected : -1;
  };

  /**
   * @param {CarouselDisplayItem} item
   * @returns {void}
   */
  const pushHistoryItem = (item) => {
    if (historyCursor < displayHistory.length - 1) {
      displayHistory = displayHistory.slice(0, historyCursor + 1);
    }
    displayHistory.push(item);
    historyCursor = displayHistory.length - 1;
  };

  /**
   * @param {CarouselDisplayItem} item
   * @returns {void}
   */
  const applyDisplayItem = (item) => {
    if (item.kind === "single") {
      pair.hidden = true;
      pairLeft.removeAttribute("src");
      pairRight.removeAttribute("src");

      singleImage.hidden = false;
      singleImage.src = item.image.src;
      singleImage.alt = "";
      singleImage.loading = "eager";
      singleImage.decoding = "async";
      singleImage.fetchPriority = "low";
      return;
    }

    singleImage.hidden = true;
    singleImage.removeAttribute("src");

    pair.hidden = false;
    pairLeft.src = item.left.src;
    pairLeft.alt = "";
    pairLeft.loading = "eager";
    pairLeft.decoding = "async";
    pairLeft.fetchPriority = "low";

    pairRight.src = item.right.src;
    pairRight.alt = "";
    pairRight.loading = "eager";
    pairRight.decoding = "async";
    pairRight.fetchPriority = "low";
  };

  /**
   * @param {CarouselDisplayItem} item
   * @returns {Promise<void>}
   */
  const transitionToItem = async (item) => {
    if (hasStarted) {
      overlay.classList.remove("is-visible");
      await waitForTransition(overlay);
    }

    applyDisplayItem(item);

    await new Promise((resolve) => {
      window.requestAnimationFrame(resolve);
    });

    overlay.classList.add("is-visible");
    await waitForTransition(overlay);
  };

  /**
   * @returns {Promise<CarouselDisplayItem | null>}
   */
  const chooseNextDisplayItem = async () => {
    let attempts = 0;
    const maxAttempts = Math.max(2, imageUrls.length + 2);

    while (attempts < maxAttempts) {
      attempts += 1;
      const nextIndex = pickNextIndex();
      if (nextIndex < 0) break;

      const nextUrl = imageUrls[nextIndex];
      try {
        const loaded = await preloadImage(nextUrl, nextIndex);

        if (isPortraitImage(loaded)) {
          if (pendingPortrait) {
            const left = pendingPortrait;
            pendingPortrait = null;
            return {
              kind: "pair",
              left,
              right: loaded,
              currentIndex: loaded.index,
            };
          }

          pendingPortrait = loaded;
          continue;
        }

        return {
          kind: "single",
          image: loaded,
          currentIndex: loaded.index,
        };
      } catch {
        continue;
      }
    }

    return null;
  };

  /**
   * @param {number} targetCursor
   * @returns {Promise<boolean>}
   */
  const showHistoryItem = async (targetCursor) => {
    if (targetCursor < 0 || targetCursor >= displayHistory.length) return false;
    const item = displayHistory[targetCursor];
    if (!item) return false;

    await transitionToItem(item);

    historyCursor = targetCursor;
    currentIndex = item.currentIndex;
    hasStarted = true;
    return true;
  };

  /**
   * @returns {Promise<boolean>}
   */
  const showNextRandomItem = async () => {
    const nextItem = await chooseNextDisplayItem();
    if (!nextItem) return false;

    await transitionToItem(nextItem);

    pushHistoryItem(nextItem);
    currentIndex = nextItem.currentIndex;
    hasStarted = true;
    return true;
  };

  /**
   * @returns {void}
   */
  const scheduleNextSwap = () => {
    clearCycleTimer();

    if (!hasStarted) return;
    if (isTransitioning) return;
    if (isPausedByUser) return;
    if (!isInViewport || document.hidden) return;
    if (imageUrls.length <= 1) return;

    const delayMs = randomBetween(minAutoDelayMs, maxAutoDelayMs);
    cycleTimer = window.setTimeout(() => {
      cycleTimer = null;
      clearVisualTimer();
      void showNextItem("auto");
    }, delayMs);
    startVisualTimer(delayMs);
  };

  /**
   * @param {"auto" | "manual"} source
   * @returns {Promise<void>}
   */
  const showNextItem = async (source) => {
    if (isTransitioning) return;
    if (!isInViewport || document.hidden) return;
    if (source === "auto" && isPausedByUser) return;

    let didSwap = false;
    isTransitioning = true;
    syncControlState();

    try {
      if (source === "manual" && historyCursor < displayHistory.length - 1) {
        didSwap = await showHistoryItem(historyCursor + 1);
      } else {
        didSwap = await showNextRandomItem();
      }
    } finally {
      isTransitioning = false;
      syncControlState();

      if (!didSwap && !hasStarted && isInViewport && !document.hidden) {
        clearCycleTimer();
        cycleTimer = window.setTimeout(() => {
          cycleTimer = null;
          clearVisualTimer();
          void showNextItem("auto");
        }, randomBetween(900, 1800));
        return;
      }
      scheduleNextSwap();
    }
  };

  /**
   * @returns {Promise<void>}
   */
  const showPreviousItem = async () => {
    if (isTransitioning) return;
    if (!isInViewport || document.hidden) return;
    if (historyCursor <= 0) return;

    isTransitioning = true;
    syncControlState();

    try {
      await showHistoryItem(historyCursor - 1);
    } finally {
      isTransitioning = false;
      syncControlState();
      scheduleNextSwap();
    }
  };

  /**
   * @returns {void}
   */
  const startCarousel = () => {
    if (hasStarted || isTransitioning) {
      scheduleNextSwap();
      return;
    }
    void showNextItem("auto");
  };

  /**
   * @param {string} imageUrl
   * @returns {void}
   */
  const goToGalleryPage = (imageUrl) => {
    const anchorId = galleryPhotoAnchorId(imageUrl);
    const destination = anchorId
      ? `${galleryPageUrl}#${anchorId}`
      : galleryPageUrl;
    window.location.assign(destination);
  };

  /**
   * @returns {void}
   */
  const updateRunState = () => {
    if (!isInViewport || document.hidden || isPausedByUser) {
      clearCycleTimer();
      return;
    }

    if (!hasStarted) {
      if (isStartQueued) return;
      isStartQueued = true;
      queueIdleWork(() => {
        isStartQueued = false;
        if (!isInViewport || document.hidden || isPausedByUser) return;
        startCarousel();
      });
      return;
    }

    if (!isTransitioning && cycleTimer === null) {
      scheduleNextSwap();
    }
  };

  if (backButton) {
    backButton.addEventListener("click", () => {
      clearCycleTimer();
      void showPreviousItem();
    });
  }

  if (forwardButton) {
    forwardButton.addEventListener("click", () => {
      clearCycleTimer();
      void showNextItem("manual");
    });
  }

  if (liveButton) {
    liveButton.addEventListener("click", () => {
      isPausedByUser = !isPausedByUser;
      persistPausePreference(isPausedByUser);
      syncLiveButton();
      syncControlState();
      updateRunState();
    });
  }

  stage.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLImageElement)) return;
    if (
      !target.classList.contains("home-carousel__hero")
      && !target.classList.contains("home-carousel__single")
      && !target.classList.contains("home-carousel__pair-image")
    ) {
      return;
    }
    goToGalleryPage(target.currentSrc || target.src);
  });

  isPausedByUser = readPausePreference();
  syncLiveButton();
  syncControlState();

  observeViewport(stage, (isIntersecting) => {
    isInViewport = isIntersecting;
    updateRunState();
  });

  if (typeof IntersectionObserver !== "function") {
    isInViewport = true;
    updateRunState();
  }

  document.addEventListener("visibilitychange", updateRunState);
  window.addEventListener("pagehide", () => {
    clearCycleTimer();
    clearVisualTimer();
  });
})();
