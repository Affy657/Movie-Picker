import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from '@/shared/i18n';
import { isAvatarPhotoId } from '@/shared/utils/avatar';
import { ApiError } from '@/shared/api/apiError';
import ConfirmDialog from '@/shared/components/ConfirmDialog';
import { TabPanel, Tabs } from '@/shared/components/Tabs';
import type { AvatarFrameId } from '@/shared/components/AvatarFrameRing';
import AvatarCharactersPanel from '@/features/auth/components/AvatarCharactersPanel';
import AvatarPhotoPanel from '@/features/auth/components/AvatarPhotoPanel';
import AvatarFramePanel from '@/features/auth/components/AvatarFramePanel';
import AvatarPhotoCropper from '@/features/auth/components/AvatarPhotoCropper';
import { apiReasonMessage, usePhotoUpload } from '@/features/auth/hooks/usePhotoUpload';
import {
  AVATAR_PHOTO_MAX_BYTES,
  AVATAR_PHOTO_MIN_SIDE,
  loadAvatarPhoto,
  renderAvatarPhoto,
  type AvatarPhotoFileError,
} from '@/features/auth/utils/avatarPhotoFile';
import type { Rect } from '@/features/auth/utils/avatarPhotoCrop';
import styles from './AvatarPickerModal.module.css';

type Category = 'characters' | 'photo' | 'frame';

const TOO_MANY_REQUESTS = 429;
const BYTES_PER_MEGABYTE = 1024 * 1024;

const FILE_ERROR_KEYS = {
  tooLarge: 'auth.account.avatarPhotoTooLarge',
  unsupported: 'auth.account.avatarPhotoUnsupported',
  tooSmall: 'auth.account.avatarPhotoTooSmall',
} as const satisfies Record<AvatarPhotoFileError, string>;

export type AvatarPickerOptions = {
  active: boolean;
  currentAvatarId: string;
  photoAvatarId: string | null;
  generatedAvatarId: string;
  pseudo?: string;
  currentFrame?: AvatarFrameId | null;
  onSelect: (id: string) => Promise<void>;
  onUploadPhoto: (photo: Blob) => Promise<void>;
  onDeletePhoto: () => Promise<void>;
  onClose: () => void;
  inPage?: boolean;
};

function initialCategory(currentAvatarId: string): Category {
  return isAvatarPhotoId(currentAvatarId) ? 'photo' : 'characters';
}

export type AvatarPicker = {
  title: string;
  cropping: boolean;
  busy: boolean;
  closeCrop: () => void;
  close: () => void;
  content: ReactNode;
};

