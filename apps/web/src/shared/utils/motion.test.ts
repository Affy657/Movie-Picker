import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  removeElementAnimate,
  restoreElementAnimate,
  stubElementAnimate as stubAnimate,
} from '@/test-utils/motion';
import { stubMatchMedia } from '@/test-utils/matchMedia';
import {
  animateElement,
  flashElement,
  motionAllowed,
  pulseElement,
  rollElementIn,
  slideElementFrom,
  arriveElement,
  swingElement,
} from './motion';

describe('motion', () => {
  afterEach(() => {
    restoreElementAnimate();
    vi.unstubAllGlobals();
  });

  describe('motionAllowed', () => {
    it('refuses motion where the browser cannot animate an element', () => {
      removeElementAnimate();
      stubMatchMedia(false);

      expect(motionAllowed()).toBe(false);
    });

    it('refuses motion when the person asked for reduced motion', () => {
      stubAnimate();
      stubMatchMedia((query) => query.includes('prefers-reduced-motion'));

      expect(motionAllowed()).toBe(false);
    });

    it('allows motion otherwise', () => {
      stubAnimate();
      stubMatchMedia(false);

      expect(motionAllowed()).toBe(true);
    });
  });

  describe('when motion is allowed', () => {
    let animate: ReturnType<typeof stubAnimate>;

    beforeEach(() => {
      animate = stubAnimate();
      stubMatchMedia(false);
    });

    it('runs the keyframes on the element', () => {
      const element = document.createElement('div');

      animateElement(element, [{ opacity: 0 }, { opacity: 1 }], { duration: 100 });

      expect(animate).toHaveBeenCalledWith([{ opacity: 0 }, { opacity: 1 }], { duration: 100 });
    });

    it('does nothing without an element', () => {
      expect(animateElement(null, [{ opacity: 0 }], { duration: 100 })).toBeNull();
      expect(animate).not.toHaveBeenCalled();
    });

    it('swings an element from its top, like a bell', () => {
      const element = document.createElement('span');

      swingElement(element);

      const [keyframes, options] = animate.mock.calls[0]!;
      const frames = keyframes as Keyframe[];
      expect(frames[0]).toMatchObject({ transform: 'rotate(0deg)', transformOrigin: '50% 0%' });
      expect(frames.at(-1)).toMatchObject({ transform: 'rotate(0deg)' });
      expect(frames.some((frame) => frame.transform === 'rotate(14deg)')).toBe(true);
      expect(options).toMatchObject({ duration: 600 });
    });

    it('brings a page in with a short fade, without moving it, so fixed bars stay put', () => {
      const element = document.createElement('main');

      arriveElement(element);

      expect(animate).toHaveBeenCalledWith(
        [{ opacity: 0 }, { opacity: 1 }],
        expect.objectContaining({ duration: 220 })
      );
    });

    it('pulses an element by scaling it up and back', () => {
      const element = document.createElement('button');

      pulseElement(element);

      const [frames] = animate.mock.calls[0] as unknown as [Keyframe[]];
      expect(frames[0]).toEqual({ transform: 'scale(1)' });
      expect(frames.at(-1)).toEqual({ transform: 'scale(1)' });
    });

    it('rolls a number in from below when it grows and from above when it shrinks', () => {
      const element = document.createElement('span');

      rollElementIn(element, 'up');
      rollElementIn(element, 'down');

      const up = animate.mock.calls[0] as unknown as [Keyframe[]];
      const down = animate.mock.calls[1] as unknown as [Keyframe[]];
      expect(up[0][0]).toMatchObject({ transform: 'translateY(100%)' });
      expect(down[0][0]).toMatchObject({ transform: 'translateY(-100%)' });
    });

    it('slides an element from where it stood before', () => {
      const element = document.createElement('li');

      slideElementFrom(element, 12, -40);

      const [frames] = animate.mock.calls[0] as unknown as [Keyframe[]];
      expect(frames[0]).toEqual({ transform: 'translate(12px, -40px)' });
      expect(frames[1]).toEqual({ transform: 'none' });
    });

    it('does not slide an element that did not move', () => {
      slideElementFrom(document.createElement('li'), 0, 0);

      expect(animate).not.toHaveBeenCalled();
    });
  });

  describe('when motion is reduced', () => {
    it('leaves elements still', () => {
      const animate = stubAnimate();
      stubMatchMedia((query) => query.includes('prefers-reduced-motion'));

      animateElement(document.createElement('div'), [{ opacity: 0 }], { duration: 100 });
      pulseElement(document.createElement('div'));

      expect(animate).not.toHaveBeenCalled();
    });
  });

  describe('flashElement', () => {
    it('marks the element until its highlight animation ends', () => {
      stubAnimate();
      stubMatchMedia(false);
      const element = document.createElement('li');

      flashElement(element);

      expect(element).toHaveAttribute('data-flash');
      element.dispatchEvent(new Event('animationend'));
      expect(element).not.toHaveAttribute('data-flash');
    });

    it('does not mark the element when motion is reduced', () => {
      stubAnimate();
      stubMatchMedia((query) => query.includes('prefers-reduced-motion'));
      const element = document.createElement('li');

      flashElement(element);

      expect(element).not.toHaveAttribute('data-flash');
    });
  });
});
