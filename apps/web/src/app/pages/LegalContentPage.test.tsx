import type { ReactElement } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import LegalNoticePage from '@/app/pages/LegalNoticePage';
import PrivacyPolicyPage from '@/app/pages/PrivacyPolicyPage';
import { fr } from '@/shared/i18n/locales/fr';
import { SUPPORT_EMAIL } from '@/shared/support/supportMailto';

function descriptionOf(page: ReactElement): string | null {
  render(
    <AppTestProviders>
      <MemoryRouter>{page}</MemoryRouter>
    </AppTestProviders>
  );
  return document.head.querySelector('meta[name="description"]')?.getAttribute('content') ?? null;
}

describe('LegalContentPage', () => {
  it('describes the legal notice with its own introduction', () => {
    expect(descriptionOf(<LegalNoticePage />)).toBe(fr.legal.noticeIntro);
  });

  it('describes the privacy policy with its own introduction', () => {
    expect(descriptionOf(<PrivacyPolicyPage />)).toBe(fr.legal.privacyIntro);
  });

  it('credits Movie of the Night for the streaming links, with a link to its page', () => {
    descriptionOf(<LegalNoticePage />);

    expect(
      screen.getByRole('link', { name: 'Streaming Availability API by Movie of the Night' })
    ).toHaveAttribute('href', 'https://www.movieofthenight.com/about/api');
  });

  it('credits JustWatch for the streaming availability', () => {
    descriptionOf(<LegalNoticePage />);

    expect(
      screen.getByText(/disponibilités en streaming viennent de JustWatch/)
    ).toBeInTheDocument();
  });

  it('names the streaming platforms whose logos it shows as their owners’ trademarks', () => {
    descriptionOf(<LegalNoticePage />);

    expect(
      screen.getByText(
        /Netflix, Prime Video, Disney\+, Canal\+ et Apple TV sont des marques de leurs propriétaires/
      )
    ).toHaveTextContent('Movie Picker n’est affilié à aucune de ces plateformes');
  });

  it('tells what Movie Picker keeps about a connected assistant and how long', () => {
    render(
      <AppTestProviders>
        <MemoryRouter>
          <PrivacyPolicyPage />
        </MemoryRouter>
      </AppTestProviders>
    );

    const title = screen.getByRole('heading', { name: 'Assistants connectés', level: 2 });
    const section = title.closest('section');
    if (!section) throw new Error('assistants section not found');
    expect(section).toHaveTextContent(/jamais les jetons eux-mêmes/);
    expect(section).toHaveTextContent(/30 jours sans usage/);
    expect(section).toHaveTextContent(/comme Claude ou ChatGPT/);
    expect(section).toHaveTextContent(/Anthropic pour Claude, OpenAI pour ChatGPT/);
  });

  it('lists the photo rules under the anchor the moderation e-mails link to', () => {
    descriptionOf(<LegalNoticePage />);

    const title = screen.getByRole('heading', { name: 'Règles des photos', level: 2 });
    const rules = title.closest('section');
    if (!rules) throw new Error('rules section not found');
    expect(rules).toHaveAttribute('id', 'regles');
    expect(rules.querySelectorAll('ol > li')).toHaveLength(4);
    expect(rules).toHaveTextContent(/s’il sert au spam ou est piloté par un robot \(règle 5\)/);
    expect(within(rules).getByRole('link', { name: SUPPORT_EMAIL })).toHaveAttribute(
      'href',
      `mailto:${SUPPORT_EMAIL}`
    );
  });

  it('brings the section named by the address into view, as the e-mails link to it', () => {
    const scrolled: Element[] = [];
    const scrollIntoView = vi
      .spyOn(Element.prototype, 'scrollIntoView')
      .mockImplementation(function record(this: Element) {
        scrolled.push(this);
      });
    render(
      <AppTestProviders>
        <MemoryRouter initialEntries={['/mentions-legales#regles']}>
          <LegalNoticePage />
        </MemoryRouter>
      </AppTestProviders>
    );

    expect(scrolled.map((element) => element.id)).toEqual(['regles']);
    scrollIntoView.mockRestore();
  });
});
