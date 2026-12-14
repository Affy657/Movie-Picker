import { useId } from 'react';
import { Check, Ellipsis, Share, SquarePlus, ToggleRight, type LucideIcon } from 'lucide-react';
import { useTranslation, type TranslationKey } from '@/shared/i18n';
import { useCopyFeedback } from '@/shared/hooks/useCopyFeedback';
import {
  iosHomeScreenFlow,
  type IosHomeScreenFlow,
  type PwaInstallGuideMode,
} from '@/shared/pwa/pwaInstall';
import { renderWithBold } from '@/shared/utils/renderWithBold';
import styles from './InstallPwaDialog.module.css';
import { ModalActions } from '@/shared/components/Modal';
import ResponsiveDialog from '@/shared/components/ResponsiveDialog';
import Button from '@/shared/components/Button';
import { ICON_SIZE } from '@/shared/components/iconSize';

type IosStep = { text: TranslationKey; icon: LucideIcon };

const IOS_STEPS: Record<IosHomeScreenFlow, IosStep[]> = {
  menu: [
    { text: 'pwaInstall.guide.ios.menuStep1', icon: Ellipsis },
    { text: 'pwaInstall.guide.ios.menuStep2', icon: Share },
    { text: 'pwaInstall.guide.ios.menuStep3', icon: SquarePlus },
    { text: 'pwaInstall.guide.ios.menuStep4', icon: ToggleRight },
  ],
  share: [
    { text: 'pwaInstall.guide.ios.shareStep1', icon: Share },
    { text: 'pwaInstall.guide.ios.shareStep2', icon: SquarePlus },
    { text: 'pwaInstall.guide.ios.shareStep3', icon: Check },
  ],
};

const BROWSER_GUIDE_COPY: Record<
  Exclude<PwaInstallGuideMode, 'ios'>,
  { title: TranslationKey; intro: TranslationKey; steps: TranslationKey[] }
> = {
  in_app: {
    title: 'pwaInstall.guide.inApp.title',
    intro: 'pwaInstall.guide.inApp.intro',
    steps: [
      'pwaInstall.guide.inApp.step1',
      'pwaInstall.guide.inApp.step2',
      'pwaInstall.guide.inApp.step3',
    ],
  },
  generic: {
    title: 'pwaInstall.guide.generic.title',
    intro: 'pwaInstall.guide.generic.intro',
    steps: [
      'pwaInstall.guide.generic.step1',
      'pwaInstall.guide.generic.step2',
      'pwaInstall.guide.generic.step3',
    ],
  },
};

type InstallPwaDialogProps = {
  open: boolean;
  mode: PwaInstallGuideMode;
  onClose: () => void;
};

export default function InstallPwaDialog({ open, mode, onClose }: Readonly<InstallPwaDialogProps>) {
  if (mode === 'ios') return <IosGuide open={open} onClose={onClose} />;
  return <BrowserGuide open={open} mode={mode} onClose={onClose} />;
}

function IosGuide({ open, onClose }: Readonly<{ open: boolean; onClose: () => void }>) {
  const { t } = useTranslation();
  const stepsId = useId();
  const flow = iosHomeScreenFlow(navigator.userAgent);

  return (
    <ResponsiveDialog
      open={open}
      onClose={onClose}
      size="xs"
      title={t('pwaInstall.guide.ios.title')}
      ariaDescribedBy={stepsId}
      bodyClassName={styles.body}
      footer={
        <ModalActions>
          <Button type="button" variant="primary" onClick={onClose}>
            {t('pwaInstall.guide.ios.done')}
          </Button>
        </ModalActions>
      }
    >
      <ol id={stepsId} className={styles.iconSteps}>
        {IOS_STEPS[flow].map(({ text, icon: Icon }, index) => (
          <li key={text} className={styles.iconStep}>
            <span className={styles.stepIcon} aria-hidden="true">
              <Icon size={ICON_SIZE.xl} />
            </span>
            <span className={styles.stepText}>
              <span className={styles.stepNumber}>{index + 1}.</span> {renderWithBold(t(text))}
            </span>
          </li>
        ))}
      </ol>
      {flow === 'menu' ? <p className={styles.hint}>{t('pwaInstall.guide.ios.menuHint')}</p> : null}
    </ResponsiveDialog>
  );
}

function BrowserGuide({
  open,
  mode,
  onClose,
}: Readonly<{ open: boolean; mode: Exclude<PwaInstallGuideMode, 'ios'>; onClose: () => void }>) {
  const { t } = useTranslation();
  const introId = useId();
  const { copied, copy } = useCopyFeedback();
  const copyKeys = BROWSER_GUIDE_COPY[mode];

  return (
    <ResponsiveDialog
      open={open}
      onClose={onClose}
      size="xs"
      title={t(copyKeys.title)}
      ariaDescribedBy={introId}
      bodyClassName={styles.body}
      footer={
        <ModalActions>
          {mode === 'in_app' ? (
            <Button type="button" variant="primary" onClick={() => copy(window.location.href)}>
              {copied ? t('pwaInstall.copied') : t('pwaInstall.copyLink')}
            </Button>
          ) : (
            <Button type="button" variant="primary" onClick={onClose}>
              {t('common.close')}
            </Button>
          )}
        </ModalActions>
      }
    >
      <p id={introId} className={styles.intro}>
        {t(copyKeys.intro)}
      </p>
      <ol className={styles.steps}>
        {copyKeys.steps.map((key) => (
          <li key={key} className={styles.step}>
            {t(key)}
          </li>
        ))}
      </ol>
    </ResponsiveDialog>
  );
}
