import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { Bookmark, Check, Globe } from 'lucide-react';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { useTranslation } from '@/shared/i18n';
import { getErrorMessage } from '@/shared/api/apiError';
import Card from '@/shared/components/Card';
import Field from '@/shared/components/Field';
import Toggle from '@/shared/components/Toggle';
import { ICON_SIZE } from '@/shared/components/iconSize';
import sharedStyles from '@/shared/components/SettingsSection.module.css';
import { useCollectionVisibility } from '@/features/library/hooks/useCollectionVisibility';
import type { UserProfile } from '@/features/auth/types';
import { ownProfileDestination } from '@/features/auth/utils/ownProfileDestination';
import AccountSavedChip from './AccountSavedChip';
import ProfileEditFavorites from './ProfileEditFavorites';
import ProfileEditHandle from './ProfileEditHandle';
import ProfileEditPreview from './ProfileEditPreview';
import ProfileEditSection from './ProfileEditSection';
import { useSavedFlash } from './useSavedFlash';
import clsx from 'clsx';
import { forgetProfileDraft, keepProfileDraft, readProfileDraft } from './profileDraftStorage';
import styles from './ProfileEditPage.module.css';

const BIO_MAX_LENGTH = 140;
const BIO_HINT_THRESHOLD = 20;
const AUTOSAVE_DELAY_MS = 800;

type ProfileDraft = {
  displayName: string;
  bio: string;
  isPublic: boolean;
};

function draftOf(user: UserProfile): ProfileDraft {
  return {
    displayName: user.displayName,
    bio: user.bio ?? '',
    isPublic: user.isProfilePublic ?? true,
  };
}

function withUnsavedText(server: ProfileDraft, userId: string): ProfileDraft {
  const unsaved = readProfileDraft(userId);
  return unsaved ? { ...server, ...unsaved } : server;
}

function sameDraft(a: ProfileDraft, b: ProfileDraft): boolean {
  return a.displayName === b.displayName && a.bio === b.bio && a.isPublic === b.isPublic;
}

function unlessEdited<T>(draftValue: T, serverValue: T, incomingValue: T): T {
  return draftValue === serverValue ? incomingValue : draftValue;
}

function keepUnsavedEdits(
  draft: ProfileDraft,
  server: ProfileDraft,
  incoming: ProfileDraft
): ProfileDraft {
  return {
    displayName: unlessEdited(draft.displayName, server.displayName, incoming.displayName),
    bio: unlessEdited(draft.bio, server.bio, incoming.bio),
    isPublic: unlessEdited(draft.isPublic, server.isPublic, incoming.isPublic),
  };
}

function VisibilityRow({
  icon,
  label,
  hint,
  checked,
  onChange,
}: Readonly<{
  icon: ReactNode;
  label: string;
  hint: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}>) {
  const labelId = useId();
  return (
    <div className={sharedStyles.row}>
      {icon}
      <div className={sharedStyles.rowMain}>
        <p id={labelId} className={sharedStyles.rowLabel}>
          {label}
        </p>
        <p className={sharedStyles.rowSub}>{hint}</p>
      </div>
      <Toggle checked={checked} ariaLabelledBy={labelId} onChange={onChange} />
    </div>
  );
}

