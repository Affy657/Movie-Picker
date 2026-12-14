import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useToggleFeedback } from '@/shared/hooks/useToggleFeedback';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import {
  removeVibrate,
  restoreElementAnimate,
  stubElementAnimate,
  stubVibrate,
} from '@/test-utils/motion';

function Saved({ saves = true }: Readonly<{ saves?: boolean }>) {
  const [on, setOn] = useState(false);
  const feedback = useToggleFeedback<HTMLButtonElement>(on);
  return (
    <>
      <button
        type="button"
        ref={feedback.ref}
        aria-pressed={on}
        onClick={() => {
          feedback.press();
          if (saves) setOn((value) => !value);
        }}
      >
        {on ? <svg data-testid="on" /> : <svg data-testid="off" />}
        Garder
      </button>
      <button type="button" onClick={() => setOn((value) => !value)}>
        Depuis ailleurs
      </button>
    </>
  );
}

describe('useToggleFeedback', () => {
  afterEach(() => {
    restoreElementAnimate();
    removeVibrate();
    vi.useRealTimers();
  });

  it('bounces the icon that shows the new state and taps the phone', async () => {
    const animate = stubElementAnimate();
    stubMatchMedia(false);
    const vibrate = stubVibrate();
    render(<Saved />);

    await userEvent.click(screen.getByRole('button', { name: 'Garder' }));

    expect(vibrate).toHaveBeenCalledWith(10);
    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.contexts[0]).toBe(screen.getByTestId('on'));
  });

  it('bounces harder when I turn it on than when I turn it off', async () => {
    const animate = stubElementAnimate();
    stubMatchMedia(false);
    render(<Saved />);
    const button = screen.getByRole('button', { name: 'Garder' });

    await userEvent.click(button);
    await userEvent.click(button);

    const peak = (call: number) => (animate.mock.calls[call]![0] as Keyframe[])[1]!.transform;
    expect(peak(0)).toBe('scale(1.3)');
    expect(peak(1)).toBe('scale(1.12)');
  });

  it('stays still when the state changes without my tap', async () => {
    const animate = stubElementAnimate();
    stubMatchMedia(false);
    render(<Saved />);

    await userEvent.click(screen.getByRole('button', { name: 'Depuis ailleurs' }));

    expect(animate).not.toHaveBeenCalled();
  });

  it('forgets a tap that changed nothing, so a later change elsewhere stays still', async () => {
    const animate = stubElementAnimate();
    stubMatchMedia(false);
    render(<Saved saves={false} />);

    await userEvent.click(screen.getByRole('button', { name: 'Garder' }));
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 5000);
    fireEvent.click(screen.getByRole('button', { name: 'Depuis ailleurs' }));

    expect(animate).not.toHaveBeenCalled();
  });
});
