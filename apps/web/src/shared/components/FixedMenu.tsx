import { useCallback, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import clsx from 'clsx';
import { MenuPanel } from '@/shared/components/Menu';
import { useClickOutside } from '@/shared/hooks/useClickOutside';
import { fixedPopoverStyle, useFixedPopover } from '@/shared/hooks/useFixedPopover';
import { useMenuFocus } from '@/shared/hooks/useMenuFocus';
import styles from './FixedMenu.module.css';

export default function FixedMenu({
  ariaLabel,
  triggerContent,
  triggerAriaLabel,
  triggerTitle,
  triggerClassName,
  orientation,
  panelClassName,
  children,
}: Readonly<{
  ariaLabel: string;
  triggerContent: ReactNode;
  triggerAriaLabel: string;
  triggerTitle?: string;
  triggerClassName?: string | ((open: boolean) => string);
  orientation?: 'vertical' | 'horizontal';
  panelClassName?: string;
  children: (close: () => void) => ReactNode;
}>) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const dismiss = useCallback(() => setOpen(false), []);
  const close = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);
  useClickOutside([triggerRef, panelRef], dismiss, open, {
    closeOnFocusLeave: true,
    returnFocusTo: triggerRef,
  });
  const position = useFixedPopover(open, triggerRef, panelRef);
  useMenuFocus(open && position !== null, panelRef, triggerRef);

  return (
    <>
      <button
        type="button"
        ref={triggerRef}
        className={
          typeof triggerClassName === 'function' ? triggerClassName(open) : triggerClassName
        }
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={triggerAriaLabel}
        title={triggerTitle}
      >
        {triggerContent}
      </button>
      {open
        ? createPortal(
            <MenuPanel
              ref={panelRef}
              id={menuId}
              ariaLabel={ariaLabel}
              anchored={false}
              orientation={orientation}
              className={clsx(styles.panel, panelClassName)}
              data-placement={position?.placement}
              style={fixedPopoverStyle(position)}
            >
              {children(close)}
            </MenuPanel>,
            document.body
          )
        : null}
    </>
  );
}
