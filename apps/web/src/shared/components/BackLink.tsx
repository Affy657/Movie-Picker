import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import clsx from 'clsx';
import { ICON_SIZE } from './iconSize';
import { hasDescenders } from './opticalNudge';
import styles from './BackLink.module.css';

type BackLinkProps = {
  children: string;
  className?: string;
  tone?: 'default' | 'onPoster';
} & ({ to: string; onClick?: never } | { onClick: () => void; to?: never });

export default function BackLink({
  children,
  className,
  tone = 'default',
  to,
  onClick,
}: Readonly<BackLinkProps>) {
  const rootClass = clsx(styles.root, tone === 'onPoster' && styles.onPoster, className);
  const content = (
    <>
      <ArrowLeft size={ICON_SIZE.md} aria-hidden />
      <span className={clsx(styles.label, !hasDescenders(children) && styles.labelCaps)}>
        {children}
      </span>
    </>
  );

  if (to !== undefined) {
    return (
      <Link to={to} className={rootClass}>
        {content}
      </Link>
    );
  }

  return (
    <button type="button" className={rootClass} onClick={onClick}>
      {content}
    </button>
  );
}
