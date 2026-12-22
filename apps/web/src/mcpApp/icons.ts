const SVG_NS = 'http://www.w3.org/2000/svg';

type Shape = { tag: 'path' | 'circle'; attrs: Record<string, string> };

const path = (d: string): Shape => ({ tag: 'path', attrs: { d } });

const SHAPES = {
  thumbsUp: [
    path('M7 10v12'),
    path(
      'M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88Z'
    ),
  ],
  thumbsDown: [
    path('M17 14V2'),
    path(
      'M9 18.12 10 14H4.17a2 2 0 0 1-1.92-2.56l2.33-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.76a2 2 0 0 0-1.79 1.11L12 22a3.13 3.13 0 0 1-3-3.88Z'
    ),
  ],
  eye: [
    path(
      'M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0'
    ),
    { tag: 'circle', attrs: { cx: '12', cy: '12', r: '3' } },
  ],
  external: [
    path('M15 3h6v6'),
    path('M10 14 21 3'),
    path('M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6'),
  ],
  check: [path('M20 6 9 17l-5-5')],
  film: [
    path('M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z'),
    path('M7 3v18'),
    path('M3 7.5h4'),
    path('M3 12h18'),
    path('M3 16.5h4'),
    path('M17 3v18'),
    path('M17 7.5h4'),
    path('M17 16.5h4'),
  ],
  trophy: [
    path('M6 9H4.5a2.5 2.5 0 0 1 0-5H6'),
    path('M18 9h1.5a2.5 2.5 0 0 0 0-5H18'),
    path('M4 22h16'),
    path('M10 14.66V17c0 .55-.47.98-.97 1.21C7.85 18.75 7 20.24 7 22'),
    path('M14 14.66V17c0 .55.47.98.97 1.21C16.15 18.75 17 20.24 17 22'),
    path('M18 2H6v7a6 6 0 0 0 12 0V2Z'),
  ],
  star: [
    path(
      'M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z'
    ),
  ],
} satisfies Record<string, Shape[]>;

export type IconName = keyof typeof SHAPES;

export function icon(name: IconName, className = 'icon'): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('class', className);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  for (const shape of SHAPES[name]) {
    const node = document.createElementNS(SVG_NS, shape.tag);
    for (const [key, value] of Object.entries(shape.attrs)) node.setAttribute(key, value);
    svg.appendChild(node);
  }
  return svg;
}
