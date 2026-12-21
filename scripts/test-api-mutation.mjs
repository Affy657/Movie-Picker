#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const apiDirectory = join(root, 'apps/api-dotnet');
const outputDirectory = join(root, 'artifacts/stryker');
const dotnetBin = process.platform === 'win32' ? 'dotnet.exe' : 'dotnet';
const strykerArgs = process.argv.slice(2);
const measuresAnotherZone = strykerArgs.some((arg) => arg === '--mutate' || arg === '-m');

function run(command, args, options = {}) {
  const result = spawnSync(command, args, { stdio: 'inherit', ...options });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

rmSync(outputDirectory, { recursive: true, force: true });
run(dotnetBin, ['tool', 'restore'], { cwd: apiDirectory });
const stryker = spawnSync(
  dotnetBin,
  [
    'stryker',
    '--config-file',
    'stryker-config.json',
    '--output',
    outputDirectory,
    '--log-to-file',
    ...strykerArgs,
    ...(measuresAnotherZone ? ['--break-at', '0'] : []),
  ],
  {
    cwd: apiDirectory,
    stdio: 'inherit',
    env: { ...process.env, MutationTestingRun: 'true', DOTNET_ROLL_FORWARD: 'LatestMajor' },
  }
);
if (stryker.status === null) process.exit(1);
if (measuresAnotherZone) process.exit(stryker.status);
run(process.execPath, [join(root, 'scripts/check-mutation-score.mjs')], { cwd: root });
process.exit(stryker.status);
