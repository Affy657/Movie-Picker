import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { LocaleProvider } from '@/shared/i18n';
import { LetterboxdTopMention } from './LetterboxdRank';

describe('LetterboxdTopMention', () => {
  it('gives the place of the film and leads to the ranking', () => {
    render(
      <LocaleProvider>
        <MemoryRouter>
          <LetterboxdTopMention rank={3} />
        </MemoryRouter>
      </LocaleProvider>
    );

    expect(screen.getByRole('link', { name: 'Place 3 du top 500 Letterboxd' })).toHaveAttribute(
      'href',
      '/films/top-500-letterboxd'
    );
  });
});
