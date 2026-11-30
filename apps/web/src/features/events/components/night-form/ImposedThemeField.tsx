import { useEffect, useId, useRef, useState, type RefObject } from 'react';
import clsx from 'clsx';
import { ChevronDown, Lock } from 'lucide-react';
import Button from '@/shared/components/Button';
import Chip from '@/shared/components/Chip';
import Sheet from '@/shared/components/Sheet';
import { useClickOutside } from '@/shared/hooks/useClickOutside';
import { fixedPopoverStyle, useFixedPopover } from '@/shared/hooks/useFixedPopover';
import { useIsMobile } from '@/shared/hooks/useIsMobile';
import { useTranslation } from '@/shared/i18n';
import { genreLabel } from '@/shared/utils/tmdbGenres';
import {
  IMPOSABLE_DECADES,
  IMPOSABLE_GENRE_IDS,
  IMPOSED_THEME_EARLIEST_YEAR,
  IMPOSED_THEME_LATEST_YEAR,
  MAX_IMPOSED_GENRES,
  decadeLabel,
  describeImposedTheme,
  type ImposedTheme,
} from '@/features/events/lib/imposedTheme';
import styles from './NightForm.module.css';

type Draft = { genreIds: number[]; from: string; to: string };

type DraftYears = {
  valid: boolean;
  complete: boolean;
  yearFrom: number | null;
  yearTo: number | null;
};

const YEAR_DIGITS = 4;

function draftOf(theme: ImposedTheme | null): Draft {
  return {
    genreIds: [...(theme?.genreIds ?? [])],
    from: theme?.yearFrom == null ? '' : String(theme.yearFrom),
    to: theme?.yearTo == null ? '' : String(theme.yearTo),
  };
}

function readYear(raw: string): { year: number | null; valid: boolean; complete: boolean } {
  if (raw === '') return { year: null, valid: true, complete: true };
  const year = Number(raw);
  const complete = raw.length >= YEAR_DIGITS;
  const valid =
    /^\d+$/.test(raw) && year >= IMPOSED_THEME_EARLIEST_YEAR && year <= IMPOSED_THEME_LATEST_YEAR;
  return { year: valid ? year : null, valid, complete };
}

function readYears(draft: Draft): DraftYears {
  const from = readYear(draft.from);
  const to = readYear(draft.to);
  const ordered = from.year == null || to.year == null || from.year <= to.year;
  return {
    valid: from.valid && to.valid && ordered,
    complete: from.complete && to.complete,
    yearFrom: from.year,
    yearTo: to.year,
  };
}

function decadeOf(draft: Draft): number | null {
  const decade = Number(draft.from);
  return IMPOSABLE_DECADES.includes(decade) && draft.to === String(decade + 9) ? decade : null;
}

type PanelProps = {
  compact: boolean;
  draft: Draft;
  onDraft: (draft: Draft) => void;
  yearsInvalid: boolean;
};

function ImposedThemePanelBody({ compact, draft, onDraft, yearsInvalid }: Readonly<PanelProps>) {
  const { t, locale } = useTranslation();
  const fromId = useId();
  const toId = useId();
  const errorId = useId();
  const full = draft.genreIds.length >= MAX_IMPOSED_GENRES;
  const decade = decadeOf(draft);
  const chipSize = compact ? 'sm' : 'md';

  const toggleGenre = (id: number) =>
    onDraft({
      ...draft,
      genreIds: draft.genreIds.includes(id)
        ? draft.genreIds.filter((genreId) => genreId !== id)
        : [...draft.genreIds, id],
    });

  const toggleDecade = (next: number) =>
    onDraft(
      decade === next
        ? { ...draft, from: '', to: '' }
        : { ...draft, from: String(next), to: String(next + 9) }
    );

  const yearInput = (id: string, key: 'from' | 'to') => (
    <input
      id={id}
      className={clsx('input', styles.yearInput)}
      inputMode="numeric"
      autoComplete="off"
      maxLength={YEAR_DIGITS}
      value={draft[key]}
      aria-invalid={yearsInvalid || undefined}
      aria-describedby={yearsInvalid ? errorId : undefined}
      onChange={(event) => onDraft({ ...draft, [key]: event.target.value.trim() })}
    />
  );

  return (
    <>
      <fieldset className={styles.chipsFieldset}>
        <legend className={styles.panelTitle}>{t('events.imposedTheme.genresTitle')}</legend>
        <div className={styles.chips}>
          {IMPOSABLE_GENRE_IDS.map((id) => {
            const selected = draft.genreIds.includes(id);
            return (
              <Chip
                key={id}
                size={chipSize}
                selected={selected}
                disabled={full && !selected}
                onClick={() => toggleGenre(id)}
              >
                {genreLabel(id, locale)}
              </Chip>
            );
          })}
        </div>
      </fieldset>
      <fieldset className={styles.chipsFieldset}>
        <legend className={styles.panelTitle}>{t('events.imposedTheme.periodTitle')}</legend>
        <div className={styles.chips}>
          {IMPOSABLE_DECADES.map((value) => (
            <Chip
              key={value}
              size={chipSize}
              selected={decade === value}
              onClick={() => toggleDecade(value)}
            >
              {decadeLabel(value, t)}
            </Chip>
          ))}
        </div>
        <div className={styles.yearRange}>
          <label htmlFor={fromId}>{t('events.imposedTheme.yearFrom')}</label>
          {yearInput(fromId, 'from')}
          <label htmlFor={toId}>{t('events.imposedTheme.yearTo')}</label>
          {yearInput(toId, 'to')}
        </div>
        {yearsInvalid ? (
          <p id={errorId} className={styles.yearError} role="alert">
            {t('events.imposedTheme.yearsInvalid', {
              min: IMPOSED_THEME_EARLIEST_YEAR,
              max: IMPOSED_THEME_LATEST_YEAR,
            })}
          </p>
        ) : null}
      </fieldset>
    </>
  );
}

