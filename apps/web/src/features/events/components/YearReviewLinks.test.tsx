import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { LocaleProvider } from '@/shared/i18n';
import YearReviewLinks from './YearReviewLinks';

function renderLinks(years: readonly number[]) {
  return render(
    <LocaleProvider>
      <MemoryRouter>
        <YearReviewLinks years={years} linkTo={(year) => `/bilan/${year}`} />
      </MemoryRouter>
    </LocaleProvider>
  );
}

describe('YearReviewLinks', () => {
  it('shows nothing before the first year in review', () => {
    const { container } = renderLinks([]);

    expect(container).toBeEmptyDOMElement();
  });

  it('links the only year in review', () => {
    renderLinks([2026]);

    expect(screen.getByRole('link', { name: 'Bilan 2026' })).toHaveAttribute('href', '/bilan/2026');
  });

  it('gathers several years in a menu, newest first', async () => {
    const user = userEvent.setup();
    renderLinks([2027, 2026]);

    await user.click(screen.getByRole('button', { name: 'Bilans' }));

    const menu = screen.getByRole('menu', { name: 'Bilans' });
    const items = within(menu).getAllByRole('menuitem');
    expect(items.map((item) => item.textContent)).toEqual(['Bilan 2027', 'Bilan 2026']);
    expect(items[1]).toHaveAttribute('href', '/bilan/2026');
  });
});
