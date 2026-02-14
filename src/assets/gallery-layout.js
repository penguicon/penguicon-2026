// @ts-check

/**
 * @typedef {{
 *   src: string;
 *   width: number;
 *   height: number;
 *   aspectRatio: number;
 *   isTall: boolean;
 * }} GalleryImage
 */

/**
 * @typedef {GalleryImage[]} GalleryRow
 */

/**
 * @typedef {{
 *   src: string;
 *   width: number;
 *   height: number;
 * }} GalleryImageEntry
 */

/**
 * @typedef {{
 *   images: GalleryRow;
 *   height: number;
 *   imageStart: number;
 * }} GalleryPlannedRow
 */

const MOBILE_BREAKPOINT_PX = 700;
const DESKTOP_MIN_ROW_HEIGHT = 140;
const DESKTOP_MAX_ROW_HEIGHT = 520;
const DESKTOP_TARGET_HEIGHT_RATIO = 0.22;
const ROW_CHOICES = [3, 4];
const EAGER_IMAGE_COUNT = 3;
const HIGH_PRIORITY_IMAGE_COUNT = 1;
const INITIAL_RENDER_VIEWPORT_MULTIPLIER = 1.35;
const MIN_INITIAL_ROWS = 2;
const ROW_CHUNK_COUNT = 8;
const PROGRESSIVE_ROOT_MARGIN = "1400px 0px";
const VIRTUAL_OVERSCAN_MULTIPLIER = 1.35;
const MIN_VIRTUAL_OVERSCAN_PX = 960;
const LOCALHOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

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
const trim = (value) => {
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
 * @param {unknown} value
 * @returns {number}
 */
const finiteNumberOrZero = (value) => {
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

/**
 * @param {GalleryImage | null} value
 * @returns {value is GalleryImage}
 */
const isGalleryImage = (value) => {
  return value !== null;
};

/**
 * @param {string | null} rawJson
 * @returns {GalleryImageEntry[]}
 */
const parseGalleryImageEntries = (rawJson) => {
  if (!rawJson) return [];

  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .map((entry) => {
        if (isString(entry)) {
          const src = trim(entry);
          if (!hasText(src)) return null;
          return {
            src,
            width: 0,
            height: 0,
          };
        }

        if (!entry || typeof entry !== "object") return null;
        const rawSrc = "src" in entry ? entry.src : "";
        const src = isString(rawSrc) ? trim(rawSrc) : "";
        if (!hasText(src)) return null;

        const width = finiteNumberOrZero("width" in entry ? entry.width : 0);
        const height = finiteNumberOrZero("height" in entry ? entry.height : 0);
        return {
          src,
          width,
          height,
        };
      })
      .filter((entry) => entry !== null);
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
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
const clamp = (value, min, max) => {
  return Math.min(max, Math.max(min, value));
};

/**
 * @param {GalleryRow} row
 * @returns {number}
 */
const sumAspectRatios = (row) => {
  return row.reduce((total, image) => total + image.aspectRatio, 0);
};

/**
 * @param {string} src
 * @returns {Promise<GalleryImage | null>}
 */
const loadImageMetadata = (src) => {
  return new Promise((resolve) => {
    const image = new Image();
    let settled = false;

    /**
     * @param {GalleryImage | null} value
     * @returns {void}
     */
    const finish = (value) => {
      if (settled) return;
      settled = true;
      image.onload = null;
      image.onerror = null;
      resolve(value);
    };

    image.decoding = "async";

    image.onload = () => {
      const width = image.naturalWidth || image.width || 0;
      const height = image.naturalHeight || image.height || 0;
      if (width <= 0 || height <= 0) {
        finish(null);
        return;
      }

      finish({
        src,
        width,
        height,
        aspectRatio: width / height,
        isTall: height > width,
      });
    };

    image.onerror = () => {
      finish(null);
    };

    image.src = src;
  });
};

/**
 * @param {string} src
 * @param {number} width
 * @param {number} height
 * @returns {GalleryImage | null}
 */
const toGalleryImage = (src, width, height) => {
  if (!src || width <= 0 || height <= 0) return null;
  return {
    src,
    width,
    height,
    aspectRatio: width / height,
    isTall: height > width,
  };
};

/**
 * @param {GalleryImage[]} images
 * @returns {GalleryRow[]}
 */
const buildMobileRows = (images) => {
  /** @type {GalleryRow[]} */
  const rows = [];
  /** @type {GalleryImage | null} */
  let pendingTall = null;

  images.forEach((image) => {
    if (image.isTall) {
      if (!pendingTall) {
        pendingTall = image;
        return;
      }

      rows.push([pendingTall, image]);
      pendingTall = null;
      return;
    }

    rows.push([image]);
  });

  if (pendingTall) {
    rows.push([pendingTall]);
  }

  return rows;
};

/**
 * @param {number} rowHeight
 * @param {number} targetHeight
 * @returns {number}
 */
const rowHeightPenalty = (rowHeight, targetHeight) => {
  const delta = rowHeight - targetHeight;
  const basePenalty = delta * delta;
  const lowPenalty = rowHeight < DESKTOP_MIN_ROW_HEIGHT
    ? (DESKTOP_MIN_ROW_HEIGHT - rowHeight) ** 2 * 4
    : 0;
  const highPenalty = rowHeight > DESKTOP_MAX_ROW_HEIGHT
    ? (rowHeight - DESKTOP_MAX_ROW_HEIGHT) ** 2 * 4
    : 0;

  return basePenalty + lowPenalty + highPenalty;
};

/**
 * @param {GalleryImage[]} images
 * @param {number} containerWidth
 * @returns {number[]}
 */
const solveDesktopRowCounts = (images, containerWidth) => {
  const targetHeight = clamp(
    containerWidth * DESKTOP_TARGET_HEIGHT_RATIO,
    190,
    330,
  );

  /** @type {Map<number, { cost: number, counts: number[] } | null>} */
  const memo = new Map();

  /**
   * @param {number} startIndex
   * @returns {{ cost: number, counts: number[] } | null}
   */
  const solve = (startIndex) => {
    if (startIndex === images.length) {
      return { cost: 0, counts: [] };
    }

    const memoized = memo.get(startIndex);
    if (memoized !== undefined) return memoized;

    /** @type {{ cost: number, counts: number[] } | null} */
    let best = null;

    ROW_CHOICES.forEach((count) => {
      const endIndex = startIndex + count;
      if (endIndex > images.length) return;

      const row = images.slice(startIndex, endIndex);
      const aspectSum = sumAspectRatios(row);
      if (aspectSum <= 0) return;

      const rowHeight = containerWidth / aspectSum;
      const currentPenalty = rowHeightPenalty(rowHeight, targetHeight);
      const remainder = solve(endIndex);
      if (!remainder) return;

      const totalCost = currentPenalty + remainder.cost;
      if (!best || totalCost < best.cost) {
        best = {
          cost: totalCost,
          counts: [count, ...remainder.counts],
        };
      }
    });

    memo.set(startIndex, best);
    return best;
  };

  const solution = solve(0);
  if (solution) return solution.counts;

  const imageCount = images.length;
  if (imageCount <= 0) return [];
  if (imageCount <= 4) return [imageCount];
  if (imageCount === 5) return [3, 2];

  const rows = [];
  const remainder = imageCount % 3;
  const fours = remainder === 0 ? 0 : remainder === 1 ? 1 : 2;
  const threes = (imageCount - (4 * fours)) / 3;

  for (let index = 0; index < threes; index += 1) {
    rows.push(3);
  }
  for (let index = 0; index < fours; index += 1) {
    rows.push(4);
  }

  return rows;
};

/**
 * @param {GalleryImage[]} images
 * @param {number} containerWidth
 * @returns {GalleryRow[]}
 */
const buildDesktopRows = (images, containerWidth) => {
  const counts = solveDesktopRowCounts(images, containerWidth);
  /** @type {GalleryRow[]} */
  const rows = [];
  let index = 0;

  counts.forEach((count) => {
    const next = images.slice(index, index + count);
    if (next.length) rows.push(next);
    index += count;
  });

  if (index < images.length) {
    rows.push(images.slice(index));
  }

  return rows;
};

/**
 * @param {string} hostname
 * @returns {boolean}
 */
const isLocalDevelopmentHost = (hostname) => {
  const normalized = hostname.toLowerCase();
  if (LOCALHOSTS.has(normalized)) return true;
  return normalized.endsWith(".local");
};

/**
 * @returns {boolean}
 */
const supportsNetlifyImageCdn = () => {
  const hostname = window.location.hostname.toLowerCase();
  if (isLocalDevelopmentHost(hostname)) return false;
  return hostname.endsWith("netlify.app") || hostname.endsWith("penguicon.org");
};

/**
 * @param {string} src
 * @param {number} width
 * @returns {string}
 */
const netlifyThumbnailUrl = (src, width) => {
  const normalizedSrc = normalizeImageUrl(src);
  if (!normalizedSrc) return "";

  const params = new URLSearchParams();
  params.set("url", normalizedSrc);
  params.set("w", `${Math.max(1, Math.round(width))}`);
  params.set("fit", "inside");
  params.set("q", "70");
  params.set("fm", "webp");
  return `/.netlify/images?${params.toString()}`;
};

/**
 * @param {GalleryImage} image
 * @param {number} displayWidth
 * @returns {{ src: string, srcSet: string, sizes: string }}
 */
const buildThumbnailSourceSet = (image, displayWidth) => {
  const cssWidth = Math.max(1, Math.round(displayWidth));
  const width1x = Math.min(image.width, cssWidth);
  const width2x = Math.min(image.width, Math.max(width1x, cssWidth * 2));

  const src1x = netlifyThumbnailUrl(image.src, width1x);
  const src2x = width2x > width1x
    ? netlifyThumbnailUrl(image.src, width2x)
    : "";

  const srcSet = src2x
    ? `${src1x} 1x, ${src2x} 2x`
    : `${src1x} 1x`;

  return {
    src: src1x,
    srcSet,
    sizes: `${cssWidth}px`,
  };
};

/**
 * @param {number[]} prefixHeights
 * @param {number} startIndex
 * @param {number} endIndex
 * @returns {number}
 */
const sumHeightsBetween = (prefixHeights, startIndex, endIndex) => {
  const clampedStart = clamp(startIndex, 0, Math.max(0, prefixHeights.length - 1));
  const clampedEnd = clamp(endIndex, 0, Math.max(0, prefixHeights.length - 1));
  if (clampedEnd <= clampedStart) return 0;
  return prefixHeights[clampedEnd] - prefixHeights[clampedStart];
};

/**
 * @param {number[]} prefixHeights
 * @param {number} materializedRowCount
 * @param {number} offset
 * @returns {number}
 */
const findRowStartByOffset = (prefixHeights, materializedRowCount, offset) => {
  if (materializedRowCount <= 0) return 0;
  const clampedOffset = Math.max(0, offset);

  let rowIndex = 0;
  while (
    rowIndex < materializedRowCount - 1
    && prefixHeights[rowIndex + 1] <= clampedOffset
  ) {
    rowIndex += 1;
  }
  return rowIndex;
};

/**
 * @param {number[]} prefixHeights
 * @param {number} materializedRowCount
 * @param {number} startIndex
 * @param {number} offset
 * @returns {number}
 */
const findRowEndByOffset = (prefixHeights, materializedRowCount, startIndex, offset) => {
  if (materializedRowCount <= 0) return 0;
  const clampedOffset = Math.max(0, offset);

  let rowIndex = clamp(startIndex, 0, materializedRowCount);
  while (
    rowIndex < materializedRowCount
    && prefixHeights[rowIndex] < clampedOffset
  ) {
    rowIndex += 1;
  }

  if (rowIndex <= startIndex) {
    return Math.min(materializedRowCount, startIndex + 1);
  }
  return rowIndex;
};

/**
 * @param {GalleryPlannedRow} row
 * @param {number} containerWidth
 * @param {boolean} useNetlifyThumbnails
 * @returns {HTMLElement}
 */
const createRowElement = (row, containerWidth, useNetlifyThumbnails) => {
  const rowElement = document.createElement("div");
  rowElement.className = "gallery__row";
  rowElement.style.height = `${row.height}px`;

  let widthUsed = 0;

  row.images.forEach((image, index) => {
    const itemElement = document.createElement("div");
    itemElement.className = "gallery__item";

    const isLast = index === row.images.length - 1;
    const computedWidth = isLast
      ? containerWidth - widthUsed
      : row.height * image.aspectRatio;
    const width = Math.max(0, computedWidth);
    widthUsed += width;

    itemElement.style.width = `${width}px`;
    itemElement.style.height = `${row.height}px`;

    const anchorId = galleryPhotoAnchorId(image.src);
    if (anchorId) {
      itemElement.id = anchorId;
    }

    const imageElement = document.createElement("img");
    imageElement.className = "gallery__image";
    imageElement.alt = "";
    imageElement.decoding = "async";
    imageElement.dataset.galleryFullSrc = image.src;

    const globalImageIndex = row.imageStart + index;
    imageElement.loading = globalImageIndex < EAGER_IMAGE_COUNT
      ? "eager"
      : "lazy";
    imageElement.fetchPriority = globalImageIndex < HIGH_PRIORITY_IMAGE_COUNT
      ? "high"
      : "low";

    if (useNetlifyThumbnails) {
      const thumb = buildThumbnailSourceSet(image, width);
      if (thumb.src) {
        imageElement.src = thumb.src;
        imageElement.srcset = thumb.srcSet;
        imageElement.sizes = thumb.sizes;
        imageElement.addEventListener("error", () => {
          imageElement.removeAttribute("srcset");
          imageElement.removeAttribute("sizes");
          imageElement.src = image.src;
        }, { once: true });
      } else {
        imageElement.src = image.src;
      }
    } else {
      imageElement.src = image.src;
    }

    itemElement.appendChild(imageElement);
    rowElement.appendChild(itemElement);
  });

  return rowElement;
};

(() => {
  const gallery = document.querySelector("[data-gallery]");
  if (!(gallery instanceof HTMLElement)) return;

  const rowContainer = gallery.querySelector("[data-gallery-rows]");
  const imageManifest = gallery.querySelector("[data-gallery-images]");
  const statusElement = gallery.querySelector("[data-gallery-status]");

  if (
    !(rowContainer instanceof HTMLElement)
    || !(imageManifest instanceof HTMLScriptElement)
  ) {
    return;
  }

  const status = statusElement instanceof HTMLElement ? statusElement : null;
  const imageEntries = parseGalleryImageEntries(imageManifest.textContent);
  if (!imageEntries.length) {
    if (status) status.textContent = "No gallery photos are available.";
    return;
  }

  const useNetlifyThumbnails = supportsNetlifyImageCdn();

  const lightbox = document.createElement("div");
  lightbox.className = "gallery-lightbox";
  lightbox.hidden = true;
  lightbox.setAttribute("aria-hidden", "true");

  const lightboxImage = document.createElement("img");
  lightboxImage.className = "gallery-lightbox__image";
  lightboxImage.alt = "";
  lightboxImage.decoding = "async";
  lightbox.appendChild(lightboxImage);
  gallery.appendChild(lightbox);

  const topSpacer = document.createElement("div");
  topSpacer.className = "gallery__spacer";
  topSpacer.setAttribute("aria-hidden", "true");

  const rowWindow = document.createElement("div");
  rowWindow.className = "gallery__window";

  const tailSpacer = document.createElement("div");
  tailSpacer.className = "gallery__spacer";
  tailSpacer.setAttribute("aria-hidden", "true");

  const sentinel = document.createElement("div");
  sentinel.className = "gallery__sentinel";
  sentinel.setAttribute("aria-hidden", "true");

  const remainingSpacer = document.createElement("div");
  remainingSpacer.className = "gallery__spacer";
  remainingSpacer.setAttribute("aria-hidden", "true");

  rowContainer.replaceChildren(topSpacer, rowWindow, tailSpacer, sentinel, remainingSpacer);

  /** @type {GalleryImage[]} */
  let loadedImages = [];
  /** @type {GalleryPlannedRow[]} */
  let plannedRows = [];
  /** @type {number[]} */
  let rowPrefixHeights = [0];
  /** @type {Map<string, number>} */
  let anchorRowIndexMap = new Map();
  /** @type {number | null} */
  let pendingLayoutFrame = null;
  /** @type {number | null} */
  let pendingWindowFrame = null;
  /** @type {IntersectionObserver | null} */
  let sentinelObserver = null;
  let materializedRowCount = 0;
  let renderedWindowStart = -1;
  let renderedWindowEnd = -1;
  let renderedWindowMaterializedCount = -1;
  let currentContainerWidth = 0;
  let lastWidth = -1;
  let lastIsMobile = false;
  let lastImageCount = -1;
  let hasScrolledToHashAnchor = false;
  let isScrollFallbackAttached = false;

  /**
   * @param {HTMLElement} element
   * @param {number} height
   * @returns {void}
   */
  const setSpacerHeight = (element, height) => {
    element.style.height = `${Math.max(0, height)}px`;
  };

  /**
   * @returns {number}
   */
  const totalRowHeight = () => {
    const lastIndex = rowPrefixHeights.length - 1;
    return lastIndex >= 0 ? rowPrefixHeights[lastIndex] : 0;
  };

  /**
   * @returns {number}
   */
  const materializedRowHeight = () => {
    return sumHeightsBetween(rowPrefixHeights, 0, materializedRowCount);
  };

  /**
   * @returns {void}
   */
  const closeLightbox = () => {
    if (lightbox.hidden) return;
    lightbox.hidden = true;
    lightbox.setAttribute("aria-hidden", "true");
    lightboxImage.removeAttribute("src");
    document.body.classList.remove("gallery-lightbox-open");
  };

  /**
   * @param {string} src
   * @returns {void}
   */
  const openLightbox = (src) => {
    if (!src) return;
    lightboxImage.src = src;
    lightbox.hidden = false;
    lightbox.setAttribute("aria-hidden", "false");
    document.body.classList.add("gallery-lightbox-open");
  };

  /**
   * @returns {void}
   */
  const maybeScrollToHashTarget = () => {
    if (hasScrolledToHashAnchor) return;
    if (!window.location.hash) return;

    const hashId = window.location.hash.slice(1);
    if (!hashId) return;

    const target = document.getElementById(hashId);
    if (!(target instanceof HTMLElement)) return;

    hasScrolledToHashAnchor = true;
    target.scrollIntoView({
      block: "start",
      inline: "nearest",
      behavior: "auto",
    });
  };

  /**
   * @returns {void}
   */
  const disconnectProgressiveLoadWatchers = () => {
    if (sentinelObserver) {
      sentinelObserver.disconnect();
      sentinelObserver = null;
    }
    if (isScrollFallbackAttached) {
      window.removeEventListener("scroll", onScrollFallback);
      window.removeEventListener("resize", onScrollFallback);
      isScrollFallbackAttached = false;
    }
  };

  /**
   * @returns {number | null}
   */
  const pendingHashTargetRowIndex = () => {
    if (hasScrolledToHashAnchor) return null;
    if (!window.location.hash) return null;

    const hashId = window.location.hash.slice(1);
    if (!hashId) return null;

    const rowIndex = anchorRowIndexMap.get(hashId);
    if (typeof rowIndex !== "number") return null;
    if (rowIndex < 0 || rowIndex >= materializedRowCount) return null;
    return rowIndex;
  };

  /**
   * @returns {void}
   */
  const updateVirtualWindow = () => {
    if (!plannedRows.length || materializedRowCount <= 0 || currentContainerWidth <= 0) {
      rowWindow.replaceChildren();
      setSpacerHeight(topSpacer, 0);
      setSpacerHeight(tailSpacer, 0);
      setSpacerHeight(remainingSpacer, totalRowHeight());
      sentinel.hidden = true;
      renderedWindowStart = -1;
      renderedWindowEnd = -1;
      renderedWindowMaterializedCount = materializedRowCount;
      return;
    }

    const materializedHeight = materializedRowHeight();
    const fullHeight = totalRowHeight();

    const viewportHeight = window.innerHeight || 0;
    const overscanPx = Math.max(MIN_VIRTUAL_OVERSCAN_PX, viewportHeight * VIRTUAL_OVERSCAN_MULTIPLIER);
    const containerTopInViewport = rowContainer.getBoundingClientRect().top;
    const viewportTopInContainer = Math.max(0, -containerTopInViewport);
    const viewportBottomInContainer = viewportTopInContainer + viewportHeight;

    const startOffset = Math.max(0, viewportTopInContainer - overscanPx);
    const endOffset = Math.min(materializedHeight, viewportBottomInContainer + overscanPx);

    let nextStart = findRowStartByOffset(rowPrefixHeights, materializedRowCount, startOffset);
    let nextEnd = findRowEndByOffset(rowPrefixHeights, materializedRowCount, nextStart, endOffset);

    const hashTargetRowIndex = pendingHashTargetRowIndex();
    if (typeof hashTargetRowIndex === "number") {
      nextStart = Math.max(0, hashTargetRowIndex - 1);
      nextEnd = Math.min(materializedRowCount, hashTargetRowIndex + 2);
    }

    const topHeight = sumHeightsBetween(rowPrefixHeights, 0, nextStart);
    const tailHeight = sumHeightsBetween(rowPrefixHeights, nextEnd, materializedRowCount);
    const remainingHeight = Math.max(0, fullHeight - materializedHeight);

    setSpacerHeight(topSpacer, topHeight);
    setSpacerHeight(tailSpacer, tailHeight);
    setSpacerHeight(remainingSpacer, remainingHeight);
    sentinel.hidden = materializedRowCount >= plannedRows.length;

    if (
      nextStart === renderedWindowStart
      && nextEnd === renderedWindowEnd
      && renderedWindowMaterializedCount === materializedRowCount
    ) {
      return;
    }

    const fragment = document.createDocumentFragment();
    for (let rowIndex = nextStart; rowIndex < nextEnd; rowIndex += 1) {
      const row = plannedRows[rowIndex];
      if (!row) continue;
      fragment.appendChild(createRowElement(row, currentContainerWidth, useNetlifyThumbnails));
    }

    rowWindow.replaceChildren(fragment);
    renderedWindowStart = nextStart;
    renderedWindowEnd = nextEnd;
    renderedWindowMaterializedCount = materializedRowCount;
  };

  /**
   * @returns {void}
   */
  const queueWindowUpdate = () => {
    if (pendingWindowFrame !== null) return;
    pendingWindowFrame = window.requestAnimationFrame(() => {
      pendingWindowFrame = null;
      updateVirtualWindow();
    });
  };

  /**
   * @param {number} targetRowCount
   * @returns {void}
   */
  const materializeRowsUntil = (targetRowCount) => {
    const nextCount = Math.min(Math.max(0, targetRowCount), plannedRows.length);
    if (nextCount <= materializedRowCount) return;

    materializedRowCount = nextCount;
    renderedWindowMaterializedCount = -1;
    updateVirtualWindow();
    maybeScrollToHashTarget();

    if (materializedRowCount >= plannedRows.length) {
      disconnectProgressiveLoadWatchers();
    }
  };

  /**
   * @returns {void}
   */
  const onScrollFallback = () => {
    if (materializedRowCount >= plannedRows.length) {
      disconnectProgressiveLoadWatchers();
      return;
    }

    const viewportHeight = window.innerHeight || 0;
    const sentinelTop = sentinel.getBoundingClientRect().top;
    if (sentinelTop > viewportHeight + 1400) return;

    materializeRowsUntil(materializedRowCount + ROW_CHUNK_COUNT);
  };

  /**
   * @returns {void}
   */
  const watchForProgressiveLoad = () => {
    disconnectProgressiveLoadWatchers();
    if (materializedRowCount >= plannedRows.length) return;

    if (typeof IntersectionObserver === "function") {
      sentinelObserver = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry || !entry.isIntersecting) return;
          materializeRowsUntil(materializedRowCount + ROW_CHUNK_COUNT);
        },
        {
          root: null,
          rootMargin: PROGRESSIVE_ROOT_MARGIN,
          threshold: 0,
        },
      );
      sentinelObserver.observe(sentinel);
      return;
    }

    isScrollFallbackAttached = true;
    window.addEventListener("scroll", onScrollFallback, { passive: true });
    window.addEventListener("resize", onScrollFallback, { passive: true });
    onScrollFallback();
  };

  /**
   * @param {number} viewportHeight
   * @returns {number}
   */
  const rowsForInitialViewport = (viewportHeight) => {
    const safeHeight = viewportHeight > 0 ? viewportHeight : 900;
    const targetHeight = safeHeight * INITIAL_RENDER_VIEWPORT_MULTIPLIER;

    let accumulatedHeight = 0;
    let rowCount = 0;
    while (
      rowCount < plannedRows.length
      && (rowCount < MIN_INITIAL_ROWS || accumulatedHeight < targetHeight)
    ) {
      const row = plannedRows[rowCount];
      if (!row) break;
      accumulatedHeight += row.height;
      rowCount += 1;
    }

    return rowCount;
  };

  /**
   * @returns {void}
   */
  const layout = () => {
    if (!loadedImages.length) return;

    const containerWidth = rowContainer.getBoundingClientRect().width;
    if (!Number.isFinite(containerWidth) || containerWidth <= 0) return;

    const roundedWidth = Math.round(containerWidth);
    const isMobile = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT_PX}px)`).matches;

    if (
      roundedWidth === lastWidth
      && isMobile === lastIsMobile
      && loadedImages.length === lastImageCount
    ) {
      return;
    }

    lastWidth = roundedWidth;
    lastIsMobile = isMobile;
    lastImageCount = loadedImages.length;
    currentContainerWidth = containerWidth;

    const groupedRows = isMobile
      ? buildMobileRows(loadedImages)
      : buildDesktopRows(loadedImages, containerWidth);

    /** @type {GalleryPlannedRow[]} */
    const nextPlannedRows = [];
    /** @type {Map<string, number>} */
    const nextAnchorRowMap = new Map();
    /** @type {number[]} */
    const nextPrefixHeights = [0];
    let imageStart = 0;

    groupedRows.forEach((row) => {
      const aspectSum = sumAspectRatios(row);
      if (aspectSum <= 0) return;

      const rowHeight = containerWidth / aspectSum;
      const rowIndex = nextPlannedRows.length;

      row.forEach((image) => {
        const anchorId = galleryPhotoAnchorId(image.src);
        if (anchorId && !nextAnchorRowMap.has(anchorId)) {
          nextAnchorRowMap.set(anchorId, rowIndex);
        }
      });

      nextPlannedRows.push({
        images: row,
        height: rowHeight,
        imageStart,
      });

      const previousHeight = nextPrefixHeights[nextPrefixHeights.length - 1] || 0;
      nextPrefixHeights.push(previousHeight + rowHeight);
      imageStart += row.length;
    });

    plannedRows = nextPlannedRows;
    rowPrefixHeights = nextPrefixHeights;
    anchorRowIndexMap = nextAnchorRowMap;

    let initialRowCount = rowsForInitialViewport(window.innerHeight || 0);
    if (!hasScrolledToHashAnchor && window.location.hash) {
      const hashId = window.location.hash.slice(1);
      const targetRowIndex = anchorRowIndexMap.get(hashId);
      if (typeof targetRowIndex === "number") {
        initialRowCount = Math.max(initialRowCount, targetRowIndex + 1);
      }
    }

    materializedRowCount = Math.min(initialRowCount, plannedRows.length);
    renderedWindowStart = -1;
    renderedWindowEnd = -1;
    renderedWindowMaterializedCount = -1;

    updateVirtualWindow();
    maybeScrollToHashTarget();
    watchForProgressiveLoad();
    if (status) status.hidden = true;
  };

  /**
   * @returns {void}
   */
  const queueLayout = () => {
    if (pendingLayoutFrame !== null) return;
    pendingLayoutFrame = window.requestAnimationFrame(() => {
      pendingLayoutFrame = null;
      layout();
    });
  };

  /** @type {(GalleryImage | null)[]} */
  const orderedImages = imageEntries.map((entry) => {
    return toGalleryImage(entry.src, entry.width, entry.height);
  });

  /** @type {{ index: number, src: string }[]} */
  const missingImageMetadata = [];
  orderedImages.forEach((image, index) => {
    if (image !== null) return;
    const entry = imageEntries[index];
    if (!entry || !entry.src) return;
    missingImageMetadata.push({
      index,
      src: entry.src,
    });
  });

  /**
   * @returns {void}
   */
  const finalizeLoadedImages = () => {
    loadedImages = orderedImages.filter(isGalleryImage);
    if (!loadedImages.length) {
      if (status) status.textContent = "Unable to load gallery photos.";
      return;
    }
    queueLayout();
  };

  if (!missingImageMetadata.length) {
    finalizeLoadedImages();
  } else {
    Promise
      .all(missingImageMetadata.map((entry) => loadImageMetadata(entry.src)))
      .then((resolved) => {
        resolved.forEach((image, index) => {
          const target = missingImageMetadata[index];
          if (!target) return;
          orderedImages[target.index] = image;
        });
        finalizeLoadedImages();
      });
  }

  rowContainer.addEventListener("click", (event) => {
    const target = event.target;
    if (!(target instanceof HTMLImageElement)) return;
    if (!target.classList.contains("gallery__image")) return;
    const fullSrc = target.dataset.galleryFullSrc || target.currentSrc || target.src;
    openLightbox(fullSrc);
  });

  lightbox.addEventListener("click", (event) => {
    if (event.target !== lightbox) return;
    closeLightbox();
  });

  window.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    closeLightbox();
  });

  window.addEventListener("scroll", queueWindowUpdate, { passive: true });

  if (typeof ResizeObserver === "function") {
    const observer = new ResizeObserver(() => {
      queueLayout();
    });
    observer.observe(rowContainer);
  } else {
    window.addEventListener("resize", queueLayout, { passive: true });
  }
})();
