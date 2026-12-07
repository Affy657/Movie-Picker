import {
  ClipboardCheck,
  Container,
  FlaskConical,
  Gauge,
  Hammer,
  KeyRound,
  MousePointerClick,
  PackageSearch,
  Ruler,
  Workflow,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslation, type TranslationKey } from '@/shared/i18n';
import { TECH_METRICS } from './generated/techMetrics';
import {
  AnthropicLogo,
  ClaudeLogo,
  DotNetLogo,
  GitHubLogo,
  GoogleCloudLogo,
  GoogleLogo,
  KofiLogo,
  LetterboxdLogo,
  MongoLogo,
  MoviePickerLogo,
  PostHogLogo,
  ReactLogo,
  ResendLogo,
  SentryLogo,
  SonarLogo,
  TmdbLogo,
  TypeScriptLogo,
  ViteLogo,
  WebPushLogo,
} from './TechLogos';
import styles from './techShared.module.css';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useTechFormat } from './techFormat';

const SURFACE = 'var(--color-surface-sunken)';
const SURFACE_PLAIN = 'var(--color-surface)';
const BORDER = 'var(--color-border)';
const TEXT = 'var(--color-text)';
const MUTED = 'var(--color-text-muted)';
const META = 'var(--color-text-subtle)';
const PRIMARY = 'var(--color-primary)';
const PRIMARY_SOFT = 'var(--color-primary-soft)';
const DANGER = 'var(--color-error)';
const DANGER_SOFT = 'var(--color-error-bg)';
const SUCCESS = 'var(--color-success)';
const SUCCESS_SOFT = 'var(--color-success-bg)';
const WARN = 'var(--color-warning)';
const WARN_SOFT = 'var(--color-warning-bg)';

function ArrowMarker({ id, fill }: Readonly<{ id: string; fill: string }>) {
  return (
    <marker id={id} markerWidth="9" markerHeight="9" refX="8" refY="4.5" orient="auto">
      <path d="M0,0 L9,4.5 L0,9 z" fill={fill} />
    </marker>
  );
}

const EXTERNAL_SERVICES = [
  { key: 'tmdb', name: 'TMDB', Logo: TmdbLogo },
  { key: 'letterboxd', name: 'Letterboxd', Logo: LetterboxdLogo },
  { key: 'google', name: 'OAuth Google', Logo: GoogleLogo },
  { key: 'github', name: 'OAuth GitHub', Logo: GitHubLogo },
  { key: 'push', name: 'Web Push VAPID', Logo: WebPushLogo },
  { key: 'resend', name: 'Resend', Logo: ResendLogo },
  { key: 'issues', name: 'GitHub Issues', Logo: GitHubLogo },
] as const;

const EXTERNAL_SERVICES_FIRST_COLUMN = 4;

const INBOUND_CALLERS = [
  { key: 'kofi', name: 'Ko-fi', Logo: KofiLogo },
  { key: 'scheduler', name: 'Cloud Scheduler', Logo: GoogleCloudLogo },
] as const;

export function ArchitectureDiagram() {
  const { t } = useTranslation();
  return (
    <svg viewBox="0 0 880 380" role="img" aria-labelledby="tech-arch-title">
      <title id="tech-arch-title">{t('tech.diagram.architectureTitle')}</title>
      <defs>
        <ArrowMarker id="tech-arrow-arch" fill={META} />
      </defs>

      <rect x="8" y="40" width="182" height="118" rx="12" fill={SURFACE} stroke={BORDER} />
      <ReactLogo x={66} y={54} size={ICON_SIZE.lg} />
      <TypeScriptLogo x={90} y={54} size={ICON_SIZE.lg} />
      <ViteLogo x={114} y={54} size={ICON_SIZE.lg} />
      <text x="99" y="96" textAnchor="middle" className={styles.svgTitle} fill={TEXT}>
        {t('tech.diagram.browser')}
      </text>
      <text x="99" y="116" textAnchor="middle" className={styles.svgSub} fill={META}>
        {t('tech.diagram.browserPwa')}
      </text>
      <text x="99" y="132" textAnchor="middle" className={styles.svgSub} fill={META}>
        {t('tech.diagram.browserWorker')}
      </text>

      <line
        x1="194"
        y1="80"
        x2="244"
        y2="80"
        stroke={META}
        strokeWidth="1.5"
        markerEnd="url(#tech-arrow-arch)"
      />
      <text x="219" y="70" textAnchor="middle" className={styles.svgSub} fill={META}>
        {t('tech.diagram.assets')}
      </text>

      <line
        x1="194"
        y1="132"
        x2="246"
        y2="248"
        stroke={PRIMARY}
        strokeWidth="2"
        markerEnd="url(#tech-arrow-arch)"
      />
      <text x="200" y="196" className={styles.svgSub} fill={PRIMARY}>
        /api/v1
      </text>

      <rect x="250" y="40" width="210" height="118" rx="12" fill={SURFACE} stroke={BORDER} />
      <GoogleCloudLogo x={345} y={54} size={ICON_SIZE.xl} />
      <text x="355" y="96" textAnchor="middle" className={styles.svgTitle} fill={TEXT}>
        {t('tech.diagram.cdn')}
      </text>
      <text x="355" y="116" textAnchor="middle" className={styles.svgSub} fill={META}>
        {t('tech.diagram.cdnBundle')}
      </text>
      <text x="355" y="132" textAnchor="middle" className={styles.svgSub} fill={META}>
        {t('tech.diagram.cdnFallback')}
      </text>

      <rect x="250" y="230" width="210" height="118" rx="12" fill={SURFACE} stroke={BORDER} />
      <DotNetLogo x={331} y={244} size={ICON_SIZE.xl} />
      <GoogleCloudLogo x={359} y={244} size={ICON_SIZE.xl} />
      <text x="355" y="286" textAnchor="middle" className={styles.svgTitle} fill={TEXT}>
        {t('tech.diagram.api')}
      </text>
      <text x="355" y="306" textAnchor="middle" className={styles.svgSub} fill={META}>
        {t('tech.diagram.apiHost')}
      </text>
      <text x="355" y="322" textAnchor="middle" className={styles.svgSub} fill={META}>
        {t('tech.diagram.apiEndpoints', { endpoints: String(TECH_METRICS.endpoints) })}
      </text>

      <line
        x1="464"
        y1="289"
        x2="514"
        y2="289"
        stroke={META}
        strokeWidth="1.5"
        markerEnd="url(#tech-arrow-arch)"
      />

      <rect x="520" y="230" width="352" height="118" rx="12" fill={SURFACE} stroke={BORDER} />
      <MongoLogo x={686} y={244} size={ICON_SIZE.xl} />
      <text x="696" y="286" textAnchor="middle" className={styles.svgTitle} fill={TEXT}>
        {t('tech.diagram.database')}
      </text>
      <text x="696" y="306" textAnchor="middle" className={styles.svgSub} fill={META}>
        {t('tech.diagram.databaseReplica')}
      </text>
      <text x="696" y="322" textAnchor="middle" className={styles.svgSub} fill={META}>
        {t('tech.diagram.databaseTransactions')}
      </text>

      <line
        x1="400"
        y1="226"
        x2="596"
        y2="172"
        stroke={META}
        strokeWidth="1.5"
        strokeDasharray="4 3"
        markerEnd="url(#tech-arrow-arch)"
      />
      <text x="486" y="182" textAnchor="middle" className={styles.svgSub} fill={META}>
        {t('tech.diagram.outboundCalls')}
      </text>

      <rect
        x="520"
        y="24"
        width="352"
        height="142"
        rx="12"
        fill="none"
        stroke={BORDER}
        strokeDasharray="4 3"
      />
      <text x="696" y="52" textAnchor="middle" className={styles.svgSub} fill={META}>
        {t('tech.diagram.externalServices')}
      </text>
      {EXTERNAL_SERVICES.map((service, index) => {
        const firstColumn = index < EXTERNAL_SERVICES_FIRST_COLUMN;
        const rowY = 82 + (firstColumn ? index : index - EXTERNAL_SERVICES_FIRST_COLUMN) * 22;
        const logoX = firstColumn ? 540 : 706;
        return (
          <g key={service.key}>
            <service.Logo x={logoX} y={rowY - 12} size={ICON_SIZE.md} />
            <text x={logoX + 24} y={rowY} className={styles.svgLabel} fill={MUTED}>
              {service.name}
            </text>
          </g>
        );
      })}

      <rect
        x="8"
        y="230"
        width="182"
        height="118"
        rx="12"
        fill="none"
        stroke={BORDER}
        strokeDasharray="4 3"
      />
      <text x="99" y="258" textAnchor="middle" className={styles.svgSub} fill={META}>
        {t('tech.diagram.inboundCalls')}
      </text>
      {INBOUND_CALLERS.map((caller, index) => {
        const rowY = 292 + index * 28;
        return (
          <g key={caller.key}>
            <caller.Logo x={26} y={rowY - 12} size={ICON_SIZE.md} />
            <text x="50" y={rowY} className={styles.svgLabel} fill={MUTED}>
              {caller.name}
            </text>
          </g>
        );
      })}
      <line
        x1="194"
        y1="289"
        x2="244"
        y2="289"
        stroke={META}
        strokeWidth="1.5"
        strokeDasharray="4 3"
        markerEnd="url(#tech-arrow-arch)"
      />
    </svg>
  );
}

export function LayersDiagram() {
  const { t } = useTranslation();
  return (
    <svg viewBox="0 0 880 340" role="img" aria-labelledby="tech-layers-title">
      <title id="tech-layers-title">{t('tech.diagram.layersTitle')}</title>

      <rect x="20" y="20" width="560" height="300" rx="16" fill={SURFACE} stroke={BORDER} />
      <text x="44" y="48" className={styles.svgLabel} fill={META}>
        {t('tech.diagram.controllers')}
      </text>
      <text x="44" y="68" className={styles.svgSub} fill={META}>
        {t('tech.diagram.controllersSub', { controllers: String(TECH_METRICS.controllers) })}
      </text>

      <rect x="70" y="84" width="460" height="212" rx="14" fill={SURFACE_PLAIN} stroke={BORDER} />
      <text x="94" y="112" className={styles.svgLabel} fill={META}>
        {t('tech.diagram.infrastructure')}
      </text>
      <text x="94" y="132" className={styles.svgSub} fill={META}>
        {t('tech.diagram.infrastructureSub')}
      </text>

      <rect x="122" y="148" width="356" height="124" rx="12" fill={SURFACE} stroke={BORDER} />
      <text x="146" y="176" className={styles.svgLabel} fill={META}>
        {t('tech.diagram.application')}
      </text>
      <text x="146" y="196" className={styles.svgSub} fill={META}>
        {t('tech.diagram.applicationSub', {
          useCases: String(TECH_METRICS.useCases),
          ports: String(TECH_METRICS.ports),
        })}
      </text>

      <rect
        x="176"
        y="210"
        width="250"
        height="50"
        rx="10"
        fill={PRIMARY_SOFT}
        stroke={PRIMARY}
        strokeWidth="1.5"
      />
      <text x="301" y="232" textAnchor="middle" className={styles.svgTitle} fill={TEXT}>
        {t('tech.diagram.domainLayer')}
      </text>
      <text x="301" y="250" textAnchor="middle" className={styles.svgSub} fill={META}>
        {t('tech.diagram.domainLayerSub')}
      </text>

      <path d="M 640 60 L 640 280" stroke={PRIMARY} strokeWidth="2" fill="none" />
      <path d="M 640 280 L 634 268 L 646 268 z" fill={PRIMARY} />
      <text x="662" y="130" className={styles.svgLabel} fill={TEXT}>
        {t('tech.diagram.inwardLine1')}
      </text>
      <text x="662" y="150" className={styles.svgLabel} fill={TEXT}>
        {t('tech.diagram.inwardLine2')}
      </text>
      <text x="662" y="170" className={styles.svgLabel} fill={TEXT}>
        {t('tech.diagram.inwardLine3')}
      </text>
      <text x="662" y="204" className={styles.svgSub} fill={META}>
        {t('tech.diagram.inwardNote1')}
      </text>
      <text x="662" y="220" className={styles.svgSub} fill={META}>
        {t('tech.diagram.inwardNote2')}
      </text>
    </svg>
  );
}

