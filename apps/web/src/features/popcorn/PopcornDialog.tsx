import ResponsiveDialog from '@/shared/components/ResponsiveDialog';
import { useTranslation } from '@/shared/i18n';
import PopcornGame from './PopcornGame';

export default function PopcornDialog({ onClose }: Readonly<{ onClose: () => void }>) {
  const { t } = useTranslation();
  return (
    <ResponsiveDialog open title={t('popcorn.title')} onClose={onClose} size="lg" sheetSize="lg">
      <PopcornGame />
    </ResponsiveDialog>
  );
}
