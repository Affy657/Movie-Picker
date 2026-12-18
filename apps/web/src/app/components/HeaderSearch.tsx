import { Search } from 'lucide-react';
import IconButton from '@/shared/components/IconButton';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useTranslation } from '@/shared/i18n';
import { useOpenCommandPalette } from './commandPalette/commandPaletteContext';
import styles from './HeaderSearch.module.css';

const SHORTCUT = 'Meta+K Control+K';

export default function HeaderSearch() {
  const { t } = useTranslation();
  const openCommandPalette = useOpenCommandPalette();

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
