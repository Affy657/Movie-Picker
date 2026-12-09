import { describe, expect, it, vi } from 'vitest';
import { STORY_LOGO_SRC } from '@/features/events/story/storyAssets';
import { STORY_SAFE_TOP, STORY_WIDTH } from '@/features/events/story/storyLayout';
import { t as translate, type Translate } from '@/shared/i18n';
import { recordingContext } from '@/test-utils/recordingCanvas';
import type { GroupYearReview, YearReviewFilm } from './yearReviewApi';
import { drawYearReview, YEAR_REVIEW_HERO_HEIGHT, yearReviewSources } from './yearReviewCanvas';
import { yearReviewCardKinds, yearReviewSpec, type YearReviewCardKind } from './yearReviewSpec';

const fr: Translate = (key, vars) => translate(key, vars, 'fr');

const film = (title: string, overrides: Partial<YearReviewFilm> = {}): YearReviewFilm => ({
  movieId: title,
  tmdbId: 1,
  mediaType: 'movie',
  title,
  year: '2024',
  posterPath: `https://image.example/${title}.jpg`,
  nightDate: '2026-03-13',
  proposerName: 'Sarah',
  averageRating: 7,
  ratingCount: 3,
  ...overrides,
});

const best = film('Past Lives', { averageRating: 8.67 });
const worst = film('Megalopolis', { averageRating: 3 });
const split = film('The Substance', { averageRating: 5.5 });

const review = (films: YearReviewFilm[]): GroupYearReview => ({
  year: 2026,
  groupName: 'Jeudis ciné',
  members: [],
  nightCount: films.length,
  filmCount: films.length,
  runtimeMinutes: 600,
  films,
  best,
  worst,
  topProposers: [
    { userId: 'lea', displayName: 'Léa', avatarId: null, winningCount: 2 },
    { userId: 'hugo', displayName: 'Hugo', avatarId: null, winningCount: 1 },
  ],
  mostDivisive: { film: split, ratings: [2, 9, 9, 5] },
  shareSlug: null,
});

const fullYear = review([best, split, worst]);

function draw(kind: YearReviewCardKind, data = fullYear) {
  const spec = yearReviewSpec(data, kind, { t: fr, locale: 'fr', scale: 'ten' });
  const image = {} as CanvasImageSource;
  const assets = new Map(yearReviewSources(spec).map((src) => [src, image]));
  const { ctx, drawn } = recordingContext();
  drawYearReview(ctx, spec, assets);
  return { spec, drawn };
}

describe('the image of a year review card', () => {
  const inHero = (box: { y: number; height: number }) =>
    box.y < YEAR_REVIEW_HERO_HEIGHT && box.y + box.height <= YEAR_REVIEW_HERO_HEIGHT;

  it('draws every card with the group tag, its texts and the footer below the safe top', () => {
    for (const kind of yearReviewCardKinds(fullYear)) {
      const { drawn } = draw(kind);

      expect(drawn.texts).toContain('Jeudis ciné, 2026');
      expect(drawn.texts).toContain('Le bilan de l’année sur Movie Picker');
      for (const placed of drawn.placed) {
        expect(placed.y).toBeGreaterThanOrEqual(STORY_SAFE_TOP);
      }
    }
  });

  it('opens on the year and the group under three posters set edge to edge', () => {
    const { drawn } = draw('cover');

    expect(drawn.texts).toEqual(
      expect.arrayContaining(['2026', 'Jeudis ciné', 'LE BILAN DE L’ANNÉE'])
    );
    const strip = drawn.boxes.filter((box) => box.y === 0 && inHero(box));
    expect(strip.map((box) => [box.x, box.width])).toEqual([
      [0, 360],
      [360, 360],
      [720, 360],
    ]);
  });

  it('fills the top of the films card with a mosaic of the year', () => {
    const many = Array.from({ length: 15 }, (_, index) => film(`Film ${index}`));
    const { drawn } = draw('films', review(many));

    expect(drawn.texts).toEqual(expect.arrayContaining(['15 films', 'VUS ENSEMBLE']));
    const tiles = drawn.boxes.filter(inHero);
    expect(tiles).toHaveLength(12);
    expect(new Set(tiles.map((box) => box.width))).toEqual(new Set([STORY_WIDTH / 4]));
  });

  it('shows the best film full width above its title, its rating and who proposed it', () => {
    const { drawn } = draw('best');

    expect(drawn.texts).toEqual(
      expect.arrayContaining([
        'MEILLEURE NOTE',
        '8,7/10',
        'Past Lives',
        'Proposé par Sarah, vu le 13 mars.',
      ])
    );
    expect(drawn.boxes).toContainEqual(
      expect.objectContaining({ x: 0, y: 0, width: STORY_WIDTH, height: YEAR_REVIEW_HERO_HEIGHT })
    );
  });

  it('crops a poster to the top of the card without stretching it', () => {
    const poster = { naturalWidth: 500, naturalHeight: 750 } as CanvasImageSource;
    const spec = yearReviewSpec(fullYear, 'best', { t: fr, locale: 'fr', scale: 'ten' });
    const assets = new Map(yearReviewSources(spec).map((src) => [src, poster]));
    const { ctx, drawn } = recordingContext();
    const drawImage = vi.spyOn(ctx, 'drawImage');

    drawYearReview(ctx, spec, assets);

    const [, sx, sy, sw, sh] = drawImage.mock.calls.find((call) => call[0] === poster) ?? [];
    expect(Number(sx)).toBeCloseTo(0);
    expect(Number(sw)).toBeCloseTo(500);
    expect(Number(sw) / Number(sh)).toBeCloseTo(STORY_WIDTH / YEAR_REVIEW_HERO_HEIGHT);
    expect(Number(sy)).toBeGreaterThanOrEqual(0);
    expect(drawn.images).toContain(poster);
  });

  it('puts the leader first and lists the other members with their wins', () => {
    const { drawn } = draw('proposers');

    expect(drawn.texts).toEqual(
      expect.arrayContaining([
        'LE PLUS DE FILMS GAGNANTS',
        'Léa',
        '2 films choisis sur 3.',
        'Hugo',
        '1',
      ])
    );
  });

  it('marks the lowest and the highest rating of the divisive film once each', () => {
    const { drawn } = draw('divisive');

    expect(drawn.texts.filter((line) => line === '2')).toHaveLength(1);
    expect(drawn.texts.filter((line) => line === '9')).toHaveLength(1);
    expect(drawn.texts).toContain('De 2 à 9');
  });

  it('lists every figure on the summary under the posters of the year', () => {
    const { drawn } = draw('summary');

    expect(drawn.texts).toEqual(
      expect.arrayContaining(['2026 EN BREF', 'Meilleure note', 'Past Lives', '8,7/10', 'En tête'])
    );
    expect(drawn.boxes.filter((box) => box.y === 0 && inHero(box))).toHaveLength(3);
  });

  it('loads the logo and the poster once', () => {
    const { spec } = draw('best');

    expect(yearReviewSources(spec)).toEqual([
      STORY_LOGO_SRC,
      'https://image.example/Past Lives.jpg',
    ]);
  });
});
