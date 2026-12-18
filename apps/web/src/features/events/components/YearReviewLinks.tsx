import { Link } from 'react-router';
import { ChevronDown, GalleryVerticalEnd } from 'lucide-react';
import { buttonClass } from '@/shared/components/Button';
import { MenuItem, MenuPanel } from '@/shared/components/Menu';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useMenuState } from '@/shared/hooks/useMenuState';
import { useTranslation } from '@/shared/i18n';
import styles from './YearReviewLinks.module.css';

type YearReviewLinksProps = {
  years: readonly number[];
  linkTo: (year: number) => string;
};

const icon = <GalleryVerticalEnd size={ICON_SIZE.sm} aria-hidden />;

function YearReviewMenu({ years, linkTo }: Readonly<YearReviewLinksProps>) {
  const { t } = useTranslation();
  const menu = useMenuState({ align: 'right' });
  const label = t('groups.yearReview.archiveMenu');
  return (
    <div ref={menu.containerRef} className={styles.menu}>
      <button
        {...menu.triggerProps}
        type="button"
        className={buttonClass({ variant: menu.open ? 'soft' : 'ghost', size: 'sm' })}
      >
        {icon}
        <span>{label}</span>
        <ChevronDown size={ICON_SIZE.sm} aria-hidden />
      </button>
      {menu.open ? (
        <MenuPanel {...menu.panelProps} ariaLabel={label}>
          {years.map((year) => (
            <MenuItem key={year} to={linkTo(year)} icon={icon} onClick={menu.close}>
              {t('groups.yearReview.archiveLink', { year })}
            </MenuItem>
          ))}
        </MenuPanel>
      ) : null}
    </div>
  );
}

export default function YearReviewLinks({ years, linkTo }: Readonly<YearReviewLinksProps>) {
  const { t } = useTranslation();
  const [only] = years;
  if (only === undefined) return null;
  if (years.length > 1) return <YearReviewMenu years={years} linkTo={linkTo} />;
  return (
    <Link to={linkTo(only)} className={buttonClass({ variant: 'ghost', size: 'sm' })}>
      {icon}
      <span>{t('groups.yearReview.archiveLink', { year: only })}</span>
    </Link>
  );
}
