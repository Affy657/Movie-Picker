import { beforeEach, describe, expect, it } from 'vitest';
import {
  forgetPasskeyHere,
  passkeysHere,
  rememberPasskeyHere,
} from '@/features/auth/passkeys/passkeysHere';

describe('passkeysHere', () => {
  beforeEach(() => localStorage.clear());

  it('remembers the passkeys used on this browser', () => {
    rememberPasskeyHere('pk1');
    rememberPasskeyHere('pk2');
    rememberPasskeyHere('pk1');

    expect([...passkeysHere()]).toEqual(['pk2', 'pk1']);
  });

  it('forgets a deleted passkey', () => {
    rememberPasskeyHere('pk1');

    forgetPasskeyHere('pk1');

    expect(passkeysHere().size).toBe(0);
  });

  it('keeps the twenty latest', () => {
    for (let i = 0; i < 25; i++) rememberPasskeyHere(`pk${i}`);

    expect(passkeysHere().size).toBe(20);
    expect(passkeysHere().has('pk24')).toBe(true);
    expect(passkeysHere().has('pk0')).toBe(false);
  });

  it('ignores a damaged entry', () => {
    localStorage.setItem('mp.passkeys-here', '{not json');

    expect(passkeysHere().size).toBe(0);
  });
});
