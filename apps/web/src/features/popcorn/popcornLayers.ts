import type { Ctx } from './drawPopcornShapes';

export type PopcornSprite = {
  key: string;
  width: number;
  height: number;
  paint: (layer: Ctx) => void;
};

export type PopcornLayers = {
  draw: (ctx: Ctx, sprite: PopcornSprite, x: number, y: number) => void;
};

const MAX_LAYERS = 64;

function paintInPlace(ctx: Ctx, sprite: PopcornSprite, x: number, y: number) {
  ctx.save();
  ctx.translate(x, y);
  sprite.paint(ctx);
  ctx.restore();
}

export function directPopcornLayers(): PopcornLayers {
  return { draw: paintInPlace };
}

export function cachedPopcornLayers(
  density: number,
  createCanvas: () => HTMLCanvasElement = () => document.createElement('canvas')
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
    if (layers.size >= MAX_LAYERS) {
      const oldest = layers.keys().next().value;
      if (oldest !== undefined) layers.delete(oldest);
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
  };
}
