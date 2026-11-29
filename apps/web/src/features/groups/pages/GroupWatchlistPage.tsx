import { useMemo, useState } from 'react';
import { useParams } from 'react-router';
import { ListPlus, Users } from 'lucide-react';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { getErrorMessage, isNotFoundError } from '@/shared/api/apiError';
import { pageTitle } from '@/shared/hooks/useDocumentTitle';
import { useNoindexPage } from '@/shared/hooks/usePageSeo';
import { toAddTitleBody } from '@/shared/utils/titleSummary';
import { useTranslation } from '@/shared/i18n';
import { ROUTES } from '@/app/routes';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import type { GroupWatchlist, GroupWatchlistItem } from '@/features/events/api/groupWatchlistApi';
import {
  useAddGroupWatchlistItem,
  useGroupWatchlist,
  useRemoveGroupWatchlistItem,
} from '@/features/events/hooks/useGroupWatchlist';
import ListMoviesPage from '@/features/library/components/ListMoviesPage';
import ListNotFound from '@/features/library/components/ListNotFound';
import { useListItemsView } from '@/features/library/hooks/useListItemsView';
import { useWatchlistToggle } from '@/features/library/hooks/useWatchlistToggle';
import { listCountLabel, withWatchedCount } from '@/features/library/utils/listCount';
import { watchedPercent } from '@/features/library/utils/listProgress';
import { itemContributor } from '@/features/library/utils/listMembers';
import { listPageLabels } from '@/features/library/utils/listPageLabels';
import { ADD_FILM_ON_ARRIVAL } from '@/features/groups/components/GroupWatchlist';
import { useArrivalFlag } from '@/features/groups/hooks/useArrivalFlag';

function canRemove(list: GroupWatchlist | undefined, viewerId: string | undefined) {
  return (item: GroupWatchlistItem) =>
    list?.role === 'owner' || (!!viewerId && item.addedBy?.userId === viewerId);
}

export default function GroupWatchlistPage() {
  const { t } = useTranslation();
  const { groupId = '' } = useParams();
  const { user } = useAuth();
  const addOnArrival = useArrivalFlag(ADD_FILM_ON_ARRIVAL);
  const query = useGroupWatchlist(groupId, { enabled: !!user });
  const list = query.data;
  const name = t('groups.watchlist.name');
  useNoindexPage(
    pageTitle(list ? `${name}, ${list.groupName}` : name),
    ROUTES.groupWatchlist(groupId)
  );

  const watchlistToggle = useWatchlistToggle(!!user);
  const addItem = useAddGroupWatchlistItem();
  const removeItem = useRemoveGroupWatchlistItem();
  const [removeError, setRemoveError] = useState<string | null>(null);
  const { items, watchedCount, isWatched } = useListItemsView(list);
  const viewerId = user?.userId;
  const contributor = useMemo(
    () => ({
      columnLabel: t('lists.members.addedByColumn'),
      of: (entry: GroupWatchlistItem) => itemContributor(entry.addedBy, viewerId, t),
    }),
    [viewerId, t]
  );

  if (query.isError && isNotFoundError(query.error)) {
    return (
      <ListNotFound
        title={t('groups.page.notFoundTitle')}
        message={t('groups.page.notFoundMessage')}
        back={{ to: ROUTES.groups, label: t('groups.page.back') }}
      />
    );
  }

  return (
    <ListMoviesPage
      title={list ? name : null}
      subtitle={list ? withWatchedCount(listCountLabel(items.length, t), watchedCount, t) : null}
      items={items}
      isLoading={query.isPending}
      isError={query.isError}
      storageScope="list"
      storageListId={`group-${groupId}`}
      randomPick={{ historyKey: 'groupList.randomPick', source: 'list' }}
      emptyIcon={<ListPlus aria-hidden size={ICON_SIZE['3xl']} />}
      labels={{
        ...listPageLabels(
          name,
          { title: t('groups.watchlist.emptyTitle'), message: t('groups.watchlist.emptyMessage') },
          t
        ),
        addPanelTitle: t('lists.page.addPanelTitle', { name }),
      }}
      header={{
        back: list ? { to: ROUTES.group(groupId), label: list.groupName } : undefined,
        coverIcon: <Users size={ICON_SIZE.lg} />,
        progress: watchedPercent(watchedCount, items.length),
      }}
      card={{
        inWatchlist: (entry) => watchlistToggle.has(entry),
        isWatched,
        showListBadge: true,
        contributor,
        canRemove: canRemove(list, viewerId),
        onToggleWatchlist: (entry) => watchlistToggle.toggle(entry),
        remove: {
          label: t('lists.page.removeFromList'),
          ariaLabel: (title) => t('lists.page.removeFromListFor', { title }),
          onSelect: (entry) => {
            setRemoveError(null);
            removeItem.mutate(
              { groupId, tmdbId: entry.tmdbId, mediaType: entry.mediaType },
              {
                onError: (error) =>
                  setRemoveError(getErrorMessage(error, t('lists.page.removeError'))),
              }
            );
          },
        },
        error: removeError ?? watchlistToggle.error,
      }}
      onAddItem={async (item) => {
        await addItem.mutateAsync({ groupId, item: toAddTitleBody(item) });
      }}
      addPanelOpenOnArrival={addOnArrival}
    />
  );
}