function ContractVertical() {
  const { t } = useTranslation();
  const { placed, bottom } = placeSteps(
    [
      {
        key: 'api',
        label: t('tech.diagram.contractApi'),
        sub: [t('tech.diagram.contractApiSub')],
        heading: 'title',
        Logo: DotNetLogo,
      },
      {
        key: 'file',
        label: t('tech.diagram.contractFile'),
        sub: [t('tech.diagram.contractFileSub')],
        heading: 'title',
        arrow: { stroke: META, width: 1.5 },
      },
      {
        key: 'types',
        label: t('tech.diagram.contractTypes'),
        sub: [t('tech.diagram.contractTypesSub')],
        heading: 'title',
        arrow: { stroke: META, width: 1.5 },
      },
      {
        key: 'test',
        label: t('tech.diagram.contractTest'),
        sub: [t('tech.diagram.contractTestSub1'), t('tech.diagram.contractTestSub2')],
        heading: 'title',
        tone: 'primary',
        arrow: { stroke: PRIMARY, width: 2 },
      },
      {
        key: 'fail',
        label: t('tech.diagram.contractFail'),
        tone: 'alert',
        arrow: { stroke: DANGER, width: 2 },
      },
      { key: 'drift', sub: [t('tech.diagram.contractDrift')], dashed: true, detached: true },
    ],
    10
  );
  return (
    <VerticalSvg
      id="tech-contract-vertical"
      title={t('tech.diagram.contractTitle')}
      height={bottom + VERTICAL_X}
    >
      <defs>
        <ArrowMarker id="tech-arrow-contract-vertical" fill={META} />
      </defs>
      <StepArrows steps={placed} marker="tech-arrow-contract-vertical" x={VERTICAL_W / 2} />
      {placed.map((step) => (
        <VerticalStep key={step.key} step={step} />
      ))}
    </VerticalSvg>
  );
}

export function ContractDiagram() {
  return (
    <>
      <ContractWide />
      <ContractVertical />
    </>
  );
}

function ContractWide() {
  const { t } = useTranslation();
  return (
    <svg
      viewBox="0 0 880 220"
      role="img"
      aria-labelledby="tech-contract-title"
      className={styles.wideLayout}
    >
      <title id="tech-contract-title">{t('tech.diagram.contractTitle')}</title>
      <defs>
        <ArrowMarker id="tech-arrow-contract" fill={META} />
      </defs>

      <rect x="10" y="46" width="170" height="72" rx="12" fill={SURFACE} stroke={BORDER} />
      <DotNetLogo x={86} y={58} size={ICON_SIZE.lg} />
      <text x="95" y="92" textAnchor="middle" className={styles.svgTitle} fill={TEXT}>
        {t('tech.diagram.contractApi')}
      </text>
      <text x="95" y="108" textAnchor="middle" className={styles.svgSub} fill={META}>
        {t('tech.diagram.contractApiSub')}
      </text>

      <line
        x1="182"
        y1="82"
        x2="228"
        y2="82"
        stroke={META}
        strokeWidth="1.5"
        markerEnd="url(#tech-arrow-contract)"
      />

      <rect x="234" y="46" width="180" height="72" rx="12" fill={SURFACE} stroke={BORDER} />
      <text x="324" y="78" textAnchor="middle" className={styles.svgTitle} fill={TEXT}>
        {t('tech.diagram.contractFile')}
      </text>
      <text x="324" y="96" textAnchor="middle" className={styles.svgSub} fill={META}>
        {t('tech.diagram.contractFileSub')}
      </text>

      <line
        x1="416"
        y1="82"
        x2="462"
        y2="82"
        stroke={META}
        strokeWidth="1.5"
        markerEnd="url(#tech-arrow-contract)"
      />

      <rect x="468" y="46" width="180" height="72" rx="12" fill={SURFACE} stroke={BORDER} />
      <text x="558" y="78" textAnchor="middle" className={styles.svgTitle} fill={TEXT}>
        {t('tech.diagram.contractTypes')}
      </text>
      <text x="558" y="96" textAnchor="middle" className={styles.svgSub} fill={META}>
        {t('tech.diagram.contractTypesSub')}
      </text>

      <line
        x1="650"
        y1="82"
        x2="696"
        y2="82"
        stroke={PRIMARY}
        strokeWidth="2"
        markerEnd="url(#tech-arrow-contract)"
      />

      <rect
        x="702"
        y="34"
        width="168"
        height="96"
        rx="12"
        fill={PRIMARY_SOFT}
        stroke={PRIMARY}
        strokeWidth="1.5"
      />
      <text x="786" y="66" textAnchor="middle" className={styles.svgTitle} fill={TEXT}>
        {t('tech.diagram.contractTest')}
      </text>
      <text x="786" y="86" textAnchor="middle" className={styles.svgSub} fill={META}>
        {t('tech.diagram.contractTestSub1')}
      </text>
      <text x="786" y="102" textAnchor="middle" className={styles.svgSub} fill={META}>
        {t('tech.diagram.contractTestSub2')}
      </text>

      <line
        x1="786"
        y1="130"
        x2="786"
        y2="166"
        stroke={DANGER}
        strokeWidth="2"
        markerEnd="url(#tech-arrow-contract)"
      />
      <rect x="640" y="170" width="230" height="38" rx="10" fill={DANGER_SOFT} stroke={DANGER} />
      <text x="755" y="194" textAnchor="middle" className={styles.svgLabel} fill={DANGER}>
        {t('tech.diagram.contractFail')}
      </text>

      <rect
        x="10"
        y="170"
        width="480"
        height="38"
        rx="10"
        fill={SURFACE}
        stroke={BORDER}
        strokeDasharray="4 3"
      />
      <text x="30" y="194" className={styles.svgSub} fill={META}>
        {t('tech.diagram.contractDrift')}
      </text>
    </svg>
  );
}

export function TestPyramidDiagram() {
  const { t } = useTranslation();
  const format = useTechFormat();
  return (
    <svg viewBox="0 0 880 215" role="img" aria-labelledby="tech-testpyramid-title">
      <title id="tech-testpyramid-title">{t('tech.diagram.testsPyramidTitle')}</title>

      <rect x="340" y="16" width="200" height="50" rx="8" fill={PRIMARY_SOFT} stroke={PRIMARY} />
      <text x="440" y="47" textAnchor="middle" className={styles.svgLabel} fill={TEXT}>
        {t('tech.diagram.testsE2e', {
          count: format.number(TECH_METRICS.e2eTestCases),
          files: format.number(TECH_METRICS.e2eScenarios),
        })}
      </text>
      <text x="740" y="47" className={styles.svgSub} fill={META}>
        {t('tech.diagram.testsE2eLabel')}
      </text>

      <rect x="270" y="76" width="340" height="50" rx="8" fill={SURFACE} stroke={BORDER} />
      <text x="440" y="107" textAnchor="middle" className={styles.svgLabel} fill={TEXT}>
        {t('tech.diagram.testsIntegration', {
          count: format.number(TECH_METRICS.integrationTestCases),
        })}
      </text>
      <text x="740" y="107" className={styles.svgSub} fill={META}>
        {t('tech.diagram.testsIntegrationLabel')}
      </text>

      <rect x="170" y="136" width="540" height="50" rx="8" fill={SURFACE} stroke={BORDER} />
      <text x="440" y="167" textAnchor="middle" className={styles.svgLabel} fill={TEXT}>
        {t('tech.diagram.testsUnit', {
          total: format.number(TECH_METRICS.unitTestCases),
          web: format.number(TECH_METRICS.webTestCases),
          api: format.number(TECH_METRICS.apiUnitTestCases),
        })}
      </text>
      <text x="740" y="167" className={styles.svgSub} fill={META}>
        {t('tech.diagram.testsUnitLabel')}
      </text>
    </svg>
  );
}

const CI_COLUMNS = [
  {
    key: 'ciScopeApi',
    filtered: true,
    jobs: [
      { key: 'ciLintApi', Logo: Ruler },
      { key: 'ciTestApi', Logo: FlaskConical },
    ],
  },
  {
    key: 'ciScopeWeb',
    filtered: true,
    jobs: [
      { key: 'ciLintWeb', Logo: Ruler },
      { key: 'ciTestWeb', Logo: FlaskConical },
    ],
  },
  {
    key: 'ciScopeEither',
    filtered: true,
    jobs: [
      { key: 'ciAudit', Logo: PackageSearch },
      { key: 'ciE2e', Logo: MousePointerClick },
    ],
  },
  { key: 'ciScopeInfra', filtered: true, jobs: [{ key: 'ciLintTerraform', Logo: Ruler }] },
  {
    key: 'ciScopeAlways',
    filtered: false,
    jobs: [
      { key: 'ciGitleaks', Logo: KeyRound },
      { key: 'ciLintWorkflows', Logo: Workflow },
    ],
  },
] as const;

const CI_COLUMN_W = 140;
const CI_ROW_H = 30;
const CI_TRIGGER_Y = 65;
const CI_CHANGES_Y = 137;
const CI_BUS_Y = 90;
const CI_SONAR = { x: 214, y: 244 };
const ciColumnX = (column: number) => 140 + column * 146;
const ciRowTop = (row: number) => 112 + row * 36;

const DEPLOY_STEP_W = 128;
const DEPLOY_FRONT_Y = 350;
const DEPLOY_API_Y = 408;
const DEPLOY_VERIFY = { x: 140, y: 379 };
const DEPLOY_GUARD = { x: 760, y: 372 };
const DEPLOY_VERIFY_SUBS = ['ciVerifySub1', 'ciVerifySub2', 'ciVerifySub3'] as const;

const DEPLOY_STEPS = [
  {
    key: 'ciLighthouse',
    x: 296,
    y: DEPLOY_FRONT_Y,
    Logo: Gauge,
    subs: ['ciLighthouseSub'],
    hot: false,
  },
  {
    key: 'ciBuildFront',
    x: 452,
    y: DEPLOY_FRONT_Y,
    Logo: Hammer,
    subs: ['ciBuildFrontSub'],
    hot: false,
  },
  {
    key: 'ciDeployFront',
    x: 608,
    y: DEPLOY_FRONT_Y,
    Logo: GoogleCloudLogo,
    subs: ['ciDeployFrontSub'],
    hot: true,
  },
  {
    key: 'ciDocker',
    x: 296,
    y: DEPLOY_API_Y,
    Logo: Container,
    subs: ['ciDockerSub1', 'ciDockerSub2'],
    hot: false,
  },
  {
    key: 'ciDeployApi',
    x: 608,
    y: DEPLOY_API_Y,
    Logo: GoogleCloudLogo,
    subs: ['ciDeployApiSub'],
    hot: true,
  },
] as const;

