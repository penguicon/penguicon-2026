const markdownIt = require("markdown-it");
const yaml = require("js-yaml");
const fs = require("fs");
const path = require("path");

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
 * @param {string} value
 * @returns {string}
 */
const decodeHtmlEntities = (value) => {
  return value.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (_match, entity) => {
    if (!entity) return "";

    const namedEntities = {
      amp: "&",
      lt: "<",
      gt: ">",
      quot: "\"",
      apos: "'",
      nbsp: " ",
    };

    if (entity[0] !== "#") {
      return namedEntities[entity] ?? "";
    }

    const isHex = entity[1] === "x" || entity[1] === "X";
    const numberString = isHex ? entity.slice(2) : entity.slice(1);
    const codePoint = Number.parseInt(numberString, isHex ? 16 : 10);
    if (!Number.isFinite(codePoint)) return "";
    return String.fromCodePoint(codePoint);
  });
};

/**
 * @param {string} value
 * @returns {string}
 */
const stripHtmlTags = (value) => {
  return value.replace(/<[^>]*>/g, " ");
};

/**
 * @param {string} html
 * @returns {string}
 */
const extractNewsArticleContentHtml = (html) => {
  const match = html.match(/<div class="news-article__content">\s*([\s\S]*?)<\/div>/i);
  return match?.[1] ? match[1] : html;
};

/**
 * @param {string} html
 * @returns {string}
 */
