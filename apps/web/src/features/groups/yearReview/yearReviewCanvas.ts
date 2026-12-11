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
  beginStory,
  boldFont,
  colors,
  drawAvatar,
  drawStars,
  fillRounded,
  starsWidth,
  text,
  textWidth,
  type Font,
} from '@/features/events/story/storyCanvas';
import {
  coverCrop,
  fitTitle,
  STORY_FOOT_CENTER_Y,
  STORY_HEIGHT,
  STORY_SAFE_TOP,
  STORY_WIDTH,
} from '@/features/events/story/storyLayout';
import type { YearReviewCardKind, YearReviewSpec } from './yearReviewSpec';

export const YEAR_REVIEW_HERO_HEIGHT = 1140;

const SIDE = 84;
const CONTENT_WIDTH = STORY_WIDTH - SIDE * 2;
const CONTENT_TOP = YEAR_REVIEW_HERO_HEIGHT - 132;
const FADE_TOP = 540;
const FADE_BOTTOM = YEAR_REVIEW_HERO_HEIGHT - 156;
const FADE_MIDDLE_STOP = 0.6;
const POSTER_FOCUS_Y = 0.2;
const CAP_HEIGHT = 0.72;
const TITLE_LEADING = 1.08;

const TAG_FONT: Font = { size: 33, weight: 700 };
const TAG_HEIGHT = 72;
const TAG_PADDING = 33;
const TAG_LEFT = 72;
const OVERLINE_FONT: Font = { size: 33, weight: 700, spacing: '4.6px' };
const OVERLINE_HEIGHT = 40;
const DETAIL_FONT: Font = { size: 42, weight: 500 };
const FOOT_FONT: Font = { size: 33, weight: 600 };
const FOOT_LOGO_SIZE = 48;
const FOOT_LOGO_GAP = 24;

const GIANT_SIZES = [288, 240, 200, 170, 140];
const TITLE_SIZES = [102, 90, 78];
const GROUP_SIZES = [96, 84, 72, 60];

const STAR_SIZE = 48;
const RATING_FONT = boldFont(60);

const MOSAIC_COLUMNS = 4;
const MOSAIC_NARROW_COLUMNS = 3;
const MOSAIC_NARROW_BELOW = 12;

const LEADER_AVATAR_SIZE = 420;
const LEADER_AVATAR_TOP = 390;
const ROW_HEIGHT = 108;
const ROW_AVATAR_SIZE = 78;
const ROW_FONT: Font = { size: 45, weight: 600 };
const ROW_COUNT_FONT = boldFont(45);
const LIST_BOTTOM = STORY_FOOT_CENTER_Y - 100;

const SPLIT_LINE_GAP = 150;
const SPLIT_LINE_LOWEST = STORY_FOOT_CENTER_Y - 180;
const SPLIT_DOT_RADIUS = 21;
const SPLIT_DOT_STACK = 48;
const SPLIT_LABEL_GAP = 66;
const SPLIT_LABEL_FONT: Font = { size: 36, weight: 700 };
const RATING_MIN = 1;
const RATING_MAX = 10;

const SUMMARY_TOP_GAP = 6;
const SUMMARY_ROW_HEIGHT = 132;
const SUMMARY_LABEL_Y = 40;
const SUMMARY_VALUE_Y = 92;
const SUMMARY_VALUE_FONT = boldFont(48);
const SUMMARY_NOTE_FONT: Font = { size: 36, weight: 600 };
const SUMMARY_GAP = 32;

const BARS_BASELINE = CONTENT_TOP - 156;
const BARS_MAX_HEIGHT = 480;
const BAR_EMPTY_HEIGHT = 3;
const BAR_SHARE = 0.68;
const BAR_LABEL_GAP = 48;
const BAR_LABEL_FONT: Font = { size: 33, weight: 700 };
const DECADES_ROWS_GAP = 60;

type Box = { x: number; y: number; width: number; height: number };

