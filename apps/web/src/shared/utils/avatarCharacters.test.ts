import { describe, expect, expectTypeOf, it } from 'vitest';
import type { ApiSchemas } from '@/shared/api/contract';
import { fr } from '@/shared/i18n/locales/fr';
import { en } from '@/shared/i18n/locales/en';
import {
  AVATAR_UNIVERSES,
  CHARACTER_AVATAR_IDS,
  isCharacterAvatarId,
  type CharacterAvatarId,
} from '@/shared/utils/avatarCharacters';
import type { LegacyAvatarId } from '@/shared/utils/avatar';

const PORTRAIT_FILES = Object.keys(import.meta.glob('../../../public/avatars/characters/*'));

type SelectableAvatarId = NonNullable<ApiSchemas['PatchUserProfileRequest']['avatarId']>;

describe('avatar characters', () => {
  it('lists every avatar the API accepts, as a character or as an older robot or emoji', () => {
    expectTypeOf<Exclude<SelectableAvatarId, CharacterAvatarId | LegacyAvatarId>>().toBeNever();
    expectTypeOf<Exclude<CharacterAvatarId, SelectableAvatarId>>().toBeNever();
  });

  it('groups 96 portraits in 12 universes of 8', () => {
    expect(AVATAR_UNIVERSES).toHaveLength(12);
    for (const universe of AVATAR_UNIVERSES) expect(universe.ids).toHaveLength(8);
    expect(new Set(CHARACTER_AVATAR_IDS).size).toBe(96);
  });

  it('has one drawing per character, and no drawing left out of the catalog', () => {
    const byName = (a: string, b: string) => a.localeCompare(b);
    const drawings = PORTRAIT_FILES.map((path) => path.replace(/^.*\/(.+)\.svg$/, '$1'));

    expect(drawings.sort(byName)).toEqual([...CHARACTER_AVATAR_IDS].sort(byName));
  });

  it('names every character and every universe in French and in English', () => {
    for (const locale of [fr, en]) {
      const account = locale.auth.account;
      for (const universe of AVATAR_UNIVERSES) {
        expect(account.avatarUniverses[universe.key]).toBeTruthy();
        for (const id of universe.ids) expect(account.avatarCharacters[id]).toBeTruthy();
      }
    }
  });

  it.each([
    ['sheriff', true],
    ['penguin', true],
    ['bolt', false],
    ['photo:0123456789abcdef0123456789abcdef', false],
    ['', false],
  ])('tells whether %s is a character', (avatarId, expected) => {
    expect(isCharacterAvatarId(avatarId)).toBe(expected);
  });
});
