import type { ReactNode } from 'react';
import ResponsiveDialog from '@/shared/components/ResponsiveDialog';
import { useTranslation, type TranslationKey } from '@/shared/i18n';
import Keycap from './Keycap';
import styles from './KeyboardShortcutsDialog.module.css';

function isApplePlatform(): boolean {
  return /Mac|iPhone|iPad|iPod/.test(navigator.platform);
}

function Shortcut({ labelKey, keys }: Readonly<{ labelKey: TranslationKey; keys: ReactNode }>) {
  const { t } = useTranslation();
  return (
    <div className={styles.row}>
      <dt>{t(labelKey)}</dt>
      <dd className={styles.keys}>{keys}</dd>
    </div>
  );
}

export default function KeyboardShortcutsDialog({ onClose }: Readonly<{ onClose: () => void }>) {
  const { t } = useTranslation();
  const modifier = isApplePlatform() ? '⌘' : t('commandPalette.keys.control');
  return (
    <ResponsiveDialog open title={t('commandPalette.help.title')} onClose={onClose} size="sm">
      <dl className={styles.list}>
        <Shortcut
          labelKey="commandPalette.help.open"
          keys={
            <>
              <Keycap>{modifier}</Keycap>
              <Keycap>K</Keycap>
            </>
          }
        />
        <Shortcut labelKey="commandPalette.help.slash" keys={<Keycap>/</Keycap>} />
        <Shortcut
          labelKey="commandPalette.help.browse"
          keys={
            <>
              <Keycap>↑</Keycap>
              <Keycap>↓</Keycap>
            </>
          }
        />
        <Shortcut
          labelKey="commandPalette.help.run"
          keys={<Keycap>{t('commandPalette.keys.enter')}</Keycap>}
        />
        <Shortcut
          labelKey="commandPalette.help.close"
          keys={<Keycap>{t('commandPalette.keys.escape')}</Keycap>}
        />
        <Shortcut labelKey="commandPalette.help.help" keys={<Keycap>?</Keycap>} />
      </dl>
    </ResponsiveDialog>
  );
}
