import { useState } from 'react';
import clsx from 'clsx';
import { Download } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { useTranslation, type TranslationKey } from '@/shared/i18n';
import { ROUTES } from '@/app/routes';
import { APP_VERSION } from '@/shared/appVersion';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { usePwaInstallClick } from '@/shared/hooks/usePwaInstall';
import { returnToOf } from '@/shared/utils/returnTo';
import AccountChoiceLinks from '@/shared/components/AccountChoiceLinks';
import ProposeIdeaButton from './ProposeIdeaButton';
import SupportReportButton from './SupportReportButton';
import InstallPwaDialog from '@/shared/components/InstallPwaDialog';
import { useCloseOnPageChange } from '@/shared/hooks/useCloseOnPageChange';
import ConsentDialog from '@/shared/components/ConsentDialog';
import LanguageSelector from './LanguageSelector';
import ThemeToggle from './ThemeToggle';
import PopcornRunnerButton from './PopcornRunnerButton';
import { BRAND_NAME } from '@/shared/brand/brandArt';
import { BrandWordmark } from '@/shared/brand/BrandWordmark';
import { ICON_SIZE } from '@/shared/components/iconSize';
import styles from './Footer.module.css';

type FooterProps = {
  clearMobileNav?: boolean;
};

function GitHubIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="currentColor"
      className={styles.socialIcon}
      aria-hidden="true"
      focusable="false"
    >
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" />
    </svg>
  );
}

function LinkedInIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="currentColor"
      className={styles.socialIcon}
      aria-hidden="true"
      focusable="false"
    >
      <path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
      <rect x="2" y="9" width="4" height="12" />
      <circle cx="4" cy="4" r="2" />
    </svg>
  );
}

const CURRENT_YEAR = new Date().getFullYear();

type FooterNavLink = { to: string; labelKey: TranslationKey };

const MEMBER_NAV_LINKS: ReadonlyArray<FooterNavLink> = [
  { to: ROUTES.myEvents, labelKey: 'nav.myEvents' },
  { to: ROUTES.createEvent, labelKey: 'nav.createEvent' },
  { to: ROUTES.lists, labelKey: 'nav.lists' },
  { to: ROUTES.groups, labelKey: 'nav.myGroups' },
  { to: ROUTES.account, labelKey: 'nav.account' },
];

const MOVIE_LINKS: ReadonlyArray<FooterNavLink> = [
  { to: ROUTES.showcaseNowPlaying, labelKey: 'footer.nowPlaying' },
  { to: ROUTES.showcaseMostProposed, labelKey: 'showcase.sections.mostProposedTitle' },
  { to: ROUTES.showcaseThemes, labelKey: 'footer.themes' },
  { to: ROUTES.movieCollections, labelKey: 'showcase.sections.collectionsTitle' },
  { to: ROUTES.letterboxdTop, labelKey: 'letterboxdTop.title' },
];

function FooterNavLinks({ links }: Readonly<{ links: ReadonlyArray<FooterNavLink> }>) {
  const { t } = useTranslation();
  return links.map(({ to, labelKey }) => (
    <li key={to}>
      <Link to={to} className={styles.colLink}>
        {t(labelKey)}
      </Link>
    </li>
  ));
}

function SessionNavLinks() {
  const { user, isLoading } = useAuth();
  const location = useLocation();
  if (user) return <FooterNavLinks links={MEMBER_NAV_LINKS} />;
  if (isLoading) return null;
  return (
    <li className={styles.accountChoice}>
      <AccountChoiceLinks returnTo={returnToOf(location)} linkClassName={styles.colLink} />
    </li>
  );
}

