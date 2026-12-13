import type { PopcornView } from './drawPopcornRun';
import { POPCORN_TUNING } from './popcornRun';

export function popcornView(width: number, height: number): PopcornView {
  const scale = Math.min(1, width / POPCORN_TUNING.referenceWidth);
  return { width, height, scale };
}

export function popcornWorldSize(view: PopcornView) {
  return { width: view.width / view.scale, height: view.height / view.scale };
}
