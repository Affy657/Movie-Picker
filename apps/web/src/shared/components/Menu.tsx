import { forwardRef, type HTMLAttributes, type KeyboardEvent } from 'react';
import { Link } from 'react-router';
import clsx from 'clsx';
import { Check, ChevronDown } from 'lucide-react';
import { useMenuState } from '@/shared/hooks/useMenuState';
import type { MenuPlacementPreference } from '@/shared/hooks/useMenuVerticalFit';
import styles from './Menu.module.css';
import { hasDescenders } from './opticalNudge';
import { buttonClass, buttonLabelClass } from './Button';
import { ICON_SIZE } from '@/shared/components/iconSize';

const ENABLED_ITEM_SELECTOR = [
  '[role="menuitem"]:not([disabled])',
  '[role="menuitemradio"]:not([disabled])',
  '[role="menuitemcheckbox"]:not([disabled])',
].join(', ');
type MenuOrientation = 'vertical' | 'horizontal';

const STEP_KEYS: Record<MenuOrientation, { next: string; previous: string }> = {
  vertical: { next: 'ArrowDown', previous: 'ArrowUp' },
  horizontal: { next: 'ArrowRight', previous: 'ArrowLeft' },
};

function nextItemIndex(
  key: string,
  current: number,
  count: number,
  orientation: MenuOrientation
): number | null {
  const steps = STEP_KEYS[orientation];
  switch (key) {
    case steps.next:
      return (current + 1) % count;
    case steps.previous:
      return current < 0 ? count - 1 : (current - 1 + count) % count;
    case 'Home':
      return 0;
    case 'End':
      return count - 1;
    default:
      return null;
  }
}

function moveMenuFocus(
  panel: HTMLElement,
  event: KeyboardEvent<HTMLElement>,
  orientation: MenuOrientation
): void {
  const items = Array.from(panel.querySelectorAll<HTMLElement>(ENABLED_ITEM_SELECTOR));
  if (items.length === 0) return;
  const next = nextItemIndex(
    event.key,
    items.indexOf(document.activeElement as HTMLElement),
    items.length,
    orientation
  );
  if (next === null) return;
  event.preventDefault();
  items[next]?.focus();
}

type MenuPanelProps = Omit<HTMLAttributes<HTMLDivElement>, 'role' | 'aria-label'> & {
  ariaLabel: string;
  anchored?: boolean;
  embedded?: boolean;
  orientation?: MenuOrientation;
  children: React.ReactNode;
};

export const MenuPanel = forwardRef<HTMLDivElement, MenuPanelProps>(function MenuPanel(
  {
    ariaLabel,
    anchored = true,
    embedded = false,
    orientation = 'vertical',
    className,
    onKeyDown,
    children,
    ...rest
  },
  ref
) {
  return (
    <div
      {...rest}
      ref={ref}
      role="menu"
      aria-label={ariaLabel}
      aria-orientation={orientation === 'horizontal' ? orientation : undefined}
      tabIndex={-1}
      className={clsx(
        styles.panel,
        anchored && styles.anchored,
        embedded && styles.embedded,
        className
      )}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        moveMenuFocus(event.currentTarget, event, orientation);
      }}
    >
      {children}
    </div>
  );
});

