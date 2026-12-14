import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import InstallPwaDialog from '@/shared/components/InstallPwaDialog';
import modalStyles from '@/shared/components/Modal.module.css';
import { AppTestProviders } from '@/test-utils/queryWrapper';

function renderDialog(mode: 'ios' | 'in_app' | 'generic', onClose = vi.fn()) {
  return {
    onClose,
    ...render(
      <AppTestProviders>
        <InstallPwaDialog open mode={mode} onClose={onClose} />
      </AppTestProviders>
    ),
  };
}

const SAFARI_26 =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1';
const SAFARI_18 =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1';

function useUserAgent(userAgent: string) {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(userAgent);
}

function stepTexts() {
  return screen.getAllByRole('listitem').map((item) => item.textContent);
}

describe('InstallPwaDialog', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('walks Safari 26 through the ⋯ menu and the web app switch', () => {
    useUserAgent(SAFARI_26);
    renderDialog('ios');

    expect(
      screen.getByRole('heading', { name: /ajouter à l['’]écran d['’]accueil/i })
    ).toBeInTheDocument();
    const steps = stepTexts();
    expect(steps).toHaveLength(4);
    expect(steps[0]).toMatch(/⋯ à droite de l’adresse/);
    expect(steps[1]).toMatch(/partager/i);
    expect(steps[2]).toMatch(/sur l’écran d’accueil/i);
    expect(steps[3]).toMatch(/ouvrir en tant qu’app web/i);
    expect(screen.getByText(/partager est déjà dans la barre/i)).toBeInTheDocument();
  });

  it('keeps the Share button steps before Safari 26', () => {
    useUserAgent(SAFARI_18);
    renderDialog('ios');

    const steps = stepTexts();
    expect(steps).toHaveLength(3);
    expect(steps[0]).toMatch(/partager/i);
    expect(steps[1]).toMatch(/sur l’écran d’accueil/i);
    expect(screen.queryByText(/déjà dans la barre/i)).not.toBeInTheDocument();
  });

  it('closes the iOS guide with its Got it button', async () => {
    useUserAgent(SAFARI_26);
    const user = userEvent.setup();
    const { onClose } = renderDialog('ios');

    await user.click(screen.getByRole('button', { name: 'Compris' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('describes the iOS guide with its steps', () => {
    useUserAgent(SAFARI_26);
    renderDialog('ios');

    expect(screen.getByRole('dialog')).toHaveAccessibleDescription(/sur l’écran d’accueil/i);
  });

  it('propose de copier le lien en navigateur in-app', () => {
    renderDialog('in_app');

    expect(screen.getByRole('heading', { name: /ouvrir dans le navigateur/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /copier le lien/i })).toBeInTheDocument();
  });

  it('closes the generic modal through the main button', async () => {
    const user = userEvent.setup();
    const { onClose } = renderDialog('generic');

    const closeButtons = screen.getAllByRole('button', { name: /fermer/i });
    const primaryClose = closeButtons.at(-1);
    if (!primaryClose) throw new Error('missing close button');
    await user.click(primaryClose);
    expect(onClose).toHaveBeenCalled();
  });

  it('describes itself with its intro and keeps its action below the scrolling steps', () => {
    renderDialog('generic');

    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveClass(modalStyles.column!);
    expect(dialog).toHaveAccessibleDescription(/cherchez l’option dans le menu du navigateur/i);

    const body = screen.getByRole('list').closest(`.${modalStyles.body}`);
    expect(body).not.toBeNull();
    const closeButtons = screen.getAllByRole('button', { name: /fermer/i });
    const primaryClose = closeButtons.at(-1)!;
    expect(body).not.toContainElement(primaryClose);
    expect(primaryClose.closest(`.${modalStyles.actions}`)?.parentElement).toHaveClass(
      modalStyles.footer!
    );
  });
});
