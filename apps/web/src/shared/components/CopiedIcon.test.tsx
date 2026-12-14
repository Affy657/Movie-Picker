import { afterEach, describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { Copy } from 'lucide-react';
import CopiedIcon from '@/shared/components/CopiedIcon';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import { restoreElementAnimate, stubElementAnimate } from '@/test-utils/motion';

function renderIcon(copied: boolean) {
  return render(
    <span data-testid="slot">
      <CopiedIcon copied={copied} idle={Copy} />
    </span>
  );
}

describe('CopiedIcon', () => {
  afterEach(() => {
    restoreElementAnimate();
  });

  it('shows the idle icon, then a check once the link is copied', () => {
    const { rerender } = renderIcon(false);
    expect(screen.getByTestId('slot').querySelector('.lucide-copy')).not.toBeNull();

    rerender(
      <span data-testid="slot">
        <CopiedIcon copied idle={Copy} />
      </span>
    );
    expect(screen.getByTestId('slot').querySelector('.lucide-check')).not.toBeNull();
  });

  it('pops the check in when the copy happens, not when it is already there', () => {
    const animate = stubElementAnimate();
    stubMatchMedia(false);
    const { rerender } = renderIcon(true);
    expect(animate).not.toHaveBeenCalled();

    rerender(
      <span data-testid="slot">
        <CopiedIcon copied={false} idle={Copy} />
      </span>
    );
    rerender(
      <span data-testid="slot">
        <CopiedIcon copied idle={Copy} />
      </span>
    );

    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.contexts[0]).toBe(
      screen.getByTestId('slot').querySelector('.lucide-check')
    );
  });
});
