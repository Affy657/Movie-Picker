export type DrawnText = {
  text: string;
  x: number;
  y: number;
  size: number;
  width: number;
  align: CanvasTextAlign;
};
export type DrawnImage = {
  image: CanvasImageSource;
  x: number;
  y: number;
  width: number;
  height: number;
};

export type Drawn = {
  texts: string[];
  placed: DrawnText[];
  images: CanvasImageSource[];
  boxes: DrawnImage[];
  scales: number[];
  gradientStops: number[];
};

const IMAGE_ARGUMENTS_WITH_CROP = 9;

export function recordingContext(): { ctx: CanvasRenderingContext2D; drawn: Drawn } {
  const drawn: Drawn = {
    texts: [],
    placed: [],
    images: [],
    boxes: [],
    scales: [],
    gradientStops: [],
  };
  const noop = () => {};
  const gradient = { addColorStop: (stop: number) => drawn.gradientStops.push(stop) };
  const fontSize = () => Number.parseInt(/(\d+)px/.exec(ctx.font)?.[1] ?? '10', 10);
  const ctx = {
    canvas: { width: 1080, height: 1920 },
    font: '',
    fillStyle: '',
    strokeStyle: '',
    globalAlpha: 1,
    lineWidth: 1,
    lineJoin: 'miter',
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetY: 0,
    textAlign: 'left',
    textBaseline: 'alphabetic',
    letterSpacing: '',
    measureText: (text: string) => ({
      width: text.length * (fontSize() * 0.5),
      actualBoundingBoxAscent: fontSize() * 0.7,
    }),
    fillText: (text: string, x: number, y: number) => {
      const size = fontSize();
      drawn.texts.push(text);
      const width = text.length * size * 0.5;
      drawn.placed.push({ text, x, y, size, width, align: ctx.textAlign });
    },
    drawImage: (image: CanvasImageSource, ...args: number[]) => {
      drawn.images.push(image);
      const box = args.length + 1 === IMAGE_ARGUMENTS_WITH_CROP ? args.slice(4) : args;
      const [x = 0, y = 0, width = 0, height = 0] = box;
      drawn.boxes.push({ image, x, y, width, height });
    },
    fillRect: noop,
    clearRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arc: noop,
    arcTo: noop,
    quadraticCurveTo: noop,
    rect: noop,
    fill: noop,
    stroke: noop,
    clip: noop,
    save: noop,
    restore: noop,
    translate: noop,
    scale: (ratio: number) => drawn.scales.push(ratio),
    rotate: noop,
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
  } as unknown as CanvasRenderingContext2D;
  return { ctx, drawn };
}
