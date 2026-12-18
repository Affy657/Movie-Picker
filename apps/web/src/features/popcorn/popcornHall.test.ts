import { describe, expect, it } from 'vitest';
import {
  hallCrowd,
  hallCurtainOpening,
  hallFrontRow,
  hallGeometry,
  hallRoomFade,
  hallRoomOf,
  hallRows,
  hallStartle,
  hallTintMoment,
  hallUsherProgress,
  hallWallX,
  type PopcornRoomView,
} from './popcornHall';
import { popcornStageAt } from './popcornRun';

function view(overrides: Partial<PopcornRoomView> = {}): PopcornRoomView {
  return {
    width: 600,
    height: 240,
    groundY: 204,
    scroll: 0,
    time: 30,
    stageFrom: 2,
    stageTo: 2,
    stageBlend: 1,
    stageTime: 20,
    genre: 'western',
    crawl: { intro: '', episode: '', title: '', text: '', font: '' },
    closing: 0,
    ...overrides,
  };
}

const PALACE_FILM = popcornStageAt(9500);
const PALACE_FINALE = popcornStageAt(13500);
const OPEN_FILM = popcornStageAt(17500);

describe('hall rooms', () => {
  it('starts in the blue room, then the palace, then the open air, then again', () => {
    expect(
      [0, 2000, 8000, 9500, 16000, 17500, 25500].map((points) => hallRoomOf(popcornStageAt(points)))
    ).toEqual(['blue', 'blue', 'blue', 'palace', 'palace', 'open', 'blue']);
  });
});

describe('hall seats', () => {
  it('keeps the back rows still while the bucket runs', () => {
    const still = hallRows('palace', view());
    const moved = hallRows('palace', view({ scroll: 1234 }));
    expect(moved).toEqual(still);
  });

  it('stops the back rows short of the side walls, with an aisle', () => {
    for (const room of ['palace', 'blue'] as const) {
      const geometry = hallGeometry(view());
      for (const row of hallRows(room, view())) {
        const first = row.seats[0] ?? 0;
        const last = row.seats.at(-1) ?? 0;
        expect(first).toBeGreaterThan(hallWallX(geometry, row.top, -1));
        expect(last + row.seatWidth).toBeLessThan(hallWallX(geometry, row.top, 1));
      }
    }
  });

  it('draws the far rows smaller than the front row', () => {
    const [far, near] = hallRows('blue', view());
    const front = hallFrontRow('blue', view());
    expect(far?.scale).toBeLessThan(near?.scale ?? 0);
    expect(near?.scale).toBeLessThan(front.scale);
    expect(front.scale).toBe(1);
  });

  it('fills the width with the front row indoors and leaves grass around the deck chairs', () => {
    const indoors = hallFrontRow('palace', view());
    expect(indoors.seats[0]).toBeLessThanOrEqual(0);
    expect((indoors.seats.at(-1) ?? 0) + indoors.seatWidth).toBeGreaterThanOrEqual(600);
    const open = hallFrontRow('open', view());
    expect(open.seats[0]).toBeGreaterThan(0);
    expect((open.seats.at(-1) ?? 0) + open.seatWidth).toBeLessThan(600);
  });
});

describe('hall curtain', () => {
  it('stays closed in the lobby and opens with the trailers', () => {
    expect(hallCurtainOpening(view({ stageFrom: 0, stageTo: 0, stageTime: 10 }))).toBe(0);
    expect(hallCurtainOpening(view({ stageFrom: 0, stageTo: 1, stageTime: 0 }))).toBe(0);
    expect(hallCurtainOpening(view({ stageFrom: 0, stageTo: 1, stageTime: 1 }))).toBeGreaterThan(0);
    expect(hallCurtainOpening(view({ stageFrom: 0, stageTo: 1, stageTime: 3 }))).toBe(1);
  });

  it('stays open from the film to its finale', () => {
    expect(
      hallCurtainOpening(view({ stageFrom: PALACE_FILM, stageTo: PALACE_FINALE, stageTime: 0 }))
    ).toBe(1);
  });

  it('is closed when a new room is reached, then opens on the next film', () => {
    const arrival = view({ stageFrom: PALACE_FILM - 1, stageTo: PALACE_FILM });
    expect(hallCurtainOpening({ ...arrival, stageTime: 0.2 })).toBe(0);
    expect(hallCurtainOpening({ ...arrival, stageTime: 4 })).toBe(1);
  });

  it('closes once the bucket has crashed', () => {
    expect(hallCurtainOpening(view({ closing: 0.3 }))).toBeLessThan(1);
    expect(hallCurtainOpening(view({ closing: 3 }))).toBe(0);
  });
});

