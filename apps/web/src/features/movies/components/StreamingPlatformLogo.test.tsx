import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import StreamingPlatformLogo from '@/features/movies/components/StreamingPlatformLogo';
import { SHOWCASE_PROVIDERS } from '@/features/movies/api/showcaseApi';

describe('StreamingPlatformLogo', () => {
  it.each(SHOWCASE_PROVIDERS)('draws the %s logo as a decorative image', (provider) => {
    const { container } = render(<StreamingPlatformLogo provider={provider} />);

    const logo = container.querySelector('svg');
    expect(logo).toHaveAttribute('aria-hidden', 'true');
    expect(logo).toHaveAttribute('focusable', 'false');
    expect(logo?.getAttribute('viewBox')).toMatch(/^[\d. -]+$/);
    expect(logo?.querySelector('path')).not.toBeNull();
  });

  it('gives each Disney+ logo its own arc gradient', () => {
    const { container } = render(
      <>
        <StreamingPlatformLogo provider="disney-plus" />
        <StreamingPlatformLogo provider="disney-plus" />
      </>
    );

    const gradientIds = [...container.querySelectorAll('radialGradient')].map((g) => g.id);
    expect(new Set(gradientIds).size).toBe(2);
    for (const id of gradientIds) {
      expect(container.querySelector(`[fill="url(#${CSS.escape(id)})"]`)).not.toBeNull();
    }
  });
});
