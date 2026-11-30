import { describe, expect, it } from 'vitest';
import { STORY_LOGO_SRC } from '@/features/events/story/storyAssets';
import { STORY_CONTENT_BOTTOM, STORY_SAFE_TOP } from '@/features/events/story/storyLayout';
import { t as translate, type Translate } from '@/shared/i18n';
import { recordingContext } from '@/test-utils/recordingCanvas';
import type { GroupYearReview, YearReviewFilm } from './yearReviewApi';
import { drawYearReview, yearReviewSources } from './yearReviewCanvas';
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
  it('draws every card with the kicker, its texts and the footer', () => {
    for (const kind of yearReviewCardKinds(fullYear)) {
      const { drawn } = draw(kind);

      expect(drawn.texts).toContain('Jeudis ciné, 2026');
      expect(drawn.texts).toContain('Le bilan de l’année sur Movie Picker');
      for (const placed of drawn.placed) {
        expect(placed.y).toBeGreaterThanOrEqual(STORY_SAFE_TOP);
      }
    }
  });

  it('opens on the year, the group and its first posters', () => {
    const { drawn } = draw('cover');

    expect(drawn.texts).toEqual(
      expect.arrayContaining(['2026', 'Jeudis ciné', 'Le bilan de l’année'])
    );
    expect(drawn.boxes.filter((box) => box.width === 280)).toHaveLength(3);
  });

  it('lays the posters of the year out in a mosaic that ends above the safe zone', () => {
    const many = Array.from({ length: 15 }, (_, index) => film(`Film ${index}`));
    const { drawn } = draw('films', review(many));

    expect(drawn.texts).toEqual(expect.arrayContaining(['15 films', 'vus ensemble', '+4']));
    const posters = drawn.boxes.filter((box) => box.y >= 840 && box.y < STORY_CONTENT_BOTTOM);
    expect(posters).toHaveLength(11);
    for (const poster of posters) {
      expect(poster.y + poster.height).toBeLessThanOrEqual(STORY_CONTENT_BOTTOM);
    }
  });

  it('shows the rating, the title and who proposed the best film', () => {
    const { drawn } = draw('best');

    expect(drawn.texts).toEqual(
      expect.arrayContaining([
        'Meilleure note',
        '8,7/10',
        'Past Lives',
        'Proposé par Sarah, vu le 13 mars.',
      ])
    );
  });

  it('puts the leader first and lists the other members with their wins', () => {
    const { drawn } = draw('proposers');

    expect(drawn.texts).toEqual(
      expect.arrayContaining([
        'Le plus de films gagnants',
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

  it('lists every figure on the summary', () => {
    const { drawn } = draw('summary');

    expect(drawn.texts).toEqual(
      expect.arrayContaining(['2026 en bref', 'Films', 'Past Lives', 'En tête', '2 films gagnants'])
    );
  });

  it('loads the logo, the backdrop and the avatars once', () => {
    const { spec } = draw('best');

    expect(yearReviewSources(spec)).toEqual([
      STORY_LOGO_SRC,
      'https://image.example/Past Lives.jpg',
    ]);
  });
});
