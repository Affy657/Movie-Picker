import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CENTERED_FONT_DIRECTORY,
  CENTERED_FONT_FILE,
  centerOnCapHeight,
  fontTables,
  importedFontFiles,
  readVerticalMetrics,
} from './centeredFontMetrics';

const webRoot = path.resolve(import.meta.dirname, '..');
const regularSource = readFileSync(
  path.join(webRoot, 'node_modules/@fontsource/overpass/files/overpass-latin-400-normal.woff2')
);

describe('readVerticalMetrics', () => {
  it('reads the line and capital metrics of a woff2 font', () => {
    expect(readVerticalMetrics(regularSource)).toEqual({
      unitsPerEm: 2000,
      ascender: 1766,
      descender: -766,
      typoAscender: 1766,
      typoDescender: -766,
      capHeight: 1400,
    });
  });

  it('refuses a file that is not a woff2 font', () => {
    expect(() => readVerticalMetrics(Buffer.from('not a font at all, just some text'))).toThrow(
      /woff2/
    );
  });
});

describe('centerOnCapHeight', () => {
  const centered = centerOnCapHeight(regularSource);
  const metrics = readVerticalMetrics(centered);

  it('puts the middle of the line on the middle of the capitals', () => {
    expect(metrics.ascender + metrics.descender).toBe(metrics.capHeight);
    expect(metrics.typoAscender + metrics.typoDescender).toBe(metrics.capHeight);
  });

  it('keeps the height of the line', () => {
    expect(metrics.ascender - metrics.descender).toBe(1766 + 766);
    expect(metrics.typoAscender - metrics.typoDescender).toBe(1766 + 766);
  });

  it('leaves every glyph and every other table untouched', () => {
    const before = fontTables(regularSource);
    const after = fontTables(centered);
    expect([...after.keys()]).toEqual([...before.keys()]);
    for (const [tag, data] of before) {
      if (tag === 'hhea' || tag === 'OS/2') continue;
      expect(Buffer.compare(after.get(tag)!, data), tag).toBe(0);
    }
  });

  it('gives the same font back when it is already centred', () => {
    expect(
      Buffer.compare(
        fontTables(centerOnCapHeight(centered)).get('hhea')!,
        fontTables(centered).get('hhea')!
      )
    ).toBe(0);
  });
});

describe('the fonts the application serves', () => {
  const served = importedFontFiles(path.join(webRoot, 'src/index.css'));

  it('finds every font file the stylesheet imports', () => {
    expect(served.map((font) => font.file)).toEqual([
      'overpass-latin-400-normal.woff2',
      'overpass-latin-500-normal.woff2',
      'overpass-latin-600-normal.woff2',
      'overpass-latin-700-normal.woff2',
      'overpass-latin-800-normal.woff2',
      'overpass-mono-latin-400-normal.woff2',
      'overpass-mono-latin-700-normal.woff2',
    ]);
  });

  it.each(served)('serves $file centred, built from the installed font', ({ file, source }) => {
    expect(`./files/${file}`).toMatch(CENTERED_FONT_FILE);
    const vendored = readFileSync(path.join(webRoot, CENTERED_FONT_DIRECTORY, file));
    const expected = fontTables(centerOnCapHeight(readFileSync(source)));
    const actual = fontTables(vendored);
    expect([...actual.keys()]).toEqual([...expected.keys()]);
    for (const [tag, data] of expected) expect(Buffer.compare(actual.get(tag)!, data), tag).toBe(0);
  });
});
