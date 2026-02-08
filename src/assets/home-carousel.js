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

  const imageUrls = parseImageUrls(imageManifest.textContent);
  if (!imageUrls.length) return;

  let currentIndex = -1;
  let remainingIndices = buildIndexPool(imageUrls.length, currentIndex);
  /** @type {LoadedCarouselImage | null} */
  let pendingPortrait = null;
  let hasStarted = false;
  let isTransitioning = false;
  let isInViewport = false;
  let isStartQueued = false;
  /** @type {number | null} */
  let cycleTimer = null;

  /**
   * @returns {void}
   */
  const clearCycleTimer = () => {
    if (cycleTimer === null) return;
    window.clearTimeout(cycleTimer);
    cycleTimer = null;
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
   * @returns {void}
   */
  const scheduleNextSwap = () => {
    clearCycleTimer();

    if (!hasStarted) return;
    if (isTransitioning) return;
    if (!isInViewport || document.hidden) return;
    if (imageUrls.length <= 1) return;

    cycleTimer = window.setTimeout(() => {
      void showNextItem();
    }, randomBetween(5200, 10500));
  };

  /**
   * @returns {Promise<void>}
   */
  const showNextItem = async () => {
    if (isTransitioning) return;
    if (!isInViewport || document.hidden) return;

    let didSwap = false;
    isTransitioning = true;

    try {
      const nextItem = await chooseNextDisplayItem();
      if (!nextItem) return;
      if (!isInViewport || document.hidden) return;

      await transitionToItem(nextItem);

      currentIndex = nextItem.currentIndex;
      hasStarted = true;
      didSwap = true;
    } finally {
      isTransitioning = false;
      if (!didSwap && !hasStarted && isInViewport && !document.hidden) {
        clearCycleTimer();
        cycleTimer = window.setTimeout(() => {
          cycleTimer = null;
          void showNextItem();
        }, randomBetween(900, 1800));
        return;
      }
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
    void showNextItem();
  };

  /**
   * @returns {void}
   */
  const updateRunState = () => {
    if (!isInViewport || document.hidden) {
      clearCycleTimer();
      return;
    }

    if (!hasStarted) {
      if (isStartQueued) return;
      isStartQueued = true;
      queueIdleWork(() => {
        isStartQueued = false;
        if (!isInViewport || document.hidden) return;
        startCarousel();
      });
      return;
    }

    if (!isTransitioning && cycleTimer === null) {
      scheduleNextSwap();
    }
  };

  observeViewport(stage, (isIntersecting) => {
    isInViewport = isIntersecting;
    updateRunState();
  });

  if (typeof IntersectionObserver !== "function") {
    isInViewport = true;
    updateRunState();
  }

  document.addEventListener("visibilitychange", updateRunState);
  window.addEventListener("pagehide", clearCycleTimer);
})();
