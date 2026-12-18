import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { brotliCompressSync, brotliDecompressSync, constants } from 'node:zlib';

export const CENTERED_FONT_DIRECTORY = 'src/assets/fonts';

export const CENTERED_FONT_FILE = /^\.\/files\/(overpass(?:-mono)?-latin-\d+-normal\.woff2)$/;

export interface VerticalMetrics {
  unitsPerEm: number;
  ascender: number;
  descender: number;
  typoAscender: number;
  typoDescender: number;
  capHeight: number;
}

export interface ServedFontFile {
  file: string;
  source: string;
}

const WOFF2_SIGNATURE = 0x774f4632;
const HEADER_LENGTH = 48;
const ARBITRARY_TAG_INDEX = 63;

const KNOWN_TAGS = [
  'cmap',
  'head',
  'hhea',
  'hmtx',
  'maxp',
  'name',
  'OS/2',
  'post',
  'cvt ',
  'fpgm',
  'glyf',
  'loca',
  'prep',
  'CFF ',
  'VORG',
  'EBDT',
  'EBLC',
  'gasp',
  'hdmx',
  'kern',
  'LTSH',
  'PCLT',
  'VDMX',
  'vhea',
  'vmtx',
  'BASE',
  'GDEF',
  'GPOS',
  'GSUB',
  'EBSC',
  'JSTF',
  'MATH',
  'CBDT',
  'CBLC',
  'COLR',
  'CPAL',
  'SVG ',
  'sbix',
  'acnt',
  'avar',
  'bdat',
  'bloc',
  'bsln',
  'cvar',
  'fdsc',
  'feat',
  'fmtx',
  'fvar',
  'gvar',
  'hsty',
  'just',
  'lcar',
  'mort',
  'morx',
  'opbd',
  'prop',
  'trak',
  'Zapf',
  'Silf',
  'Glat',
  'Gloc',
  'Feat',
  'Sill',
];

const HHEA_ASCENDER = 4;
const HHEA_DESCENDER = 6;
const HEAD_UNITS_PER_EM = 18;
const OS2_TYPO_ASCENDER = 68;
const OS2_TYPO_DESCENDER = 70;
const OS2_CAP_HEIGHT = 88;

interface DecodedWoff2 {
  file: Buffer;
  directoryEnd: number;
  stream: Buffer;
  tables: Map<string, { offset: number; length: number }>;
}

function readBase128(file: Buffer, start: number): { value: number; next: number } {
  let value = 0;
  for (let index = start; index < start + 5; index++) {
    const byte = file.readUInt8(index);
    value = value * 128 + (byte & 0x7f);
    if ((byte & 0x80) === 0) return { value, next: index + 1 };
  }
  throw new Error('Malformed woff2 table directory');
}

function decode(source: Uint8Array): DecodedWoff2 {
  const file = Buffer.from(source);
  if (file.length < HEADER_LENGTH || file.readUInt32BE(0) !== WOFF2_SIGNATURE)
    throw new Error('Not a woff2 font');
  if (file.readUInt32BE(28) !== 0 || file.readUInt32BE(40) !== 0)
    throw new Error('A woff2 font with metadata or private data is not supported');
  const tableCount = file.readUInt16BE(12);
  const compressedLength = file.readUInt32BE(20);
  const entries: { tag: string; length: number }[] = [];
  let cursor = HEADER_LENGTH;
  for (let table = 0; table < tableCount; table++) {
    const flags = file.readUInt8(cursor++);
    const tagIndex = flags & 0x3f;
    const transformVersion = flags >> 6;
    const tag =
      tagIndex === ARBITRARY_TAG_INDEX
        ? file.toString('latin1', cursor, cursor + 4)
        : KNOWN_TAGS[tagIndex];
    if (tag === undefined) throw new Error('Malformed woff2 table directory');
    if (tagIndex === ARBITRARY_TAG_INDEX) cursor += 4;
    const originalLength = readBase128(file, cursor);
    cursor = originalLength.next;
    let length = originalLength.value;
    const isGlyphTable = tag === 'glyf' || tag === 'loca';
    if (isGlyphTable ? transformVersion === 0 : transformVersion !== 0) {
      const transformedLength = readBase128(file, cursor);
      cursor = transformedLength.next;
      length = transformedLength.value;
    }
    entries.push({ tag, length });
  }
  const stream = brotliDecompressSync(file.subarray(cursor, cursor + compressedLength));
  const tables = new Map<string, { offset: number; length: number }>();
  let offset = 0;
  for (const { tag, length } of entries) {
    tables.set(tag, { offset, length });
    offset += length;
  }
  if (offset !== stream.length) throw new Error('Malformed woff2 table data');
  return { file, directoryEnd: cursor, stream, tables };
}

