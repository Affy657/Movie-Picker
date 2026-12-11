import { NavLink, Outlet, useNavigate } from 'react-router';
import { useIsMobile } from '@/shared/hooks/useIsMobile';
import { useTranslation } from '@/shared/i18n';
import { ROUTES } from '@/app/routes';
import type { UserProfile } from '@/features/auth/types';
import AccountIdentityHeader from './AccountIdentityHeader';
import { ACCOUNT_RUBRIQUES, rubriqueNeedsAttention } from './accountRubriques';
import styles from './AccountLayout.module.css';
import { ICON_SIZE } from '@/shared/components/iconSize';
import BackLink from '@/shared/components/BackLink';

export default function AccountLayout({ user }: Readonly<{ user: UserProfile }>) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const navigate = useNavigate();

  return (
    <div className={styles.account}>
      {isMobile ? (
        <div className={styles.mobileSubHeader}>
          <BackLink onClick={() => navigate(ROUTES.account)}>
            {t('auth.account.backToAccount')}
          </BackLink>
        </div>
      ) : (
        <div className={styles.rail}>
          <AccountIdentityHeader user={user} variant="desktop" />
          <nav className={styles.rubrics} aria-label={t('auth.account.rubricsNavAriaLabel')}>
            {ACCOUNT_RUBRIQUES.map((rubrique) => {
              const Icon = rubrique.icon;
              const showDot = rubriqueNeedsAttention(rubrique.key, user);
              return (
                <NavLink
                  key={rubrique.key}
                  to={rubrique.to}
                  end
                  className={({ isActive }) =>
                    isActive ? `${styles.rubric} ${styles.rubricActive}` : styles.rubric
                  }
                >
                  <Icon size={ICON_SIZE.lg} aria-hidden />
                  <span>{t(rubrique.labelKey)}</span>
                  {showDot && (
                    <>
                      <span className={styles.rubricDot} aria-hidden="true" />
                      <span className="visually-hidden">{t('auth.account.attentionSuffix')}</span>
                    </>
                  )}
                </NavLink>
              );
            })}
          </nav>
        </div>
      )}

      <div className={styles.panel}>
        <Outlet />
      </div>
    </div>
  );
}