function imageSize(image: CanvasImageSource): { width: number; height: number } | null {
  if ('naturalWidth' in image && image.naturalWidth > 0) {
    return { width: image.naturalWidth, height: image.naturalHeight };
  }
  if ('width' in image && typeof image.width === 'number' && image.width > 0) {
    return { width: image.width, height: Number(image.height) };
  }
  return null;
}

function fillImage(ctx: CanvasRenderingContext2D, image: CanvasImageSource, box: Box): void {
  const size = imageSize(image);
  if (!size) {
    ctx.drawImage(image, box.x, box.y, box.width, box.height);
    return;
  }
  const crop = coverCrop(size, box, POSTER_FOCUS_Y);
  ctx.drawImage(
    image,
    crop.x,
    crop.y,
    crop.width,
    crop.height,
    box.x,
    box.y,
    box.width,
    box.height
  );
}

function fillPoster(
  ctx: CanvasRenderingContext2D,
  src: string | null,
  assets: StoryAssets,
  box: Box
): void {
  ctx.fillStyle = colors(ctx).placeholder;
  ctx.fillRect(box.x, box.y, box.width, box.height);
  const image = src ? assets.get(src) : undefined;
  if (image) fillImage(ctx, image, box);
}

function drawStrip(
  ctx: CanvasRenderingContext2D,
  posters: ReadonlyArray<string | null>,
  assets: StoryAssets
): void {
  const width = STORY_WIDTH / Math.max(posters.length, 1);
  posters.forEach((src, index) => {
    fillPoster(ctx, src, assets, {
      x: index * width,
      y: 0,
      width,
      height: YEAR_REVIEW_HERO_HEIGHT,
    });
  });
}

function drawMosaic(ctx: CanvasRenderingContext2D, spec: YearReviewSpec, assets: StoryAssets) {
  const total = spec.posters.length;
  if (total === 0) return;
  const columns = Math.min(
    total,
    total < MOSAIC_NARROW_BELOW ? MOSAIC_NARROW_COLUMNS : MOSAIC_COLUMNS
  );
  const width = STORY_WIDTH / columns;
  const height = YEAR_REVIEW_HERO_HEIGHT / Math.ceil(total / columns);
  spec.posters.forEach((src, index) => {
    const box = {
      x: (index % columns) * width,
      y: Math.floor(index / columns) * height,
      width,
      height,
    };
    fillPoster(ctx, src, assets, box);
  });
}

function drawLeaderAvatar(
  ctx: CanvasRenderingContext2D,
  spec: YearReviewSpec,
  assets: StoryAssets
): void {
  const leader = spec.people[0];
  if (!leader) return;
  drawAvatar(ctx, leader.avatarSrc, assets, leader.initials, {
    x: (STORY_WIDTH - LEADER_AVATAR_SIZE) / 2,
    y: LEADER_AVATAR_TOP,
    size: LEADER_AVATAR_SIZE,
    ring: false,
  });
}

function drawHero(ctx: CanvasRenderingContext2D, spec: YearReviewSpec, assets: StoryAssets) {
  switch (spec.kind) {
    case 'films':
      drawMosaic(ctx, spec, assets);
      return;
    case 'proposers':
    case 'regulars':
    case 'companions':
    case 'months':
    case 'genres':
      ctx.fillStyle = colors(ctx).heroGround;
      ctx.fillRect(0, 0, STORY_WIDTH, YEAR_REVIEW_HERO_HEIGHT);
      return;
    case 'best':
    case 'worst':
    case 'divisive':
    case 'contrarian':
      drawStrip(ctx, spec.posters.slice(0, 1), assets);
      return;
    case 'cover':
    case 'agreed':
    case 'decades':
    case 'summary':
      drawStrip(ctx, spec.posters, assets);
  }
}

