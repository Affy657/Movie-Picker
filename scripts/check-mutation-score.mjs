#!/usr/bin/env node
import { appendFileSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const STRYKER_CONFIG = join(root, 'apps/api-dotnet/stryker-config.json');
export const DEFAULT_REPORT = join(root, 'artifacts/stryker/reports/mutation-report.json');
export const RAISE_MARGIN = 2;

const DETECTED = new Set(['Killed', 'Timeout']);
const UNDETECTED = new Set(['Survived', 'NoCoverage']);

export function mutationScore(report) {
  let detected = 0;
  let undetected = 0;
  for (const file of Object.values(report.files ?? {})) {
    for (const mutant of file.mutants ?? []) {
      if (DETECTED.has(mutant.status)) detected += 1;
      else if (UNDETECTED.has(mutant.status)) undetected += 1;
    }
  }
  const tested = detected + undetected;
  return { detected, undetected, score: tested === 0 ? null : (detected / tested) * 100 };
}

export function mutationFloor(config) {
  const floor = config['stryker-config']?.thresholds?.break;
  if (!Number.isInteger(floor) || floor <= 0) {
    throw new Error('stryker-config.json carries no thresholds.break above 0');
  }
  return floor;
}

export function verdict({ score }, floor) {
  if (score === null)
    return { failed: true, message: '::error::No mutant was tested: is the report empty?' };
  const rounded = score.toFixed(2);
  if (score < floor) {
    return {
      failed: true,
      message: `::error::Domain mutation score ${rounded}% < ${floor}% required`,
    };
  }
  if (Math.floor(score) >= floor + RAISE_MARGIN) {
    return {
      failed: false,
      message: `::notice::Domain mutation score ${rounded}% is ${RAISE_MARGIN} points above the floor: raise thresholds.break of apps/api-dotnet/stryker-config.json to ${Math.floor(score)}`,
    };
  }
  return { failed: false, message: null };
}

function main() {
  const reportPath = resolve(process.argv[2] ?? DEFAULT_REPORT);
  const floor = mutationFloor(JSON.parse(readFileSync(STRYKER_CONFIG, 'utf8')));
  const result = mutationScore(JSON.parse(readFileSync(reportPath, 'utf8')));
  const line = `Domain mutation score: ${result.score === null ? 'none' : result.score.toFixed(2)}% (${result.detected} mutants killed, ${result.undetected} survived or uncovered, floor ${floor}%)`;
  console.log(line);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${line}\n`);
  const { failed, message } = verdict(result, floor);
  if (message) (failed ? console.error : console.log)(message);
  process.exit(failed ? 1 : 0);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
