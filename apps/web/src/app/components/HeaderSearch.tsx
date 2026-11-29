import { useLocation } from 'react-router';
import { Search } from 'lucide-react';
import IconButton from '@/shared/components/IconButton';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useTranslation } from '@/shared/i18n';
import { ROUTES } from '@/app/routes';
import { useHomeSearchHidden } from '@/app/pages/home/homeSearchVisibility';
import { useOpenCommandPalette } from './commandPalette/commandPaletteContext';
import styles from './HeaderSearch.module.css';

export default function HeaderSearch() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const homeSearchHidden = useHomeSearchHidden();
  const openCommandPalette = useOpenCommandPalette();

  if (pathname === ROUTES.home && !homeSearchHidden) return null;

  return (
    <IconButton
      ariaLabel={t('globalSearch.open')}
      className={styles.loupe}
      onClick={openCommandPalette}
      aria-haspopup="dialog"
      aria-keyshortcuts="Meta+K Control+K"
    >
      <Search size={ICON_SIZE.lg} aria-hidden />
    </IconButton>
  );
}
