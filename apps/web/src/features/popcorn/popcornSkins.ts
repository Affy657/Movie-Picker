import { safeLocalStorageGet, safeLocalStorageSet } from '@/shared/utils/safeStorage';
import { POPCORN_STAGES, type PopcornStageId } from './popcornRun';

export type PopcornSkinId = 'classic' | 'caramel' | 'glasses' | 'gold';

export const POPCORN_SKIN_KEY = 'mp.popcorn-skin';

function stageStart(id: PopcornStageId): number {
  return POPCORN_STAGES.find((stage) => stage.id === id)?.at ?? 0;
}

export const POPCORN_SKINS: ReadonlyArray<{
  id: PopcornSkinId;
  unlockedAt: number;
  stage: PopcornStageId | null;
}> = [
  { id: 'classic', unlockedAt: 0, stage: null },
  { id: 'caramel', unlockedAt: stageStart('feature'), stage: 'feature' },
  { id: 'glasses', unlockedAt: stageStart('finale'), stage: 'finale' },
  { id: 'gold', unlockedAt: stageStart('credits'), stage: 'credits' },
];

function isSkin(value: string | null): value is PopcornSkinId {
  return POPCORN_SKINS.some((skin) => skin.id === value);
}

export function popcornSkinUnlocked(id: PopcornSkinId, best: number): boolean {
  return best >= (POPCORN_SKINS.find((skin) => skin.id === id)?.unlockedAt ?? 0);
}

export function readPopcornSkin(): PopcornSkinId {
  const stored = safeLocalStorageGet(POPCORN_SKIN_KEY);
  return isSkin(stored) ? stored : 'classic';
}

export function savePopcornSkin(id: PopcornSkinId) {
  safeLocalStorageSet(POPCORN_SKIN_KEY, id);
}

export function wornPopcornSkin(chosen: PopcornSkinId, best: number): PopcornSkinId {
  return popcornSkinUnlocked(chosen, best) ? chosen : 'classic';
}