function drawFade(ctx: CanvasRenderingContext2D): void {
  const fade = ctx.createLinearGradient(0, FADE_TOP, 0, FADE_BOTTOM);
  fade.addColorStop(0, colors(ctx).fadeClear);
  fade.addColorStop(FADE_MIDDLE_STOP, colors(ctx).fadeMiddle);
  fade.addColorStop(1, colors(ctx).ground);
  ctx.fillStyle = fade;
  ctx.fillRect(0, FADE_TOP, STORY_WIDTH, FADE_BOTTOM - FADE_TOP);
  ctx.fillStyle = colors(ctx).ground;
  ctx.fillRect(0, FADE_BOTTOM, STORY_WIDTH, YEAR_REVIEW_HERO_HEIGHT - FADE_BOTTOM);
}

function drawTag(ctx: CanvasRenderingContext2D, label: string): void {
  const width = Math.min(
    textWidth(ctx, label, TAG_FONT) + TAG_PADDING * 2,
    STORY_WIDTH - TAG_LEFT * 2
  );
  fillRounded(
    ctx,
    { x: TAG_LEFT, y: STORY_SAFE_TOP, width, height: TAG_HEIGHT, radius: TAG_HEIGHT / 2 },
    colors(ctx).tagBg
  );
  text(ctx, label, TAG_LEFT + TAG_PADDING, STORY_SAFE_TOP + TAG_HEIGHT / 2, {
    ...TAG_FONT,
    color: colors(ctx).ink,
    baseline: 'middle',
    maxWidth: width - TAG_PADDING * 2,
  });
}

function capLine(
  ctx: CanvasRenderingContext2D,
  content: string,
  top: number,
  font: Font,
  color: string
): number {
  const half = (font.size * CAP_HEIGHT) / 2;
  text(ctx, content, SIDE, top + half, {
    ...font,
    color,
    baseline: 'middle',
    maxWidth: CONTENT_WIDTH,
  });
  return top + half * 2;
}

function fitted(
  ctx: CanvasRenderingContext2D,
  content: string,
  sizes: readonly number[],
  maxLines: number
) {
  return fitTitle(content, {
    sizes,
    maxWidth: CONTENT_WIDTH,
    maxLines,
    measureAt: (size) => (line) => textWidth(ctx, line, boldFont(size)),
  });
}

function drawTitle(
  ctx: CanvasRenderingContext2D,
  content: string,
  sizes: readonly number[],
  top: number,
  maxLines: number
): number {
  const title = fitted(ctx, content, sizes, maxLines);
  const leading = Math.round(title.size * TITLE_LEADING);
  title.lines.forEach((line, index) => {
    capLine(ctx, line, top + index * leading, boldFont(title.size), colors(ctx).ink);
  });
  return top + (title.lines.length - 1) * leading + title.size * CAP_HEIGHT;
}

function drawOverline(ctx: CanvasRenderingContext2D, content: string): number {
  return (
    capLine(ctx, content.toUpperCase(), CONTENT_TOP, OVERLINE_FONT, colors(ctx).accent) +
    OVERLINE_HEIGHT -
    OVERLINE_FONT.size * CAP_HEIGHT
  );
}

function drawDetail(ctx: CanvasRenderingContext2D, content: string | null, top: number): number {
  if (!content) return top;
  return capLine(ctx, content, top, DETAIL_FONT, colors(ctx).soft);
}

function drawCover(ctx: CanvasRenderingContext2D, spec: YearReviewSpec): void {
  const top = drawOverline(ctx, spec.detail ?? '');
  const year = fitted(ctx, spec.headline, GIANT_SIZES, 1);
  const yearBottom = capLine(
    ctx,
    year.lines[0] ?? '',
    top + 36,
    boldFont(year.size),
    colors(ctx).ink
  );
  drawTitle(ctx, spec.subline ?? '', GROUP_SIZES, yearBottom + 66, 2);
}

