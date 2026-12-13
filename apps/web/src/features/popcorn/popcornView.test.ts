import { describe, expect, it } from 'vitest';
import { popcornView, popcornWorldSize } from './popcornView';

describe('popcornView', () => {
  it('draws at full size on a screen as wide as the computer scene', () => {
    expect(popcornView(720, 240)).toEqual({ width: 720, height: 240, scale: 1 });
  });

  it('shrinks the computer scene to fit the width of a phone', () => {
    const view = popcornView(390, 156);
    expect(view.scale).toBeCloseTo(0.65);
    const world = popcornWorldSize(view);
    expect(world.width).toBeCloseTo(600);
    expect(world.height).toBeCloseTo(240);
  });
});