type ImposedThemeFieldProps = {
  value: ImposedTheme | null;
  onChange: (theme: ImposedTheme | null) => void;
  disabled?: boolean;
  className?: string;
};

export default function ImposedThemeField({
  value,
  onChange,
  disabled = false,
  className,
}: Readonly<ImposedThemeFieldProps>) {
  const { t, locale } = useTranslation();
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<Draft>(() => draftOf(value));
  const anchorRef = useRef<HTMLSpanElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [chipRef] = useState<RefObject<HTMLElement | null>>(() => ({
    get current() {
      return anchorRef.current?.querySelector('button') ?? null;
    },
  }));
  const popoverOpen = open && !isMobile;
  const position = useFixedPopover(popoverOpen, anchorRef, panelRef);

  useClickOutside([anchorRef, panelRef], () => setOpen(false), popoverOpen, {
    returnFocusTo: chipRef,
    closeOnFocusLeave: true,
  });

  useEffect(() => {
    if (popoverOpen) panelRef.current?.querySelector('button')?.focus();
  }, [popoverOpen]);

  const summary = value ? describeImposedTheme(value, t, locale) : t('events.imposedTheme.none');
  const years = readYears(draft);
  const yearsInvalid = !years.valid && years.complete;

  const toggle = () => {
    if (!open) setDraft(draftOf(value));
    setOpen(!open);
  };

  const apply = () => {
    const theme = { genreIds: draft.genreIds, yearFrom: years.yearFrom, yearTo: years.yearTo };
    const empty = theme.genreIds.length === 0 && theme.yearFrom == null && theme.yearTo == null;
    onChange(empty ? null : theme);
    setOpen(false);
  };

  const clear = () => {
    onChange(null);
    setOpen(false);
  };

  const actions = (
    <>
      <Button variant="secondary" fullWidth={isMobile} onClick={clear}>
        {t('events.imposedTheme.clear')}
      </Button>
      <Button variant="primary" fullWidth={isMobile} disabled={!years.valid} onClick={apply}>
        {t('events.imposedTheme.apply')}
      </Button>
    </>
  );

  return (
    <div className={clsx(styles.ruleRow, className)}>
      <span className={styles.ruleLabel}>{t('events.imposedTheme.label')}</span>
      <span ref={anchorRef} className={styles.imposedThemeAnchor}>
        <Chip
          size="md"
          selected={!!value}
          expanded={open}
          disabled={disabled}
          icon={disabled ? Lock : undefined}
          trailingIcon={disabled ? undefined : ChevronDown}
          ariaLabel={t('events.imposedTheme.summaryAria', { summary })}
          onClick={toggle}
        >
          {summary}
        </Chip>
      </span>
      {popoverOpen ? (
        <div
          ref={panelRef}
          className={clsx(styles.themePanel, styles.imposedThemePanel)}
          data-placement={position?.placement}
          style={fixedPopoverStyle(position)}
        >
          <ImposedThemePanelBody
            compact
            draft={draft}
            onDraft={setDraft}
            yearsInvalid={yearsInvalid}
          />
          <div className={styles.panelActions}>{actions}</div>
        </div>
      ) : null}
      {isMobile ? (
        <Sheet
          open={open}
          title={t('events.imposedTheme.label')}
          onClose={() => setOpen(false)}
          footer={<div className={styles.sheetActions}>{actions}</div>}
        >
          <div className={styles.themeSheet}>
            <ImposedThemePanelBody
              compact={false}
              draft={draft}
              onDraft={setDraft}
              yearsInvalid={yearsInvalid}
            />
          </div>
        </Sheet>
      ) : null}
    </div>
  );
}
