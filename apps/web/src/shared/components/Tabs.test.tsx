import { describe, it, expect, vi } from 'vitest';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import { restoreElementAnimate, stubElementAnimate } from '@/test-utils/motion';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Tabs, TabPanel } from '@/shared/components/Tabs';
import countBadgeStyles from '@/shared/components/CountBadge.module.css';
import tabsStyles from '@/shared/components/Tabs.module.css';

type Key = 'a' | 'b' | 'c';

function Harness({
  active,
  onChange,
  disabledKey,
}: Readonly<{ active: Key; onChange: (key: Key) => void; disabledKey?: Key }>) {
  return (
    <>
      <Tabs
        idBase="t"
        ariaLabel="Onglets de test"
        tabs={[
          { key: 'a', label: 'Alpha' },
          { key: 'b', label: 'Beta', badge: 3, disabled: disabledKey === 'b' },
          { key: 'c', label: 'Gamma' },
        ]}
        active={active}
        onChange={onChange}
      />
      <TabPanel idBase="t" tabKey="a" active={active === 'a'}>
        Contenu Alpha
      </TabPanel>
      <TabPanel idBase="t" tabKey="b" active={active === 'b'}>
        Contenu Beta
      </TabPanel>
      <TabPanel idBase="t" tabKey="c" active={active === 'c'}>
        Contenu Gamma
      </TabPanel>
    </>
  );
}

