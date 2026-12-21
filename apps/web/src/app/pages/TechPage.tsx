import '@/app/pages/tech/techStrings';
import type { ComponentType, ReactNode } from 'react';
import { Link } from 'react-router';
import PageLayout from '@/shared/components/PageLayout';
import { usePageSeo } from '@/shared/hooks/usePageSeo';
import { SITE_URL } from '@/shared/seo/siteMeta';
import { useTranslation, type TranslationKey } from '@/shared/i18n';
import { ROUTES } from '@/app/routes';
import TechHero from './tech/TechHero';
import { SOURCE_REPOSITORY_URL } from './tech/externalProfiles';
import {
  ACCOUNT_DELETION_COLLECTIONS,
  AgentsDiagram,
  ArchitectureDiagram,
  ConcurrencyDiagram,
  ContractDiagram,
  DeletionDiagram,
  DeliveryDiagram,
  HexagonalDiagram,
} from './tech/TechDiagrams';
import { TECH_POINTS, type TechPoint, type TechPointId } from './tech/techPoints';
import { TECH_METRICS } from './tech/generated/techMetrics';
import { useTechFormat } from './tech/techFormat';
import styles from './tech/techPage.module.css';

const POINT_DIAGRAMS: Record<TechPointId, ComponentType> = {
  concurrency: ConcurrencyDiagram,
  hexagonal: HexagonalDiagram,
  contract: ContractDiagram,
  deletion: DeletionDiagram,
  delivery: DeliveryDiagram,
  agents: AgentsDiagram,
};

const TECHNOLOGY_ROWS = [
  'server',
  'data',
  'front',
  'tests',
  'infrastructure',
  'delivery',
  'operations',
] as const;
const SECURITY_ROWS = [
  'authentication',
  'passwords',
  'abuse',
  'browser',
  'dependencies',
  'cloud',
  'privacy',
] as const;
const OPERATION_ROWS = ['errors', 'alerts', 'health', 'tracing', 'backups'] as const;
const CHOICES = ['database', 'session', 'hosting', 'front'] as const;

const POINT_VALUES = {
  useCases: TECH_METRICS.useCases,
  ports: TECH_METRICS.ports,
  repositories: TECH_METRICS.doubledRepositories,
  rules: TECH_METRICS.architectureRules,
  jobs: TECH_METRICS.ciJobs,
  pages: TECH_METRICS.lighthousePages,
  count: ACCOUNT_DELETION_COLLECTIONS.length,
};

function codeHref(path: string): string {
  return path.endsWith('/')
    ? `${SOURCE_REPOSITORY_URL}/tree/master/${path.slice(0, -1)}`
    : `${SOURCE_REPOSITORY_URL}/blob/master/${path}`;
}

function codeLabel(path: string): string {
  return path.endsWith('/') ? path : (path.split('/').at(-1) ?? path);
}

function Section({
  id,
  title,
  children,
}: Readonly<{ id: string; title: string; children: ReactNode }>) {
  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 id={id} className={styles.sectionTitle}>
        {title}
      </h2>
      {children}
    </section>
  );
}

function Facts({
  rows,
}: Readonly<{ rows: readonly { key: string; term: string; detail: string }[] }>) {
  return (
    <dl className={styles.facts}>
      {rows.map(({ key, term, detail }) => (
        <div key={key} className={styles.fact}>
          <dt className={styles.factTerm}>{term}</dt>
          <dd className={styles.factDetail}>{detail}</dd>
        </div>
      ))}
    </dl>
  );
}

function PointArticle({ point }: Readonly<{ point: TechPoint }>) {
  const { t } = useTranslation();
  const Diagram = POINT_DIAGRAMS[point.id];
  const title = t(`tech.points.${point.id}.title` as TranslationKey);

  return (
    <article className={styles.point} aria-labelledby={`point-${point.id}`}>
      <div className={styles.pointHead}>
        <h3 id={`point-${point.id}`} className={styles.pointTitle}>
          {title}
        </h3>
        <dl className={styles.pointFacts}>
          {point.facts.map((fact) => (
            <div key={fact} className={styles.pointFact}>
              <dt className={styles.pointTerm}>{t(`tech.points.${fact}`)}</dt>
              <dd className={styles.pointDetail}>
                {t(`tech.points.${point.id}.${fact}` as TranslationKey, POINT_VALUES)}
              </dd>
            </div>
          ))}
        </dl>
      </div>
      <Diagram />
      <ul className={styles.code} aria-label={t('tech.points.codeLabel', { title })}>
        {point.page ? (
          <li>
            <Link to={point.page} className={styles.codeLink}>
              {t(`tech.points.${point.id}.page` as TranslationKey)}
            </Link>
          </li>
        ) : null}
        {point.code.map((path) => (
          <li key={path}>
            <a
              href={codeHref(path)}
              target="_blank"
              rel="noopener noreferrer"
              className={styles.codeLink}
            >
              {codeLabel(path)}
            </a>
          </li>
        ))}
      </ul>
    </article>
  );
}

