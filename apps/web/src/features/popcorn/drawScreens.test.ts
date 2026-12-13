import { describe, expect, it, vi } from 'vitest';
import { drawGenreFeature, type PopcornCrawl } from './drawGenres';
import {
  drawAdventureStage,
  drawCreditsStage,
  drawFinaleStage,
  drawTrailersStage,
} from './drawStages';
import { POPCORN_PAINT_TOKENS, type PopcornPaint } from './popcornPalette';
import { POPCORN_GENRES } from './popcornRun';

type Call = { name: string; args: unknown[] };

function recordingContext() {
  const calls: Call[] = [];
  const gradient = { addColorStop: () => undefined };
  const target: Record<string, unknown> = {
    globalAlpha: 1,
    measureText: (text: string) => ({ width: text.length * 6 }),
  };
  const context = new Proxy(target, {
    get(store, key: string) {
      if (key in store) return store[key];
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => gradient;
      return (...args: unknown[]) => {
        calls.push({ name: key, args });
      };
    },
    set(store, key: string, value) {
      store[key] = value;
      if (key === 'fillStyle' || key === 'globalAlpha') calls.push({ name: key, args: [value] });
      return true;
    },
  });
  return { context: context as unknown as CanvasRenderingContext2D, calls };
}

const paint = Object.fromEntries(
  Object.keys(POPCORN_PAINT_TOKENS).map((key) => [key, `paint-${key}`])
) as PopcornPaint;

const screen = { x: 40, y: 20, width: 320, height: 150 };

const crawl: PopcornCrawl = {
  intro: 'Il y a bien longtemps, dans une salle obscure…',
  episode: 'ÉPISODE XII',
  title: 'LE RETOUR DU POP-CORN',
  text: 'La séance a commencé. Un pot de pop-corn traverse la salle.\n\nLe rang F a voté contre le pop-corn sucré.',
  font: 'sans-serif',
};

function texts(calls: Call[]): string[] {
  return calls.filter((call) => call.name === 'fillText').map((call) => String(call.args[0]));
}

function fillStyles(calls: Call[]): string[] {
  return calls.filter((call) => call.name === 'fillStyle').map((call) => String(call.args[0]));
}

function signature(calls: Call[]): string {
  return JSON.stringify(calls.map((call) => [call.name, call.args]));
}

function drawGenre(genre: (typeof POPCORN_GENRES)[number], stageTime: number, time = stageTime) {
  const { context, calls } = recordingContext();
  const adventure = vi.fn();
  drawGenreFeature(context, paint, { genre, screen, time, stageTime, crawl }, adventure);
  return { calls, adventure };
}

describe('drawGenreFeature', () => {
  it.each(POPCORN_GENRES.filter((genre) => genre !== 'adventure' && genre !== 'saga'))(
    'paints the %s film on the screen itself',
    (genre) => {
      const { calls, adventure } = drawGenre(genre, 30);
      expect(adventure).not.toHaveBeenCalled();
      expect(
        calls.filter((call) => call.name === 'fill' || call.name === 'fillRect').length
      ).toBeGreaterThan(5);
      expect(texts(calls)).toEqual([]);
    }
  );

  it('hands the adventure film to the stage drawing', () => {
    const { calls, adventure } = drawGenre('adventure', 30);
    expect(adventure).toHaveBeenCalledOnce();
    expect(calls).toEqual([]);
  });

  it.each(['western', 'pirates', 'dinosaurs', 'romance'] as const)(
    'moves the %s film from one moment to the next',
    (genre) => {
      expect(signature(drawGenre(genre, 30, 1).calls)).not.toBe(
        signature(drawGenre(genre, 30, 2.5).calls)
      );
    }
  );

  it('flies a bike across the full moon of the science fiction film, now and then', () => {
    const fills = (time: number) => fillStyles(drawGenre('scifi', 30, time).calls);
    expect(fills(1.75)).toContain('paint-amber100');
    expect(fills(1.75)).toContain('paint-blue950');
    expect(fills(6)).toContain('paint-amber100');
    expect(fills(6)).not.toContain('paint-blue950');
    expect(fills(11.75)).toContain('paint-blue950');
  });

  it('circles a shark fin around the galleon, in front of it then behind it', () => {
    const finInFront = (time: number) => {
      const fills = fillStyles(drawGenre('pirates', 30, time).calls);
      return fills.lastIndexOf('paint-rose300') > fills.lastIndexOf('paint-purple950');
    };
    expect(finInFront(2)).toBe(true);
    expect(finInFront(6)).toBe(false);
  });

  it('plays the science fiction film without any crawl', () => {
    expect(texts(drawGenre('scifi', 1).calls)).toEqual([]);
    expect(texts(drawGenre('scifi', 8).calls)).toEqual([]);
  });

  it('opens the space saga on the intro line, over the stars alone', () => {
    const shown = texts(drawGenre('saga', 1).calls).join(' ');
    expect(shown).toContain('Il y a bien longtemps');
    expect(shown).not.toContain('ÉPISODE XII');
  });

  it('rolls the episode and its title after the intro', () => {
    const shown = texts(drawGenre('saga', 8).calls);
    expect(shown).toContain('ÉPISODE XII');
    expect(shown).toContain('LE RETOUR DU POP-CORN');
    expect(shown.join(' ')).not.toContain('Il y a bien longtemps');
  });

  it('keeps the long text rolling for most of the film, paragraph after paragraph', () => {
    expect(texts(drawGenre('saga', 12).calls).join(' ')).toContain('La séance a commencé.');
    const later = texts(drawGenre('saga', 16.5).calls);
    expect(later.join(' ')).toContain('Le rang F');
    expect(later).not.toContain('ÉPISODE XII');
  });

  it('leaves only the stars once the text has rolled by', () => {
    const { calls } = drawGenre('saga', 400);
    expect(texts(calls)).toEqual([]);
    expect(calls.filter((call) => call.name === 'fillRect').length).toBeGreaterThan(20);
  });
});

