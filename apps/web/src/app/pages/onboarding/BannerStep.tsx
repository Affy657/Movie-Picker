import { useEffect } from 'react';
import { useBannerPicker } from '@/features/profile/components/useBannerPicker';
import { useBannerActions } from '@/features/profile/hooks/useBannerActions';
import type { UserProfile } from '@/features/auth/types';
import Avatar from '@/shared/components/Avatar';
import { posterImageSrc } from '@/shared/utils/posterUrl';
import styles from './OnboardingSteps.module.css';

const stayOnTheStep = () => undefined;

export default function BannerStep({
  user,
  onBusyChange,
}: Readonly<{ user: UserProfile; onBusyChange: (busy: boolean) => void }>) {
  const actions = useBannerActions();
  const banner = user.banner ?? null;
  const picker = useBannerPicker({
    active: true,
    banner,
    photoUrl: user.bannerPhotoUrl ?? null,
    onChoose: actions.chooseBanner,
    onRemove: actions.removeBanner,
    onUploadPhoto: actions.uploadBannerPhoto,
    onDeletePhoto: actions.deleteBannerPhoto,
    onClose: stayOnTheStep,
  });

  const { busy } = picker;
  useEffect(() => onBusyChange(busy), [busy, onBusyChange]);

  return (
    <div className={styles.stack}>
      {picker.cropping ? (
        <h2 className={styles.subTitle}>{picker.title}</h2>
      ) : (
        <div className={styles.profilePreview}>
          <div className={styles.previewBanner}>
            {banner && (
              <img
                src={posterImageSrc(banner.imageUrl)}
                alt=""
                decoding="async"
                className={styles.previewBannerImage}
              />
            )}
          </div>
          <div className={styles.previewIdentity}>
            <Avatar
              avatarId={user.avatarId}
              pseudo={user.displayName}
              size="lg"
              frame={user.avatarFrame}
            />
            <div className={styles.previewNames}>
              <p className={styles.previewName}>{user.displayName}</p>
              <p className={styles.previewHandle}>@{user.handle}</p>
            </div>
          </div>
        </div>
      )}
      <div>{picker.content}</div>
      {picker.removeAction && <div className={styles.removeRow}>{picker.removeAction}</div>}
    </div>
  );
}
