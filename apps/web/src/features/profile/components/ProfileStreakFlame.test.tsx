import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import ProfileStreakFlame from './ProfileStreakFlame';

describe('ProfileStreakFlame', () => {
  it('draws a still flame that assistive technologies skip', () => {
    const { container } = render(<ProfileStreakFlame />);
    const flame = container.querySelector('svg');
    expect(flame).toHaveAttribute('aria-hidden', 'true');
    expect(container).toHaveTextContent('');
  });

  it('fills each flame with its own gradient', () => {
    const { container } = render(
      <>
        <ProfileStreakFlame />
        <ProfileStreakFlame />
      </>
    );
    const fills = [...container.querySelectorAll('path')].map((path) => path.getAttribute('fill'));
    const gradients = [...container.querySelectorAll('linearGradient')].map(
      (gradient) => `url(#${gradient.id})`
    );
    expect(fills).toEqual(gradients);
    expect(new Set(fills).size).toBe(2);
  });
});
