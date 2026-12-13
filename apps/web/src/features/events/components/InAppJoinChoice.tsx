import { useTranslation } from '@/shared/i18n';
import { useCopyFeedback } from '@/shared/hooks/useCopyFeedback';
import {
  buildSystemBrowserOpenUrl,
  inAppBrowserAppName,
  systemBrowserOf,
} from '@/shared/utils/inAppBrowser';
import Button, { buttonClass } from '@/shared/components/Button';
import styles from './JoinForm.module.css';

export function useSystemBrowserName(): string {
  const { t } = useTranslation();
  const browser = systemBrowserOf(navigator.userAgent);
  return t(`guest.browsers.${browser ?? 'other'}`);
}

export default function InAppJoinChoice({
  invitation,
  pageUrl,
  onStayHere,
}: Readonly<{ invitation: string; pageUrl: string; onStayHere: () => void }>) {
  const { t } = useTranslation();
  const { copied, copy } = useCopyFeedback();
  const browser = useSystemBrowserName();
  const app = inAppBrowserAppName(navigator.userAgent);
  const openUrl = buildSystemBrowserOpenUrl(pageUrl, navigator.userAgent);

  return (
    <>
      <p className={styles.invitation}>{invitation}</p>
      <p className={styles.intro}>
        {app
          ? t('events.join.inApp.description', { app, browser })
          : t('events.join.inApp.descriptionUnnamed', { browser })}
      </p>
      <div className={styles.actions}>
        {openUrl ? (
          <a className={buttonClass({ variant: 'primary', fullWidth: true })} href={openUrl}>
            {t('events.join.inApp.open', { browser })}
          </a>
        ) : null}
        <Button type="button" fullWidth onClick={() => void copy(pageUrl)} aria-live="polite">
          {copied ? t('events.join.inApp.copied') : t('events.join.inApp.copyLink')}
        </Button>
        <Button type="button" variant="ghost" fullWidth onClick={onStayHere}>
          {t('events.join.inApp.joinHere')}
        </Button>
      </div>
    </>
  );
}