function drawFigure(
  ctx: CanvasRenderingContext2D,
  overline: string,
  figure: string,
  detail: string | null
): void {
  const top = drawOverline(ctx, overline);
  const fit = fitted(ctx, figure, GIANT_SIZES, 1);
  const bottom = capLine(ctx, fit.lines[0] ?? '', top + 36, boldFont(fit.size), colors(ctx).ink);
  drawDetail(ctx, detail, bottom + 66);
}

function drawFilms(ctx: CanvasRenderingContext2D, spec: YearReviewSpec): void {
  drawFigure(ctx, spec.subline ?? '', spec.headline, spec.detail);
}

function drawRatingLine(ctx: CanvasRenderingContext2D, spec: YearReviewSpec, top: number): number {
  const film = spec.film;
  if (film?.ratingValue == null || !film.ratingText) return top;
  const centerY = top + STAR_SIZE / 2;
  drawStars(ctx, film.ratingValue, SIDE, top, STAR_SIZE);
  text(ctx, film.ratingText, SIDE + starsWidth(STAR_SIZE) + 30, centerY, {
    ...RATING_FONT,
    color: colors(ctx).ink,
    baseline: 'middle',
  });
  return top + STAR_SIZE;
}

function drawFilm(ctx: CanvasRenderingContext2D, spec: YearReviewSpec): void {
  const top = drawOverline(ctx, spec.headline);
  const titleBottom = drawTitle(ctx, spec.film?.title ?? '', TITLE_SIZES, top + 36, 2);
  const ratingBottom = drawRatingLine(ctx, spec, titleBottom + 54);
  drawDetail(ctx, spec.detail, ratingBottom + 54);
}

function drawPeopleRows(ctx: CanvasRenderingContext2D, spec: YearReviewSpec, assets: StoryAssets) {
  const others = spec.people.slice(1);
  const right = STORY_WIDTH - SIDE;
  others.forEach((person, index) => {
    const rowTop = LIST_BOTTOM - (others.length - index) * ROW_HEIGHT;
    const centerY = rowTop + ROW_HEIGHT / 2;
    ctx.fillStyle = colors(ctx).rowLine;
    ctx.fillRect(SIDE, rowTop, CONTENT_WIDTH, 2);
    drawAvatar(ctx, person.avatarSrc, assets, person.initials, {
      x: SIDE,
      y: centerY - ROW_AVATAR_SIZE / 2,
      size: ROW_AVATAR_SIZE,
      ring: false,
    });
    const countWidth = textWidth(ctx, person.countText, ROW_COUNT_FONT);
    const nameLeft = SIDE + ROW_AVATAR_SIZE + 36;
    text(ctx, person.name, nameLeft, centerY, {
      ...ROW_FONT,
      color: colors(ctx).ink,
      baseline: 'middle',
      maxWidth: right - countWidth - 48 - nameLeft,
    });
    text(ctx, person.countText, right, centerY, {
      ...ROW_COUNT_FONT,
      color: colors(ctx).ink,
      align: 'right',
      baseline: 'middle',
    });
  });
}

function drawProposers(ctx: CanvasRenderingContext2D, spec: YearReviewSpec, assets: StoryAssets) {
  const top = drawOverline(ctx, spec.headline);
  const leader = spec.people[0];
  if (!leader) return;
  drawLeaderAvatar(ctx, spec, assets);
  const nameBottom = drawTitle(ctx, leader.name, TITLE_SIZES, top + 36, 1);
  drawDetail(ctx, spec.detail, nameBottom + 48);
  drawPeopleRows(ctx, spec, assets);
}

function spreadX(value: number): number {
  const share =
    (Math.min(Math.max(value, RATING_MIN), RATING_MAX) - RATING_MIN) / (RATING_MAX - RATING_MIN);
  return SIDE + SPLIT_DOT_RADIUS + share * (CONTENT_WIDTH - SPLIT_DOT_RADIUS * 2);
}