export function CiGraphDiagram() {
  const { t } = useTranslation();
  const verifyMid = DEPLOY_VERIFY.y + CI_ROW_H / 2;
  return (
    <svg viewBox="0 0 880 496" role="img" aria-labelledby="tech-ci-title">
      <title id="tech-ci-title">{t('tech.diagram.ciTitle')}</title>
      <defs>
        <ArrowMarker id="tech-arrow-ci" fill={BORDER} />
        <ArrowMarker id="tech-arrow-ci-verdict" fill={META} />
      </defs>

      <rect
        x="8"
        y="8"
        width="864"
        height="292"
        rx="12"
        fill="none"
        stroke={BORDER}
        strokeDasharray="4 4"
      />
      <text x="16" y="294" className={styles.svgSub} fill={META}>
        {t('tech.diagram.ciZoneGates')}
      </text>

      <rect
        x="20"
        y={CI_TRIGGER_Y - 17}
        width="104"
        height="34"
        rx="10"
        fill={SURFACE}
        stroke={BORDER}
        strokeDasharray="4 3"
      />
      <text x="72" y={CI_TRIGGER_Y + 5} textAnchor="middle" className={styles.svgLabel} fill={META}>
        {t('tech.diagram.ciTrigger')}
      </text>

      <rect
        x="20"
        y={CI_CHANGES_Y - 17}
        width="104"
        height="34"
        rx="10"
        fill={SURFACE}
        stroke={BORDER}
      />
      <GitHubLogo x={32} y={CI_CHANGES_Y - 8} size={ICON_SIZE.md} />
      <text x="56" y={CI_CHANGES_Y + 5} className={styles.svgLabel} fill={TEXT}>
        {t('tech.diagram.ciChanges')}
      </text>

      <g stroke={BORDER} strokeWidth="1.2" fill="none">
        <path
          d={`M 124 ${CI_CHANGES_Y} L 132 ${CI_CHANGES_Y} L 132 ${CI_BUS_Y} L ${ciColumnX(3) + 8} ${CI_BUS_Y}`}
        />
        <path
          d={`M 124 ${CI_TRIGGER_Y} L ${ciColumnX(4) + 8} ${CI_TRIGGER_Y}`}
          strokeDasharray="4 3"
        />
      </g>
      <g stroke={BORDER} strokeWidth="1.2" fill="none" markerEnd="url(#tech-arrow-ci)">
        <path d={`M 72 ${CI_TRIGGER_Y + 17} L 72 ${CI_CHANGES_Y - 17}`} />
        {CI_COLUMNS.map((column, index) => (
          <path
            key={column.key}
            d={`M ${ciColumnX(index) + 8} ${column.filtered ? CI_BUS_Y : CI_TRIGGER_Y} L ${ciColumnX(index) + 8} ${ciRowTop(0)}`}
            strokeDasharray={column.filtered ? undefined : '4 3'}
          />
        ))}
        <path
          d={`M ${ciColumnX(1) + 70} ${ciRowTop(1) + CI_ROW_H} C ${ciColumnX(1) + 70} 214, 326 222, ${CI_SONAR.x + 104} ${CI_SONAR.y}`}
        />
      </g>

      {CI_COLUMNS.map((column, index) => (
        <g key={column.key}>
          <text
            x={ciColumnX(index) + CI_COLUMN_W / 2}
            y={ciRowTop(0) - 7}
            textAnchor="middle"
            className={styles.svgSub}
            fill={META}
          >
            {t(`tech.diagram.${column.key}` as TranslationKey)}
          </text>
          {column.jobs.map((job, row) => (
            <g key={job.key}>
              <rect
                x={ciColumnX(index)}
                y={ciRowTop(row)}
                width={CI_COLUMN_W}
                height={CI_ROW_H}
                rx="8"
                fill={SURFACE}
                stroke={BORDER}
              />
              <job.Logo
                x={ciColumnX(index) + 8}
                y={ciRowTop(row) + 7}
                size={ICON_SIZE.md}
                color={META}
              />
              <text
                x={ciColumnX(index) + 30}
                y={ciRowTop(row) + 20}
                className={styles.svgLabel}
                fill={MUTED}
              >
                {t(`tech.diagram.${job.key}` as TranslationKey)}
              </text>
            </g>
          ))}
        </g>
      ))}

      <rect
        x={CI_SONAR.x}
        y={CI_SONAR.y}
        width={CI_COLUMN_W}
        height={CI_ROW_H}
        rx="8"
        fill={SURFACE}
        stroke={BORDER}
      />
      <SonarLogo x={CI_SONAR.x + 8} y={CI_SONAR.y + 7} size={ICON_SIZE.md} />
      <text x={CI_SONAR.x + 30} y={CI_SONAR.y + 20} className={styles.svgLabel} fill={TEXT}>
        {t('tech.diagram.ciSonar')}
      </text>
      <text
        x={CI_SONAR.x + CI_COLUMN_W / 2}
        y={CI_SONAR.y + 44}
        textAnchor="middle"
        className={styles.svgSub}
        fill={META}
      >
        {t('tech.diagram.ciSonarSub')}
      </text>

      <path
        d={`M ${DEPLOY_VERIFY.x + 64} 300 L ${DEPLOY_VERIFY.x + 64} ${DEPLOY_VERIFY.y}`}
        stroke={META}
        strokeWidth="1.2"
        strokeDasharray="4 3"
        fill="none"
        markerEnd="url(#tech-arrow-ci-verdict)"
      />
      <text x={DEPLOY_VERIFY.x + 74} y="313" className={styles.svgSub} fill={META}>
        {t('tech.diagram.ciVerdict')}
      </text>

      <rect
        x="8"
        y="318"
        width="864"
        height="170"
        rx="12"
        fill="none"
        stroke={BORDER}
        strokeDasharray="4 4"
      />
      <text x="16" y="482" className={styles.svgSub} fill={META}>
        {t('tech.diagram.ciZoneDeploy')}
      </text>

      <rect
        x="20"
        y={verifyMid - 17}
        width="104"
        height="34"
        rx="10"
        fill={SURFACE}
        stroke={BORDER}
        strokeDasharray="4 3"
      />
      <text x="72" y={verifyMid + 5} textAnchor="middle" className={styles.svgLabel} fill={META}>
        {t('tech.diagram.ciManual')}
      </text>
      <text x="72" y={verifyMid - 24} textAnchor="middle" className={styles.svgSub} fill={META}>
        {t('tech.diagram.ciManualSub')}
      </text>

      <g stroke={BORDER} strokeWidth="1.2" fill="none" markerEnd="url(#tech-arrow-ci)">
        <path d={`M 124 ${verifyMid} L ${DEPLOY_VERIFY.x} ${verifyMid}`} />
        <path d="M 268 388 C 282 388, 282 365, 296 365" />
        <path d="M 268 400 C 282 400, 282 423, 296 423" />
        <path d="M 424 365 L 452 365" />
        <path d="M 580 365 L 608 365" />
        <path d="M 424 423 L 608 423" />
        <path d="M 736 365 C 748 365, 748 386, 760 386" />
        <path d="M 736 423 C 748 423, 748 402, 760 402" />
      </g>

      <rect
        x={DEPLOY_VERIFY.x}
        y={DEPLOY_VERIFY.y}
        width={DEPLOY_STEP_W}
        height={CI_ROW_H}
        rx="8"
        fill={WARN_SOFT}
        stroke={WARN}
        strokeWidth="1.5"
      />
      <ClipboardCheck
        x={DEPLOY_VERIFY.x + 8}
        y={DEPLOY_VERIFY.y + 7}
        size={ICON_SIZE.md}
        color={WARN}
      />
      <text
        x={DEPLOY_VERIFY.x + 30}
        y={DEPLOY_VERIFY.y + 20}
        className={styles.svgLabel}
        fill={TEXT}
      >
        {t('tech.diagram.ciVerify')}
      </text>
      {DEPLOY_VERIFY_SUBS.map((sub, line) => (
        <text
          key={sub}
          x={DEPLOY_VERIFY.x}
          y={DEPLOY_VERIFY.y + 47 + line * 14}
          className={styles.svgSub}
          fill={META}
        >
          {t(`tech.diagram.${sub}`)}
        </text>
      ))}

      {DEPLOY_STEPS.map((step) => (
        <g key={step.key}>
          <rect
            x={step.x}
            y={step.y}
            width={DEPLOY_STEP_W}
            height={CI_ROW_H}
            rx="8"
            fill={step.hot ? PRIMARY_SOFT : SURFACE}
            stroke={step.hot ? PRIMARY : BORDER}
            strokeWidth={step.hot ? 1.5 : 1}
          />
          <step.Logo x={step.x + 8} y={step.y + 7} size={ICON_SIZE.md} color={META} />
          <text x={step.x + 30} y={step.y + 20} className={styles.svgLabel} fill={TEXT}>
            {t(`tech.diagram.${step.key}` as TranslationKey)}
          </text>
          {step.subs.map((sub, line) => (
            <text
              key={sub}
              x={step.x + DEPLOY_STEP_W / 2}
              y={step.y + 44 + line * 14}
              textAnchor="middle"
              className={styles.svgSub}
              fill={META}
            >
              {t(`tech.diagram.${sub}` as TranslationKey)}
            </text>
          ))}
        </g>
      ))}

      <rect
        x={DEPLOY_GUARD.x}
        y={DEPLOY_GUARD.y}
        width="68"
        height="44"
        rx="10"
        fill={SUCCESS_SOFT}
        stroke={SUCCESS}
      />
      <text
        x={DEPLOY_GUARD.x + 34}
        y={DEPLOY_GUARD.y + 21}
        textAnchor="middle"
        className={styles.svgSub}
        fill={SUCCESS}
      >
        {t('tech.diagram.ciGuard1')}
      </text>
      <text
        x={DEPLOY_GUARD.x + 34}
        y={DEPLOY_GUARD.y + 35}
        textAnchor="middle"
        className={styles.svgSub}
        fill={SUCCESS}
      >
        {t('tech.diagram.ciGuard2')}
      </text>
      <text
        x={DEPLOY_GUARD.x + 34}
        y="452"
        textAnchor="middle"
        className={styles.svgSub}
        fill={META}
      >
        {t('tech.diagram.ciGuardSub')}
      </text>
    </svg>
  );
}

const MCP_TOOLS = [
  { key: 'github', name: 'GitHub', reads: 'tech.diagram.mcpGithub', Logo: GitHubLogo },
  { key: 'gcp', name: 'Google Cloud', reads: 'tech.diagram.mcpGcp', Logo: GoogleCloudLogo },
  { key: 'sonar', name: 'SonarCloud', reads: 'tech.diagram.mcpSonar', Logo: SonarLogo },
  { key: 'sentry', name: 'Sentry', reads: 'tech.diagram.mcpSentry', Logo: SentryLogo },
  { key: 'posthog', name: 'PostHog', reads: 'tech.diagram.mcpPosthog', Logo: PostHogLogo },
  { key: 'mongo', name: 'MongoDB', reads: 'tech.diagram.mcpMongo', Logo: MongoLogo },
  { key: 'resend', name: 'Resend', reads: 'tech.diagram.mcpResend', Logo: ResendLogo },
].map((tool, index) => ({ ...tool, column: 64 + index * 109 })) as readonly {
  key: string;
  name: string;
  reads: TranslationKey;
  Logo: (props: { x: number; y: number; size: number }) => React.ReactElement;
  column: number;
}[];

const SKILL_COLUMNS = 3;
const SKILL_ROW_HEIGHT = 62;

const SKILLS = [
  { key: 'flow', command: '/dev-feature', when: 'tech.diagram.skillFlowWhen', origin: 'project' },
  {
    key: 'spec',
    command: '/product-management:write-spec',
    when: 'tech.diagram.devFunctionalSpec',
    origin: 'anthropic',
  },
  {
    key: 'critique',
    command: '/design:design-critique',
    when: 'tech.diagram.skillCritiqueWhen',
    origin: 'anthropic',
  },
  {
    key: 'strategy',
    command: '/engineering:testing-strategy',
    when: 'tech.diagram.skillStrategyWhen',
    origin: 'anthropic',
  },
  { key: 'verify', command: '/verify', when: 'tech.diagram.skillVerifyWhen', origin: 'project' },
  {
    key: 'review',
    command: '/engineering:code-review',
    when: 'tech.diagram.skillReviewWhen',
    origin: 'anthropic',
  },
  {
    key: 'simplify',
    command: '/simplify',
    when: 'tech.diagram.skillSimplifyWhen',
    origin: 'anthropic',
  },
  {
    key: 'security',
    command: '/security-review',
    when: 'tech.diagram.skillSecurityWhen',
    origin: 'anthropic',
  },
  {
    key: 'deploy',
    command: '/engineering:deploy-checklist',
    when: 'tech.diagram.skillDeployWhen',
    origin: 'anthropic',
  },
  {
    key: 'maintenance',
    command: '/weekly-maintenance',
    when: 'tech.diagram.skillMaintenanceWhen',
    origin: 'project',
  },
  {
    key: 'autoMaintenance',
    command: '/auto-maintenance',
    when: 'tech.diagram.skillAutoMaintenanceWhen',
    origin: 'project',
  },
].map((skill, index) => ({
  ...skill,
  column: 10 + (index % SKILL_COLUMNS) * 290,
  row: Math.floor(index / SKILL_COLUMNS),
})) as readonly {
  key: string;
  command: string;
  when: TranslationKey;
  origin: 'anthropic' | 'project';
  column: number;
  row: number;
}[];

export const SKILL_COUNT = SKILLS.length;
export const PROJECT_SKILL_COUNT = SKILLS.filter((skill) => skill.origin === 'project').length;
export const EXTERNAL_SKILL_COUNT = SKILL_COUNT - PROJECT_SKILL_COUNT;
const SKILL_ROWS = Math.ceil(SKILL_COUNT / SKILL_COLUMNS);
const MCP_TOP = 34 + SKILL_ROWS * SKILL_ROW_HEIGHT + 26;
const SKILL_LOGOS = { anthropic: AnthropicLogo, project: MoviePickerLogo } as const;

const BOX_W = 160;
const BOX_H = 44;

