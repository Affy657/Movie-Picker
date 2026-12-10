import { useId, type ReactNode } from 'react';
import clsx from 'clsx';
import Field from '@/shared/components/Field';
import NumberInput from '@/shared/components/NumberInput';
import SegmentedRadioGroup from '@/shared/components/SegmentedRadioGroup';
import Toggle from '@/shared/components/Toggle';
import { useTranslation } from '@/shared/i18n';
import type { TemplateFormFields } from '@/features/events/lib/eventTemplateDraft';
import {
  EVENT_LIMIT_KINDS,
  EVENT_LIMITS,
  eventLimitInputId,
  eventLimitLabel,
  eventLimitMax,
  winnerCountInputId,
  type EventLimitKind,
  type RuleErrors,
} from '@/features/events/lib/eventLimits';
import {
  MAX_WINNERS_PER_EVENT,
  type EventLimitCaps,
  type WheelMode,
} from '@/features/events/types';
import { AGE_LIMITS, ageLimitLabel, readAgeLimit } from '@/features/events/lib/ageLimits';
import ImposedThemeField from './ImposedThemeField';
import styles from './NightForm.module.css';

export type NightRuleErrors = RuleErrors;

const NO_AGE_LIMIT = 'none';

type RatingSource = 'tmdb' | 'letterboxd';

function ageLimitOfChoice(choice: string): number | null {
  return choice === NO_AGE_LIMIT ? null : readAgeLimit(Number(choice));
}

type NightRulesProps = {
  idPrefix: string;
  fields: TemplateFormFields;
  caps: EventLimitCaps | null;
  errors: NightRuleErrors;
  onChange: (patch: Partial<TemplateFormFields>) => void;
  locked?: boolean;
  anonymousLocked?: boolean;
  winnerMin?: number;
  showTitle: boolean;
  titleAction?: ReactNode;
  notice?: ReactNode;
  start?: ReactNode;
  end?: ReactNode;
};

