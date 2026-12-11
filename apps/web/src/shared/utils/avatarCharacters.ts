import type { ApiSchemas } from '@/shared/api/contract';

type SelectableAvatarId = NonNullable<ApiSchemas['PatchUserProfileRequest']['avatarId']>;

export const AVATAR_UNIVERSES = [
  {
    key: 'western',
    ids: [
      'sheriff',
      'outlaw',
      'pioneer',
      'gambler',
      'bounty-hunter',
      'prospector',
      'saloon-owner',
      'rider',
    ],
  },
  {
    key: 'scifi',
    ids: [
      'astronaut',
      'android',
      'alien',
      'pilot',
      'cyborg',
      'time-traveler',
      'captain',
      'mechanic',
    ],
  },
  {
    key: 'horror',
    ids: [
      'vampire',
      'witch',
      'mummy',
      'werewolf',
      'ghost',
      'zombie',
      'white-lady',
      'mad-scientist',
    ],
  },
  {
    key: 'noir',
    ids: [
      'detective',
      'femme-fatale',
      'gangster',
      'inspector',
      'reporter',
      'singer',
      'spy',
      'burglar',
    ],
  },
  {
    key: 'fantasy',
    ids: ['wizard', 'elf', 'knight', 'dwarf', 'fairy', 'orc', 'queen', 'bard'],
  },
  {
    key: 'adventure',
    ids: [
      'explorer',
      'pirate',
      'musketeer',
      'diver',
      'aviator',
      'archer',
      'castaway',
      'sea-captain',
    ],
  },
  {
    key: 'heroes',
    ids: [
      'masked-hero',
      'heroine',
      'villain',
      'sidekick',
      'speedster',
      'strongwoman',
      'inventor',
      'vigilante',
    ],
  },
  {
    key: 'peplum',
    ids: [
      'gladiator',
      'nile-queen',
      'emperor',
      'hoplite',
      'pharaoh',
      'priestess',
      'centurion',
      'oracle',
    ],
  },
  {
    key: 'musical',
    ids: [
      'tap-dancer',
      'showgirl',
      'crooner',
      'silent-star',
      'mime',
      'conductor',
      'starlet',
      'sailor',
    ],
  },
  {
    key: 'martial',
    ids: ['samurai', 'ninja', 'kunoichi', 'old-master', 'monk', 'fighter', 'ronin', 'swordswoman'],
  },
  {
    key: 'action',
    ids: ['action-hero', 'punk', 'skater', 'aerobics', 'rocker', 'gamer', 'cop', 'breakdancer'],
  },
  {
    key: 'animals',
    ids: ['fox', 'rabbit', 'bear', 'cat', 'owl', 'panda', 'mouse', 'penguin'],
  },
] as const satisfies readonly { key: string; ids: readonly SelectableAvatarId[] }[];

export type AvatarUniverseKey = (typeof AVATAR_UNIVERSES)[number]['key'];

export type CharacterAvatarId = (typeof AVATAR_UNIVERSES)[number]['ids'][number];

export const CHARACTER_AVATAR_IDS: readonly CharacterAvatarId[] = AVATAR_UNIVERSES.flatMap(
  (universe) => universe.ids
);

const CHARACTER_SET = new Set<string>(CHARACTER_AVATAR_IDS);

export function isCharacterAvatarId(avatarId: string): avatarId is CharacterAvatarId {
  return CHARACTER_SET.has(avatarId);
}