const firstImageSrcFromHtml = (html) => {
  const match = html.match(/<img[^>]*\ssrc=(["'])(.*?)\1/i);
  return match?.[2] ? match[2].trim() : "";
};

/**
 * @param {string} html
 * @returns {string}
 */
const firstImageAltFromHtml = (html) => {
  const match = html.match(/<img[^>]*\salt=(["'])(.*?)\1/i);
  return match?.[2] ? match[2].trim() : "";
};

/**
 * @param {string} value
 * @returns {string}
 */
const normalizeWhitespace = (value) => {
  return value.replace(/\s+/g, " ").trim();
};

/**
 * @param {string} value
 * @param {number} maxLength
 * @returns {string}
 */
const truncateForMetaDescription = (value, maxLength = 160) => {
  const parsedLimit = Number(maxLength);
  const limit = Number.isFinite(parsedLimit) && parsedLimit > 0
    ? Math.floor(parsedLimit)
    : 160;
  const normalized = normalizeWhitespace(decodeHtmlEntities(stripHtmlTags(value)));
  if (!normalized) return "";
  if (normalized.length <= limit) return normalized;
  if (limit <= 1) return "…";
  return `${normalized.slice(0, limit - 1).trimEnd()}…`;
};

/**
 * @param {string} relativeOrAbsoluteUrl
 * @param {string} baseUrl
 * @returns {string}
 */
const absoluteUrlFromBase = (relativeOrAbsoluteUrl, baseUrl) => {
  const candidate = relativeOrAbsoluteUrl.trim();
  const normalizedBaseUrl = baseUrl.trim();
  if (!candidate) return "";
  try {
    if (!normalizedBaseUrl) {
      return new URL(candidate).toString();
    }
    const base = normalizedBaseUrl.endsWith("/")
      ? normalizedBaseUrl
      : `${normalizedBaseUrl}/`;
    return new URL(candidate, base).toString();
  } catch {
    return candidate;
  }
};

/**
 * @param {unknown} value
 * @returns {string}
 */
const isoDateTimeString = (value) => {
  if (value == null) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString();
};

/**
 * @param {string} html
 * @param {number} startIndex
 * @returns {number}
 */
const findTagEnd = (html, startIndex) => {
  let index = startIndex;
  let quote = "";

  while (index < html.length) {
    const character = html[index];
    if (quote) {
      if (character === quote) quote = "";
    } else if (character === "\"" || character === "'") {
      quote = character;
    } else if (character === ">") {
      return index;
    }
    index += 1;
  }

  return -1;
};

/**
 * @param {string} id
 * @param {Set<string>} usedIds
 * @returns {string}
 */
const ensureUniqueId = (id, usedIds) => {
  if (!id) return "";

  const normalizedId = id.trim();
  if (!normalizedId) return "";
  if (!usedIds.has(normalizedId)) return normalizedId;

  let suffix = 2;
  while (usedIds.has(`${normalizedId}-${suffix}`)) {
    suffix += 1;
  }
  return `${normalizedId}-${suffix}`;
};

/**
 * @param {string} value
 * @returns {string}
 */
const escapeRegExp = (value) => {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
};

/**
 * @param {unknown} value
 * @returns {string}
 */
const normalizeComparableValue = (value) => {
  if (value == null) return "";
  return value.toString().trim().toLowerCase();
};

/**
 * @param {unknown} entry
 * @returns {boolean}
 */
const isFakeEntry = (entry) => {
  if (!entry || typeof entry !== "object") return false;
  return entry.fake === true;
};

/**
 * @param {unknown} value
 * @returns {unknown[]}
 */
const excludeFakeEntries = (value) => {
  if (!Array.isArray(value)) return [];
  return value.filter((entry) => !isFakeEntry(entry));
};

/**
 * @param {unknown} value
 * @returns {unknown[]}
 */
const includeFakeEntries = (value) => {
  if (!Array.isArray(value)) return [];
  return value.filter((entry) => isFakeEntry(entry));
};

/**
 * @param {string} openTag
 * @param {string} id
 * @returns {string}
 */
const addIdToOpenTag = (openTag, id) => {
  if (!id) return openTag;
  if (/\bid=(["'])(.*?)\1/.test(openTag)) return openTag;
  if (!openTag.endsWith(">")) return openTag;
  return `${openTag.slice(0, -1)} id="${id}">`;
};

/**
 * @param {string} innerHtml
 * @returns {string}
 */
const headingTextFromInnerHtml = (innerHtml) => {
  const decoded = decodeHtmlEntities(stripHtmlTags(innerHtml));
  return decoded.replace(/\s+/g, " ").trim();
};

/**
 * @param {string} content
 * @returns {Set<string>}
 */
const collectIds = (content) => {
  const ids = new Set();
  const idPattern = /\bid=(["'])(.*?)\1/g;
  let match = idPattern.exec(content);

  while (match) {
    if (match[2]) ids.add(match[2]);
    match = idPattern.exec(content);
  }

  return ids;
};

/**
 * @param {string} content
 * @returns {string}
 */
const addHeadingAnchorLinks = (content) => {
  const usedIds = collectIds(content);
  let index = 0;
  let updated = "";

  while (index < content.length) {
    const nextH2 = content.indexOf("<h2", index);
    const nextH3 = content.indexOf("<h3", index);
    const nextHeading = [nextH2, nextH3].filter((pos) => pos !== -1).sort((a, b) => a - b)[0];

    if (nextHeading == null) {
      updated += content.slice(index);
      break;
    }

    updated += content.slice(index, nextHeading);

    const level = content[nextHeading + 2] === "2" ? 2 : 3;
    const openTagEnd = findTagEnd(content, nextHeading);
    if (openTagEnd === -1) {
      updated += content.slice(nextHeading);
      break;
    }

    const openTag = content.slice(nextHeading, openTagEnd + 1);
    const closeTag = `</h${level}>`;
    const closeTagIndex = content.indexOf(closeTag, openTagEnd + 1);
    if (closeTagIndex === -1) {
      updated += content.slice(nextHeading);
      break;
    }

    const innerHtml = content.slice(openTagEnd + 1, closeTagIndex);
    const idMatch = openTag.match(/\bid=(["'])(.*?)\1/);
    const existingId = idMatch?.[2] ? String(idMatch[2]) : "";
    const baseSlug = slugifyValue(headingTextFromInnerHtml(innerHtml));
    const generatedId = baseSlug || `section-${level}`;
    const headingId = existingId ? existingId : ensureUniqueId(generatedId, usedIds);
    const updatedOpenTag = headingId ? addIdToOpenTag(openTag, headingId) : openTag;

    if (headingId) usedIds.add(headingId);

    const anchorHrefPattern = headingId
      ? new RegExp(`\\bhref=(["'])#${escapeRegExp(headingId)}\\1`)
      : null;
    const alreadyAnchored = /\bheading-anchor\b/.test(innerHtml) || (anchorHrefPattern ? anchorHrefPattern.test(innerHtml) : false);
    const updatedInnerHtml = alreadyAnchored || !headingId
      ? innerHtml
      : `${innerHtml}<a class="heading-anchor" href="#${headingId}" aria-label="Link to this section">#</a>`;

    updated += `${updatedOpenTag}${updatedInnerHtml}${closeTag}`;
    index = closeTagIndex + closeTag.length;
  }

  return updated;
};

module.exports = function (eleventyConfig) {
  const md = markdownIt({
    html: true,
    breaks: true,
    linkify: true,
  });

  const programParticipantImageExtensions = new Map();
  const programParticipantImagesPath = path.join(
    __dirname,
    "src",
    "assets",
    "images",
    "programparticipants",
  );

  if (fs.existsSync(programParticipantImagesPath)) {
    fs.readdirSync(programParticipantImagesPath, { withFileTypes: true }).forEach(
      (entry) => {
        if (!entry.isFile()) return;
        const parsed = path.parse(entry.name);
        if (!parsed.name || !parsed.ext) return;
        programParticipantImageExtensions.set(parsed.name.toLowerCase(), parsed.ext);
      },
    );
  }

  /**
   * @param {string} filename
   * @returns {string}
   */
  const flyerAltText = (filename) => {
    const parsed = path.parse(filename);
    const normalized = parsed.name
      .replace(/[-_]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    return normalized ? normalized : "Penguicon flyer";
  };

  /** @type {{ filename: string, url: string, alt: string }[]} */
  const flyerImages = [];
  const flyerImagesPath = path.join(
    __dirname,
    "src",
    "assets",
    "images",
    "flyers",
  );

  if (fs.existsSync(flyerImagesPath)) {
    fs.readdirSync(flyerImagesPath, { withFileTypes: true }).forEach((entry) => {
      if (!entry.isFile()) return;
      const extension = path.extname(entry.name).toLowerCase();
      const isImage = extension === ".png"
        || extension === ".jpg"
        || extension === ".jpeg"
        || extension === ".webp";
      if (!isImage) return;

      flyerImages.push({
        filename: entry.name,
        url: encodeURI(`/assets/images/flyers/${entry.name}`),
        alt: flyerAltText(entry.name),
      });
    });

    flyerImages.sort((a, b) => a.filename.localeCompare(b.filename, "en", { numeric: true, sensitivity: "base" }));
  }

  eleventyConfig.setLibrary("md", md);
  eleventyConfig.addDataExtension("yaml", (contents) => yaml.load(contents));
  eleventyConfig.addDataExtension("yml", (contents) => yaml.load(contents));
  eleventyConfig.addPassthroughCopy({ "src/assets": "assets" });
  eleventyConfig.addCollection("flyerImages", () => flyerImages);
  eleventyConfig.addTransform("headingAnchors", (content, outputPath) => {
    if (!outputPath || typeof outputPath !== "string" || !outputPath.endsWith(".html")) {
      return content;
    }
    return addHeadingAnchorLinks(content);
  });
  eleventyConfig.addFilter("markdownify", (value) => {
    if (!value) return "";
    return md.render(value.toString());
  });

  eleventyConfig.addFilter("programParticipantImageUrl", (filename) => {
    if (!filename) return "";
    const baseName = filename.toString().trim();
    if (!baseName || baseName.includes("/") || baseName.includes("\\")) return "";
    const extension = programParticipantImageExtensions.get(baseName.toLowerCase());
    if (!extension) return "";
    return encodeURI(
      `/assets/images/programparticipants/${baseName}${extension}`,
    );
  });

  eleventyConfig.addFilter("readableDate", (dateObj) => {
    return new Intl.DateTimeFormat("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
    }).format(dateObj);
  });

  eleventyConfig.addFilter("htmlDateString", (dateObj) => {
    return dateObj.toISOString().split("T")[0];
  });

  eleventyConfig.addFilter("isoDateTimeString", (value) => {
    return isoDateTimeString(value);
  });

  eleventyConfig.addFilter("metaDescription", (value, maxLength = 160) => {
    if (value == null) return "";
    return truncateForMetaDescription(value.toString(), maxLength);
  });

  eleventyConfig.addFilter("newsMetaDescription", (value, maxLength = 160) => {
    if (value == null) return "";
    const html = value.toString();
    const articleBodyHtml = extractNewsArticleContentHtml(html);
    return truncateForMetaDescription(articleBodyHtml, maxLength);
  });

  eleventyConfig.addFilter("absoluteUrl", (value, baseUrl) => {
    if (value == null) return "";
    const urlValue = value.toString();
    const normalizedBaseUrl = baseUrl == null ? "" : baseUrl.toString();
    return absoluteUrlFromBase(urlValue, normalizedBaseUrl);
  });

  eleventyConfig.addFilter("firstImageSrc", (value) => {
    if (value == null) return "";
    return firstImageSrcFromHtml(value.toString());
  });

  eleventyConfig.addFilter("firstImageAlt", (value) => {
    if (value == null) return "";
    return firstImageAltFromHtml(value.toString());
  });

  eleventyConfig.addFilter("asArray", (value) => {
    if (!value) return [];
    return Array.isArray(value) ? value : [value];
  });

  eleventyConfig.addFilter("includesValue", (value, expected) => {
    const target = normalizeComparableValue(expected);
    if (!target) return false;
    const values = Array.isArray(value)
      ? value
      : value == null
        ? []
        : [value];
    return values.some((entry) => normalizeComparableValue(entry) === target);
  });

  eleventyConfig.addFilter("excludeFake", (value) => {
    return excludeFakeEntries(value);
  });

  eleventyConfig.addFilter("includeFake", (value) => {
    return includeFakeEntries(value);
  });

  eleventyConfig.addFilter("suggestedSessionId", (value) => {
    if (!value || typeof value !== "object") return "";
    const item = value;
    const explicitId = slugifyValue(item.id);
    if (explicitId) return explicitId;

    const titleSlug = slugifyValue(item.title);
    if (titleSlug) return titleSlug;
    return "";
  });

  eleventyConfig.addFilter("safeJson", (value) => {
    return JSON.stringify(value)
      .replace(/</g, "\\u003c")
      .replace(/>/g, "\\u003e")
      .replace(/&/g, "\\u0026")
      .replace(/\u2028/g, "\\u2028")
      .replace(/\u2029/g, "\\u2029");
  });

  eleventyConfig.addFilter("slugify", (value) => {
    return slugifyValue(value);
  });

  eleventyConfig.addFilter("stripLeadingDate", (value) => {
    if (!value) return "";
    return value.toString().replace(/^\d{4}-\d{2}-\d{2}-/, "");
  });

  eleventyConfig.addFilter("truncateWords", (value, limit = 200) => {
    if (!value) return "";
    const text = value
      .toString()
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!text) return "";
    const words = text.split(" ");
    if (words.length <= limit) return text;
    return `${words.slice(0, limit).join(" ")}…`;
  });

  eleventyConfig.addFilter("wordCount", (value) => {
    if (!value) return 0;
    const text = value
      .toString()
      .replace(/<[^>]*>/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!text) return 0;
    return text.split(" ").length;
  });

  eleventyConfig.addFilter("take", (value, limit = 10) => {
    if (!Array.isArray(value)) return [];
    const parsedLimit = Number(limit);
    if (!Number.isFinite(parsedLimit) || parsedLimit <= 0) return [];
    return value.slice(0, parsedLimit);
  });

  eleventyConfig.addCollection("news", (collectionApi) => {
    return collectionApi
      .getFilteredByGlob("./src/news/**/*.md")
      .sort((a, b) => b.date - a.date);
  });

  eleventyConfig.addCollection("newsTags", (collectionApi) => {
    const set = new Set();
    collectionApi.getFilteredByGlob("./src/news/**/*.md").forEach((post) => {
      const tags = Array.isArray(post?.data?.tags)
        ? post.data.tags
        : post?.data?.tags
          ? [post.data.tags]
          : [];
      tags.forEach((tag) => {
        if (tag != null) set.add(String(tag));
      });
    });
    return Array.from(set)
      .filter((tag) => tag.length > 0)
      .sort((a, b) => a.localeCompare(b));
  });

  eleventyConfig.addCollection("newsAuthors", (collectionApi) => {
    const set = new Set();
    collectionApi.getFilteredByGlob("./src/news/**/*.md").forEach((post) => {
      const authors = Array.isArray(post?.data?.authors)
        ? post.data.authors
        : post?.data?.authors
          ? [post.data.authors]
          : post?.data?.author
            ? [post.data.author]
            : [];
      authors.forEach((author) => {
        if (author != null) set.add(String(author));
      });
    });
    return Array.from(set)
      .filter((author) => author.length > 0)
      .sort((a, b) => a.localeCompare(b));
  });

  /**
   * @param {{ getAll: () => unknown[] }} collectionApi
   * @returns {unknown[]}
   */
  const getLocalScheduleData = (collectionApi) => {
    const items = typeof collectionApi?.getAll === "function" ? collectionApi.getAll() : [];
    for (const item of items) {
      const schedule = item?.data?.schedule;
      if (Array.isArray(schedule)) return schedule;
    }
    return [];
  };

  /**
   * @param {{ getAll: () => unknown[] }} collectionApi
   * @returns {unknown[]}
   */
  const getLiveScheduleData = (collectionApi) => {
    const items = typeof collectionApi?.getAll === "function" ? collectionApi.getAll() : [];
    for (const item of items) {
      const liveSchedule = item?.data?.liveScheduleData?.items;
      if (Array.isArray(liveSchedule)) return liveSchedule;
    }
    return [];
  };

  /**
   * @param {{ getAll: () => unknown[] }} collectionApi
   * @returns {unknown[]}
   */
  const getScheduleData = (collectionApi) => {
    return excludeFakeEntries(getLiveScheduleData(collectionApi));
  };

  /**
   * @param {{ getAll: () => unknown[] }} collectionApi
   * @returns {unknown[]}
   */
  const getSuggestedScheduleData = (collectionApi) => {
    return includeFakeEntries(getLocalScheduleData(collectionApi));
  };

  eleventyConfig.addCollection("scheduleTags", (collectionApi) => {
    const scheduleData = getScheduleData(collectionApi);
    const tagBySlug = new Map();
    (Array.isArray(scheduleData) ? scheduleData : []).forEach((item) => {
      const tags = Array.isArray(item?.tags)
        ? item.tags
        : item?.tags
          ? [item.tags]
          : [];
      tags.forEach((tag) => {
        if (tag == null) return;
        const tagText = String(tag).trim();
        if (!tagText) return;
        const slug = slugifyValue(tagText);
        if (!slug) return;
        if (!tagBySlug.has(slug)) tagBySlug.set(slug, tagText);
      });
    });
    return Array.from(tagBySlug.values())
      .sort((a, b) => a.localeCompare(b));
  });

  eleventyConfig.addCollection("scheduleParticipants", (collectionApi) => {
    const scheduleData = getScheduleData(collectionApi);
    const set = new Set();
    (Array.isArray(scheduleData) ? scheduleData : []).forEach((item) => {
      const participants = Array.isArray(item?.programparticipants)
        ? item.programparticipants
        : item?.programparticipants
          ? [item.programparticipants]
          : [];
      participants.forEach((name) => {
        if (name != null) set.add(String(name));
      });
    });
    return Array.from(set)
      .filter((name) => name.length > 0)
      .sort((a, b) => a.localeCompare(b));
  });

  eleventyConfig.addCollection("suggestedSessionTags", (collectionApi) => {
    const scheduleData = getSuggestedScheduleData(collectionApi);
    const tagBySlug = new Map();
    (Array.isArray(scheduleData) ? scheduleData : []).forEach((item) => {
      const tags = Array.isArray(item?.tags)
        ? item.tags
        : item?.tags
          ? [item.tags]
          : [];
      tags.forEach((tag) => {
        if (tag == null) return;
        const tagText = String(tag).trim();
        if (!tagText) return;
        const slug = slugifyValue(tagText);
        if (!slug) return;
        if (!tagBySlug.has(slug)) tagBySlug.set(slug, tagText);
      });
    });
    return Array.from(tagBySlug.values())
      .sort((a, b) => a.localeCompare(b));
  });

  return {
    dir: {
      input: "src",
      includes: "_includes",
      data: "_data",
      output: "_site",
    },
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
    templateFormats: ["md", "njk", "html"],
  };
};
