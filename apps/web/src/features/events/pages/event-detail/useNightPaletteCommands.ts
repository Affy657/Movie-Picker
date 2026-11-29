import { Dices, Film, Link2, Settings, Share2, Star, UserPlus } from 'lucide-react';
import { ROUTES } from '@/app/routes';
import { eventFrontendUrl } from '@/features/events/api/eventsApi';
import { usePageCommands } from '@/shared/commands/pageCommands';
import type { PaletteCommand, PaletteNotice } from '@/shared/commands/paletteCommand';
import { useRecordRecentPage } from '@/shared/commands/recentPages';
import { useTranslation, type Translate } from '@/shared/i18n';
import { copyTextToClipboard } from '@/shared/utils/copyTextToClipboard';

export interface NightPaletteInput {
  slug: string;
  title: string;
  finished: boolean;
  offline: boolean;
  canAddMovie: boolean;
  canConfigure: boolean;
  wheel: {
    canSpin: boolean;
    spinDisabled: boolean;
    loading: boolean;
    hasWinner: boolean;
    launch: () => void;
  };
  unratedWinner: { id: string; title: string } | null;
  canShareRecap: boolean;
  onPropose: () => void;
  onInvite: () => void;
  onOpenSettings: () => void;
  onShareRecap: () => void;
}

async function copyNightLink(slug: string, t: Translate): Promise<PaletteNotice> {
  const copied = await copyTextToClipboard(eventFrontendUrl(slug));
  return copied
    ? {
        title: t('commandPalette.night.linkCopied'),
        description: t('commandPalette.night.linkCopiedDetail'),
      }
    : {
        title: t('commandPalette.night.linkNotCopied'),
        description: t('commandPalette.night.linkNotCopiedDetail'),
      };
}

function openNightCommands(night: NightPaletteInput, t: Translate): PaletteCommand[] {
  const { wheel } = night;
  const reachable = !night.offline;
  const canDraw = reachable && wheel.canSpin && !wheel.spinDisabled && !wheel.loading;
  const commands: (PaletteCommand | false)[] = [
    night.canAddMovie && {
      id: 'night-propose',
      label: t('commandPalette.night.propose'),
      icon: Film,
      run: night.onPropose,
    },
    reachable && {
      id: 'night-invite',
      label: t('commandPalette.night.invite'),
      icon: UserPlus,
      run: night.onInvite,
    },
    {
      id: 'night-copy-link',
      label: t('commandPalette.night.copyLink'),
      icon: Link2,
      run: () => copyNightLink(night.slug, t),
    },
    canDraw && {
      id: 'night-draw',
      label: t(wheel.hasWinner ? 'events.wheel.drawOneMoreButton' : 'events.wheel.launchButton'),
      icon: Dices,
      run: wheel.launch,
    },
    night.canConfigure && {
      id: 'night-settings',
      label: t('commandPalette.night.settings'),
      icon: Settings,
      run: night.onOpenSettings,
    },
  ];
  return commands.filter((command): command is PaletteCommand => command !== false);
}

function finishedNightCommands(night: NightPaletteInput, t: Translate): PaletteCommand[] {
  const commands: PaletteCommand[] = [];
  if (night.unratedWinner) {
    commands.push({
      id: 'night-rate',
      label: t('commandPalette.night.rate', { title: night.unratedWinner.title }),
      icon: Star,
      to: ROUTES.eventDetailRating(night.slug, night.unratedWinner.id),
    });
  }
  if (night.canShareRecap) {
    commands.push({
      id: 'night-share-recap',
      label: t('commandPalette.night.shareRecap'),
      icon: Share2,
      run: night.onShareRecap,
    });
  }
  return commands;
}

export function useNightPaletteCommands(night: NightPaletteInput): void {
  const { t } = useTranslation();
  const commands = night.finished ? finishedNightCommands(night, t) : openNightCommands(night, t);
  usePageCommands(t('commandPalette.night.section'), commands);
  useRecordRecentPage({ to: ROUTES.eventDetail(night.slug), label: night.title, kind: 'night' });
}
