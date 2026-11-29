import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { LocaleProvider } from '@/shared/i18n';
import ContentWarningChips from './ContentWarningChips';

describe('ContentWarningChips', () => {
  it('lists the warnings of a title, the adult rating first', () => {
    render(
      <LocaleProvider>
        <ContentWarningChips warnings={['horror', 'violence', 'adult']} />
      </LocaleProvider>
    );

    const list = screen.getByRole('list', { name: 'Avertissements' });
    expect(
      within(list)
        .getAllByRole('listitem')
        .map((item) => item.textContent)
    ).toEqual(['18+', 'Violence', 'Horreur']);
  });

  it('shows nothing for a title without warning', () => {
    const { container } = render(
      <LocaleProvider>
        <ContentWarningChips warnings={[]} />
      </LocaleProvider>
    );

    expect(container).toBeEmptyDOMElement();
  });
});