describe('Tabs', () => {
  it('slides the underline from the tab it leaves to the tab it reaches', () => {
    const animate = stubElementAnimate();
    stubMatchMedia(false);
    const tabLeft: Record<string, number> = { 't-tab-a': 0, 't-tab-c': 200 };
    const rect = vi
      .spyOn(Element.prototype, 'getBoundingClientRect')
      .mockImplementation(function measured(this: Element) {
        if (this.getAttribute('role') === 'tablist') return DOMRect.fromRect({ width: 1000 });
        const id = this.closest('[role="tab"]')?.id ?? '';
        const left = tabLeft[id] ?? 0;
        const width = id === 't-tab-a' ? 80 : 40;
        return DOMRect.fromRect({ x: left, y: 0, width, height: 2 });
      });
    const { rerender } = render(<Harness active="a" onChange={vi.fn()} />);
    expect(animate).not.toHaveBeenCalled();

    rerender(<Harness active="c" onChange={vi.fn()} />);

    const [keyframes] = animate.mock.calls[0] as unknown as [Keyframe[]];
    expect(keyframes[0]).toEqual({ transform: 'translateX(-200px) scaleX(2)' });
    expect(animate.mock.contexts[0]).toBe(
      screen.getByRole('tab', { name: 'Gamma' }).querySelector('[data-tab-indicator]')
    );
    rect.mockRestore();
    restoreElementAnimate();
    vi.unstubAllGlobals();
  });

  it('marque le seul onglet actif via aria-selected et affiche son panneau', () => {
    render(<Harness active="a" onChange={vi.fn()} />);
    expect(screen.getByRole('tab', { name: 'Alpha' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tab', { name: 'Beta3' })).toHaveAttribute('aria-selected', 'false');
    expect(screen.getByText('Contenu Alpha')).toBeInTheDocument();
    expect(screen.queryByText('Contenu Beta')).not.toBeInTheDocument();
  });

  it('draws a tab count with CountBadge', () => {
    render(<Harness active="a" onChange={vi.fn()} />);
    const badge = screen.getByText('3').closest(`.${countBadgeStyles.badge}`);
    expect(badge).not.toBeNull();
    expect(badge?.className).toContain(countBadgeStyles.neutral);
  });

  it('a single panel is mounted at a time', () => {
    render(<Harness active="b" onChange={vi.fn()} />);
    expect(screen.queryByText('Contenu Alpha')).not.toBeInTheDocument();
    expect(screen.getByText('Contenu Beta')).toBeInTheDocument();
    expect(screen.queryByText('Contenu Gamma')).not.toBeInTheDocument();
  });

  it('clicking a tab triggers onChange', async () => {
    const onChange = vi.fn();
    render(<Harness active="a" onChange={onChange} />);
    await userEvent.click(screen.getByRole('tab', { name: 'Gamma' }));
    expect(onChange).toHaveBeenCalledWith('c');
  });

  it('the right arrow moves the selection and the focus to the next tab', async () => {
    const user = userEvent.setup();
    render(<Harness active="a" onChange={vi.fn()} />);
    screen.getByRole('tab', { name: 'Alpha' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Beta3' })).toHaveFocus();
  });

  it('a disabled tab is skipped by the arrows and cannot be clicked', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness active="a" onChange={onChange} disabledKey="b" />);
    expect(screen.getByRole('tab', { name: 'Beta3' })).toBeDisabled();

    await user.click(screen.getByRole('tab', { name: 'Beta3' }));
    expect(onChange).not.toHaveBeenCalled();

    screen.getByRole('tab', { name: 'Alpha' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(onChange).toHaveBeenCalledWith('c');
  });

  it('each panel references its tab through aria-labelledby / id', () => {
    render(<Harness active="a" onChange={vi.fn()} />);
    const tab = screen.getByRole('tab', { name: 'Alpha' });
    const panel = screen.getByRole('tabpanel');
    expect(panel).toHaveAttribute('aria-labelledby', tab.id);
    expect(tab).toHaveAttribute('aria-controls', panel.id);
  });

  it('a vertical wheel scrolls the overflowing list sideways and stops at its edges', () => {
    render(<Harness active="a" onChange={vi.fn()} />);
    const list = screen.getByRole('tablist');
    Object.defineProperty(list, 'scrollWidth', { configurable: true, value: 600 });
    Object.defineProperty(list, 'clientWidth', { configurable: true, value: 200 });
    let scrollLeft = 0;
    Object.defineProperty(list, 'scrollLeft', {
      configurable: true,
      get: () => scrollLeft,
      set: (value: number) => {
        scrollLeft = value;
      },
    });
    const scrollBy = vi.fn(({ left }: ScrollToOptions) => {
      scrollLeft += left ?? 0;
    });
    list.scrollBy = scrollBy as typeof list.scrollBy;

    const backAtStart = new WheelEvent('wheel', { deltaY: -40, cancelable: true, bubbles: true });
    list.dispatchEvent(backAtStart);
    expect(backAtStart.defaultPrevented).toBe(false);
    expect(scrollBy).not.toHaveBeenCalled();

    const forward = new WheelEvent('wheel', { deltaY: 40, cancelable: true, bubbles: true });
    list.dispatchEvent(forward);
    expect(forward.defaultPrevented).toBe(true);
    expect(scrollBy).toHaveBeenCalledWith({ left: 40, behavior: 'instant' });

    scrollLeft = 400;
    const forwardAtEnd = new WheelEvent('wheel', { deltaY: 40, cancelable: true, bubbles: true });
    list.dispatchEvent(forwardAtEnd);
    expect(forwardAtEnd.defaultPrevented).toBe(false);
    expect(scrollBy).toHaveBeenCalledTimes(1);
  });

  it('a wheel counting in lines or in pages scrolls a legible distance', () => {
    render(<Harness active="a" onChange={vi.fn()} />);
    const list = screen.getByRole('tablist');
    Object.defineProperty(list, 'scrollWidth', { configurable: true, value: 600 });
    Object.defineProperty(list, 'clientWidth', { configurable: true, value: 200 });
    Object.defineProperty(list, 'scrollLeft', { configurable: true, value: 100 });
    const scrollBy = vi.fn();
    list.scrollBy = scrollBy as typeof list.scrollBy;

    list.dispatchEvent(
      new WheelEvent('wheel', { deltaY: 3, deltaMode: 1, cancelable: true, bubbles: true })
    );
    expect(scrollBy).toHaveBeenLastCalledWith({ left: 48, behavior: 'instant' });

    list.dispatchEvent(
      new WheelEvent('wheel', { deltaY: 1, deltaMode: 2, cancelable: true, bubbles: true })
    );
    expect(scrollBy).toHaveBeenLastCalledWith({ left: 200, behavior: 'instant' });
  });

  it('an iconOnly tab keeps its label as accessible name without drawing it', () => {
    render(
      <Tabs
        idBase="i"
        ariaLabel="Onglets"
        tabs={[
          { key: 'a', label: 'Alpha' },
          { key: 'b', label: 'Rechercher', icon: <span data-testid="icon" />, iconOnly: true },
        ]}
        active="a"
        onChange={vi.fn()}
      />
    );
    const tab = screen.getByRole('tab', { name: 'Rechercher' });
    expect(tab).toHaveAttribute('aria-label', 'Rechercher');
    expect(tab).not.toHaveTextContent('Rechercher');
    expect(screen.getByTestId('icon')).toBeInTheDocument();
  });

  it('the logo variant draws each tab as its logo, the active one outlined rather than filled', () => {
    render(
      <Tabs
        idBase="logos"
        ariaLabel="Plateforme"
        variant="logo"
        tabs={[
          { key: 'a', label: 'Alpha', icon: <svg data-testid="logo-a" />, iconOnly: true },
          { key: 'b', label: 'Beta', icon: <svg data-testid="logo-b" />, iconOnly: true },
        ]}
        active="a"
        onChange={vi.fn()}
      />
    );

    const active = screen.getByRole('tab', { name: 'Alpha' });
    expect(active).toContainElement(screen.getByTestId('logo-a'));
    expect(active).toHaveTextContent('');
    expect(active.className).toContain(tabsStyles.logoTab);
    expect(active.className).toContain(tabsStyles.logoTabActive);
    expect(active.className).not.toContain(tabsStyles.chipTabActive);
    expect(screen.getByRole('tab', { name: 'Beta' }).className).not.toContain(
      tabsStyles.logoTabActive
    );
  });
});
