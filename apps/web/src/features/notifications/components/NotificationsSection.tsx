import { useCallback, useEffect, useId, useState } from 'react';
import clsx from 'clsx';
import { AlertTriangle, Bell, BellOff } from 'lucide-react';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { usePushNotifications } from '@/features/notifications/hooks/usePushNotifications';
import {
  fetchNotificationPreferences,
  patchNotificationPreferences,
  type NotificationTypeKey,
} from '@/features/notifications/api/notificationsApi';
import { useTranslation, type TranslationKey } from '@/shared/i18n';
import {
  isIosRuntime,
  isStandaloneRuntime,
  usePwaInstallClick,
} from '@/shared/hooks/usePwaInstall';
import InstallPwaDialog from '@/shared/components/InstallPwaDialog';
import Button from '@/shared/components/Button';
import Card from '@/shared/components/Card';
import Toggle from '@/shared/components/Toggle';
import ToggleRow from '@/shared/components/ToggleRow';
import { getErrorMessage } from '@/shared/api/apiError';
import sharedStyles from '@/shared/components/SettingsSection.module.css';
import styles from './NotificationsSection.module.css';
import { ICON_SIZE } from '@/shared/components/iconSize';

const PREF_LABEL_KEYS: Readonly<Record<NotificationTypeKey, TranslationKey>> = {
  participantjoined: 'notifications.prefParticipantJoined',
  movieadded: 'notifications.prefMovieAdded',
  moviepicked: 'notifications.prefMoviePicked',
  moviepickedmanually: 'notifications.prefMoviePickedManually',
  eventdeleted: 'notifications.prefEventDeleted',
  eventdatechanged: 'notifications.prefEventDateChanged',
  eventpending: 'notifications.prefEventPending',
  eventreminder1h: 'notifications.prefEventReminder1h',
  eventreminder24h: 'notifications.prefEventReminder24h',
  ratingreminder: 'notifications.prefRatingReminder',
  eventinvitation: 'notifications.prefEventInvitation',
  listinvitation: 'notifications.prefListInvitation',
  groupinvitation: 'notifications.prefGroupInvitation',
  groupnight: 'notifications.prefGroupNight',
  grouppoll: 'notifications.prefGroupPoll',
  streamingarrival: 'notifications.prefStreamingArrival',
  yearreview: 'notifications.prefYearReview',
  removedfromevent: 'notifications.prefRemovedFromEvent',
  hostrolereceived: 'notifications.prefHostRoleReceived',
  newfollower: 'notifications.prefNewFollower',
  letterboxdreconciliationpending: 'notifications.prefLetterboxdReconciliationPending',
  photoreported: 'notifications.prefPhotoReported',
  notificationfailed: 'notifications.prefNotificationFailed',
  accountcreated: 'notifications.prefAccountCreated',
  moderationemailfailed: 'notifications.prefModerationEmailFailed',
};

interface PrefGroup {
  legendKey: TranslationKey;
  types: ReadonlyArray<NotificationTypeKey>;
}

const PREF_GROUPS: readonly PrefGroup[] = [
  {
    legendKey: 'notifications.groupEvents',
    types: [
      'participantjoined',
      'movieadded',
      'moviepicked',
      'moviepickedmanually',
      'eventdeleted',
      'eventdatechanged',
      'eventpending',
      'groupnight',
      'grouppoll',
      'streamingarrival',
      'removedfromevent',
      'hostrolereceived',
    ],
  },
  {
    legendKey: 'notifications.groupReminders',
    types: ['eventreminder1h', 'eventreminder24h', 'ratingreminder', 'yearreview'],
  },
  {
    legendKey: 'notifications.groupSocial',
    types: [
      'eventinvitation',
      'listinvitation',
      'groupinvitation',
      'newfollower',
      'letterboxdreconciliationpending',
    ],
  },
];

const ADMIN_PREF_GROUP: PrefGroup = {
  legendKey: 'notifications.groupAdmin',
  types: ['photoreported', 'notificationfailed', 'accountcreated', 'moderationemailfailed'],
};

function NotificationsUnsupported() {
  const { t } = useTranslation();
  const install = usePwaInstallClick('notifications');
  const needsHomeScreen = isIosRuntime() && !isStandaloneRuntime();

  if (!needsHomeScreen)
    return <p className={clsx('hint', styles.unsupported)}>{t('notifications.unsupported')}</p>;

  return (
    <div className={styles.unsupportedIos}>
      <p className="hint">{t('notifications.unsupportedIos')}</p>
      {install.shouldShow ? (
        <Button type="button" size="sm" onClick={() => void install.onClick()}>
          {t('pwaInstall.trigger')}
        </Button>
      ) : null}
      {install.guideOpen ? (
        <InstallPwaDialog open mode={install.guideMode} onClose={install.closeGuide} />
      ) : null}
    </div>
  );
}

type Preferences = Record<NotificationTypeKey, boolean>;
type PreferenceUpdate = { type: NotificationTypeKey; enabled: boolean };

