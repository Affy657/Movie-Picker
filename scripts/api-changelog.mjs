#!/usr/bin/env node
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';
import { CONTRACT, tagFetchArgs } from './check-contract-compat.mjs';

const root = resolve(import.meta.dirname, '..');
export const API_CHANGELOG = 'apps/web/src/app/pages/apiDocs/generated/apiChangelog.json';
const METHODS = ['get', 'put', 'post', 'delete', 'patch'];
const PUBLIC_PATH = /^\/(api\/v1\/|health)/;
const INTERNAL_PATH = /\/(scheduler|kofi|admin)(\/|$)/;

function propertyName(member) {
  const { name } = member;
  return ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name)
    ? name.text
    : name.getText();
}

function propertiesOf(node) {
  if (!node || !ts.isTypeLiteralNode(node)) return [];
  return node.members.filter((member) => ts.isPropertySignature(member));
}

function interfaceProperties(source, name) {
  const declaration = source.statements.find(
    (statement) => ts.isInterfaceDeclaration(statement) && statement.name.text === name
  );
  return declaration ? declaration.members.filter((member) => ts.isPropertySignature(member)) : [];
}

function isOperation(member) {
  return (
    member &&
    METHODS.includes(propertyName(member)) &&
    member.type?.kind !== ts.SyntaxKind.NeverKeyword &&
    !member.questionToken
  );
}

const byText = (left, right) => left.localeCompare(right, 'en');

export function apiShape(text) {
  const source = ts.createSourceFile(CONTRACT, text, ts.ScriptTarget.Latest, true);
  const routes = interfaceProperties(source, 'paths')
    .filter(
      (path) => PUBLIC_PATH.test(propertyName(path)) && !INTERNAL_PATH.test(propertyName(path))
    )
    .flatMap((path) =>
      propertiesOf(path.type)
        .filter(isOperation)
        .map((operation) => `${propertyName(operation).toUpperCase()} ${propertyName(path)}`)
    )
    .sort(byText);
  const schemasMember = interfaceProperties(source, 'components').find(
    (member) => propertyName(member) === 'schemas'
  );
  const schemas = Object.fromEntries(
    propertiesOf(schemasMember?.type)
      .map((schema) => [
        propertyName(schema),
        propertiesOf(schema.type).map(propertyName).sort(byText),
      ])
      .sort(([left], [right]) => byText(left, right))
  );
  return { routes, schemas };
}

function fieldKeys(shape) {
  return Object.entries(shape.schemas).flatMap(([schema, fields]) =>
    fields.map((field) => `${schema} ${field}`)
  );
}

function lifespans(presence) {
  const spans = new Map();
  presence.forEach((items, index) => {
    for (const item of items) {
      if (!spans.has(item)) spans.set(item, { added: index, removed: null });
    }
  });
  const latest = new Set(presence.at(-1));
  for (const [item, span] of spans) {
    if (latest.has(item)) continue;
    const absentAt = presence.findIndex(
      (items, index) => index > span.added && !items.includes(item)
    );
    span.removed = absentAt;
  }
  return spans;
}

function itemsAt(spans, index, moment) {
  return [...spans]
    .filter(([, span]) => span[moment] === index)
    .map(([item]) => item)
    .sort(byText);
}

function groupedFields(keys) {
  const bySchema = new Map();
  for (const key of keys) {
    const [schema, field] = key.split(' ');
    bySchema.set(schema, [...(bySchema.get(schema) ?? []), field]);
  }
  return [...bySchema].map(([schema, fields]) => ({ schema, fields }));
}

