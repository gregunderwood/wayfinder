import { brotliDecompressSync } from 'node:zlib';

const HEADER_LENGTH = 48;
const TABLE_COUNT_OFFSET = 12;
const COMPRESSED_LENGTH_OFFSET = 20;
const CUSTOM_TAG = 63;
const CMAP_TAG = 0;
const GLYF_AND_LOCA_TAGS = [10, 11];
const GLYF_AND_LOCA_UNTRANSFORMED = 3;
const SEGMENTED_CMAP_FORMAT = 4;
const END_OF_SEGMENTS = 0xffff;

interface TableEntry {
  tag: number;
  length: number;
}

interface TableDirectory {
  tables: TableEntry[];
  end: number;
}

/** Reads the characters a WOFF2 font maps to a glyph, in order, from its segmented cmap. */
export function readWoff2CodePoints(font: Buffer): number[] {
  return listMappedCodePoints(findSegmentedSubtable(extractCmapTable(font)));
}

function extractCmapTable(font: Buffer): Buffer {
  const { tables, end } = readTableDirectory(font);
  const compressedLength = font.readUInt32BE(COMPRESSED_LENGTH_OFFSET);
  const tableContents = brotliDecompressSync(
    font.subarray(end, end + compressedLength),
  );

  let start = 0;
  for (const { tag, length } of tables) {
    if (tag === CMAP_TAG) {
      return tableContents.subarray(start, start + length);
    }
    start += length;
  }
  throw new Error('The font has no cmap table');
}

function readTableDirectory(font: Buffer): TableDirectory {
  const tableCount = font.readUInt16BE(TABLE_COUNT_OFFSET);
  const tables: TableEntry[] = [];
  let position = HEADER_LENGTH;

  function readVariableLengthNumber(): number {
    let value = 0;
    let byte: number;
    do {
      byte = font.readUInt8(position++);
      value = value * 128 + (byte & 0x7f);
    } while (byte & 0x80);
    return value;
  }

  while (tables.length < tableCount) {
    const flags = font.readUInt8(position++);
    const tag = flags & 0x3f;
    if (tag === CUSTOM_TAG) {
      position += 4;
    }
    const originalLength = readVariableLengthNumber();
    const length = isTransformed(tag, flags >> 6)
      ? readVariableLengthNumber()
      : originalLength;
    tables.push({ tag, length });
  }
  return { tables, end: position };
}

function isTransformed(tag: number, transformVersion: number): boolean {
  return GLYF_AND_LOCA_TAGS.includes(tag)
    ? transformVersion !== GLYF_AND_LOCA_UNTRANSFORMED
    : transformVersion !== 0;
}

function findSegmentedSubtable(cmap: Buffer): Buffer {
  const subtableCount = cmap.readUInt16BE(2);
  for (let index = 0; index < subtableCount; index++) {
    const subtable = cmap.subarray(cmap.readUInt32BE(4 + index * 8 + 4));
    if (subtable.readUInt16BE(0) === SEGMENTED_CMAP_FORMAT) {
      return subtable;
    }
  }
  throw new Error('The font has no segmented cmap');
}

function listMappedCodePoints(subtable: Buffer): number[] {
  const segmentBytes = subtable.readUInt16BE(6);
  const endCodes = 14;
  const startCodes = endCodes + segmentBytes + 2;
  const glyphDeltas = startCodes + segmentBytes;
  const glyphOffsets = glyphDeltas + segmentBytes;

  const codePoints: number[] = [];
  for (let segment = 0; segment < segmentBytes; segment += 2) {
    const start = subtable.readUInt16BE(startCodes + segment);
    const end = subtable.readUInt16BE(endCodes + segment);
    const delta = subtable.readUInt16BE(glyphDeltas + segment);
    const offsetPosition = glyphOffsets + segment;
    const offset = subtable.readUInt16BE(offsetPosition);

    for (let code = start; code <= end && code !== END_OF_SEGMENTS; code++) {
      const glyph =
        offset === 0
          ? (code + delta) & 0xffff
          : subtable.readUInt16BE(offsetPosition + offset + (code - start) * 2);
      if (glyph !== 0) {
        codePoints.push(code);
      }
    }
  }
  return codePoints;
}
