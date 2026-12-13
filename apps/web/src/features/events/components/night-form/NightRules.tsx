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
  notice?: ReactNode;
  start?: ReactNode;
  ambiance?: ReactNode;
  end?: ReactNode;
};

function RuleGroup({ title, children }: Readonly<{ title: string; children: ReactNode }>) {
  const headingId = useId();
  return (
    <section className={styles.ruleGroup} aria-labelledby={headingId}>
      <h3 id={headingId} className={styles.ruleGroupTitle}>
        {title}
      </h3>
      <div className={styles.rules}>{children}</div>
    </section>
  );
}

export default function NightRules({
  idPrefix,
  fields,
  caps,
  errors,
  onChange,
  locked = false,
  anonymousLocked = false,
  winnerMin = 1,
  notice,
  start,
  ambiance,
  end,
}: Readonly<NightRulesProps>) {
  const { t } = useTranslation();
  const drawLabelId = useId();
  const drawHintId = useId();
  const seriesLabelId = useId();
  const seriesHintId = useId();
  const anonymousLabelId = useId();
  const anonymousHintId = useId();
  const ratingSourceLabelId = useId();
  const ratingSourceHintId = useId();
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
        hint={kind === 'proposals' ? t('events.create.rules.proposalsHint') : undefined}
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

  const anonymousIsLocked = locked || anonymousLocked;

  return (
    <section className={styles.stack} aria-label={t('events.form.rules')}>
      {notice}
      {start}
      <RuleGroup title={t('events.create.rules.groupParticipation')}>
        {EVENT_LIMIT_KINDS.map(limitRow)}
        <div className={clsx(styles.ruleRow, anonymousIsLocked && styles.lockedRow)}>
          <span id={anonymousLabelId} className={styles.ruleLabel}>
            {t('events.create.rules.anonymous')}
          </span>
          <Toggle
            checked={fields.anonymousProposals}
            onChange={(anonymousProposals) => onChange({ anonymousProposals })}
            disabled={anonymousIsLocked}
            ariaLabelledBy={anonymousLabelId}
            ariaDescribedBy={anonymousHintId}
          />
          <p id={anonymousHintId} className={clsx('hint', styles.ruleHint)}>
            {anonymousLocked
              ? t('events.create.rules.anonymousLocked')
              : t('events.create.rules.anonymousHint')}
          </p>
        </div>
      </RuleGroup>
      <RuleGroup title={t('events.create.rules.groupFilms')}>
        <ImposedThemeField
          value={fields.imposedTheme}
          onChange={(imposedTheme) => onChange({ imposedTheme })}
          disabled={locked}
          allowSeries={fields.allowSeries}
          className={lockedRow || undefined}
        />
        <div className={clsx(styles.ruleRow, lockedRow)}>
          <span id={seriesLabelId} className={styles.ruleLabel}>
            {t('events.create.rules.series')}
          </span>
          <Toggle
            checked={fields.allowSeries}
            onChange={(allowSeries) => onChange({ allowSeries })}
            disabled={locked}
            ariaLabelledBy={seriesLabelId}
            ariaDescribedBy={seriesHintId}
          />
          <p id={seriesHintId} className={clsx('hint', styles.ruleHint)}>
            {t('events.create.rules.seriesHint')}
          </p>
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
      </RuleGroup>
      <RuleGroup title={t('events.create.rules.groupDraw')}>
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
        <div className={clsx(styles.ruleRow, lockedRow)}>
          <span id={drawLabelId} className={styles.ruleLabel}>
            {t('events.create.rules.drawMode')}
          </span>
          <SegmentedRadioGroup
            options={drawOptions}
            value={fields.wheelMode}
            onChange={(wheelMode) => onChange({ wheelMode })}
            ariaLabelledBy={drawLabelId}
            ariaDescribedBy={drawHintId}
            disabled={locked}
            size="sm"
          />
          <p id={drawHintId} className={clsx('hint', styles.ruleHint)}>
            {fields.wheelMode === 'strictRandom'
              ? t('events.create.rules.drawRandomHint')
              : t('events.create.rules.drawWeightedHint')}
          </p>
        </div>
      </RuleGroup>
      <RuleGroup title={t('events.create.rules.groupDisplay')}>
        {ambiance}
        <div className={clsx(styles.ruleRow, lockedRow)}>
          <span id={ratingSourceLabelId} className={styles.ruleLabel}>
            {t('events.create.rules.ratingSource')}
          </span>
          <SegmentedRadioGroup
            options={ratingSourceOptions}
            value={fields.letterboxdRatings ? 'letterboxd' : 'tmdb'}
            onChange={(source) => onChange({ letterboxdRatings: source === 'letterboxd' })}
            ariaLabelledBy={ratingSourceLabelId}
            ariaDescribedBy={ratingSourceHintId}
            disabled={locked}
            size="sm"
          />
          <p id={ratingSourceHintId} className={clsx('hint', styles.ruleHint)}>
            {t('events.create.rules.ratingSourceHint')}
          </p>
        </div>
      </RuleGroup>
      {end ? <div className={styles.rulesEnd}>{end}</div> : null}
    </section>
  );
}
