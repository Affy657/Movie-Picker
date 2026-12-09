import '@/app/pages/tech/techStrings';
import {
  Accessibility,
  Activity,
  Bot,
  Boxes,
  Braces,
  CalendarClock,
  ClipboardCheck,
  Cloud,
  Container,
  Database,
  FileCode2,
  FileJson,
  Fingerprint,
  FlaskConical,
  Filter,
  FolderTree,
  Gauge,
  GitCommitVertical,
  GitCompare,
  GitPullRequest,
  Hexagon,
  IdCard,
  ImageDown,
  KeyRound,
  Languages,
  Layers,
  ListChecks,
  Lock,
  Milestone,
  MonitorSmartphone,
  Network,
  PackageSearch,
  Palette,
  PlugZap,
  Power,
  RefreshCw,
  Route,
  Scale,
  ScrollText,
  ServerCog,
  ShieldCheck,
  Signpost,
  SplitSquareHorizontal,
  Timer,
  Undo2,
  UserCheck,
  WifiOff,
  Zap,
} from 'lucide-react';
import { startTransition, useEffect, useState, type ComponentType } from 'react';
import { flushSync } from 'react-dom';
import { useLocation } from 'react-router';
import { storedScrollY } from '@/app/components/storedScrollPosition';
import Card from '@/shared/components/Card';
import PageLayout from '@/shared/components/PageLayout';
import { usePageSeo } from '@/shared/hooks/usePageSeo';
import { SITE_URL } from '@/shared/seo/siteMeta';
import { useTranslation, type TranslationKey } from '@/shared/i18n';
import { ROUTES } from '@/app/routes';
import TechHero from './tech/TechHero';
import TechRail, { sectionNumber, TECH_SECTIONS, type TechSectionId } from './tech/TechRail';
import { useTechFormat } from './tech/techFormat';
import { FactGrid, Figure, TechHint, TechSection, type FactItem } from './tech/TechBlocks';
import TechTimeline, { PLANNED_MILESTONES, SHIPPED_MILESTONES } from './tech/TechTimeline';
import {
  ArchitectureDiagram,
  AssistantToolingDiagram,
  BugFlowDiagram,
  CiGraphDiagram,
  ContractDiagram,
  DataModelDiagram,
  EXTERNAL_SKILL_COUNT,
  FeatureFlowDiagram,
  FRONT_DOMAINS,
  FrontGraphDiagram,
  InfraDiagram,
  LayersDiagram,
  LetterboxdFlowDiagram,
  ProductFlowDiagram,
  PROJECT_SKILL_COUNT,
  RequestPathDiagram,
  SKILL_COUNT,
  TestPyramidDiagram,
  UnitOfWorkDiagram,
} from './tech/TechDiagrams';
import {
  DotNetLogo,
  GitHubLogo,
  GoogleCloudLogo,
  GoogleLogo,
  KofiLogo,
  LetterboxdLogo,
  MongoLogo,
  PostHogLogo,
  ReactLogo,
  ResendLogo,
  SentryLogo,
  SonarLogo,
  TmdbLogo,
  WebPushLogo,
} from './tech/TechLogos';
import { TECH_METRICS } from './tech/generated/techMetrics';
import shared from './tech/techShared.module.css';
import styles from './tech/techPage.module.css';
import { ICON_SIZE } from '@/shared/components/iconSize';

type FactIconComponent = ComponentType<{ size?: number }>;

const METHOD_CARDS = [
  { key: 'reliability', Icon: ListChecks },
  { key: 'memory', Icon: Boxes },
  { key: 'control', Icon: UserCheck },
  { key: 'arbitration', Icon: GitCompare },
  { key: 'autonomy', Icon: Bot },
] as const;

const ARCHITECTURE_STRUCTURE = [
  { key: 'boundary', Icon: Route },
  { key: 'stateless', Icon: Boxes },
  { key: 'deploys', Icon: GitCompare },
] as const;

const ARCHITECTURE_SERVICES = [
  { key: 'tmdb', Logo: TmdbLogo },
  { key: 'letterboxd', Logo: LetterboxdLogo },
  { key: 'oauth', Logo: GoogleLogo },
  { key: 'push', Logo: WebPushLogo },
  { key: 'email', Logo: ResendLogo },
  { key: 'kofi', Logo: KofiLogo },
  { key: 'scheduler', Logo: GoogleCloudLogo },
  { key: 'issues', Logo: GitHubLogo },
] as const;

