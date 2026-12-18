import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { LocaleProvider } from '@/shared/i18n';
import WatchProviderChips from '@/features/movies/components/WatchProviderChips';

function renderWithLocale(ui: React.ReactElement) {
  return render(<LocaleProvider>{ui}</LocaleProvider>);
}

describe('WatchProviderChips', () => {
  it('opens a provider on its own platform when a direct link is known, TMDB otherwise', () => {
    renderWithLocale(
      <WatchProviderChips
        providers={[
          { providerId: 8, name: 'Netflix', logoPath: null, type: 'flatrate' },
          { providerId: 1899, name: 'HBO Max', logoPath: null, type: 'flatrate' },
        ]}
        watchPageUrl="https://www.themoviedb.org/movie/1/watch"
        directHref={(provider) =>
          provider.providerId === 8 ? 'https://www.netflix.com/title/1' : null
        }
      />
    );
    expect(
      screen.getByRole('link', { name: 'Ouvrir sur Netflix (nouvel onglet)' })
    ).toHaveAttribute('href', 'https://www.netflix.com/title/1');
    expect(screen.getByRole('link', { name: /hbo max.*tmdb/i })).toHaveAttribute(
      'href',
      'https://www.themoviedb.org/movie/1/watch'
    );
  });

  it('shows each platform once, without its ad-supported or channel variants', () => {
    renderWithLocale(
      <WatchProviderChips
        providers={[
          { providerId: 8, name: 'Netflix', logoPath: null, type: 'flatrate' },
          { providerId: 1796, name: 'Netflix Standard with Ads', logoPath: null, type: 'flatrate' },
          { providerId: 1825, name: 'HBO Max Amazon Channel', logoPath: null, type: 'flatrate' },
          { providerId: 1899, name: 'HBO Max', logoPath: null, type: 'flatrate' },
        ]}
      />
    );
    expect(screen.getByText('Netflix')).toBeInTheDocument();
    expect(screen.getByText('HBO Max')).toBeInTheDocument();
    expect(screen.queryByText('Netflix Standard with Ads')).not.toBeInTheDocument();
    expect(screen.queryByText('HBO Max Amazon Channel')).not.toBeInTheDocument();
  });

  it('sans logo TMDB, affiche le nom du fournisseur', () => {
    renderWithLocale(
      <WatchProviderChips
        providers={[
          { providerId: 9999, name: 'Service A', logoPath: null, type: 'flatrate' },
          { providerId: 9998, name: 'Service B', logoPath: null, type: 'rent' },
        ]}
      />
    );
    expect(screen.getByText('Service A')).toBeInTheDocument();
    expect(screen.getByText('Service B')).toBeInTheDocument();
  });

  it("avec logo TMDB, affiche seulement l'icone (nom en aria-label)", () => {
    renderWithLocale(
      <WatchProviderChips
        providers={[
          {
            providerId: 9999,
            name: 'Service Inconnu',
            logoPath: 'https://image.tmdb.org/t/p/w45/test.png',
            type: 'flatrate',
          },
        ]}
      />
    );
    expect(document.querySelector('img[src*="image.tmdb.org"]')).toBeTruthy();
    expect(screen.queryByText('Service Inconnu')).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: /service inconnu.*abonnement/i })).toBeInTheDocument();
  });

  it('groups the offers by mode with an icon labelled Subscription / Rental / Purchase', () => {
    renderWithLocale(
      <WatchProviderChips
        providers={[
          { providerId: 8, name: 'Netflix', logoPath: null, type: 'flatrate' },
          { providerId: 3, name: 'Google Play', logoPath: null, type: 'rent' },
          { providerId: 68, name: 'Microsoft Store', logoPath: null, type: 'buy' },
        ]}
      />
    );
    expect(screen.getByLabelText('Abonnement')).toBeInTheDocument();
    expect(screen.getByLabelText('Location')).toBeInTheDocument();
    expect(screen.getByLabelText('Achat')).toBeInTheDocument();
  });

  it('ne rend rien si liste vide', () => {
    const { container } = renderWithLocale(<WatchProviderChips providers={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('accepte un chemin TMDB relatif pour le logo', () => {
    renderWithLocale(
      <WatchProviderChips
        providers={[
          {
            providerId: 9999,
            name: 'Service Inconnu',
            logoPath: '/t/p/w45/logo.png',
            type: 'flatrate',
          },
        ]}
      />
    );
    const img = document.querySelector('img');
    expect(img?.getAttribute('src')).toMatch(/^https:\/\/image\.tmdb\.org\/t\/p\/w154\//);
  });

  it('provider avec watchPageUrl TMDB : lien vers la page TMDB du film', () => {
    renderWithLocale(
      <WatchProviderChips
        providers={[{ providerId: 8, name: 'Netflix', logoPath: null, type: 'flatrate' }]}
        watchPageUrl="https://www.themoviedb.org/movie/27205/watch"
      />
    );
    const link = screen.getByRole('link', { name: /netflix/i });
    expect(link).toHaveAttribute('href', 'https://www.themoviedb.org/movie/27205/watch');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('provider sans watchPageUrl : pas de lien cliquable', () => {
    renderWithLocale(
      <WatchProviderChips
        providers={[{ providerId: 8, name: 'Netflix', logoPath: null, type: 'flatrate' }]}
      />
    );
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('provider inconnu + watchPageUrl TMDB valide : lien vers TMDB en fallback', () => {
    renderWithLocale(
      <WatchProviderChips
        providers={[
          { providerId: 9999, name: 'Service Inconnu', logoPath: null, type: 'flatrate' },
        ]}
        watchPageUrl="https://www.themoviedb.org/movie/550/watch"
      />
    );
    const link = screen.getByRole('link', { name: /service inconnu/i });
    expect(link).toHaveAttribute('href', 'https://www.themoviedb.org/movie/550/watch');
    expect(link).toHaveAttribute('target', '_blank');
    expect(link).toHaveAttribute('rel', 'noreferrer noopener');
  });

  it('with separators, adds a visual separation between the groups (not on the first one)', () => {
    const { container } = renderWithLocale(
      <WatchProviderChips
        providers={[
          { providerId: 8, name: 'Netflix', logoPath: null, type: 'flatrate' },
          { providerId: 9, name: 'Prime Video', logoPath: null, type: 'rent' },
        ]}
        separators
      />
    );
    const groups = container.querySelectorAll('dl > div');
    expect(groups).toHaveLength(2);
    expect(groups[0]?.className).not.toMatch(/groupSep/);
    expect(groups[1]?.className).toMatch(/groupSep/);
  });

  it('without separators (default behaviour), no separation added', () => {
    const { container } = renderWithLocale(
      <WatchProviderChips
        providers={[
          { providerId: 8, name: 'Netflix', logoPath: null, type: 'flatrate' },
          { providerId: 9, name: 'Prime Video', logoPath: null, type: 'rent' },
        ]}
      />
    );
    const groups = container.querySelectorAll('dl > div');
    expect(groups[1]?.className).not.toMatch(/groupSep/);
  });

  it('agrees the hidden platforms count in the button that shows them', () => {
    const { unmount } = renderWithLocale(
      <WatchProviderChips
        providers={[
          { providerId: 8, name: 'Netflix', logoPath: null, type: 'flatrate' },
          { providerId: 9, name: 'Prime Video', logoPath: null, type: 'flatrate' },
        ]}
        maxVisible={1}
      />
    );
    expect(
      screen.getByRole('button', { name: 'Afficher 1 plateforme supplémentaire' })
    ).toBeInTheDocument();
    unmount();

    renderWithLocale(
      <WatchProviderChips
        providers={[
          { providerId: 8, name: 'Netflix', logoPath: null, type: 'flatrate' },
          { providerId: 9, name: 'Prime Video', logoPath: null, type: 'flatrate' },
          { providerId: 10, name: 'Max', logoPath: null, type: 'flatrate' },
        ]}
        maxVisible={1}
      />
    );
    expect(
      screen.getByRole('button', { name: 'Afficher 2 plateformes supplémentaires' })
    ).toBeInTheDocument();
  });

  it('provider inconnu + watchPageUrl non TMDB : pas de lien', () => {
    renderWithLocale(
      <WatchProviderChips
        providers={[
          { providerId: 9999, name: 'Service Inconnu', logoPath: null, type: 'flatrate' },
        ]}
        watchPageUrl="https://evil.example/phishing"
      />
    );
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.getByText('Service Inconnu')).toBeInTheDocument();
  });
});