function FlowBox({
  x,
  y,
  label,
  sub,
  tone = 'plain',
  width = BOX_W,
}: Readonly<{
  x: number;
  y: number;
  label: string;
  sub?: string;
  tone?: 'plain' | 'gate' | 'tdd' | 'done';
  width?: number;
}>) {
  const fill = { plain: SURFACE, gate: WARN_SOFT, tdd: SURFACE, done: SUCCESS_SOFT }[tone];
  const stroke = { plain: BORDER, gate: WARN, tdd: PRIMARY, done: SUCCESS }[tone];
  const subFill = { plain: META, gate: WARN, tdd: PRIMARY, done: SUCCESS }[tone];
  const labelFill = tone === 'done' ? SUCCESS : TEXT;
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={width}
        height={BOX_H}
        rx="10"
        fill={fill}
        stroke={stroke}
        strokeWidth={tone === 'plain' ? 1 : 1.5}
      />
      <text
        x={x + width / 2}
        y={sub ? y + 21 : y + 27}
        textAnchor="middle"
        className={styles.svgLabel}
        fill={labelFill}
      >
        {label}
      </text>
      {sub ? (
        <text
          x={x + width / 2}
          y={y + 36}
          textAnchor="middle"
          className={styles.svgSub}
          fill={subFill}
        >
          {sub}
        </text>
      ) : null}
    </g>
  );
}

const VERTICAL_W = 288;
const VERTICAL_X = 10;
const VERTICAL_BOX_W = VERTICAL_W - 2 * VERTICAL_X;
const VERTICAL_LANE = 12;
const VERTICAL_INSET = 12;
const VERTICAL_LINE = 15;
const VERTICAL_GAP = 26;
const MONO_ADVANCE = 7.4;
const TITLE_ADVANCE = 8.6;
const STEP_LOGO_ROOM = ICON_SIZE.lg + 8;

function charsWithin(width: number, advance = MONO_ADVANCE): number {
  return Math.floor(width / advance);
}

type WrappedLine = { text: string; start: number };

function wrapWords(text: string, maxChars: number): WrappedLine[] {
  const lines: WrappedLine[] = [];
  let current: WrappedLine | undefined;
  let offset = 0;
  for (const word of text.split(' ')) {
    if (current && current.text.length + 1 + word.length <= maxChars) {
      current.text = `${current.text} ${word}`;
    } else {
      current = { text: word, start: offset };
      lines.push(current);
    }
    offset += word.length + 1;
  }
  return lines;
}

function WrappedText({
  x,
  y,
  text,
  width,
  className,
  fill,
}: Readonly<{
  x: number;
  y: number;
  text: string;
  width: number;
  className: string | undefined;
  fill: string;
}>) {
  return wrapWords(text, charsWithin(width)).map((line, lineIndex) => (
    <text
      key={line.start}
      x={x}
      y={y + lineIndex * VERTICAL_LINE}
      className={className}
      fill={fill}
    >
      {line.text}
    </text>
  ));
}

function wrappedHeight(text: string, width: number): number {
  return wrapWords(text, charsWithin(width)).length * VERTICAL_LINE;
}

type StepTone = 'plain' | 'danger' | 'alert' | 'done' | 'primary';

const STEP_TONES: Record<StepTone, { fill: string; stroke: string; label: string; sub: string }> = {
  plain: { fill: SURFACE, stroke: BORDER, label: TEXT, sub: META },
  danger: { fill: DANGER_SOFT, stroke: DANGER, label: TEXT, sub: DANGER },
  alert: { fill: DANGER_SOFT, stroke: DANGER, label: DANGER, sub: DANGER },
  done: { fill: SUCCESS_SOFT, stroke: SUCCESS, label: SUCCESS, sub: SUCCESS },
  primary: { fill: PRIMARY_SOFT, stroke: PRIMARY, label: TEXT, sub: META },
};

type VerticalStepSpec = {
  key: string;
  label?: string;
  sub?: readonly string[];
  tone?: StepTone;
  heading?: 'label' | 'title';
  dashed?: boolean;
  detached?: boolean;
  arrow?: { stroke: string; width: number };
  Logo?: (props: { x: number; y: number; size: number }) => React.ReactElement;
};

type StepLine = WrappedLine & { key: string; className: string | undefined; part: 'label' | 'sub' };

type PlacedStep = VerticalStepSpec & { y: number; height: number; lines: StepLine[] };

function stepLines(step: VerticalStepSpec, width: number): StepLine[] {
  const inner = width - 2 * VERTICAL_INSET;
  const title = step.heading === 'title';
  const headingAdvance = title ? TITLE_ADVANCE : MONO_ADVANCE;
  const heading = wrapWords(step.label ?? '', charsWithin(inner, headingAdvance))
    .filter((line) => line.text !== '')
    .map((line) => ({
      ...line,
      key: `label-${line.start}`,
      className: title ? styles.svgTitle : styles.svgLabel,
      part: 'label' as const,
    }));
  const subs = (step.sub ?? []).flatMap((sub) =>
    wrapWords(sub, charsWithin(inner)).map((line) => ({
      ...line,
      key: `${sub}-${line.start}`,
      className: styles.svgSub,
      part: 'sub' as const,
    }))
  );
  return [...heading, ...subs];
}

function stepHeight(lineCount: number): number {
  return 44 + Math.max(0, lineCount - 2) * VERTICAL_LINE;
}

function placeSteps(
  steps: readonly VerticalStepSpec[],
  top: number,
  width = VERTICAL_BOX_W
): { placed: PlacedStep[]; bottom: number } {
  const placed: PlacedStep[] = [];
  let y = top;
  for (const step of steps) {
    const lines = stepLines(step, width);
    const height = stepHeight(lines.length) + (step.Logo ? STEP_LOGO_ROOM : 0);
    placed.push({ ...step, y, height, lines });
    y += height + VERTICAL_GAP;
  }
  return { placed, bottom: y - VERTICAL_GAP };
}

function VerticalStep({
  step,
  width = VERTICAL_BOX_W,
}: Readonly<{ step: PlacedStep; width?: number }>) {
  const tone = STEP_TONES[step.tone ?? 'plain'];
  const Logo = step.Logo;
  const textTop = step.y + (Logo ? STEP_LOGO_ROOM : 0);
  const firstBaseline = step.lines.length > 1 ? 21 : 27;
  return (
    <g>
      <rect
        x={VERTICAL_X}
        y={step.y}
        width={width}
        height={step.height}
        rx="10"
        fill={tone.fill}
        stroke={tone.stroke}
        strokeWidth={(step.tone ?? 'plain') === 'plain' ? 1 : 1.5}
        strokeDasharray={step.dashed ? '4 3' : undefined}
      />
      {Logo ? (
        <Logo x={VERTICAL_X + width / 2 - ICON_SIZE.lg / 2} y={step.y + 10} size={ICON_SIZE.lg} />
      ) : null}
      {step.lines.map((line, lineIndex) => (
        <text
          key={line.key}
          x={VERTICAL_X + width / 2}
          y={textTop + firstBaseline + lineIndex * VERTICAL_LINE}
          textAnchor="middle"
          className={line.className}
          fill={line.part === 'label' ? tone.label : tone.sub}
        >
          {line.text}
        </text>
      ))}
    </g>
  );
}

function StepArrows({
  steps,
  marker,
  x,
}: Readonly<{ steps: readonly PlacedStep[]; marker: string; x: number }>) {
  return steps.slice(1).map((step, stepIndex) => {
    const previous = steps[stepIndex] as PlacedStep;
    if (step.detached) return null;
    const arrow = step.arrow ?? { stroke: BORDER, width: 1.4 };
    return (
      <path
        key={step.key}
        d={`M ${x} ${previous.y + previous.height + 1} L ${x} ${step.y - 4}`}
        stroke={arrow.stroke}
        strokeWidth={arrow.width}
        fill="none"
        markerEnd={`url(#${marker})`}
      />
    );
  });
}

function VerticalSvg({
  id,
  title,
  height,
  children,
}: Readonly<{ id: string; title: string; height: number; children: ReactNode }>) {
  return (
    <svg
      viewBox={`0 0 ${VERTICAL_W} ${Math.ceil(height)}`}
      role="img"
      aria-labelledby={`${id}-title`}
      className={styles.verticalLayout}
    >
      <title id={`${id}-title`}>{title}</title>
      {children}
    </svg>
  );
}

const PRODUCT_STEPS = [
  { key: 'flowSignals', sub: 'flowSignalsSub', x: 44 },
  { key: 'flowBrainstorm', sub: 'flowBrainstormSub', x: 324 },
  { key: 'flowRoadmap', sub: 'flowRoadmapSub', x: 604 },
] as const;

const PRODUCT_STEP_W = VERTICAL_BOX_W - 2 * VERTICAL_LANE;
const PRODUCT_LANE_X = VERTICAL_X + PRODUCT_STEP_W + VERTICAL_LANE;
const MODEL_TEXT_X = VERTICAL_X + 48;
const MODEL_TEXT_W = VERTICAL_X + VERTICAL_BOX_W - VERTICAL_INSET - MODEL_TEXT_X;

function ProductFlowVertical() {
  const { t } = useTranslation();
  const { placed, bottom } = placeSteps(
    PRODUCT_STEPS.map((step) => ({
      key: step.key,
      label: t(`tech.diagram.${step.key}` as TranslationKey),
      sub: [t(`tech.diagram.${step.sub}` as TranslationKey)],
    })),
    34,
    PRODUCT_STEP_W
  );
  const model = t('tech.diagram.frontierModel');
  const modelSub = t('tech.diagram.frontierModelSub');
  const modelTop = bottom + VERTICAL_GAP;
  const modelLines = wrappedHeight(model, MODEL_TEXT_W) + wrappedHeight(modelSub, MODEL_TEXT_W);
  const modelHeight = modelLines + 2 * VERTICAL_INSET + 4;
  const handoffTop = modelTop + modelHeight + 26;
  const handoff = t('tech.diagram.flowHandoff');
  const middle = (step: PlacedStep) => step.y + step.height / 2;
  const first = placed[0] as PlacedStep;
  return (
    <VerticalSvg
      id="tech-productflow-vertical"
      title={t('tech.diagram.productFlowTitle')}
      height={handoffTop + wrappedHeight(handoff, VERTICAL_BOX_W)}
    >
      <defs>
        <ArrowMarker id="tech-arrow-product-flow-vertical" fill={BORDER} />
      </defs>
      <text x={VERTICAL_X} y="20" className={styles.svgSub} fill={META}>
        {t('tech.diagram.productFlowLabel')}
      </text>
      <StepArrows
        steps={placed}
        marker="tech-arrow-product-flow-vertical"
        x={VERTICAL_X + PRODUCT_STEP_W / 2}
      />
      {placed.map((step) => (
        <VerticalStep key={step.key} step={step} width={PRODUCT_STEP_W} />
      ))}
      <g stroke={PRIMARY} strokeWidth="1.2" strokeDasharray="4 3" fill="none">
        {placed.map((step) => (
          <path
            key={step.key}
            d={`M ${VERTICAL_X + PRODUCT_STEP_W} ${middle(step)} L ${PRODUCT_LANE_X} ${middle(step)}`}
          />
        ))}
        <path d={`M ${PRODUCT_LANE_X} ${middle(first)} L ${PRODUCT_LANE_X} ${modelTop}`} />
      </g>
      <rect
        x={VERTICAL_X}
        y={modelTop}
        width={VERTICAL_BOX_W}
        height={modelHeight}
        rx="10"
        fill={PRIMARY_SOFT}
        stroke={PRIMARY}
        strokeWidth="1.5"
      />
      <AnthropicLogo
        x={VERTICAL_X + 16}
        y={modelTop + modelHeight / 2 - ICON_SIZE.xl / 2}
        size={ICON_SIZE.xl}
      />
      <WrappedText
        x={MODEL_TEXT_X}
        y={modelTop + VERTICAL_INSET + 12}
        text={model}
        width={MODEL_TEXT_W}
        className={styles.svgLabel}
        fill={TEXT}
      />
      <WrappedText
        x={MODEL_TEXT_X}
        y={modelTop + VERTICAL_INSET + 12 + wrappedHeight(model, MODEL_TEXT_W)}
        text={modelSub}
        width={MODEL_TEXT_W}
        className={styles.svgSub}
        fill={META}
      />
      <WrappedText
        x={VERTICAL_X}
        y={handoffTop}
        text={handoff}
        width={VERTICAL_BOX_W}
        className={styles.svgSub}
        fill={META}
      />
    </VerticalSvg>
  );
}

export function ProductFlowDiagram() {
  return (
    <>
      <ProductFlowWide />
      <ProductFlowVertical />
    </>
  );
}

