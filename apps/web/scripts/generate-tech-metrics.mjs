import { readFileSync, writeFileSync, readdirSync, statSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mutationFloor, STRYKER_CONFIG } from '../../../scripts/check-mutation-score.mjs';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(scriptDir, '../../..');
const outputDir = join(repoRoot, 'apps/web/src/app/pages/tech/generated');
const outputFile = join(outputDir, 'techMetrics.ts');
const readmeFile = join(repoRoot, 'README.md');
const README_FIGURES_ROW = /^\| [\d ]+ tests \| .* \|$/m;

const SKIPPED_DIRS = new Set(['node_modules', 'bin', 'obj', 'dist', 'coverage', '.git']);

function walk(dir, matches, found = []) {
  if (!existsSync(dir)) return found;
  for (const entry of readdirSync(dir)) {
    if (SKIPPED_DIRS.has(entry)) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, matches, found);
    else if (matches(entry, full)) found.push(full);
  }
  return found;
}

function listDir(dir) {
  return existsSync(dir) ? readdirSync(dir) : [];
}

function readText(file) {
  return existsSync(file) ? readFileSync(file, 'utf8') : '';
}

function countMatches(file, pattern) {
  return (readText(file).match(pattern) ?? []).length;
}

function countIn(files, pattern) {
  return files.reduce((total, file) => total + countMatches(file, pattern), 0);
}

