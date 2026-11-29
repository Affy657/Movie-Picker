import { useState, type ReactNode } from 'react';
import { ChevronDown, ListChecks, ListPlus, Plus } from 'lucide-react';
import Button from '@/shared/components/Button';
import InlineError from '@/shared/components/InlineError';
import Sheet from '@/shared/components/Sheet';
import Spinner from '@/shared/components/Spinner';
import {
  MenuCheckboxItem,
  MenuItem,
  MenuLabel,
  MenuPanel,
  MenuSeparator,
} from '@/shared/components/Menu';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useIsMobile } from '@/shared/hooks/useIsMobile';
import { useMenuState } from '@/shared/hooks/useMenuState';
import { useTranslation, type Translate } from '@/shared/i18n';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import type { GroupWatchlistSummary } from '@/features/events/api/groupWatchlistApi';
import { useGroupWatchlistMembershipToggle } from '@/features/events/hooks/useGroupWatchlist';
import type { MovieListItemBody, MovieListSummary } from '@/features/library/api/listsApi';
import ListFormDialog from '@/features/library/components/ListFormDialog';
import { useListMembershipToggle } from '@/features/library/hooks/useLists';
import { listCountLabel } from '@/features/library/utils/listCount';
import { listCompanionLabel } from '@/features/library/utils/listMembers';
import styles from './AddToListMenu.module.css';

function triggerLabel(count: number, t: Translate): string {
  if (count === 0) return t('lists.addTo.trigger');
  if (count === 1) return t('lists.addTo.inOne');
  return t('lists.addTo.inMany', { count });
}

function listDescription(
  list: MovieListSummary,
  viewerId: string | undefined,
  t: Translate
): string {
  return [listCountLabel(list.itemCount, t), listCompanionLabel(list, viewerId, t)]
    .filter(Boolean)
    .join(', ');
}

function groupListDescription(group: GroupWatchlistSummary, t: Translate): string {
  if (group.itemCount === 0) return t('groups.watchlist.menuEmpty');
  return `${t('groups.watchlist.name')}, ${listCountLabel(group.itemCount, t)}`;
}

function GroupChoices({
  groups,
  onToggle,
  t,
}: Readonly<{
  groups: GroupWatchlistSummary[];
  onToggle: (groupId: string) => void;
  t: Translate;
}>) {
  if (groups.length === 0) return null;
  return (
    <>
      <MenuSeparator />
      <MenuLabel>{t('groups.watchlist.menuHeading')}</MenuLabel>
      {groups.map((group) => (
        <MenuCheckboxItem
          key={group.groupId}
          checked={group.containsMovie}
          onChange={() => onToggle(group.groupId)}
          description={groupListDescription(group, t)}
        >
          {group.groupName}
        </MenuCheckboxItem>
      ))}
    </>
  );
}

function ListChoices({
  membership,
  onCreate,
  t,
}: Readonly<{
  membership: Membership;
  onCreate: () => void;
  t: Translate;
}>) {
  const { user } = useAuth();
  const { lists, groups, toggle, toggleGroup } = membership;
  return (
    <>
      {lists.map((list) => (
        <MenuCheckboxItem
          key={list.id}
          checked={list.containsMovie}
          onChange={() => toggle(list.id)}
          description={listDescription(list, user?.userId, t)}
        >
          {list.name}
        </MenuCheckboxItem>
      ))}
      <GroupChoices groups={groups} onToggle={toggleGroup} t={t} />
      <MenuSeparator />
      <MenuItem
        icon={<Plus aria-hidden size={ICON_SIZE.md} />}
        aria-haspopup="dialog"
        onClick={onCreate}
      >
        {t('lists.addTo.newList')}
      </MenuItem>
    </>
  );
}

function MenuStatus({
  isLoading,
  isError,
  error,
  onRetry,
  t,
}: Readonly<{
  isLoading: boolean;
  isError: boolean;
  error: string | null;
  onRetry: () => void;
  t: Translate;
}>) {
  if (isLoading) {
    return (
      <output className={styles.status}>
        <Spinner />
        <span className="visually-hidden">{t('lists.addTo.loading')}</span>
      </output>
    );
  }
  if (isError) {
    return (
      <InlineError
        message={t('lists.addTo.loadError')}
        retryLabel={t('lists.addTo.retry')}
        onRetry={onRetry}
      />
    );
  }
  if (error) {
    return (
      <p className={styles.error} role="alert">
        {error}
      </p>
    );
  }
  return null;
}

function useMemberships(item: MovieListItemBody) {
  const { user } = useAuth();
  const lists = useListMembershipToggle(item, true);
  const groups = useGroupWatchlistMembershipToggle(item, !!user);
  return {
    lists: lists.lists,
    groups: groups.groups,
    isLoading: lists.isLoading || groups.isLoading,
    isError: lists.isError,
    count: lists.count + groups.count,
    error: lists.error ?? groups.error,
    toggle: lists.toggle,
    toggleGroup: groups.toggle,
    retry: lists.retry,
  };
}

