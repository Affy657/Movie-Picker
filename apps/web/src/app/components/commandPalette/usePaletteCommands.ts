import { useLocation } from 'react-router';
import {
  Bell,
  Bookmark,
  CalendarDays,
  Compass,
  HeartHandshake,
  Keyboard,
  Languages,
  LogIn,
  Palette,
  Plus,
  Settings,
  Sparkles,
  Star,
  UserPlus,
  UserRound,
  Users,
  Activity,
} from 'lucide-react';
import { useAuth } from '@/features/auth/contexts/AuthContext';
import { ownProfileDestination } from '@/features/auth/utils/ownProfileDestination';
import { useOpenCreateEvent } from '@/features/events/components/create-event/createEventDialogContext';
import type { PaletteCommand, PaletteNotice } from '@/shared/commands/paletteCommand';
import { useTheme } from '@/shared/contexts/ThemeContext';
import { useHasHoverCapability } from '@/shared/hooks/useHasHoverCapability';
import {
  LOCALE_LABELS,
  useLocale,
  useTranslation,
  type LocaleCode,
  type Translate,
} from '@/shared/i18n';
import type { RatingScale, UiThemePreference } from '@/shared/types/theme';
import { returnToOf } from '@/shared/utils/returnTo';
import { ROUTES, withReturnTo } from '@/app/routes';
import {
  ACCENT_LABEL_KEY,
  PICKER_COLORS,
  SWATCH_COLORS,
  toPickerColor,
  type PickerColor,
} from '../accentColors';
import { THEME_ICON, THEME_LABEL_KEY, THEME_OPTIONS } from '../useUiThemeChoice';

interface PaletteCommandSet {
  suggested: PaletteCommand[];
  searchable: PaletteCommand[];
  destinations: PaletteCommand[];
}

const THEME_COMMAND_LABEL = {
  system: 'commandPalette.commands.themeSystem',
  light: 'commandPalette.commands.themeLight',
  dark: 'commandPalette.commands.themeDark',
} as const;

const LANGUAGE_COMMAND_LABEL = {
  en: 'commandPalette.commands.languageEn',
  fr: 'commandPalette.commands.languageFr',
} as const;

const latestRequest = { theme: 0, accent: 0 };

function settingRefused(t: Translate, description: string): PaletteNotice {
  return { title: t('commandPalette.commands.settingNotSaved'), description };
}

interface SettingChange {
  slot: keyof typeof latestRequest;
  apply: () => void;
  save: () => Promise<unknown>;
  rollBack: () => void;
  refused: () => string;
}

async function changeSetting(t: Translate, change: SettingChange): Promise<PaletteNotice | void> {
  change.apply();
  const request = ++latestRequest[change.slot];
  try {
    await change.save();
  } catch {
    if (request !== latestRequest[change.slot]) return;
    change.rollBack();
    return settingRefused(t, change.refused());
  }
}