function stackLevels(values: readonly number[]): number[] {
  const stacked = new Map<number, number>();
  return values.map((value) => {
    const level = stacked.get(value) ?? 0;
    stacked.set(value, level + 1);
    return level;
  });
}

function drawSpread(ctx: CanvasRenderingContext2D, spec: YearReviewSpec, top: number): void {
  const spread = spec.spread;
  if (!spread || spread.values.length === 0) return;
  const levels = stackLevels(spread.values);
  const highest = Math.max(...levels);
  const lineY = Math.min(top + SPLIT_LINE_GAP + highest * SPLIT_DOT_STACK, SPLIT_LINE_LOWEST);
  const pitch =
    highest > 0 ? Math.min(SPLIT_DOT_STACK, (lineY - top - SPLIT_LINE_GAP) / highest) : 0;
  ctx.fillStyle = colors(ctx).rowLine;
  ctx.fillRect(SIDE, lineY - 1, CONTENT_WIDTH, 3);
  ctx.fillStyle = colors(ctx).star;
  spread.values.forEach((value, index) => {
    ctx.beginPath();
    ctx.arc(spreadX(value), lineY - (levels[index] ?? 0) * pitch, SPLIT_DOT_RADIUS, 0, Math.PI * 2);
    ctx.fill();
  });
  const low = spread.values[0] ?? RATING_MIN;
  const high = spread.values.at(-1) ?? RATING_MAX;
  const style = {
    ...SPLIT_LABEL_FONT,
    color: colors(ctx).soft,
    align: 'center' as const,
    baseline: 'middle' as const,
  };
  text(ctx, spread.minText, spreadX(low), lineY + SPLIT_LABEL_GAP, style);
  if (high !== low) text(ctx, spread.maxText, spreadX(high), lineY + SPLIT_LABEL_GAP, style);
}

function drawDivisive(ctx: CanvasRenderingContext2D, spec: YearReviewSpec): void {
  const top = drawOverline(ctx, spec.headline);
  const titleBottom = drawTitle(ctx, spec.film?.title ?? '', TITLE_SIZES, top + 36, 2);
  const detailBottom = drawDetail(ctx, spec.detail, titleBottom + 48);
  drawSpread(ctx, spec, detailBottom);
}

function drawRows(ctx: CanvasRenderingContext2D, spec: YearReviewSpec, top: number): void {
  const right = STORY_WIDTH - SIDE;
  spec.rows.forEach((row, index) => {
    const rowTop = top + index * SUMMARY_ROW_HEIGHT;
    if (index > 0) {
      ctx.fillStyle = colors(ctx).rowLine;
      ctx.fillRect(SIDE, rowTop, CONTENT_WIDTH, 2);
    }
    const valueY = rowTop + SUMMARY_VALUE_Y;
    const detailWidth = textWidth(ctx, row.detail, SUMMARY_NOTE_FONT);
    text(ctx, row.label, SIDE, rowTop + SUMMARY_LABEL_Y, {
      ...SUMMARY_NOTE_FONT,
      color: colors(ctx).soft,
      baseline: 'middle',
      maxWidth: CONTENT_WIDTH,
    });
    text(ctx, row.detail, right, valueY, {
      ...SUMMARY_NOTE_FONT,
      color: colors(ctx).soft,
      align: 'right',
      baseline: 'middle',
    });
    text(ctx, row.value, SIDE, valueY, {
      ...SUMMARY_VALUE_FONT,
      color: colors(ctx).ink,
      baseline: 'middle',
      maxWidth: CONTENT_WIDTH - detailWidth - SUMMARY_GAP,
    });
  });
}

function drawSummary(ctx: CanvasRenderingContext2D, spec: YearReviewSpec): void {
  drawRows(ctx, spec, drawOverline(ctx, spec.headline) + SUMMARY_TOP_GAP);
}

