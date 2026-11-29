import type { ChangelogRelease, ChangelogSectionKind, InlinePart } from './parseChangelog';

export type ChangeGroup = 'added' | 'changed' | 'fixed' | 'security';

export type ReleaseFilter = 'all' | ChangeGroup;

export type TimelineLine = {
  kind: ChangelogSectionKind;
  group: ChangeGroup;
  parts: InlinePart[];
  title: InlinePart[];
  text: InlinePart[];
};

export type TimelineEntry = {
  release: ChangelogRelease;
  lines: TimelineLine[];
  headline: TimelineLine;
  featured: boolean;
  counts: Partial<Record<ChangeGroup, number>>;
};

export type TimelineMonth = { key: string; entries: TimelineEntry[] };

export const CHANGE_GROUPS: readonly ChangeGroup[] = ['added', 'changed', 'fixed', 'security'];

const GROUP_OF: Readonly<Record<ChangelogSectionKind, ChangeGroup>> = {
  added: 'added',
  changed: 'changed',
  deprecated: 'changed',
  removed: 'changed',
  fixed: 'fixed',
  security: 'security',
};

const LEADING_SEPARATOR = /^\s*:?\s*/;
const PUNCTUATION_ONLY = /^[\s.,;:]*$/;

function capitalised(parts: InlinePart[]): InlinePart[] {
  const [first, ...rest] = parts;
  if (!first) return parts;
  return [{ ...first, text: first.text.charAt(0).toUpperCase() + first.text.slice(1) }, ...rest];
}

function trimmedText(parts: readonly InlinePart[]): InlinePart[] {
  if (PUNCTUATION_ONLY.test(parts.map((part) => part.text).join(''))) return [];
  const [first, ...rest] = parts;
  if (!first) return [];
  const text = first.text.replace(LEADING_SEPARATOR, '');
  return capitalised(text === '' ? rest : [{ ...first, text }, ...rest]);
}

export function splitLine(parts: readonly InlinePart[]): Pick<TimelineLine, 'title' | 'text'> {
  const leadLength = parts.findIndex((part) => !part.strong);
  if (leadLength <= 0) return { title: [...parts], text: [] };
  return { title: parts.slice(0, leadLength), text: trimmedText(parts.slice(leadLength)) };
}

function linesOf(release: ChangelogRelease, filter: ReleaseFilter): TimelineLine[] {
  const lines = release.sections.flatMap((section) =>
    section.items.map((item) => ({
      kind: section.kind,
      group: GROUP_OF[section.kind],
      parts: item,
      ...splitLine(item),
    }))
  );
  const kept = filter === 'all' ? lines : lines.filter((line) => line.group === filter);
  return CHANGE_GROUPS.flatMap((group) => kept.filter((line) => line.group === group));
}

function countsOf(lines: readonly TimelineLine[]): TimelineEntry['counts'] {
  const counts: TimelineEntry['counts'] = {};
  for (const line of lines) counts[line.group] = (counts[line.group] ?? 0) + 1;
  return counts;
}

function entryOf(release: ChangelogRelease, filter: ReleaseFilter): TimelineEntry | null {
  const lines = linesOf(release, filter);
  const [headline] = lines;
  if (!headline) return null;
  const summarised = filter === 'all' && release.summary.length > 0;
  return {
    release,
    lines,
    headline,
    featured: headline.group === 'added' || summarised,
    counts: countsOf(lines),
  };
}

export function buildTimeline(
  releases: readonly ChangelogRelease[],
  filter: ReleaseFilter
): TimelineMonth[] {
  const months: TimelineMonth[] = [];
  for (const release of releases) {
    const entry = entryOf(release, filter);
    if (!entry) continue;
    const key = release.date.slice(0, 7);
    const month = months.at(-1);
    if (month?.key === key) month.entries.push(entry);
    else months.push({ key, entries: [entry] });
  }
  return months;
}

export function countReleasesByGroup(
  releases: readonly ChangelogRelease[]
): Record<ChangeGroup, number> {
  const counts = { added: 0, changed: 0, fixed: 0, security: 0 };
  for (const release of releases) {
    const groups = new Set(release.sections.map((section) => GROUP_OF[section.kind]));
    for (const group of groups) counts[group] += 1;
  }
  return counts;
}

function versionParts(version: string): number[] {
  return version.split('.').map(Number);
}

export function isNewerVersion(version: string, seen: string | null): boolean {
  if (seen === null) return false;
  const current = versionParts(version);
  const reference = versionParts(seen);
  const index = current.findIndex((part, position) => part !== reference[position]);
  if (index === -1) return false;
  return current[index]! > (reference[index] ?? 0);
}
