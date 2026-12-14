import { ArrowLeft } from 'lucide-react';
import { Link } from 'react-router';
import clsx from 'clsx';
import { ICON_SIZE } from './iconSize';
import { hasDescenders } from './opticalNudge';
import { useBackDestination } from '@/shared/navigation/useBackDestination';
import styles from './BackLink.module.css';

type BackLinkProps = {
  children: string;
  className?: string;
  tone?: 'default' | 'onPoster';
} & ({ to: string; onClick?: never } | { onClick: () => void; to?: never });

function BackLinkContent({ label }: Readonly<{ label: string }>) {
  return (
    <>
      <ArrowLeft size={ICON_SIZE.md} aria-hidden />
      <span className={clsx(styles.label, !hasDescenders(label) && styles.labelCaps)}>{label}</span>
    </>
  );
}

function rootClassOf(tone: BackLinkProps['tone'], className: string | undefined): string {
  return clsx(styles.root, tone === 'onPoster' && styles.onPoster, className);
}

function ParentBackLink({
  to,
  children,
  className,
  tone,
}: Readonly<{ to: string; children: string; className?: string; tone: BackLinkProps['tone'] }>) {
  const back = useBackDestination({ to, label: children });
  const rootClass = rootClassOf(tone, className);
  if (back.fromHistory) {
    return (
      <button type="button" className={rootClass} onClick={back.onClick}>
        <BackLinkContent label={back.label} />
      </button>
    );
  }
  return (
    <Link to={to} className={rootClass}>
      <BackLinkContent label={back.label} />
    </Link>
  );
}

export default function BackLink({
  children,
  className,
  tone = 'default',
  to,
  onClick,
}: Readonly<BackLinkProps>) {
  if (to !== undefined) {
    return (
      <ParentBackLink to={to} className={className} tone={tone}>
        {children}
      </ParentBackLink>
    );
  }

  return (
    <button type="button" className={rootClassOf(tone, className)} onClick={onClick}>
      <BackLinkContent label={children} />
    </button>
  );
}