export function publishedReleases(changelog) {
  return (changelog.match(/^## \[\d+\.\d+\.\d+\]/gm) ?? []).length;
}

export function workflowJobs(workflow) {
  const start = workflow.search(/^jobs:$/m);
  if (start === -1) return 0;
  return (workflow.slice(start).match(/^ {2}[a-z][a-z0-9-]*:$/gm) ?? []).length;
}

function withThousandsSeparator(value) {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export function readmeMetricsRow({ testCases, coverageFloor, releases }) {
  const roundedTests = Math.floor(testCases / 100) * 100;
  return [
    `${withThousandsSeparator(roundedTests)} tests`,
    `${coverageFloor} % de couverture exigée`,
    `${withThousandsSeparator(releases)} versions en production`,
    '0 issue SonarCloud',
  ]
    .map((cell) => `| ${cell} `)
    .join('')
    .concat('|');
}

export function withReadmeMetrics(readme, row) {
  if (!README_FIGURES_ROW.test(readme)) {
    throw new Error('README.md has no figures row ("| N tests | ... |") to rewrite');
  }
  return readme.replace(README_FIGURES_ROW, row);
}

export function sonarCoverageFloor(checkSonarSource) {
  return Number(checkSonarSource.match(/^const COVERAGE_FLOOR = (\d+);$/m)?.[1] ?? 0);
}

function computeMetrics() {
  const webSources = walk(join(repoRoot, 'apps/web/src'), (name) => /\.(ts|tsx)$/.test(name));
  const apiSources = walk(join(repoRoot, 'apps/api-dotnet'), (name) => name.endsWith('.cs'));

  const webTests = webSources.filter((file) => /\.test\.tsx?$/.test(file));
  const apiTests = apiSources.filter((file) => file.endsWith('Tests.cs'));

  const xunitCases = (files) =>
    countIn(files, /^\s*\[Fact[\]( ]/gm) + countIn(files, /^\s*\[InlineData/gm);
  const webTestCases = countIn(webTests, /^\s*(?:it|test)(?:\.\w+)?\(/gm);
  const apiTestCases = xunitCases(apiTests);
  const propertyTests = xunitCases(apiTests.filter((file) => file.endsWith('PropertyTests.cs')));
  const integrationTestCases = xunitCases(
    apiTests.filter((file) => file.includes('MoviePicker.Api.IntegrationTests'))
  );
  const e2eTestCases = countIn(
    walk(join(repoRoot, 'e2e'), (name) => name.endsWith('.spec.ts')),
    /^\s*test(?:\.\w+)?\(/gm
  );

  const apiRoot = join(repoRoot, 'apps/api-dotnet/MoviePicker.Api');
  const endpoints = countIn(
    walk(join(apiRoot, 'Controllers'), (name) => name.endsWith('Controller.cs')),
    /\[Http(Get|Post|Put|Patch|Delete)/g
  );
  const ports = walk(join(repoRoot, 'apps/api-dotnet/MoviePicker.Api.Application/Ports'), (name) => /^I[A-Z].*\.cs$/.test(name));
  const useCases = walk(
    join(repoRoot, 'apps/api-dotnet/MoviePicker.Api.Application/UseCases'),
    (name) => /Handler\.cs$/.test(name) && !/^I[A-Z]/.test(name)
  );
  const doubledRepositories = walk(
    join(
      repoRoot,
      'apps/api-dotnet/MoviePicker.Api.TestSupport/Infrastructure/Persistence/InMemory'
    ),
    (name) => /Repository\.cs$/.test(name)
  );
  const dotnetMajor = Number(
    readText(join(apiRoot, 'MoviePicker.Api.csproj')).match(
      /<TargetFramework>net(\d+)\.\d+<\/TargetFramework>/
    )?.[1] ?? 0
  );

  const architectureRules = listDir(join(repoRoot, 'scripts/architecture')).filter((name) =>
    name.endsWith('.test.mjs')
  ).length;

  const ciJobs = workflowJobs(readText(join(repoRoot, '.github/workflows/ci-cd.yml')));
  const apiCoverageLines = Number(
    readText(join(repoRoot, '.github/workflows/ci-cd.yml')).match(
      /API coverage gate \(lines >= (\d+)%/
    )?.[1] ?? 0
  );
  const coverageLines = Number(
    readText(join(repoRoot, 'apps/web/vitest.config.ts')).match(/lines:\s*(\d+)/)?.[1] ?? 0
  );

  const rateLimitPolicies = countMatches(
    join(apiRoot, 'Infrastructure/Web/RateLimitingExtensions.cs'),
    /^\s+new\([A-Za-z]+Policy,/gm
  );

  const infrastructureDir = join(repoRoot, 'apps/api-dotnet/MoviePicker.Api.Infrastructure');
  const collections = new Set();
  for (const file of walk(infrastructureDir, (name) => name.endsWith('.cs'))) {
    const source = readText(file);
    for (const match of source.matchAll(/GetCollection<\w+>\("([a-z_]+)"\)/g)) {
      collections.add(match[1]);
    }
    for (const match of source.matchAll(/const string CollectionName = "([a-z_]+)"/g)) {
      collections.add(match[1]);
    }
  }
  const indexInitializer = readText(
    join(infrastructureDir, 'Persistence/Mongo/MongoIndexInitializer.cs')
  );

  const budgets = JSON.parse(readText(join(repoRoot, 'configs/lighthouse-budgets.json')));
  const webPackage = JSON.parse(readText(join(repoRoot, 'apps/web/package.json')));
  const dependencyMajor = (name) => {
    const range = webPackage.dependencies?.[name] ?? webPackage.devDependencies?.[name] ?? '';
    return Number(range.replace(/^[^\d]*/, '').split('.')[0]);
  };

  const metrics = {
    testCases: webTestCases + apiTestCases + e2eTestCases,
    integrationTestCases,
    endpoints,
    releases: publishedReleases(readText(join(repoRoot, 'CHANGELOG.md'))),
    dotnetMajor,
    reactMajor: dependencyMajor('react'),
    typescriptMajor: dependencyMajor('typescript'),
    viteMajor: dependencyMajor('vite'),
    useCases: useCases.length,
    ports: ports.length,
    doubledRepositories: doubledRepositories.length,
    architectureRules,
    mongoCollections: collections.size,
    mongoIndexes: (indexInitializer.match(/new CreateIndexModel</g) ?? []).length,
    ttlIndexes: (indexInitializer.match(/ExpireAfter =/g) ?? []).length,
    uniqueIndexes: (indexInitializer.match(/Unique = true/g) ?? []).length,
    ciJobs,
    coverageLines,
    apiCoverageLines,
    lighthousePages: (
      readText(join(repoRoot, 'scripts/lighthouse-run.mjs')).match(/^\s*\{ path: '/gm) ?? []
    ).length,
    lighthouseAccessibility: budgets.minimumScores.accessibility,
    rateLimitPolicies,
    mutationScoreFloor: mutationFloor(JSON.parse(readText(STRYKER_CONFIG))),
    propertyTests,
  };
  for (const [name, value] of Object.entries(metrics)) {
    if (!Number.isFinite(value) || value === 0) throw new Error(`empty measurement: ${name}`);
  }
  return metrics;
}

function writeReadmeFigures() {
  const metrics = computeMetrics();
  const coverageFloor = sonarCoverageFloor(readText(join(repoRoot, 'scripts/check-sonar.mjs')));
  if (coverageFloor === 0) throw new Error('empty measurement: coverageFloor');
  const row = readmeMetricsRow({ ...metrics, coverageFloor });
  writeFileSync(readmeFile, withReadmeMetrics(readText(readmeFile), row), 'utf8');
  process.stdout.write(`readme figures -> ${row}\n`);
}

function main() {
  if (process.argv.includes('--readme')) {
    writeReadmeFigures();
    return;
  }
  const metrics = computeMetrics();
  const buildDate = new Date().toISOString().slice(0, 10);

  const body = `// Generated by apps/web/scripts/generate-tech-metrics.mjs, do not edit by hand.

export const TECH_METRICS = {
${Object.entries(metrics)
  .map(([key, value]) => `  ${key}: ${value},`)
  .join('\n')}
} as const;

export const TECH_METRICS_BUILD_DATE = '${buildDate}';
`;

  mkdirSync(outputDir, { recursive: true });
  writeFileSync(outputFile, body, 'utf8');

  process.stdout.write(`tech metrics -> ${outputFile}\n`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
