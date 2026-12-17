import { useId, type CSSProperties } from 'react';
import clsx from 'clsx';
import { useTranslation } from '@/shared/i18n';
import {
  LATENCY_GRID_MS,
  formatIncidentDay,
  latencyScaleOf,
  parisTimeOf,
  type DayTone,
  type ServiceHistoryDay,
  type ServiceHistoryIncident,
} from './serviceHistory';
import { DAY_TONE_CLASS } from './ServiceHistoryStrip';
import { formatOutageDuration } from './formatOutageDuration';
import styles from './ServiceHistory.module.css';

const LEGEND_TONES: readonly DayTone[] = ['ok', 'short', 'long', 'none'];

export function ServiceHistoryLegend() {
  const { t } = useTranslation();
  return (
    <ul className={styles.legend} aria-label={t('serviceStatus.history.legendLabel')}>
      {LEGEND_TONES.map((tone) => (
        <li key={tone} className={styles.legendItem}>
          <span className={clsx(styles.legendSwatch, DAY_TONE_CLASS[tone])} aria-hidden />
          {t(`serviceStatus.history.tones.${tone}`)}
        </li>
      ))}
    </ul>
  );
}

function percentOf(value: number, scale: number): string {
  return `${(value / scale) * 100}%`;
}

export function ServiceLatencyChart({ days }: Readonly<{ days: readonly ServiceHistoryDay[] }>) {
  const { t } = useTranslation();
  const titleId = useId();
  const medians = days.flatMap((day) =>
    day.medianLatencyMs === null ? [] : [day.medianLatencyMs]
  );
  if (medians.length === 0) return null;
  const scale = latencyScaleOf(days);
  const today = days.at(-1)?.medianLatencyMs ?? null;
  const chartStyle = { '--grid-position': percentOf(LATENCY_GRID_MS, scale) } as CSSProperties;

  return (
    <section className={styles.section} aria-labelledby={titleId}>
      <div className={styles.sectionHead}>
        <h2 id={titleId} className={styles.sectionTitle}>
          {t('serviceStatus.history.latencyTitle')}
        </h2>
        {today === null ? null : (
          <p className={styles.latencyToday}>
            <strong className={styles.latencyValue}>
              {t('serviceStatus.history.latencyValue', { value: today })}
            </strong>{' '}
            {t('serviceStatus.history.latencyToday')}
          </p>
        )}
      </div>
      <p className="visually-hidden">
        {t('serviceStatus.history.latencySummary', {
          min: Math.min(...medians),
          max: Math.max(...medians),
        })}
      </p>
      <div className={styles.latencyChart} style={chartStyle} aria-hidden>
        <span className={styles.latencyGrid}>
          <span className={styles.latencyGridLabel}>
            {t('serviceStatus.history.latencyValue', { value: LATENCY_GRID_MS })}
          </span>
        </span>
        {days.map((day) => (
          <span
            key={day.date}
            className={styles.latencyBar}
            style={{ '--bar-height': percentOf(day.medianLatencyMs ?? 0, scale) } as CSSProperties}
          />
        ))}
      </div>
      <p className={styles.axis} aria-hidden>
        <span>{t('serviceStatus.history.ninetyDaysAgo')}</span>
        <span>{t('serviceStatus.history.latencyMedian')}</span>
        <span>{t('serviceStatus.history.today')}</span>
      </p>
    </section>
  );
}

function IncidentDetail({ incident }: Readonly<{ incident: ServiceHistoryIncident }>) {
  const { t, locale } = useTranslation();
  const from = parisTimeOf(incident.startedAt, locale);
  if (incident.endedAt === null) return <>{t('serviceStatus.history.incidentOngoing', { from })}</>;
  const range = {
    from,
    to: parisTimeOf(incident.endedAt, locale),
    duration: formatOutageDuration(incident.durationMinutes, t),
  };
  if (incident.version === null) return <>{t('serviceStatus.history.incidentRange', range)}</>;
  return (
    <>{t('serviceStatus.history.incidentRangeVersion', { ...range, version: incident.version })}</>
  );
}

export function ServiceIncidentList({
  incidents,
}: Readonly<{ incidents: readonly ServiceHistoryIncident[] }>) {
  const { t, locale } = useTranslation();
  const titleId = useId();
  return (
    <section className={styles.section} aria-labelledby={titleId}>
      <h2 id={titleId} className={styles.sectionTitle}>
        {t('serviceStatus.history.incidentsTitle')}
      </h2>
      {incidents.length === 0 ? (
        <p className={styles.noIncident}>{t('serviceStatus.history.noIncident')}</p>
      ) : (
        <ul className={styles.incidents}>
          {incidents.map((incident) => (
            <li key={`${incident.component}-${incident.startedAt}`} className={styles.incident}>
              <span className={styles.incidentDay}>
                {formatIncidentDay(incident.startedAt, locale)}
              </span>
              <span className={styles.incidentText}>
                <strong className={styles.incidentTitle}>
                  {t(`serviceStatus.history.incidentTitle.${incident.component}`)}
                </strong>
                <span className={styles.incidentDetail}>
                  <IncidentDetail incident={incident} />
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