const UI_KEYS = [
  { key: 'design', Icon: Palette },
  { key: 'data', Icon: RefreshCw },
  { key: 'loading', Icon: Zap },
  { key: 'offline', Icon: WifiOff },
  { key: 'languages', Icon: Languages },
  { key: 'a11y', Icon: Accessibility },
] as const;

const DATA_KEYS = [
  { key: 'uniqueness', Icon: Fingerprint },
  { key: 'atomicity', Icon: GitCommitVertical },
  { key: 'expiry', Icon: Timer },
  { key: 'inventory', Icon: ClipboardCheck },
  { key: 'migrations', Icon: CalendarClock },
  { key: 'isolation', Icon: SplitSquareHorizontal },
  { key: 'posters', Icon: ImageDown },
] as const;

const SECURITY_KEYS = [
  { key: 'passwords', Icon: Lock },
  { key: 'dependencies', Icon: PackageSearch },
  { key: 'browser', Icon: ShieldCheck },
  { key: 'sessions', Icon: Fingerprint },
  { key: 'abuse', Icon: Gauge },
  { key: 'startup', Icon: Power },
  { key: 'gdpr', Icon: Scale },
  { key: 'traces', Icon: Route },
  { key: 'audit', Icon: ScrollText },
] as const;

const SERVER_KEYS = [
  { key: 'rules', Icon: ShieldCheck },
  { key: 'versioning', Icon: GitCompare },
  { key: 'health', Icon: Activity },
] as const;

const CI_KEYS = [
  { key: 'trigger', Icon: GitPullRequest },
  { key: 'scope', Icon: Filter },
  { key: 'secrets', Icon: KeyRound },
  { key: 'image', Icon: Container },
  { key: 'guard', Icon: ShieldCheck },
  { key: 'caches', Icon: Layers },
] as const;

const OTHER_PIPELINES = ['rollback', 'terraform', 'backup', 'securityScan'] as const;

const CONTRACT_KEYS = [
  { key: 'export', Icon: FileJson },
  { key: 'types', Icon: Braces },
  { key: 'drift', Icon: GitCompare },
] as const;

const TEST_FAMILIES = [
  { key: 'unit', Icon: Boxes, value: TECH_METRICS.unitTestCases },
  { key: 'integration', Icon: Database, value: TECH_METRICS.integrationTestCases },
  { key: 'e2e', Icon: MonitorSmartphone, value: TECH_METRICS.e2eTestCases },
] as const;

const CHOICE_KEYS = [
  { key: 'runtime', Icon: DotNetLogo },
  { key: 'hexagonal', Icon: Hexagon },
  { key: 'database', Icon: MongoLogo },
  { key: 'persistence', Icon: FileJson },
  { key: 'auth', Icon: Fingerprint },
  { key: 'front', Icon: ReactLogo },
  { key: 'styling', Icon: Palette },
  { key: 'hosting', Icon: GoogleCloudLogo },
  { key: 'oneCloud', Icon: Cloud },
  { key: 'mono', Icon: FolderTree },
] as const;

const PRICED_CHOICES = new Set([
  'runtime',
  'hexagonal',
  'database',
  'auth',
  'front',
  'hosting',
  'oneCloud',
]);

const FEATURE_KEYS = [
  { key: 'trigger', Icon: Timer },
  { key: 'read', Icon: LetterboxdLogo },
  { key: 'match', Icon: TmdbLogo },
  { key: 'align', Icon: GitCommitVertical },
  { key: 'human', Icon: UserCheck },
  { key: 'tested', Icon: FlaskConical },
] as const;

const INFRA_KEYS = [
  { key: 'smoke', Icon: Activity },
  { key: 'image', Icon: Container },
  { key: 'secrets', Icon: KeyRound },
  { key: 'rollback', Icon: Undo2 },
  { key: 'scheduler', Icon: CalendarClock },
  { key: 'origins', Icon: ShieldCheck },
  { key: 'staging', Icon: Milestone },
  { key: 'iac', Icon: FileCode2 },
  { key: 'identities', Icon: IdCard },
  { key: 'legacy', Icon: Signpost },
] as const;

