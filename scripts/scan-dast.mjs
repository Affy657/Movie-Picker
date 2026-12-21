/**
 * Passive dynamic scan (DAST) of a deployed site with the OWASP ZAP baseline: ZAP spiders the
 * site, reads every answer (headers, cookies, markup, scripts) and reports what a browser-facing
 * attacker would see, without sending a single attack. That is why it may target the staging, and
 * why it never targets the API with its OpenAPI import, which would call every mutating route.
 *
 *   node scripts/scan-dast.mjs [--target https://staging.movie-picker.fr] [-- <zap-baseline.py options>]
 *
 * Run every Monday by `security-scan.yml`, and from a workstation with Docker. Every alert ZAP
 * raises fails the scan unless `dast-rules.tsv` gives it a level, with its reason: an accepted
 * alert is written down, never silently left to WARN. The reports (HTML, JSON, Markdown) land in
 * `artifacts/dast/`. The image is pinned by digest here and nowhere else (`check:tools`). Docker
 * runs without a shell, unlike the gates of `docker-gate.mjs`: a ZAP option such as
 * `-z "-config key=value"` keeps its spaces.
 */
import { copyFileSync, chmodSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { spawnSync } from 'node:child_process';
import { fail, requireDocker } from './docker-gate.mjs';

export const ZAP_IMAGE =
  'zaproxy/zap-stable:2.17.1@sha256:d0fa70b1d435b883ed66ab97f8b50a5406dc75e9fbaeef80a8884293c8f9437c';
export const DEFAULT_TARGET = 'https://staging.movie-picker.fr';
export const RULES_FILE = 'scripts/dast-rules.tsv';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const LEVELS = new Set(['IGNORE', 'INFO', 'WARN', 'FAIL']);
const ZAP_EXIT = {
  1: 'ZAP raised at least one alert at level FAIL',
  2: 'ZAP raised at least one alert at level WARN',
};

export function parseRules(text) {
  const seen = new Set();
  return text
    .split('\n')
    .filter((line) => line.trim() !== '' && !line.startsWith('#'))
    .map((line) => {
      const [id = '', level = '', reason = ''] = line.split('\t');
      if (!/^\d+$/.test(id)) throw new Error(`${RULES_FILE}: "${id}" is not a ZAP alert id.`);
      if (!LEVELS.has(level))
        throw new Error(`${RULES_FILE}: ${id} has the unknown level ${level}.`);
      if (reason.trim() === '') throw new Error(`${RULES_FILE}: ${id} gives no reason.`);
      if (seen.has(id)) throw new Error(`${RULES_FILE}: ${id} is listed twice.`);
      seen.add(id);
      return { id, level, reason };
    });
}

export function zapArguments({ target, reportDir, extra }) {
  return [
    '-v',
    `${reportDir}:/zap/wrk:rw`,
    ZAP_IMAGE,
    'zap-baseline.py',
    '-t',
    target,
    '-c',
    'rules.tsv',
    '-r',
    'report.html',
    '-J',
    'report.json',
    '-w',
    'report.md',
    ...extra,
  ];
}

function options(argv) {
  const separator = argv.indexOf('--');
  const own = separator === -1 ? argv : argv.slice(0, separator);
  const extra = separator === -1 ? [] : argv.slice(separator + 1);
  const targetIndex = own.indexOf('--target');
  const target = targetIndex === -1 ? DEFAULT_TARGET : own[targetIndex + 1];
  return { target, extra };
}

function main() {
  const { target, extra } = options(process.argv.slice(2));
  if (!target?.startsWith('https://')) fail('--target expects an https:// address.');
  parseRules(readFileSync(join(root, RULES_FILE), 'utf8'));
  requireDocker('ZAP runs from its pinned image');
  const reportDir = join(root, 'artifacts', 'dast');
  mkdirSync(reportDir, { recursive: true });
  chmodSync(reportDir, 0o777);
  copyFileSync(join(root, RULES_FILE), join(reportDir, 'rules.tsv'));
  console.log(`ZAP baseline of ${target}, reports in artifacts/dast/`);
  const scan = spawnSync('docker', ['run', '--rm', ...zapArguments({ target, reportDir, extra })], {
    stdio: 'inherit',
  });
  if (scan.status === 0) {
    console.log(`\x1b[32m✓\x1b[0m DAST: ZAP raises no alert on ${target} beyond ${RULES_FILE}.`);
    return;
  }
  const cause = ZAP_EXIT[scan.status] ?? `ZAP stopped with exit code ${scan.status}`;
  fail(
    `DAST: ${cause} (list above, details in artifacts/dast/report.html). Fix it, or give it a level with its reason in ${RULES_FILE}.`
  );
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main();
}
