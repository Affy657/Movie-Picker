import Modal from '@/shared/components/Modal';
import { useTranslation } from '@/shared/i18n';
import presentationVideo from './media/presentation.mp4';
import presentationPoster from './media/presentation-poster.jpg';
import styles from './PresentationVideoDialog.module.css';

export default function PresentationVideoDialog({
  open,
  onClose,
}: Readonly<{ open: boolean; onClose: () => void }>) {
  const { t } = useTranslation();
  return (
    <Modal
      open={open}
      onClose={onClose}
      size="2xl"
      surface="media"
      title={t('home.visitor.videoTitle')}
    >
      {open ? (
        <div className={styles.frame}>
          <video
            className={styles.video}
            src={presentationVideo}
            poster={presentationPoster}
            controls
            autoPlay
            muted
            playsInline
            preload="metadata"
          />
        </div>
      ) : null}
    </Modal>
  );
}
