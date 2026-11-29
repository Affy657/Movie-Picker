import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useLongPress } from '@/shared/hooks/useLongPress';

function Pressable({
  onLongPress,
  onClick,
}: Readonly<{ onLongPress: () => void; onClick: () => void }>) {
  const press = useLongPress(onLongPress);
  return (
    <span {...press}>
      <button type="button" onClick={onClick}>
        Pastille
      </button>
    </span>
  );
}

const onLongPress = vi.fn();
const onClick = vi.fn();

beforeEach(() => {
  vi.useFakeTimers();
  onLongPress.mockReset();
  onClick.mockReset();
  render(<Pressable onLongPress={onLongPress} onClick={onClick} />);
});

afterEach(() => {
  vi.useRealTimers();
});

function button() {
  return screen.getByRole('button', { name: 'Pastille' });
}

describe('useLongPress', () => {
  it('fires after a finger rests on the element, and swallows the click that follows', () => {
    fireEvent.pointerDown(button(), { pointerType: 'touch' });
    vi.advanceTimersByTime(500);
    fireEvent.pointerUp(button(), { pointerType: 'touch' });
    fireEvent.click(button());

    expect(onLongPress).toHaveBeenCalledOnce();
    expect(onClick).not.toHaveBeenCalled();
  });

  it('lets a short tap through as a click', () => {
    fireEvent.pointerDown(button(), { pointerType: 'touch' });
    vi.advanceTimersByTime(200);
    fireEvent.pointerUp(button(), { pointerType: 'touch' });
    fireEvent.click(button());
    vi.advanceTimersByTime(1000);

    expect(onLongPress).not.toHaveBeenCalled();
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('gives up when the finger scrolls away', () => {
    fireEvent.pointerDown(button(), { pointerType: 'touch' });
    fireEvent.pointerCancel(button(), { pointerType: 'touch' });
    vi.advanceTimersByTime(1000);

    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('ignores the mouse, which has hover for that', () => {
    fireEvent.pointerDown(button(), { pointerType: 'mouse' });
    vi.advanceTimersByTime(1000);

    expect(onLongPress).not.toHaveBeenCalled();
  });

  it('lets a mouse click through after a long press that ended without a click', () => {
    fireEvent.pointerDown(button(), { pointerType: 'touch' });
    vi.advanceTimersByTime(500);
    fireEvent.pointerUp(button(), { pointerType: 'touch' });
    fireEvent.pointerDown(button(), { pointerType: 'mouse' });
    fireEvent.click(button());

    expect(onClick).toHaveBeenCalledOnce();
  });

  it('keeps the system menu away during a long press', () => {
    fireEvent.pointerDown(button(), { pointerType: 'touch' });
    vi.advanceTimersByTime(500);

    expect(fireEvent.contextMenu(button())).toBe(false);
  });
});
