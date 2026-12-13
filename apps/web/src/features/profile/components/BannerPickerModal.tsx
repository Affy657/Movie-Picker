import { useId } from 'react';
import Modal, { ModalBody, ModalFooter } from '@/shared/components/Modal';
import {
  useBannerPicker,
  type BannerPickerOptions,
} from '@/features/profile/components/useBannerPicker';
import styles from './BannerPickerModal.module.css';

type Props = Omit<BannerPickerOptions, 'active'> & { open: boolean };

export default function BannerPickerModal({ open, ...options }: Readonly<Props>) {
  const titleId = `banner-modal-title-${useId()}`;
  const picker = useBannerPicker({ ...options, active: open });

  return (
    <Modal
      open={open}
      onClose={picker.cropping ? picker.closeCrop : picker.close}
      size="md"
      column
      title={picker.title}
      titleId={titleId}
    >
      <ModalBody>{picker.content}</ModalBody>
      {picker.removeAction && (
        <ModalFooter className={styles.footer}>{picker.removeAction}</ModalFooter>
      )}
    </Modal>
  );
}
