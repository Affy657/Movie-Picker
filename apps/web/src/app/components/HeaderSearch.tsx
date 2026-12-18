import { Search } from 'lucide-react';
import IconButton from '@/shared/components/IconButton';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useMediaQuery } from '@/shared/hooks/useMediaQuery';
import { useTranslation } from '@/shared/i18n';
import Keycap from './commandPalette/Keycap';
import { isApplePlatform } from './commandPalette/applePlatform';
import { useOpenCommandPalette } from './commandPalette/commandPaletteContext';
import styles from './HeaderSearch.module.css';

const SEARCH_FIELD_QUERY = '(min-width: 80rem)';

const SHORTCUT = 'Meta+K Control+K';

export default function HeaderSearch() {
  const { t } = useTranslation();
  const showsField = useMediaQuery(SEARCH_FIELD_QUERY);
  const openCommandPalette = useOpenCommandPalette();

  if (!showsField) {
    return (
      <IconButton
        ariaLabel={t('globalSearch.open')}
        className={styles.loupe}
        onClick={openCommandPalette}
        aria-haspopup="dialog"
        aria-keyshortcuts={SHORTCUT}
      >
        <Search size={ICON_SIZE.lg} aria-hidden />
      </IconButton>
    );
  }

  return (
    <button
      type="button"
      className={styles.field}
      onClick={openCommandPalette}
      aria-label={t('globalSearch.open')}
      aria-haspopup="dialog"
      aria-keyshortcuts={SHORTCUT}
    >
      <Search size={ICON_SIZE.sm} aria-hidden className={styles.fieldIcon} />
      <span className={styles.fieldHint}>{t('globalSearch.placeholder')}</span>
      <span className={styles.fieldKeys} aria-hidden="true">
        <Keycap>{isApplePlatform() ? '⌘' : t('commandPalette.keys.control')}</Keycap>
        <Keycap>K</Keycap>
      </span>
    </button>
  );
}
