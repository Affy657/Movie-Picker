import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { axe } from 'vitest-axe';
import { Clock } from 'lucide-react';
import EventInfoBanner from './EventInfoBanner';

describe('EventInfoBanner', () => {
  it('announces itself as a named status that axe accepts', async () => {
    const { container } = render(
      <EventInfoBanner
        tone="pending"
        icon={<Clock />}
        kicker="En suspens"
        text="La soirée attend son film."
        meta="Fermeture automatique dans 7 jours"
      />
    );

    expect(screen.getByRole('status', { name: 'En suspens' })).toBeInTheDocument();
    const results = await axe(container);
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
  });
});
