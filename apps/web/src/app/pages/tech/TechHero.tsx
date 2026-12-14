import { Link } from 'react-router';
import { useTranslation } from '@/shared/i18n';
import { buttonClass, withNudgedText } from '@/shared/components/Button';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { ROUTES } from '@/app/routes';
import { TECH_METRICS, TECH_METRICS_BUILD_DATE } from './generated/techMetrics';
import { TECH_PAGE_LAST_UPDATE } from './lastUpdate';
import { LINKEDIN_PROFILE_URL, SOURCE_REPOSITORY_URL } from './externalProfiles';
import { GitHubLogo, LinkedInLogo } from './TechLogos';
import { useTechFormat } from './techFormat';
import captureLarge from './soiree-1280.webp';
import captureSmall from './soiree-640.webp';
import styles from './techPage.module.css';

const CAPTURE_WIDTH = 1280;
const CAPTURE_HEIGHT = 800;

export default function TechHero() {
  const { t } = useTranslation();
  const format = useTechFormat();

  const metrics: { key: string; value: string; label: string; to?: string }[] = [
    {
      key: 'tests',
      value: format.number(TECH_METRICS.testCases),
      label: t('tech.hero.metricTests'),
    },
    {
      key: 'endpoints',
      value: format.number(TECH_METRICS.endpoints),
      label: t('tech.hero.metricEndpoints'),
      to: ROUTES.apiDocs,
    },
    {
      key: 'releases',
      value: format.number(TECH_METRICS.releases),
      label: t('tech.hero.metricReleases'),
    },
    { key: 'sonar', value: format.number(0), label: t('tech.hero.metricSonar') },
  ];

  return (
    <header className={styles.hero}>
      <p className={styles.eyebrow}>{t('tech.hero.eyebrow')}</p>
      <h1 className={styles.title}>{t('tech.hero.title')}</h1>
      <p className={styles.lead}>{t('tech.hero.lead')}</p>
      <div className={styles.actions}>
        <a
          href={LINKEDIN_PROFILE_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t('tech.hero.linkedinAria')}
          className={buttonClass({ variant: 'primary' })}
        >
          {withNudgedText([
            <LinkedInLogo key="logo" size={ICON_SIZE.md} />,
            t('tech.hero.linkedin'),
          ])}
        </a>
        <a
          href={SOURCE_REPOSITORY_URL}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={t('tech.hero.sourceAria')}
          className={buttonClass({ variant: 'secondary' })}
        >
          {withNudgedText([<GitHubLogo key="logo" size={ICON_SIZE.md} />, t('tech.hero.source')])}
        </a>
        <Link to={ROUTES.apiDocs} className={buttonClass({ variant: 'secondary' })}>
          {withNudgedText(t('tech.hero.apiDocs'))}
        </Link>
        <Link to={ROUTES.howItWorks} className={buttonClass({ variant: 'secondary' })}>
          {withNudgedText(t('tech.hero.tryApp'))}
        </Link>
      </div>
      <ul className={styles.metrics} aria-label={t('tech.hero.metricsLabel')}>
        {metrics.map(({ key, value, label, to }) => (
          <li key={key}>
            {to ? (
              <Link to={to} className={`${styles.metric} ${styles.metricLink}`}>
                <span className={styles.metricValue}>{value}</span>{' '}
                <span className={styles.metricLabel}>{label}</span>
              </Link>
            ) : (
              <span className={styles.metric}>
                <span className={styles.metricValue}>{value}</span>{' '}
                <span className={styles.metricLabel}>{label}</span>
              </span>
            )}
          </li>
        ))}
      </ul>
      <figure className={styles.capture}>
        <img
          className={styles.captureImage}
          src={captureLarge}
          srcSet={`${captureSmall} 640w, ${captureLarge} 1280w`}
          sizes="(min-width: 64rem) 61rem, calc(100vw - 2rem)"
          width={CAPTURE_WIDTH}
          height={CAPTURE_HEIGHT}
          alt={t('tech.hero.captureAlt')}
          loading="lazy"
          decoding="async"
        />
        <figcaption className={styles.captureCaption}>{t('tech.hero.captureCaption')}</figcaption>
      </figure>
      <p className={styles.stamp}>
        {t('tech.hero.stamp', {
          update: format.date(TECH_PAGE_LAST_UPDATE),
          build: format.date(TECH_METRICS_BUILD_DATE),
        })}
      </p>
    </header>
  );
}
