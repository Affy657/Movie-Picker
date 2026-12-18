import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import GuestKeptNotice from '@/features/auth/components/GuestKeptNotice';
import { LocaleProvider } from '@/shared/i18n';
import { useAuth } from '@/features/auth/contexts/AuthContext';

vi.mock('@/features/auth/contexts/AuthContext', () => ({ useAuth: vi.fn() }));

function renderFor(guest: { userId: string; displayName: string } | null) {
  vi.mocked(useAuth).mockReturnValue({ guest } as ReturnType<typeof useAuth>);
  return render(
    <LocaleProvider>
      <GuestKeptNotice />
    </LocaleProvider>
  );
}

describe('GuestKeptNotice', () => {
  it('tells a guest that the night moves into the account', () => {
    renderFor({ userId: 'g1', displayName: 'Hugo' });

    expect(
      screen.getByText('Votre soirée, vos votes et vos notes passent dans le compte.')
    ).toBeInTheDocument();
  });

  it('says nothing to a visitor', () => {
    const { container } = renderFor(null);

    expect(container).toBeEmptyDOMElement();
  });
});
