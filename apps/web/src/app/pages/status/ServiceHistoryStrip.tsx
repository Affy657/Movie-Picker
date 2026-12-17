import { useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import clsx from 'clsx';
import { useTranslation, type LocaleCode, type Translate } from '@/shared/i18n';
import {
  dayToneOf,
  formatDayLong,
  incidentsOfDay,
  parisTimeOf,
  type DayTone,
  type ServiceHistoryComponent,
  type ServiceHistoryDay,
  type ServiceHistoryIncident,
} from './serviceHistory';
import { UptimeLabel } from './UptimeLabel';
import { formatOutageDuration } from './formatOutageDuration';
import styles from './ServiceHistory.module.css';

export const DAY_TONE_CLASS: Record<DayTone, string | undefined> = {
  ok: styles.toneOk,
  short: styles.toneShort,
  long: styles.toneLong,
  none: styles.toneNone,
};

type DayDescription = {
  title: string;
  tone: DayTone;
  state: string;
  lines: string[];
};

type StripProps = Readonly<{
  component: ServiceHistoryComponent;
  days: readonly ServiceHistoryDay[];
  incidents: readonly ServiceHistoryIncident[];
  now: string;
}>;

function incidentLine(incident: ServiceHistoryIncident, t: Translate, locale: LocaleCode): string {
  const title = t(`serviceStatus.history.incidentTitle.${incident.component}`);
  const from = parisTimeOf(incident.startedAt, locale);
  if (incident.endedAt === null) {
    return t('serviceStatus.history.dayIncidentOngoing', { title, from });
  }
  return t('serviceStatus.history.dayIncident', {
    title,
    from,
    to: parisTimeOf(incident.endedAt, locale),
  });
}

function versionLine(versions: readonly string[], t: Translate): string[] {
  if (versions.length === 0) return [];
  const key = versions.length === 1 ? 'version' : 'versions';
  return [t(`serviceStatus.history.${key}`, { versions: versions.join(', ') })];
}

function describeDay(
  day: ServiceHistoryDay,
  { component, incidents, now }: Omit<StripProps, 'days'>,
  t: Translate,
  locale: LocaleCode
): DayDescription {
  const tone = dayToneOf(day[component]);
  const state =
    tone === 'short' || tone === 'long'
      ? t('serviceStatus.history.down', {
          duration: formatOutageDuration(day[component].downMinutes, t),
        })
      : t(`serviceStatus.history.tones.${tone}`);
  return {
    title: formatDayLong(day.date, locale),
    tone,
    state,
    lines: [
      ...incidentsOfDay(incidents, component, day.date, now).map((incident) =>
        incidentLine(incident, t, locale)
      ),
      ...versionLine(day.versions, t),
    ],
  };
}

function indexAt(event: PointerEvent<HTMLInputElement>, count: number): number | null {
  const box = event.currentTarget.getBoundingClientRect();
  if (box.width <= 0) return null;
  const index = Math.floor(((event.clientX - box.left) / box.width) * count);
  return Math.min(count - 1, Math.max(0, index));
}

export default function ServiceHistoryStrip({ component, days, incidents, now }: StripProps) {
  const { t, locale } = useTranslation();
  const lastIndex = days.length - 1;
  const [value, setValue] = useState(lastIndex);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const pressed = useRef(false);
  const describe = (index: number) => {
    const day = days[index];
    return day ? describeDay(day, { component, incidents, now }, t, locale) : null;
  };
  const valueDay = describe(Math.min(value, lastIndex));
  const active = activeIndex === null ? null : describe(activeIndex);
  const dayPosition = {
    '--day-position': `${(((activeIndex ?? 0) + 0.5) / days.length) * 100}%`,
  } as CSSProperties;

  const pointTo = (event: PointerEvent<HTMLInputElement>) => {
    const index = indexAt(event, days.length);
    if (index === null) return;
    setActiveIndex(index);
    setValue(index);
  };

  return (
    <div className={styles.strip}>
      <div className={styles.track}>
        <div className={styles.bars} aria-hidden>
          {days.map((day, index) => (
            <span
              key={day.date}
              className={clsx(
                styles.bar,
                DAY_TONE_CLASS[dayToneOf(day[component])],
                index === activeIndex && styles.barActive
              )}
            />
          ))}
        </div>
        <input
          type="range"
          className={styles.scrubber}
          min={0}
          max={lastIndex}
          step={1}
          value={Math.min(value, lastIndex)}
          aria-label={t(`serviceStatus.history.stripLabel.${component}`)}
          aria-valuetext={
            valueDay ? [valueDay.title, valueDay.state, ...valueDay.lines].join(', ') : undefined
          }
          onChange={(event) => {
            if (pressed.current) return;
            const index = Number(event.currentTarget.value);
            setValue(index);
            setActiveIndex(index);
          }}
          onPointerDown={(event) => {
            pressed.current = true;
            pointTo(event);
          }}
          onPointerMove={(event) => {
            if (event.pointerType === 'mouse' || pressed.current) pointTo(event);
          }}
          onPointerUp={() => {
            pressed.current = false;
          }}
          onPointerCancel={() => {
            pressed.current = false;
            setActiveIndex(null);
          }}
          onPointerLeave={(event) => {
            if (event.pointerType !== 'mouse') return;
            pressed.current = false;
            setActiveIndex(null);
          }}
          onFocus={() => setActiveIndex((current) => current ?? Math.min(value, lastIndex))}
          onBlur={() => {
            pressed.current = false;
            setActiveIndex(null);
          }}
        />
        {active ? (
          <div className={styles.dayDetail} style={dayPosition} aria-hidden>
            <strong className={styles.dayTitle}>{active.title}</strong>
            <span className={styles.dayState}>
              <span className={clsx(styles.daySwatch, DAY_TONE_CLASS[active.tone])} />
              {active.state}
            </span>
            {active.lines.map((line) => (
              <span key={line} className={styles.dayLine}>
                {line}
              </span>
            ))}
          </div>
        ) : null}
      </div>
      <p className={styles.axis}>
        <span>{t('serviceStatus.history.ninetyDaysAgo')}</span>
        <UptimeLabel days={days} component={component} />
        <span>{t('serviceStatus.history.today')}</span>
      </p>
    </div>
  );
}
