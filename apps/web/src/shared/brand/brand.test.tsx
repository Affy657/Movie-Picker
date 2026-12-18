import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';

import { BrandLoader } from '@/shared/brand/BrandLoader';
import { BrandMark } from '@/shared/brand/BrandMark';
import { BrandWordmark } from '@/shared/brand/BrandWordmark';
import { CLAP, WORDMARK, renderFaviconSvg, renderLogoSvg } from '@/shared/brand/brandArt';
import styles from '@/shared/brand/Brand.module.css';

import indexHtml from '../../../index.html?raw';
import faviconSvg from '../../../public/favicon.svg?raw';
import logoSvg from '../../../public/logo.svg?raw';

function pathData(root: ParentNode, selector: string): string[] {
  return [...root.querySelectorAll(selector)].map((element) => element.getAttribute('d') ?? '');
}

describe('brand art', () => {
  it('keeps the public logo and favicon generated from the brand source', () => {
    expect(logoSvg).toBe(renderLogoSvg());
    expect(faviconSvg).toBe(renderFaviconSvg());
  });

  it('paints the same clap and wordmark in the start shell as in the app', () => {
    const splash = new DOMParser()
      .parseFromString(indexHtml, 'text/html')
      .getElementById('splash')!;

    expect(pathData(splash, '.splash-mark path')).toEqual([CLAP.play, CLAP.stripes, CLAP.spark]);
    expect(splash.querySelector('.splash-bar')?.getAttribute('transform')).toBe(CLAP.barRest);
    expect(pathData(splash, '#splash-brand path')).toEqual([WORDMARK.movie, WORDMARK.picker]);
  });
});

const CLAP_TRACKS = 'animate, animateTransform';

function clapTracks(root: ParentNode): Element[] {
  return [...root.querySelectorAll(CLAP_TRACKS)];
}

function allowMotion(reduced = false) {
  const beginElement = vi.fn();
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({ matches: reduced, media: query, addEventListener: vi.fn() }))
  );
  Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: vi.fn() });
  Object.defineProperty(SVGElement.prototype, 'beginElement', {
    configurable: true,
    value: beginElement,
  });
  return beginElement;
}

describe('BrandMark', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(Element.prototype, 'animate');
    Reflect.deleteProperty(SVGElement.prototype, 'beginElement');
  });

  it('is decorative and only animates on request', () => {
    const { container, rerender } = render(<BrandMark />);
    const svg = container.querySelector('svg')!;

    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(clapTracks(svg)).toHaveLength(0);
    expect(container.querySelector(`.${styles.spark}`)).toBeNull();

    rerender(<BrandMark animation="loop" />);
    expect(clapTracks(svg).length).toBeGreaterThan(0);
    for (const track of clapTracks(svg)) expect(track).toHaveAttribute('repeatCount', 'indefinite');
    expect(container.querySelector(`.${styles.spark}`)).not.toBeNull();
  });

  it('plays the clap on the SVG clock and ends it on the resting clap', () => {
    const beginElement = allowMotion();
    const { container } = render(<BrandMark animation="once" />);
    const tracks = clapTracks(container);

    expect(beginElement).toHaveBeenCalledTimes(tracks.length);
    for (const track of tracks) {
      expect(track).not.toHaveAttribute('repeatCount');
      expect(track).toHaveAttribute('begin', 'indefinite');
    }
    const barTrack = container.querySelector('animateTransform[type="rotate"]')!;
    const barValues = barTrack.getAttribute('values')!.split(';');
    expect(`rotate(${barValues.at(0)})`).toBe(CLAP.barRest);
    expect(barValues.at(-1)).toBe(barValues.at(0));
  });

  it('reports when the single clap is over', () => {
    allowMotion();
    const onAnimationEnd = vi.fn();
    const { container } = render(<BrandMark animation="once" onAnimationEnd={onAnimationEnd} />);

    fireEvent(clapTracks(container)[0]!, new Event('endEvent'));

    expect(onAnimationEnd).toHaveBeenCalledOnce();
  });

  it('keeps the clap still when the user asks for reduced motion', () => {
    const beginElement = allowMotion(true);
    render(<BrandMark animation="once" />);

    expect(beginElement).not.toHaveBeenCalled();
  });
});

describe('BrandWordmark', () => {
  it('draws both words and the two dots without exposing them to assistive tech', () => {
    const { container } = render(<BrandWordmark />);
    const svg = container.querySelector('svg')!;

    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(pathData(svg, 'path')).toEqual([WORDMARK.movie, WORDMARK.picker]);
    expect(svg.querySelectorAll('circle')).toHaveLength(2);
  });
});

describe('BrandLoader', () => {
  it('announces the loading label next to the animated clap', () => {
    render(<BrandLoader label="Chargement…" />);

    expect(screen.getByRole('status')).toHaveTextContent('Chargement…');
  });
});
