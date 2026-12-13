import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { restoreElementAnimate, stubElementAnimate } from '@/test-utils/motion';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import RollingCount from './RollingCount';

function firstKeyframe(animate: ReturnType<typeof stubElementAnimate>) {
  const [keyframes] = animate.mock.calls[0] as unknown as [Keyframe[]];
  return keyframes[0];
}

describe('RollingCount', () => {
  afterEach(() => {
    restoreElementAnimate();
    vi.unstubAllGlobals();
  });

  it('shows the value without moving on first render', () => {
    const animate = stubElementAnimate();
    stubMatchMedia(false);

    render(<RollingCount value={3} />);

    expect(screen.getByText('3')).toBeInTheDocument();
    expect(animate).not.toHaveBeenCalled();
  });

  it('rolls a higher value in from below', () => {
    const animate = stubElementAnimate();
    stubMatchMedia(false);
    const { rerender } = render(<RollingCount value={3} />);

    rerender(<RollingCount value={4} />);

    expect(screen.getByText('4')).toBeInTheDocument();
    expect(animate).toHaveBeenCalledTimes(1);
    expect(firstKeyframe(animate)).toMatchObject({ transform: 'translateY(100%)' });
  });

  it('rolls a lower value in from above', () => {
    const animate = stubElementAnimate();
    stubMatchMedia(false);
    const { rerender } = render(<RollingCount value={3} />);

    rerender(<RollingCount value={2} />);

    expect(firstKeyframe(animate)).toMatchObject({ transform: 'translateY(-100%)' });
  });

  it('stays still when the value does not change', () => {
    const animate = stubElementAnimate();
    stubMatchMedia(false);
    const { rerender } = render(<RollingCount value={3} />);

    rerender(<RollingCount value={3} className="other" />);

    expect(animate).not.toHaveBeenCalled();
  });

  it('stays still under reduced motion', () => {
    const animate = stubElementAnimate();
    stubMatchMedia(true);
    const { rerender } = render(<RollingCount value={3} />);

    rerender(<RollingCount value={5} />);

    expect(screen.getByText('5')).toBeInTheDocument();
    expect(animate).not.toHaveBeenCalled();
  });
});
