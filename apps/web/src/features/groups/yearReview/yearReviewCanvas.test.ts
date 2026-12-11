import { describe, expect, it, vi } from 'vitest';
import { STORY_LOGO_SRC } from '@/features/events/story/storyAssets';
import {
  STORY_FOOT_CENTER_Y,
  STORY_SAFE_TOP,
  STORY_WIDTH,
} from '@/features/events/story/storyLayout';
import { t as translate, type Translate } from '@/shared/i18n';
import { recordingContext } from '@/test-utils/recordingCanvas';
import type { GroupYearReview, YearReviewFilm } from './yearReviewApi';
import { drawYearReview, YEAR_REVIEW_HERO_HEIGHT, yearReviewSources } from './yearReviewCanvas';
import {
  yearReviewCardKinds,
  yearReviewSpec,
  type GroupYearReviewCardKind,
} from './yearReviewSpec';

const fr: Translate = (key, vars) => translate(key, vars, 'fr');

const film = (title: string, overrides: Partial<YearReviewFilm> = {}): YearReviewFilm => ({
  movieId: title,
  tmdbId: 1,
  mediaType: 'movie',
  title,
  year: '2024',
  posterPath: `https://image.example/${title}.jpg`,
  genreIds: [18],
  nightDate: '2026-03-13',
  proposerName: 'Sarah',
  averageRating: 7,
  ratingCount: 3,
  ...overrides,
});

const best = film('Past Lives', { averageRating: 8.67, genreIds: [18, 10749] });
const worst = film('Megalopolis', { averageRating: 3, genreIds: [878, 18] });
const split = film('The Substance', { averageRating: 5.5, genreIds: [27, 878] });

const review = (films: YearReviewFilm[]): GroupYearReview => ({
  year: 2026,
  groupName: 'Jeudis ciné',
  members: [
    { userId: 'lea', displayName: 'Léa', avatarId: null },
    { userId: 'hugo', displayName: 'Hugo', avatarId: null },
  ],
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
  agreed: [best, split],
  regulars: [
    { userId: 'lea', displayName: 'Léa', avatarId: null, nightCount: films.length },
    { userId: 'hugo', displayName: 'Hugo', avatarId: null, nightCount: 1 },
  ],
  shareSlug: null,
});

const fullYear = review([best, split, worst]);