export default function TechPage() {
  const { t } = useTranslation();
  const format = useTechFormat();

  usePageSeo({
    title: t('common.pageTitle', { segment: t('tech.seoTitle') }),
    description: t('tech.seoDescription'),
    imageAlt: t('tech.ogImageAlt'),
    canonical: `${SITE_URL}${ROUTES.tech}`,
    ogType: 'article',
  });

  const rows = (
    group: 'technologies' | 'security' | 'operations',
    keys: readonly string[],
    values = {}
  ) =>
    keys.map((key) => ({
      key,
      term: t(`tech.${group}.${key}` as TranslationKey),
      detail: t(`tech.${group}.${key}Value` as TranslationKey, values),
    }));

  return (
    <PageLayout className={styles.tech}>
      <TechHero />

      <Section id="technologies" title={t('tech.technologies.title')}>
        <Facts
          rows={rows('technologies', TECHNOLOGY_ROWS, {
            dotnet: TECH_METRICS.dotnetMajor,
            indexes: TECH_METRICS.mongoIndexes,
            ttl: TECH_METRICS.ttlIndexes,
            react: TECH_METRICS.reactMajor,
            typescript: TECH_METRICS.typescriptMajor,
            vite: TECH_METRICS.viteMajor,
          })}
        />
      </Section>

      <Section id="architecture" title={t('tech.architecture.title')}>
        <p className={styles.lead}>{t('tech.architecture.lead')}</p>
        <ArchitectureDiagram />
      </Section>

      <Section id="points" title={t('tech.points.title')}>
        <div className={styles.points}>
          {TECH_POINTS.map((point) => (
            <PointArticle key={point.id} point={point} />
          ))}
        </div>
      </Section>

      <Section id="security" title={t('tech.security.title')}>
        <Facts
          rows={rows('security', SECURITY_ROWS, { policies: TECH_METRICS.rateLimitPolicies })}
        />
      </Section>

      <Section id="operations" title={t('tech.operations.title')}>
        <Facts rows={rows('operations', OPERATION_ROWS)} />
      </Section>

      <Section id="thresholds" title={t('tech.thresholds.title')}>
        <ul className={styles.thresholds}>
          <li className={styles.threshold}>
            <span className={styles.thresholdValue}>
              {t('tech.thresholds.coverage', {
                front: TECH_METRICS.coverageLines,
                api: TECH_METRICS.apiCoverageLines,
              })}
            </span>
            <span className={styles.thresholdLabel}>{t('tech.thresholds.coverageLabel')}</span>
          </li>
          <li className={styles.threshold}>
            <span className={styles.thresholdValue}>
              {format.number(TECH_METRICS.integrationTestCases)}
            </span>
            <span className={styles.thresholdLabel}>{t('tech.thresholds.integrationLabel')}</span>
          </li>
          <li className={styles.threshold}>
            <span className={styles.thresholdValue}>
              {format.number(TECH_METRICS.lighthouseAccessibility)}
            </span>
            <span className={styles.thresholdLabel}>
              {t('tech.thresholds.accessibilityLabel', { pages: TECH_METRICS.lighthousePages })}
            </span>
          </li>
          <li className={styles.threshold}>
            <span className={styles.thresholdValue}>{t('tech.thresholds.sonar')}</span>
            <span className={styles.thresholdLabel}>{t('tech.thresholds.sonarLabel')}</span>
          </li>
          <li className={styles.threshold}>
            <span className={styles.thresholdValue}>
              {t('tech.thresholds.mutation', { floor: TECH_METRICS.mutationScoreFloor })}
            </span>
            <span className={styles.thresholdLabel}>{t('tech.thresholds.mutationLabel')}</span>
          </li>
          <li className={styles.threshold}>
            <span className={styles.thresholdValue}>
              {format.number(TECH_METRICS.propertyTests)}
            </span>
            <span className={styles.thresholdLabel}>{t('tech.thresholds.propertiesLabel')}</span>
          </li>
        </ul>
      </Section>

      <Section id="choices" title={t('tech.choices.title')}>
        <div className={styles.choices}>
          {CHOICES.map((choice) => (
            <div key={choice} className={styles.choice}>
              <h3 className={styles.choiceTitle}>{t(`tech.choices.${choice}`)}</h3>
              <dl className={styles.choiceFacts}>
                <div className={styles.choiceFact}>
                  <dt className={styles.choiceTerm}>{t('tech.choices.reason')}</dt>
                  <dd className={styles.choiceDetail}>{t(`tech.choices.${choice}Reason`)}</dd>
                </div>
                <div className={styles.choiceFact}>
                  <dt className={styles.choiceTerm}>{t('tech.choices.tradeoff')}</dt>
                  <dd className={styles.choiceDetail}>
                    {t(`tech.choices.${choice}Tradeoff`, { unique: TECH_METRICS.uniqueIndexes })}
                  </dd>
                </div>
              </dl>
            </div>
          ))}
        </div>
      </Section>

      <p className={styles.closing}>
        {t('tech.closing', { count: format.number(TECH_METRICS.releases) })}{' '}
        <Link to={ROUTES.releaseNotes} className={styles.closingLink}>
          {t('tech.closingLink')}
        </Link>
      </p>
    </PageLayout>
  );
}