export default function ProfileEditPage({ user }: Readonly<{ user: UserProfile }>) {
  const { t } = useTranslation();
  const { patchProfile } = useAuth();

  const [draft, setDraft] = useState(() => withUnsavedText(draftOf(user), user.userId));
  const draftRef = useRef(draft);
  const serverDraftRef = useRef(draftOf(user));
  const restoredDraftRef = useRef(!sameDraft(draft, serverDraftRef.current));
  const [nameError, setNameError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, flashSaved] = useSavedFlash();
  const watchlistVisibility = useCollectionVisibility('isWatchlistPublic', flashSaved);
  const watchedVisibility = useCollectionVisibility('isWatchedPublic', flashSaved);
  const visibilityTitleId = useId();
  const ownProfile = ownProfileDestination(user);
  const timerRef = useRef<number | undefined>(undefined);
  const savingRef = useRef(false);
  const pendingRetryRef = useRef(false);

  const replaceDraft = useCallback((next: ProfileDraft) => {
    draftRef.current = next;
    setDraft(next);
  }, []);

  const editDraft = (edit: Partial<ProfileDraft>) => {
    const next = { ...draftRef.current, ...edit };
    replaceDraft(next);
    keepProfileDraft(user.userId, next);
  };

  useEffect(() => {
    const incoming = draftOf(user);
    const merged = keepUnsavedEdits(draftRef.current, serverDraftRef.current, incoming);
    serverDraftRef.current = incoming;
    if (!sameDraft(merged, draftRef.current)) replaceDraft(merged);
  }, [user, replaceDraft]);

  useEffect(() => () => globalThis.clearTimeout(timerRef.current), []);

  const flush = useCallback(async () => {
    globalThis.clearTimeout(timerRef.current);
    const sent = draftRef.current;
    const trimmedName = sent.displayName.trim();
    if (!trimmedName) {
      setNameError(t('profile.edit.nameRequired'));
      return;
    }
    setNameError(null);

    const server = serverDraftRef.current;
    const bioTrimmed = sent.bio.trim();
    const bioChanged = bioTrimmed !== server.bio.trim();
    const nameChanged = trimmedName !== server.displayName;
    const publicChanged = sent.isPublic !== server.isPublic;
    if (!nameChanged && !bioChanged && !publicChanged) return;
    if (savingRef.current) {
      pendingRetryRef.current = true;
      return;
    }

    savingRef.current = true;
    try {
      setSaveError(null);
      const updated = await patchProfile({
        displayName: trimmedName,
        ...(bioChanged ? { bio: bioTrimmed } : {}),
        isProfilePublic: sent.isPublic,
      });
      serverDraftRef.current = draftOf(updated);
      if (sameDraft(draftRef.current, sent)) {
        replaceDraft(serverDraftRef.current);
        forgetProfileDraft();
      }
      flashSaved();
    } catch (err) {
      setSaveError(getErrorMessage(err, t('profile.settings.fallbackError')));
    } finally {
      savingRef.current = false;
      if (pendingRetryRef.current) {
        pendingRetryRef.current = false;
        void flush();
      }
    }
  }, [patchProfile, flashSaved, t, replaceDraft]);

  useEffect(() => {
    if (!restoredDraftRef.current) return;
    restoredDraftRef.current = false;
    void flush();
  }, [flush]);

  const scheduleSave = () => {
    globalThis.clearTimeout(timerRef.current);
    timerRef.current = globalThis.setTimeout(() => void flush(), AUTOSAVE_DELAY_MS);
  };

  const { displayName, bio, isPublic } = draft;
  const bioCharsLeft = BIO_MAX_LENGTH - bio.length;
  const showBioHint = bioCharsLeft <= BIO_HINT_THRESHOLD;
  const errorMsg = nameError ?? saveError;

  return (
    <>
      <div className={sharedStyles.panelHead}>
        <h2 id="account-profile-heading" className={sharedStyles.panelHeading}>
          {t('auth.account.profileTitle')}
        </h2>
        {ownProfile.isPublicProfile && (
          <Link to={ownProfile.path} className={styles.publicLink}>
            {t('profile.settings.viewMyProfile')}
          </Link>
        )}
        <AccountSavedChip visible={saved} />
      </div>

      <Card padding="none" elevation="sm" className={clsx(sharedStyles.card, styles.profileCard)}>
        <ProfileEditPreview user={user} displayName={displayName} bio={bio} onSaved={flashSaved} />

        {errorMsg && (
          <p id="profile-displayName-error" className="error" role="alert">
            {errorMsg}
          </p>
        )}

        <ProfileEditSection title={t('profile.edit.identity')}>
          <div className={styles.identityRow}>
            <Field label={t('profile.edit.name')} htmlFor="profile-displayName">
              {({ id }) => (
                <input
                  id={id}
                  type="text"
                  className="input"
                  autoComplete="nickname"
                  value={displayName}
                  onChange={(e) => {
                    editDraft({ displayName: e.target.value });
                    scheduleSave();
                  }}
                  onBlur={() => void flush()}
                  required
                  maxLength={80}
                  aria-describedby={nameError ? 'profile-displayName-error' : undefined}
                />
              )}
            </Field>
            <ProfileEditHandle user={user} onSaved={flashSaved} />
          </div>
          <div>
            <Field label={t('profile.settings.bioLabel')} htmlFor="profile-bio">
              {({ id }) => (
                <textarea
                  id={id}
                  className="input"
                  value={bio}
                  onChange={(e) => {
                    editDraft({ bio: e.target.value });
                    scheduleSave();
                  }}
                  onBlur={() => void flush()}
                  maxLength={BIO_MAX_LENGTH}
                  rows={2}
                  aria-describedby={showBioHint ? 'profile-bio-hint' : undefined}
                />
              )}
            </Field>
            {showBioHint && (
              <p id="profile-bio-hint" className="hint" aria-live="polite">
                {t('profile.settings.bioHint', { count: String(bioCharsLeft) })}
              </p>
            )}
          </div>
        </ProfileEditSection>

        <ProfileEditFavorites user={user} onSaved={flashSaved} />
      </Card>

      <Card
        as="section"
        aria-labelledby={visibilityTitleId}
        padding="none"
        elevation="sm"
        className={sharedStyles.card}
      >
        <h3 id={visibilityTitleId} className={sharedStyles.cardTitle}>
          <span>{t('profile.edit.visibility')}</span>
        </h3>
        <VisibilityRow
          icon={<Globe size={ICON_SIZE.lg} aria-hidden className={sharedStyles.rowIcon} />}
          label={t('profile.settings.visibilityLabel')}
          hint={t('auth.account.profileVisibilityShortHint')}
          checked={isPublic}
          onChange={(checked) => {
            editDraft({ isPublic: checked });
            void flush();
          }}
        />
        <VisibilityRow
          icon={<Bookmark size={ICON_SIZE.lg} aria-hidden className={sharedStyles.rowIcon} />}
          label={t('auth.account.watchlistVisibilityLabel')}
          hint={t('auth.account.watchlistVisibilityHint')}
          checked={watchlistVisibility.isPublic}
          onChange={watchlistVisibility.change}
        />
        <VisibilityRow
          icon={<Check size={ICON_SIZE.lg} aria-hidden className={sharedStyles.rowIcon} />}
          label={t('auth.account.watchedVisibilityLabel')}
          hint={t('auth.account.watchedVisibilityHint')}
          checked={watchedVisibility.isPublic}
          onChange={watchedVisibility.change}
        />
        {(watchlistVisibility.error ?? watchedVisibility.error) && (
          <p className={`error ${sharedStyles.cardError}`} role="alert">
            {watchlistVisibility.error ?? watchedVisibility.error}
          </p>
        )}
      </Card>
    </>
  );
}