export function MenuLabel({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div className={styles.label}>{children}</div>;
}

export function MenuSeparator() {
  return <hr className={styles.separator} />;
}

interface MenuProps {
  triggerLabel: string;
  triggerIcon?: React.ReactNode;
  triggerClassName?: string;
  panelAriaLabel: string;
  panelClassName?: string;
  align?: 'left' | 'right';
  placement?: MenuPlacementPreference;
  children: (close: () => void) => React.ReactNode;
}

export default function Menu({
  triggerLabel,
  triggerIcon,
  triggerClassName,
  panelAriaLabel,
  panelClassName,
  align,
  placement,
  children,
}: Readonly<MenuProps>) {
  const menu = useMenuState({ align, placement });

  return (
    <div ref={menu.containerRef} className={styles.container}>
      <button
        {...menu.triggerProps}
        type="button"
        className={clsx(
          buttonClass({ variant: menu.open ? 'soft' : 'secondary', size: 'sm' }),
          triggerClassName
        )}
      >
        {triggerIcon}
        <span className={buttonLabelClass(triggerLabel)}>{triggerLabel}</span>
        <ChevronDown size={ICON_SIZE.sm} aria-hidden />
      </button>

      {menu.open ? (
        <MenuPanel {...menu.panelProps} ariaLabel={panelAriaLabel} className={panelClassName}>
          {children(menu.close)}
        </MenuPanel>
      ) : null}
    </div>
  );
}

export type MenuItemTone = 'default' | 'danger';

interface MenuItemProps {
  icon?: React.ReactNode;
  children: React.ReactNode;
  onClick?: () => void;
  href?: string;
  to?: string;
  external?: boolean;
  selected?: boolean;
  tone?: MenuItemTone;
  disabled?: boolean;
  ariaLabel?: string;
  title?: string;
  trailing?: React.ReactNode;
  'aria-haspopup'?: 'dialog' | 'menu';
}

function itemLabelClassName(children: React.ReactNode): string {
  const capsOnly = typeof children === 'string' && !hasDescenders(children);
  return clsx(styles.itemLabel, capsOnly && styles.itemLabelCaps);
}

export function MenuItem({
  icon,
  children,
  onClick,
  href,
  to,
  external = false,
  selected,
  tone = 'default',
  disabled = false,
  ariaLabel,
  title,
  trailing,
  'aria-haspopup': ariaHasPopup,
}: Readonly<MenuItemProps>) {
  const className = clsx(
    styles.item,
    selected && styles.itemSelected,
    tone === 'danger' && styles.itemDanger
  );
  const content = (
    <>
      {icon ? <span className={styles.itemIcon}>{icon}</span> : null}
      <span className={itemLabelClassName(children)}>{children}</span>
      {trailing}
      {selected ? <Check size={ICON_SIZE.sm} aria-hidden className={styles.itemCheck} /> : null}
    </>
  );

  if (to && !disabled) {
    return (
      <Link
        role="menuitem"
        className={className}
        to={to}
        onClick={onClick}
        aria-label={ariaLabel}
        title={title}
      >
        {content}
      </Link>
    );
  }

  if (href && !disabled) {
    return (
      <a
        role="menuitem"
        className={className}
        href={href}
        onClick={onClick}
        target={external ? '_blank' : undefined}
        rel={external ? 'noopener noreferrer' : undefined}
        aria-label={ariaLabel}
        title={title}
      >
        {content}
      </a>
    );
  }

  const isChoice = selected !== undefined;

  return (
    <button
      type="button"
      role={isChoice ? 'menuitemradio' : 'menuitem'}
      aria-checked={isChoice ? selected : undefined}
      className={className}
      onClick={onClick}
      disabled={disabled}
      aria-haspopup={ariaHasPopup}
      aria-label={ariaLabel}
      title={title}
    >
      {content}
    </button>
  );
}

interface MenuCheckboxItemProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: React.ReactNode;
  description?: React.ReactNode;
  disabled?: boolean;
}

export function MenuCheckboxItem({
  checked,
  onChange,
  children,
  description,
  disabled = false,
}: Readonly<MenuCheckboxItemProps>) {
  return (
    <button
      type="button"
      role="menuitemcheckbox"
      aria-checked={checked}
      className={clsx(styles.item, styles.checkboxItem)}
      onClick={() => onChange(!checked)}
      disabled={disabled}
    >
      <span className={clsx(styles.checkbox, checked && styles.checkboxChecked)} aria-hidden>
        {checked ? <Check size={ICON_SIZE.xs} /> : null}
      </span>
      <span className={styles.checkboxText}>
        <span className={styles.checkboxLabel}>{children}</span>
        {description ? <span className={styles.checkboxDescription}>{description}</span> : null}
      </span>
    </button>
  );
}

export type MenuChoiceOption<T extends string> = {
  value: T;
  label: string;
  content: React.ReactNode;
};

interface MenuChoiceRowProps<T extends string> {
  label: string;
  icon?: React.ReactNode;
  options: ReadonlyArray<MenuChoiceOption<T>>;
  value: T;
  onChange: (value: T) => void;
}

export function MenuChoiceRow<T extends string>({
  label,
  icon,
  options,
  value,
  onChange,
}: Readonly<MenuChoiceRowProps<T>>) {
  return (
    <fieldset aria-label={label} className={styles.choiceRow}>
      {icon}
      <span className={clsx(styles.itemLabel, styles.choiceLabel)} aria-hidden="true">
        {label}
      </span>
      <span className={styles.choices}>
        {options.map((option) => {
          const checked = option.value === value;
          return (
            <button
              key={option.value}
              type="button"
              role="menuitemradio"
              aria-checked={checked}
              aria-label={option.label}
              title={option.label}
              className={clsx(styles.choice, checked && styles.choiceChecked)}
              onClick={() => onChange(option.value)}
            >
              {option.content}
            </button>
          );
        })}
      </span>
    </fieldset>
  );
}
