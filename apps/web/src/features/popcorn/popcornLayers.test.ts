import { describe, expect, it, vi } from 'vitest';
import { cachedPopcornLayers, directPopcornLayers, type PopcornSprite } from './popcornLayers';

function fakeContext() {
  return {
    setTransform: vi.fn(),
    drawImage: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    fillRect: vi.fn(),
  };
}

function fakeCanvasFactory(drawable = true) {
  const made: Array<{ width: number; height: number; context: ReturnType<typeof fakeContext> }> =
    [];
  const create = () => {
    const entry = { width: 0, height: 0, context: fakeContext() };
    made.push(entry);
    return {
      set width(value: number) {
        entry.width = value;
      },
      set height(value: number) {
        entry.height = value;
      },
      getContext: () => (drawable ? entry.context : null),
    } as unknown as HTMLCanvasElement;
  };
  return { create, made };
}

function sprite(key: string) {
  const paint = vi.fn<PopcornSprite['paint']>();
  return { key, width: 30, height: 20, paint };
}

describe('cachedPopcornLayers', () => {
  it('paints a layer once at the screen density and copies it on the next frames', () => {
    const { create, made } = fakeCanvasFactory();
    const layers = cachedPopcornLayers(2, create);
    const screen = fakeContext();
    const clap = sprite('clap');
    layers.draw(screen as unknown as CanvasRenderingContext2D, clap, 10, 5);
    layers.draw(
      screen as unknown as CanvasRenderingContext2D,
      { ...clap, paint: vi.fn<PopcornSprite['paint']>() },
      40,
      5
    );
    expect(clap.paint).toHaveBeenCalledTimes(1);
    expect(made).toHaveLength(1);
    expect(made[0]).toMatchObject({ width: 60, height: 40 });
    expect(made[0]?.context.setTransform).toHaveBeenCalledWith(2, 0, 0, 2, 0, 0);
    expect(screen.drawImage).toHaveBeenCalledTimes(2);
    expect(screen.drawImage).toHaveBeenLastCalledWith(expect.anything(), 40, 5, 30, 20);
  });

  it('paints a new layer for another key', () => {
    const { create, made } = fakeCanvasFactory();
    const layers = cachedPopcornLayers(1, create);
    const screen = fakeContext() as unknown as CanvasRenderingContext2D;
    layers.draw(screen, sprite('light:1'), 0, 0);
    layers.draw(screen, sprite('light:0.5'), 0, 0);
    expect(made).toHaveLength(2);
  });

  it('forgets the oldest layers once it holds too many', () => {
    const { create, made } = fakeCanvasFactory();
    const layers = cachedPopcornLayers(1, create);
    const screen = fakeContext() as unknown as CanvasRenderingContext2D;
    for (let index = 0; index < 80; index++) layers.draw(screen, sprite(`key:${index}`), 0, 0);
    layers.draw(screen, sprite('key:0'), 0, 0);
    expect(made).toHaveLength(81);
    expect(made[0]).toMatchObject({ width: 0, height: 0 });
  });

  it('holds no more large layers than it is allowed', () => {
    const { create, made } = fakeCanvasFactory();
    const layers = cachedPopcornLayers(1, create, 3);
    const screen = fakeContext() as unknown as CanvasRenderingContext2D;
    for (let index = 0; index < 5; index++) layers.draw(screen, sprite(`room:${index}`), 0, 0);
    expect(made.filter(({ width }) => width > 0)).toHaveLength(3);
    layers.draw(screen, sprite('room:4'), 0, 0);
    expect(made).toHaveLength(5);
  });

  it('gives the memory of every layer back once released', () => {
    const { create, made } = fakeCanvasFactory();
    const layers = cachedPopcornLayers(2, create);
    const screen = fakeContext() as unknown as CanvasRenderingContext2D;
    layers.draw(screen, sprite('room'), 0, 0);
    layers.draw(screen, sprite('seat'), 0, 0);
    layers.release();
    expect(made.map(({ width, height }) => [width, height])).toEqual([
      [0, 0],
      [0, 0],
    ]);
    layers.draw(screen, sprite('room'), 0, 0);
    expect(made).toHaveLength(3);
  });

  it('paints straight onto the screen when no layer can be made', () => {
    const { create } = fakeCanvasFactory(false);
    const layers = cachedPopcornLayers(2, create);
    const screen = fakeContext();
    const clap = sprite('clap');
    layers.draw(screen as unknown as CanvasRenderingContext2D, clap, 12, 7);
    expect(clap.paint).toHaveBeenCalledWith(screen);
    expect(screen.translate).toHaveBeenCalledWith(12, 7);
    expect(screen.drawImage).not.toHaveBeenCalled();
  });
});

describe('directPopcornLayers', () => {
  it('paints every sprite where it stands', () => {
    const screen = fakeContext();
    const clap = sprite('clap');
    directPopcornLayers().draw(screen as unknown as CanvasRenderingContext2D, clap, 3, 4);
    expect(screen.translate).toHaveBeenCalledWith(3, 4);
    expect(clap.paint).toHaveBeenCalledWith(screen);
    expect(screen.restore).toHaveBeenCalled();
  });
});