type Membership = ReturnType<typeof useMemberships>;

function hasChoices(membership: Membership): boolean {
  return membership.lists.length > 0 || membership.groups.length > 0;
}

interface ListsControlProps {
  membership: Membership;
  title: string;
  label: ReactNode;
  variant: (open: boolean) => 'soft' | 'secondary';
  disabled: boolean;
  fullWidth: boolean;
  onCreate: () => void;
}

function membershipReady(membership: Membership): boolean {
  return !membership.isLoading && !membership.isError;
}

function MobileListsSheet({
  membership,
  title,
  label,
  variant,
  disabled,
  fullWidth,
  onCreate,
}: Readonly<ListsControlProps>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const ready = membershipReady(membership);
  const hasLists = hasChoices(membership);
  const offerCreate = ready && !hasLists;
  const create = () => {
    setOpen(false);
    onCreate();
  };
  return (
    <>
      <Button
        variant={variant(open)}
        fullWidth={fullWidth}
        disabled={disabled}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {label}
      </Button>
      <Sheet
        open={open}
        title={title}
        onClose={() => setOpen(false)}
        footer={
          <Button
            variant="primary"
            fullWidth
            aria-haspopup={offerCreate ? 'dialog' : undefined}
            onClick={offerCreate ? create : () => setOpen(false)}
          >
            {offerCreate ? t('lists.addTo.emptyCta') : t('lists.addTo.done')}
          </Button>
        }
      >
        <MenuStatus
          isLoading={membership.isLoading}
          isError={membership.isError}
          error={membership.error}
          onRetry={membership.retry}
          t={t}
        />
        {offerCreate ? <p className={styles.empty}>{t('lists.addTo.emptyMessage')}</p> : null}
        {ready && hasLists ? (
          <MenuPanel ariaLabel={title} anchored={false} embedded>
            <ListChoices membership={membership} onCreate={create} t={t} />
          </MenuPanel>
        ) : null}
      </Sheet>
    </>
  );
}

function DesktopListsMenu({
  membership,
  title,
  label,
  variant,
  disabled,
  onCreate,
}: Readonly<ListsControlProps>) {
  const { t } = useTranslation();
  const menu = useMenuState({ align: 'left' });
  const ready = membershipReady(membership);
  const hasLists = hasChoices(membership);
  const create = () => {
    menu.close();
    onCreate();
  };
  return (
    <div ref={menu.containerRef} className={styles.container}>
      <Button {...menu.triggerProps} variant={variant(menu.open)} disabled={disabled}>
        {label}
      </Button>
      {menu.open ? (
        <MenuPanel {...menu.panelProps} ariaLabel={title} className={styles.panel}>
          <MenuLabel>{title}</MenuLabel>
          <MenuStatus
            isLoading={membership.isLoading}
            isError={membership.isError}
            error={membership.error}
            onRetry={membership.retry}
            t={t}
          />
          {ready && hasLists ? (
            <ListChoices membership={membership} onCreate={create} t={t} />
          ) : null}
          {ready && !hasLists ? (
            <>
              <p className={styles.empty}>{t('lists.addTo.emptyMessage')}</p>
              <MenuItem
                icon={<Plus aria-hidden size={ICON_SIZE.md} />}
                aria-haspopup="dialog"
                onClick={create}
              >
                {t('lists.addTo.emptyCta')}
              </MenuItem>
            </>
          ) : null}
        </MenuPanel>
      ) : null}
    </div>
  );
}

interface AddToListMenuProps {
  item: MovieListItemBody;
  disabled?: boolean;
  fullWidth?: boolean;
}

export default function AddToListMenu({
  item,
  disabled = false,
  fullWidth = false,
}: Readonly<AddToListMenuProps>) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const [createOpen, setCreateOpen] = useState(false);
  const membership = useMemberships(item);
  const { count } = membership;
  const Icon = count > 0 ? ListChecks : ListPlus;
  const Control = isMobile ? MobileListsSheet : DesktopListsMenu;

  return (
    <>
      <Control
        membership={membership}
        title={t('lists.addTo.title')}
        label={
          <>
            <Icon aria-hidden size={ICON_SIZE.md} />
            {triggerLabel(count, t)}
            <ChevronDown aria-hidden size={ICON_SIZE.sm} />
          </>
        }
        variant={(open) => (count > 0 || open ? 'soft' : 'secondary')}
        disabled={disabled}
        fullWidth={fullWidth}
        onCreate={() => setCreateOpen(true)}
      />
      {createOpen ? (
        <ListFormDialog
          mode="createAndAdd"
          item={item}
          knownLists={membership.lists}
          onClose={() => setCreateOpen(false)}
          onSaved={() => setCreateOpen(false)}
        />
      ) : null}
    </>
  );
}
