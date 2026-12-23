import clsx from 'clsx';
import { ChevronDown, ChevronLeft, ChevronRight, ChevronUp } from 'lucide-react';
import { Fragment, type ReactNode } from 'react';
import { useTranslation } from '@/shared/i18n';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { TECH_METRICS } from './generated/techMetrics';
import { useTechFormat } from './techFormat';
import styles from './techDiagrams.module.css';

type Tone = 'key' | 'success' | 'danger' | 'warning' | 'human';

const TONE_CLASS: Record<Tone, string | undefined> = {
  key: styles.key,
  success: styles.success,
  danger: styles.danger,
  warning: styles.warning,
  human: styles.human,
};

type FlowStep = {
  label: string;
  detail?: string;
  tone?: Tone;
  backward?: boolean;
};

export const ACCOUNT_DELETION_COLLECTIONS = [
  'users',
  'events',
  'participants',
  'user_notifications',
  'push_subscriptions',
  'follows',
  'watchlist',
  'movie_lists',
  'friend_groups',
  'watched_titles',
  'saved_lists',
  'password_reset_tokens',
  'email_verification_tokens',
  'avatar_photos',
  'banner_photos',
  'known_devices',
  'assistant_connections',
  'assistant_authorization_requests',
  'photo_reports',
  'year_review_snapshots',
  'letterboxd_imports',
] as const;

function Node({ label, detail, tone }: Readonly<Omit<FlowStep, 'backward'>>) {
  return (
    <span className={clsx(styles.node, tone && TONE_CLASS[tone])}>
      <span className={styles.nodeLabel}>{label}</span>
      {detail ? <span className={styles.nodeDetail}>{detail}</span> : null}
    </span>
  );
}

function StepArrow({ backward }: Readonly<{ backward?: boolean }>) {
  const Icon = backward ? ChevronLeft : ChevronRight;
  return <Icon aria-hidden="true" size={ICON_SIZE.lg} className={styles.stepArrow} />;
}

function Flow({
  label,
  steps,
  className,
}: Readonly<{ label?: string; steps: readonly FlowStep[]; className?: string }>) {
  return (
    <ol className={clsx(styles.flow, className)} aria-label={label}>
      {steps.map(({ backward, ...step }, index) => (
        <li key={step.label} className={styles.step}>
          {index > 0 ? <StepArrow backward={backward} /> : null}
          <Node {...step} />
        </li>
      ))}
    </ol>
  );
}

