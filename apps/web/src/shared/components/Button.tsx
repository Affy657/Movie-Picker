import { forwardRef, type ButtonHTMLAttributes, type MouseEvent, type ReactNode } from 'react';
import clsx from 'clsx';
import Spinner from './Spinner';
import styles from './Button.module.css';

export type ButtonVariant = 'primary' | 'secondary' | 'soft' | 'ghost';

export type ButtonTone = 'default' | 'danger' | 'warning';

export type ButtonSize = 'sm' | 'md' | 'lg';

export type ButtonLayout = 'inline' | 'stacked';

const VARIANT_CLASS: Record<ButtonVariant, string | undefined> = {
  primary: styles.primary,
  secondary: undefined,
  soft: styles.soft,
  ghost: styles.ghost,
};

const TONE_CLASS: Record<ButtonTone, string | undefined> = {
  default: undefined,
  danger: styles.danger,
  warning: styles.warning,
};

const SIZE_CLASS: Record<ButtonSize, string | undefined> = {
  sm: styles.sm,
  md: undefined,
  lg: styles.lg,
};

export function buttonClass({
  variant = 'secondary',
  tone = 'default',
  size = 'md',
  fullWidth = false,
  layout = 'inline',
  className,
}: Readonly<{
  variant?: ButtonVariant;
  tone?: ButtonTone;
  size?: ButtonSize;
  fullWidth?: boolean;
  layout?: ButtonLayout;
  className?: string;
}> = {}): string {
  return clsx(
    styles.btn,
    VARIANT_CLASS[variant],
    TONE_CLASS[tone],
    SIZE_CLASS[size],
    fullWidth && styles.fullWidth,
    layout === 'stacked' && styles.stacked,
    className
  );
}

function ignoreClick(event: MouseEvent<HTMLButtonElement>) {
  event.preventDefault();
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  tone?: ButtonTone;
  size?: ButtonSize;
  fullWidth?: boolean;
  layout?: ButtonLayout;
  loading?: boolean;
  children: ReactNode;
};

const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  {
    variant = 'secondary',
    tone = 'default',
    size = 'md',
    fullWidth = false,
    layout = 'inline',
    loading = false,
    disabled,
    className,
    type = 'button',
    onClick,
    children,
    ...rest
  },
  ref
) {
  const inert = rest['aria-disabled'] === true || rest['aria-disabled'] === 'true';
  return (
    <button
      ref={ref}
      type={type}
      className={buttonClass({ variant, tone, size, fullWidth, layout, className })}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
      onClick={inert ? ignoreClick : onClick}
    >
      {loading ? <Spinner /> : null}
      {children}
    </button>
  );
});

export default Button;