function drawBars(ctx: CanvasRenderingContext2D, spec: YearReviewSpec): void {
  const record = Math.max(1, ...spec.bars.map((bar) => bar.value));
  const slot = CONTENT_WIDTH / Math.max(spec.bars.length, 1);
  const width = Math.round(slot * BAR_SHARE);
  spec.bars.forEach((bar, index) => {
    const height = Math.max(BAR_EMPTY_HEIGHT, (bar.value / record) * BARS_MAX_HEIGHT);
    const center = SIDE + slot * index + slot / 2;
    ctx.fillStyle = bar.highlighted ? colors(ctx).accent : colors(ctx).placeholder;
    ctx.fillRect(center - width / 2, BARS_BASELINE - height, width, height);
    text(ctx, bar.label, center, BARS_BASELINE + BAR_LABEL_GAP, {
      ...BAR_LABEL_FONT,
      color: bar.highlighted ? colors(ctx).ink : colors(ctx).soft,
      align: 'center',
      baseline: 'middle',
      maxWidth: slot,
    });
  });
}

function drawMonths(ctx: CanvasRenderingContext2D, spec: YearReviewSpec): void {
  drawBars(ctx, spec);
  drawFigure(ctx, spec.headline, spec.subline ?? '', spec.detail);
}

function drawAgreed(ctx: CanvasRenderingContext2D, spec: YearReviewSpec): void {
  if (spec.film) drawFilm(ctx, spec);
  else drawSummary(ctx, spec);
}

function drawGenres(ctx: CanvasRenderingContext2D, spec: YearReviewSpec): void {
  drawBars(ctx, spec);
  const top = drawOverline(ctx, spec.headline);
  const titleBottom = drawTitle(ctx, spec.subline ?? '', TITLE_SIZES, top + 36, 1);
  drawDetail(ctx, spec.detail, titleBottom + 54);
}

function drawDecades(ctx: CanvasRenderingContext2D, spec: YearReviewSpec): void {
  const top = drawOverline(ctx, spec.headline);
  const titleBottom = drawTitle(ctx, spec.subline ?? '', TITLE_SIZES, top + 36, 1);
  drawRows(ctx, spec, titleBottom + DECADES_ROWS_GAP);
}

function drawFoot(ctx: CanvasRenderingContext2D, footer: string, assets: StoryAssets): void {
  const logo = assets.get(STORY_LOGO_SRC);
  const logoWidth = logo ? FOOT_LOGO_SIZE + FOOT_LOGO_GAP : 0;
  if (logo) {
    ctx.drawImage(
      logo,
      SIDE,
      STORY_FOOT_CENTER_Y - FOOT_LOGO_SIZE / 2,
      FOOT_LOGO_SIZE,
      FOOT_LOGO_SIZE
    );
  }
  text(ctx, footer, SIDE + logoWidth, STORY_FOOT_CENTER_Y, {
    ...FOOT_FONT,
    color: colors(ctx).soft,
    baseline: 'middle',
    maxWidth: CONTENT_WIDTH - logoWidth,
  });
}

const CARDS: Record<
  YearReviewCardKind,
  (ctx: CanvasRenderingContext2D, spec: YearReviewSpec, assets: StoryAssets) => void
> = {
  cover: drawCover,
  films: drawFilms,
  months: drawMonths,
  best: drawFilm,
  worst: drawFilm,
  agreed: drawAgreed,
  proposers: drawProposers,
  regulars: drawProposers,
  companions: drawProposers,
  contrarian: drawFilm,
  divisive: drawDivisive,
  decades: drawDecades,
  genres: drawGenres,
  summary: drawSummary,
};

export function yearReviewSources(spec: YearReviewSpec): string[] {
  const sources = [
    STORY_LOGO_SRC,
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
  ctx.fillStyle = colors(ctx).ground;
  ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
  drawHero(ctx, spec, assets);
  drawFade(ctx);
  drawTag(ctx, spec.kicker);
  CARDS[spec.kind](ctx, spec, assets);
  drawFoot(ctx, spec.footer, assets);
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
