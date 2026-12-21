import { useId } from 'react';
import { useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { useTranslation } from '@/shared/i18n';
import { formatUptime } from './serviceHistory';
import {
  BUDGET_CHART_HEIGHT,
  BUDGET_CHART_WIDTH,
  SERVICE_OBJECTIVES_QUERY_KEY,
  budgetChartOf,
  budgetToneOf,
  fetchServiceObjectives,
  formatBudget,
  formatGoal,
  type BudgetTone,
  type ServiceObjective,
} from './serviceObjectives';
import styles from './ServiceHistory.module.css';

const SERVICE_OBJECTIVES_REFRESH_MS = 5 * 60_000;

const BUDGET_TONE_CLASS: Record<BudgetTone, string | undefined> = {
  healthy: styles.budgetHealthy,
  low: styles.budgetLow,
  exhausted: styles.budgetExhausted,
};

function BudgetChart({ objective }: Readonly<{ objective: ServiceObjective }>) {
  const chart = budgetChartOf(objective.budgetRemainingByDay);
  return (
    <svg
      className={clsx(
        styles.budgetChart,
        BUDGET_TONE_CLASS[budgetToneOf(objective.budgetRemaining)]
      )}
      viewBox={`0 0 ${BUDGET_CHART_WIDTH} ${BUDGET_CHART_HEIGHT}`}
      preserveAspectRatio="none"
      aria-hidden
      focusable="false"
    >
      <line
        className={styles.budgetBaseline}
        x1={0}
        x2={BUDGET_CHART_WIDTH}
        y1={BUDGET_CHART_HEIGHT}
        y2={BUDGET_CHART_HEIGHT}
      />
      {chart ? (
        <>
          <path className={styles.budgetArea} d={chart.area} />
          <path className={styles.budgetLine} d={chart.line} />
        </>
      ) : null}
    </svg>
  );
}

function ObjectiveItem({ objective }: Readonly<{ objective: ServiceObjective }>) {
  const { t, locale } = useTranslation();
  const exhausted = budgetToneOf(objective.budgetRemaining) === 'exhausted';
  return (
    <li className={styles.objective}>
      <div className={styles.objectiveHead}>
        <span className={styles.objectiveText}>
          <strong className={styles.objectiveName}>
            {t(`serviceStatus.objectives.${objective.kind}.name`)}
          </strong>
          <span className={styles.objectiveDetail}>
            {t(`serviceStatus.objectives.${objective.kind}.goal`, {
              goal: formatGoal(objective.goal, locale),
              threshold: objective.thresholdMs ?? 0,
            })}
          </span>
        </span>
        <span className={styles.objectiveBudget}>
          <strong className={styles.budgetValue}>
            {exhausted
              ? t('serviceStatus.objectives.exhausted')
              : t('serviceStatus.objectives.remaining', {
                  percent: formatBudget(objective.budgetRemaining, locale),
                })}
          </strong>
          <span className={styles.objectiveDetail}>
            {t('serviceStatus.objectives.measured', {
              percent: formatUptime(objective.measured, locale),
            })}
          </span>
        </span>
      </div>
      <BudgetChart objective={objective} />
      <p className={styles.axis} aria-hidden>
        <span>{t('serviceStatus.objectives.windowStart')}</span>
        <span>{t('serviceStatus.objectives.budgetAxis')}</span>
        <span>{t('serviceStatus.history.today')}</span>
      </p>
    </li>
  );
}

export default function ServiceObjectivesSection() {
  const { t } = useTranslation();
  const titleId = useId();
  const query = useQuery({
    queryKey: SERVICE_OBJECTIVES_QUERY_KEY,
    queryFn: ({ signal }) => fetchServiceObjectives({ signal }),
    refetchInterval: SERVICE_OBJECTIVES_REFRESH_MS,
  });
  const objectives = query.data?.objectives ?? [];
  if (objectives.length === 0) return null;
  return (
    <section className={styles.section} aria-labelledby={titleId}>
      <h2 id={titleId} className={styles.sectionTitle}>
        {t('serviceStatus.objectives.title')}
      </h2>
      <ul className={styles.objectives}>
        {objectives.map((objective) => (
          <ObjectiveItem key={objective.kind} objective={objective} />
        ))}
      </ul>
    </section>
  );
}
