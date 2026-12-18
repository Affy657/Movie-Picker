import type { ReactNode } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import { restoreElementAnimate, stubElementAnimate } from '@/test-utils/motion';
import { LocaleProvider } from '@/shared/i18n';
import Sheet from './Sheet';

function wrap(ui: ReactNode) {
  return render(<LocaleProvider>{ui}</LocaleProvider>);
}

describe('Sheet', () => {
  it('affiche le titre et le contenu quand ouvert', () => {
    wrap(
      <Sheet open title="Ajouter un film" onClose={vi.fn()}>
        <p>Contenu</p>
      </Sheet>
    );
    expect(screen.getByText('Ajouter un film')).toBeInTheDocument();
    expect(screen.getByText('Contenu')).toBeInTheDocument();
  });

  it('does not render the content when closed', () => {
    wrap(
      <Sheet open={false} title="Ajouter un film" onClose={vi.fn()}>
        <p>Contenu</p>
      </Sheet>
    );
    expect(screen.queryByText('Contenu')).not.toBeInTheDocument();
  });

  it('keeps its content on screen while it slides away', () => {
    vi.useFakeTimers();
    stubElementAnimate();
    stubMatchMedia(false);
    const tree = (open: boolean) => (
      <LocaleProvider>
        <Sheet open={open} title="Ajouter un film" onClose={vi.fn()}>
          <p>Contenu</p>
        </Sheet>
      </LocaleProvider>
    );
    const { rerender } = render(tree(true));

    rerender(tree(false));
    expect(screen.getByText('Contenu')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(screen.queryByText('Contenu')).not.toBeInTheDocument();
    restoreElementAnimate();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('appelle onClose au clic sur le bouton de fermeture', () => {
    const onClose = vi.fn();
    wrap(
      <Sheet open title="Ajouter un film" onClose={onClose}>
        <p>Contenu</p>
      </Sheet>
    );
    fireEvent.click(screen.getByRole('button', { name: /fermer/i }));
    expect(onClose).toHaveBeenCalled();
  });

  it('affiche le footer quand fourni', () => {
    wrap(
      <Sheet open title="Ajouter un film" onClose={vi.fn()} footer={<span>Pied</span>}>
        <p>Contenu</p>
      </Sheet>
    );
    expect(screen.getByText('Pied')).toBeInTheDocument();
  });
});
