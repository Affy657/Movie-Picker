import { describe, it, expect } from 'vitest';
import { displayNameFromEmail, looksLikeEmail } from '@/features/auth/utils/authFormValidation';

describe('displayNameFromEmail', () => {
  it.each([
    ['adrien.morand63@exemple.fr', 'Adrien Morand'],
    ['sam@test.local', 'Sam'],
    ['lea_moreau+cine@exemple.fr', 'Lea Moreau'],
    ['  camille-dupont@exemple.fr ', 'Camille Dupont'],
    ['12345@exemple.fr', '12345'],
    ['cine2night@exemple.fr', 'Cine2night'],
  ])('names %s %s until the onboarding asks', (email, name) => {
    expect(displayNameFromEmail(email)).toBe(name);
  });
});

describe('looksLikeEmail', () => {
  it('accepts an address with an at sign between two parts', () => {
    expect(looksLikeEmail('camille@exemple.fr')).toBe(true);
    expect(looksLikeEmail('  camille@exemple.fr ')).toBe(true);
  });

  it('refuses an empty value, a missing at sign or spaces inside', () => {
    expect(looksLikeEmail('')).toBe(false);
    expect(looksLikeEmail('camille')).toBe(false);
    expect(looksLikeEmail('camille@')).toBe(false);
    expect(looksLikeEmail('cam ille@exemple.fr')).toBe(false);
  });
});
