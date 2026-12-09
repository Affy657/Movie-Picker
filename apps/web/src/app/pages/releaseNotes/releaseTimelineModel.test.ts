import { describe, expect, it } from 'vitest';
import { parseChangelog, type InlinePart } from './parseChangelog';
import {
  buildTimeline,
  countReleasesByGroup,
  isNewerVersion,
  splitLine,
} from './releaseTimelineModel';

const CHANGELOG = [
  '## [1.9.1] - 2026-12-02',
  '',
  '### Fixed',
  '',
  '- **The wheel spins again** : after a refresh.',
  '- **Posters load** on slow networks.',
  '',
  '### Security',
  '',
  '- **Shared links are rate limited per visitor**.',
  '',
  '## [1.9.0] - 2026-12-01',
  '',
  '### Changed',
  '',
  '- **Faster event page** : loads in one request.',
  '',
  '### Added',
  '',
  '- **Release notes by month** : every version on a timeline.',
  '',
  '### Removed',
  '',
  '- **Old share dialog** is gone.',
  '',
  '## [1.8.0] - 2026-11-30',
  '',
  '### Deprecated',
  '',
  '- **Legacy host links** stop working next month.',
  '',
  '## [1.0.0] - 2026-04-01',
  '',
  'First complete production version.',
  '',
  '### Fixed',
  '',
  '- A plain line with `code`.',
  '',
].join('\n');

const RELEASES = parseChangelog(CHANGELOG);

const text = (parts: readonly InlinePart[]) => parts.map((part) => part.text).join('');

describe('splitLine', () => {
  it('takes the bold lead as the title and the rest, capitalised, as its text', () => {
    const line = splitLine([
      { text: 'Two-factor', strong: true, code: false },
      { text: ' : in Settings, ask for a ', strong: false, code: false },
      { text: 'code', strong: false, code: true },
    ]);

    expect(text(line.title)).toBe('Two-factor');
    expect(text(line.text)).toBe('In Settings, ask for a code');
    expect(line.text.at(-1)?.code).toBe(true);
  });

  it('keeps a line without a bold lead whole, as its title', () => {
    const line = splitLine([{ text: 'A plain line.', strong: false, code: false }]);

    expect(text(line.title)).toBe('A plain line.');
    expect(line.text).toEqual([]);
  });

  it('keeps a sentence that only starts in bold together', () => {
    const line = splitLine([
      { text: 'Posters load', strong: true, code: false },
      { text: ' on slow networks.', strong: false, code: false },
    ]);

    expect(text(line.title)).toBe('Posters load');
    expect(text(line.text)).toBe('On slow networks.');
  });
});

describe('buildTimeline', () => {
  it('groups the versions by month, newest first', () => {
    const months = buildTimeline(RELEASES, 'all');

    expect(months.map((month) => month.key)).toEqual(['2026-12', '2026-11', '2026-04']);
    expect(months[0]?.entries.map((entry) => entry.release.version)).toEqual(['1.9.1', '1.9.0']);
  });

  it('features a version that brings something new, titled by its first new feature', () => {
    const [december] = buildTimeline(RELEASES, 'all');
    const feature = december?.entries[1];

    expect(feature?.featured).toBe(true);
    expect(text(feature?.headline.title ?? [])).toBe('Release notes by month');
    expect(feature?.lines.map((line) => text(line.title))).toEqual([
      'Release notes by month',
      'Faster event page',
      'Old share dialog',
    ]);
  });

  it('keeps a version without new features compact, titled by its first line', () => {
    const [december] = buildTimeline(RELEASES, 'all');
    const fix = december?.entries[0];

    expect(fix?.featured).toBe(false);
    expect(text(fix?.headline.title ?? [])).toBe('The wheel spins again');
    expect(fix?.counts).toEqual({ fixed: 2, security: 1 });
  });

  it('counts removed and deprecated lines as changes', () => {
    const months = buildTimeline(RELEASES, 'all');

    expect(months[0]?.entries[1]?.counts).toEqual({ added: 1, changed: 2 });
    expect(months[1]?.entries[0]?.counts).toEqual({ changed: 1 });
  });

  it('features a version that opens with a summary', () => {
    const april = buildTimeline(RELEASES, 'all').at(-1);

    expect(april?.entries[0]?.featured).toBe(true);
    expect(april?.entries[0]?.release.summary).toEqual(['First complete production version.']);
  });

  it('keeps only the versions and lines of the chosen kind', () => {
    const months = buildTimeline(RELEASES, 'fixed');

    expect(months.map((month) => month.key)).toEqual(['2026-12', '2026-04']);
    expect(months[0]?.entries.map((entry) => entry.release.version)).toEqual(['1.9.1']);
    expect(months[0]?.entries[0]?.lines).toHaveLength(2);
    expect(months[0]?.entries[0]?.counts).toEqual({ fixed: 2 });
  });

  it('does not feature a summarised version once a filter hides its new features', () => {
    const april = buildTimeline(RELEASES, 'fixed').at(-1);

    expect(april?.entries[0]?.featured).toBe(false);
  });

  it('returns no month when nothing matches', () => {
    expect(buildTimeline(RELEASES.slice(2), 'security')).toEqual([]);
  });
});

describe('countReleasesByGroup', () => {
  it('counts, for each kind, the versions that contain it', () => {
    expect(countReleasesByGroup(RELEASES)).toEqual({ added: 1, changed: 2, fixed: 2, security: 1 });
  });
});

describe('isNewerVersion', () => {
  it('compares versions number by number', () => {
    expect(isNewerVersion('1.10.0', '1.9.3')).toBe(true);
    expect(isNewerVersion('1.9.3', '1.9.3')).toBe(false);
    expect(isNewerVersion('1.9.2', '1.10.0')).toBe(false);
    expect(isNewerVersion('2.0.0', '1.99.99')).toBe(true);
  });

  it('marks nothing as new before a first visit', () => {
    expect(isNewerVersion('1.9.3', null)).toBe(false);
  });
});
