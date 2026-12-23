import { ArrowUpDown, ChevronDown } from 'lucide-react';
import { buttonClass } from '@/shared/components/Button';
import IconButton from '@/shared/components/IconButton';
import { MenuItem, MenuLabel, MenuPanel, MenuSeparator } from '@/shared/components/Menu';
import SearchField from '@/shared/components/SearchField';
import { Tabs } from '@/shared/components/Tabs';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useIsMobile } from '@/shared/hooks/useIsMobile';
import { useMenuState } from '@/shared/hooks/useMenuState';
import { useTranslation } from '@/shared/i18n';
import {
  ADMIN_ACCOUNT_SEARCH_MAX_LENGTH,
  type AdminAccountAge,
  type AdminAccountKind,
  type AdminAccountsPage,
  type AdminAccountSort,
} from './adminApi';
import styles from './AdminPage.module.css';

const KINDS: readonly AdminAccountKind[] = ['all', 'members', 'guests', 'suspended'];
const AGES: readonly AdminAccountAge[] = ['all', '30d', '7d'];
const SORTS: readonly AdminAccountSort[] = ['newest', 'last_seen'];

type OrderMenuProps = {
  sort: AdminAccountSort;
  onSort: (sort: AdminAccountSort) => void;
  createdWithin: AdminAccountAge;
  onCreatedWithin: (age: AdminAccountAge) => void;
};

function OrderMenu({ sort, onSort, createdWithin, onCreatedWithin }: Readonly<OrderMenuProps>) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const menu = useMenuState({ align: 'right' });
  const filtered = createdWithin !== 'all';
  const sortLabel = t(`admin.accounts.sort.${sort}`);
  const label = filtered
    ? t('admin.accounts.sortAndAge', {
        sort: sortLabel,
        age: t(`admin.accounts.created.${createdWithin}`),
      })
    : sortLabel;

  return (
    <div ref={menu.containerRef} className={styles.orderMenu}>
      {isMobile ? (
        <IconButton {...menu.triggerProps} ariaLabel={label}>
          <ArrowUpDown size={ICON_SIZE.lg} aria-hidden />
        </IconButton>
      ) : (
        <button
          {...menu.triggerProps}
          type="button"
          className={buttonClass({ variant: menu.open || filtered ? 'soft' : 'secondary' })}
        >
          <ArrowUpDown size={ICON_SIZE.md} aria-hidden />
          <span>{label}</span>
          <ChevronDown size={ICON_SIZE.sm} aria-hidden />
        </button>
      )}
      {menu.open ? (
        <MenuPanel {...menu.panelProps} ariaLabel={t('admin.accounts.orderMenuLabel')}>
          <MenuLabel>{t('admin.accounts.sortLabel')}</MenuLabel>
          {SORTS.map((order) => (
            <MenuItem
              key={order}
              selected={order === sort}
              onClick={() => {
                onSort(order);
                menu.close();
              }}
            >
              {t(`admin.accounts.sort.${order}`)}
            </MenuItem>
          ))}
          <MenuSeparator />
          <MenuLabel>{t('admin.accounts.createdLabel')}</MenuLabel>
          {AGES.map((age) => (
            <MenuItem
              key={age}
              selected={age === createdWithin}
              onClick={() => {
                onCreatedWithin(age);
                menu.close();
              }}
            >
              {t(`admin.accounts.created.${age}`)}
            </MenuItem>
          ))}
        </MenuPanel>
      ) : null}
    </div>
  );
}

type AdminAccountsToolbarProps = OrderMenuProps & {
  idBase: string;
  kind: AdminAccountKind;
  onKind: (kind: AdminAccountKind) => void;
  counts: AdminAccountsPage['counts'] | undefined;
  search: string;
  onSearch: (search: string) => void;
};

export default function AdminAccountsToolbar({
  idBase,
  kind,
  onKind,
  counts,
  search,
  onSearch,
  ...order
}: Readonly<AdminAccountsToolbarProps>) {
  const { t } = useTranslation();
  return (
    <div className={styles.tools}>
      <Tabs
        idBase={idBase}
        className={styles.accountTabs}
        ariaLabel={t('admin.accounts.title')}
        active={kind}
        onChange={onKind}
        tabs={KINDS.map((option) => ({
          key: option,
          label: t(`admin.accounts.kinds.${option}`),
          badge: counts?.[option],
        }))}
      />
      <div className={styles.searchRow}>
        <SearchField
          className={styles.search}
          value={search}
          onChange={onSearch}
          placeholder={t('admin.accounts.searchPlaceholder')}
          ariaLabel={t('admin.accounts.searchLabel')}
          maxLength={ADMIN_ACCOUNT_SEARCH_MAX_LENGTH}
        />
        <OrderMenu {...order} />
      </div>
    </div>
  );
}
