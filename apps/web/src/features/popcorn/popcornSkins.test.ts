import { afterEach, describe, expect, it } from 'vitest';
import {
  POPCORN_SKIN_KEY,
  POPCORN_SKINS,
  popcornSkinUnlocked,
  readPopcornSkin,
  savePopcornSkin,
  wornPopcornSkin,
} from './popcornSkins';

afterEach(() => {
  localStorage.clear();
});

describe('popcorn skins', () => {
  it('unlocks each skin with the record that reaches its stage', () => {
    const caramel = POPCORN_SKINS.find((skin) => skin.id === 'caramel');
    expect(caramel).toBeDefined();
    expect(popcornSkinUnlocked('classic', 0)).toBe(true);
    expect(popcornSkinUnlocked('caramel', 2199)).toBe(false);
    expect(popcornSkinUnlocked('caramel', 2200)).toBe(true);
    expect(popcornSkinUnlocked('glasses', 5000)).toBe(true);
    expect(popcornSkinUnlocked('gold', 7999)).toBe(false);
  });

  it('remembers the chosen skin on the device', () => {
    expect(readPopcornSkin()).toBe('classic');
    savePopcornSkin('glasses');
    expect(readPopcornSkin()).toBe('glasses');
    localStorage.setItem(POPCORN_SKIN_KEY, 'inconnu');
    expect(readPopcornSkin()).toBe('classic');
  });

  it('wears the classic bucket while the chosen one is still locked', () => {
    expect(wornPopcornSkin('gold', 9000)).toBe('gold');
    expect(wornPopcornSkin('gold', 100)).toBe('classic');
  });
});