function Diagram({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  return (
    <figure className={styles.figure} aria-label={label}>
      {children}
    </figure>
  );
}

function Connector({
  className,
  direction,
  label,
}: Readonly<{ className: string | undefined; direction: 'up' | 'down'; label?: string }>) {
  const Icon = direction === 'up' ? ChevronUp : ChevronDown;
  return (
    <span className={clsx(styles.connector, className)}>
      <Icon aria-hidden="true" size={ICON_SIZE.lg} className={styles.connectorArrow} />
      {label ? <span className={styles.connectorLabel}>{label}</span> : null}
    </span>
  );
}

export function ArchitectureDiagram() {
  const { t } = useTranslation();
  const format = useTechFormat();
  const versions = { react: TECH_METRICS.reactMajor, dotnet: TECH_METRICS.dotnetMajor };

  return (
    <div
      className={styles.architecture}
      role="img"
      aria-label={t('tech.architecture.diagramLabel')}
    >
      <span className={styles.areaHosting}>
        <Node
          label={t('tech.architecture.hosting')}
          detail={t('tech.architecture.hostingDetail')}
        />
      </span>
      <Connector
        className={styles.areaAssets}
        direction="up"
        label={t('tech.architecture.assets')}
      />
      <span className={styles.areaBrowser}>
        <Node
          label={t('tech.architecture.browser')}
          detail={t('tech.architecture.browserDetail', versions)}
        />
      </span>
      <span className={styles.areaScheduler}>
        <Node
          label={t('tech.architecture.scheduler')}
          detail={t('tech.architecture.schedulerDetail')}
        />
      </span>
      <Connector
        className={styles.areaToApi}
        direction="down"
        label={t('tech.architecture.apiCalls')}
      />
      <Connector className={styles.areaOidc} direction="down" label={t('tech.architecture.oidc')} />
      <span className={styles.areaApi}>
        <span className={clsx(styles.node, styles.key)}>
          <span className={styles.nodeLabel}>{t('tech.architecture.api', versions)}</span>
          <span className={styles.nodeDetail}>
            {t('tech.architecture.apiDetail')}
            {', '}
            {t('tech.architecture.apiRoutes', { count: format.number(TECH_METRICS.endpoints) })}
          </span>
        </span>
      </span>
      <Connector className={styles.areaToDatabase} direction="down" />
      <Connector className={styles.areaToServices} direction="down" />
      <span className={styles.areaDatabase}>
        <Node
          label={t('tech.architecture.database')}
          detail={`${t('tech.architecture.databaseDetail')}, ${t(
            'tech.architecture.databaseCollections',
            { count: TECH_METRICS.mongoCollections }
          )}`}
        />
      </span>
      <span className={styles.areaServices}>
        <Node
          label={t('tech.architecture.services')}
          detail={t('tech.architecture.servicesDetail')}
        />
      </span>
    </div>
  );
}

export function ConcurrencyDiagram() {
  const { t } = useTranslation();
  const rows = [
    {
      label: t('tech.points.concurrency.transactionA'),
      steps: [
        { label: t('tech.points.concurrency.join') },
        { label: t('tech.points.concurrency.lock') },
        { label: t('tech.points.concurrency.countFirst') },
        { label: t('tech.points.concurrency.commit'), tone: 'success' },
      ],
    },
    {
      label: t('tech.points.concurrency.transactionB'),
      steps: [
        { label: t('tech.points.concurrency.join') },
        {
          label: t('tech.points.concurrency.lock'),
          detail: t('tech.points.concurrency.conflict'),
          tone: 'warning',
        },
        { label: t('tech.points.concurrency.countSecond') },
        { label: t('tech.points.concurrency.full'), tone: 'danger' },
      ],
    },
  ] as const;

  return (
    <Diagram label={t('tech.points.concurrency.diagramLabel')}>
      <div className={styles.rows}>
        {rows.map((row) => (
          <div key={row.label} className={styles.row}>
            <p className={styles.rowLabel} aria-hidden="true">
              {row.label}
            </p>
            <Flow label={row.label} steps={row.steps} />
          </div>
        ))}
      </div>
    </Diagram>
  );
}

export function HexagonalDiagram() {
  const { t } = useTranslation();
  const layer = (
    key: 'pipeline' | 'controllers' | 'application' | 'domain' | 'infrastructure',
    tone?: Tone,
    backward?: boolean
  ): FlowStep => ({
    label: t(`tech.points.hexagonal.${key}`),
    detail: t(`tech.points.hexagonal.${key}Detail`),
    tone,
    backward,
  });

  return (
    <Diagram label={t('tech.points.hexagonal.diagramLabel')}>
      <Flow
        steps={[
          layer('pipeline'),
          layer('controllers'),
          layer('application'),
          layer('domain', 'key'),
          layer('infrastructure', undefined, true),
        ]}
      />
    </Diagram>
  );
}

export function ContractDiagram() {
  const { t } = useTranslation();
  const stage = (key: 'dto' | 'spec' | 'types' | 'compiler', tone?: Tone): FlowStep => ({
    label: t(`tech.points.contract.${key}`),
    detail: t(`tech.points.contract.${key}Detail`),
    tone,
  });

  return (
    <Diagram label={t('tech.points.contract.diagramLabel')}>
      <Flow steps={[stage('dto'), stage('spec'), stage('types'), stage('compiler', 'key')]} />
    </Diagram>
  );
}

function breakableName(name: string): ReactNode {
  return name.split('_').map((part, index) => (
    <Fragment key={part}>
      {index > 0 ? (
        <>
          _<wbr />
        </>
      ) : null}
      {part}
    </Fragment>
  ));
}

export function DeletionDiagram() {
  const { t } = useTranslation();
  const count = ACCOUNT_DELETION_COLLECTIONS.length;

  return (
    <Diagram label={t('tech.points.deletion.diagramLabel')}>
      <div className={styles.deletion}>
        <Node label={t('tech.points.deletion.request')} />
        <StepArrow />
        <div className={styles.transaction}>
          <p className={styles.transactionLabel}>{t('tech.points.deletion.transaction')}</p>
          <ul
            className={styles.collections}
            aria-label={t('tech.points.deletion.collectionsLabel')}
          >
            {ACCOUNT_DELETION_COLLECTIONS.map((collection) => (
              <li key={collection} className={styles.collection}>
                {breakableName(collection)}
              </li>
            ))}
          </ul>
        </div>
        <StepArrow />
        <div className={styles.outcomes}>
          <Node
            label={t('tech.points.deletion.commit')}
            detail={t('tech.points.deletion.commitDetail', { count })}
            tone="success"
          />
          <Node
            label={t('tech.points.deletion.rollback')}
            detail={t('tech.points.deletion.rollbackDetail')}
            tone="danger"
          />
        </div>
      </div>
    </Diagram>
  );
}

export function DeliveryDiagram() {
  const { t } = useTranslation();
  const jobs = { jobs: TECH_METRICS.ciJobs };

  return (
    <Diagram label={t('tech.points.delivery.diagramLabel')}>
      <Flow
        steps={[
          { label: t('tech.points.delivery.push') },
          { label: t('tech.points.delivery.ci'), detail: t('tech.points.delivery.ciDetail', jobs) },
          {
            label: t('tech.points.delivery.staging'),
            detail: t('tech.points.delivery.stagingDetail'),
          },
          {
            label: t('tech.points.delivery.production'),
            detail: t('tech.points.delivery.productionDetail'),
            tone: 'key',
          },
          {
            label: t('tech.points.delivery.probes'),
            detail: t('tech.points.delivery.probesDetail'),
          },
        ]}
      />
    </Diagram>
  );
}

export function AgentsDiagram() {
  const { t } = useTranslation();
  const human = t('tech.points.agents.human');
  const agent = t('tech.points.agents.agent');
  const step = (
    key: 'framing' | 'mockup' | 'code' | 'review' | 'validation' | 'release',
    byHuman: boolean
  ): FlowStep => ({
    label: t(`tech.points.agents.${key}`),
    detail: byHuman ? human : agent,
    tone: byHuman ? 'human' : undefined,
  });

  return (
    <Diagram label={t('tech.points.agents.diagramLabel')}>
      <Flow
        steps={[
          step('framing', true),
          step('mockup', true),
          step('code', false),
          step('review', false),
          step('validation', true),
          step('release', false),
        ]}
      />
    </Diagram>
  );
}
