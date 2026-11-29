import { describe, expect, it } from 'vitest';
import { passkeyActivityLabel, passkeyLabel } from '@/features/auth/passkeys/passkeyLabel';
import { buildPasskey } from '@/test-utils/passkey';
import { t as translate } from '@/shared/i18n';
import type { TranslationKey } from '@/shared/i18n';

const t = (key: TranslationKey, params?: Record<string, string>) => translate(key, params, 'fr');

const passkey = buildPasskey;

describe('passkeyLabel', () => {
  it('prefers the name the account gave', () => {
    expect(passkeyLabel(passkey({ name: 'Mon Mac', authenticator: 'iCloudKeychain' }), t)).toBe(
      'Mon Mac'
    );
  });

  it('names the manager that keeps it', () => {
    expect(passkeyLabel(passkey({ authenticator: 'googlePasswordManager' }), t)).toBe(
      'Gestionnaire de mots de passe Google'
    );
  });

  it('falls back on the browser and the system', () => {
    expect(passkeyLabel(passkey({ browser: 'Firefox', operatingSystem: 'Windows' }), t)).toBe(
      'Passkey Firefox sur Windows'
    );
    expect(passkeyLabel(passkey({ browser: 'Firefox' }), t)).toBe('Passkey Firefox');
    expect(passkeyLabel(passkey(), t)).toBe('Passkey');
  });

  it('says when it was added and never used', () => {
    expect(passkeyActivityLabel(passkey(), 'fr', t)).toBe(
      'Ajoutée au compte le 3 nov. 2026, jamais utilisée pour se connecter'
    );
  });

  it('says when it was last used', () => {
    const label = passkeyActivityLabel(
      passkey({ lastUsedAt: new Date(Date.now() - 2 * 3600_000).toISOString() }),
      'fr',
      t
    );

    expect(label).toBe('Ajoutée au compte le 3 nov. 2026, utilisée il y a 2 heures');
  });
});
