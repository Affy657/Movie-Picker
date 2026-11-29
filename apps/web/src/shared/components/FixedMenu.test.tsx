import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FixedMenu from './FixedMenu';
import { MenuItem } from './Menu';

describe('FixedMenu', () => {
  it('lays its panel out of any clipping parent, in the body', async () => {
    const user = userEvent.setup();
    render(
      <div style={{ overflow: 'hidden' }} data-testid="clip">
        <FixedMenu ariaLabel="Actions" triggerContent="⋯" triggerAriaLabel="Plus">
          {() => <MenuItem>Premier</MenuItem>}
        </FixedMenu>
      </div>
    );

    await user.click(screen.getByRole('button', { name: 'Plus' }));

    expect(screen.getByTestId('clip')).not.toContainElement(screen.getByRole('menu'));
  });

  it('tells its trigger whether it is open, and can lay its items in a row', async () => {
    const user = userEvent.setup();
    render(
      <FixedMenu
        ariaLabel="Réactions"
        triggerContent="☺"
        triggerAriaLabel="Réagir"
        triggerTitle="Réagir"
        triggerClassName={(open) => (open ? 'is-open' : 'is-closed')}
        orientation="horizontal"
        panelClassName="palette"
      >
        {() => <MenuItem>Premier</MenuItem>}
      </FixedMenu>
    );
    const trigger = screen.getByRole('button', { name: 'Réagir' });
    expect(trigger).toHaveClass('is-closed');
    expect(trigger).toHaveAttribute('title', 'Réagir');

    await user.click(trigger);

    expect(trigger).toHaveClass('is-open');
    const menu = screen.getByRole('menu', { name: 'Réactions' });
    expect(menu).toHaveAttribute('aria-orientation', 'horizontal');
    expect(menu).toHaveClass('palette');
  });
});