function ProductFlowWide() {
  const { t } = useTranslation();

  return (
    <svg
      viewBox="0 0 880 218"
      role="img"
      aria-labelledby="tech-productflow-title"
      className={styles.wideLayout}
    >
      <title id="tech-productflow-title">{t('tech.diagram.productFlowTitle')}</title>
      <defs>
        <ArrowMarker id="tech-arrow-product-flow" fill={BORDER} />
      </defs>

      <text x="10" y="20" className={styles.svgSub} fill={META}>
        {t('tech.diagram.productFlowLabel')}
      </text>

      <g stroke={BORDER} strokeWidth="1.4" fill="none" markerEnd="url(#tech-arrow-product-flow)">
        <path d="M 284 56 L 318 56" />
        <path d="M 564 56 L 598 56" />
      </g>

      {PRODUCT_STEPS.map((step) => (
        <FlowBox
          key={step.key}
          x={step.x}
          y={34}
          width={240}
          label={t(`tech.diagram.${step.key}` as TranslationKey)}
          sub={t(`tech.diagram.${step.sub}` as TranslationKey)}
        />
      ))}

      <g stroke={PRIMARY} strokeWidth="1.2" strokeDasharray="4 3" fill="none">
        {PRODUCT_STEPS.map((step) => (
          <path key={step.key} d={`M ${step.x + 120} 78 C ${step.x + 120} 108, 440 108, 440 128`} />
        ))}
      </g>

      <rect
        x="240"
        y="128"
        width="400"
        height="48"
        rx="10"
        fill={PRIMARY_SOFT}
        stroke={PRIMARY}
        strokeWidth="1.5"
      />
      <AnthropicLogo x={258} y={142} size={ICON_SIZE.xl} />
      <text x="288" y="150" className={styles.svgLabel} fill={TEXT}>
        {t('tech.diagram.frontierModel')}
      </text>
      <text x="288" y="166" className={styles.svgSub} fill={META}>
        {t('tech.diagram.frontierModelSub')}
      </text>

      <text x="866" y="206" textAnchor="end" className={styles.svgSub} fill={META}>
        {t('tech.diagram.flowHandoff')}
      </text>
    </svg>
  );
}

const DEV_PHASES = [
  {
    key: 'phaseSpec',
    steps: [
      { key: 'devNeed', approved: false },
      { key: 'devScoping', approved: true },
      { key: 'devFunctionalSpec', approved: true },
      { key: 'devMockup', approved: true },
    ],
  },
  {
    key: 'phaseBuild',
    steps: [
      { key: 'devTestPlan', approved: false },
      { key: 'devTdd', approved: false },
      { key: 'devBrowserCheck', approved: false },
      { key: 'devLocalCheck', approved: true },
    ],
  },
  {
    key: 'phaseReview',
    steps: [
      { key: 'devReview', approved: false },
      { key: 'devFixes', approved: false },
      { key: 'devRoadmap', approved: false },
      { key: 'devPrePush', approved: false },
    ],
  },
  {
    key: 'phaseShip',
    steps: [
      { key: 'devPush', approved: false },
      { key: 'devCi', approved: false },
      { key: 'devMerge', approved: false },
      { key: 'devDeploy', approved: false },
    ],
  },
] as const;

const PHASE_W = 203;
const PHASE_GAP = 15;
const PHASE_X = [0, 1, 2, 3].map((index) => 10 + index * (PHASE_W + PHASE_GAP));
const LAST_PHASE_CENTER = (PHASE_X[3] as number) + PHASE_W / 2;
const MONITORING_X = PHASE_X[2] as number;
const MONITORING_W = (PHASE_X[3] as number) + PHASE_W - MONITORING_X;

const PHASE_H = 132;
const VERTICAL_PHASE_X = VERTICAL_X + VERTICAL_LANE;
const VERTICAL_PHASE_W = VERTICAL_BOX_W - VERTICAL_LANE;
const LOOP_X = VERTICAL_X + VERTICAL_LANE / 2;

function FeatureFlowVertical() {
  const { t } = useTranslation();
  const phaseTop = (index: number) => 34 + index * (PHASE_H + VERTICAL_GAP);
  const monitoringTop = phaseTop(DEV_PHASES.length);
  const monitoringMiddle = monitoringTop + 22;
  const loopText = t('tech.diagram.flowLoopProduct');
  const noteText = t('tech.diagram.flowNoteDev');
  const textWidth = VERTICAL_PHASE_W;
  const loopTop = monitoringTop + 44 + 22;
  const noteTop = loopTop + wrappedHeight(loopText, textWidth) + 16;
  const noteTextX = VERTICAL_PHASE_X + 20;
  return (
    <VerticalSvg
      id="tech-featureflow-vertical"
      title={t('tech.diagram.featureFlowTitle')}
      height={noteTop + wrappedHeight(noteText, VERTICAL_X + VERTICAL_BOX_W - noteTextX)}
    >
      <defs>
        <ArrowMarker id="tech-arrow-feature-vertical" fill={BORDER} />
        <ArrowMarker id="tech-arrow-back-vertical" fill={PRIMARY} />
      </defs>
      <text x={VERTICAL_X} y="20" className={styles.svgSub} fill={META}>
        {t('tech.diagram.featureFlowLabel')}
      </text>
      <g
        stroke={BORDER}
        strokeWidth="1.4"
        fill="none"
        markerEnd="url(#tech-arrow-feature-vertical)"
      >
        {DEV_PHASES.map((phase, phaseIndex) => (
          <path
            key={phase.key}
            d={`M ${VERTICAL_PHASE_X + VERTICAL_PHASE_W / 2} ${phaseTop(phaseIndex) + PHASE_H + 1} L ${VERTICAL_PHASE_X + VERTICAL_PHASE_W / 2} ${phaseTop(phaseIndex + 1) - 4}`}
          />
        ))}
      </g>
      {DEV_PHASES.map((phase, phaseIndex) => {
        const top = phaseTop(phaseIndex);
        return (
          <g key={phase.key}>
            <rect
              x={VERTICAL_PHASE_X}
              y={top}
              width={VERTICAL_PHASE_W}
              height={PHASE_H}
              rx="10"
              fill={SURFACE}
              stroke={BORDER}
            />
            <text x={VERTICAL_PHASE_X + 16} y={top + 22} className={styles.svgSub} fill={PRIMARY}>
              {`0${phaseIndex + 1}`}
            </text>
            <text x={VERTICAL_PHASE_X + 40} y={top + 22} className={styles.svgLabel} fill={TEXT}>
              {t(`tech.diagram.${phase.key}` as TranslationKey)}
            </text>
            <line
              x1={VERTICAL_PHASE_X + 16}
              y1={top + 32}
              x2={VERTICAL_PHASE_X + VERTICAL_PHASE_W - 16}
              y2={top + 32}
              stroke={BORDER}
            />
            {phase.steps.map((step, stepIndex) => (
              <g key={step.key}>
                {step.approved ? (
                  <rect
                    x={VERTICAL_PHASE_X + 16}
                    y={top + 48 + stepIndex * 22}
                    width="8"
                    height="8"
                    rx="2"
                    fill={WARN_SOFT}
                    stroke={WARN}
                  />
                ) : (
                  <circle
                    cx={VERTICAL_PHASE_X + 20}
                    cy={top + 52 + stepIndex * 22}
                    r="2"
                    fill={META}
                  />
                )}
                <text
                  x={VERTICAL_PHASE_X + 32}
                  y={top + 56 + stepIndex * 22}
                  className={styles.svgSub}
                  fill={step.approved ? TEXT : MUTED}
                >
                  {t(`tech.diagram.${step.key}` as TranslationKey, {
                    jobs: TECH_METRICS.ciJobs,
                  })}
                </text>
              </g>
            ))}
          </g>
        );
      })}
      <rect
        x={VERTICAL_PHASE_X}
        y={monitoringTop}
        width={VERTICAL_PHASE_W}
        height="44"
        rx="10"
        fill={SURFACE}
        stroke={BORDER}
      />
      <text
        x={VERTICAL_PHASE_X + 16}
        y={monitoringTop + 21}
        className={styles.svgLabel}
        fill={TEXT}
      >
        {t('tech.diagram.devSignals')}
      </text>
      <text x={VERTICAL_PHASE_X + 16} y={monitoringTop + 36} className={styles.svgSub} fill={META}>
        {t('tech.diagram.devSignalsSub')}
      </text>
      <path
        d={`M ${VERTICAL_PHASE_X} ${monitoringMiddle} L ${LOOP_X} ${monitoringMiddle} L ${LOOP_X} ${phaseTop(0) + 22} L ${VERTICAL_PHASE_X - 4} ${phaseTop(0) + 22}`}
        stroke={PRIMARY}
        strokeWidth="1.4"
        strokeDasharray="5 4"
        fill="none"
        markerEnd="url(#tech-arrow-back-vertical)"
      />
      <WrappedText
        x={VERTICAL_PHASE_X}
        y={loopTop}
        text={loopText}
        width={textWidth}
        className={styles.svgSub}
        fill={PRIMARY}
      />
      <rect
        x={VERTICAL_PHASE_X}
        y={noteTop - 8}
        width="8"
        height="8"
        rx="2"
        fill={WARN_SOFT}
        stroke={WARN}
      />
      <WrappedText
        x={noteTextX}
        y={noteTop}
        text={noteText}
        width={VERTICAL_X + VERTICAL_BOX_W - noteTextX}
        className={styles.svgSub}
        fill={WARN}
      />
    </VerticalSvg>
  );
}

export function FeatureFlowDiagram() {
  return (
    <>
      <FeatureFlowWide />
      <FeatureFlowVertical />
    </>
  );
}

function FeatureFlowWide() {
  const { t } = useTranslation();

  return (
    <svg
      viewBox="0 0 880 306"
      role="img"
      aria-labelledby="tech-featureflow-title"
      className={styles.wideLayout}
    >
      <title id="tech-featureflow-title">{t('tech.diagram.featureFlowTitle')}</title>
      <defs>
        <ArrowMarker id="tech-arrow-feature" fill={BORDER} />
        <ArrowMarker id="tech-arrow-back" fill={PRIMARY} />
      </defs>

      <text x="10" y="20" className={styles.svgSub} fill={META}>
        {t('tech.diagram.featureFlowLabel')}
      </text>

      <g stroke={BORDER} strokeWidth="1.4" fill="none" markerEnd="url(#tech-arrow-feature)">
        {PHASE_X.slice(0, 3).map((x) => (
          <path key={x} d={`M ${x + PHASE_W + 1} 100 L ${x + PHASE_W + PHASE_GAP - 3} 100`} />
        ))}
      </g>

      {DEV_PHASES.map((phase, phaseIndex) => {
        const x = PHASE_X[phaseIndex] as number;
        return (
          <g key={phase.key}>
            <rect
              x={x}
              y="34"
              width={PHASE_W}
              height="132"
              rx="10"
              fill={SURFACE}
              stroke={BORDER}
            />
            <text x={x + 16} y="56" className={styles.svgSub} fill={PRIMARY}>
              {`0${phaseIndex + 1}`}
            </text>
            <text x={x + 40} y="56" className={styles.svgLabel} fill={TEXT}>
              {t(`tech.diagram.${phase.key}` as TranslationKey)}
            </text>
            <line x1={x + 16} y1="66" x2={x + PHASE_W - 16} y2="66" stroke={BORDER} />
            {phase.steps.map((step, stepIndex) => (
              <g key={step.key}>
                {step.approved ? (
                  <rect
                    x={x + 16}
                    y={82 + stepIndex * 22}
                    width="8"
                    height="8"
                    rx="2"
                    fill={WARN_SOFT}
                    stroke={WARN}
                  />
                ) : (
                  <circle cx={x + 20} cy={86 + stepIndex * 22} r="2" fill={META} />
                )}
                <text
                  x={x + 32}
                  y={90 + stepIndex * 22}
                  className={styles.svgSub}
                  fill={step.approved ? TEXT : MUTED}
                >
                  {t(`tech.diagram.${step.key}` as TranslationKey, {
                    jobs: TECH_METRICS.ciJobs,
                  })}
                </text>
              </g>
            ))}
          </g>
        );
      })}

      <rect
        x={MONITORING_X}
        y="196"
        width={MONITORING_W}
        height="44"
        rx="10"
        fill={SURFACE}
        stroke={BORDER}
      />
      <text x={MONITORING_X + 16} y="218" className={styles.svgLabel} fill={TEXT}>
        {t('tech.diagram.devSignals')}
      </text>
      <text x={MONITORING_X + 16} y="232" className={styles.svgSub} fill={META}>
        {t('tech.diagram.devSignalsSub')}
      </text>

      <g stroke={BORDER} strokeWidth="1.4" fill="none" markerEnd="url(#tech-arrow-feature)">
        <path d={`M ${LAST_PHASE_CENTER} 166 L ${LAST_PHASE_CENTER} 190`} />
      </g>

      <g
        stroke={PRIMARY}
        strokeWidth="1.4"
        strokeDasharray="5 4"
        fill="none"
        markerEnd="url(#tech-arrow-back)"
      >
        <path d={`M ${MONITORING_X} 218 L 24 218 L 24 174`} />
      </g>
      <text x="14" y="240" className={styles.svgSub} fill={PRIMARY}>
        {t('tech.diagram.flowLoopProduct')}
      </text>

      <rect x="10" y="272" width="8" height="8" rx="2" fill={WARN_SOFT} stroke={WARN} />
      <text x="30" y="280" className={styles.svgSub} fill={WARN}>
        {t('tech.diagram.flowNoteDev')}
      </text>
    </svg>
  );
}

