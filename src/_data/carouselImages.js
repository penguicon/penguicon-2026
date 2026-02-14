const fs = require("fs");
const path = require("path");

const JPEG_START_MARKER = 0xd8;
const JPEG_END_MARKER = 0xd9;
const JPEG_SCAN_START_MARKER = 0xda;
const EXIF_APP1_MARKER = 0xe1;
const EXIF_HEADER = "Exif\0\0";
const TIFF_LITTLE_ENDIAN = "II";
const TIFF_BIG_ENDIAN = "MM";
const TIFF_MAGIC = 42;
const IFD_ENTRY_SIZE = 12;
const TAG_EXIF_IFD_POINTER = 0x8769;
const TAG_DATETIME = 0x0132;
const TAG_DATETIME_ORIGINAL = 0x9003;
const TAG_DATETIME_DIGITIZED = 0x9004;
const TYPE_ASCII = 2;
const TYPE_SHORT = 3;
const TYPE_LONG = 4;

/**
 * @typedef {{
 *   filename: string;
 *   captureTimestamp: number | null;
 * }} CarouselImageRecord
 */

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
 * @param {string} filename
 * @returns {boolean}
 */
const supportsExifCaptureDate = (filename) => {
  const extension = path.extname(filename).toLowerCase();
  return extension === ".jpg" || extension === ".jpeg";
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
 * @param {CarouselImageRecord} left
 * @param {CarouselImageRecord} right
 * @returns {number}
 */
const compareByCaptureDateDescending = (left, right) => {
  const leftHasTimestamp = typeof left.captureTimestamp === "number";
  const rightHasTimestamp = typeof right.captureTimestamp === "number";

  if (leftHasTimestamp && rightHasTimestamp) {
    if (left.captureTimestamp !== right.captureTimestamp) {
      return right.captureTimestamp - left.captureTimestamp;
    }
    return compareFilenames(left.filename, right.filename);
  }

  if (leftHasTimestamp && !rightHasTimestamp) return -1;
  if (!leftHasTimestamp && rightHasTimestamp) return 1;

  return compareFilenames(left.filename, right.filename);
};

/**
 * @param {string} filename
 * @returns {string}
 */
const toPublicUrl = (filename) => {
  return encodeURI(`/assets/images/carousel/${filename}`);
};

/**
 * @param {Buffer} buffer
 * @param {number} offset
 * @param {number} length
 * @returns {boolean}
 */
const hasRange = (buffer, offset, length) => {
  return offset >= 0 && length >= 0 && offset + length <= buffer.length;
};

/**
 * @param {Buffer} buffer
 * @param {number} offset
 * @param {boolean} littleEndian
 * @returns {number | null}
 */
const readUInt16At = (buffer, offset, littleEndian) => {
  if (!hasRange(buffer, offset, 2)) return null;
  return littleEndian
    ? buffer.readUInt16LE(offset)
    : buffer.readUInt16BE(offset);
};

/**
 * @param {Buffer} buffer
 * @param {number} offset
 * @param {boolean} littleEndian
 * @returns {number | null}
 */
const readUInt32At = (buffer, offset, littleEndian) => {
  if (!hasRange(buffer, offset, 4)) return null;
  return littleEndian
    ? buffer.readUInt32LE(offset)
    : buffer.readUInt32BE(offset);
};

/**
 * @param {Buffer} buffer
 * @param {number} tiffStart
 * @param {number} ifdOffset
 * @param {number} tagId
 * @param {boolean} littleEndian
 * @returns {number | null}
 */
const findIfdEntryOffset = (buffer, tiffStart, ifdOffset, tagId, littleEndian) => {
  const ifdStart = tiffStart + ifdOffset;
  const entryCount = readUInt16At(buffer, ifdStart, littleEndian);
  if (entryCount === null) return null;

  const entriesStart = ifdStart + 2;
  for (let index = 0; index < entryCount; index += 1) {
    const entryOffset = entriesStart + index * IFD_ENTRY_SIZE;
    if (!hasRange(buffer, entryOffset, IFD_ENTRY_SIZE)) return null;

    const entryTag = readUInt16At(buffer, entryOffset, littleEndian);
    if (entryTag === null) return null;
    if (entryTag === tagId) return entryOffset;
  }

  return null;
};

/**
 * @param {Buffer} buffer
 * @param {number} tiffStart
 * @param {number} ifdOffset
 * @param {number} tagId
 * @param {boolean} littleEndian
 * @returns {string}
 */
const readAsciiTagFromIfd = (buffer, tiffStart, ifdOffset, tagId, littleEndian) => {
  const entryOffset = findIfdEntryOffset(buffer, tiffStart, ifdOffset, tagId, littleEndian);
  if (entryOffset === null) return "";

  const type = readUInt16At(buffer, entryOffset + 2, littleEndian);
  const count = readUInt32At(buffer, entryOffset + 4, littleEndian);
  if (type !== TYPE_ASCII || count === null || count <= 0) return "";

  const valueOffset = entryOffset + 8;
  if (count <= 4) {
    if (!hasRange(buffer, valueOffset, count)) return "";
    return buffer
      .subarray(valueOffset, valueOffset + count)
      .toString("ascii")
      .replace(/\0+$/g, "")
      .trim();
  }

  const relativeOffset = readUInt32At(buffer, valueOffset, littleEndian);
  if (relativeOffset === null) return "";

  const absoluteOffset = tiffStart + relativeOffset;
  if (!hasRange(buffer, absoluteOffset, count)) return "";
  return buffer
    .subarray(absoluteOffset, absoluteOffset + count)
    .toString("ascii")
    .replace(/\0+$/g, "")
    .trim();
};

/**
 * @param {Buffer} buffer
 * @param {number} tiffStart
 * @param {number} ifdOffset
 * @param {number} tagId
 * @param {boolean} littleEndian
 * @returns {number | null}
 */
const readSingleNumericTagFromIfd = (buffer, tiffStart, ifdOffset, tagId, littleEndian) => {
  const entryOffset = findIfdEntryOffset(buffer, tiffStart, ifdOffset, tagId, littleEndian);
  if (entryOffset === null) return null;

  const type = readUInt16At(buffer, entryOffset + 2, littleEndian);
  const count = readUInt32At(buffer, entryOffset + 4, littleEndian);
  if (type === null || count !== 1) return null;

  if (type === TYPE_LONG) {
    return readUInt32At(buffer, entryOffset + 8, littleEndian);
  }

  if (type === TYPE_SHORT) {
    return readUInt16At(buffer, entryOffset + 8, littleEndian);
  }

  return null;
};

/**
 * @param {string} value
 * @returns {number | null}
 */
const parseExifDateTime = (value) => {
  const match = /^(\d{4}):(\d{2}):(\d{2})\s+(\d{2}):(\d{2}):(\d{2})$/.exec(value);
  if (!match) return null;

  const year = Number.parseInt(match[1], 10);
  const month = Number.parseInt(match[2], 10);
  const day = Number.parseInt(match[3], 10);
  const hour = Number.parseInt(match[4], 10);
  const minute = Number.parseInt(match[5], 10);
  const second = Number.parseInt(match[6], 10);

  if (!Number.isFinite(year) || year < 1) return null;
  if (!Number.isFinite(month) || month < 1 || month > 12) return null;
  if (!Number.isFinite(day) || day < 1 || day > 31) return null;
  if (!Number.isFinite(hour) || hour < 0 || hour > 23) return null;
  if (!Number.isFinite(minute) || minute < 0 || minute > 59) return null;
  if (!Number.isFinite(second) || second < 0 || second > 59) return null;

  const timestamp = Date.UTC(year, month - 1, day, hour, minute, second, 0);
  return Number.isFinite(timestamp) ? timestamp : null;
};

/**
 * @param {Buffer} buffer
 * @param {number} tiffStart
 * @returns {number | null}
 */
const parseExifTimestampFromTiff = (buffer, tiffStart) => {
  if (!hasRange(buffer, tiffStart, 8)) return null;

  const byteOrder = buffer.toString("ascii", tiffStart, tiffStart + 2);
  const littleEndian = byteOrder === TIFF_LITTLE_ENDIAN
    ? true
    : byteOrder === TIFF_BIG_ENDIAN
      ? false
      : null;
  if (littleEndian === null) return null;

  const magic = readUInt16At(buffer, tiffStart + 2, littleEndian);
  if (magic !== TIFF_MAGIC) return null;

  const ifd0Offset = readUInt32At(buffer, tiffStart + 4, littleEndian);
  if (ifd0Offset === null) return null;

  /** @type {string[]} */
  const dateCandidates = [];

  const exifIfdOffset = readSingleNumericTagFromIfd(
    buffer,
    tiffStart,
    ifd0Offset,
    TAG_EXIF_IFD_POINTER,
    littleEndian,
  );

  if (typeof exifIfdOffset === "number") {
    const original = readAsciiTagFromIfd(
      buffer,
      tiffStart,
      exifIfdOffset,
      TAG_DATETIME_ORIGINAL,
      littleEndian,
    );
    if (original) dateCandidates.push(original);

    const digitized = readAsciiTagFromIfd(
      buffer,
      tiffStart,
      exifIfdOffset,
      TAG_DATETIME_DIGITIZED,
      littleEndian,
    );
    if (digitized) dateCandidates.push(digitized);
  }

  const dateTime = readAsciiTagFromIfd(
    buffer,
    tiffStart,
    ifd0Offset,
    TAG_DATETIME,
    littleEndian,
  );
  if (dateTime) dateCandidates.push(dateTime);

  for (let index = 0; index < dateCandidates.length; index += 1) {
    const parsed = parseExifDateTime(dateCandidates[index]);
    if (parsed !== null) return parsed;
  }

  return null;
};

/**
 * @param {string} absolutePath
 * @returns {number | null}
 */
const readJpegCaptureTimestamp = (absolutePath) => {
  let fileBuffer;
  try {
    fileBuffer = fs.readFileSync(absolutePath);
  } catch {
    return null;
  }

  if (!hasRange(fileBuffer, 0, 2)) return null;
  if (fileBuffer[0] !== 0xff || fileBuffer[1] !== JPEG_START_MARKER) {
    return null;
  }

  let offset = 2;
  while (offset + 4 <= fileBuffer.length) {
    if (fileBuffer[offset] !== 0xff) {
      offset += 1;
      continue;
    }

    let markerOffset = offset;
    while (hasRange(fileBuffer, markerOffset, 1) && fileBuffer[markerOffset] === 0xff) {
      markerOffset += 1;
    }
    if (!hasRange(fileBuffer, markerOffset, 1)) return null;

    const marker = fileBuffer[markerOffset];
    if (marker === JPEG_SCAN_START_MARKER || marker === JPEG_END_MARKER) {
      break;
    }

    const segmentLength = readUInt16At(fileBuffer, markerOffset + 1, false);
    if (segmentLength === null || segmentLength < 2) {
      break;
    }

    const segmentPayloadOffset = markerOffset + 3;
    const segmentPayloadLength = segmentLength - 2;
    if (!hasRange(fileBuffer, segmentPayloadOffset, segmentPayloadLength)) {
      break;
    }

    if (marker === EXIF_APP1_MARKER && segmentPayloadLength >= EXIF_HEADER.length) {
      const header = fileBuffer.toString(
        "ascii",
        segmentPayloadOffset,
        segmentPayloadOffset + EXIF_HEADER.length,
      );
      if (header === EXIF_HEADER) {
        const tiffStart = segmentPayloadOffset + EXIF_HEADER.length;
        const timestamp = parseExifTimestampFromTiff(fileBuffer, tiffStart);
        if (timestamp !== null) {
          return timestamp;
        }
      }
    }

    offset = segmentPayloadOffset + segmentPayloadLength;
  }

  return null;
};

/**
 * @param {string} carouselDirectory
 * @param {string} filename
 * @returns {number | null}
 */
const resolveCaptureTimestamp = (carouselDirectory, filename) => {
  const absolutePath = path.join(carouselDirectory, filename);

  if (supportsExifCaptureDate(filename)) {
    const exifTimestamp = readJpegCaptureTimestamp(absolutePath);
    if (exifTimestamp !== null) return exifTimestamp;
  }

  return null;
};

/**
 * @param {string} carouselDirectory
 * @param {string} filename
 * @returns {CarouselImageRecord}
 */
const toCarouselImageRecord = (carouselDirectory, filename) => {
  return {
    filename,
    captureTimestamp: resolveCaptureTimestamp(carouselDirectory, filename),
  };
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
      .map((filename) => toCarouselImageRecord(carouselDirectory, filename))
      .sort(compareByCaptureDateDescending)
      .map((record) => toPublicUrl(record.filename));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error.";
    console.warn(`[carouselImages] Unable to load images from ${carouselDirectory} (${message})`);
    return [];
  }
};
