const fs = require("fs");
const path = require("path");
const yaml = require("js-yaml");

/**
 * @param {string} markdown
 * @returns {{ frontMatter: string; data: Record<string, unknown>; body: string }}
 */
const splitFrontMatter = (markdown) => {
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return { frontMatter: "", data: {}, body: markdown };

  const frontMatter = match[0];
  const rawData = match[1] || "";

  /** @type {Record<string, unknown>} */
  let data = {};
  try {
    const parsed = yaml.load(rawData);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      data = parsed;
    }
  } catch {
    data = {};
  }

  return {
    frontMatter,
    data,
    body: markdown.slice(frontMatter.length),
  };
};

/**
 * @param {unknown} value
 * @returns {string}
 */
const normalizeLabel = (value) => {
  if (typeof value !== "string") return "";
  return value.trim();
};

/**
 * @typedef {{
 *   path: string;
 *   label: string;
 *   body: string;
 * }} EditablePage
 */

/** @type {{ repoPath: string; localPath: string; fallbackLabel: string }[]} */
const pageFiles = [
  {
    repoPath: "src/index.md",
    localPath: path.join(__dirname, "..", "index.md"),
    fallbackLabel: "Home",
  },
  {
    repoPath: "src/pages/badges.md",
    localPath: path.join(__dirname, "..", "pages", "badges.md"),
    fallbackLabel: "Badges",
  },
  {
    repoPath: "src/pages/contact.md",
    localPath: path.join(__dirname, "..", "pages", "contact.md"),
    fallbackLabel: "Contact",
  },
  {
    repoPath: "src/pages/flyers.md",
    localPath: path.join(__dirname, "..", "pages", "flyers.md"),
    fallbackLabel: "Flyers",
  },
  {
    repoPath: "src/pages/hotel.md",
    localPath: path.join(__dirname, "..", "pages", "hotel.md"),
    fallbackLabel: "Hotel",
  },
  {
    repoPath: "src/pages/merch.md",
    localPath: path.join(__dirname, "..", "pages", "merch.md"),
    fallbackLabel: "Merch",
  },
  {
    repoPath: "src/pages/sponsor.md",
    localPath: path.join(__dirname, "..", "pages", "sponsor.md"),
    fallbackLabel: "Sponsor",
  },
  {
    repoPath: "src/pages/submit-ideas.md",
    localPath: path.join(__dirname, "..", "pages", "submit-ideas.md"),
    fallbackLabel: "Submit Ideas",
  },
  {
    repoPath: "src/pages/volunteer.md",
    localPath: path.join(__dirname, "..", "pages", "volunteer.md"),
    fallbackLabel: "Volunteer",
  },
];

/**
 * @returns {EditablePage[]}
 */
module.exports = () => {
  return pageFiles.map((page) => {
    const markdown = fs.readFileSync(page.localPath, "utf8");
    const { data, body } = splitFrontMatter(markdown);
    const label = normalizeLabel(data.title) || page.fallbackLabel;
    return {
      path: page.repoPath,
      label,
      body,
    };
  });
};

