import { Fragment, useState } from 'react';
import Button from '@/shared/components/Button';
import Menu, { MenuItem, MenuLabel, MenuPanel, MenuSeparator } from '@/shared/components/Menu';
import Sheet from '@/shared/components/Sheet';
import { useIsMobile } from '@/shared/hooks/useIsMobile';
import { useTranslation, type Translate } from '@/shared/i18n';
import type { LocaleCode } from '@/shared/i18n/locales';
import type { WatchProviderOffer } from '@/shared/types/movie';
import { isSafeTmdbLogoUrl, tmdbLogoSrcForUi } from '@/shared/utils/tmdbLogo';
import {
  formatPrice,
  storeRows,
  type StoreAccess,
  type StoreRow,
  type StreamingLinks,
} from '@/features/movies/utils/streamingLinks';
import styles from './StoreOffersMenu.module.css';

const SECTION_LABEL: Record<
  StoreAccess,
  'movies.watchProviders.typeRent' | 'movies.watchProviders.typeBuy'
> = {
  rent: 'movies.watchProviders.typeRent',
  buy: 'movies.watchProviders.typeBuy',
};

interface StoreOffersMenuProps {
  providers: readonly WatchProviderOffer[];
  links: StreamingLinks | undefined;
  watchPageHref: string | null;
}

function rowDetail(row: StoreRow, watchPageHref: string | null, locale: LocaleCode, t: Translate) {
  if (row.price) return formatPrice(row.price, locale);
  return row.href === watchPageHref ? t('moviePage.storeTmdbPage') : null;
}

function ProviderLogo({ provider }: Readonly<{ provider: WatchProviderOffer }>) {
  if (!provider.logoPath || !isSafeTmdbLogoUrl(provider.logoPath)) return null;
  return (
    <img src={tmdbLogoSrcForUi(provider.logoPath)} alt="" className={styles.logo} loading="lazy" />
  );
}

function StoreItems({
  providers,
  links,
  watchPageHref,
  onPick,
}: Readonly<StoreOffersMenuProps & { onPick: () => void }>) {
  const { t, locale } = useTranslation();
  const sections = (['rent', 'buy'] as const)
    .map((access) => ({ access, rows: storeRows(providers, links, watchPageHref, access) }))
    .filter((section) => section.rows.length > 0);
  return (
    <>
      {sections.map((section) => (
        <Fragment key={section.access}>
          <MenuLabel>{t(SECTION_LABEL[section.access])}</MenuLabel>
          {section.rows.map((row) => {
            const detail = rowDetail(row, watchPageHref, locale, t);
            const names = { provider: row.provider.name, access: t(SECTION_LABEL[section.access]) };
            return (
              <MenuItem
                key={row.provider.providerId}
                href={row.href}
                external
                ariaLabel={
                  detail
                    ? t('moviePage.storeItemDetailAria', { ...names, detail })
                    : t('moviePage.storeItemAria', names)
                }
                onClick={onPick}
                icon={<ProviderLogo provider={row.provider} />}
                trailing={detail ? <span className={styles.price}>{detail}</span> : null}
              >
                {row.provider.name}
              </MenuItem>
            );
          })}
        </Fragment>
      ))}
      {watchPageHref ? (
        <>
          {sections.length > 0 ? <MenuSeparator /> : null}
          <MenuItem href={watchPageHref} external onClick={onPick}>
            {t('moviePage.storeAllOffers')}
          </MenuItem>
        </>
      ) : null}
    </>
  );
}

function StoreOffersSheet(props: Readonly<StoreOffersMenuProps>) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const title = t('moviePage.otherOffers');
  return (
    <>
      <Button
        variant={open ? 'soft' : 'secondary'}
        size="sm"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {title}
      </Button>
      <Sheet open={open} title={title} onClose={() => setOpen(false)}>
        <MenuPanel ariaLabel={title} anchored={false} embedded>
          <StoreItems {...props} onPick={() => setOpen(false)} />
        </MenuPanel>
      </Sheet>
    </>
  );
}

export default function StoreOffersMenu(props: Readonly<StoreOffersMenuProps>) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  if (isMobile) return <StoreOffersSheet {...props} />;
  const title = t('moviePage.otherOffers');
  return (
    <Menu triggerLabel={title} panelAriaLabel={title} panelClassName={styles.panel} align="left">
      {(close) => (
        <div className={styles.scroll}>
          <StoreItems {...props} onPick={close} />
        </div>
      )}
    </Menu>
  );
}