export function AssistantToolingDiagram() {
  const { t } = useTranslation();
  return (
    <svg viewBox={`0 0 880 ${MCP_TOP + 188}`} role="img" aria-labelledby="tech-tooling-title">
      <title id="tech-tooling-title">{t('tech.diagram.toolingTitle')}</title>

      <text x="10" y="20" className={styles.svgSub} fill={META}>
        {t('tech.diagram.skillsLabel')}
      </text>

      {SKILLS.map((skill) => {
        const y = 34 + skill.row * SKILL_ROW_HEIGHT;
        const Logo = SKILL_LOGOS[skill.origin];
        return (
          <g key={skill.key} data-origin={skill.origin}>
            <rect
              x={skill.column}
              y={y}
              width="280"
              height="52"
              rx="10"
              fill={SURFACE}
              stroke={BORDER}
            />
            <Logo x={skill.column + 14} y={y + 10} size={ICON_SIZE.md} />
            <text x={skill.column + 38} y={y + 23} className={styles.svgLabel} fill={TEXT}>
              {skill.command}
            </text>
            <text x={skill.column + 38} y={y + 40} className={styles.svgSub} fill={META}>
              {t(skill.when)}
            </text>
          </g>
        );
      })}

      <line x1="10" y1={MCP_TOP} x2="870" y2={MCP_TOP} stroke={BORDER} strokeDasharray="4 4" />
      <text x="10" y={MCP_TOP + 24} className={styles.svgSub} fill={META}>
        {t('tech.diagram.mcpLabel')}
      </text>

      <rect
        x="374"
        y={MCP_TOP + 38}
        width="132"
        height="42"
        rx="10"
        fill={PRIMARY_SOFT}
        stroke={PRIMARY}
        strokeWidth="1.5"
      />
      <ClaudeLogo x={386} y={MCP_TOP + 49} size={ICON_SIZE.xl} />
      <text x="414" y={MCP_TOP + 64} className={styles.svgLabel} fill={TEXT}>
        {t('tech.diagram.mcpAssistant')}
      </text>

      <g stroke={BORDER} strokeWidth="1.2" strokeDasharray="4 3" fill="none">
        {MCP_TOOLS.map((tool) => (
          <path
            key={tool.key}
            d={`M 440 ${MCP_TOP + 80} C 440 ${MCP_TOP + 94}, ${tool.column + 49} ${MCP_TOP + 90}, ${tool.column + 49} ${MCP_TOP + 100}`}
          />
        ))}
      </g>

      {MCP_TOOLS.map((tool) => (
        <g key={tool.key}>
          <rect
            x={tool.column}
            y={MCP_TOP + 100}
            width="98"
            height="62"
            rx="10"
            fill={SURFACE}
            stroke={BORDER}
          />
          <tool.Logo x={tool.column + 40} y={MCP_TOP + 108} size={ICON_SIZE.lg} />
          <text
            x={tool.column + 49}
            y={MCP_TOP + 142}
            textAnchor="middle"
            className={styles.svgLabel}
            fill={TEXT}
          >
            {tool.name}
          </text>
          <text
            x={tool.column + 49}
            y={MCP_TOP + 157}
            textAnchor="middle"
            className={styles.svgSub}
            fill={META}
          >
            {t(tool.reads)}
          </text>
        </g>
      ))}
    </svg>
  );
}

function BugFlowVertical() {
  const { t } = useTranslation();
  const { placed, bottom } = placeSteps(
    [
      { key: 'reproduce', label: t('tech.diagram.bugReproduce') },
      {
        key: 'failing',
        label: t('tech.diagram.bugFailingTest'),
        sub: [t('tech.diagram.bugFailingTestSub')],
        tone: 'danger',
      },
      { key: 'fix', label: t('tech.diagram.bugFix') },
      { key: 'green', label: t('tech.diagram.bugGreen'), tone: 'done' },
      { key: 'note', label: t('tech.diagram.bugNote'), sub: [t('tech.diagram.bugNoteSub')] },
    ],
    34
  );
  return (
    <VerticalSvg
      id="tech-bugflow-vertical"
      title={t('tech.diagram.bugFlowTitle')}
      height={bottom + VERTICAL_X}
    >
      <defs>
        <ArrowMarker id="tech-arrow-bug-vertical" fill={BORDER} />
      </defs>
      <text x={VERTICAL_X} y="20" className={styles.svgSub} fill={META}>
        {t('tech.diagram.bugFlowLabel')}
      </text>
      <StepArrows steps={placed} marker="tech-arrow-bug-vertical" x={VERTICAL_W / 2} />
      {placed.map((step) => (
        <VerticalStep key={step.key} step={step} />
      ))}
    </VerticalSvg>
  );
}

export function BugFlowDiagram() {
  return (
    <>
      <BugFlowWide />
      <BugFlowVertical />
    </>
  );
}

function BugFlowWide() {
  const { t } = useTranslation();
  return (
    <svg
      viewBox="0 0 880 150"
      role="img"
      aria-labelledby="tech-bugflow-title"
      className={styles.wideLayout}
    >
      <title id="tech-bugflow-title">{t('tech.diagram.bugFlowTitle')}</title>
      <defs>
        <ArrowMarker id="tech-arrow-bug" fill={BORDER} />
      </defs>
      <text x="10" y="24" className={styles.svgSub} fill={META}>
        {t('tech.diagram.bugFlowLabel')}
      </text>

      <g stroke={BORDER} strokeWidth="1.4" fill="none" markerEnd="url(#tech-arrow-bug)">
        <path d="M 172 84 L 204 84" />
        <path d="M 366 84 L 398 84" />
        <path d="M 542 84 L 574 84" />
        <path d="M 718 84 L 750 84" />
      </g>

      <rect x="10" y="62" width="162" height="44" rx="10" fill={SURFACE} stroke={BORDER} />
      <text x="91" y="89" textAnchor="middle" className={styles.svgLabel} fill={TEXT}>
        {t('tech.diagram.bugReproduce')}
      </text>

      <rect
        x="204"
        y="62"
        width="162"
        height="44"
        rx="10"
        fill={DANGER_SOFT}
        stroke={DANGER}
        strokeWidth="1.5"
      />
      <text x="285" y="83" textAnchor="middle" className={styles.svgLabel} fill={TEXT}>
        {t('tech.diagram.bugFailingTest')}
      </text>
      <text x="285" y="98" textAnchor="middle" className={styles.svgSub} fill={DANGER}>
        {t('tech.diagram.bugFailingTestSub')}
      </text>

      <rect x="398" y="62" width="144" height="44" rx="10" fill={SURFACE} stroke={BORDER} />
      <text x="470" y="89" textAnchor="middle" className={styles.svgLabel} fill={TEXT}>
        {t('tech.diagram.bugFix')}
      </text>

      <rect
        x="574"
        y="62"
        width="144"
        height="44"
        rx="10"
        fill={SUCCESS_SOFT}
        stroke={SUCCESS}
        strokeWidth="1.5"
      />
      <text x="646" y="89" textAnchor="middle" className={styles.svgLabel} fill={SUCCESS}>
        {t('tech.diagram.bugGreen')}
      </text>

      <rect x="750" y="62" width="120" height="44" rx="10" fill={SURFACE} stroke={BORDER} />
      <text x="810" y="83" textAnchor="middle" className={styles.svgLabel} fill={TEXT}>
        {t('tech.diagram.bugNote')}
      </text>
      <text x="810" y="98" textAnchor="middle" className={styles.svgSub} fill={META}>
        {t('tech.diagram.bugNoteSub')}
      </text>
    </svg>
  );
}

export const FRONT_DOMAINS = [
  { feature: 'auth', label: 'tech.diagram.domainAuth' },
  { feature: 'events', label: 'tech.diagram.domainEvents' },
  { feature: 'groups', label: 'tech.diagram.domainGroups' },
  { feature: 'movies', label: 'tech.diagram.domainMovies' },
  { feature: 'library', label: 'tech.diagram.domainLibrary' },
  { feature: 'notifications', label: 'tech.diagram.domainNotifications' },
  { feature: 'profile', label: 'tech.diagram.domainProfiles' },
  { feature: 'letterboxd', label: 'tech.diagram.domainLetterboxd' },
  { feature: 'popcorn', label: 'tech.diagram.domainPopcorn' },
] as const satisfies readonly { feature: string; label: TranslationKey }[];

const DOMAIN_STEP = 860 / FRONT_DOMAINS.length;
const DOMAIN_WIDTH = DOMAIN_STEP - 8;
const CORE_LEFT = 240;
const CORE_SPAN = 400;
const domainX = (index: number) => 10 + index * DOMAIN_STEP;
const domainCenter = (index: number) => domainX(index) + DOMAIN_WIDTH / 2;
const coreTarget = (index: number) => CORE_LEFT + (index * CORE_SPAN) / (FRONT_DOMAINS.length - 1);

const FRONT_STACK = [
  { name: `React ${TECH_METRICS.reactMajor}`, x: 66, width: 120, Logo: ReactLogo },
  { name: `TypeScript ${TECH_METRICS.typescriptMajor}`, x: 198, width: 146, Logo: TypeScriptLogo },
  { name: `Vite ${TECH_METRICS.viteMajor}`, x: 356, width: 110, Logo: ViteLogo },
  { name: `React Router ${TECH_METRICS.routerMajor}`, x: 478, width: 150, Logo: null },
  { name: `TanStack Query ${TECH_METRICS.queryMajor}`, x: 640, width: 158, Logo: null },
] as const;

export function FrontGraphDiagram() {
  const { t } = useTranslation();
  return (
    <svg viewBox="0 0 880 298" role="img" aria-labelledby="tech-frontgraph-title">
      <title id="tech-frontgraph-title">
        {t('tech.diagram.frontGraphTitle', { count: String(FRONT_DOMAINS.length) })}
      </title>
      <defs>
        <ArrowMarker id="tech-arrow-front" fill={BORDER} />
      </defs>
      <text x="10" y="20" className={styles.svgSub} fill={META}>
        {t('tech.diagram.frontGraphLabel')}
      </text>

      <g stroke={BORDER} strokeWidth="1.2" fill="none" markerEnd="url(#tech-arrow-front)">
        {FRONT_DOMAINS.map(({ feature }, index) => {
          const from = domainCenter(index);
          const to = coreTarget(index);
          return <path key={feature} d={`M ${from} 90 C ${from} 122, ${to} 118, ${to} 148`} />;
        })}
      </g>

      {FRONT_DOMAINS.map(({ feature, label }, index) => (
        <g key={feature}>
          <rect
            x={domainX(index)}
            y="46"
            width={DOMAIN_WIDTH}
            height="44"
            rx="10"
            fill={SURFACE}
            stroke={BORDER}
          />
          <text
            x={domainCenter(index)}
            y="73"
            textAnchor="middle"
            className={styles.svgLabel}
            fill={TEXT}
          >
            {t(label)}
          </text>
        </g>
      ))}

      <rect
        x="190"
        y="154"
        width="500"
        height="56"
        rx="12"
        fill={PRIMARY_SOFT}
        stroke={PRIMARY}
        strokeWidth="1.5"
      />
      <text x="440" y="180" textAnchor="middle" className={styles.svgTitle} fill={TEXT}>
        {t('tech.diagram.sharedCore', { components: String(TECH_METRICS.sharedComponents) })}
      </text>
      <text x="440" y="198" textAnchor="middle" className={styles.svgSub} fill={META}>
        {t('tech.diagram.sharedCoreSub')}
      </text>

      <text x="10" y="240" className={styles.svgSub} fill={META}>
        {t('tech.diagram.stackLabel')}
      </text>

      {FRONT_STACK.map((entry) => (
        <g key={entry.name}>
          <rect
            x={entry.x}
            y="250"
            width={entry.width}
            height="36"
            rx="8"
            fill={SURFACE}
            stroke={BORDER}
          />
          {entry.Logo ? <entry.Logo x={entry.x + 12} y={260} size={ICON_SIZE.md} /> : null}
          <text
            x={entry.x + (entry.Logo ? 36 : 14)}
            y="273"
            className={styles.svgLabel}
            fill={TEXT}
          >
            {entry.name}
          </text>
        </g>
      ))}
    </svg>
  );
}

