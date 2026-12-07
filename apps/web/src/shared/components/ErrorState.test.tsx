import { describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { PopcornTapContext } from '@/shared/contexts/PopcornTapContext';
import ErrorState from '@/shared/components/ErrorState';

describe('ErrorState', () => {
  it('rend une page principale avec le code, le titre h1, le message et les actions', () => {
    render(
      <ErrorState
        icon={<svg data-testid="icon" />}
        code="Erreur 404"
        title="Page introuvable"
        message="Cette adresse ne mène nulle part."
        actions={<a href="/">Accueil</a>}
      />
    );

    expect(screen.getByRole('main')).toHaveAttribute('id', 'main-content');
    expect(screen.getByText('Erreur 404')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Page introuvable' })).toBeInTheDocument();
    expect(screen.getByText('Cette adresse ne mène nulle part.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Accueil' })).toBeInTheDocument();
    expect(screen.getByTestId('icon').parentElement).toHaveAttribute('aria-hidden', 'true');
  });

  it('announces the message to the screen reader with the requested role', () => {
    render(
      <ErrorState
        icon={<svg />}
        title="Erreur"
        message="Le serveur ne répond pas."
        messageRole="alert"
        actions={null}
      />
    );

    expect(screen.getByRole('alert')).toHaveTextContent('Le serveur ne répond pas.');
  });

  it('places a footnote under the actions', () => {
    render(
      <ErrorState
        icon={<svg />}
        title="Erreur"
        message="Le serveur ne répond pas."
        actions={<button type="button">Réessayer</button>}
        footnote={<a href="/statut">Voir l’état du service</a>}
      />
    );

    const retry = screen.getByRole('button', { name: 'Réessayer' });
    const footnote = screen.getByRole('link', { name: 'Voir l’état du service' });
    expect(retry.compareDocumentPosition(footnote)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  });

  it('hands clicks on the icon to the hidden game without showing it to assistive tech', () => {
    const tap = vi.fn(() => false);
    render(
      <PopcornTapContext.Provider value={tap}>
        <ErrorState
          icon={<svg data-testid="icon" />}
          title="Erreur"
          message="Oups"
          actions={null}
        />
      </PopcornTapContext.Provider>
    );

    const icon = screen.getByTestId('icon').parentElement!;
    fireEvent.click(icon);
    fireEvent.click(icon);
    expect(tap).toHaveBeenCalledTimes(2);
    expect(icon).toHaveAttribute('aria-hidden', 'true');
    expect(icon).not.toHaveAttribute('tabindex');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