export default function Footer({ clearMobileNav = false }: Readonly<FooterProps>) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const {
    shouldShow: showInstall,
    mode: installMode,
    guideOpen: installGuideOpen,
    guideMode: installGuideMode,
    onClick: onInstallClick,
    closeGuide: closeInstallGuide,
  } = usePwaInstallClick('footer');
  const [consentDialogOpen, setConsentDialogOpen] = useState(false);
  useCloseOnPageChange(() => {
    closeInstallGuide();
    setConsentDialogOpen(false);
  });

  return (
    <footer
      className={clsx(styles.footer, clearMobileNav && styles.aboveMobileNav)}
      aria-label={t('footer.ariaLabel')}
    >
      <div className={styles.inner}>
        <div className={styles.brand}>
          <Link to={ROUTES.home} className={styles.brandLink} aria-label={BRAND_NAME}>
            <BrandWordmark className={styles.brandName} />
          </Link>
          <p className={styles.brandTagline}>{t('footer.tagline')}</p>
          {showInstall ? (
            <button
              type="button"
              className={clsx(styles.socialLink, styles.colButtonReset, styles.brandAction)}
              aria-haspopup={installMode === 'native' ? undefined : 'dialog'}
              onClick={() => void onInstallClick()}
            >
              <Download
                className={styles.socialIcon}
                size={ICON_SIZE.xl}
                aria-hidden="true"
                focusable="false"
              />
              {t('pwaInstall.trigger')}
            </button>
          ) : null}
          <ul className={styles.socialList} aria-label={t('footer.socialTitle')}>
            <li>
              <a
                href="https://github.com/Affy657/Movie-Picker"
                target="_blank"
                rel="noopener noreferrer"
                className={styles.socialLink}
                aria-label={t('footer.githubLabel')}
              >
                <GitHubIcon />
                {t('footer.sourceCode')}
              </a>
            </li>
            <li>
              <a
                href="https://www.linkedin.com/in/adrien-morand/"
                target="_blank"
                rel="noopener noreferrer"
                className={styles.socialLink}
                aria-label={t('footer.linkedinLabel')}
              >
                <LinkedInIcon />
                LinkedIn
              </a>
            </li>
          </ul>
        </div>

        <div className={styles.col}>
          <p className={styles.colTitle}>{t('footer.navTitle')}</p>
          <ul className={styles.colList}>
            <li>
              <Link to={ROUTES.home} className={styles.colLink}>
                {t('nav.home')}
              </Link>
            </li>
            <li>
              <Link to={ROUTES.howItWorks} className={styles.colLink}>
                {t('nav.landing.howItWorks')}
              </Link>
            </li>
            <SessionNavLinks />
          </ul>
        </div>

        <div className={styles.col}>
          <p className={styles.colTitle}>{t('footer.moviesTitle')}</p>
          <ul className={styles.colList}>
            <FooterNavLinks links={MOVIE_LINKS} />
          </ul>
        </div>

        <div className={styles.col}>
          <p className={styles.colTitle}>{t('footer.helpTitle')}</p>
          <ul className={styles.colList}>
            <li>
              <SupportReportButton className={clsx(styles.colLink, styles.colButtonReset)} />
            </li>
            {user ? (
              <li>
                <ProposeIdeaButton className={clsx(styles.colLink, styles.colButtonReset)} />
              </li>
            ) : null}
            <li>
              <Link to={ROUTES.assistants} className={styles.colLink}>
                {t('footer.assistants')}
              </Link>
            </li>
            <li>
              <Link to={ROUTES.donate} className={styles.colLink}>
                {t('footer.donate')}
              </Link>
            </li>
            <li>
              <Link to={ROUTES.tech} className={styles.colLink}>
                {t('footer.tech')}
              </Link>
            </li>
            <li>
              <Link to={ROUTES.serviceStatus} className={styles.colLink}>
                {t('footer.serviceStatus')}
              </Link>
            </li>
          </ul>
        </div>

        <div className={styles.col}>
          <p className={styles.colTitle}>{t('footer.legalTitle')}</p>
          <ul className={styles.colList}>
            <li>
              <Link to={ROUTES.legalNotice} className={styles.colLink}>
                {t('footer.legalNotice')}
              </Link>
            </li>
            <li>
              <Link to={ROUTES.privacyPolicy} className={styles.colLink}>
                {t('footer.privacyPolicy')}
              </Link>
            </li>
            <li>
              <button
                type="button"
                className={clsx(styles.colLink, styles.colButtonReset)}
                aria-haspopup="dialog"
                onClick={() => setConsentDialogOpen(true)}
              >
                {t('footer.manageCookies')}
              </button>
            </li>
          </ul>
        </div>
      </div>

      <div className={styles.bottom}>
        <div className={styles.meta}>
          <div className={styles.copyrightRow}>
            <p className={styles.copyright}>
              {t('footer.copyright', { year: String(CURRENT_YEAR), version: APP_VERSION })}
            </p>
            <Link to={ROUTES.releaseNotes} className={styles.releaseNotesLink}>
              {t('footer.releaseNotes')}
            </Link>
          </div>
          <p className={styles.tmdb}>
            {t('footer.tmdbPrefix')}{' '}
            <a
              href="https://www.themoviedb.org/"
              target="_blank"
              rel="noopener noreferrer"
              className={styles.tmdbLink}
              aria-label={t('footer.tmdbLinkAria')}
            >
              TMDB
            </a>{' '}
            {t('footer.sourcesAnd')}{' '}
            <a
              href="https://www.justwatch.com/"
              target="_blank"
              rel="noopener noreferrer"
              className={styles.tmdbLink}
              aria-label={t('footer.justWatchLinkAria')}
            >
              JustWatch
            </a>
            {t('footer.tmdbSuffix')}
          </p>
        </div>

        <PopcornRunnerButton className={styles.popcornRunner} />

        <div className={styles.settings}>
          <div className={styles.appearance}>
            <label
              className={styles.appearanceLabel}
              htmlFor="footer-language"
              id="footer-language-label"
            >
              {t('footer.languageTitle')}
            </label>
            <LanguageSelector
              id="footer-language"
              ariaLabelledBy="footer-language-label"
              inline
              placement="top"
            />
          </div>
          <div className={styles.appearance}>
            <span className={styles.appearanceLabel} id="footer-theme-label">
              {t('footer.appearanceTitle')}
            </span>
            <ThemeToggle
              id="footer-theme"
              ariaLabelledBy="footer-theme-label"
              size="sm"
              iconOnly
              className={styles.appearanceToggle}
            />
          </div>
        </div>
      </div>
      {installGuideOpen ? (
        <InstallPwaDialog open mode={installGuideMode} onClose={closeInstallGuide} />
      ) : null}
      {consentDialogOpen ? (
        <ConsentDialog open onClose={() => setConsentDialogOpen(false)} />
      ) : null}
    </footer>
  );
}