function drawn(draw: (context: CanvasRenderingContext2D) => void) {
  const { context, calls } = recordingContext();
  draw(context);
  return calls;
}

describe('drawTrailersStage', () => {
  const trailers = (stageTime: number) =>
    drawn((context) => drawTrailersStage(context, paint, screen, stageTime));

  it('plays four different cuts, one after the other', () => {
    const cuts = [1, 9, 17, 25].map((at) => signature(trailers(at)));
    expect(new Set(cuts).size).toBe(4);
  });

  it('holds the title card once the four cuts have played', () => {
    const shapes = (stageTime: number) =>
      signature(trailers(stageTime).filter((call) => call.name !== 'globalAlpha'));
    expect(shapes(34)).toBe(shapes(60));
    expect(signature(trailers(34))).not.toBe(signature(trailers(1)));
  });

  it('opens each cut from black', () => {
    const start = trailers(8.01).filter((call) => call.name === 'globalAlpha');
    const middle = trailers(12).filter((call) => call.name === 'globalAlpha');
    expect(start.some((call) => Number(call.args[0]) > 0.7)).toBe(true);
    expect(middle.some((call) => Number(call.args[0]) > 0.7 && Number(call.args[0]) < 1)).toBe(
      false
    );
  });

  it('treats a negative stage time as the first frame', () => {
    expect(signature(trailers(-3))).toBe(signature(trailers(0)));
  });
});

describe('screen stages', () => {
  it.each([
    ['adventure', drawAdventureStage],
    ['finale', drawFinaleStage],
    ['credits', drawCreditsStage],
  ] as const)('animates the %s screen', (_name, draw) => {
    const first = drawn((context) => draw(context, paint, screen, 1));
    const later = drawn((context) => draw(context, paint, screen, 4));
    expect(first.length).toBeGreaterThan(5);
    expect(signature(first)).not.toBe(signature(later));
  });

  it('sends an explorer running from a boulder across the adventure screen, now and then', () => {
    const fills = (time: number) =>
      fillStyles(drawn((context) => drawAdventureStage(context, paint, screen, time)));
    for (const time of [2, 16]) {
      expect(fills(time)).toContain('paint-amber700');
      expect(fills(time)).toContain('paint-slate400');
    }
    expect(fills(8)).not.toContain('paint-amber700');
    expect(fills(8)).not.toContain('paint-slate400');
  });

  it('keeps the credit rows inside the screen', () => {
    const rows = drawn((context) => drawCreditsStage(context, paint, screen, 12)).filter(
      (call) => call.name === 'fillRect' || call.name === 'roundRect'
    );
    for (const call of rows) {
      const [left, , width] = call.args as [number, number, number, number];
      expect(left).toBeGreaterThanOrEqual(screen.x);
      expect(left + width).toBeLessThanOrEqual(screen.x + screen.width);
    }
  });
});
