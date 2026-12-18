import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, waitFor } from '@testing-library/react';
import SpinningWheel from './SpinningWheel';
import type { MovieData } from '@/shared/types/movie';
import { randomCenteredUnit } from '@/shared/utils/random';

vi.mock('@/shared/utils/random', () => ({ randomCenteredUnit: vi.fn(() => 0) }));

type ArcCall = { radius: number; start: number; end: number };

const FULL_TURN = 2 * Math.PI;

function makeMovies(n: number): MovieData[] {
  return Array.from({ length: n }, (_, i) => ({
    id: `m${i}`,
    eventId: 'e1',
    participantId: 'p1',
    tmdbId: i + 1,
    title: `Film ${i + 1}`,
    year: '2024',
    posterPath: null,
    proposerPseudo: 'Alice',
    score: 0,
    up: 0,
    down: 0,
  }));
}

function stubMatchMedia(matches: boolean) {
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
  );
}

function stubFrames(): Array<FrameRequestCallback> {
  const frames: Array<FrameRequestCallback> = [];
  vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
    frames.push(callback);
    return frames.length;
  });
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  return frames;
}

describe('SpinningWheel', () => {
  const originalGetContext = HTMLCanvasElement.prototype.getContext;
  let rotateCalls: number[] = [];
  let arcCalls: ArcCall[] = [];
  let labels: Array<{ text: string; font: string }> = [];
  let fills: string[] = [];
  let blurredDraws = 0;
  let measuredCharWidth = 0;

  function sliceArcs(): ArcCall[] {
    const sliceRadius = Math.max(
      ...arcCalls.filter((call) => call.end - call.start < FULL_TURN - 1e-9).map((c) => c.radius)
    );
    return arcCalls.filter(
      (call) => call.radius === sliceRadius && call.end - call.start < FULL_TURN - 1e-9
    );
  }

  beforeEach(() => {
    rotateCalls = [];
    arcCalls = [];
    labels = [];
    fills = [];
    blurredDraws = 0;
    measuredCharWidth = 0;
    document.documentElement.style.setProperty('--color-wheel-dim', 'dim');
    vi.mocked(randomCenteredUnit).mockReturnValue(0);
    HTMLCanvasElement.prototype.getContext = vi.fn(function () {
      const ctx = {
        font: '',
        fillStyle: '',
        shadowBlur: 0,
        clearRect: vi.fn(),
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        bezierCurveTo: vi.fn(),
        arc: (_x: number, _y: number, radius: number, start: number, end: number) =>
          arcCalls.push({ radius, start, end }),
        closePath: vi.fn(),
        fill: () => {
          fills.push(String(ctx.fillStyle));
          if (ctx.shadowBlur > 0) blurredDraws++;
        },
        stroke: vi.fn(),
        save: vi.fn(),
        restore: vi.fn(),
        translate: vi.fn(),
        rotate: (angle: number) => rotateCalls.push(angle),
        scale: vi.fn(),
        fillText: (text: string) => labels.push({ text, font: ctx.font }),
        drawImage: vi.fn(),
        measureText: (text: string) => ({ width: text.length * measuredCharWidth }),
      };
      return ctx;
    }) as unknown as typeof HTMLCanvasElement.prototype.getContext;
  });

  afterEach(() => {
    HTMLCanvasElement.prototype.getContext = originalGetContext;
    document.documentElement.style.removeProperty('--color-wheel-dim');
    vi.unstubAllGlobals();
  });

  it('respecte prefers-reduced-motion : ne joue pas le tirage anime et termine directement', async () => {
    stubMatchMedia(true);
    const onStop = vi.fn();
    const onDone = vi.fn();

    render(
      <SpinningWheel movies={makeMovies(3)} winnerIndex={1} onStop={onStop} onDone={onDone} />
    );

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it('sans preference reduced-motion : n’appelle pas onDone immediatement', () => {
    stubMatchMedia(false);
    const onDone = vi.fn();

    render(<SpinningWheel movies={makeMovies(3)} winnerIndex={1} onDone={onDone} />);

    expect(onDone).not.toHaveBeenCalled();
  });

  it('aucun libelle n’est dessine a l’envers, quel que soit le nombre de films', () => {
    stubMatchMedia(true);

    render(<SpinningWheel movies={makeMovies(22)} winnerIndex={7} onDone={vi.fn()} />);

    expect(rotateCalls.length).toBeGreaterThanOrEqual(22);
    for (const angle of rotateCalls) {
      expect(Math.cos(angle)).toBeGreaterThan(-1e-9);
    }
  });

  it('paints labels and glows ahead, never while the wheel turns', () => {
    stubMatchMedia(false);
    const frames = stubFrames();

    render(<SpinningWheel movies={makeMovies(6)} winnerIndex={2} onDone={vi.fn()} />);
    frames.shift()!(0);
    const labelsBefore = labels.length;
    const blurredBefore = blurredDraws;
    frames.shift()!(16);
    frames.shift()!(32);

    expect(labelsBefore).toBe(6);
    expect(labels).toHaveLength(labelsBefore);
    expect(blurredDraws).toBe(blurredBefore);
  });

  it('prepares the lit wheel while it spins, so the stop frame paints no label', () => {
    stubMatchMedia(false);
    const frames = stubFrames();
    const onStop = vi.fn();

    render(
      <SpinningWheel
        movies={makeMovies(6)}
        winnerIndex={2}
        durationMs={2000}
        onStop={onStop}
        onDone={vi.fn()}
      />
    );
    for (let ts = 0; ts < 1400; ts += 16) frames.shift()!(ts);
    const labelsBeforeStop = labels.length;
    frames.shift()!(1450);

    expect(labelsBeforeStop).toBe(12);
    expect(onStop).toHaveBeenCalledOnce();
    expect(labels).toHaveLength(labelsBeforeStop);
  });

  it('lights the winning slice before handing over, and ends on the time it is given', () => {
    stubMatchMedia(false);
    const frames = stubFrames();
    const onStop = vi.fn();
    const onDone = vi.fn();

    render(
      <SpinningWheel
        movies={makeMovies(3)}
        winnerIndex={1}
        onStop={onStop}
        onDone={onDone}
        durationMs={2000}
      />
    );
    frames.shift()!(0);
    frames.shift()!(1300);
    expect(onStop).not.toHaveBeenCalled();

    frames.shift()!(1450);
    expect(onStop).toHaveBeenCalledTimes(1);
    expect(onDone).not.toHaveBeenCalled();

    frames.shift()!(1950);
    expect(onDone).not.toHaveBeenCalled();

    frames.shift()!(2000);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(onStop).toHaveBeenCalledTimes(1);
  });

  it('stops for good when closed mid-spin, with no fanfare and no hand-over', () => {
    stubMatchMedia(false);
    const frames = stubFrames();
    const onStop = vi.fn();
    const onDone = vi.fn();

    const { unmount } = render(
      <SpinningWheel
        movies={makeMovies(4)}
        winnerIndex={1}
        durationMs={2000}
        onStop={onStop}
        onDone={onDone}
      />
    );
    frames.shift()!(0);
    unmount();

    expect(cancelAnimationFrame).toHaveBeenCalled();
    expect(onStop).not.toHaveBeenCalled();
    expect(onDone).not.toHaveBeenCalled();
  });

  it('tells each slice passing under the pointer, slower and slower', () => {
    stubMatchMedia(false);
    const frames = stubFrames();
    const onSliceChange = vi.fn();

    render(
      <SpinningWheel
        movies={makeMovies(6)}
        winnerIndex={0}
        onSliceChange={onSliceChange}
        onDone={vi.fn()}
        durationMs={2000}
      />
    );
    for (let ts = 0; ts <= 1400; ts += 16) frames.shift()!(ts);

    const speeds = onSliceChange.mock.calls.map(([speed]) => speed as number);
    expect(speeds.length).toBeGreaterThan(6);
    expect(speeds[0]).toBeGreaterThan(speeds.at(-1)!);
  });

  it('writes only the titles, never the chances', () => {
    stubMatchMedia(true);

    render(
      <SpinningWheel movies={makeMovies(2)} weights={[2, 1]} winnerIndex={0} onDone={vi.fn()} />
    );

    expect(new Set(labels.map((label) => label.text))).toEqual(new Set(['Film 1', 'Film 2']));
  });

  it('writes every title in the same size, whatever the size of its slice', () => {
    stubMatchMedia(true);

    render(
      <SpinningWheel
        movies={makeMovies(4)}
        weights={[5, 3, 2, 2]}
        winnerIndex={0}
        onDone={vi.fn()}
      />
    );

    expect(new Set(labels.map((label) => label.font)).size).toBe(1);
  });

  it('keeps one size when a heavy favourite narrows the other slices', () => {
    stubMatchMedia(true);
    const weights = [21, ...Array.from({ length: 14 }, () => 1)];

    render(
      <SpinningWheel movies={makeMovies(15)} weights={weights} winnerIndex={0} onDone={vi.fn()} />
    );

    expect(labels.length).toBeGreaterThanOrEqual(15);
    expect(new Set(labels.map((label) => label.font)).size).toBe(1);
  });

  it('leaves a slice too narrow for any title blank rather than spill over its neighbours', () => {
    stubMatchMedia(true);

    render(
      <SpinningWheel
        movies={makeMovies(3)}
        weights={[100, 1, 1]}
        winnerIndex={0}
        onDone={vi.fn()}
      />
    );

    expect(new Set(labels.map((label) => label.text))).toEqual(new Set(['Film 1']));
  });

  it('still titles every slice of a crowded wheel', () => {
    stubMatchMedia(true);

    render(<SpinningWheel movies={makeMovies(60)} winnerIndex={0} onDone={vi.fn()} />);

    expect(new Set(labels.map((label) => label.text)).size).toBe(60);
  });

  it('sizes each slice in proportion to its weight', () => {
    stubMatchMedia(true);

    render(
      <SpinningWheel movies={makeMovies(3)} weights={[1, 5, 2]} winnerIndex={1} onDone={vi.fn()} />
    );

    const sweeps = sliceArcs()
      .slice(0, 3)
      .map((slice) => slice.end - slice.start);
    expect(sweeps[0]).toBeCloseTo((FULL_TURN * 1) / 8);
    expect(sweeps[1]).toBeCloseTo((FULL_TURN * 5) / 8);
    expect(sweeps[2]).toBeCloseTo((FULL_TURN * 2) / 8);
  });

  it('dims every slice but the winner once the wheel has stopped', () => {
    stubMatchMedia(true);

    render(<SpinningWheel movies={makeMovies(5)} winnerIndex={3} onDone={vi.fn()} />);

    expect(fills.filter((fill) => fill === 'dim')).toHaveLength(4);
  });

  it.each([
    { films: 6, linesPerTitle: 2 },
    { films: 22, linesPerTitle: 1 },
  ])(
    'wraps a long title on two lines only where its slice leaves room ($films films)',
    ({ films, linesPerTitle }) => {
      stubMatchMedia(false);
      stubFrames();
      measuredCharWidth = 8;
      const movies = makeMovies(films).map((movie) => ({
        ...movie,
        title: 'Le Fabuleux Destin d’Amélie Poulain',
      }));

      render(<SpinningWheel movies={movies} winnerIndex={0} onDone={vi.fn()} />);

      expect(labels).toHaveLength(films * linesPerTitle);
    }
  );
});