const DELETED_COLLECTIONS = [
  'users',
  'events',
  'participants',
  'user_notifications',
  'push_subscriptions',
  'follows',
  'watchlist',
  'movie_lists',
  'watched_titles',
  'saved_lists',
  'reset_tokens',
  'avatar_photos',
] as const;

const UOW_COLUMNS = 3;
const UOW_CENTER_Y = 154;

export function UnitOfWorkDiagram() {
  const { t } = useTranslation();
  return (
    <svg viewBox="0 0 880 308" role="img" aria-labelledby="tech-unitofwork-title">
      <title id="tech-unitofwork-title">{t('tech.diagram.unitOfWorkTitle')}</title>
      <defs>
        <ArrowMarker id="tech-arrow-uow" fill={BORDER} />
        <ArrowMarker id="tech-arrow-uow-ok" fill={SUCCESS} />
        <ArrowMarker id="tech-arrow-uow-ko" fill={DANGER} />
      </defs>
      <text x="10" y="20" className={styles.svgSub} fill={META}>
        {t('tech.diagram.unitOfWorkLabel')}
      </text>

      <rect
        x="8"
        y={UOW_CENTER_Y - 24}
        width="150"
        height="48"
        rx="10"
        fill={SURFACE}
        stroke={BORDER}
      />
      <text x="83" y={UOW_CENTER_Y + 5} textAnchor="middle" className={styles.svgLabel} fill={TEXT}>
        DELETE /auth/me
      </text>

      <line
        x1="160"
        y1={UOW_CENTER_Y}
        x2="184"
        y2={UOW_CENTER_Y}
        stroke={BORDER}
        strokeWidth="1.4"
        markerEnd="url(#tech-arrow-uow)"
      />

      <rect
        x="190"
        y="42"
        width="440"
        height="224"
        rx="14"
        fill="none"
        stroke={PRIMARY}
        strokeWidth="1.5"
        strokeDasharray="5 4"
      />
      <text x="410" y="68" textAnchor="middle" className={styles.svgLabel} fill={PRIMARY}>
        {t('tech.diagram.unitOfWorkEnvelope')}
      </text>

      {DELETED_COLLECTIONS.map((collection, index) => {
        const column = index % UOW_COLUMNS;
        const row = Math.floor(index / UOW_COLUMNS);
        return (
          <g key={collection}>
            <rect
              x={198 + column * 144}
              y={80 + row * 42}
              width="136"
              height="34"
              rx="8"
              fill={SURFACE}
              stroke={BORDER}
            />
            <text
              x={266 + column * 144}
              y={102 + row * 42}
              textAnchor="middle"
              className={styles.svgSub}
              fill={MUTED}
            >
              {collection}
            </text>
          </g>
        );
      })}

      <text x="410" y="258" textAnchor="middle" className={styles.svgSub} fill={META}>
        {t('tech.diagram.unitOfWorkCollections')}
      </text>

      <g strokeWidth="1.6" fill="none">
        <path
          d={`M 632 ${UOW_CENTER_Y} C 664 ${UOW_CENTER_Y}, 664 ${UOW_CENTER_Y - 37}, 692 ${UOW_CENTER_Y - 37}`}
          stroke={SUCCESS}
          markerEnd="url(#tech-arrow-uow-ok)"
        />
        <path
          d={`M 632 ${UOW_CENTER_Y} C 664 ${UOW_CENTER_Y}, 664 ${UOW_CENTER_Y + 37}, 692 ${UOW_CENTER_Y + 37}`}
          stroke={DANGER}
          markerEnd="url(#tech-arrow-uow-ko)"
        />
      </g>

      <rect
        x="700"
        y={UOW_CENTER_Y - 59}
        width="172"
        height="44"
        rx="10"
        fill={SUCCESS_SOFT}
        stroke={SUCCESS}
        strokeWidth="1.5"
      />
      <text
        x="786"
        y={UOW_CENTER_Y - 38}
        textAnchor="middle"
        className={styles.svgLabel}
        fill={SUCCESS}
      >
        {t('tech.diagram.unitOfWorkCommit')}
      </text>
      <text
        x="786"
        y={UOW_CENTER_Y - 24}
        textAnchor="middle"
        className={styles.svgSub}
        fill={SUCCESS}
      >
        {t('tech.diagram.unitOfWorkCommitSub')}
      </text>

      <rect
        x="700"
        y={UOW_CENTER_Y + 15}
        width="172"
        height="44"
        rx="10"
        fill={DANGER_SOFT}
        stroke={DANGER}
        strokeWidth="1.5"
      />
      <text
        x="786"
        y={UOW_CENTER_Y + 36}
        textAnchor="middle"
        className={styles.svgLabel}
        fill={DANGER}
      >
        {t('tech.diagram.unitOfWorkRollback')}
      </text>
      <text
        x="786"
        y={UOW_CENTER_Y + 50}
        textAnchor="middle"
        className={styles.svgSub}
        fill={DANGER}
      >
        {t('tech.diagram.unitOfWorkRollbackSub')}
      </text>

      <text x="10" y="296" className={styles.svgSub} fill={META}>
        {t('tech.diagram.unitOfWorkNote')}
      </text>
    </svg>
  );
}

const LETTERBOXD_MAX_ROWS = 300;

const CORE_COLLECTIONS = [
  { key: 'Users', x: 16, y: 148, w: 186, h: 104, fields: 3, hub: true },
  { key: 'Watchlist', x: 246, y: 24, w: 178, h: 76, fields: 2, hub: false },
  { key: 'Follows', x: 246, y: 118, w: 178, h: 76, fields: 2, hub: false },
  { key: 'Notifications', x: 246, y: 212, w: 178, h: 76, fields: 2, hub: false },
  { key: 'Participants', x: 246, y: 306, w: 178, h: 76, fields: 2, hub: false },
  { key: 'Events', x: 468, y: 24, w: 178, h: 76, fields: 2, hub: true },
  { key: 'Movies', x: 468, y: 148, w: 178, h: 76, fields: 2, hub: false },
  { key: 'Votes', x: 690, y: 148, w: 174, h: 76, fields: 2, hub: false },
  { key: 'SeenMarks', x: 690, y: 306, w: 174, h: 76, fields: 2, hub: false },
] as const;

const COLLECTION_FIELD_LINES = [1, 2, 3] as const;

export function DataModelDiagram() {
  const { t } = useTranslation();

  return (
    <svg viewBox="0 0 880 392" role="img" aria-labelledby="tech-datamodel-title">
      <title id="tech-datamodel-title">{t('tech.diagram.dataModelTitle')}</title>
      <defs>
        <ArrowMarker id="tech-arrow-datamodel" fill={BORDER} />
      </defs>

      <g stroke={BORDER} strokeWidth="1.3" fill="none" markerEnd="url(#tech-arrow-datamodel)">
        <path d="M 202 172 C 224 172, 222 62, 240 62" />
        <path d="M 202 186 C 224 186, 222 156, 240 156" />
        <path d="M 202 214 C 224 214, 222 250, 240 250" />
        <path d="M 202 228 C 224 228, 222 344, 240 344" />
        <path d="M 557 100 L 557 142" />
        <path d="M 646 186 L 684 186" />
        <path d="M 512 224 C 512 280, 520 344, 684 344" />
        <path d="M 468 62 C 446 62, 448 344, 430 344" />
      </g>

      {CORE_COLLECTIONS.map((collection) => (
        <g key={collection.key}>
          <rect
            x={collection.x}
            y={collection.y}
            width={collection.w}
            height={collection.h}
            rx="10"
            fill={collection.hub ? PRIMARY_SOFT : SURFACE}
            stroke={collection.hub ? PRIMARY : BORDER}
          />
          <text x={collection.x + 14} y={collection.y + 22} className={styles.svgLabel} fill={TEXT}>
            {t(`tech.diagram.collection${collection.key}` as TranslationKey)}
          </text>
          <line
            x1={collection.x + 14}
            y1={collection.y + 32}
            x2={collection.x + collection.w - 14}
            y2={collection.y + 32}
            stroke={BORDER}
          />
          {COLLECTION_FIELD_LINES.filter((line) => line <= collection.fields).map((line) => (
            <text
              key={line}
              x={collection.x + 14}
              y={collection.y + 48 + (line - 1) * 15}
              className={styles.svgSub}
              fill={line === 1 ? TEXT : META}
            >
              {t(`tech.diagram.collection${collection.key}Field${line}` as TranslationKey)}
            </text>
          ))}
        </g>
      ))}
    </svg>
  );
}

const LETTERBOXD_LANES = [
  { key: 'browser', y: 44, Logo: ReactLogo },
  { key: 'api', y: 132, Logo: DotNetLogo },
  { key: 'outside', y: 220, Logo: LetterboxdLogo },
  { key: 'store', y: 308, Logo: MongoLogo },
] as const;

const LETTERBOXD_STEPS = [
  { key: 'Open', y: 44, x: 198, w: 152, warn: false },
  { key: 'Guard', y: 132, x: 198, w: 152, warn: false },
  { key: 'Scrape', y: 220, x: 364, w: 152, warn: false },
  { key: 'Match', y: 132, x: 364, w: 152, warn: false },
  { key: 'Diff', y: 308, x: 530, w: 152, warn: false },
  { key: 'Write', y: 308, x: 696, w: 152, warn: false },
  { key: 'Ambiguous', y: 44, x: 696, w: 152, warn: true },
] as const;

export function LetterboxdFlowDiagram() {
  const { t } = useTranslation();

  return (
    <svg viewBox="0 0 880 392" role="img" aria-labelledby="tech-letterboxd-title">
      <title id="tech-letterboxd-title">{t('tech.diagram.letterboxdTitle')}</title>
      <defs>
        <ArrowMarker id="tech-arrow-lbx" fill={META} />
      </defs>

      {LETTERBOXD_LANES.map((lane) => (
        <g key={lane.key}>
          <rect
            x="10"
            y={lane.y - 24}
            width="854"
            height="70"
            rx="10"
            fill={SURFACE}
            stroke={BORDER}
            strokeDasharray="3 3"
          />
          <lane.Logo x={22} y={lane.y - 14} size={ICON_SIZE.md} />
          <text x="46" y={lane.y - 1} className={styles.svgSub} fill={META}>
            {t(`tech.diagram.lbxLane${lane.key}` as TranslationKey)}
          </text>
        </g>
      ))}

      <g stroke={META} strokeWidth="1.3" fill="none" markerEnd="url(#tech-arrow-lbx)">
        <path d="M 274 68 L 274 122" />
        <path d="M 350 150 L 358 150" />
        <path d="M 424 168 L 424 210" />
        <path d="M 456 210 L 456 172" />
        <path d="M 516 150 C 546 150, 538 326, 524 326" />
        <path d="M 682 326 L 690 326" />
        <path d="M 772 298 L 772 76" />
      </g>

      {LETTERBOXD_STEPS.map((step) => (
        <g key={step.key}>
          <rect
            x={step.x}
            y={step.y - 16}
            width={step.w}
            height="52"
            rx="8"
            fill={SURFACE_PLAIN}
            stroke={step.warn ? WARN : BORDER}
            strokeWidth={step.warn ? 1.5 : 1}
          />
          <text
            x={step.x + step.w / 2}
            y={step.y + 3}
            textAnchor="middle"
            className={styles.svgLabel}
            fill={step.warn ? WARN : TEXT}
          >
            {t(`tech.diagram.lbx${step.key}` as TranslationKey)}
          </text>
          <text
            x={step.x + step.w / 2}
            y={step.y + 20}
            textAnchor="middle"
            className={styles.svgSub}
            fill={META}
          >
            {t(`tech.diagram.lbx${step.key}Sub` as TranslationKey, { rows: LETTERBOXD_MAX_ROWS })}
          </text>
        </g>
      ))}

      <text x="10" y="384" className={styles.svgSub} fill={PRIMARY}>
        {t('tech.diagram.lbxNote')}
      </text>
    </svg>
  );
}

