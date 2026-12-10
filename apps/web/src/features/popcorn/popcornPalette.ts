import { readCssToken } from '@/shared/utils/cssToken';
import type { PopcornSkinId } from './popcornSkins';

export const POPCORN_PALETTE_TOKENS = {
  skyTop: '--color-popcorn-sky-top',
  sky: '--color-popcorn-sky',
  ceiling: '--color-popcorn-ceiling',
  wall: '--color-popcorn-wall',
  beam: '--color-popcorn-beam',
  beamFade: '--color-popcorn-beam-fade',
  dust: '--color-popcorn-dust',
  sconce: '--color-popcorn-sconce',
  sconceOff: '--color-popcorn-sconce-off',
  glow: '--color-popcorn-glow',
  glowFade: '--color-popcorn-glow-fade',
  seat: '--color-popcorn-seat',
  seatEdge: '--color-popcorn-seat-edge',
  strip: '--color-popcorn-strip',
  stripEdge: '--color-popcorn-strip-edge',
  hole: '--color-popcorn-hole',
  frame: '--color-popcorn-frame',
  shadow: '--color-popcorn-shadow',
  shade: '--color-popcorn-shade',
  landDust: '--color-popcorn-land-dust',
  glasses: '--color-popcorn-glasses',
  lensLeft: '--color-popcorn-lens-left',
  lensRight: '--color-popcorn-lens-right',
  eye: '--color-popcorn-eye',
  eyeWhite: '--color-popcorn-eye-white',
  clap: '--color-popcorn-clap',
  clapInk: '--color-popcorn-clap-ink',
  cup: '--color-popcorn-cup',
  cupLight: '--color-popcorn-cup-light',
  lid: '--color-popcorn-lid',
  reel: '--color-popcorn-reel',
  reelHole: '--color-popcorn-reel-hole',
  ticket: '--color-popcorn-ticket',
  ticketInk: '--color-popcorn-ticket-ink',
  viewer: '--color-popcorn-viewer',
  viewerShade: '--color-popcorn-viewer-shade',
  viewerHead: '--color-popcorn-viewer-head',
  viewerRim: '--color-popcorn-viewer-rim',
  kernel: '--color-popcorn-kernel',
  kernelLight: '--color-popcorn-kernel-light',
  kernelShade: '--color-popcorn-kernel-shade',
  curtain: '--color-popcorn-curtain',
  curtainFold: '--color-popcorn-curtain-fold',
  valance: '--color-popcorn-valance',
  trailer1: '--color-popcorn-trailer-1',
  trailer2: '--color-popcorn-trailer-2',
  trailer3: '--color-popcorn-trailer-3',
  trailer4: '--color-popcorn-trailer-4',
  trailerLight: '--color-popcorn-trailer-light',
  letterbox: '--color-popcorn-letterbox',
  filmSky: '--color-popcorn-film-sky',
  filmGlow: '--color-popcorn-film-glow',
  moon: '--color-popcorn-moon',
  hillFar: '--color-popcorn-hill-far',
  hillNear: '--color-popcorn-hill-near',
  blastSky: '--color-popcorn-blast-sky',
  blastGlow: '--color-popcorn-blast-glow',
  blast: '--color-popcorn-blast',
  blastCore: '--color-popcorn-blast-core',
  blastGround: '--color-popcorn-blast-ground',
  creditsLine: '--color-popcorn-credits-line',
  text: '--color-popcorn-text',
  textDim: '--color-popcorn-text-dim',
  highlight: '--color-popcorn-highlight',
  scrim: '--color-popcorn-scrim',
} as const;

type SkinTokens = {
  stripe: string;
  stripeAlt: string;
  rim: string;
  corn: string;
  cornLight: string;
  cornShade: string;
};

const CLASSIC_SKIN: SkinTokens = {
  stripe: '--color-popcorn-stripe',
  stripeAlt: '--color-popcorn-stripe-alt',
  rim: '--color-popcorn-rim',
  corn: '--color-popcorn-corn',
  cornLight: '--color-popcorn-corn-light',
  cornShade: '--color-popcorn-corn-shade',
};

export const POPCORN_SKIN_TOKENS: Record<PopcornSkinId, SkinTokens> = {
  classic: CLASSIC_SKIN,
  glasses: CLASSIC_SKIN,
  caramel: {
    stripe: '--color-popcorn-caramel-stripe',
    stripeAlt: '--color-popcorn-caramel-stripe-alt',
    rim: '--color-popcorn-caramel-rim',
    corn: '--color-popcorn-caramel-corn',
    cornLight: '--color-popcorn-caramel-corn-light',
    cornShade: '--color-popcorn-caramel-corn-shade',
  },
  gold: {
    stripe: '--color-popcorn-gold-stripe',
    stripeAlt: '--color-popcorn-gold-stripe-alt',
    rim: '--color-popcorn-gold-rim',
    corn: '--color-popcorn-gold-corn',
    cornLight: '--color-popcorn-gold-corn-light',
    cornShade: '--color-popcorn-gold-corn-shade',
  },
};

export type PopcornPalette = Record<keyof typeof POPCORN_PALETTE_TOKENS, string>;

export type PopcornSkinPalette = SkinTokens & { glasses: boolean };

function readTokens<T extends Record<string, string>>(tokens: T, element: Element) {
  const entries = Object.entries(tokens).map(([key, token]) => [key, readCssToken(token, element)]);
  return Object.fromEntries(entries) as Record<keyof T, string>;
}

export function readPopcornPalette(element: Element): PopcornPalette {
  return readTokens(POPCORN_PALETTE_TOKENS, element);
}

export function readPopcornSkinPalette(skin: PopcornSkinId, element: Element): PopcornSkinPalette {
  return { ...readTokens(POPCORN_SKIN_TOKENS[skin], element), glasses: skin === 'glasses' };
}