const OPEN_TECH_WORK = ['sharedCache', 'containerTwice', 'sentryToken', 'scopedAccess'] as const;

const HINDSIGHT_LESSONS = [
  { key: 'Stack', Icon: ServerCog },
  { key: 'Mobile', Icon: MonitorSmartphone },
  { key: 'Accounts', Icon: KeyRound },
  { key: 'Naming', Icon: Braces },
] as const;

const QUALITY_BLOCKING_KEYS = [
  { key: 'coverage', Icon: FlaskConical },
  { key: 'lighthouse', Icon: Gauge },
  { key: 'axe', Icon: Accessibility },
  { key: 'sonar', Icon: SonarLogo },
] as const;

const QUALITY_OBSERVED_KEYS = [
  { key: 'monitoring', Icon: GoogleCloudLogo },
  { key: 'sentry', Icon: SentryLogo },
  { key: 'posthog', Icon: PostHogLogo },
] as const;

const TEST_PRACTICE_KEYS = [
  { key: 'first', Icon: ListChecks },
  { key: 'doubles', Icon: SplitSquareHorizontal },
  { key: 'harness', Icon: ServerCog },
  { key: 'replica', Icon: Database },
  { key: 'stubs', Icon: PlugZap },
  { key: 'network', Icon: Network },
] as const;

const SUMMARY_ITEMS = ['item1', 'item2', 'item3', 'item4', 'item5'] as const;

function prerenderedSectionsOnScreen(): boolean {
  return TECH_SECTIONS.every((id) => document.getElementById(id) !== null);
}

function useRenderedSectionCount() {
  const { hash } = useLocation();
  const [count, setCount] = useState(() =>
    hash === '' && !prerenderedSectionsOnScreen() ? 1 : TECH_SECTIONS.length
  );

  useEffect(() => {
    if (count < TECH_SECTIONS.length) startTransition(() => setCount((value) => value + 1));
  }, [count]);

  return count;
}

const SECTION_LINK = 'a[href^="#"]';

function useSectionLayout(): 'deferred' | undefined {
  const { hash, key } = useLocation();
  const [deferred, setDeferred] = useState(() => hash === '' && storedScrollY(key) === null);

  useEffect(() => {
    if (!deferred) return;
    const layOutEverySection = () => setDeferred(false);
    const layOutBeforeFollowingLink = (event: Event) => {
      if (event.target instanceof Element && event.target.closest(SECTION_LINK)) {
        flushSync(layOutEverySection);
      }
    };
    document.addEventListener('pointerdown', layOutBeforeFollowingLink, true);
    document.addEventListener('keydown', layOutBeforeFollowingLink, true);
    window.addEventListener('hashchange', layOutEverySection);
    window.addEventListener('scroll', layOutEverySection, { passive: true });
    return () => {
      document.removeEventListener('pointerdown', layOutBeforeFollowingLink, true);
      document.removeEventListener('keydown', layOutBeforeFollowingLink, true);
      window.removeEventListener('hashchange', layOutEverySection);
      window.removeEventListener('scroll', layOutEverySection);
    };
  }, [deferred]);

  return deferred && hash === '' ? 'deferred' : undefined;
}

const ARCHITECTURE_RULES = [
  'ruleComment',
  'ruleLiteral',
  'ruleBreakpoint',
  'ruleImport',
  'ruleCycle',
  'ruleWriteSeq',
] as const;

