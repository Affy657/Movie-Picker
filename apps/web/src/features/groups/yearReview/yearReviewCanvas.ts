import {
  renderCanvasImage,
  STORY_MIME,
  STORY_QUALITY,
} from '@/features/events/story/renderStoryImage';
import {
  STORY_LOGO_SRC,
  type StoryAssetCache,
  type StoryAssets,
} from '@/features/events/story/storyAssets';
import {
  LARGE_POSTER_SHADOW,
  SMALL_POSTER_SHADOW,
  beginStory,
  boldFont,
  colors,
  drawAvatar,
  drawPoster,
  drawStars,
  drawStoryFoot,
  drawStoryGround,
  fillRounded,
  starsWidth,
  text,
  textWidth,
  type Font,
} from '@/features/events/story/storyCanvas';
import {
  fitTitle,
  posterHeightOf,
  STORY_CONTENT_BOTTOM,
  STORY_CONTENT_WIDTH,
  STORY_HEIGHT,
  STORY_SAFE_TOP,
  STORY_SIDE,
  STORY_WIDTH,
} from '@/features/events/story/storyLayout';
import type { YearReviewCardKind, YearReviewSpec } from './yearReviewSpec';

const CENTER_X = STORY_WIDTH / 2;
const KICKER_Y = STORY_SAFE_TOP + 24;
const HEADLINE_Y = 380;
const HEADLINE_SIZES = [64, 56, 48];
const TITLE_LEADING = 1.08;
const KICKER_FONT: Font = { size: 40, weight: 700 };
const DETAIL_FONT: Font = { size: 40, weight: 500 };

const COVER_YEAR_SIZES = [320, 280];
const COVER_YEAR_Y = 690;
const COVER_NAME_SIZES = [96, 84, 72, 60];
const COVER_NAME_TOP = 850;
const COVER_POSTER_WIDTH = 280;
const COVER_POSTER_GAP = 32;
const COVER_POSTER_BOTTOM = 1600;

const FILMS_COUNT_SIZES = [200, 170, 140, 120];
const FILMS_COUNT_Y = 540;
const FILMS_SEEN_Y = 680;
const FILMS_DETAIL_Y = 760;
const MOSAIC_TOP = 840;
const MOSAIC_COLUMNS = 4;
const MOSAIC_MAX_WIDTH = 204;
const MOSAIC_GAP_X = 40;
const MOSAIC_GAP_Y = 28;
const MOSAIC_RADIUS = 16;

const FILM_RATING_Y = 480;
const FILM_STAR_SIZE = 56;
const FILM_POSTER_TOP = 560;
const FILM_POSTER_WIDTH = 500;
const FILM_TITLE_SIZES = [84, 72, 60];
const FILM_TITLE_GAP = 70;
const FILM_DETAIL_GAP = 64;

const LEADER_AVATAR_SIZE = 220;
const LEADER_TOP = 460;
const LEADER_NAME_SIZES = [96, 80, 64];
const LEADER_NAME_Y = 770;
const LEADER_DETAIL_Y = 850;
const OTHERS_TOP = 960;
const OTHER_ROW_HEIGHT = 120;
const OTHER_AVATAR_SIZE = 80;

const SPLIT_POSTER_TOP = 470;
const SPLIT_POSTER_WIDTH = 420;
const SPLIT_TITLE_SIZES = [72, 60, 52];
const SPLIT_LINE_Y = 1420;
const SPLIT_INSET = 60;
const SPLIT_DOT_RADIUS = 26;
const SPLIT_DOT_STACK = 58;
const SPLIT_LABEL_GAP = 84;
const SPLIT_RANGE_Y = 1600;
const RATING_MIN = 1;
const RATING_MAX = 10;

const ROWS_TOP = 480;
const ROW_HEIGHT = 230;
const ROW_INSET = 20;

function centered(
  ctx: CanvasRenderingContext2D,
  content: string,
  y: number,
  font: Font,
  color: string
) {
  text(ctx, content, CENTER_X, y, {
    ...font,
    color,
    align: 'center',
    baseline: 'middle',
    maxWidth: STORY_CONTENT_WIDTH,
  });
}

function fitted(
  ctx: CanvasRenderingContext2D,
  content: string,
  sizes: readonly number[],
  maxLines: number
) {
  return fitTitle(content, {
    sizes,
    maxWidth: STORY_CONTENT_WIDTH,
    maxLines,
    measureAt: (size) => (line) => textWidth(ctx, line, boldFont(size)),
  });
}

