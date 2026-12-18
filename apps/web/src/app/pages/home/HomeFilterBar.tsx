import { useState } from 'react';
import { Link } from 'react-router';
import clsx from 'clsx';
import Button, { buttonClass } from '@/shared/components/Button';
import { X } from 'lucide-react';
import { ICON_SIZE } from '@/shared/components/iconSize';
import Menu, { MenuItem, MenuPanel } from '@/shared/components/Menu';
import Sheet from '@/shared/components/Sheet';
import { useIsMobile } from '@/shared/hooks/useIsMobile';
import { useTranslation, type TranslationKey } from '@/shared/i18n';
import { ROUTES } from '@/app/routes';
import { SHOWCASE_DECADES } from '@/features/movies/api/showcaseApi';
import StreamingPlatformLogo from '@/features/movies/components/StreamingPlatformLogo';
import { PROVIDER_KEYS } from '@/features/movies/showcaseSections';
import {
  HOME_FILTER_GENRE_IDS,
  HOME_FILTER_THEMES,
  setHomeFilter,
  type HomeFilterFamily,
  type HomeFilters,
} from './homeFilters';
import { useHeadingWords } from './useHeadingWords';
import styles from './HomeFilterBar.module.css';

interface FilterChoice {
  key: string;
  label: string;
  logo?: React.ReactNode;
  pick: (filters: HomeFilters) => HomeFilters;
}

interface FamilyEntry {
  family: HomeFilterFamily;
  nameKey: TranslationKey;
  activeLabel: string | null;
  choices: readonly FilterChoice[];
}

function useFamilies(filters: HomeFilters): FamilyEntry[] {
  const words = useHeadingWords();
  return [
    {
      family: 'genre',
      nameKey: 'home.feed.genres',
      activeLabel: filters.genre === undefined ? null : words.genre(filters.genre),
      choices: HOME_FILTER_GENRE_IDS.map((genre): FilterChoice => ({
        key: String(genre),
        label: words.genre(genre),
        pick: (current) => setHomeFilter(current, 'genre', genre),
      })).sort((left, right) => left.label.localeCompare(right.label)),
    },
    {
      family: 'theme',
      nameKey: 'home.feed.themes',
      activeLabel: filters.theme ? words.theme(filters.theme) : null,
      choices: HOME_FILTER_THEMES.map((theme) => ({
        key: theme,
        label: words.theme(theme),
        pick: (current) => setHomeFilter(current, 'theme', theme),
      })),
    },
    {
      family: 'provider',
      nameKey: 'home.feed.providers',
      activeLabel: filters.provider ? words.provider(filters.provider) : null,
      choices: PROVIDER_KEYS.map((provider) => ({
        key: provider,
        label: words.provider(provider),
        logo: <StreamingPlatformLogo provider={provider} />,
        pick: (current) => setHomeFilter(current, 'provider', provider),
      })),
    },
    {
      family: 'decade',
      nameKey: 'home.feed.decades',
      activeLabel: filters.decade ? words.decade(filters.decade) : null,
      choices: SHOWCASE_DECADES.map((decade) => ({
        key: decade,
        label: words.decade(decade),
        pick: (current) => setHomeFilter(current, 'decade', decade),
      })),
    },
  ];
}

function ChoiceItems({
  choices,
  onPick,
}: Readonly<{ choices: readonly FilterChoice[]; onPick: (choice: FilterChoice) => void }>) {
  return (
    <>
      {choices.map((choice) => (
        <MenuItem
          key={choice.key}
          ariaLabel={choice.logo ? choice.label : undefined}
          onClick={() => onPick(choice)}
        >
          {choice.logo ?? choice.label}
        </MenuItem>
      ))}
    </>
  );
}

function FamilySheet({
  name,
  choices,
  onPick,
}: Readonly<{
  name: string;
  choices: readonly FilterChoice[];
  onPick: (c: FilterChoice) => void;
}>) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button
        variant={open ? 'soft' : 'secondary'}
        size="sm"
        className={styles.trigger}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {name}
      </Button>
      <Sheet open={open} title={name} onClose={() => setOpen(false)}>
        <MenuPanel ariaLabel={name} anchored={false} embedded>
          <ChoiceItems
            choices={choices}
            onPick={(choice) => {
              setOpen(false);
              onPick(choice);
            }}
          />
        </MenuPanel>
      </Sheet>
    </>
  );
}

function FamilyMenu({
  name,
  choices,
  onPick,
}: Readonly<{
  name: string;
  choices: readonly FilterChoice[];
  onPick: (c: FilterChoice) => void;
}>) {
  return (
    <Menu
      triggerLabel={name}
      triggerClassName={styles.trigger}
      panelAriaLabel={name}
      panelClassName={styles.panel}
      align="left"
      placement="bottom"
    >
      {(close) => (
        <div className={styles.scroll}>
          <ChoiceItems
            choices={choices}
            onPick={(choice) => {
              close();
              onPick(choice);
            }}
          />
        </div>
      )}
    </Menu>
  );
}

export default function HomeFilterBar({
  filters,
  onChange,
}: Readonly<{ filters: HomeFilters; onChange: (filters: HomeFilters) => void }>) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const families = useFamilies(filters);
  const Picker = isMobile ? FamilySheet : FamilyMenu;
  const pick = (choice: FilterChoice) => onChange(choice.pick(filters));

  return (
    <nav className={styles.bar} aria-label={t('home.feed.filtersLabel')}>
      {families.map(({ family, nameKey, activeLabel, choices }) =>
        activeLabel ? (
          <Button
            key={family}
            variant="soft"
            size="sm"
            className={styles.trigger}
            aria-label={t('home.feed.removeFilter', { label: activeLabel })}
            onClick={() => onChange(setHomeFilter(filters, family, undefined))}
          >
            {activeLabel}
            <X size={ICON_SIZE.sm} aria-hidden />
          </Button>
        ) : (
          <Picker key={family} name={t(nameKey)} choices={choices} onPick={pick} />
        )
      )}
      <Link
        to={ROUTES.movieCollections}
        className={clsx(buttonClass({ variant: 'secondary', size: 'sm' }), styles.trigger)}
      >
        {t('home.feed.sagas')}
      </Link>
    </nav>
  );
}