export default function TechPage() {
  const { t } = useTranslation();
  const format = useTechFormat();
  const renderedSections = useRenderedSectionCount();
  const sectionLayout = useSectionLayout();
  const complete = renderedSections === TECH_SECTIONS.length;
  const rendered = (id: TechSectionId) => TECH_SECTIONS.indexOf(id) < renderedSections;

  usePageSeo({
    title: t('common.pageTitle', { segment: t('tech.seoTitle') }),
    description: t('tech.seoDescription'),
    imageAlt: t('tech.ogImageAlt'),
    canonical: `${SITE_URL}${ROUTES.tech}`,
    ogType: 'article',
  });

  const eyebrow = (id: TechSectionId) => {
    const label = t(`tech.nav.${id}` as TranslationKey);
    return `${sectionNumber(id)} / ${label}`;
  };

  const iconFacts = (
    group: string,
    keys: readonly { key: string; Icon: FactIconComponent }[],
    values: Record<string, string> = {},
    hints: Record<string, string> = {}
  ): FactItem[] =>
    keys.map(({ key, Icon }) => ({
      key,
      icon: <Icon size={ICON_SIZE.md} />,
      term: t(`tech.${group}.${key}` as TranslationKey),
      detail: values[key] ?? t(`tech.${group}.${key}Value` as TranslationKey),
      hint: hints[key] ?? t(`tech.${group}.${key}Hint` as TranslationKey),
    }));

  return (
    <PageLayout className={styles.tech}>
      <TechHero />

      <div className={styles.shell}>
        <TechRail />

        <div
          className={styles.content}
          data-render-pending={complete ? undefined : 'true'}
          data-section-layout={sectionLayout}
        >
          <Card
            as="aside"
            padding="md"
            radius="lg"
            surface="sunken"
            className={styles.summary}
            aria-labelledby="tech-summary-title"
          >
            <h2 className={styles.summaryTitle} id="tech-summary-title">
              {t('tech.summary.title')}
            </h2>
            <ul className={styles.summaryList}>
              {SUMMARY_ITEMS.map((item) => (
                <li key={item}>
                  {t(`tech.summary.${item}`, {
                    tests: format.number(TECH_METRICS.testCases),
                    method: sectionNumber('method'),
                    trajectory: sectionNumber('trajectory'),
                  })}
                </li>
              ))}
            </ul>
          </Card>
          <TechSection
            id="architecture"
            eyebrow={eyebrow('architecture')}
            title={t('tech.architecture.title')}
            lead={t('tech.architecture.lead')}
          >
            <Figure
              caption={t('tech.architecture.caption')}
              label={t('tech.diagram.architectureTitle')}
            >
              <ArchitectureDiagram />
            </Figure>
            <FactGrid
              heading={t('tech.architecture.structureHeading')}
              items={iconFacts('architecture', ARCHITECTURE_STRUCTURE, {
                boundary: t('tech.architecture.boundaryValue', {
                  endpoints: TECH_METRICS.endpoints,
                }),
              })}
            />
            <p className={shared.groupHeading}>{t('tech.architecture.servicesHeading')}</p>
            <p className={shared.note}>{t('tech.architecture.servicesNote')}</p>
            <FactGrid
              items={ARCHITECTURE_SERVICES.map(({ key, Logo }) => ({
                key,
                icon: <Logo size={ICON_SIZE.lg} />,
                term: t(`tech.architecture.${key}` as TranslationKey),
                detail: t(`tech.architecture.${key}Value` as TranslationKey),
                hint: t(`tech.architecture.${key}Hint` as TranslationKey),
              }))}
            />
          </TechSection>
          {rendered('choices') ? (
            <TechSection
              id="choices"
              eyebrow={eyebrow('choices')}
              title={t('tech.choices.title')}
              lead={t('tech.choices.lead')}
            >
              <FactGrid
                items={iconFacts('choices', CHOICE_KEYS).map((fact) =>
                  PRICED_CHOICES.has(fact.key)
                    ? {
                        ...fact,
                        trade: {
                          label: t('tech.choices.tradeLabel'),
                          text: t(`tech.choices.${fact.key}Trade` as TranslationKey),
                        },
                      }
                    : fact
                )}
              />
            </TechSection>
          ) : null}
          {rendered('contract') ? (
            <TechSection
              id="contract"
              eyebrow={eyebrow('contract')}
              title={t('tech.contract.title')}
              lead={t('tech.contract.lead')}
            >
              <Figure label={t('tech.diagram.contractTitle')}>
                <ContractDiagram />
              </Figure>
              <FactGrid items={iconFacts('contract', CONTRACT_KEYS)} />
              <p className={shared.note}>
                {t('tech.contract.note', {
                  routes: TECH_METRICS.contractRoutesChecked,
                  checked: TECH_METRICS.contractCheckedTypes,
                  total: TECH_METRICS.contractResponses,
                })}
              </p>
            </TechSection>
          ) : null}
          {rendered('ui') ? (
            <TechSection
              id="ui"
              eyebrow={eyebrow('ui')}
              title={t('tech.ui.title')}
              lead={t('tech.ui.lead', { features: FRONT_DOMAINS.length })}
            >
              <Figure
                caption={t('tech.diagram.frontGraphNote')}
                label={t('tech.diagram.frontGraphTitle', { count: String(FRONT_DOMAINS.length) })}
              >
                <FrontGraphDiagram />
              </Figure>
              <FactGrid
                items={iconFacts('ui', UI_KEYS, {
                  design: t('tech.ui.designValue', { components: TECH_METRICS.sharedComponents }),
                  loading: t('tech.ui.loadingValue', { routes: TECH_METRICS.lazyRoutes }),
                  a11y: t('tech.ui.a11yValue', { views: TECH_METRICS.a11yViews }),
                })}
              />
            </TechSection>
          ) : null}
          {rendered('server') ? (
            <TechSection
              id="server"
              eyebrow={eyebrow('server')}
              title={t('tech.server.title')}
              lead={t('tech.server.lead')}
            >
              <Figure
                caption={t('tech.server.caption', {
                  ports: TECH_METRICS.ports,
                  repositories: TECH_METRICS.doubledRepositories,
                })}
                label={t('tech.diagram.layersTitle')}
              >
                <LayersDiagram />
              </Figure>
              <p className={shared.groupHeading}>{t('tech.server.requestHeading')}</p>
              <Figure
                caption={t('tech.server.requestNote', { useCases: TECH_METRICS.useCases })}
                label={t('tech.diagram.requestPathTitle')}
              >
                <RequestPathDiagram />
              </Figure>
              <FactGrid
                heading={t('tech.server.noteLead')}
                items={iconFacts('server', SERVER_KEYS)}
              />
            </TechSection>
          ) : null}
          {rendered('data') ? (
            <TechSection
              id="data"
              eyebrow={eyebrow('data')}
              title={t('tech.data.title')}
              lead={t('tech.data.lead')}
            >
              <Figure
                caption={`${t('tech.data.modelCaption')} ${t('tech.diagram.dataModelNote', {
                  collections: TECH_METRICS.mongoCollections,
                  indexes: TECH_METRICS.mongoIndexes,
                  ttl: TECH_METRICS.ttlIndexes,
                })}`}
                label={t('tech.diagram.dataModelTitle')}
              >
                <DataModelDiagram />
              </Figure>
              <Figure caption={t('tech.data.caption')} label={t('tech.diagram.unitOfWorkTitle')}>
                <UnitOfWorkDiagram />
              </Figure>
              <FactGrid
                items={iconFacts('data', DATA_KEYS, {
                  uniqueness: t('tech.data.uniquenessValue', {
                    unique: TECH_METRICS.uniqueIndexes,
                  }),
                  expiry: t('tech.data.expiryValue', { ttl: TECH_METRICS.ttlIndexes }),
                  inventory: t('tech.data.inventoryValue', {
                    indexes: TECH_METRICS.inventoriedIndexes,
                  }),
                  migrations: t('tech.data.migrationsValue', {
                    migrations: TECH_METRICS.migrations,
                  }),
                  posters: t('tech.data.postersValue', {
                    days: TECH_METRICS.posterCacheTtlDays,
                  }),
                })}
              />
            </TechSection>
          ) : null}
          {rendered('feature') ? (
            <TechSection
              id="feature"
              eyebrow={eyebrow('feature')}
              title={t('tech.feature.title')}
              lead={t('tech.feature.lead')}
            >
              <Figure caption={t('tech.feature.caption')} label={t('tech.diagram.letterboxdTitle')}>
                <LetterboxdFlowDiagram />
              </Figure>
              <FactGrid items={iconFacts('feature', FEATURE_KEYS)} />
            </TechSection>
          ) : null}
          {rendered('tests') ? (
            <TechSection
              id="tests"
              eyebrow={eyebrow('tests')}
              title={t('tech.tests.title', { tests: format.number(TECH_METRICS.testCases) })}
              lead={t('tech.tests.lead')}
            >
              <Figure
                caption={t('tech.tests.caption', {
                  lines: TECH_METRICS.coverageLines,
                  functions: TECH_METRICS.coverageFunctions,
                  branches: TECH_METRICS.coverageBranches,
                  apiLines: TECH_METRICS.apiCoverageLines,
                  mongoLines: TECH_METRICS.mongoCoverageLines,
                })}
                label={t('tech.diagram.testsPyramidTitle')}
              >
                <TestPyramidDiagram />
              </Figure>
              <FactGrid
                items={TEST_FAMILIES.map(({ key, Icon, value }) => ({
                  key,
                  icon: <Icon size={ICON_SIZE.md} />,
                  term: t(`tech.tests.${key}` as TranslationKey),
                  detail: t(`tech.tests.${key}Value` as TranslationKey, {
                    count: format.number(value),
                  }),
                  hint: t(`tech.tests.${key}Hint` as TranslationKey),
                }))}
              />
              <FactGrid
                heading={t('tech.tests.howHeading')}
                items={iconFacts('tests', TEST_PRACTICE_KEYS, {
                  doubles: t('tech.tests.doublesValue', {
                    repositories: TECH_METRICS.doubledRepositories,
                  }),
                  network: t('tech.tests.networkValue', {
                    files: TECH_METRICS.mswTestFiles,
                  }),
                })}
              />
            </TechSection>
          ) : null}
          {rendered('quality') ? (
            <TechSection
              id="quality"
              eyebrow={eyebrow('quality')}
              title={t('tech.quality.title')}
              lead={t('tech.quality.lead')}
            >
              <FactGrid
                heading={t('tech.quality.blockingHeading')}
                items={iconFacts('quality', QUALITY_BLOCKING_KEYS, {
                  coverage: t('tech.quality.coverageValue', {
                    lines: TECH_METRICS.coverageLines,
                    functions: TECH_METRICS.coverageFunctions,
                    branches: TECH_METRICS.coverageBranches,
                    apiLines: TECH_METRICS.apiCoverageLines,
                    mongoLines: TECH_METRICS.mongoCoverageLines,
                  }),
                  lighthouse: t('tech.quality.lighthouseValue', {
                    pages: TECH_METRICS.lighthousePages,
                    perf: TECH_METRICS.lighthousePerformance,
                    a11y: TECH_METRICS.lighthouseAccessibility,
                    bp: TECH_METRICS.lighthouseBestPractices,
                    seo: TECH_METRICS.lighthouseSeo,
                  }),
                  axe: t('tech.quality.axeValue', { views: TECH_METRICS.a11yViews }),
                })}
              />
              <p className={shared.note}>
                <strong>{t('tech.quality.noteLead')}</strong>{' '}
                {t('tech.quality.note', {
                  lines: format.number(TECH_METRICS.architectureScriptLines),
                })}
              </p>
              <ul className={shared.tags}>
                {ARCHITECTURE_RULES.map((rule) => (
                  <li key={rule}>
                    <TechHint label={t(`tech.quality.${rule}Hint` as TranslationKey)}>
                      <span className={shared.tag}>
                        {t(`tech.quality.${rule}` as TranslationKey)}
                      </span>
                    </TechHint>
                  </li>
                ))}
              </ul>
              <FactGrid
                heading={t('tech.quality.informativeHeading')}
                items={iconFacts('quality', QUALITY_OBSERVED_KEYS)}
              />
            </TechSection>
          ) : null}
          {rendered('ci') ? (
            <TechSection
              id="ci"
              eyebrow={eyebrow('ci')}
              title={t('tech.ci.title', { jobs: TECH_METRICS.ciJobs })}
              lead={t('tech.ci.lead')}
            >
              <Figure caption={t('tech.ci.caption')} label={t('tech.diagram.ciTitle')}>
                <CiGraphDiagram />
              </Figure>
              <FactGrid heading={t('tech.ci.pipelineHeading')} items={iconFacts('ci', CI_KEYS)} />
              <p className={shared.groupHeading}>{t('tech.ci.otherPipelines')}</p>
              <ul className={shared.tags}>
                {OTHER_PIPELINES.map((pipeline) => (
                  <li key={pipeline}>
                    <TechHint label={t(`tech.ci.${pipeline}Hint` as TranslationKey)}>
                      <span className={shared.tag}>
                        {t(`tech.ci.${pipeline}` as TranslationKey)}
                      </span>
                    </TechHint>
                  </li>
                ))}
              </ul>
            </TechSection>
          ) : null}
          {rendered('infra') ? (
            <TechSection
              id="infra"
              eyebrow={eyebrow('infra')}
              title={t('tech.infra.title')}
              lead={t('tech.infra.lead')}
            >
              <Figure caption={t('tech.infra.caption')} label={t('tech.diagram.infraTitle')}>
                <InfraDiagram />
              </Figure>
              <FactGrid
                items={iconFacts('infra', INFRA_KEYS, {
                  secrets: t('tech.infra.secretsValue', { secrets: TECH_METRICS.deploySecrets }),
                })}
              />
            </TechSection>
          ) : null}
          {rendered('production') ? (
            <TechSection
              id="production"
              eyebrow={eyebrow('production')}
              title={t('tech.production.title')}
              lead={t('tech.production.lead')}
            >
              <FactGrid
                items={iconFacts('production', SECURITY_KEYS, {
                  abuse: t('tech.production.abuseValue', {
                    policies: TECH_METRICS.rateLimitPolicies,
                  }),
                })}
              />
            </TechSection>
          ) : null}
          {rendered('method') ? (
            <TechSection
              id="method"
              eyebrow={eyebrow('method')}
              title={t('tech.method.title')}
              lead={t('tech.method.lead')}
            >
              <Figure
                caption={t('tech.method.productCaption')}
                label={t('tech.diagram.productFlowTitle')}
              >
                <ProductFlowDiagram />
              </Figure>
              <Figure
                caption={t('tech.method.featureCaption')}
                label={t('tech.diagram.featureFlowTitle')}
              >
                <FeatureFlowDiagram />
              </Figure>
              <Figure caption={t('tech.method.bugCaption')} label={t('tech.diagram.bugFlowTitle')}>
                <BugFlowDiagram />
              </Figure>
              <Figure
                caption={t('tech.method.toolingCaption', {
                  count: SKILL_COUNT,
                  project: PROJECT_SKILL_COUNT,
                  external: EXTERNAL_SKILL_COUNT,
                })}
                label={t('tech.diagram.toolingTitle')}
              >
                <AssistantToolingDiagram />
              </Figure>
              <p className={shared.note}>
                <strong>{t('tech.method.mcpNoteLead')}</strong>{' '}
                {t('tech.method.mcpNote', { tools: TECH_METRICS.assistantTools })}
              </p>
              <FactGrid
                items={METHOD_CARDS.map(({ key, Icon }) => ({
                  key,
                  icon: <Icon size={ICON_SIZE.md} />,
                  term: t(`tech.method.${key}Title` as TranslationKey),
                  detail:
                    key === 'arbitration'
                      ? t('tech.method.arbitrationText', { jobs: TECH_METRICS.ciJobs })
                      : t(`tech.method.${key}Text` as TranslationKey),
                  hint: t(`tech.method.${key}Hint` as TranslationKey),
                }))}
              />
            </TechSection>
          ) : null}
          {rendered('trajectory') ? (
            <TechSection
              id="trajectory"
              eyebrow={eyebrow('trajectory')}
              title={t('tech.trajectory.title', {
                months: TECH_METRICS.monthsActive,
                shipped: SHIPPED_MILESTONES,
              })}
              lead={t('tech.trajectory.lead', {
                commits: format.number(TECH_METRICS.commits),
                planned: PLANNED_MILESTONES,
              })}
            >
              <TechTimeline />
              <p className={shared.groupHeading}>{t('tech.trajectory.techHeading')}</p>
              <p className={shared.note}>{t('tech.trajectory.techLead')}</p>
              <ul className={shared.tags}>
                {OPEN_TECH_WORK.map((item) => (
                  <li key={item}>
                    <TechHint label={t(`tech.trajectory.${item}Hint` as TranslationKey)}>
                      <span className={shared.tag}>
                        {t(`tech.trajectory.${item}` as TranslationKey)}
                      </span>
                    </TechHint>
                  </li>
                ))}
              </ul>
              <FactGrid
                heading={t('tech.trajectory.hindsightHeading')}
                items={HINDSIGHT_LESSONS.map(({ key, Icon }) => ({
                  key,
                  icon: <Icon size={ICON_SIZE.md} />,
                  term: t(`tech.trajectory.hindsight${key}Title`),
                  detail: t(`tech.trajectory.hindsight${key}Text`),
                }))}
              />
            </TechSection>
          ) : null}

          {complete ? (
            <div className={styles.signature}>
              <p className={styles.signatureText}>
                <span className={styles.signatureName}>{t('tech.signature')}</span>{' '}
                {t('tech.signatureText')}
              </p>
            </div>
          ) : null}
        </div>
      </div>
    </PageLayout>
  );
}
