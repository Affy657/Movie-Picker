import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import Menu, { MenuCheckboxItem, MenuItem, MenuLabel, MenuPanel, MenuSeparator } from './Menu';

describe('Menu', () => {
  it("n'affiche pas le panneau tant qu'il n'est pas ouvert", () => {
    render(
      <Menu triggerLabel="Options" panelAriaLabel="Options">
        {() => <MenuItem>Un choix</MenuItem>}
      </Menu>
    );
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('opens the panel when clicking the trigger and shows the items', async () => {
    const user = userEvent.setup();
    render(
      <Menu triggerLabel="Options" panelAriaLabel="Options">
        {() => <MenuItem>Un choix</MenuItem>}
      </Menu>
    );

    await user.click(screen.getByRole('button', { name: 'Options' }));

    expect(screen.getByRole('menu', { name: 'Options' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Un choix' })).toBeInTheDocument();
  });

  it('ferme le panneau quand un item appelle close()', async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(
      <Menu triggerLabel="Options" panelAriaLabel="Options">
        {(close) => (
          <MenuItem
            onClick={() => {
              onSelect();
              close();
            }}
          >
            Un choix
          </MenuItem>
        )}
      </Menu>
    );

    await user.click(screen.getByRole('button', { name: 'Options' }));
    await user.click(screen.getByRole('menuitem', { name: 'Un choix' }));

    expect(onSelect).toHaveBeenCalled();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('gives the focus back to its trigger when an item closes it', async () => {
    const user = userEvent.setup();
    render(
      <Menu triggerLabel="Options" panelAriaLabel="Options">
        {(close) => <MenuItem onClick={close}>Un choix</MenuItem>}
      </Menu>
    );

    await user.click(screen.getByRole('button', { name: 'Options' }));
    await user.click(screen.getByRole('menuitem', { name: 'Un choix' }));

    expect(screen.getByRole('button', { name: 'Options' })).toHaveFocus();
  });

  it('lines its panel up with the left edge of its trigger when asked', async () => {
    const user = userEvent.setup();
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      top: 100,
      bottom: 140,
      left: 500,
      right: 600,
    } as DOMRect);
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(300);
    render(
      <Menu triggerLabel="Options" panelAriaLabel="Options" align="left">
        {() => <MenuItem>Un choix</MenuItem>}
      </Menu>
    );

    await user.click(screen.getByRole('button', { name: 'Options' }));

    expect(screen.getByRole('menu')).toHaveStyle({ left: '0px' });
    vi.restoreAllMocks();
  });

  it('opens below even without room there, and scrolls the page so the whole panel shows', async () => {
    const user = userEvent.setup();
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
      top: 700,
      bottom: 740,
      left: 100,
      right: 200,
    } as DOMRect);
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(300);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(300);
    vi.stubGlobal('innerHeight', 900);
    const scrollBy = vi.fn();
    vi.stubGlobal('scrollBy', scrollBy);
    render(
      <Menu triggerLabel="Options" panelAriaLabel="Options" placement="bottom">
        {() => <MenuItem>Un choix</MenuItem>}
      </Menu>
    );

    await user.click(screen.getByRole('button', { name: 'Options' }));

    const panel = screen.getByRole('menu');
    expect(panel).toHaveAttribute('data-placement', 'bottom');
    expect(panel.style.maxHeight).toBe('');
    expect(scrollBy).toHaveBeenCalledWith(
      expect.objectContaining({ top: 740 + 6 + 300 + 8 - 900 })
    );
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('ferme le panneau au clic en dehors', async () => {
    const user = userEvent.setup();
    render(
      <div>
        <Menu triggerLabel="Options" panelAriaLabel="Options">
          {() => <MenuItem>Un choix</MenuItem>}
        </Menu>
        <button type="button">Ailleurs</button>
      </div>
    );

    await user.click(screen.getByRole('button', { name: 'Options' }));
    expect(screen.getByRole('menu')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Ailleurs' }));
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});

describe('MenuPanel', () => {
  it('closes when Tab leaves the panel, with the focus where Tab took it', async () => {
    const user = userEvent.setup();
    render(
      <div>
        <Menu triggerLabel="Options" panelAriaLabel="Options">
          {() => <MenuItem>Un choix</MenuItem>}
        </Menu>
        <button type="button">Plus loin</button>
      </div>
    );
    await user.click(screen.getByRole('button', { name: 'Options' }));
    expect(screen.getByRole('menuitem', { name: 'Un choix' })).toHaveFocus();

    await user.tab();

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Plus loin' })).toHaveFocus();
  });

  it('stays open while Tab walks through its items', async () => {
    const user = userEvent.setup();
    render(
      <Menu triggerLabel="Options" panelAriaLabel="Options">
        {() => (
          <>
            <MenuItem>Un choix</MenuItem>
            <MenuItem>Un autre</MenuItem>
          </>
        )}
      </Menu>
    );
    await user.click(screen.getByRole('button', { name: 'Options' }));

    await user.tab();

    expect(screen.getByRole('menu')).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Un autre' })).toHaveFocus();
  });

  it('still gives the focus back to its trigger on Escape', async () => {
    const user = userEvent.setup();
    render(
      <Menu triggerLabel="Options" panelAriaLabel="Options">
        {() => <MenuItem>Un choix</MenuItem>}
      </Menu>
    );
    await user.click(screen.getByRole('button', { name: 'Options' }));

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Options' })).toHaveFocus();
  });

  it('renders on its own, without trigger nor opening logic', () => {
    render(
      <MenuPanel ariaLabel="Actions">
        <MenuItem>Un choix</MenuItem>
      </MenuPanel>
    );
    expect(screen.getByRole('menu', { name: 'Actions' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'Un choix' })).toBeInTheDocument();
  });

  it('moves focus between enabled items with the arrows, Home and End, wrapping around', async () => {
    const user = userEvent.setup();
    render(
      <MenuPanel ariaLabel="Actions">
        <MenuItem>Premier</MenuItem>
        <MenuItem disabled>Grisé</MenuItem>
        <MenuItem>Deuxième</MenuItem>
        <MenuItem>Dernier</MenuItem>
      </MenuPanel>
    );
    const first = screen.getByRole('menuitem', { name: 'Premier' });
    const second = screen.getByRole('menuitem', { name: 'Deuxième' });
    const last = screen.getByRole('menuitem', { name: 'Dernier' });

    first.focus();
    await user.keyboard('{ArrowDown}');
    expect(second).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(first).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(last).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(first).toHaveFocus();
    await user.keyboard('{End}');
    expect(last).toHaveFocus();
    await user.keyboard('{Home}');
    expect(first).toHaveFocus();
  });

  it('enters from the panel itself: ArrowDown on the first item, ArrowUp on the last', async () => {
    const user = userEvent.setup();
    render(
      <MenuPanel ariaLabel="Actions">
        <MenuItem>Premier</MenuItem>
        <MenuItem>Dernier</MenuItem>
      </MenuPanel>
    );
    const panel = screen.getByRole('menu');

    panel.focus();
    await user.keyboard('{ArrowUp}');
    expect(screen.getByRole('menuitem', { name: 'Dernier' })).toHaveFocus();

    panel.focus();
    await user.keyboard('{ArrowDown}');
    expect(screen.getByRole('menuitem', { name: 'Premier' })).toHaveFocus();
  });

  it('walks a horizontal panel with the left and right arrows', async () => {
    const user = userEvent.setup();
    render(
      <MenuPanel ariaLabel="Réactions" orientation="horizontal">
        <MenuItem>Premier</MenuItem>
        <MenuItem>Dernier</MenuItem>
      </MenuPanel>
    );
    const first = screen.getByRole('menuitem', { name: 'Premier' });
    const last = screen.getByRole('menuitem', { name: 'Dernier' });
    expect(screen.getByRole('menu')).toHaveAttribute('aria-orientation', 'horizontal');

    first.focus();
    await user.keyboard('{ArrowRight}');
    expect(last).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(first).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(last).toHaveFocus();
  });

  it('is anchored under its trigger unless told otherwise', () => {
    const { rerender } = render(<MenuPanel ariaLabel="Actions">x</MenuPanel>);
    expect(screen.getByRole('menu').className).toMatch(/anchored/);

    rerender(
      <MenuPanel ariaLabel="Actions" anchored={false}>
        x
      </MenuPanel>
    );
    expect(screen.getByRole('menu').className).not.toMatch(/anchored/);
  });
});

describe('MenuItem', () => {
  it('shows the provided icon and marks the selected and danger variants', () => {
    render(
      <MenuPanel ariaLabel="Actions">
        <MenuItem icon={<span data-testid="icon" />} selected>
          Sélectionné
        </MenuItem>
        <MenuItem tone="danger">Retirer</MenuItem>
      </MenuPanel>
    );
    expect(screen.getByTestId('icon').parentElement?.className).toMatch(/itemIcon/);
    expect(screen.getByRole('menuitemradio', { name: 'Sélectionné' }).className).toMatch(
      /itemSelected/
    );
    expect(screen.getByRole('menuitem', { name: 'Retirer' }).className).toMatch(/itemDanger/);
  });

  it('is a radio choice that tells assistive technologies whether it is the current one', () => {
    render(
      <MenuPanel ariaLabel="Trier">
        <MenuItem selected>Titre</MenuItem>
        <MenuItem selected={false}>Date</MenuItem>
        <MenuItem>Réinitialiser</MenuItem>
      </MenuPanel>
    );
    expect(screen.getByRole('menuitemradio', { name: 'Titre' })).toHaveAttribute(
      'aria-checked',
      'true'
    );
    expect(screen.getByRole('menuitemradio', { name: 'Date' })).toHaveAttribute(
      'aria-checked',
      'false'
    );
    expect(screen.getByRole('menuitem', { name: 'Réinitialiser' })).not.toHaveAttribute(
      'aria-checked'
    );
  });

  it('takes an accessible name and a title that differ from its visible text', () => {
    render(
      <MenuPanel ariaLabel="Actions">
        <MenuItem ariaLabel="Retirer Alien" title="Vous êtes hôte">
          Retirer
        </MenuItem>
      </MenuPanel>
    );
    const item = screen.getByRole('menuitem', { name: 'Retirer Alien' });
    expect(item).toHaveAttribute('title', 'Vous êtes hôte');
    expect(item).toHaveTextContent('Retirer');
  });

  it('nudges a text label without descenders like small capitals', () => {
    render(
      <MenuPanel ariaLabel="Actions">
        <MenuItem>Retirer</MenuItem>
        <MenuItem>Partager</MenuItem>
      </MenuPanel>
    );
    expect(screen.getByText('Retirer').className).toMatch(/itemLabelCaps/);
    expect(screen.getByText('Partager').className).not.toMatch(/itemLabelCaps/);
  });

  it('renders a disabled item as a disabled button, even with an href', () => {
    render(
      <MenuPanel ariaLabel="Actions">
        <MenuItem href="/somewhere" disabled>
          Indisponible
        </MenuItem>
      </MenuPanel>
    );
    const item = screen.getByRole('menuitem', { name: 'Indisponible' });
    expect(item.tagName).toBe('BUTTON');
    expect(item).toBeDisabled();
  });

  it('renders an in-app route as a router link', () => {
    render(
      <MemoryRouter>
        <MenuPanel ariaLabel="Actions">
          <MenuItem to="/compte">Mon compte</MenuItem>
        </MenuPanel>
      </MemoryRouter>
    );
    const item = screen.getByRole('menuitem', { name: 'Mon compte' });
    expect(item.tagName).toBe('A');
    expect(item).toHaveAttribute('href', '/compte');
    expect(item).not.toHaveAttribute('target');
  });

  it('opens an external href in a new tab without leaking the opener', () => {
    render(
      <MenuPanel ariaLabel="Actions">
        <MenuItem href="https://calendar.google.com" external>
          Google Agenda
        </MenuItem>
      </MenuPanel>
    );
    const item = screen.getByRole('menuitem', { name: 'Google Agenda' });
    expect(item).toHaveAttribute('target', '_blank');
    expect(item).toHaveAttribute('rel', 'noopener noreferrer');
  });
});

describe('MenuLabel', () => {
  it('shows its heading', () => {
    render(<MenuLabel>Trier par</MenuLabel>);
    expect(screen.getByText('Trier par')).toBeInTheDocument();
  });
});

describe('MenuSeparator', () => {
  it('renders as a separator', () => {
    render(<MenuSeparator />);
    expect(screen.getByRole('separator')).toBeInTheDocument();
  });
});

describe('MenuCheckboxItem', () => {
  it('is a checkbox item that reports the opposite state when activated', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    render(
      <MenuPanel ariaLabel="Listes">
        <MenuCheckboxItem checked={false} onChange={onChange} description="8 films">
          Halloween
        </MenuCheckboxItem>
        <MenuCheckboxItem checked onChange={vi.fn()}>
          Ghibli
        </MenuCheckboxItem>
      </MenuPanel>
    );

    const halloween = screen.getByRole('menuitemcheckbox', { name: /halloween/i });
    expect(halloween).toHaveAttribute('aria-checked', 'false');
    expect(halloween).toHaveTextContent('8 films');
    expect(screen.getByRole('menuitemcheckbox', { name: 'Ghibli' })).toHaveAttribute(
      'aria-checked',
      'true'
    );

    await user.click(halloween);

    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('takes part in the arrow navigation of its menu', async () => {
    const user = userEvent.setup();
    render(
      <MenuPanel ariaLabel="Listes">
        <MenuCheckboxItem checked={false} onChange={vi.fn()}>
          Halloween
        </MenuCheckboxItem>
        <MenuItem>Nouvelle liste</MenuItem>
      </MenuPanel>
    );

    screen.getByRole('menuitemcheckbox', { name: 'Halloween' }).focus();
    await user.keyboard('{ArrowDown}');

    expect(screen.getByRole('menuitem', { name: 'Nouvelle liste' })).toHaveFocus();
  });
});

describe('MenuPanel embedded', () => {
  it('drops the floating surface to sit inside another one', () => {
    render(
      <MenuPanel ariaLabel="Listes" anchored={false} embedded>
        x
      </MenuPanel>
    );
    expect(screen.getByRole('menu').className).toMatch(/embedded/);
  });
});
