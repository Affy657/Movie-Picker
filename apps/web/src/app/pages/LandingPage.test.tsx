import { describe, it, expect, afterEach, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { http } from 'msw';
import { apiJson } from '@/mocks/apiJson';
import { buildUserProfile } from '@/test-utils/userProfile';
import { TEST_API_V1 } from '@/mocks/handlers';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import LandingPage from '@/app/pages/LandingPage';
import { pageTitle } from '@/shared/hooks/useDocumentTitle';
import { SITE_URL } from '@/shared/seo/siteMeta';
import { setBaseHandlers } from '@/mocks/server';

vi.mock('@/features/events/components/SpinningWheel', () => ({
  default: () => <div data-testid="spinning-wheel" />,
}));

function renderLanding() {
  return render(
    <AppTestProviders>
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('LandingPage', () => {
  afterEach(() => {
    localStorage.setItem('moviepicker-locale', 'fr');
  });

  it('affiche le titre principal et le canonical de sa propre route', () => {
    renderLanding();
    expect(
      screen.getByRole('heading', { name: /choisissez le film de la soirée/i, level: 1 })
    ).toBeInTheDocument();
    expect(document.title).toBe(pageTitle('Comment ça marche'));
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(
      `${SITE_URL}/decouvrir`
    );
  });

  it('pointe tous ses CTA vers inscription et connexion', () => {
    renderLanding();
    const main = screen.getByRole('main');
    const register = within(main).getAllByRole('link', { name: /^créer un compte$/i });
    const login = within(main).getAllByRole('link', { name: /^se connecter$/i });
    expect(register.length).toBeGreaterThan(1);
    expect(login.length).toBeGreaterThan(1);
    for (const link of register) expect(link).toHaveAttribute('href', '/register');
    for (const link of login) expect(link).toHaveAttribute('href', '/login');
  });

  it('names its author and leads to the technical write-up', () => {
    renderLanding();
    const final = document.getElementById('landing-final')?.closest('section') as HTMLElement;
    expect(final.textContent).toMatch(/Adrien Morand/);
    expect(within(final).getByRole('link', { name: /dossier technique/i })).toHaveAttribute(
      'href',
      '/tech'
    );
  });

  it('unfolds the nine sections of the page', () => {
    renderLanding();
    const main = screen.getByRole('main');
    const headings = within(main)
      .getAllByRole('heading', { level: 2 })
      .map((el) => el.textContent);
    expect(headings).toHaveLength(8);
    expect(within(main).getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('opens the presentation video from the top of the page', async () => {
    const user = userEvent.setup();
    renderLanding();

    await user.click(screen.getByRole('button', { name: 'Voir la vidéo (2 min)' }));

    const dialog = screen.getByRole('dialog', { name: 'Movie Picker en 2 minutes' });
    expect(dialog.querySelector('video')).toHaveAttribute('controls');
  });

  it('tells a friend they can join a night without an account', () => {
    renderLanding();
    const question = screen.getByText('Faut-il un compte pour rejoindre une soirée ?', {
      selector: 'summary',
    });
    expect(question.closest('details')).toHaveTextContent(/^.*\?Non\. Vos amis ouvrent le lien/);
  });

  it('exposes the FAQ as accordions, the first one open', () => {
    renderLanding();
    const questions = screen.getAllByText(/\?$/, { selector: 'summary' });
    expect(questions).toHaveLength(6);
    expect(questions[0]?.closest('details')).toHaveAttribute('open');
    expect(questions[1]?.closest('details')).not.toHaveAttribute('open');
  });

  it('affiche la version anglaise quand la locale est en', () => {
    localStorage.setItem('moviepicker-locale', 'en');
    renderLanding();
    expect(
      screen.getByRole('heading', { name: /pick tonight.s film/i, level: 1 })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { name: /what happens between two movie nights/i, level: 2 })
    ).toBeInTheDocument();
    expect(screen.getByText(/free, no ads, no commitment/i)).toBeInTheDocument();
  });

  describe('signed in', () => {
    setBaseHandlers(
      http.get(`${TEST_API_V1}/auth/me`, () =>
        apiJson<'UserProfileResponse'>(
          buildUserProfile({
            userId: 'u1',
            displayName: 'Alice',
            handle: 'alice',
            emailMasked: 'a***@test.local',
            uiTheme: 'system',
            accentColor: 'default',
          })
        )
      )
    );

    it('the closing call to action offers to create a night instead of signing up or in', async () => {
      renderLanding();
      const main = screen.getByRole('main');
      const finalSection = within(main).getByRole('region', {
        name: /votre prochaine soirée commence ici/i,
      });

      expect(
        await within(finalSection).findByRole('link', { name: /^créer une soirée$/i })
      ).toHaveAttribute('href', '/new');
      expect(within(main).queryByRole('link', { name: /^créer un compte$/i })).toBeNull();
      expect(within(main).queryByRole('link', { name: /^se connecter$/i })).toBeNull();
    });
  });
});