export function changelogEntries(releases) {
  const known = releases
    .filter((release) => release.contract)
    .map((release) => ({ ...release, shape: apiShape(release.contract) }));
  const routes = lifespans(known.map((release) => release.shape.routes));
  const schemas = lifespans(known.map((release) => Object.keys(release.shape.schemas)));
  const fields = lifespans(known.map((release) => fieldKeys(release.shape)));
  const schemaOf = (key) => key.split(' ')[0];
  const entries = known.slice(1).map((release, offset) => {
    const index = offset + 1;
    return {
      version: release.version,
      date: release.date,
      addedRoutes: itemsAt(routes, index, 'added'),
      removedRoutes: itemsAt(routes, index, 'removed'),
      addedFields: groupedFields(
        itemsAt(fields, index, 'added').filter((key) => schemas.get(schemaOf(key)).added < index)
      ),
      removedFields: groupedFields(
        itemsAt(fields, index, 'removed').filter(
          (key) => known[index].shape.schemas[schemaOf(key)] !== undefined
        )
      ),
    };
  });
  return entries
    .filter((entry) =>
      [entry.addedRoutes, entry.removedRoutes, entry.addedFields, entry.removedFields].some(
        (list) => list.length > 0
      )
    )
    .reverse();
}

function versionParts(tag) {
  return tag.slice(1).split('.').map(Number);
}

function bySemver(left, right) {
  const [a, b] = [versionParts(left), versionParts(right)];
  return a[0] - b[0] || a[1] - b[1] || a[2] - b[2];
}

export function releaseTags(lsRemoteOutput) {
  return lsRemoteOutput
    .split('\n')
    .map((line) => /refs\/tags\/(v\d+\.\d+\.\d+)$/.exec(line.trim())?.[1])
    .filter(Boolean)
    .sort(bySemver);
}

export function releasedVersions(tags, commits) {
  const versions = new Set([...tags, ...[...commits.keys()].map((version) => `v${version}`)]);
  return [...versions].sort(bySemver).map((tag) => tag.slice(1));
}

function git(args) {
  return execFileSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

function hasCommit(ref) {
  try {
    git(['rev-parse', '--verify', '--quiet', `${ref}^{commit}`]);
    return true;
  } catch {
    return false;
  }
}

const RELEASE_SUBJECT = /^chore\(release\): (\d+\.\d+\.\d+)$/;

export function releaseCommitsFrom(logOutput) {
  const commits = new Map();
  for (const line of logOutput.split('\n')) {
    const [commit, date, subject = ''] = line.split('\t');
    const version = RELEASE_SUBJECT.exec(subject)?.[1];
    if (version && !commits.has(version)) commits.set(version, { commit, date });
  }
  return commits;
}

function releaseCommits() {
  if (git(['rev-parse', '--is-shallow-repository']).trim() === 'true') {
    git(['fetch', '--filter=blob:none', '--unshallow', 'origin']);
  }
  return releaseCommitsFrom(
    git(['log', 'HEAD', '--grep=^chore(release): ', '--format=%H%x09%cs%x09%s'])
  );
}

function contractAt(ref) {
  try {
    return git(['show', `${ref}:${CONTRACT}`]);
  } catch {
    return null;
  }
}

function releaseOf(version, commits) {
  const tag = `v${version}`;
  const release = commits.get(version);
  if (release) return { version, date: release.date, contract: contractAt(release.commit) };
  if (!hasCommit(tag)) git([...tagFetchArgs(tag, true), '--filter=blob:none']);
  return {
    version,
    date: git(['log', '-1', '--format=%cs', tag]).trim(),
    contract: contractAt(tag),
  };
}

function main() {
  const next = process.argv[2];
  const tags = releaseTags(git(['ls-remote', '--tags', '--refs', 'origin', 'v*']));
  const commits = releaseCommits();
  const versions = releasedVersions(tags, commits);
  const releases = versions.map((version) => releaseOf(version, commits));
  if (next && !versions.includes(next)) {
    releases.push({
      version: next,
      date: new Date().toISOString().slice(0, 10),
      contract: readFileSync(join(root, CONTRACT), 'utf8'),
    });
  }
  const entries = changelogEntries(releases);
  writeFileSync(join(root, API_CHANGELOG), `${JSON.stringify(entries, null, 2)}\n`);
  console.log(
    `API changelog written to ${API_CHANGELOG}: ${entries.length} versions changed the API.`
  );
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main();
