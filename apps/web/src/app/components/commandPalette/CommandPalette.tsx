import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
  type SubmitEvent,
} from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import {
  Bookmark,
  CalendarDays,
  Film,
  Tv,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react';
import clsx from 'clsx';
import Chip from '@/shared/components/Chip';
import IconButton from '@/shared/components/IconButton';
import ResponsiveDialog from '@/shared/components/ResponsiveDialog';
import SearchField from '@/shared/components/SearchField';
import { ICON_SIZE } from '@/shared/components/iconSize';
import { useShownPageCommands } from '@/shared/commands/pageCommands';
import type { PaletteCommand } from '@/shared/commands/paletteCommand';
import {
  isRecentPageAt,
  useRecentPages,
  type RecentPage,
  type RecentPageKind,
} from '@/shared/commands/recentPages';
import { useHasHoverCapability } from '@/shared/hooks/useHasHoverCapability';
import { useIsMobile } from '@/shared/hooks/useIsMobile';
import { useTranslation, type TranslationKey } from '@/shared/i18n';
import { useRunSearch } from '@/app/pages/home/homeSearch';
import GlobalSearchResults, { IconTile, PosterThumb } from '../globalSearch/GlobalSearchResults';
import resultStyles from '../globalSearch/GlobalSearchResults.module.css';
import { SEARCH_RESULT_ATTRIBUTE, useResultsKeyboard } from '../globalSearch/resultsKeyboard';
import { filterCommands, isStrongMatch } from './commandMatching';
import Keycap from './Keycap';
import { usePaletteCommands } from './usePaletteCommands';
import styles from './CommandPalette.module.css';

const TYPED_COMMANDS_LIMIT = 6;

const resultMarker = { [SEARCH_RESULT_ATTRIBUTE]: '' };

const RECENT_KIND_ICON: Record<RecentPageKind, LucideIcon> = {
  night: CalendarDays,
  movie: Film,
  show: Tv,
  list: Bookmark,
  group: Users,
  profile: UserRound,
};

const RECENT_KIND_LABEL: Record<RecentPageKind, TranslationKey> = {
  night: 'commandPalette.recentKinds.night',
  movie: 'commandPalette.recentKinds.movie',
  show: 'commandPalette.recentKinds.show',
  list: 'commandPalette.recentKinds.list',
  group: 'commandPalette.recentKinds.group',
  profile: 'commandPalette.recentKinds.profile',
};

interface CommandSection {
  key: string;
  label: string;
  commands: readonly PaletteCommand[];
}

export interface CommandPaletteProps {
  onClose: () => void;
  onOpenHelp: () => void;
  onRun: (command: PaletteCommand) => void;
  onFollow: (command: PaletteCommand) => void;
}

function PaletteSection({ label, children }: Readonly<{ label: string; children: ReactNode }>) {
  const labelId = useId();
  return (
    <section className={resultStyles.section} aria-labelledby={labelId}>
      <h2 id={labelId} className={resultStyles.sectionLabel}>
        {label}
      </h2>
      <ul className={resultStyles.list}>{children}</ul>
    </section>
  );
}

function CommandRow({
  command,
  first,
  onRun,
  onFollow,
}: Readonly<{
  command: PaletteCommand;
  first: boolean;
  onRun: () => void;
  onFollow: () => void;
}>) {
  const { t } = useTranslation();
  const className = clsx(resultStyles.row, styles.row, first && styles.firstRow);
  const content = (
    <>
      {command.swatch ? (
        <span className={styles.swatchTile} aria-hidden>
          <span
            className={styles.swatch}
            style={{ ['--swatch-color' as string]: command.swatch }}
          />
        </span>
      ) : (
        <IconTile Icon={command.icon} />
      )}
      <span className={clsx(resultStyles.text, styles.text)}>
        <span className={resultStyles.name}>{command.label}</span>
        {command.detail ? <span className={resultStyles.meta}>{command.detail}</span> : null}
      </span>
      {command.current ? (
        <Chip tone="success" size="sm">
          {t('commandPalette.current')}
        </Chip>
      ) : null}
    </>
  );
  return (
    <li>
      {command.to ? (
        <Link to={command.to} className={className} onClick={onFollow} {...resultMarker}>
          {content}
        </Link>
      ) : (
        <button type="button" className={className} onClick={onRun} {...resultMarker}>
          {content}
        </button>
      )}
    </li>
  );
}

function RecentRow({
  page,
  onFollow,
}: Readonly<{ page: RecentPage; onFollow: (command: PaletteCommand) => void }>) {
  const { t } = useTranslation();
  const Icon = RECENT_KIND_ICON[page.kind];
  const shownAsPoster = page.kind === 'movie' || page.kind === 'show';
  return (
    <li>
      <Link
        to={page.to}
        className={clsx(resultStyles.row, styles.row)}
        onClick={() =>
          onFollow({ id: `recent-${page.kind}`, label: page.label, icon: Icon, to: page.to })
        }
        {...resultMarker}
      >
        {shownAsPoster ? (
          <PosterThumb posterPath={page.posterPath ?? null} Icon={Icon} />
        ) : (
          <IconTile Icon={Icon} />
        )}
        <span className={clsx(resultStyles.text, styles.text)}>
          <span className={resultStyles.name}>{page.label}</span>
          <span className={resultStyles.meta}>{t(RECENT_KIND_LABEL[page.kind])}</span>
        </span>
      </Link>
    </li>
  );
}

function KeyHints() {
  const { t } = useTranslation();
  return (
    <p className={styles.hints}>
      <span className={styles.hint}>
        <Keycap>↑</Keycap>
        <Keycap>↓</Keycap>
        {t('commandPalette.hints.browse')}
      </span>
      <span className={styles.hint}>
        <Keycap>{t('commandPalette.keys.enter')}</Keycap>
        {t('commandPalette.hints.open')}
      </span>
      <span className={styles.hint}>
        <Keycap>{t('commandPalette.keys.escape')}</Keycap>
        {t('commandPalette.hints.close')}
      </span>
    </p>
  );
}

function useCommandSections(term: string, onOpenHelp: () => void): CommandSection[] {
  const { t } = useTranslation();
  const { suggested, searchable, destinations } = usePaletteCommands(onOpenHelp);
  const page = useShownPageCommands();
  const pageCommands = page?.commands ?? [];
  const pageLabel = page?.label ?? '';

  if (term.trim() === '') {
    return [
      { key: 'page', label: pageLabel, commands: pageCommands },
      { key: 'actions', label: t('commandPalette.sections.actions'), commands: suggested },
    ].filter((section) => section.commands.length > 0);
  }

  const found = new Set(
    filterCommands([...pageCommands, ...searchable, ...destinations], term, TYPED_COMMANDS_LIMIT)
  );
  const keep = (commands: readonly PaletteCommand[]) =>
    commands.filter((command) => found.has(command));
  return [
    { key: 'page', label: pageLabel, commands: keep(pageCommands) },
    { key: 'actions', label: t('commandPalette.sections.actions'), commands: keep(searchable) },
    {
      key: 'destinations',
      label: t('commandPalette.sections.destinations'),
      commands: keep(destinations),
    },
  ].filter((section) => section.commands.length > 0);
}

export default function CommandPalette({
  onClose,
  onOpenHelp,
  onRun,
  onFollow,
}: Readonly<CommandPaletteProps>) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const runSearch = useRunSearch();
  const hasKeyboard = useHasHoverCapability();
  const [term, setTerm] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const isMobile = useIsMobile();
  const [box, setBox] = useState<HTMLElement | null>(null);
  const boxRef = useMemo(() => ({ current: box }), [box]);
  const sections = useCommandSections(term, onOpenHelp);
  const recentPages = useRecentPages().filter((page) => !isRecentPageAt(page, pathname));
  const typed = term.trim() !== '';
  const shownCommands = sections.flatMap((section) => section.commands);
  const firstCommand = typed
    ? shownCommands.find((command) => isStrongMatch(command, term))
    : shownCommands[0];

  useLayoutEffect(() => {
    setBox(inputRef.current?.closest('dialog') ?? null);
  }, [isMobile]);
  useResultsKeyboard(boxRef, true);

  useEffect(() => {
    inputRef.current?.focus({ preventScroll: true });
  }, [isMobile]);

  const follow = (command: PaletteCommand) => {
    if (command.to) void navigate(command.to);
    onFollow(command);
  };

  const launch = (command: PaletteCommand) => {
    if (command.to) follow(command);
    else onRun(command);
  };

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (firstCommand) launch(firstCommand);
    else if (runSearch(term)) onClose();
  };

  return (
    <ResponsiveDialog
      open
      title={t('commandPalette.title')}
      onClose={onClose}
      size="md"
      sheetSize="lg"
      fixedHeight="md"
      className={styles.palette}
      bodyClassName={styles.body}
      headerReplacement={
        <form role="search" className={styles.searchRow} onSubmit={submit}>
          <SearchField
            ref={inputRef}
            className={styles.field}
            value={term}
            onChange={setTerm}
            placeholder={t('commandPalette.placeholder')}
            ariaLabel={t('commandPalette.fieldLabel')}
            iconSize={ICON_SIZE.md}
          />
          <IconButton size="lg" ariaLabel={t('commandPalette.close')} onClick={onClose}>
            <X size={ICON_SIZE.lg} aria-hidden />
          </IconButton>
        </form>
      }
      footer={hasKeyboard ? <KeyHints /> : undefined}
    >
      <div className={resultStyles.results}>
        {sections.map((section) => (
          <PaletteSection key={section.key} label={section.label}>
            {section.commands.map((command) => (
              <CommandRow
                key={command.id}
                command={command}
                first={command === firstCommand}
                onRun={() => onRun(command)}
                onFollow={() => onFollow(command)}
              />
            ))}
          </PaletteSection>
        ))}
        {!typed && recentPages.length > 0 ? (
          <PaletteSection label={t('commandPalette.sections.recent')}>
            {recentPages.map((page) => (
              <RecentRow key={page.to} page={page} onFollow={onFollow} />
            ))}
          </PaletteSection>
        ) : null}
        {typed ? (
          <GlobalSearchResults
            term={term}
            source="header"
            quietWhenEmpty={sections.length > 0}
            onPick={onClose}
          />
        ) : null}
      </div>
    </ResponsiveDialog>
  );
}
