import type { ApiSchemas } from '@/shared/api/contract';

type SelectableAvatarId = NonNullable<ApiSchemas['PatchUserProfileRequest']['avatarId']>;

const CHARACTERS_BY_UNIVERSE = {
  western: [
    'sheriff',
    'outlaw',
    'pioneer',
    'gambler',
    'bounty-hunter',
    'prospector',
    'saloon-owner',
    'rider',
  ],
  scifi: [
    'astronaut',
    'android',
    'alien',
    'pilot',
    'cyborg',
    'time-traveler',
    'captain',
    'mechanic',
  ],
  horror: [
    'vampire',
    'witch',
    'mummy',
    'werewolf',
    'ghost',
    'zombie',
    'white-lady',
    'mad-scientist',
  ],
  noir: [
    'detective',
    'femme-fatale',
    'gangster',
    'inspector',
    'reporter',
    'singer',
    'spy',
    'burglar',
  ],
  fantasy: ['wizard', 'elf', 'knight', 'dwarf', 'fairy', 'orc', 'queen', 'bard'],
  adventure: [
    'explorer',
    'pirate',
    'musketeer',
    'diver',
    'aviator',
    'archer',
    'castaway',
    'sea-captain',
  ],
  heroes: [
    'masked-hero',
    'heroine',
    'villain',
    'sidekick',
    'speedster',
    'strongwoman',
    'inventor',
    'vigilante',
  ],
  peplum: [
    'gladiator',
    'nile-queen',
    'emperor',
    'hoplite',
    'pharaoh',
    'priestess',
    'centurion',
    'oracle',
  ],
  musical: [
    'tap-dancer',
    'showgirl',
    'crooner',
    'silent-star',
    'mime',
    'conductor',
    'starlet',
    'sailor',
  ],
  martial: [
    'samurai',
    'ninja',
    'kunoichi',
    'old-master',
    'monk',
    'fighter',
    'ronin',
    'swordswoman',
  ],
  action: ['action-hero', 'punk', 'skater', 'aerobics', 'rocker', 'gamer', 'cop', 'breakdancer'],
  animals: ['fox', 'rabbit', 'bear', 'cat', 'owl', 'panda', 'mouse', 'penguin'],
} as const satisfies Record<string, readonly SelectableAvatarId[]>;

export type AvatarUniverseKey = keyof typeof CHARACTERS_BY_UNIVERSE;

export type CharacterAvatarId = (typeof CHARACTERS_BY_UNIVERSE)[AvatarUniverseKey][number];

type AvatarUniverse = { key: AvatarUniverseKey; ids: readonly CharacterAvatarId[] };

export const AVATAR_UNIVERSES: readonly AvatarUniverse[] = (
  Object.keys(CHARACTERS_BY_UNIVERSE) as AvatarUniverseKey[]
).map((key) => ({ key, ids: CHARACTERS_BY_UNIVERSE[key] }));

export const CHARACTER_AVATAR_IDS: readonly CharacterAvatarId[] = AVATAR_UNIVERSES.flatMap(
  (universe) => universe.ids
);

const CHARACTER_SET = new Set<string>(CHARACTER_AVATAR_IDS);

export function isCharacterAvatarId(avatarId: string): avatarId is CharacterAvatarId {
  return CHARACTER_SET.has(avatarId);
}
