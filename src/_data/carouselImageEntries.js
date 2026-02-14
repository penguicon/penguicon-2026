const fs = require("fs");
const path = require("path");
const carouselImages = require("./carouselImages.js");

const PNG_SIGNATURE = Buffer.from([
  0x89,
  0x50,
  0x4e,
  0x47,
  0x0d,
  0x0a,
  0x1a,
  0x0a,
]);
const SOF_MARKERS = new Set([
  0xc0,
  0xc1,
  0xc2,
  0xc3,
  0xc5,
  0xc6,
  0xc7,
  0xc9,
  0xca,
  0xcb,
  0xcd,
  0xce,
  0xcf,
]);
const CAROUSEL_PUBLIC_PREFIX = "/assets/images/carousel/";

/**
 * @typedef {{
 *   width: number;
 *   height: number;
 * }} ImageDimensions
 */

/**
 * @typedef {{
 *   src: string;
 *   width: number;
 *   height: number;
 * }} CarouselImageEntry
 */

/**
 * @param {number} width
 * @param {number} height
 * @returns {ImageDimensions | null}
 */
const normalizeDimensions = (width, height) => {
  if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
  if (width <= 0 || height <= 0) return null;
  return {
    width,
    height,
  };
};

/**
 * @param {Buffer} buffer
 * @returns {ImageDimensions | null}
 */
const parsePngDimensions = (buffer) => {
  if (buffer.length < 24) return null;
  if (!buffer.subarray(0, 8).equals(PNG_SIGNATURE)) return null;
  if (buffer.toString("ascii", 12, 16) !== "IHDR") return null;
  const width = buffer.readUInt32BE(16);
  const height = buffer.readUInt32BE(20);
  return normalizeDimensions(width, height);
};

/**
 * @param {Buffer} buffer
 * @returns {ImageDimensions | null}
 */
const parseJpegDimensions = (buffer) => {
  if (buffer.length < 4) return null;
  if (buffer[0] !== 0xff || buffer[1] !== 0xd8) return null;

  let offset = 2;
  while (offset + 1 < buffer.length) {
    if (buffer[offset] !== 0xff) {
      offset += 1;
      continue;
    }

    while (offset < buffer.length && buffer[offset] === 0xff) {
      offset += 1;
    }
    if (offset >= buffer.length) break;

    const marker = buffer[offset];
    offset += 1;

    if (marker === 0xd9 || marker === 0xda) break;
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;

    if (offset + 2 > buffer.length) break;
    const segmentLength = buffer.readUInt16BE(offset);
    if (segmentLength < 2) break;

    if (SOF_MARKERS.has(marker)) {
      if (offset + 7 > buffer.length) break;
      const height = buffer.readUInt16BE(offset + 3);
      const width = buffer.readUInt16BE(offset + 5);
      return normalizeDimensions(width, height);
    }

    offset += segmentLength;
  }

  return null;
};

/**
 * @param {Buffer} buffer
 * @param {number} offset
 * @returns {number}
 */
const readUInt24LE = (buffer, offset) => {
  return buffer[offset] + (buffer[offset + 1] << 8) + (buffer[offset + 2] << 16);
};

/**
 * @param {Buffer} buffer
 * @returns {ImageDimensions | null}
 */
const parseWebpDimensions = (buffer) => {
  if (buffer.length < 16) return null;
  if (buffer.toString("ascii", 0, 4) !== "RIFF") return null;
  if (buffer.toString("ascii", 8, 12) !== "WEBP") return null;

  let offset = 12;
  while (offset + 8 <= buffer.length) {
    const chunkType = buffer.toString("ascii", offset, offset + 4);
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const chunkDataOffset = offset + 8;
    const chunkDataEnd = chunkDataOffset + chunkSize;
    if (chunkDataEnd > buffer.length) break;

    if (chunkType === "VP8X" && chunkSize >= 10 && chunkDataOffset + 10 <= buffer.length) {
      const width = readUInt24LE(buffer, chunkDataOffset + 4) + 1;
      const height = readUInt24LE(buffer, chunkDataOffset + 7) + 1;
      const dimensions = normalizeDimensions(width, height);
      if (dimensions) return dimensions;
    }

    if (chunkType === "VP8 " && chunkSize >= 10 && chunkDataOffset + 10 <= buffer.length) {
      if (
        buffer[chunkDataOffset + 3] === 0x9d
        && buffer[chunkDataOffset + 4] === 0x01
        && buffer[chunkDataOffset + 5] === 0x2a
      ) {
        const width = buffer.readUInt16LE(chunkDataOffset + 6) & 0x3fff;
        const height = buffer.readUInt16LE(chunkDataOffset + 8) & 0x3fff;
        const dimensions = normalizeDimensions(width, height);
        if (dimensions) return dimensions;
      }
    }

    if (chunkType === "VP8L" && chunkSize >= 5 && chunkDataOffset + 5 <= buffer.length) {
      if (buffer[chunkDataOffset] === 0x2f) {
        const bits = (
          buffer[chunkDataOffset + 1]
          | (buffer[chunkDataOffset + 2] << 8)
          | (buffer[chunkDataOffset + 3] << 16)
          | (buffer[chunkDataOffset + 4] << 24)
        ) >>> 0;
        const width = (bits & 0x3fff) + 1;
        const height = ((bits >>> 14) & 0x3fff) + 1;
        const dimensions = normalizeDimensions(width, height);
        if (dimensions) return dimensions;
      }
    }

    offset = chunkDataEnd + (chunkSize % 2);
  }

  return null;
};

/**
 * @param {string} absolutePath
 * @returns {ImageDimensions | null}
 */
const readImageDimensions = (absolutePath) => {
  let fileBuffer;
  try {
    fileBuffer = fs.readFileSync(absolutePath);
  } catch {
    return null;
  }

  const extension = path.extname(absolutePath).toLowerCase();
  if (extension === ".jpg" || extension === ".jpeg") {
    return parseJpegDimensions(fileBuffer);
  }
  if (extension === ".png") {
    return parsePngDimensions(fileBuffer);
  }
  if (extension === ".webp") {
    return parseWebpDimensions(fileBuffer);
  }

  return null;
};

/**
 * @param {string} imageUrl
 * @returns {string}
 */
const filenameFromImageUrl = (imageUrl) => {
  if (!imageUrl.startsWith(CAROUSEL_PUBLIC_PREFIX)) return "";
  const encodedName = imageUrl.slice(CAROUSEL_PUBLIC_PREFIX.length);
  try {
    return decodeURIComponent(encodedName);
  } catch {
    return encodedName;
  }
};

/**
 * @param {string} carouselDirectory
 * @param {string} src
 * @returns {CarouselImageEntry}
 */
const toCarouselImageEntry = (carouselDirectory, src) => {
  const filename = filenameFromImageUrl(src);
  if (!filename) {
    return {
      src,
      width: 0,
      height: 0,
    };
  }

  const absolutePath = path.join(carouselDirectory, filename);
  const dimensions = readImageDimensions(absolutePath);
  return {
    src,
    width: dimensions?.width ?? 0,
    height: dimensions?.height ?? 0,
  };
};

/**
 * @returns {CarouselImageEntry[]}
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

  const imageUrls = carouselImages();
  return imageUrls.map((src) => toCarouselImageEntry(carouselDirectory, src));
};