function drawTitle(
  ctx: CanvasRenderingContext2D,
  content: string,
  sizes: readonly number[],
  top: number,
  maxLines = 2
): number {
  const title = fitted(ctx, content, sizes, maxLines);
  const lineHeight = Math.round(title.size * TITLE_LEADING);
  title.lines.forEach((line, index) => {
    centered(ctx, line, top + (index + 0.5) * lineHeight, boldFont(title.size), colors(ctx).ink);
  });
  return top + title.lines.length * lineHeight;
}

function drawHeadline(ctx: CanvasRenderingContext2D, spec: YearReviewSpec): void {
  const title = fitted(ctx, spec.headline, HEADLINE_SIZES, 1);
  centered(ctx, title.lines[0] ?? '', HEADLINE_Y, boldFont(title.size), colors(ctx).ink);
}

function drawDetail(ctx: CanvasRenderingContext2D, content: string | null, y: number): void {
  if (content) centered(ctx, content, y, DETAIL_FONT, colors(ctx).soft);
}

function drawPosterRow(
  ctx: CanvasRenderingContext2D,
  posters: ReadonlyArray<string | null>,
  assets: StoryAssets
): void {
  const width = COVER_POSTER_WIDTH;
  const height = posterHeightOf(width);
  const rowWidth = posters.length * width + (posters.length - 1) * COVER_POSTER_GAP;
  posters.forEach((src, index) => {
    drawPoster(
      ctx,
      src,
      assets,
      {
        x: (STORY_WIDTH - rowWidth) / 2 + index * (width + COVER_POSTER_GAP),
        y: COVER_POSTER_BOTTOM - height,
        width,
        height,
        radius: MOSAIC_RADIUS,
      },
      SMALL_POSTER_SHADOW
    );
  });
}

function drawCover(ctx: CanvasRenderingContext2D, spec: YearReviewSpec, assets: StoryAssets): void {
  const year = fitted(ctx, spec.headline, COVER_YEAR_SIZES, 1);
  centered(ctx, year.lines[0] ?? '', COVER_YEAR_Y, boldFont(year.size), colors(ctx).ink);
  const nameBottom = drawTitle(ctx, spec.subline ?? '', COVER_NAME_SIZES, COVER_NAME_TOP);
  drawDetail(ctx, spec.detail, nameBottom + 56);
  drawPosterRow(ctx, spec.posters, assets);
}

function mosaicWidth(rows: number): number {
  const room = STORY_CONTENT_BOTTOM - MOSAIC_TOP - (rows - 1) * MOSAIC_GAP_Y;
  return Math.min(MOSAIC_MAX_WIDTH, Math.floor(posterWidthFor(room / rows)));
}

function posterWidthFor(height: number): number {
  return height / posterHeightOf(1);
}

function drawMoreTile(
  ctx: CanvasRenderingContext2D,
  label: string,
  x: number,
  y: number,
  width: number
) {
  const height = posterHeightOf(width);
  fillRounded(ctx, { x, y, width, height, radius: MOSAIC_RADIUS }, colors(ctx).chipBg);
  text(ctx, label, x + width / 2, y + height / 2, {
    ...boldFont(Math.round(width * 0.3)),
    color: colors(ctx).chipText,
    align: 'center',
    baseline: 'middle',
  });
}

function drawMosaic(
  ctx: CanvasRenderingContext2D,
  spec: YearReviewSpec,
  assets: StoryAssets
): void {
  const tiles: Array<string | null> = [...spec.posters];
  const total = tiles.length + (spec.moreText ? 1 : 0);
  if (total === 0) return;
  const rows = Math.ceil(total / MOSAIC_COLUMNS);
  const width = mosaicWidth(rows);
  const height = posterHeightOf(width);
  for (let index = 0; index < total; index += 1) {
    const row = Math.floor(index / MOSAIC_COLUMNS);
    const inRow = Math.min(MOSAIC_COLUMNS, total - row * MOSAIC_COLUMNS);
    const rowWidth = inRow * width + (inRow - 1) * MOSAIC_GAP_X;
    const x = (STORY_WIDTH - rowWidth) / 2 + (index % MOSAIC_COLUMNS) * (width + MOSAIC_GAP_X);
    const y = MOSAIC_TOP + row * (height + MOSAIC_GAP_Y);
    if (index < tiles.length) {
      drawPoster(
        ctx,
        tiles[index] ?? null,
        assets,
        { x, y, width, height, radius: MOSAIC_RADIUS },
        SMALL_POSTER_SHADOW
      );
    } else if (spec.moreText) {
      drawMoreTile(ctx, spec.moreText, x, y, width);
    }
  }
}

