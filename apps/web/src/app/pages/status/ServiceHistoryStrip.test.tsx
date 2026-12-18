import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AppTestProviders } from '@/test-utils/queryWrapper';
import type { ServiceHistoryDay } from './serviceHistory';
import ServiceHistoryStrip from './ServiceHistoryStrip';

const MEASURED = { measuredMinutes: 1440, downMinutes: 0 };

const DAYS: ServiceHistoryDay[] = Array.from({ length: 10 }, (_, index) => ({
  date: `2026-12-${String(8 + index).padStart(2, '0')}`,
  site: MEASURED,
  api: MEASURED,
  database: MEASURED,
  medianLatencyMs: null,
  versions: [],
}));

const STRIP_WIDTH = 100;

function renderStrip() {
  render(
    <AppTestProviders>
      <ServiceHistoryStrip component="api" days={DAYS} incidents={[]} now="2026-12-17T12:00:00Z" />
    </AppTestProviders>
  );
  const strip = screen.getByRole('slider', { name: 'Disponibilité de l’API, jour par jour' });
  strip.getBoundingClientRect = () =>
    DOMRect.fromRect({ x: 0, y: 0, width: STRIP_WIDTH, height: 32 });
  return strip;
}

const dayAt = (index: number) => ({ clientX: (index + 0.5) * (STRIP_WIDTH / DAYS.length) });

describe('ServiceHistoryStrip', () => {
  it('describes the day under the pointer', () => {
    const strip = renderStrip();

    fireEvent.pointerMove(strip, { pointerType: 'mouse', ...dayAt(2) });

    expect(screen.getByText('Jeudi 10 décembre')).toBeInTheDocument();
  });

  it('closes the day opened by a touch that turns into a scroll', () => {
    const strip = renderStrip();

    fireEvent.pointerDown(strip, { pointerType: 'touch', ...dayAt(2) });
    fireEvent.pointerCancel(strip, { pointerType: 'touch' });

    expect(screen.queryByText('Jeudi 10 décembre')).toBeNull();
  });

  it('follows the keyboard again after a press released outside the bars', () => {
    const strip = renderStrip();

    fireEvent.pointerDown(strip, { pointerType: 'mouse', ...dayAt(2) });
    fireEvent.pointerLeave(strip, { pointerType: 'mouse' });
    fireEvent.change(strip, { target: { value: '5' } });

    expect(strip).toHaveAttribute('aria-valuetext', 'Dimanche 13 décembre, Aucune interruption');
  });
});
