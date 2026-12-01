import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LocaleProvider } from '@/shared/i18n';
import EventImposedThemeBanner from './EventImposedThemeBanner';

const horrorOrThrillerFromThe80s = {
  genreIds: [27, 53],
  yearFrom: 1980,
  yearTo: 1989,
  person: null,
};

function renderBanner(props: Partial<Parameters<typeof EventImposedThemeBanner>[0]> = {}) {
  return render(
    <LocaleProvider>
      <EventImposedThemeBanner config={{ imposedTheme: horrorOrThrillerFromThe80s }} {...props} />
    </LocaleProvider>
  );
}

describe('EventImposedThemeBanner', () => {
  it('tells everyone the theme the host imposed', () => {
    renderBanner();

    const banner = screen.getByRole('region', { name: 'Thème imposé' });
    expect(banner).toHaveTextContent('Horreur ou thriller, années 80');
    expect(screen.queryByRole('button', { name: /modifier/i })).not.toBeInTheDocument();
  });

  it('lets the host open the setting from the banner', async () => {
    const onEdit = vi.fn();
    renderBanner({ onEdit });

    await userEvent.setup().click(screen.getByRole('button', { name: /modifier/i }));

    expect(onEdit).toHaveBeenCalledOnce();
  });

  it('stays away from a night without a theme', () => {
    const { container } = renderBanner({ config: { imposedTheme: null } });

    expect(container).toBeEmptyDOMElement();
  });
});
