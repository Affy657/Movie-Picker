import { describe, expect, it } from 'vitest';
import { popcornAlpha, popcornMix, popcornRgb, popcornVividTint } from './popcornColor';

describe('popcorn colours', () => {
  it('reads the colours that the tokens and the canvas give back', () => {
    expect(popcornRgb('#05070d')).toEqual([5, 7, 13]);
    expect(popcornRgb('#fff')).toEqual([255, 255, 255]);
    expect(popcornRgb('rgb(12, 34, 56)')).toEqual([12, 34, 56]);
    expect(popcornRgb('rgba(12 34 56 / 0.5)')).toEqual([12, 34, 56]);
  });

  it('falls back to black on a colour it cannot read', () => {
    expect(popcornRgb('')).toEqual([0, 0, 0]);
    expect(popcornRgb('tomato')).toEqual([0, 0, 0]);
  });

  it('mixes two colours, held within the two', () => {
    expect(popcornMix('#000000', '#ffffff', 0.5)).toBe('#808080');
    expect(popcornMix('#000000', '#ffffff', 2)).toBe('#ffffff');
    expect(popcornMix('#000000', '#ffffff', -1)).toBe('#000000');
  });

  it('makes a colour see-through', () => {
    expect(popcornAlpha('#60a5fa', 0.25)).toBe('#60a5fa40');
    expect(popcornAlpha('#60a5fa', 3)).toBe('#60a5faff');
    expect(popcornAlpha('#60a5fa40', 1)).toBe('#60a5faff');
  });

  it('turns the mean colour of the screen into a vivid light of the same hue', () => {
    const red = popcornVividTint(120, 20, 20);
    const [r, g, b] = popcornRgb(red.color);
    expect(r).toBeGreaterThan(g + 80);
    expect(g).toBe(b);
    expect(popcornRgb(popcornVividTint(20, 20, 120).color)[2]).toBeGreaterThan(200);
  });

  it('throws a weak light from a dark screen and a strong one from a bright screen', () => {
    expect(popcornVividTint(10, 10, 20).strength).toBeCloseTo(0.35);
    expect(popcornVividTint(220, 200, 180).strength).toBe(1);
  });

  it('keeps a grey screen grey', () => {
    const [r, g, b] = popcornRgb(popcornVividTint(90, 90, 90).color);
    expect(r).toBe(g);
    expect(g).toBe(b);
  });
});
