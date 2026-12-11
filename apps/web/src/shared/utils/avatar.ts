import { apiPath, apiUrl } from '@/shared/api/client';
import { isCharacterAvatarId } from '@/shared/utils/avatarCharacters';

export const AVATAR_PALETTE_SIZE = 8;

export function avatarPaletteIndex(pseudo: string): number {
  return (pseudo.codePointAt(0) ?? 0) % AVATAR_PALETTE_SIZE;
}

type BotttsAvatarId =
  | 'alpha'
  | 'beta'
  | 'bolt'
  | 'byte'
  | 'crux'
  | 'delta'
  | 'flux'
  | 'forge'
  | 'gamma'
  | 'jolt'
  | 'kilo'
  | 'laser'
  | 'dex'
  | 'sigma'
  | 'droid'
  | 'theta'
  | 'chip'
  | 'vibe';

const EMOJI_IDS = [
  'cute',
  'wink',
  'hero',
  'halo',
  'grin',
  'cool',
  'keen',
  'jazz',
  'fizz',
  'zest',
  'bold',
  'epic',
  'bask',
  'nod',
  'glow',
  'zoom',
  'snap',
  'luxe',
] as const;

const EMOJI_SET = new Set<string>(EMOJI_IDS);

export type LegacyAvatarId = BotttsAvatarId | (typeof EMOJI_IDS)[number];

export const AVATAR_PHOTO_PREFIX = 'photo:';

export function isAvatarPhotoId(avatarId: string | null | undefined): avatarId is string {
  return typeof avatarId === 'string' && avatarId.startsWith(AVATAR_PHOTO_PREFIX);
}

const CHARACTER_PORTRAITS_PATH = '/avatars/characters';

export const DICEBEAR_ORIGIN = 'https://api.dicebear.com';

export function avatarUrl(avatarId: string): string {
  if (isAvatarPhotoId(avatarId)) {
    return apiUrl(apiPath('avatars', avatarId.slice(AVATAR_PHOTO_PREFIX.length)));
  }
  if (isCharacterAvatarId(avatarId)) return `${CHARACTER_PORTRAITS_PATH}/${avatarId}.svg`;
  const style = EMOJI_SET.has(avatarId) ? 'fun-emoji' : 'bottts-neutral';
  return `${DICEBEAR_ORIGIN}/9.x/${style}/svg?seed=${encodeURIComponent(avatarId)}&radius=50`;
}
