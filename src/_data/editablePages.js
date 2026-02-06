const fs = require("fs");
const path = require("path");
const yaml = require("js-yaml");

const editablePagesConfigPath = path.join(__dirname, "editablePagesConfig.json");
const repoRoot = path.join(__dirname, "..", "..");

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

/**
 * @typedef {{
 *   repoPath: string;
 *   fallbackLabel: string;
 * }} EditablePageConfig
 */

/**
 * @returns {EditablePageConfig[]}
 */
const loadPageConfig = () => {
  try {
    const rawConfig = fs.readFileSync(editablePagesConfigPath, "utf8");
    const parsed = JSON.parse(rawConfig);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .map((item) => {
        if (!item || typeof item !== "object" || Array.isArray(item)) return null;
        const record = /** @type {Record<string, unknown>} */ (item);
        const repoPath = typeof record.repoPath === "string" ? record.repoPath.trim() : "";
        const fallbackLabel = typeof record.fallbackLabel === "string" ? record.fallbackLabel.trim() : "";
        if (!repoPath) return null;
        return { repoPath, fallbackLabel };
      })
      .filter((item) => Boolean(item));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error.";
    console.warn(`[editablePages] Unable to read config: ${editablePagesConfigPath} (${message})`);
    return [];
  }
};

/**
 * @returns {EditablePage[]}
 */
module.exports = () => {
  const pageFiles = loadPageConfig().map((page) => ({
    repoPath: page.repoPath,
    localPath: path.join(repoRoot, page.repoPath),
    fallbackLabel: page.fallbackLabel || page.repoPath,
  }));

  return pageFiles
    .map((page) => {
      try {
        const markdown = fs.readFileSync(page.localPath, "utf8");
        const { data, body } = splitFrontMatter(markdown);
        const label = normalizeLabel(data.title) || page.fallbackLabel;
        return {
          path: page.repoPath,
          label,
          body,
        };
      } catch (error) {
        if (error && typeof error === "object" && "code" in error && error.code === "ENOENT") {
          console.warn(`[editablePages] Config references missing page: ${page.repoPath}`);
          return null;
        }
        throw error;
      }
    })
    .filter((page) => Boolean(page));
};
