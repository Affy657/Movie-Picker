import type { Ctx } from './drawPopcornShapes';

export type PopcornSprite = {
  key: string;
  width: number;
  height: number;
  paint: (layer: Ctx) => void;
};

export type PopcornLayers = {
  draw: (ctx: Ctx, sprite: PopcornSprite, x: number, y: number) => void;
  release: () => void;
};

const MAX_LAYERS = 32;
const MAX_ROOM_LAYERS = 6;

function paintInPlace(ctx: Ctx, sprite: PopcornSprite, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  sprite.paint(ctx);
  ctx.restore();
}

export function directPopcornLayers(): PopcornLayers {
  return { draw: paintInPlace, release: () => undefined };
}

function freeMemory(canvas: HTMLCanvasElement | null | undefined) {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
}

export function cachedPopcornLayers(
  density: number,
  createCanvas: () => HTMLCanvasElement = () => document.createElement('canvas'),
  maxLayers = MAX_LAYERS
): PopcornLayers {
  const layers = new Map<string, HTMLCanvasElement | null>();

  const render = (sprite: PopcornSprite): HTMLCanvasElement | null => {
    const canvas = createCanvas();
    canvas.width = Math.ceil(sprite.width * density);
    canvas.height = Math.ceil(sprite.height * density);
    const layer = canvas.getContext('2d');
    if (!layer) return null;
    layer.setTransform(density, 0, 0, density, 0, 0);
    sprite.paint(layer);
    return canvas;
  };

  const layerFor = (sprite: PopcornSprite): HTMLCanvasElement | null => {
    const known = layers.get(sprite.key);
    if (known !== undefined) return known;
    if (layers.size >= maxLayers) {
      const oldest = layers.keys().next().value;
      if (oldest !== undefined) {
        freeMemory(layers.get(oldest));
        layers.delete(oldest);
      }
    }
    const made = render(sprite);
    layers.set(sprite.key, made);
    return made;
  };

  return {
    draw(ctx, sprite, x, y) {
      const layer = layerFor(sprite);
      if (layer) ctx.drawImage(layer, x, y, sprite.width, sprite.height);
      else paintInPlace(ctx, sprite, x, y);
    },
    release() {
      layers.forEach(freeMemory);
      layers.clear();
    },
  };
}

export function cachedPopcornRoomLayers(
  density: number,
  createCanvas: () => HTMLCanvasElement = () => document.createElement('canvas')
): PopcornLayers {
  return cachedPopcornLayers(density, createCanvas, MAX_ROOM_LAYERS);
}