function drawFilms(ctx: CanvasRenderingContext2D, spec: YearReviewSpec, assets: StoryAssets): void {
  const count = fitted(ctx, spec.headline, FILMS_COUNT_SIZES, 1);
  centered(ctx, count.lines[0] ?? '', FILMS_COUNT_Y, boldFont(count.size), colors(ctx).ink);
  if (spec.subline) centered(ctx, spec.subline, FILMS_SEEN_Y, boldFont(64), colors(ctx).ink);
  drawDetail(ctx, spec.detail, FILMS_DETAIL_Y);
  drawMosaic(ctx, spec, assets);
}

function drawRatingLine(ctx: CanvasRenderingContext2D, spec: YearReviewSpec): void {
  const film = spec.film;
  if (film?.ratingValue == null || !film.ratingText) return;
  const font = boldFont(72);
  const gap = 28;
  const width = starsWidth(FILM_STAR_SIZE) + gap + textWidth(ctx, film.ratingText, font);
  const left = (STORY_WIDTH - width) / 2;
  drawStars(ctx, film.ratingValue, left, FILM_RATING_Y - FILM_STAR_SIZE / 2, FILM_STAR_SIZE);
  text(ctx, film.ratingText, left + starsWidth(FILM_STAR_SIZE) + gap, FILM_RATING_Y, {
    ...font,
    color: colors(ctx).ink,
    baseline: 'middle',
  });
}

function drawBigPoster(
  ctx: CanvasRenderingContext2D,
  spec: YearReviewSpec,
  assets: StoryAssets,
  top: number,
  width: number
): number {
  const height = posterHeightOf(width);
  drawPoster(
    ctx,
    spec.posters[0] ?? null,
    assets,
    { x: (STORY_WIDTH - width) / 2, y: top, width, height, radius: 32 },
    LARGE_POSTER_SHADOW
  );
  return top + height;
}

function drawFilm(ctx: CanvasRenderingContext2D, spec: YearReviewSpec, assets: StoryAssets): void {
  drawRatingLine(ctx, spec);
  const posterBottom = drawBigPoster(ctx, spec, assets, FILM_POSTER_TOP, FILM_POSTER_WIDTH);
  const titleBottom = drawTitle(
    ctx,
    spec.film?.title ?? '',
    FILM_TITLE_SIZES,
    posterBottom + FILM_TITLE_GAP - 20
  );
  drawDetail(ctx, spec.detail, titleBottom + FILM_DETAIL_GAP - 20);
}

function drawProposers(
  ctx: CanvasRenderingContext2D,
  spec: YearReviewSpec,
  assets: StoryAssets
): void {
  const [leader, ...others] = spec.people;
  if (!leader) return;
  drawAvatar(ctx, leader.avatarSrc, assets, leader.initials, {
    x: (STORY_WIDTH - LEADER_AVATAR_SIZE) / 2,
    y: LEADER_TOP,
    size: LEADER_AVATAR_SIZE,
    ring: false,
  });
  const name = fitted(ctx, leader.name, LEADER_NAME_SIZES, 1);
  centered(ctx, name.lines[0] ?? '', LEADER_NAME_Y, boldFont(name.size), colors(ctx).ink);
  drawDetail(ctx, spec.detail, LEADER_DETAIL_Y);

  const left = STORY_SIDE + ROW_INSET;
  const right = STORY_WIDTH - STORY_SIDE - ROW_INSET;
  others.forEach((person, index) => {
    const centerY = OTHERS_TOP + index * OTHER_ROW_HEIGHT + OTHER_ROW_HEIGHT / 2;
    drawAvatar(ctx, person.avatarSrc, assets, person.initials, {
      x: left,
      y: centerY - OTHER_AVATAR_SIZE / 2,
      size: OTHER_AVATAR_SIZE,
      ring: false,
    });
    const count = textWidth(ctx, person.countText, boldFont(56));
    text(ctx, person.name, left + OTHER_AVATAR_SIZE + 32, centerY, {
      size: 48,
      weight: 700,
      color: colors(ctx).ink,
      baseline: 'middle',
      maxWidth: right - count - 40 - (left + OTHER_AVATAR_SIZE + 32),
    });
    text(ctx, person.countText, right, centerY, {
      ...boldFont(56),
      color: colors(ctx).ink,
      align: 'right',
      baseline: 'middle',
    });
  });
}

function spreadX(value: number): number {
  const start = STORY_SIDE + SPLIT_INSET;
  const end = STORY_WIDTH - STORY_SIDE - SPLIT_INSET;
  const share =
    (Math.min(Math.max(value, RATING_MIN), RATING_MAX) - RATING_MIN) / (RATING_MAX - RATING_MIN);
  return start + share * (end - start);
}

