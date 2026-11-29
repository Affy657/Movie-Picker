import { afterEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { parseChangelog } from './parseChangelog';
import ReleaseTimeline from './ReleaseTimeline';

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
  '### Added',
  '',
  '- **Release notes by month** : every version on a timeline.',
  '- **Month index** : jump to a month.',
  '',
  '### Changed',
  '',
  '- **Faster event page** : loads in one request.',
  '- **Bigger posters** on phones.',
  '',
  '### Fixed',
  '',
  '- **Votes count once**.',
  '- **Dates show the right day**.',
  '',
  '## [1.8.0] - 2026-11-30',
  '',
  '### Changed',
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

function renderTimeline({
  releases = RELEASES,
  seenVersion = null as string | null,
  targeted = '',
} = {}) {
  return render(
    <AppTestProviders>
      <MemoryRouter>
        <ReleaseTimeline
          releases={releases}
          seenVersion={seenVersion}
          targeted={targeted}
          header={<h1>Journal</h1>}
        />
      </MemoryRouter>
    </AppTestProviders>
  );
}

function entry(version: string) {
  return document.getElementById(`version-${version.replaceAll('.', '-')}`) as HTMLElement;
}

function folded(version: string) {
  return entry(version).querySelector('details') as HTMLDetailsElement;
}

afterEach(() => {
  localStorage.removeItem('moviepicker-locale');
});

describe('ReleaseTimeline', () => {
  it('groups the versions by month, newest first, with their count', () => {
    renderTimeline();

    const months = screen.getAllByRole('heading', { level: 2 });
    expect(months.map((month) => month.textContent)).toEqual([
      'Décembre 2026',
      'Novembre 2026',
      'Avril 2026',
    ]);
    expect(screen.getByText('2 versions')).toBeInTheDocument();
    expect(screen.getAllByText('1 version')).toHaveLength(2);
  });

  it('features a version that brings something new, titled by its first new feature', () => {
    renderTimeline();

    const feature = entry('1.9.0');
    expect(
      within(feature).getByRole('heading', { level: 3, name: 'Release notes by month' })
    ).toBeInTheDocument();
    expect(within(feature).getByText('Every version on a timeline.')).toBeInTheDocument();
    expect(within(feature).getByText('1.9.0')).toBeInTheDocument();
    expect(feature.querySelector('details')).toBeNull();
  });

  it('shows three more lines of a featured version, then the rest on demand', async () => {
    renderTimeline();
    const feature = entry('1.9.0');

    expect(within(feature).getByText('Month index')).toBeInTheDocument();
    expect(within(feature).getByText('Bigger posters')).toBeInTheDocument();
    expect(within(feature).queryByText('Votes count once')).not.toBeInTheDocument();

    await userEvent.click(
      within(feature).getByRole('button', { name: 'Voir les 2 autres lignes' })
    );

    expect(within(feature).getByText('Votes count once')).toBeInTheDocument();
    expect(within(feature).getByText('Dates show the right day')).toBeInTheDocument();
    await userEvent.click(within(feature).getByRole('button', { name: 'Réduire' }));
    expect(within(feature).queryByText('Votes count once')).not.toBeInTheDocument();
  });

  it('names the kind of each line of a featured version', () => {
    renderTimeline();

    const lines = within(entry('1.9.0')).getAllByRole('listitem');
    expect(lines.map((line) => line.textContent)).toEqual([
      'NouveautéMonth index\u00a0: jump to a month.',
      'ChangementFaster event page\u00a0: loads in one request.',
      'ChangementBigger posters on phones.',
    ]);
  });

  it('folds a version without new features into one line that says what it changes', async () => {
    renderTimeline();
    const fix = folded('1.9.1');

    expect(fix.open).toBe(false);
    const summary = fix.querySelector('summary') as HTMLElement;
    expect(within(summary).getByText('The wheel spins again')).toBeInTheDocument();
    expect(within(summary).getByText('2 corrections')).toBeInTheDocument();
    expect(within(summary).getByText('1 correctif de sécurité')).toBeInTheDocument();

    await userEvent.click(summary);

    expect(fix.open).toBe(true);
    expect(within(fix).getByText('Posters load')).toBeInTheDocument();
  });

  it('does not count the lines of a one-line version', () => {
    renderTimeline();

    expect(within(entry('1.8.0')).queryByText('1 changement')).not.toBeInTheDocument();
  });

  it('opens a featured card with the summary written under its version', () => {
    renderTimeline();

    const first = entry('1.0.0');
    expect(within(first).getByText('First complete production version.')).toBeInTheDocument();
    expect(within(first).getByRole('heading', { level: 3 })).toHaveTextContent(
      'A plain line with code.'
    );
  });

  it('keeps only the versions and lines of the chosen kind', async () => {
    renderTimeline();

    await userEvent.click(screen.getByRole('button', { name: /^Corrections/ }));

    expect(screen.getByRole('button', { name: /^Corrections/ })).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    expect(screen.getByRole('button', { name: /^Tout/ })).toHaveAttribute('aria-pressed', 'false');
    expect(entry('1.8.0')).toBeNull();
    expect(within(entry('1.9.0')).queryByText('Release notes by month')).not.toBeInTheDocument();
    const summary = folded('1.9.0').querySelector('summary') as HTMLElement;
    expect(within(summary).getByText('Votes count once')).toBeInTheDocument();
    expect(within(summary).getByText('2 corrections')).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 2 }).map((month) => month.textContent)).toEqual([
      'Décembre 2026',
      'Avril 2026',
    ]);
  });

  it('counts the versions behind each filter', () => {
    renderTimeline();

    expect(screen.getByRole('button', { name: 'Nouveautés 1' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Changements 2' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Corrections 3' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sécurité 1' })).toBeInTheDocument();
  });

  it('says when no version has the chosen kind, and goes back to the whole log', async () => {
    renderTimeline({ releases: RELEASES.slice(1) });

    await userEvent.click(screen.getByRole('button', { name: /^Sécurité/ }));

    expect(screen.getByText('Aucune version de ce type pour l’instant')).toBeInTheDocument();
    expect(screen.queryByText('Les autres changements sont dans le journal complet.')).toBeNull();
    expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0);
    await userEvent.click(screen.getByRole('button', { name: 'Voir tout le journal' }));
    expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(3);
  });

  it('marks the versions released since the last visit', () => {
    renderTimeline({ seenVersion: '1.9.0' });

    expect(within(entry('1.9.1')).getByText('Nouveau')).toBeInTheDocument();
    expect(within(entry('1.9.0')).queryByText('Nouveau')).not.toBeInTheDocument();
  });

  it('marks nothing on a first visit', () => {
    renderTimeline();

    expect(screen.queryByText('Nouveau')).not.toBeInTheDocument();
  });

  it('unfolds the version the address points at', () => {
    renderTimeline({ targeted: 'version-1-8-0' });

    expect(folded('1.8.0').open).toBe(true);
    expect(folded('1.9.1').open).toBe(false);
  });

  it('indexes the months for a quick jump', () => {
    renderTimeline();

    const index = screen.getByRole('navigation', { name: 'Par mois' });
    const links = within(index).getAllByRole('link');
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '#month-2026-12',
      '#month-2026-11',
      '#month-2026-04',
    ]);
    expect(links[0]).toHaveTextContent('Décembre 2026');
    expect(document.getElementById('month-2026-12')).not.toBeNull();
  });

  it('speaks English to an English reader', () => {
    localStorage.setItem('moviepicker-locale', 'en');
    renderTimeline({ seenVersion: '1.9.0' });

    expect(screen.getByRole('heading', { level: 2, name: 'December 2026' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Fixes 3' })).toBeInTheDocument();
    expect(within(entry('1.9.1')).getByText('New')).toBeInTheDocument();
    expect(within(entry('1.9.1')).getByText('2 fixes')).toBeInTheDocument();
  });
});
