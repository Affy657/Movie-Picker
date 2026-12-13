import { describe, expect, it } from 'vitest';
import { guestNamesake, pseudoOnJoining } from '@/features/events/lib/guestName';

const people = [
  { id: 'p1', pseudo: 'Léa', isGuest: false },
  { id: 'p2', pseudo: 'Hugo', isGuest: true },
  { id: 'p3', pseudo: 'Hugo 2', isGuest: true },
];

describe('guestNamesake', () => {
  it('finds a guest with the same first name, whatever the case and accents', () => {
    expect(guestNamesake(people, ' húgo ')).toBe('Hugo');
  });

  it('ignores a member with the same name, and an empty name', () => {
    expect(guestNamesake(people, 'lea')).toBeNull();
    expect(guestNamesake(people, '  ')).toBeNull();
  });
});

describe('pseudoOnJoining', () => {
  it('keeps a free name as typed, trimmed', () => {
    expect(pseudoOnJoining(people, ' Inès ')).toBe('Inès');
  });

  it('predicts the number the night adds to a taken name, like the server', () => {
    expect(pseudoOnJoining(people, 'hugo')).toBe('hugo 3');
    expect(pseudoOnJoining(people, 'LÉA')).toBe('LÉA 2');
  });
});