export default function NightRules({
  idPrefix,
  fields,
  caps,
  errors,
  onChange,
  locked = false,
  anonymousLocked = false,
  winnerMin = 1,
  showTitle,
  titleAction,
  notice,
  start,
  end,
}: Readonly<NightRulesProps>) {
  const { t } = useTranslation();
  const headingId = useId();
  const drawLabelId = useId();
  const seriesLabelId = useId();
  const anonymousLabelId = useId();
  const anonymousHintId = useId();
  const ratingSourceLabelId = useId();
  const ageLimitLabelId = useId();
  const ageLimitHintId = useId();
  const unlimitedLabel = t('events.create.rules.unlimited');
  const lockedRow = locked && styles.lockedRow;

  const limitRow = (kind: EventLimitKind) => {
    const limit = EVENT_LIMITS[kind];
    const enabled = fields[limit.enabledField];
    return (
      <Field
        key={kind}
        label={eventLimitLabel(kind, t)}
        error={errors[limit.valueField]}
        htmlFor={eventLimitInputId(idPrefix, kind)}
        className={clsx(styles.ruleRow, lockedRow)}
      >
        {({ id, describedBy, invalid }) => (
          <NumberInput
            id={id}
            value={enabled ? fields[limit.valueField] : ''}
            onChange={(value) =>
              onChange(
                value === ''
                  ? { [limit.enabledField]: false }
                  : { [limit.enabledField]: true, [limit.valueField]: value }
              )
            }
            min={1}
            max={eventLimitMax(kind, caps)}
            unlimited={{ label: unlimitedLabel, fallback: limit.fallback }}
            invalid={invalid}
            disabled={locked}
            ariaDescribedBy={describedBy}
            className={styles.ruleStepper}
          />
        )}
      </Field>
    );
  };

  const ageLimitOptions: { value: string; label: string }[] = [
    { value: NO_AGE_LIMIT, label: unlimitedLabel },
    ...AGE_LIMITS.map((limit) => ({ value: String(limit), label: ageLimitLabel(limit, t) })),
  ];

  const drawOptions: { value: WheelMode; label: string }[] = [
    { value: 'weightedByVotes', label: t('events.create.rules.drawWeighted') },
    { value: 'strictRandom', label: t('events.create.rules.drawRandom') },
  ];

  const ratingSourceOptions: { value: RatingSource; label: string }[] = [
    { value: 'tmdb', label: t('moviePage.scoreTmdb') },
    { value: 'letterboxd', label: t('moviePage.scoreLetterboxd') },
  ];

  return (
    <section
      className={styles.stack}
      aria-labelledby={showTitle ? headingId : undefined}
      aria-label={showTitle ? undefined : t('events.form.rules')}
    >
      {notice}
      {showTitle || titleAction ? (
        <div className={clsx(styles.block, styles.blockHead)}>
          {showTitle ? (
            <h3 id={headingId} className={styles.blockTitle}>
              {t('events.form.rules')}
            </h3>
          ) : (
            <span />
          )}
          {titleAction}
        </div>
      ) : null}
      {start}
      <div className={styles.rules}>
        {EVENT_LIMIT_KINDS.map(limitRow)}
        <Field
          label={t('events.create.rules.winners')}
          error={errors.winnerCount}
          htmlFor={winnerCountInputId(idPrefix)}
          className={styles.ruleRow}
        >
          {({ id, describedBy, invalid }) => (
            <NumberInput
              id={id}
              value={fields.winnerCount}
              onChange={(value) => onChange({ winnerCount: value })}
              min={winnerMin}
              max={MAX_WINNERS_PER_EVENT}
              invalid={invalid}
              ariaDescribedBy={describedBy}
              className={styles.ruleStepper}
            />
          )}
        </Field>
        <ImposedThemeField
          value={fields.imposedTheme}
          onChange={(imposedTheme) => onChange({ imposedTheme })}
          disabled={locked}
          allowSeries={fields.allowSeries}
          className={lockedRow || undefined}
        />
        <div className={clsx(styles.ruleRow, lockedRow)}>
          <span id={drawLabelId} className={styles.ruleLabel}>
            {t('events.create.rules.draw')}
          </span>
          <SegmentedRadioGroup
            options={drawOptions}
            value={fields.wheelMode}
            onChange={(wheelMode) => onChange({ wheelMode })}
            ariaLabelledBy={drawLabelId}
            disabled={locked}
            size="sm"
          />
        </div>
        <div className={clsx(styles.ruleRow, lockedRow)}>
          <span id={seriesLabelId} className={styles.ruleLabel}>
            {t('events.create.rules.series')}
          </span>
          <Toggle
            checked={fields.allowSeries}
            onChange={(allowSeries) => onChange({ allowSeries })}
            disabled={locked}
            ariaLabelledBy={seriesLabelId}
          />
        </div>
        <div className={clsx(styles.ruleRow, (locked || anonymousLocked) && styles.lockedRow)}>
          <span id={anonymousLabelId} className={styles.ruleLabel}>
            {t('events.create.rules.anonymous')}
          </span>
          <Toggle
            checked={fields.anonymousProposals}
            onChange={(anonymousProposals) => onChange({ anonymousProposals })}
            disabled={locked || anonymousLocked}
            ariaLabelledBy={anonymousLabelId}
            ariaDescribedBy={anonymousLocked ? anonymousHintId : undefined}
          />
          {anonymousLocked ? (
            <p id={anonymousHintId} className={clsx('hint', styles.ruleHint)}>
              {t('events.create.rules.anonymousLocked')}
            </p>
          ) : null}
        </div>
        <div className={clsx(styles.ruleRow, lockedRow)}>
          <span id={ratingSourceLabelId} className={styles.ruleLabel}>
            {t('events.create.rules.ratingSource')}
          </span>
          <SegmentedRadioGroup
            options={ratingSourceOptions}
            value={fields.letterboxdRatings ? 'letterboxd' : 'tmdb'}
            onChange={(source) => onChange({ letterboxdRatings: source === 'letterboxd' })}
            ariaLabelledBy={ratingSourceLabelId}
            disabled={locked}
            size="sm"
          />
        </div>
        <div className={clsx(styles.ruleRow, styles.ruleRowStacked, lockedRow)}>
          <span id={ageLimitLabelId} className={styles.ruleLabel}>
            {t('events.create.rules.maxAgeRating')}
          </span>
          <SegmentedRadioGroup
            options={ageLimitOptions}
            value={fields.maxAgeRating === null ? NO_AGE_LIMIT : String(fields.maxAgeRating)}
            onChange={(choice) => onChange({ maxAgeRating: ageLimitOfChoice(choice) })}
            ariaLabelledBy={ageLimitLabelId}
            ariaDescribedBy={ageLimitHintId}
            disabled={locked}
            size="sm"
            className={styles.ageLimitChoice}
          />
          <p id={ageLimitHintId} className={clsx('hint', styles.ruleHint)}>
            {t('events.create.rules.maxAgeRatingHint')}
          </p>
        </div>
      </div>
      {end ? <div className={styles.rulesEnd}>{end}</div> : null}
    </section>
  );
}
