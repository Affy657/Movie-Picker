import type { ReactNode, RefObject } from 'react';
import clsx from 'clsx';
import { SlidersHorizontal } from 'lucide-react';
import SearchField from '@/shared/components/SearchField';
import SortControl, { type SortOption } from '@/features/movies/components/SortControl';
import styles from './ListToolbar.module.css';
import Button from '@/shared/components/Button';
import LinkButton from '@/shared/components/LinkButton';
import Card from '@/shared/components/Card';
import { ICON_SIZE } from '@/shared/components/iconSize';
import CountBadge from '@/shared/components/CountBadge';

export type { SortOption };

export function filtersToggleFor(filtersPanelId: string): RefObject<HTMLElement | null> {
  return {
    get current() {
      return document.querySelector<HTMLElement>(
        `[data-filters-toggle][aria-controls="${filtersPanelId}"]`
      );
    },
  };
}

function ToolbarFrame({
  appearance,
  children,
}: Readonly<{ appearance: 'card' | 'plain'; children: ReactNode }>) {
  if (appearance === 'plain') {
    return <div className={clsx(styles.toolbar, styles.plain)}>{children}</div>;
  }
  return (
    <Card padding="none" elevation="sm" className={styles.toolbar}>
      {children}
    </Card>
  );
}

function Divider({ hiddenOnPhone }: Readonly<{ hiddenOnPhone: boolean }>) {
  return (
    <span
      className={clsx(styles.divider, hiddenOnPhone && styles.slotDivider)}
      aria-hidden="true"
    />
  );
}

function ToolbarSearch({
  aside,
  ...field
}: Readonly<{
  aside?: ReactNode;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  ariaLabel: string;
}>) {
  const searchField = <SearchField className={styles.searchWrap} {...field} />;
  if (!aside) return searchField;
  return (
    <div className={styles.searchRow}>
      {searchField}
      {aside}
    </div>
  );
}

export interface ListToolbarProps<TSortKey extends string> {
  search: string;
  onSearchChange: (value: string) => void;
  searchLabel: string;
  searchPlaceholder: string;
  filtersOpen?: boolean;
  onToggleFilters?: () => void;
  filtersPanelId?: string;
  filtersToggleAriaLabel?: string;
  filtersLabel?: string;
  activeFilterCount?: number;
  sortOptions: SortOption<TSortKey>[];
  sortBy: TSortKey;
  sortDir: 'asc' | 'desc';
  onSetSort: (key: TSortKey) => void;
  sortLabel: string;
  sortMenuAriaLabel: string;
  sortDirectionAscLabel: string;
  sortDirectionDescLabel: string;
  isFiltered: boolean;
  resultCountText: string;
  clearAllLabel: string;
  onClearAll: () => void;
  isMobile: boolean;
  hideSort?: boolean;
  beforeSort?: ReactNode;
  trailing?: ReactNode;
  appearance?: 'card' | 'plain';
  searchAside?: ReactNode;
  hideSearch?: boolean;
}

export default function ListToolbar<TSortKey extends string>({
  search,
  onSearchChange,
  searchLabel,
  searchPlaceholder,
  filtersOpen,
  onToggleFilters,
  filtersPanelId,
  filtersToggleAriaLabel,
  filtersLabel,
  activeFilterCount = 0,
  sortOptions,
  sortBy,
  sortDir,
  onSetSort,
  sortLabel,
  sortMenuAriaLabel,
  sortDirectionAscLabel,
  sortDirectionDescLabel,
  isFiltered,
  resultCountText,
  clearAllLabel,
  onClearAll,
  isMobile,
  hideSort = false,
  beforeSort,
  trailing,
  appearance = 'card',
  searchAside,
  hideSearch = false,
}: Readonly<ListToolbarProps<TSortKey>>) {
  return (
    <ToolbarFrame appearance={appearance}>
      {hideSearch ? null : (
        <ToolbarSearch
          aside={searchAside}
          value={search}
          onChange={onSearchChange}
          placeholder={searchPlaceholder}
          ariaLabel={searchLabel}
        />
      )}

      <div className={styles.bottomRow}>
        {onToggleFilters ? (
          <>
            <Button
              variant={activeFilterCount > 0 || filtersOpen ? 'soft' : 'secondary'}
              className={styles.filterBtn}
              onClick={onToggleFilters}
              aria-expanded={filtersOpen}
              aria-controls={filtersPanelId}
              aria-label={filtersToggleAriaLabel}
              data-filters-toggle
            >
              <SlidersHorizontal size={ICON_SIZE.md} aria-hidden />
              {filtersLabel}
              {activeFilterCount > 0 && <CountBadge value={activeFilterCount} aria-hidden="true" />}
            </Button>

            {beforeSort || !hideSort ? <Divider hiddenOnPhone={!!beforeSort} /> : null}
          </>
        ) : null}

        {beforeSort ? (
          <>
            {beforeSort}
            {hideSort ? null : <Divider hiddenOnPhone />}
          </>
        ) : null}

        {hideSort ? null : (
          <SortControl
            sortOptions={sortOptions}
            sortBy={sortBy}
            sortDir={sortDir}
            onSetSort={onSetSort}
            sortLabel={sortLabel}
            sortMenuAriaLabel={sortMenuAriaLabel}
            sortDirectionAscLabel={sortDirectionAscLabel}
            sortDirectionDescLabel={sortDirectionDescLabel}
            isMobile={isMobile || appearance === 'plain'}
          />
        )}

        {isFiltered || trailing ? (
          <div className={styles.end}>
            {isFiltered ? (
              <span className={styles.resultCount}>
                {resultCountText}
                <LinkButton size="sm" onClick={onClearAll}>
                  {clearAllLabel}
                </LinkButton>
              </span>
            ) : null}

            {trailing ? <span className={styles.trailing}>{trailing}</span> : null}
          </div>
        ) : null}
      </div>
    </ToolbarFrame>
  );
}