function useSettingCommands(): PaletteCommand[] {
  const { t } = useTranslation();
  const { locale, setLocale } = useLocale();
  const { preference, setUiPreference, accent, setAccent } = useTheme();
  const { user, patchProfile } = useAuth();
  const saveIfChanged = (changed: boolean, save: () => Promise<unknown>) =>
    user && changed ? save : () => Promise.resolve();

  const applyTheme = (next: UiThemePreference) =>
    changeSetting(t, {
      slot: 'theme',
      apply: () => setUiPreference(next),
      save: saveIfChanged(next !== preference, () => patchProfile({ uiTheme: next })),
      rollBack: () => setUiPreference(preference),
      refused: () =>
        t('auth.account.themeSaveError', {
          theme: t(THEME_LABEL_KEY[next]),
          previous: t(THEME_LABEL_KEY[preference]),
        }),
    });

  const currentAccent = toPickerColor(accent);
  const applyAccent = (next: PickerColor) =>
    changeSetting(t, {
      slot: 'accent',
      apply: () => setAccent(next),
      save: saveIfChanged(next !== currentAccent, () => patchProfile({ accentColor: next })),
      rollBack: () => setAccent(accent),
      refused: () =>
        t('auth.account.accentColorSaveError', {
          color: t(ACCENT_LABEL_KEY[next]),
          previous: t(ACCENT_LABEL_KEY[currentAccent]),
        }),
    });

  const otherScale: RatingScale = user?.ratingScale === 'ten' ? 'five' : 'ten';
  const applyScale = async (): Promise<PaletteNotice | void> => {
    try {
      await patchProfile({ ratingScale: otherScale });
    } catch {
      return settingRefused(t, t('auth.account.ratingScaleSaveError'));
    }
  };

  const themes = THEME_OPTIONS.map<PaletteCommand>((code) => ({
    id: `theme-${code}`,
    label: t(THEME_COMMAND_LABEL[code]),
    keywords: t('commandPalette.commands.themeKeywords'),
    detail: code === 'system' ? t('commandPalette.commands.themeSystemDetail') : undefined,
    icon: THEME_ICON[code],
    current: code === preference,
    run: () => applyTheme(code),
  }));
  const accents = PICKER_COLORS.map<PaletteCommand>((color) => ({
    id: `accent-${color}`,
    label: t('commandPalette.commands.accent', { color: t(ACCENT_LABEL_KEY[color]) }),
    keywords: t('commandPalette.commands.accentKeywords'),
    icon: Palette,
    swatch: SWATCH_COLORS[color],
    current: color === currentAccent,
    run: () => applyAccent(color),
  }));
  const otherLocale: LocaleCode = locale === 'fr' ? 'en' : 'fr';
  const language: PaletteCommand = {
    id: `language-${otherLocale}`,
    label: t(LANGUAGE_COMMAND_LABEL[otherLocale]),
    detail: LOCALE_LABELS[otherLocale],
    keywords: t('commandPalette.commands.languageKeywords'),
    icon: Languages,
    run: () => setLocale(otherLocale),
  };
  const scale: PaletteCommand[] = user
    ? [
        {
          id: `rating-${otherScale}`,
          label: t(
            otherScale === 'ten'
              ? 'commandPalette.commands.ratingTen'
              : 'commandPalette.commands.ratingFive'
          ),
          keywords: t('commandPalette.commands.ratingKeywords'),
          icon: Star,
          run: applyScale,
        },
      ]
    : [];
  return [...themes, ...accents, language, ...scale];
}

function useDestinations(): PaletteCommand[] {
  const { t } = useTranslation();
  const { user } = useAuth();
  const go = (id: string, label: string, to: string, icon: PaletteCommand['icon']) => ({
    id: `go-${id}`,
    label,
    to,
    icon,
  });
  const forMembers = user
    ? [
        go('my-events', t('nav.myEvents'), ROUTES.myEvents, CalendarDays),
        go('lists', t('nav.lists'), ROUTES.lists, Bookmark),
        go('groups', t('nav.myGroups'), ROUTES.groups, Users),
        go(
          'profile',
          t('commandPalette.destinations.profile'),
          ownProfileDestination(user).path,
          UserRound
        ),
        go('settings', t('nav.account'), ROUTES.account, Settings),
        go(
          'notifications',
          t('commandPalette.destinations.notifications'),
          ROUTES.notifications,
          Bell
        ),
      ]
    : [];
  return [
    go('explore', t('nav.explore'), ROUTES.home, Compass),
    ...forMembers,
    go('release-notes', t('nav.whatsNew'), ROUTES.releaseNotes, Sparkles),
    go('status', t('commandPalette.destinations.status'), ROUTES.serviceStatus, Activity),
    go('donate', t('footer.donate'), ROUTES.donate, HeartHandshake),
  ];
}

export function usePaletteCommands(onOpenHelp: () => void): PaletteCommandSet {
  const { t } = useTranslation();
  const { user } = useAuth();
  const location = useLocation();
  const openCreateEvent = useOpenCreateEvent();
  const hasKeyboard = useHasHoverCapability();
  const settings = useSettingCommands();
  const destinations = useDestinations();

  const createEvent: PaletteCommand = {
    id: 'create-event',
    label: t('commandPalette.commands.createEvent'),
    icon: Plus,
    ...(user ? { run: () => openCreateEvent() } : { to: ROUTES.createEvent }),
  };
  const returnTo = returnToOf(location);
  const account: PaletteCommand[] = user
    ? []
    : [
        {
          id: 'sign-in',
          label: t('commandPalette.commands.signIn'),
          icon: LogIn,
          to: withReturnTo(ROUTES.login, returnTo),
        },
        {
          id: 'sign-up',
          label: t('commandPalette.commands.signUp'),
          icon: UserPlus,
          to: withReturnTo(ROUTES.register, returnTo),
        },
      ];
  const help: PaletteCommand[] = hasKeyboard
    ? [
        {
          id: 'shortcuts',
          label: t('commandPalette.commands.shortcuts'),
          keywords: t('commandPalette.commands.shortcutsKeywords'),
          icon: Keyboard,
          run: onOpenHelp,
        },
      ]
    : [];

  const suggested = [...account, createEvent, ...help];
  return {
    suggested,
    searchable: [...account, createEvent, ...settings, ...help],
    destinations,
  };
}
