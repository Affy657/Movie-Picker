import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import clsx from 'clsx';
import { ChevronDown, ChevronUp } from 'lucide-react';
import Chip from '@/shared/components/Chip';
import { useTranslation, type Translate } from '@/shared/i18n';
import ThemeField, { isPresetTheme, THEME_PRESETS } from '@/features/events/components/ThemeField';
import styles from './NightForm.module.css';

const QUICK_PRESET_COUNT = 5;
const QUICK_PRESETS = THEME_PRESETS.slice(0, QUICK_PRESET_COUNT);
const MORE_PRESETS = THEME_PRESETS.slice(QUICK_PRESET_COUNT);

type Preset = (typeof THEME_PRESETS)[number];
type Theme = { emoji: string; text: string };

const NO_THEME: Theme = { emoji: '', text: '' };

function presetTheme(preset: Preset, t: Translate): Theme {
  return { emoji: preset.emoji, text: t(`events.settings.themePresets.${preset.slug}`) };
}

function isPreset(preset: Preset, theme: Theme): boolean {
  return isPresetTheme(preset, theme.emoji, theme.text);
}

function hasTheme(theme: Theme): boolean {
  return theme.emoji !== '' || theme.text.trim() !== '';
}

type ThemePanelProps = {
  inputId: string;
  theme: Theme;
  onTheme: (theme: Theme) => void;
  onPresetPicked: () => void;
};

function ThemePanelBody({ inputId, theme, onTheme, onPresetPicked }: Readonly<ThemePanelProps>) {
  const { t } = useTranslation();
  return (
    <>
      <fieldset className={styles.chipsFieldset}>
        <legend className={styles.panelTitle}>{t('events.form.moreThemes')}</legend>
        <div className={styles.chips}>
          {MORE_PRESETS.map((preset) => {
            const selected = isPreset(preset, theme);
            const next = presetTheme(preset, t);
            return (
              <Chip
                key={preset.slug}
                size="md"
                selected={selected}
                onClick={() => {
                  onTheme(selected ? NO_THEME : next);
                  onPresetPicked();
                }}
              >
                {next.emoji} {next.text}
              </Chip>
            );
          })}
        </div>
      </fieldset>
      <div>
        <span className={styles.panelTitle} aria-hidden="true">
          {t('events.form.customTheme')}
        </span>
        <label className="visually-hidden" htmlFor={inputId}>
          {t('events.create.themeLabel')}
        </label>
        <ThemeField
          textInputId={inputId}
          emoji={theme.emoji}
          text={theme.text}
          onEmojiChange={(emoji) => onTheme({ ...theme, emoji })}
          onTextChange={(text) => onTheme({ ...theme, text })}
        />
      </div>
    </>
  );
}

type NightThemeFieldProps = {
  inputId: string;
  emoji: string;
  text: string;
  onChange: (emoji: string, text: string) => void;
  disabled?: boolean;
};

export default function NightThemeField({
  inputId,
  emoji,
  text,
  onChange,
  disabled = false,
}: Readonly<NightThemeFieldProps>) {
  const { t } = useTranslation();
  const labelId = useId();
  const hintId = useId();
  const [open, setOpen] = useState(false);
  const otherRef = useRef<HTMLSpanElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const theme: Theme = { emoji, text };

  useEffect(() => {
    if (open) document.getElementById(inputId)?.focus();
  }, [open, inputId]);

  const quickSelected = QUICK_PRESETS.find((preset) => isPreset(preset, theme));
  const custom = hasTheme(theme) && !quickSelected;
  const apply = (next: Theme) => onChange(next.emoji, next.text);

  const close = () => {
    setOpen(false);
    otherRef.current?.querySelector('button')?.focus();
  };

  const closeOnEscape = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (panelRef.current?.querySelector('[aria-expanded="true"]')) return;
    event.preventDefault();
    event.stopPropagation();
    close();
  };

  return (
    <fieldset
      className={clsx(styles.ruleRow, styles.ruleRowStacked, disabled && styles.lockedRow)}
      aria-labelledby={labelId}
      aria-describedby={hintId}
    >
      <span id={labelId} className={styles.ruleLabel}>
        {t('events.create.themeSectionLabel')}
      </span>
      <div className={styles.chips}>
        {QUICK_PRESETS.map((preset) => {
          const selected = quickSelected?.slug === preset.slug;
          const next = presetTheme(preset, t);
          return (
            <Chip
              key={preset.slug}
              size="md"
              selected={selected}
              disabled={disabled}
              onClick={() => {
                setOpen(false);
                apply(selected ? NO_THEME : next);
              }}
            >
              {next.emoji} {next.text}
            </Chip>
          );
        })}
        <span ref={otherRef} className={styles.chips}>
          <Chip
            size="md"
            selected={custom}
            expanded={open}
            disabled={disabled}
            trailingIcon={open ? ChevronUp : ChevronDown}
            onClick={() => setOpen(!open)}
          >
            {custom ? `${emoji} ${text}`.trim() : t('events.form.themeOther')}
          </Chip>
        </span>
      </div>
      <p id={hintId} className={clsx('hint', styles.ruleHint)}>
        {t('events.create.rules.themeHint')}
      </p>
      {open ? (
        <div ref={panelRef} className={styles.rulePanel} onKeyDown={closeOnEscape}>
          <ThemePanelBody
            inputId={inputId}
            theme={theme}
            onTheme={apply}
            onPresetPicked={() => setOpen(false)}
          />
        </div>
      ) : null}
    </fieldset>
  );
}
