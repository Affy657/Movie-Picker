import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import AssistantsPage from '@/app/pages/AssistantsPage';
import { apiBaseUrl } from '@/shared/api/client';
import { SUPPORT_EMAIL } from '@/shared/support/supportMailto';

const SERVER = `${apiBaseUrl()}/mcp`;

function renderPage() {
  return render(
    <AppTestProviders>
      <MemoryRouter>
        <AssistantsPage />
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('AssistantsPage', () => {
  it('is an indexable page about Movie Picker in Claude and ChatGPT', () => {
    renderPage();

    expect(
      screen.getByRole('heading', { name: 'Movie Picker dans Claude et ChatGPT', level: 1 })
    ).toBeInTheDocument();
    expect(document.title).toBe('Movie Picker dans Claude et ChatGPT');
    expect(document.head.querySelector('link[rel="canonical"]')).toHaveAttribute(
      'href',
      'https://www.movie-picker.fr/assistants'
    );
    expect(
      document.head.querySelector('meta[name="robots"]')?.getAttribute('content') ?? ''
    ).not.toContain('noindex');
  });

  it('opens on an exchange with Claude that asks before acting', () => {
    renderPage();

    const example = screen.getByRole('figure', { name: 'Exemple dans Claude' });
    expect(within(example).getByText(/soirée chez Léa/)).toBeVisible();
    expect(within(example).getByText('Voter pour Parasite')).toBeVisible();
  });

  it('gives the address to paste in Claude and copies it', async () => {
    const user = userEvent.setup();
    renderPage();

    expect(screen.getByRole('tab', { name: 'Claude' })).toHaveAttribute('aria-selected', 'true');
    const steps = screen.getByRole('list', { name: 'Connecter votre assistant' });
    expect(within(steps).getAllByRole('listitem')).toHaveLength(3);
    expect(within(steps).getByText(/Dans Claude, ouvrez Paramètres/)).toBeVisible();
    expect(within(steps).getByText(SERVER)).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Copier l’adresse' }));

    expect(await navigator.clipboard.readText()).toBe(SERVER);
    expect(await screen.findByRole('button', { name: 'Adresse copiée' })).toBeVisible();
  });

  it('gives the command for Claude Code and copies it', async () => {
    const user = userEvent.setup();
    renderPage();

    const command = `claude mcp add --transport http movie-picker ${SERVER}`;
    expect(screen.getByText(command)).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Copier la commande' }));

    expect(await navigator.clipboard.readText()).toBe(command);
    expect(await screen.findByRole('button', { name: 'Commande copiée' })).toBeVisible();
  });

  it('switches to the steps for ChatGPT, with the same address and no Claude Code command', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('tab', { name: 'ChatGPT' }));

    const panel = screen.getByRole('tabpanel', { name: 'ChatGPT' });
    const steps = within(panel).getByRole('list', { name: 'Connecter votre assistant' });
    expect(within(steps).getAllByRole('listitem')).toHaveLength(3);
    expect(
      within(steps).getByText(/Dans ChatGPT, ouvrez Paramètres \/ Applications/)
    ).toBeVisible();
    expect(within(steps).getByText(SERVER)).toBeVisible();
    expect(within(steps).getByText(/si ChatGPT peut agir en votre nom/)).toBeVisible();
    expect(screen.queryByText(/claude mcp add/)).not.toBeInTheDocument();
  });

  it('lists what Claude reads and what it may do in the user name, never deleting', () => {
    renderPage();

    const reads = screen.getByRole('list', { name: 'Lire' });
    expect(within(reads).getAllByRole('listitem')).toHaveLength(4);
    const acts = screen.getByRole('list', { name: 'Agir en votre nom, si vous l’autorisez' });
    expect(within(acts).getAllByRole('listitem')).toHaveLength(6);
    expect(
      within(acts).getByText('Noter le film d’une soirée terminée, de 0,5 à 5 étoiles')
    ).toBeVisible();
    expect(
      within(acts).getByText('Créer une soirée, seul ou dans un de vos groupes')
    ).toBeVisible();
    expect(
      within(acts).getByText('Lancer le tirage d’une soirée dont vous êtes l’hôte')
    ).toBeVisible();
    expect(screen.getByRole('heading', { name: 'Ce que l’assistant peut faire' })).toBeVisible();
    expect(screen.getByText(/L’assistant vous demande avant chaque action/)).toBeVisible();
    expect(screen.getByText(/Rien n’est jamais supprimé/)).toBeVisible();
  });

  it('shows examples of requests', () => {
    renderPage();

    const examples = screen.getByRole('list', { name: 'Exemples de demandes' });
    expect(within(examples).getAllByRole('listitem')).toHaveLength(4);
  });

  it('points to the privacy policy and to the support address', () => {
    renderPage();

    expect(screen.getByRole('link', { name: 'politique de confidentialité' })).toHaveAttribute(
      'href',
      '/politique-de-confidentialite'
    );
    expect(screen.getByRole('link', { name: SUPPORT_EMAIL })).toHaveAttribute(
      'href',
      `mailto:${SUPPORT_EMAIL}`
    );
  });
});
