import { AlertCircle } from 'lucide-react';
import Button from '@/shared/components/Button';
import { ICON_SIZE } from '@/shared/components/iconSize';
import sharedStyles from '@/shared/components/SettingsSection.module.css';
import { useTranslation } from '@/shared/i18n';

export default function WatchedGapBanner({ onImport }: Readonly<{ onImport: () => void }>) {
  const { t } = useTranslation();
  return (
    <output className={sharedStyles.attention}>
      <AlertCircle size={ICON_SIZE.md} aria-hidden />
      <span className={sharedStyles.attentionText}>{t('watched.letterboxdGap.message')}</span>
      <Button type="button" size="sm" tone="warning" onClick={onImport}>
        {t('watched.letterboxdGap.import')}
      </Button>
    </output>
  );
}
