#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { findOpenCoverReport } from './opencover-report.mjs';

const MINIMUM_LINES = 90;
const MINIMUM_BRANCHES = 78;

const resultsDirectory = resolve(process.argv[2] ?? 'coverage-unit');
const report = findOpenCoverReport(resultsDirectory);
if (!report) {
  console.error(`::error::OpenCover coverage report not found under ${resultsDirectory}`);
  process.exit(1);
}

const summary = /<Summary\s([^>]*)\/>/.exec(readFileSync(report, 'utf8'))?.[1] ?? '';
const read = (attribute) => Number(new RegExp(`${attribute}="([0-9.]+)"`).exec(summary)?.[1] ?? 0);
const lines = read('sequenceCoverage');
const branches = read('branchCoverage');

console.log(`API line coverage:   ${lines}% (threshold ${MINIMUM_LINES}%)`);
console.log(`API branch coverage: ${branches}% (threshold ${MINIMUM_BRANCHES}%)`);

let failed = false;
if (lines < MINIMUM_LINES) {
  console.error(`::error::API line coverage ${lines}% < ${MINIMUM_LINES}% required`);
  failed = true;
}
if (branches < MINIMUM_BRANCHES) {
  console.error(`::error::API branch coverage ${branches}% < ${MINIMUM_BRANCHES}% required`);
  failed = true;
}

process.exit(failed ? 1 : 0);
