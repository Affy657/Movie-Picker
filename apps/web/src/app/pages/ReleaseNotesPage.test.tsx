import { afterEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import ReleaseNotesPage from '@/app/pages/ReleaseNotesPage';
import { APP_VERSION } from '@/shared/appVersion';

const SEEN_KEY = 'mp.release-notes-seen';

function renderPage(entry = '/nouveautes') {
  return render(
    <AppTestProviders>
      <MemoryRouter initialEntries={[entry]}>
        <ReleaseNotesPage />
      </MemoryRouter>
    </AppTestProviders>
  );
}

function entry(version: string) {
  return document.getElementById(`version-${version.replaceAll('.', '-')}`) as HTMLElement;
}

afterEach(() => {
  localStorage.removeItem('moviepicker-locale');
  localStorage.removeItem(SEEN_KEY);
});

describe('ReleaseNotesPage', () => {
  it('opens on the version the footer shows, newest first, down to the first one', () => {
    renderPage();

    expect(
      screen.getByRole('heading', { name: 'Journal des versions', level: 1 })
    ).toBeInTheDocument();
    const versions = [...document.querySelectorAll('[id^="version-"]')].map((node) => node.id);
    expect(versions[0]).toBe(`version-${APP_VERSION.replaceAll('.', '-')}`);
    expect(versions.at(-1)).toBe('version-0-1-0');
    expect(screen.getAllByRole('heading', { level: 2 }).at(-1)).toHaveTextContent('Février 2026');
  });

  it('goes straight from its title to the versions, without an introduction', () => {
    renderPage();

    const title = screen.getByRole('heading', { name: 'Journal des versions', level: 1 });
    expect(title.nextElementSibling?.tagName).not.toBe('P');
    expect(screen.queryByText(/^Chaque mise en ligne/)).not.toBeInTheDocument();
  });

  it('never shows what is not published yet', () => {
    renderPage();

    expect(screen.queryByText(/non publié/i)).not.toBeInTheDocument();
  });

  it('keeps a long version short until asked', () => {
    renderPage();

    const big = entry('1.7.0');
    expect(within(big).getByRole('heading', { level: 3 })).toHaveTextContent('Noter les films vus');
    expect(within(big).getAllByRole('listitem')).toHaveLength(3);
    expect(
      within(big).getByRole('button', { name: /^Voir les \d+ autres lignes$/ })
    ).toBeInTheDocument();
  });

  it('unfolds a version that the address points at', () => {
    renderPage('/nouveautes#version-1-33-5');

    expect((entry('1.33.5').querySelector('details') as HTMLDetailsElement).open).toBe(true);
    expect((entry('1.33.4').querySelector('details') as HTMLDetailsElement).open).toBe(false);
  });

  it('marks what came out since the previous visit, then records this one', () => {
    localStorage.setItem(SEEN_KEY, '0.1.0');
    renderPage();

    expect(within(entry(APP_VERSION)).getByText('Nouveau')).toBeInTheDocument();
    expect(within(entry('0.1.0')).queryByText('Nouveau')).not.toBeInTheDocument();
    expect(localStorage.getItem(SEEN_KEY)).toBe(APP_VERSION);
  });

  it('marks nothing on a first visit', () => {
    renderPage();

    expect(screen.queryByText('Nouveau')).not.toBeInTheDocument();
  });

  it('tells an English reader the log is kept in French', () => {
    localStorage.setItem('moviepicker-locale', 'en');
    renderPage();

    expect(screen.getByRole('heading', { name: 'Release notes', level: 1 })).toBeInTheDocument();
    expect(screen.getByText(/written in French/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Fixes/ })).toBeInTheDocument();
  });
});
