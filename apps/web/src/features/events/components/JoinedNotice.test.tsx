import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import JoinedNotice from '@/features/events/components/JoinedNotice';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import { rememberGuestReturnToken } from '@/shared/utils/guestReturnLink';
import TopNoticeQueueProvider from '@/app/components/TopNoticeQueueProvider';
import { useTopNoticeTurn } from '@/shared/hooks/topNoticeQueue';

function InAppBannerProbe() {
  const shown = useTopNoticeTurn('inAppBrowser', true);
  return shown ? <p>Bandeau du navigateur intégré</p> : null;
}

function renderNotice(onClose: () => void) {
  return render(
    <AppTestProviders>
      <MemoryRouter>
        <JoinedNotice slug="soiree" onClose={onClose} />
      </MemoryRouter>
    </AppTestProviders>
  );
}

describe('JoinedNotice', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('gives a guest the return link and the account, and stays until closed', () => {
    vi.useFakeTimers();
    rememberGuestReturnToken('tok_1');
    const onClose = vi.fn();
    renderNotice(onClose);

    expect(
      screen.getByText(
        'Gardez ce lien pour retrouver votre place depuis un autre appareil ou navigateur.'
      )
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copier mon lien' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Créer un compte' })).toHaveAttribute(
      'href',
      `/register?returnTo=${encodeURIComponent('/e/soiree')}`
    );
    act(() => vi.advanceTimersByTime(20_000));
    expect(onClose).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it('closes by itself for a visitor without a return link', () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    renderNotice(onClose);

    expect(
      screen.getByText('Proposez vos films et votez pour ceux des autres.')
    ).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(8_000));
    expect(onClose).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it('waits for the in-app browser banner, two notices never pile up at the top', () => {
    rememberGuestReturnToken('tok_1');
    render(
      <AppTestProviders>
        <MemoryRouter>
          <TopNoticeQueueProvider>
            <InAppBannerProbe />
            <JoinedNotice slug="soiree" onClose={vi.fn()} />
          </TopNoticeQueueProvider>
        </MemoryRouter>
      </AppTestProviders>
    );

    expect(screen.getByText('Bandeau du navigateur intégré')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Copier mon lien' })).not.toBeInTheDocument();
  });
});