function drawSpread(ctx: CanvasRenderingContext2D, spec: YearReviewSpec): void {
  const spread = spec.spread;
  if (!spread || spread.values.length === 0) return;
  ctx.save();
  ctx.strokeStyle = colors(ctx).rowLine;
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(spreadX(RATING_MIN), SPLIT_LINE_Y);
  ctx.lineTo(spreadX(RATING_MAX), SPLIT_LINE_Y);
  ctx.stroke();
  const stacked = new Map<number, number>();
  ctx.fillStyle = colors(ctx).star;
  for (const value of spread.values) {
    const level = stacked.get(value) ?? 0;
    stacked.set(value, level + 1);
    ctx.beginPath();
    ctx.arc(
      spreadX(value),
      SPLIT_LINE_Y - level * SPLIT_DOT_STACK,
      SPLIT_DOT_RADIUS,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }
  ctx.restore();
  const labelY = SPLIT_LINE_Y + SPLIT_LABEL_GAP;
  const low = spread.values[0] ?? RATING_MIN;
  const high = spread.values.at(-1) ?? RATING_MAX;
  const style = {
    ...boldFont(44),
    color: colors(ctx).ink,
    align: 'center' as const,
    baseline: 'middle' as const,
  };
  text(ctx, spread.minText, spreadX(low), labelY, style);
  if (high !== low) text(ctx, spread.maxText, spreadX(high), labelY, style);
}

function drawDivisive(
  ctx: CanvasRenderingContext2D,
  spec: YearReviewSpec,
  assets: StoryAssets
): void {
  const posterBottom = drawBigPoster(ctx, spec, assets, SPLIT_POSTER_TOP, SPLIT_POSTER_WIDTH);
  drawTitle(ctx, spec.film?.title ?? '', SPLIT_TITLE_SIZES, posterBottom + 40, 1);
  drawSpread(ctx, spec);
  if (spec.detail) centered(ctx, spec.detail, SPLIT_RANGE_Y, boldFont(64), colors(ctx).ink);
}

function drawSummary(ctx: CanvasRenderingContext2D, spec: YearReviewSpec): void {
  const left = STORY_SIDE + ROW_INSET;
  const width = STORY_CONTENT_WIDTH - ROW_INSET * 2;
  spec.rows.forEach((row, index) => {
    const top = ROWS_TOP + index * ROW_HEIGHT;
    if (index > 0) {
      ctx.fillStyle = colors(ctx).rowLine;
      ctx.fillRect(left, top, width, 2);
    }
    text(ctx, row.label, left, top + 48, {
      size: 38,
      weight: 600,
      color: colors(ctx).soft,
      baseline: 'middle',
      maxWidth: width,
    });
    text(ctx, row.value, left, top + 120, {
      ...boldFont(72),
      color: colors(ctx).ink,
      baseline: 'middle',
      maxWidth: width,
    });
    text(ctx, row.detail, left, top + 190, {
      size: 44,
      weight: 500,
      color: colors(ctx).soft,
      baseline: 'middle',
      maxWidth: width,
    });
  });
}

const CARDS: Record<
  YearReviewCardKind,
  (ctx: CanvasRenderingContext2D, spec: YearReviewSpec, assets: StoryAssets) => void
> = {
  cover: drawCover,
  films: drawFilms,
  best: drawFilm,
  worst: drawFilm,
  proposers: drawProposers,
  divisive: drawDivisive,
  summary: drawSummary,
};

const HEADLINED = new Set<YearReviewCardKind>([
  'best',
  'worst',
  'proposers',
  'divisive',
  'summary',
]);

export function yearReviewSources(spec: YearReviewSpec): string[] {
  const sources = [
    STORY_LOGO_SRC,
    spec.backdropSrc,
    ...spec.posters,
    ...spec.people.map((person) => person.avatarSrc),
  ];
  return [...new Set(sources.filter((src): src is string => !!src))];
}

export function drawYearReview(
  ctx: CanvasRenderingContext2D,
  spec: YearReviewSpec,
  assets: StoryAssets
): void {
  beginStory(ctx);
  drawStoryGround(ctx, spec.backdropSrc ? assets.get(spec.backdropSrc) : undefined);
  centered(ctx, spec.kicker, KICKER_Y, KICKER_FONT, colors(ctx).soft);
  if (HEADLINED.has(spec.kind)) drawHeadline(ctx, spec);
  CARDS[spec.kind](ctx, spec, assets);
  drawStoryFoot(ctx, spec.footer, assets);
}

export function renderYearReviewImage(
  spec: YearReviewSpec,
  cache?: StoryAssetCache
): Promise<Blob | null> {
  return renderCanvasImage(
    { width: STORY_WIDTH, height: STORY_HEIGHT, mime: STORY_MIME, quality: STORY_QUALITY },
    yearReviewSources(spec),
    (ctx, assets) => drawYearReview(ctx, spec, assets),
    cache
  );
}