const INFRA_NODES = [
  { key: 'Monitoring', x: 16, y: 34, w: 172, h: 74, Logo: GoogleCloudLogo, hot: false },
  { key: 'Hosting', x: 16, y: 136, w: 172, h: 74, Logo: GoogleCloudLogo, hot: false },
  { key: 'Secrets', x: 224, y: 34, w: 196, h: 74, Logo: GoogleCloudLogo, hot: false },
  { key: 'Run', x: 224, y: 136, w: 196, h: 74, Logo: GoogleCloudLogo, hot: true },
  { key: 'Registry', x: 448, y: 34, w: 196, h: 74, Logo: GoogleCloudLogo, hot: false },
  { key: 'Scheduler', x: 448, y: 136, w: 196, h: 74, Logo: GoogleCloudLogo, hot: false },
  { key: 'Atlas', x: 664, y: 136, w: 200, h: 74, Logo: MongoLogo, hot: false },
  { key: 'Sentry', x: 664, y: 238, w: 200, h: 74, Logo: SentryLogo, hot: false },
] as const;

export function InfraDiagram() {
  const { t } = useTranslation();

  return (
    <svg viewBox="0 0 880 400" role="img" aria-labelledby="tech-infra-title">
      <title id="tech-infra-title">{t('tech.diagram.infraTitle')}</title>
      <defs>
        <ArrowMarker id="tech-arrow-infra" fill={META} />
      </defs>

      <rect
        x="8"
        y="8"
        width="644"
        height="232"
        rx="12"
        fill="none"
        stroke={BORDER}
        strokeDasharray="4 4"
      />
      <text x="16" y="234" className={styles.svgSub} fill={META}>
        {t('tech.diagram.infraZoneGcp')}
      </text>

      <g stroke={META} strokeWidth="1.3" fill="none" markerEnd="url(#tech-arrow-infra)">
        <path d="M 102 108 L 102 130" />
        <path d="M 322 108 L 322 130" />
        <path d="M 490 108 C 490 122, 420 122, 386 130" />
        <path d="M 448 173 L 432 173" />
        <path d="M 412 210 C 470 226, 560 232, 700 216" />
        <path d="M 406 210 C 436 258, 545 280, 658 272" />
      </g>

      <path
        d="M 188 173 L 220 173"
        stroke={META}
        strokeWidth="1.3"
        strokeDasharray="4 4"
        fill="none"
      />

      {INFRA_NODES.map((node) => (
        <g key={node.key}>
          <rect
            x={node.x}
            y={node.y}
            width={node.w}
            height={node.h}
            rx="10"
            fill={node.hot ? PRIMARY_SOFT : SURFACE}
            stroke={node.hot ? PRIMARY : BORDER}
          />
          <node.Logo x={node.x + 12} y={node.y + 11} size={ICON_SIZE.md} />
          <text x={node.x + 36} y={node.y + 23} className={styles.svgLabel} fill={TEXT}>
            {t(`tech.diagram.infra${node.key}` as TranslationKey)}
          </text>
          <text x={node.x + 12} y={node.y + 46} className={styles.svgSub} fill={META}>
            {t(`tech.diagram.infra${node.key}Sub` as TranslationKey)}
          </text>
          <text x={node.x + 12} y={node.y + 62} className={styles.svgSub} fill={META}>
            {t(`tech.diagram.infra${node.key}Detail` as TranslationKey)}
          </text>
        </g>
      ))}

      <text x="10" y="348" className={styles.svgSub} fill={META}>
        {t('tech.diagram.infraGap')}
      </text>
      <text x="10" y="370" className={styles.svgSub} fill={META}>
        {t('tech.diagram.infraNote')}
      </text>
      <text x="10" y="388" className={styles.svgSub} fill={META}>
        {t('tech.diagram.infraNoteOrigin')}
      </text>
    </svg>
  );
}

const REQUEST_STAGE_POINTS = [1, 2, 3] as const;

const REQUEST_STAGES = [
  { key: 'Middleware', x: 16, w: 156, layer: 'Edge', core: false },
  { key: 'Controller', x: 190, w: 156, layer: 'Controllers', core: false },
  { key: 'Handler', x: 364, w: 156, layer: 'Application', core: false },
  { key: 'Domain', x: 538, w: 156, layer: 'Domain', core: true },
  { key: 'Repository', x: 712, w: 152, layer: 'Infrastructure', core: false },
] as const;

const REQUEST_STAGE_H = 88;
const REQUEST_STAGE_W = VERTICAL_BOX_W - 2 * VERTICAL_LANE;
const REQUEST_LANE_X = VERTICAL_X + REQUEST_STAGE_W + VERTICAL_LANE;
const REQUEST_PORT_STAGES = new Set(['Handler', 'Domain', 'Repository']);

function RequestPathVertical() {
  const { t } = useTranslation();
  const stageTop = (index: number) => 34 + index * (REQUEST_STAGE_H + VERTICAL_GAP);
  const stageMiddle = (index: number) => stageTop(index) + REQUEST_STAGE_H / 2;
  const portsTop = stageTop(REQUEST_STAGES.length) + 4;
  const portsSub = t('tech.diagram.requestPortsSub', {
    ports: TECH_METRICS.ports,
    useCases: TECH_METRICS.useCases,
  });
  const portsTextW = VERTICAL_BOX_W - 2 * VERTICAL_INSET;
  const portsHeight = 26 + wrappedHeight(portsSub, portsTextW) + 10;
  const noteTop = portsTop + portsHeight + 26;
  const note = t('tech.diagram.requestPathNote');
  const firstPortStage = REQUEST_STAGES.findIndex((stage) => REQUEST_PORT_STAGES.has(stage.key));
  return (
    <VerticalSvg
      id="tech-requestpath-vertical"
      title={t('tech.diagram.requestPathTitle')}
      height={noteTop + wrappedHeight(note, VERTICAL_BOX_W)}
    >
      <defs>
        <ArrowMarker id="tech-arrow-request-vertical" fill={META} />
      </defs>
      <text x={VERTICAL_X} y="20" className={styles.svgSub} fill={META}>
        {t('tech.diagram.requestPathLabel')}
      </text>
      <g stroke={META} strokeWidth="1.3" fill="none" markerEnd="url(#tech-arrow-request-vertical)">
        {REQUEST_STAGES.slice(1).map((stage, stageIndex) => (
          <path
            key={stage.key}
            d={`M ${VERTICAL_X + REQUEST_STAGE_W / 2} ${stageTop(stageIndex) + REQUEST_STAGE_H + 1} L ${VERTICAL_X + REQUEST_STAGE_W / 2} ${stageTop(stageIndex + 1) - 4}`}
          />
        ))}
      </g>
      <g stroke={BORDER} strokeWidth="1.2" strokeDasharray="4 3" fill="none">
        {REQUEST_STAGES.map((stage, stageIndex) =>
          REQUEST_PORT_STAGES.has(stage.key) ? (
            <path
              key={stage.key}
              d={`M ${VERTICAL_X + REQUEST_STAGE_W} ${stageMiddle(stageIndex)} L ${REQUEST_LANE_X} ${stageMiddle(stageIndex)}`}
            />
          ) : null
        )}
        <path
          d={`M ${REQUEST_LANE_X} ${stageMiddle(firstPortStage)} L ${REQUEST_LANE_X} ${portsTop}`}
        />
      </g>
      {REQUEST_STAGES.map((stage, stageIndex) => {
        const top = stageTop(stageIndex);
        return (
          <g key={stage.key}>
            <rect
              x={VERTICAL_X}
              y={top}
              width={REQUEST_STAGE_W}
              height={REQUEST_STAGE_H}
              rx="10"
              fill={stage.core ? PRIMARY_SOFT : SURFACE}
              stroke={stage.core ? PRIMARY : BORDER}
            />
            <text
              x={VERTICAL_X + VERTICAL_INSET}
              y={top + 22}
              className={styles.svgSub}
              fill={PRIMARY}
            >
              {t(`tech.diagram.requestLayer${stage.layer}` as TranslationKey)}
            </text>
            <text
              x={VERTICAL_X + REQUEST_STAGE_W - VERTICAL_INSET}
              y={top + 22}
              textAnchor="end"
              className={styles.svgLabel}
              fill={TEXT}
            >
              {t(`tech.diagram.request${stage.key}` as TranslationKey)}
            </text>
            <line
              x1={VERTICAL_X + VERTICAL_INSET}
              y1={top + 32}
              x2={VERTICAL_X + REQUEST_STAGE_W - VERTICAL_INSET}
              y2={top + 32}
              stroke={BORDER}
            />
            {REQUEST_STAGE_POINTS.map((line) => (
              <text
                key={line}
                x={VERTICAL_X + VERTICAL_INSET}
                y={top + 50 + (line - 1) * VERTICAL_LINE}
                className={styles.svgSub}
                fill={META}
              >
                {t(`tech.diagram.request${stage.key}${line}` as TranslationKey)}
              </text>
            ))}
          </g>
        );
      })}
      <rect
        x={VERTICAL_X}
        y={portsTop}
        width={VERTICAL_BOX_W}
        height={portsHeight}
        rx="10"
        fill={SURFACE}
        stroke={BORDER}
        strokeDasharray="4 4"
      />
      <text
        x={VERTICAL_X + VERTICAL_INSET}
        y={portsTop + 22}
        className={styles.svgLabel}
        fill={TEXT}
      >
        {t('tech.diagram.requestPorts')}
      </text>
      <WrappedText
        x={VERTICAL_X + VERTICAL_INSET}
        y={portsTop + 38}
        text={portsSub}
        width={portsTextW}
        className={styles.svgSub}
        fill={META}
      />
      <WrappedText
        x={VERTICAL_X}
        y={noteTop}
        text={note}
        width={VERTICAL_BOX_W}
        className={styles.svgSub}
        fill={META}
      />
    </VerticalSvg>
  );
}

export function RequestPathDiagram() {
  return (
    <>
      <RequestPathWide />
      <RequestPathVertical />
    </>
  );
}

function RequestPathWide() {
  const { t } = useTranslation();

  return (
    <svg
      viewBox="0 0 880 268"
      role="img"
      aria-labelledby="tech-requestpath-title"
      className={styles.wideLayout}
    >
      <title id="tech-requestpath-title">{t('tech.diagram.requestPathTitle')}</title>
      <defs>
        <ArrowMarker id="tech-arrow-request" fill={META} />
      </defs>

      <text x="10" y="20" className={styles.svgSub} fill={META}>
        {t('tech.diagram.requestPathLabel')}
      </text>

      <g stroke={META} strokeWidth="1.3" fill="none" markerEnd="url(#tech-arrow-request)">
        {REQUEST_STAGES.slice(0, 4).map((stage) => (
          <path key={stage.key} d={`M ${stage.x + stage.w} 92 L ${stage.x + stage.w + 12} 92`} />
        ))}
      </g>

      {REQUEST_STAGES.map((stage) => (
        <g key={stage.key}>
          <rect
            x={stage.x}
            y="30"
            width={stage.w}
            height="120"
            rx="10"
            fill={stage.core ? PRIMARY_SOFT : SURFACE}
            stroke={stage.core ? PRIMARY : BORDER}
          />
          <text x={stage.x + 12} y="50" className={styles.svgSub} fill={PRIMARY}>
            {t(`tech.diagram.requestLayer${stage.layer}` as TranslationKey)}
          </text>
          <text x={stage.x + 12} y="72" className={styles.svgLabel} fill={TEXT}>
            {t(`tech.diagram.request${stage.key}` as TranslationKey)}
          </text>
          <line x1={stage.x + 12} y1="82" x2={stage.x + stage.w - 12} y2="82" stroke={BORDER} />
          {REQUEST_STAGE_POINTS.map((line) => (
            <text
              key={line}
              x={stage.x + 12}
              y={100 + (line - 1) * 15}
              className={styles.svgSub}
              fill={META}
            >
              {t(`tech.diagram.request${stage.key}${line}` as TranslationKey)}
            </text>
          ))}
        </g>
      ))}

      <rect
        x="364"
        y="182"
        width="500"
        height="46"
        rx="10"
        fill={SURFACE}
        stroke={BORDER}
        strokeDasharray="4 4"
      />
      <text x="380" y="203" className={styles.svgLabel} fill={TEXT}>
        {t('tech.diagram.requestPorts')}
      </text>
      <text x="380" y="219" className={styles.svgSub} fill={META}>
        {t('tech.diagram.requestPortsSub', {
          ports: TECH_METRICS.ports,
          useCases: TECH_METRICS.useCases,
        })}
      </text>

      <g stroke={BORDER} strokeWidth="1.2" strokeDasharray="4 3" fill="none">
        <path d="M 442 150 L 442 178" />
        <path d="M 616 150 L 616 178" />
        <path d="M 788 150 L 788 178" />
      </g>

      <text x="10" y="252" className={styles.svgSub} fill={META}>
        {t('tech.diagram.requestPathNote')}
      </text>
    </svg>
  );
}
