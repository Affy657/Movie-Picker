import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LocaleProvider } from '@/shared/i18n';
import EventCalendarMenu from './EventCalendarMenu';
import buttonStyles from '@/shared/components/Button.module.css';
import menuStyles from '@/shared/components/Menu.module.css';

describe('EventCalendarMenu', () => {
  it('opens a menu with the two web calendars in a new tab and the ics download', async () => {
    const user = userEvent.setup();
    render(
      <LocaleProvider>
        <EventCalendarMenu
          title="Soirée horreur"
          date="2026-10-31"
          time="21:00"
          url="https://example.test/e/horreur"
        />
      </LocaleProvider>
    );

    const trigger = screen.getByRole('button', { name: 'Ajouter au calendrier' });
    expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();

    await user.click(trigger);

    expect(screen.getByRole('menu', { name: 'Choisir un calendrier' })).toBeInTheDocument();
    const google = screen.getByRole('menuitem', { name: 'Google Calendar' });
    expect(google).toHaveAttribute('target', '_blank');
    expect(google).toHaveAttribute('rel', 'noopener noreferrer');
    expect(google.getAttribute('href')).toContain('calendar.google.com');
    expect(screen.getByRole('menuitem', { name: 'Outlook' })).toHaveAttribute('target', '_blank');
    expect(screen.getByRole('menuitem', { name: 'Apple Calendar (.ics)' }).tagName).toBe('BUTTON');
  });

  it('links Apple Calendar to the file the API serves once the night has an address', async () => {
    const user = userEvent.setup();
    render(
      <LocaleProvider>
        <EventCalendarMenu
          title="Soirée horreur"
          date="2026-10-31"
          time="21:00"
          url="https://example.test/e/horreur"
          slug="horreur"
        />
      </LocaleProvider>
    );

    await user.click(screen.getByRole('button', { name: 'Ajouter au calendrier' }));

    const apple = screen.getByRole('menuitem', { name: 'Apple Calendar (.ics)' });
    expect(apple.tagName).toBe('A');
    expect(apple.getAttribute('href')).toMatch(/\/api\/v1\/events\/horreur\/calendar\.ics$/);
    expect(apple).not.toHaveAttribute('target');
  });

  it('can show a labelled trigger instead of the icon', async () => {
    const user = userEvent.setup();
    render(
      <LocaleProvider>
        <EventCalendarMenu
          title="Soirée horreur"
          date="2026-10-31"
          time="21:00"
          triggerLabel="Calendrier"
        />
      </LocaleProvider>
    );

    const trigger = screen.getByRole('button', { name: 'Calendrier' });
    expect(trigger.className).not.toContain(buttonStyles.soft);

    await user.click(trigger);

    expect(screen.getByRole('menu', { name: 'Choisir un calendrier' })).toBeInTheDocument();
    expect(trigger.className).toContain(buttonStyles.soft);
  });

  it('unfolds its calendars in the flow of a window, where a floating menu would be cut off', async () => {
    const user = userEvent.setup();
    render(
      <LocaleProvider>
        <EventCalendarMenu
          title="Soirée horreur"
          date="2026-10-31"
          time="21:00"
          triggerLabel="Ajouter au calendrier"
          inline
        />
      </LocaleProvider>
    );

    await user.click(screen.getByRole('button', { name: 'Ajouter au calendrier' }));

    const menu = screen.getByRole('menu', { name: 'Choisir un calendrier' });
    expect(menu.className).not.toContain(menuStyles.anchored);
    expect(menu.className).toContain(menuStyles.embedded);
    expect(menu).not.toHaveAttribute('style');
  });

  it('opens below its trigger by default', async () => {
    const user = userEvent.setup();
    render(
      <LocaleProvider>
        <EventCalendarMenu title="Soirée horreur" date="2026-10-31" time="21:00" />
      </LocaleProvider>
    );

    await user.click(screen.getByRole('button', { name: 'Ajouter au calendrier' }));

    expect(screen.getByRole('menu', { name: 'Choisir un calendrier' })).not.toHaveAttribute(
      'data-placement',
      'top'
    );
  });
});