function table(font: DecodedWoff2, tag: string): Buffer {
  const entry = font.tables.get(tag);
  if (!entry) throw new Error(`The font has no ${tag} table`);
  return font.stream.subarray(entry.offset, entry.offset + entry.length);
}

export function fontTables(source: Uint8Array): Map<string, Buffer> {
  const font = decode(source);
  return new Map([...font.tables.keys()].map((tag) => [tag, Buffer.from(table(font, tag))]));
}

export function readVerticalMetrics(source: Uint8Array): VerticalMetrics {
  const font = decode(source);
  const hhea = table(font, 'hhea');
  const os2 = table(font, 'OS/2');
  return {
    unitsPerEm: table(font, 'head').readUInt16BE(HEAD_UNITS_PER_EM),
    ascender: hhea.readInt16BE(HHEA_ASCENDER),
    descender: hhea.readInt16BE(HHEA_DESCENDER),
    typoAscender: os2.readInt16BE(OS2_TYPO_ASCENDER),
    typoDescender: os2.readInt16BE(OS2_TYPO_DESCENDER),
    capHeight: os2.readInt16BE(OS2_CAP_HEIGHT),
  };
}

export function centerOnCapHeight(source: Uint8Array): Buffer {
  const font = decode(source);
  const hhea = table(font, 'hhea');
  const os2 = table(font, 'OS/2');
  const lineHeight = hhea.readInt16BE(HHEA_ASCENDER) - hhea.readInt16BE(HHEA_DESCENDER);
  const capHeight = os2.readInt16BE(OS2_CAP_HEIGHT);
  const ascender = Math.round((lineHeight + capHeight) / 2);
  const descender = ascender - lineHeight;
  hhea.writeInt16BE(ascender, HHEA_ASCENDER);
  hhea.writeInt16BE(descender, HHEA_DESCENDER);
  os2.writeInt16BE(ascender, OS2_TYPO_ASCENDER);
  os2.writeInt16BE(descender, OS2_TYPO_DESCENDER);

  const compressed = brotliCompressSync(font.stream, {
    params: {
      [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_FONT,
      [constants.BROTLI_PARAM_QUALITY]: constants.BROTLI_MAX_QUALITY,
      [constants.BROTLI_PARAM_SIZE_HINT]: font.stream.length,
    },
  });
  const unpadded = font.directoryEnd + compressed.length;
  const output = Buffer.alloc(Math.ceil(unpadded / 4) * 4);
  font.file.copy(output, 0, 0, font.directoryEnd);
  compressed.copy(output, font.directoryEnd);
  output.writeUInt32BE(output.length, 8);
  output.writeUInt32BE(compressed.length, 20);
  return output;
}

const FONTSOURCE_IMPORT = /@import\s+['"](@fontsource\/[^'"]+\.css)['"]/g;
const FONT_FILE_URL = /url\(\.\/files\/([\w-]+\.woff2)\)/g;

export function importedFontFiles(stylesheet: string): ServedFontFile[] {
  const resolveFrom = createRequire(stylesheet);
  const files: ServedFontFile[] = [];
  for (const [, specifier = ''] of readFileSync(stylesheet, 'utf8').matchAll(FONTSOURCE_IMPORT)) {
    const fontStylesheet = resolveFrom.resolve(specifier);
    for (const [, file = ''] of readFileSync(fontStylesheet, 'utf8').matchAll(FONT_FILE_URL))
      files.push({ file, source: path.join(path.dirname(fontStylesheet), 'files', file) });
  }
  return files;
}
