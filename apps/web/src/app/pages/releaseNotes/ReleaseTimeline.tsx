import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { History } from 'lucide-react';
import Button from '@/shared/components/Button';
import Chip from '@/shared/components/Chip';
import EmptyState from '@/shared/components/EmptyState';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import { useTranslation } from '@/shared/i18n';
import type { ChangelogRelease } from './parseChangelog';
import {
  CHANGE_GROUPS,
  buildTimeline,
  countReleasesByGroup,
  isNewerVersion,
  type ChangeGroup,
  type ReleaseFilter,
  type TimelineMonth,
} from './releaseTimeline';
import ReleaseEntry, { releaseAnchor } from './ReleaseEntry';
import styles from './ReleaseTimeline.module.css';

const DATE_LOCALE = { fr: 'fr-FR', en: 'en-GB' } as const;

const FILTERS: readonly ReleaseFilter[] = ['all', ...CHANGE_GROUPS];

function monthAnchor(key: string) {
  return `month-${key}`;
}

function capitalised(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function useDateLabels() {
  const { locale } = useTranslation();
  return useMemo(() => {
    const month = new Intl.DateTimeFormat(DATE_LOCALE[locale], {
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC',
    });
    const day = new Intl.DateTimeFormat(DATE_LOCALE[locale], {
      day: 'numeric',
      month: 'short',
      timeZone: 'UTC',
    });
    return {
      month: (key: string) => capitalised(month.format(new Date(`${key}-15T12:00:00Z`))),
      day: (date: string) => day.format(new Date(`${date}T12:00:00Z`)),
    };
  }, [locale]);
}

function useActiveMonth(months: readonly TimelineMonth[]) {
  const [active, setActive] = useState<string | null>(null);
  const visible = useRef(new Set<string>());
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return undefined;
    const anchors = months.map((month) => monthAnchor(month.key));
    const seen = visible.current;
    seen.clear();
    const observer = new IntersectionObserver(
      (records) => {
        for (const record of records) {
          if (record.isIntersecting) seen.add(record.target.id);
          else seen.delete(record.target.id);
        }
        const first = anchors.find((anchor) => seen.has(anchor));
        if (first) setActive(first);
      },
      { rootMargin: '0px 0px -70% 0px' }
    );
    for (const anchor of anchors) {
      const section = document.getElementById(anchor);
      if (section) observer.observe(section);
    }
    return () => observer.disconnect();
  }, [months]);
  const first = months[0];
  const fallback = first ? monthAnchor(first.key) : null;
  const known = months.some((month) => monthAnchor(month.key) === active);
  return known ? active : fallback;
}

function MonthIndex({ months }: Readonly<{ months: readonly TimelineMonth[] }>) {
  const { t } = useTranslation();
  const labels = useDateLabels();
  const titleId = useId();
  const active = useActiveMonth(months);
  if (months.length === 0) return <div />;
  return (
    <nav className={styles.index} aria-labelledby={titleId}>
      <p id={titleId} className={styles.indexTitle}>
        {t('releaseNotes.monthIndex')}
      </p>
      <ul className={styles.indexList}>
        {months.map((month) => {
          const anchor = monthAnchor(month.key);
          return (
            <li key={month.key}>
              <a
                href={`#${anchor}`}
                className={styles.indexLink}
                aria-current={anchor === active ? 'location' : undefined}
              >
                {labels.month(month.key)}
                <span className={styles.indexCount}>{month.entries.length}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

function ReleaseFilters({
  filter,
  counts,
  onChange,
}: Readonly<{
  filter: ReleaseFilter;
  counts: Record<ChangeGroup, number>;
  onChange: (filter: ReleaseFilter) => void;
}>) {
  const { t } = useTranslation();
  return (
    <div className={styles.filters}>
      {FILTERS.map((option) => (
        <Chip key={option} onClick={() => onChange(option)} selected={filter === option}>
          {t(`releaseNotes.filters.${option}`)}
          {option === 'all' ? null : (
            <>
              {' '}
              <span className={styles.filterCount}>{counts[option]}</span>
            </>
          )}
        </Chip>
      ))}
    </div>
  );
}

function MonthSection({
  month,
  seenVersion,
  targeted,
}: Readonly<{ month: TimelineMonth; seenVersion: string | null; targeted: string }>) {
  const { t } = useTranslation();
  const labels = useDateLabels();
  const anchor = monthAnchor(month.key);
  return (
    <section id={anchor} className={styles.month} aria-labelledby={`${anchor}-title`}>
      <header className={styles.monthHeader}>
        <h2 id={`${anchor}-title`} className={styles.monthTitle}>
          {labels.month(month.key)}
        </h2>
        <span className={styles.monthCount}>
          {pluralizeCount(
            month.entries.length,
            'releaseNotes.monthVersionsOne',
            'releaseNotes.monthVersions',
            t
          )}
        </span>
      </header>
      <div className={styles.thread}>
        {month.entries.map((entry, index) => (
          <ReleaseEntry
            key={entry.release.version}
            entry={entry}
            dayLabel={labels.day(entry.release.date)}
            showDay={month.entries[index - 1]?.release.date !== entry.release.date}
            isNew={isNewerVersion(entry.release.version, seenVersion)}
            targeted={targeted === releaseAnchor(entry.release.version)}
          />
        ))}
      </div>
    </section>
  );
}

type ReleaseTimelineProps = {
  releases: readonly ChangelogRelease[];
  seenVersion: string | null;
  targeted: string;
  header: ReactNode;
};

export default function ReleaseTimeline({
  releases,
  seenVersion,
  targeted,
  header,
}: Readonly<ReleaseTimelineProps>) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<ReleaseFilter>('all');
  const months = useMemo(() => buildTimeline(releases, filter), [releases, filter]);
  const counts = useMemo(() => countReleasesByGroup(releases), [releases]);

  useEffect(() => {
    if (targeted) document.getElementById(targeted)?.scrollIntoView?.({ block: 'start' });
  }, [targeted]);

  return (
    <div className={styles.layout}>
      <MonthIndex months={months} />
      <div className={styles.column}>
        {header}
        <ReleaseFilters filter={filter} counts={counts} onChange={setFilter} />
        {months.length === 0 ? (
          <EmptyState
            className={styles.empty}
            icon={<History aria-hidden="true" />}
            title={t('releaseNotes.empty.title')}
            message={t('releaseNotes.empty.body')}
            actions={
              <Button variant="secondary" onClick={() => setFilter('all')}>
                {t('releaseNotes.empty.action')}
              </Button>
            }
          />
        ) : (
          months.map((month) => (
            <MonthSection
              key={month.key}
              month={month}
              seenVersion={seenVersion}
              targeted={targeted}
            />
          ))
        )}
      </div>
    </div>
  );
}
