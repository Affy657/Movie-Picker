import { useEffect } from 'react';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { useAvatarPicker } from '@/features/auth/components/useAvatarPicker';
import { useAvatarPhotoActions } from '@/features/auth/hooks/useAvatarPhotoActions';
import type { UserProfile } from '@/features/auth/types';
import Avatar from '@/shared/components/Avatar';
import { isAvatarPhotoId } from '@/shared/utils/avatar';
import styles from './OnboardingSteps.module.css';

const stayOnTheStep = () => undefined;

export default function PhotoStep({
  user,
  onBusyChange,
}: Readonly<{ user: UserProfile; onBusyChange: (busy: boolean) => void }>) {
  const { patchProfile } = useAuth();
  const { uploadPhoto, deletePhoto } = useAvatarPhotoActions();
  const picker = useAvatarPicker({
    active: true,
    currentAvatarId: user.avatarId,
    photoAvatarId: user.avatarPhotoId ?? null,
    generatedAvatarId: user.generatedAvatarId ?? '',
    pseudo: user.displayName,
    currentFrame: user.avatarFrame ?? null,
    onSelect: async (id) => {
      await patchProfile(isAvatarPhotoId(id) ? { useAvatarPhoto: true } : { avatarId: id });
    },
    onUploadPhoto: uploadPhoto,
    onDeletePhoto: deletePhoto,
    onClose: stayOnTheStep,
    inPage: true,
  });

  const { busy } = picker;
  useEffect(() => onBusyChange(busy), [busy, onBusyChange]);

  return (
    <div className={styles.stack}>
      {picker.cropping ? (
        <h2 className={styles.subTitle}>{picker.title}</h2>
      ) : (
        <div className={styles.bigAvatar}>
          <Avatar
            avatarId={user.avatarId}
            pseudo={user.displayName}
            size="xl"
            frame={user.avatarFrame}
            priority
          />
        </div>
      )}
      <div>{picker.content}</div>
    </div>
  );
}
