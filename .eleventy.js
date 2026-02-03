const markdownIt = require("markdown-it");

module.exports = function (eleventyConfig) {
  const md = markdownIt({
    html: true,
    breaks: true,
    linkify: true,
  });

  eleventyConfig.setLibrary("md", md);
  eleventyConfig.addPassthroughCopy({ "src/assets": "assets" });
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