export function useAvatarPicker({
  active,
  currentAvatarId,
  photoAvatarId,
  generatedAvatarId,
  pseudo = '',
  currentFrame = null,
  onSelect,
  onUploadPhoto,
  onDeletePhoto,
  onClose,
  inPage = false,
}: Readonly<AvatarPickerOptions>): AvatarPicker {
  const { t } = useTranslation();
  const reactId = useId();
  const tabsId = `avatar-category-${reactId}`;

  const [category, setCategory] = useState<Category>(() => initialCategory(currentAvatarId));
  const [browsedAvatarId, setBrowsedAvatarId] = useState<string | null>(null);
  const [selectError, setSelectError] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [selecting, setSelecting] = useState(false);

  function fileErrorMessage(reason: AvatarPhotoFileError): string {
    return t(FILE_ERROR_KEYS[reason], {
      max: AVATAR_PHOTO_MAX_BYTES / BYTES_PER_MEGABYTE,
      min: AVATAR_PHOTO_MIN_SIDE,
    });
  }

  const photo = usePhotoUpload({
    open: active,
    load: loadAvatarPhoto,
    fileErrorMessage,
    onDeletePhoto,
    deleteFailedMessage: t('auth.account.avatarPhotoDeleteFailed'),
  });

  const photoIsActive = photoAvatarId !== null && currentAvatarId === photoAvatarId;
  const selectedAvatarId = browsedAvatarId ?? currentAvatarId;

  function closeCrop() {
    photo.closeCrop();
    setUploadError(null);
  }

  async function handleSelect(id: string) {
    setBrowsedAvatarId(null);
    setSelectError(null);
    setSelecting(true);
    try {
      await onSelect(id);
      onClose();
    } catch (error) {
      setSelectError(apiReasonMessage(error) ?? t('auth.account.avatarSaveError'));
    } finally {
      setSelecting(false);
    }
  }

  async function handleConfirm(rect: Rect) {
    if (!photo.cropPhoto) return;
    setSaving(true);
    setUploadError(null);
    try {
      await onUploadPhoto(await renderAvatarPhoto(photo.cropPhoto.image, rect));
      closeCrop();
      onClose();
    } catch (error) {
      setUploadError(
        ApiError.is(error) && error.code === TOO_MANY_REQUESTS
          ? t('auth.account.avatarPhotoRateLimited')
          : (apiReasonMessage(error) ?? t('auth.account.avatarPhotoUploadFailed'))
      );
    } finally {
      setSaving(false);
    }
  }

  function deleteMessage(): string {
    if (!photoIsActive) return t('auth.account.avatarPhotoDeleteInactive');
    return generatedAvatarId
      ? t('auth.account.avatarPhotoDeleteBackToAvatar')
      : t('auth.account.avatarPhotoDeleteBackToInitials');
  }

  function handleClose() {
    closeCrop();
    setBrowsedAvatarId(null);
    onClose();
  }

  return {
    title: photo.cropPhoto ? t('auth.account.avatarPhotoCropTitle') : t('auth.account.avatarLabel'),
    cropping: photo.cropPhoto !== null,
    busy: saving || selecting || photo.cropPhoto !== null,
    closeCrop,
    close: handleClose,
    content: (
      <>
        {photo.cropPhoto ? (
          <AvatarPhotoCropper
            photo={photo.cropPhoto}
            saving={saving}
            error={uploadError}
            onCancel={closeCrop}
            onConfirm={(rect) => void handleConfirm(rect)}
          />
        ) : (
          <>
            <Tabs
              idBase={tabsId}
              variant="pill"
              className={styles.tabs}
              ariaLabel={t('auth.account.avatarLabel')}
              active={category}
              onChange={setCategory}
              tabs={[
                { key: 'characters', label: t('auth.account.avatarCategoryCharacters') },
                { key: 'photo', label: t('auth.account.avatarCategoryPhoto') },
                ...(inPage ? [] : [{ key: 'frame' as const, label: t('auth.account.frames.tab') }]),
              ]}
            />

            <TabPanel idBase={tabsId} tabKey="characters" active={category === 'characters'}>
              <AvatarCharactersPanel
                selectedAvatarId={selectedAvatarId}
                onBrowse={setBrowsedAvatarId}
                onSelect={(id) => void handleSelect(id)}
                withShortcuts={!inPage}
              />
            </TabPanel>

            <TabPanel idBase={tabsId} tabKey="photo" active={category === 'photo'}>
              <AvatarPhotoPanel
                photoAvatarId={photoAvatarId}
                selected={photoIsActive}
                error={photo.panelError}
                onChooseFile={(file) => void photo.handleFile(file)}
                onSelectPhoto={(id) => void handleSelect(id)}
                onDeleteRequest={photo.askToDelete}
              />
            </TabPanel>

            {!inPage && (
              <TabPanel idBase={tabsId} tabKey="frame" active={category === 'frame'}>
                <AvatarFramePanel
                  avatarId={currentAvatarId}
                  pseudo={pseudo}
                  currentFrame={currentFrame}
                />
              </TabPanel>
            )}

            {selectError && (
              <p role="alert" className={`${styles.error} ${styles.selectError}`}>
                {selectError}
              </p>
            )}
          </>
        )}

        <ConfirmDialog
          open={photo.confirmingDelete}
          title={t('auth.account.avatarPhotoDeleteTitle')}
          message={deleteMessage()}
          confirmLabel={t('auth.account.avatarPhotoDeleteConfirm')}
          confirmTone="danger"
          loading={photo.deleting}
          onConfirm={() => void photo.handleDelete()}
          onCancel={photo.cancelDelete}
          testId="avatar-photo-delete"
        />
      </>
    ),
  };
}
