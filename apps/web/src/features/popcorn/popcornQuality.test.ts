import { describe, expect, it } from 'vitest';
import { createPopcornFrameWatch, nextPopcornDensity, popcornStartDensity } from './popcornQuality';

function feed(watch: ReturnType<typeof createPopcornFrameWatch>, intervals: number[]) {
  return intervals.map((interval) => watch.record(interval)).filter(Boolean).length;
}

describe('popcornStartDensity', () => {
  it('draws at the screen density, at most twice the CSS pixels', () => {
    expect(popcornStartDensity(3)).toBe(2);
    expect(popcornStartDensity(2)).toBe(2);
    expect(popcornStartDensity(1)).toBe(1);
    expect(popcornStartDensity(0)).toBe(1);
  });
});

describe('nextPopcornDensity', () => {
  it('steps down to one and a half, then to one', () => {
    expect(nextPopcornDensity(2)).toBe(1.5);
    expect(nextPopcornDensity(1.75)).toBe(1.5);
    expect(nextPopcornDensity(1.5)).toBe(1);
    expect(nextPopcornDensity(1)).toBe(1);
  });
});

describe('createPopcornFrameWatch', () => {
  it('asks for a lighter drawing when many frames come late', () => {
    const watch = createPopcornFrameWatch();
    const stuttering = Array.from({ length: 60 }, (_, index) => (index % 2 ? 50 : 16.7));
    expect(feed(watch, stuttering)).toBe(1);
  });

  it('leaves a steady thirty frames per second alone, as in power saving mode', () => {
    const watch = createPopcornFrameWatch();
    expect(
      feed(
        watch,
        Array.from({ length: 300 }, () => 33.3)
      )
    ).toBe(0);
  });

  it('ignores a few late frames among smooth ones', () => {
    const watch = createPopcornFrameWatch();
    const smooth = Array.from({ length: 300 }, (_, index) => (index % 10 === 0 ? 40 : 16.7));
    expect(feed(watch, smooth)).toBe(0);
  });

  it('waits for a whole new window before asking again', () => {
    const watch = createPopcornFrameWatch();
    const stuttering = Array.from({ length: 119 }, (_, index) => (index % 2 ? 50 : 16.7));
    expect(feed(watch, stuttering)).toBe(1);
  });
});
