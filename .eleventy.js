const markdownIt = require("markdown-it");
const yaml = require("js-yaml");
const fs = require("fs");
const path = require("path");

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

  eleventyConfig.setLibrary("md", md);
  eleventyConfig.addDataExtension("yaml", (contents) => yaml.load(contents));
  eleventyConfig.addDataExtension("yml", (contents) => yaml.load(contents));
  eleventyConfig.addPassthroughCopy({ "src/assets": "assets" });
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

  eleventyConfig.addFilter("asArray", (value) => {
    if (!value) return [];
    return Array.isArray(value) ? value : [value];
  });

  eleventyConfig.addFilter("slugify", (value) => {
    if (!value) return "";
    return value
      .toString()
      .toLowerCase()
      .trim()
      .replace(/['"]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
  });

  eleventyConfig.addFilter("stripLeadingDate", (value) => {
    if (!value) return "";
    return value.toString().replace(/^\d{4}-\d{2}-\d{2}-/, "");
  });

  eleventyConfig.addFilter("uniqueTags", (posts = []) => {
    const set = new Set();
    posts.forEach((post) => {
      const tags = Array.isArray(post?.data?.tags)
        ? post.data.tags
        : post?.data?.tags
          ? [post.data.tags]
          : [];
      tags.forEach((tag) => set.add(tag));
    });
    return Array.from(set)
      .map((tag) => (tag == null ? "" : String(tag)))
      .filter((tag) => tag.length > 0)
      .sort((a, b) => a.localeCompare(b));
  });

  eleventyConfig.addFilter("uniqueScheduleTags", (items = []) => {
    const set = new Set();
    items.forEach((item) => {
      const tags = Array.isArray(item?.tags)
        ? item.tags
        : item?.tags
          ? [item.tags]
          : [];
      tags.forEach((tag) => {
        if (tag != null) set.add(String(tag));
      });
    });
    return Array.from(set)
      .filter((tag) => tag.length > 0)
      .sort((a, b) => a.localeCompare(b));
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

  eleventyConfig.addCollection("news", (collectionApi) => {
    return collectionApi
      .getFilteredByGlob("./src/news/**/*.md")
      .sort((a, b) => b.date - a.date);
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
