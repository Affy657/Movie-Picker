import { Download } from 'lucide-react';
import Button from '@/shared/components/Button';
import InstallPwaDialog from '@/shared/components/InstallPwaDialog';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { usePwaInstallClick } from '@/shared/hooks/usePwaInstall';
import { useTranslation } from '@/shared/i18n';

export default function InstallButton() {
  const { t } = useTranslation();
  const install = usePwaInstallClick('onboarding');

  return (
    <>
      <Button variant="secondary" fullWidth onClick={() => void install.onClick()}>
        <Download size={ICON_SIZE.md} aria-hidden />
        {t('pwaInstall.trigger')}
      </Button>
      {install.guideOpen && (
        <InstallPwaDialog open mode={install.guideMode} onClose={install.closeGuide} />
      )}
    </>
  );
}
