import { useId, useState } from 'react';
import clsx from 'clsx';
import { ChevronLeft, Euro, Film, PlayCircle, Tag } from 'lucide-react';
import type { WatchProviderOffer } from '@/shared/types/movie';
import { useTranslation, type Translate } from '@/shared/i18n';
import { pluralizeCount } from '@/shared/i18n/pluralizeCount';
import { isSafeTmdbLogoUrl, tmdbLogoSrcForUi } from '@/shared/utils/tmdbLogo';
import { safeTmdbWatchHref } from '@/shared/utils/tmdbWatchPage';
import { distinctProviderOffers } from '@/features/movies/utils/distinctProviderOffers';
import styles from './WatchProviderChips.module.css';
import { ICON_SIZE } from '@/shared/components/iconSize';

function monetizationLabel(t: Translate, type: string): string {
  switch (type) {
    case 'flatrate':
      return t('movies.watchProviders.typeFlatrate');
    case 'rent':
      return t('movies.watchProviders.typeRent');
    case 'buy':
      return t('movies.watchProviders.typeBuy');
    default:
      return type;
  }
}

export const TYPE_ORDER = ['flatrate', 'rent', 'buy'] as const;
const KNOWN_TYPES = new Set<string>(TYPE_ORDER);

export function ModeIcon({ type, size }: Readonly<{ type: string; size: number }>) {
  switch (type) {
    case 'flatrate':
      return <PlayCircle aria-hidden size={size} />;
    case 'rent':
      return <Tag aria-hidden size={size} />;
    case 'buy':
      return <Euro aria-hidden size={size} />;
    default:
      return <Film aria-hidden size={size} />;
  }
}

interface WatchProviderChipsProps {
  providers: WatchProviderOffer[];
  className?: string;
  variant?: 'default' | 'compact';
  watchPageUrl?: string | null;
  maxVisible?: number;
  onMoreClick?: () => void;
  separators?: boolean;
  chipMaxWidth?: string;
  showTypeIcon?: boolean;
  labelStyle?: 'icon' | 'text';
  directHref?: (provider: WatchProviderOffer) => string | null;
}

type OverflowToggleProps = {
  expanded: boolean;
  hidden: number;
  controls: string;
  onMoreClick?: () => void;
  onToggle: () => void;
  t: Translate;
};

function OverflowToggle({
  expanded,
  hidden,
  controls,
  onMoreClick,
  onToggle,
  t,
}: Readonly<OverflowToggleProps>) {
  const label = expanded
    ? t('movies.watchProviders.showLessAria')
    : pluralizeCount(
        hidden,
        'movies.watchProviders.showMoreAriaOne',
        'movies.watchProviders.showMoreAria',
        t
      );

  return (
    <button
      type="button"
      className={styles.more}
      onClick={onMoreClick ?? onToggle}
      aria-expanded={onMoreClick ? undefined : expanded}
      aria-controls={onMoreClick ? undefined : controls}
      aria-label={label}
    >
      {expanded ? <ChevronLeft aria-hidden size={ICON_SIZE.sm} /> : `+${hidden}`}
    </button>
  );
}

type GroupLabelProps = {
  type: string;
  label: string;
  labelStyle: 'icon' | 'text';
  showTypeIcon: boolean;
  compact: boolean;
};

function GroupLabel({ type, label, labelStyle, showTypeIcon, compact }: Readonly<GroupLabelProps>) {
  if (labelStyle === 'text') {
    return (
      <dt className={styles.labelText}>
        <ModeIcon type={type} size={ICON_SIZE.sm} />
        <span>{label}</span>
      </dt>
    );
  }
  if (!showTypeIcon) return null;
  return (
    <dt className={styles.label} aria-label={label} title={label}>
      <ModeIcon type={type} size={compact ? ICON_SIZE.md : ICON_SIZE.lg} />
    </dt>
  );
}

export default function WatchProviderChips({
  providers: offers,
  className,
  variant = 'default',
  watchPageUrl,
  maxVisible,
  onMoreClick,
  separators = false,
  chipMaxWidth,
  showTypeIcon = true,
  labelStyle = 'icon',
  directHref,
}: Readonly<WatchProviderChipsProps>) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const rootId = useId();
  const providers = distinctProviderOffers(offers);
  if (!providers.length) return null;
  const compact = variant === 'compact';
  const rootClass = clsx(styles.root, compact && styles.compact, className);
  const rootStyle = chipMaxWidth
    ? ({ '--chip-max-width': chipMaxWidth } as React.CSSProperties)
    : undefined;
  const safeWatchHref = safeTmdbWatchHref(watchPageUrl);

  const groups = [
    ...TYPE_ORDER.map((type) => ({
      type: type as string,
      items: providers.filter((p) => p.type === type),
    })),
    { type: 'other', items: providers.filter((p) => !KNOWN_TYPES.has(p.type)) },
  ].filter((g) => g.items.length > 0);

  const collapsed = !!maxVisible && !expanded;

  const renderChip = (p: WatchProviderOffer) => {
    const hasLogo = isSafeTmdbLogoUrl(p.logoPath);
    const typeStr = monetizationLabel(t, p.type);
    const ariaStatic = t('movies.watchProviders.chipAria', { provider: p.name, type: typeStr });
    const direct = directHref?.(p) ?? null;
    const ariaLink = direct
      ? t('movies.watchProviders.chipDirectAria', { provider: p.name })
      : t('movies.watchProviders.chipLinkAria', { provider: p.name, type: typeStr });

    const chipInner =
      hasLogo && p.logoPath ? (
        <img src={tmdbLogoSrcForUi(p.logoPath)} alt="" className={styles.logoImg} loading="lazy" />
      ) : (
        <span className={styles.providerName}>{p.name}</span>
      );

    const providerClass = clsx(
      styles.provider,
      hasLogo ? styles.providerLogo : styles.providerText
    );
    const href = direct ?? safeWatchHref;
    const key = `${p.providerId}-${p.type}`;

    return href ? (
      <a
        key={key}
        href={href}
        className={clsx(providerClass, styles.providerLink)}
        aria-label={ariaLink}
        title={hasLogo ? p.name : undefined}
        target="_blank"
        rel="noreferrer noopener"
      >
        {chipInner}
      </a>
    ) : (
      <span
        key={key}
        className={providerClass}
        role="img"
        aria-label={ariaStatic}
        title={hasLogo ? p.name : undefined}
      >
        {chipInner}
      </span>
    );
  };

  return (
    <dl
      className={rootClass}
      id={rootId}
      style={rootStyle}
      aria-label={t('movies.watchProviders.listAria')}
    >
      {groups.map((g, i) => {
        const label = monetizationLabel(t, g.type);
        const hadOverflow = !!maxVisible && g.items.length > maxVisible;
        const limited = collapsed && maxVisible ? g.items.slice(0, maxVisible) : g.items;
        const hidden = g.items.length - limited.length;
        return (
          <div
            key={g.type}
            className={clsx(
              styles.group,
              labelStyle === 'text' && styles.groupStacked,
              separators && i > 0 && styles.groupSep
            )}
          >
            <GroupLabel
              type={g.type}
              label={label}
              labelStyle={labelStyle}
              showTypeIcon={showTypeIcon}
              compact={compact}
            />
            <dd className={styles.logos}>
              {limited.map(renderChip)}
              {hadOverflow ? (
                <OverflowToggle
                  expanded={expanded}
                  hidden={hidden}
                  controls={rootId}
                  onMoreClick={onMoreClick}
                  onToggle={() => setExpanded((v) => !v)}
                  t={t}
                />
              ) : null}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
