import { useCallback, useEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Check } from 'lucide-react';
import { ChoiceCard, ChoiceGroup } from '@/shared/components/ChoiceCard';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { useTheme } from '@/shared/contexts/ThemeContext';
import { useTranslation } from '@/shared/i18n';
import type { AccentColor } from '@/shared/types/theme';
import {
  ACCENT_LABEL_KEY,
  PICKER_COLORS,
  SWATCH_COLORS,
  toPickerColor,
  type PickerColor,
} from './accentColors';
import styles from './AccentColorPicker.module.css';
import { ICON_SIZE } from '@/shared/components/iconSize';

const PATCH_DEBOUNCE_MS = 400;

export function AccentColorSummary({ color }: Readonly<{ color: AccentColor }>) {
  const { t } = useTranslation();
  const shown = toPickerColor(color);
  return (
    <span className={styles.summary}>
      <span
        className={clsx(styles.disc, styles.summaryDisc)}
        style={{ ['--swatch-color' as string]: SWATCH_COLORS[shown] }}
        aria-hidden="true"
      />
      {t(ACCENT_LABEL_KEY[shown])}
    </span>
  );
}

export default function AccentColorPicker({
  id,
  ariaLabelledBy,
  className = '',
  onSaved,
}: Readonly<{
  id?: string;
  ariaLabelledBy?: string;
  className?: string;
  onSaved?: () => void;
}>) {
  const { accent, setAccent } = useTheme();
  const { user, patchProfile } = useAuth();
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);

  const lastCommittedRef = useRef<AccentColor>(accent);
  const accentRef = useRef(accent);
  accentRef.current = accent;
  const patchTimerRef = useRef<number | null>(null);
  const sendPendingPatchRef = useRef<(() => void) | null>(null);
  const userId = user?.userId;
  useEffect(() => {
    if (userId) lastCommittedRef.current = accentRef.current;
  }, [userId]);
  useEffect(
    () => () => {
      if (patchTimerRef.current === null) return;
      clearTimeout(patchTimerRef.current);
      patchTimerRef.current = null;
      sendPendingPatchRef.current?.();
    },
    []
  );

  const effectiveSelection: PickerColor = toPickerColor(accent);

  const commit = useCallback(
    (next: PickerColor) => {
      if (next === effectiveSelection) return;
      setError(null);
      setAccent(next);
      if (!user) {
        lastCommittedRef.current = next;
        return;
      }
      if (patchTimerRef.current !== null) clearTimeout(patchTimerRef.current);
      sendPendingPatchRef.current = () => {
        const rollback = lastCommittedRef.current;
        void patchProfile({ accentColor: next })
          .then(() => {
            lastCommittedRef.current = next;
            onSaved?.();
          })
          .catch(() => {
            setAccent(rollback);
            setError(
              t('auth.account.accentColorSaveError', {
                color: t(ACCENT_LABEL_KEY[next]),
                previous: t(ACCENT_LABEL_KEY[toPickerColor(rollback)]),
              })
            );
          });
      };
      patchTimerRef.current = globalThis.setTimeout(() => {
        patchTimerRef.current = null;
        sendPendingPatchRef.current?.();
      }, PATCH_DEBOUNCE_MS);
    },
    [effectiveSelection, setAccent, user, patchProfile, onSaved, t]
  );

  return (
    <>
      <div id={id} className={clsx(styles.root, className || undefined)}>
        <ChoiceGroup
          value={effectiveSelection}
          onChange={commit}
          ariaLabel={ariaLabelledBy ? undefined : t('auth.account.accentColorLabel')}
          ariaLabelledBy={ariaLabelledBy}
          className={styles.swatches}
        >
          {PICKER_COLORS.map((color) => {
            const selected = color === effectiveSelection;
            return (
              <ChoiceCard
                key={color}
                value={color}
                layout="tile"
                ariaLabel={t(ACCENT_LABEL_KEY[color])}
                className={styles.swatch}
                data-accent={color}
              >
                <span
                  className={styles.disc}
                  style={{ ['--swatch-color' as string]: SWATCH_COLORS[color] }}
                >
                  {selected ? (
                    <Check size={ICON_SIZE.md} className={styles.check} aria-hidden />
                  ) : null}
                </span>
              </ChoiceCard>
            );
          })}
        </ChoiceGroup>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
