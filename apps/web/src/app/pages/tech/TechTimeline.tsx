import clsx from 'clsx';
import { Fragment } from 'react';
import { useTranslation, type TranslationKey } from '@/shared/i18n';
import { TechHint } from './TechBlocks';
import shared from './techShared.module.css';
import styles from './techPage.module.css';
import Chip from '@/shared/components/Chip';
import { ROADMAP_NEXT } from './generated/roadmapNext';

type MilestoneState = 'shipped' | 'current' | 'planned';

const MILESTONES: readonly { key: string; items: number; state: MilestoneState }[] = [
  { key: 'mvp', items: 5, state: 'shipped' },
  { key: 'dotnet', items: 4, state: 'shipped' },
  { key: 'v1', items: 7, state: 'shipped' },
  { key: 'v11', items: 6, state: 'shipped' },
  { key: 'v12', items: 6, state: 'shipped' },
  { key: 'v13', items: 7, state: 'shipped' },
  { key: 'v14', items: 7, state: 'shipped' },
  { key: 'v15', items: 5, state: 'shipped' },
  { key: 'v16', items: 6, state: 'shipped' },
  { key: 'v17', items: 7, state: 'shipped' },
  { key: 'since17', items: 7, state: 'shipped' },
  { key: 'flow', items: 3, state: 'current' },
  { key: 'next', items: ROADMAP_NEXT.length, state: 'planned' },
  { key: 'v2', items: 3, state: 'planned' },
];

const UNSCOPED_STRETCH_BEFORE = 'v2';

const countByState = (state: MilestoneState) =>
  MILESTONES.filter((milestone) => milestone.state === state).length;

export const SHIPPED_MILESTONES = countByState('shipped');

export const CURRENT_MILESTONES = countByState('current');

export const PLANNED_MILESTONES = countByState('planned');

export default function TechTimeline() {
  const { t, locale } = useTranslation();
  const labelsOf = (key: string, items: number) =>
    key === 'next'
      ? ROADMAP_NEXT.map((item) => item[locale])
      : Array.from({ length: items }, (_, index) =>
          t(`tech.trajectory.${key}Item${index + 1}` as TranslationKey)
        );

  return (
    <ol className={styles.timeline}>
      {MILESTONES.map(({ key, items, state }) => (
        <Fragment key={key}>
          {key === UNSCOPED_STRETCH_BEFORE ? (
            <li className={styles.timelineStretch} data-state="unplanned">
              <p className={styles.timelineStretchSpan}>{t('tech.trajectory.unplannedSpan')}</p>
              <p className={styles.timelineStretchDetail}>{t('tech.trajectory.unplannedDetail')}</p>
            </li>
          ) : null}
          <li className={styles.timelineItem} data-state={state}>
            <span className={styles.timelineMarker} aria-hidden="true" />
            <p className={styles.timelineWhen}>
              <span>{t(`tech.trajectory.${key}When` as TranslationKey)}</span>
              {state === 'planned' ? (
                <Chip size="sm" dashed>
                  {t('tech.trajectory.plannedBadge')}
                </Chip>
              ) : null}
              {state === 'current' ? (
                <Chip size="sm" tone="primary">
                  {t('tech.trajectory.currentBadge')}
                </Chip>
              ) : null}
            </p>
            <h3 className={styles.timelineWhat}>
              <TechHint label={t(`tech.trajectory.${key}Hint` as TranslationKey)}>
                {t(`tech.trajectory.${key}What` as TranslationKey)}
              </TechHint>
            </h3>
            <p className={styles.timelineDetail}>
              {t(`tech.trajectory.${key}Detail` as TranslationKey)}
            </p>
            {items > 0 ? (
              <ul className={clsx(shared.tags, styles.timelineChips)}>
                {labelsOf(key, items).map((label) => (
                  <li key={label}>
                    <span className={shared.tag}>{label}</span>
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        </Fragment>
      ))}
    </ol>
  );
}
