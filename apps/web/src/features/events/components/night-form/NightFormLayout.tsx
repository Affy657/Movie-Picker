import { useId, type ReactNode } from 'react';
import clsx from 'clsx';
import { ChevronDown, ChevronRight, ChevronUp, SlidersHorizontal } from 'lucide-react';
import Button from '@/shared/components/Button';
import Sheet from '@/shared/components/Sheet';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useIsMobile } from '@/shared/hooks/useIsMobile';
import { useTranslation } from '@/shared/i18n';
import styles from './NightForm.module.css';

type NightFormLayoutProps = {
  main: ReactNode;
  rules: ReactNode;
  end?: ReactNode;
  collapsible: boolean;
  rulesSummary?: string;
  rulesError?: string;
  rulesOpen?: boolean;
  onRulesOpenChange?: (open: boolean) => void;
};

function rowIcon(isMobile: boolean, open: boolean) {
  if (isMobile) return ChevronRight;
  return open ? ChevronUp : ChevronDown;
}

export default function NightFormLayout({
  main,
  rules,
  end,
  collapsible,
  rulesSummary = '',
  rulesError,
  rulesOpen = false,
  onRulesOpenChange = () => undefined,
}: Readonly<NightFormLayoutProps>) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const rulesId = useId();

  if (!collapsible) {
    return (
      <div className={styles.stack}>
        {main}
        <div className={styles.rulesInline}>{rules}</div>
        {end}
      </div>
    );
  }

  const Icon = rowIcon(isMobile, rulesOpen);
  const showInline = !isMobile && rulesOpen;
  const rowError = showInline ? undefined : rulesError;

  return (
    <>
      <div className={styles.stack}>
        {main}
        <button
          type="button"
          className={clsx(styles.settingsRow, rowError && styles.settingsRowInvalid)}
          aria-haspopup={isMobile ? 'dialog' : undefined}
          aria-expanded={isMobile ? undefined : rulesOpen}
          aria-controls={showInline ? rulesId : undefined}
          onClick={() => onRulesOpenChange(!rulesOpen)}
        >
          <span className={styles.settingsIcon} aria-hidden="true">
            <SlidersHorizontal size={ICON_SIZE.md} />
          </span>
          <span className={styles.settingsText}>
            <span className={styles.settingsTitle}>{t('events.form.rules')}</span>{' '}
            <span className={styles.settingsSummary}>{rowError ?? rulesSummary}</span>
          </span>
          <Icon size={ICON_SIZE.md} aria-hidden className={styles.settingsChevron} />
        </button>
        {showInline ? (
          <div id={rulesId} className={styles.rulesInline}>
            {rules}
          </div>
        ) : null}
        {end}
      </div>
      {isMobile ? (
        <Sheet
          open={rulesOpen}
          title={t('events.form.rules')}
          size="lg"
          onClose={() => onRulesOpenChange(false)}
          footer={
            <Button variant="primary" fullWidth onClick={() => onRulesOpenChange(false)}>
              {t('events.create.rules.done')}
            </Button>
          }
        >
          {rules}
        </Sheet>
      ) : null}
    </>
  );
}
