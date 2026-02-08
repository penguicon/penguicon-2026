const fs = require("fs");
const path = require("path");

/**
 * @param {string} filename
 * @returns {boolean}
 */
const isCarouselImage = (filename) => {
  const extension = path.extname(filename).toLowerCase();
  return extension === ".jpg"
    || extension === ".jpeg"
    || extension === ".png"
    || extension === ".webp"
    || extension === ".avif";
};

/**
 * @param {import("fs").Dirent} entry
 * @returns {boolean}
 */
const isFileEntry = (entry) => {
  return entry.isFile();
};

/**
 * @param {import("fs").Dirent} entry
 * @returns {string}
 */
const entryName = (entry) => {
  return entry.name;
};

/**
 * @param {string} left
 * @param {string} right
 * @returns {number}
 */
const compareFilenames = (left, right) => {
  return left.localeCompare(right, "en", {
    numeric: true,
    sensitivity: "base",
  });
};

/**
 * @param {string} filename
 * @returns {string}
 */
const toPublicUrl = (filename) => {
  return encodeURI(`/assets/images/carousel/${filename}`);
};

/**
 * @returns {string[]}
 */
module.exports = () => {
  const carouselDirectory = path.join(
    __dirname,
    "..",
    "assets",
    "images",
    "carousel",
  );

  if (!fs.existsSync(carouselDirectory)) {
    return [];
  }

  try {
    const entries = fs.readdirSync(carouselDirectory, { withFileTypes: true });
    return entries
      .filter(isFileEntry)
      .map(entryName)
      .filter(isCarouselImage)
      .sort(compareFilenames)
      .map(toPublicUrl);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error.";
    console.warn(`[carouselImages] Unable to load images from ${carouselDirectory} (${message})`);
    return [];
  }
};
