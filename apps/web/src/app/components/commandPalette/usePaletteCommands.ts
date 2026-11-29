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
import { LOCALE_LABELS, useLocale, useTranslation, type Translate } from '@/shared/i18n';
import type { RatingScale, UiThemePreference } from '@/shared/types/theme';
import { returnToOf } from '@/shared/utils/returnTo';
import { ROUTES, withReturnTo } from '@/app/routes';
import { ACCENT_LABEL_KEY, PICKER_COLORS, SWATCH_COLORS, toPickerColor } from '../accentColors';
import { THEME_ICON, THEME_LABEL_KEY, THEME_OPTIONS } from '../useUiThemeChoice';

export interface PaletteCommandSet {
  suggested: PaletteCommand[];
  searchable: PaletteCommand[];
  destinations: PaletteCommand[];
}

const THEME_COMMAND_LABEL = {
  system: 'commandPalette.commands.themeSystem',
  light: 'commandPalette.commands.themeLight',
  dark: 'commandPalette.commands.themeDark',
} as const;

const latestRequest = { theme: 0, accent: 0 };

function settingRefused(t: Translate, description: string): PaletteNotice {
  return { title: t('commandPalette.commands.settingNotSaved'), description };
}

function useSettingCommands(): PaletteCommand[] {
  const { t } = useTranslation();
  const { locale, setLocale } = useLocale();
  const { preference, setUiPreference, accent, setAccent } = useTheme();
  const { user, patchProfile } = useAuth();

  const applyTheme = async (next: UiThemePreference): Promise<PaletteNotice | void> => {
    const previous = preference;
    setUiPreference(next);
    if (!user || next === previous) return;
    const request = ++latestRequest.theme;
    try {
      await patchProfile({ uiTheme: next });
    } catch {
      if (request !== latestRequest.theme) return;
      setUiPreference(previous);
      return settingRefused(
        t,
        t('auth.account.themeSaveError', {
          theme: t(THEME_LABEL_KEY[next]),
          previous: t(THEME_LABEL_KEY[previous]),
        })
      );
    }
  };

  const currentAccent = toPickerColor(accent);
  const applyAccent = async (
    next: (typeof PICKER_COLORS)[number]
  ): Promise<PaletteNotice | void> => {
    const previous = accent;
    setAccent(next);
    if (!user || next === currentAccent) return;
    const request = ++latestRequest.accent;
    try {
      await patchProfile({ accentColor: next });
    } catch {
      if (request !== latestRequest.accent) return;
      setAccent(previous);
      return settingRefused(
        t,
        t('auth.account.accentColorSaveError', {
          color: t(ACCENT_LABEL_KEY[next]),
          previous: t(ACCENT_LABEL_KEY[toPickerColor(previous)]),
        })
      );
    }
  };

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
  const language: PaletteCommand =
    locale === 'fr'
      ? {
          id: 'language-en',
          label: t('commandPalette.commands.languageEn'),
          detail: LOCALE_LABELS.en,
          keywords: t('commandPalette.commands.languageKeywords'),
          icon: Languages,
          run: () => setLocale('en'),
        }
      : {
          id: 'language-fr',
          label: t('commandPalette.commands.languageFr'),
          detail: LOCALE_LABELS.fr,
          keywords: t('commandPalette.commands.languageKeywords'),
          icon: Languages,
          run: () => setLocale('fr'),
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
        go('my-events', t('commandPalette.destinations.myEvents'), ROUTES.myEvents, CalendarDays),
        go('lists', t('commandPalette.destinations.lists'), ROUTES.lists, Bookmark),
        go('groups', t('commandPalette.destinations.groups'), ROUTES.groups, Users),
        go(
          'profile',
          t('commandPalette.destinations.profile'),
          ownProfileDestination(user).path,
          UserRound
        ),
        go('settings', t('commandPalette.destinations.settings'), ROUTES.account, Settings),
        go(
          'notifications',
          t('commandPalette.destinations.notifications'),
          ROUTES.notifications,
          Bell
        ),
      ]
    : [];
  return [
    go('explore', t('commandPalette.destinations.explore'), ROUTES.home, Compass),
    ...forMembers,
    go(
      'release-notes',
      t('commandPalette.destinations.releaseNotes'),
      ROUTES.releaseNotes,
      Sparkles
    ),
    go('status', t('commandPalette.destinations.status'), ROUTES.serviceStatus, Activity),
    go('donate', t('commandPalette.destinations.donate'), ROUTES.donate, HeartHandshake),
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

  const createEvent: PaletteCommand = user
    ? {
        id: 'create-event',
        label: t('commandPalette.commands.createEvent'),
        icon: Plus,
        run: () => openCreateEvent(),
      }
    : {
        id: 'create-event',
        label: t('commandPalette.commands.createEvent'),
        icon: Plus,
        to: ROUTES.createEvent,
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
