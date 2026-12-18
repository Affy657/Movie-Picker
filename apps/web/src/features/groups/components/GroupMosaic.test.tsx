import { describe, expect, it } from 'vitest';
import { render } from '@testing-library/react';
import GroupMosaic from './GroupMosaic';

describe('GroupMosaic', () => {
  it('fills its square tiles with the faces alone, without the round frames that would spill over', () => {
    const { container } = render(
      <GroupMosaic
        people={[
          { avatarId: 'cat', avatarFrame: 'flame', displayName: 'Léa' },
          { avatarId: 'cop', avatarFrame: 'critic', displayName: 'Tom' },
        ]}
      />
    );

    expect(container.querySelectorAll('img')).toHaveLength(2);
    expect(container.querySelector('[data-frame]')).toBeNull();
  });
});
