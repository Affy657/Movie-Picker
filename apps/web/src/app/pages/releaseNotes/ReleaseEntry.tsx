import { useState } from 'react';
import clsx from 'clsx';
import Button from '@/shared/components/Button';
import Card from '@/shared/components/Card';
import Chip, { type ChipTone } from '@/shared/components/Chip';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import { useTranslation, type TranslationKey } from '@/shared/i18n';
import type { ChangelogSectionKind, InlinePart } from './parseChangelog';
import {
  CHANGE_GROUPS,
  type ChangeGroup,
  type TimelineEntry,
  type TimelineLine,
} from './releaseTimelineModel';
import styles from './ReleaseTimeline.module.css';

export const PREVIEW_LINES = 3;

const KIND_TONE: Readonly<Record<ChangelogSectionKind, ChipTone>> = {
  added: 'primary',
  changed: 'default',
  deprecated: 'muted',
  removed: 'muted',
  fixed: 'success',
  security: 'warning',
};

const GROUP_TONE: Readonly<Record<ChangeGroup, ChipTone>> = {
  added: 'primary',
  changed: 'default',
  fixed: 'success',
  security: 'warning',
};

export function releaseAnchor(version: string) {
  return `version-${version.replaceAll('.', '-')}`;
}

function Inline({ parts }: Readonly<{ parts: readonly InlinePart[] }>) {
  return (
    <>
      {parts.map((part, index) => {
        const key = `${index}-${part.text.slice(0, 12)}`;
        const text = part.code ? <code key={key}>{part.text}</code> : part.text;
        return part.strong ? <strong key={key}>{text}</strong> : <span key={key}>{text}</span>;
      })}
    </>
  );
}

function LineList({ lines }: Readonly<{ lines: readonly TimelineLine[] }>) {
  const { t } = useTranslation();
  return (
    <ul className={styles.lines}>
      {lines.map((line, index) => (
        <li key={`${index}-${line.parts[0]?.text.slice(0, 16) ?? ''}`} className={styles.line}>
          <Chip size="sm" tone={KIND_TONE[line.kind]} className={styles.lineKind}>
            {t(`releaseNotes.kinds.${line.kind}` as TranslationKey)}
          </Chip>
          <span>
            <Inline parts={line.parts} />
          </span>
        </li>
      ))}
    </ul>
  );
}

export type EntryProps = {
  entry: TimelineEntry;
  dayLabel: string;
  showDay: boolean;
  isNew: boolean;
  targeted: boolean;
};

function DayCell({ entry, dayLabel, showDay }: Readonly<EntryProps>) {
  return (
    <span className={styles.day}>
      {showDay ? <time dateTime={entry.release.date}>{dayLabel}</time> : null}
    </span>
  );
}

function EntryMeta({ entry, dayLabel, isNew }: Readonly<EntryProps>) {
  const { t } = useTranslation();
  return (
    <span className={styles.meta}>
      <span className={styles.version}>{entry.release.version}</span>
      <time className={styles.metaDate} dateTime={entry.release.date}>
        {dayLabel}
      </time>
      {isNew ? (
        <Chip size="sm" tone="primary" dot>
          {t('releaseNotes.new')}
        </Chip>
      ) : null}
    </span>
  );
}

function CountChips({ counts }: Readonly<{ counts: TimelineEntry['counts'] }>) {
  const { t } = useTranslation();
  return (
    <>
      {CHANGE_GROUPS.map((group) => {
        const count = counts[group];
        if (!count) return null;
        return (
          <Chip key={group} size="sm" tone={GROUP_TONE[group]}>
            {pluralizeCount(
              count,
              `releaseNotes.counts.${group}One` as TranslationKey,
              `releaseNotes.counts.${group}` as TranslationKey,
              t
            )}
          </Chip>
        );
      })}
    </>
  );
}

function FeaturedEntry(props: Readonly<EntryProps>) {
  const { t } = useTranslation();
  const { entry, targeted } = props;
  const [expanded, setExpanded] = useState(false);
  const others = entry.lines.filter((line) => line !== entry.headline);
  const hidden = others.length - PREVIEW_LINES;
  const shown = expanded ? others : others.slice(0, PREVIEW_LINES);
  return (
    <div
      id={releaseAnchor(entry.release.version)}
      className={clsx(styles.entry, styles.featured, targeted && styles.targeted)}
    >
      <DayCell {...props} />
      <span className={styles.rail}>
        <span className={styles.node} />
      </span>
      <Card as="article" padding="md" radius="lg" className={styles.card}>
        <EntryMeta {...props} />
        {entry.release.summary.map((paragraph, index) => (
          <p key={`${index}-${paragraph.slice(0, 16)}`} className={styles.summary}>
            {paragraph}
          </p>
        ))}
        <h3 className={styles.headline}>
          <Inline parts={entry.headline.title} />
        </h3>
        {entry.headline.text.length > 0 ? (
          <p className={styles.lead}>
            <Inline parts={entry.headline.text} />
          </p>
        ) : null}
        {shown.length > 0 ? <LineList lines={shown} /> : null}
        {hidden > 0 ? (
          <Button
            variant="ghost"
            size="sm"
            className={styles.more}
            onClick={() => setExpanded((open) => !open)}
          >
            {expanded
              ? t('releaseNotes.showLess')
              : pluralizeCount(hidden, 'releaseNotes.showMoreOne', 'releaseNotes.showMore', t)}
          </Button>
        ) : null}
      </Card>
    </div>
  );
}

function FoldedEntry(props: Readonly<EntryProps>) {
  const { entry, targeted } = props;
  return (
    <div
      id={releaseAnchor(entry.release.version)}
      className={clsx(styles.entry, targeted && styles.targeted)}
    >
      <DayCell {...props} />
      <span className={styles.rail}>
        <span className={styles.node} />
      </span>
      <details className={styles.folded} open={targeted}>
        <summary className={styles.foldedSummary}>
          <span className={styles.foldedTitle}>
            <Inline parts={entry.headline.title} />
          </span>
          <span className={styles.foldedMeta}>
            <EntryMeta {...props} />
            {entry.lines.length > 1 ? <CountChips counts={entry.counts} /> : null}
          </span>
        </summary>
        <LineList lines={entry.lines} />
      </details>
    </div>
  );
}

export default function ReleaseEntry(props: Readonly<EntryProps>) {
  return props.entry.featured ? <FeaturedEntry {...props} /> : <FoldedEntry {...props} />;
}
