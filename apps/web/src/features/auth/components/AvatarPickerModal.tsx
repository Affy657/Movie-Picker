import { useId } from 'react';
import Modal, { ModalBody } from '@/shared/components/Modal';
import {
  useAvatarPicker,
  type AvatarPickerOptions,
} from '@/features/auth/components/useAvatarPicker';

type Props = Omit<AvatarPickerOptions, 'active'> & { open: boolean };

export default function AvatarPickerModal({ open, ...options }: Readonly<Props>) {
  const titleId = `avatar-modal-title-${useId()}`;
  const picker = useAvatarPicker({ ...options, active: open });

  return (
    <Modal
      open={open}
      onClose={picker.cropping ? picker.closeCrop : picker.close}
      size="lg"
      column
      title={picker.title}
      titleId={titleId}
    >
      <ModalBody>{picker.content}</ModalBody>
    </Modal>
  );
}