function preferencesOf(list: ReadonlyArray<PreferenceUpdate>): Preferences {
  return Object.fromEntries(list.map((p) => [p.type, p.enabled])) as Preferences;
}

function isEnabled(prefs: Preferences, type: NotificationTypeKey): boolean {
  return prefs[type] ?? true;
}

function PreferenceGroup({
  group,
  prefs,
  saving,
  onChange,
}: Readonly<{
  group: PrefGroup;
  prefs: Preferences;
  saving: boolean;
  onChange: (updates: PreferenceUpdate[]) => void;
}>) {
  const { t } = useTranslation();
  const titleId = useId();
  const countId = useId();
  const enabledCount = group.types.filter((type) => isEnabled(prefs, type)).length;

  return (
    <Card
      as="section"
      aria-labelledby={titleId}
      padding="none"
      elevation="sm"
      className={sharedStyles.card}
    >
      <div className={sharedStyles.groupHead}>
        <div className={sharedStyles.rowMain}>
          <h3 id={titleId} className={sharedStyles.groupTitle}>
            {t(group.legendKey)}
          </h3>
          <p id={countId} className={sharedStyles.rowSub}>
            {t('notifications.groupCount', {
              count: String(enabledCount),
              total: String(group.types.length),
            })}
          </p>
        </div>
        <Toggle
          checked={enabledCount > 0}
          ariaLabelledBy={titleId}
          ariaDescribedBy={countId}
          disabled={saving}
          onChange={(enabled) => onChange(group.types.map((type) => ({ type, enabled })))}
        />
      </div>
      {group.types.map((type) => (
        <ToggleRow
          key={type}
          title={t(PREF_LABEL_KEYS[type])}
          checked={isEnabled(prefs, type)}
          disabled={saving}
          onChange={(enabled) => onChange([{ type, enabled }])}
          className={sharedStyles.toggleRow}
        />
      ))}
    </Card>
  );
}

export default function NotificationsSection({ onSaved }: Readonly<{ onSaved?: () => void }> = {}) {
  const { t } = useTranslation();
  const {
    supported,
    permission,
    subscribed,
    loading: pushLoading,
    error: pushError,
    subscribe,
    unsubscribe,
  } = usePushNotifications();
  const { user } = useAuth();

  const [prefs, setPrefs] = useState<Preferences | null>(null);
  const [saving, setSaving] = useState(false);
  const [prefsError, setPrefsError] = useState<string | null>(null);

  useEffect(() => {
    fetchNotificationPreferences()
      .then((res) => setPrefs(preferencesOf(res.preferences)))
      .catch((err) => setPrefsError(getErrorMessage(err, t('notifications.prefsLoadError'))));
  }, [t]);

  const savePreferences = useCallback(
    async (updates: PreferenceUpdate[]) => {
      setSaving(true);
      try {
        const updated = await patchNotificationPreferences(updates);
        setPrefs(preferencesOf(updated.preferences));
        setPrefsError(null);
        onSaved?.();
      } catch (err) {
        setPrefsError(getErrorMessage(err, t('notifications.prefsSaveError')));
      } finally {
        setSaving(false);
      }
    },
    [t, onSaved]
  );

  const togglePush = () => {
    if (subscribed) void unsubscribe();
    else void subscribe();
  };

  return (
    <>
      {pushError && (
        <p className="error" role="alert">
          {pushError}
        </p>
      )}

      {prefsError && (
        <p className="error" role="alert">
          {prefsError}
        </p>
      )}

      {supported ? (
        <Card padding="none" elevation="sm" className={sharedStyles.card}>
          <div className={clsx(sharedStyles.row, sharedStyles.noDivider)}>
            {subscribed ? (
              <Bell size={ICON_SIZE.lg} aria-hidden className={sharedStyles.rowIcon} />
            ) : (
              <BellOff size={ICON_SIZE.lg} aria-hidden className={sharedStyles.rowIcon} />
            )}
            <div className={sharedStyles.rowMain}>
              <p className={sharedStyles.rowLabel}>
                {subscribed ? t('notifications.enabledLabel') : t('notifications.disabledLabel')}
              </p>
            </div>
            <Toggle
              checked={subscribed}
              disabled={pushLoading || permission === 'denied'}
              onChange={togglePush}
              ariaLabel={
                subscribed ? t('notifications.disableButton') : t('notifications.enableButton')
              }
            />
          </div>
          {permission === 'denied' && (
            <div className={clsx(sharedStyles.attention, sharedStyles.cardAttention)}>
              <AlertTriangle size={ICON_SIZE.sm} aria-hidden />
              <span className={sharedStyles.attentionText}>
                {t('notifications.permissionDenied')}
              </span>
            </div>
          )}
        </Card>
      ) : (
        <NotificationsUnsupported />
      )}

      {prefs &&
        (user?.isAdmin ? [...PREF_GROUPS, ADMIN_PREF_GROUP] : PREF_GROUPS).map((group) => (
          <PreferenceGroup
            key={group.legendKey}
            group={group}
            prefs={prefs}
            saving={saving}
            onChange={(updates) => void savePreferences(updates)}
          />
        ))}
    </>
  );
}
