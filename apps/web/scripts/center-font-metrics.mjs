import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import {
  CENTERED_FONT_DIRECTORY,
  centerOnCapHeight,
  importedFontFiles,
} from '../tooling/centeredFontMetrics.ts';

const webRoot = path.resolve(import.meta.dirname, '..');
const target = path.join(webRoot, CENTERED_FONT_DIRECTORY);
mkdirSync(target, { recursive: true });

for (const { file, source } of importedFontFiles(path.join(webRoot, 'src/index.css'))) {
  writeFileSync(path.join(target, file), centerOnCapHeight(readFileSync(source)));
  console.log(`centered ${file}`);
}