describe('hall room change', () => {
  it('goes dark when the next room is reached, then lights it up', () => {
    const arrival = view({ stageFrom: OPEN_FILM - 1, stageTo: OPEN_FILM });
    expect(hallRoomFade({ ...arrival, stageTime: 0 })).toBe(1);
    expect(hallRoomFade({ ...arrival, stageTime: 0.7 })).toBeGreaterThan(0);
    expect(hallRoomFade({ ...arrival, stageTime: 2 })).toBe(0);
  });

  it('never goes dark between two parts of the same film', () => {
    expect(hallRoomFade(view({ stageFrom: 1, stageTo: 2, stageTime: 0 }))).toBe(0);
    expect(
      hallRoomFade(view({ stageFrom: PALACE_FILM, stageTo: PALACE_FINALE, stageTime: 0 }))
    ).toBe(0);
  });
});

describe('hall audience', () => {
  it('fills up for the film and empties for the credits', () => {
    expect(hallCrowd(0).fill).toBeLessThan(hallCrowd(2).fill);
    expect(hallCrowd(4).fill).toBeLessThan(hallCrowd(2).fill);
  });

  it('seats the people of a fuller hall where the people of an emptier one already sit', () => {
    expect(hallCrowd(1).fill).toBeGreaterThan(hallCrowd(0).fill);
    expect(hallCrowd(PALACE_FILM).fill).toBe(hallCrowd(2).fill);
  });

  it('raises its arms for the finale only', () => {
    expect(hallCrowd(2).cheer).toBe(false);
    expect(hallCrowd(3).cheer).toBe(true);
    expect(hallCrowd(PALACE_FINALE).cheer).toBe(true);
  });

  it('jumps now and then during a horror or a dinosaur film', () => {
    const lifts = (genre: PopcornRoomView['genre']) =>
      Array.from({ length: 140 }, (_, step) => hallStartle(view({ genre, stageTime: step / 10 })));
    expect(Math.max(...lifts('horror'))).toBeGreaterThan(2);
    expect(Math.max(...lifts('dinosaurs'))).toBeGreaterThan(2);
    expect(Math.max(...lifts('romance'))).toBe(0);
  });

  it('sits still while the screen changes', () => {
    const lifts = Array.from({ length: 140 }, (_, step) =>
      hallStartle(view({ genre: 'horror', stageFrom: 1, stageBlend: 0.5, stageTime: step / 10 }))
    );
    expect(Math.max(...lifts)).toBe(0);
  });
});

describe('hall usher', () => {
  it('walks across now and then during the film only', () => {
    const walks = (stage: number) =>
      Array.from({ length: 300 }, (_, step) =>
        hallUsherProgress(view({ stageFrom: stage, stageTo: stage, stageTime: step / 10 }))
      ).filter((progress) => progress !== null);
    expect(walks(2).length).toBeGreaterThan(0);
    for (const progress of walks(2)) {
      expect(progress).toBeGreaterThanOrEqual(0);
      expect(progress).toBeLessThanOrEqual(1);
    }
    expect(walks(0)).toEqual([]);
    expect(walks(4)).toEqual([]);
  });
});

describe('hall light from the screen', () => {
  const moment = (stage: number, stageTime: number, genre: PopcornRoomView['genre'] = 'western') =>
    hallTintMoment({ stage, stageTime, genre });

  it('names each film, each trailer and the end of the show apart', () => {
    expect(moment(2, 20)?.key).toBe('feature:western');
    expect(moment(2, 20, 'horror')?.key).toBe('feature:horror');
    const cuts = [1, 9, 17].map((stageTime) => moment(1, stageTime)?.key);
    expect(new Set(cuts).size).toBe(3);
  });

  it('throws no light from the closed curtain', () => {
    expect(moment(0, 10)).toBeNull();
  });

  it('keeps the light of the last trailer once the trailers are over', () => {
    expect(moment(1, 999)?.key).toBe(moment(1, 30)?.key);
  });

  it('samples the screen at a few moments of the film', () => {
    expect(moment(2, 20)?.samples.length).toBeGreaterThan(2);
  });
});