function draw(kind: GroupYearReviewCardKind, data = fullYear) {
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

  it.each([
    [5, 3, YEAR_REVIEW_HERO_HEIGHT],
    [7, 6, YEAR_REVIEW_HERO_HEIGHT / 2],
  ])('lays %i films out in whole rows of posters', (count, tiles, height) => {
    const films = Array.from({ length: count }, (_, index) => film(`Film ${index}`));
    const { drawn } = draw('films', review(films));

    const boxes = drawn.boxes.filter(inHero);
    expect(boxes).toHaveLength(tiles);
    expect(new Set(boxes.map((box) => `${box.width}x${box.height}`))).toEqual(
      new Set([`${STORY_WIDTH / 3}x${height}`])
    );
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

  it('keeps a pile of equal ratings below the text of the divisive card', () => {
    const data = { ...fullYear, mostDivisive: { film: split, ratings: [2, 2, 2, 2, 2, 2, 2, 9] } };
    const spec = yearReviewSpec(data, 'divisive', { t: fr, locale: 'fr', scale: 'ten' });
    const { ctx, drawn } = recordingContext();
    const arc = vi.spyOn(ctx, 'arc');

    drawYearReview(ctx, spec, new Map());

    const detail = drawn.placed.find((placed) => placed.text === 'De 2 à 9');
    const highestDot = Math.min(...arc.mock.calls.map(([, y, radius]) => y - radius));
    expect(highestDot).toBeGreaterThan((detail?.y ?? 0) + (detail?.size ?? 0));
    const lowestLabel = Math.max(
      ...drawn.placed.filter((placed) => placed.align === 'center').map((placed) => placed.y)
    );
    expect(lowestLabel).toBeLessThan(STORY_FOOT_CENTER_Y - 60);
  });

  it('lists every figure on the summary under the posters of the year', () => {
    const { drawn } = draw('summary');

    expect(drawn.texts).toEqual(
      expect.arrayContaining(['2026 EN BREF', 'Meilleure note', 'Past Lives', '8,7/10', 'En tête'])
    );
    expect(drawn.boxes.filter((box) => box.y === 0 && inHero(box))).toHaveLength(3);
  });

  it('charts the nights of every month and names the busiest one', () => {
    const nights = ['2026-01-10', '2026-03-06', '2026-03-13', '2026-03-20', '2026-10-09'];
    const data = review(nights.map((nightDate, index) => film(`Film ${index}`, { nightDate })));
    const spec = yearReviewSpec(data, 'months', { t: fr, locale: 'fr', scale: 'ten' });
    const { ctx, drawn } = recordingContext();
    const fillRect = vi.spyOn(ctx, 'fillRect');

    drawYearReview(ctx, spec, new Map());

    expect(drawn.texts).toEqual(
      expect.arrayContaining(['LE MOIS LE PLUS CHARGÉ', 'Mars', '3 soirées'])
    );
    const monthLabels = drawn.placed.filter((placed) => placed.align === 'center');
    expect(monthLabels.map((placed) => placed.text)).toEqual([
      'J',
      'F',
      'M',
      'A',
      'M',
      'J',
      'J',
      'A',
      'S',
      'O',
      'N',
      'D',
    ]);
    const bars = fillRect.mock.calls.filter(
      ([x, y, width]) => width < STORY_WIDTH / 12 && x > 0 && y < YEAR_REVIEW_HERO_HEIGHT
    );
    const heights = bars.map(([, , , height]) => height);
    expect(heights).toHaveLength(12);
    expect(Math.max(...heights)).toBe(heights[2]);
    expect(heights[0]).toBeCloseTo((heights[2] ?? 0) / 3);
  });

  it('travels from the oldest to the newest film under both posters', () => {
    const years = ['1975', '1995', '2010', '2011', '2024'];
    const data = review(years.map((year) => film(`Film ${year}`, { year })));
    const { drawn } = draw('decades', data);

    expect(drawn.texts).toEqual(
      expect.arrayContaining([
        'VOYAGE DANS LE TEMPS',
        'Les années 2010',
        'Le plus ancien',
        'Film 1975',
        '1975',
        'Le plus récent',
        'Film 2024',
        '2024',
      ])
    );
    const strip = drawn.boxes.filter((box) => box.y === 0 && inHero(box));
    expect(strip.map((box) => [box.x, box.width])).toEqual([
      [0, STORY_WIDTH / 2],
      [STORY_WIDTH / 2, STORY_WIDTH / 2],
    ]);
  });

  it('draws the agreed films, the regulars and the genres of a full year', () => {
    expect(yearReviewCardKinds(fullYear)).toEqual(
      expect.arrayContaining(['agreed', 'regulars', 'genres'])
    );
  });

  it('lists the films everyone agreed on under their posters', () => {
    const { drawn } = draw('agreed');

    expect(drawn.texts).toEqual(
      expect.arrayContaining([
        'TOUT LE MONDE D’ACCORD',
        '3 notes',
        'Past Lives',
        '8,7/10',
        'The Substance',
      ])
    );
    const strip = drawn.boxes.filter((box) => box.y === 0 && inHero(box));
    expect(strip.map((box) => [box.x, box.width])).toEqual([
      [0, STORY_WIDTH / 2],
      [STORY_WIDTH / 2, STORY_WIDTH / 2],
    ]);
  });

  it('shows a single film everyone agreed on full width with its rating', () => {
    const { drawn } = draw('agreed', { ...fullYear, agreed: [best] });

    expect(drawn.texts).toEqual(
      expect.arrayContaining(['TOUT LE MONDE D’ACCORD', 'Past Lives', '8,7/10'])
    );
    expect(drawn.boxes).toContainEqual(
      expect.objectContaining({ x: 0, y: 0, width: STORY_WIDTH, height: YEAR_REVIEW_HERO_HEIGHT })
    );
  });

  it('puts the member who came the most first and lists the others with their nights', () => {
    const { drawn } = draw('regulars');

    expect(drawn.texts).toEqual(
      expect.arrayContaining(['LE PLUS DE SOIRÉES', 'Léa', '3 soirées sur 3.', 'Hugo', '1'])
    );
  });

  it('charts the favorite genres and names the first one', () => {
    const spec = yearReviewSpec(fullYear, 'genres', { t: fr, locale: 'fr', scale: 'ten' });
    const { ctx, drawn } = recordingContext();
    const fillRect = vi.spyOn(ctx, 'fillRect');

    drawYearReview(ctx, spec, new Map());

    expect(drawn.texts).toEqual(
      expect.arrayContaining(['GENRES PRÉFÉRÉS', 'Drame', '2 films sur 3.'])
    );
    const labels = drawn.placed.filter((placed) => placed.align === 'center');
    expect(labels.map((placed) => placed.text)).toEqual(['Drame', 'Science-fiction', 'Romance']);
    const bars = fillRect.mock.calls.filter(
      ([x, y, width]) => width < STORY_WIDTH / 3 && x > 0 && y < YEAR_REVIEW_HERO_HEIGHT
    );
    expect(bars.map(([, , , height]) => height)).toEqual([480, 480, 240]);
  });

  it('loads the logo and the poster once', () => {
    const { spec } = draw('best');

    expect(yearReviewSources(spec)).toEqual([
      STORY_LOGO_SRC,
      'https://image.example/Past Lives.jpg',
    ]);
  });
});
