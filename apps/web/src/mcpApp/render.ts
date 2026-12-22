import { movieFacts, type MovieFactKind } from '@/features/movies/utils/movieFacts';
import {
  avatarToneOf,
  canVote,
  initialsOf,
  knownWinners,
  nightWhen,
  scoreText,
  shownMovies,
  starsText,
  voteLimitReached,
  votesUsed,
  winnerToRate,
  type Card,
  type NightCard,
  type NightMovie,
  type RatingScaleName,
  type SearchCard,
  type SearchResult,
  AVATAR_TONES,
  FINISHED,
  LOCALE_TAG,
} from './cardData';
import { copyFor, type CardCopy, type CardLocale } from './copy';
import { icon } from './icons';

export type CardActions = {
  open: (url: string) => void;
  vote: (movie: NightMovie, value: 1 | -1) => void;
  toggleSeen: (movie: NightMovie) => void;
  propose: (item: SearchResult) => void;
  pickStars: (stars: number) => void;
  saveRating: (movie: NightMovie) => void;
};

export type CardView = {
  card: Card;
  query: string | null;
  busy: boolean;
  failed: boolean;
  stars: number;
  ratingSaved: boolean;
  locale: CardLocale;
  logoUrl: string;
};

type Child = Node | string | null | false | undefined;

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string | null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  for (const child of children) {
    if (child === null || child === false || child === undefined) continue;
    node.append(child);
  }
  return node;
}

function button(
  className: string,
  label: string,
  onClick: () => void,
  disabled: boolean,
  ...children: Child[]
): HTMLButtonElement {
  const node = el('button', className, ...children);
  node.type = 'button';
  node.disabled = disabled;
  node.setAttribute('aria-label', label);
  node.addEventListener('click', onClick);
  return node;
}

function poster(url: string | null, className = 'poster'): HTMLElement {
  if (!url) return el('div', `${className} blank`);
  const image = el('img', className);
  image.src = url;
  image.alt = '';
  image.loading = 'lazy';
  image.decoding = 'async';
  return image;
}

type FactsInput = {
  year: string;
  runtimeMinutes: number | null;
  rating: number | null;
  ratingTitle: string;
};

function facts(input: FactsInput, scale: RatingScaleName, view: CardView, copy: CardCopy) {
  const titles: Record<MovieFactKind, string | null> = {
    year: null,
    length: copy.runtime,
    rating: input.ratingTitle,
  };
  const line = movieFacts(
    { year: input.year, runtimeMinutes: input.runtimeMinutes, voteAverage: input.rating },
    scale,
    LOCALE_TAG[view.locale]
  ).map((fact) => {
    const node = el('span', null, fact.label);
    const title = titles[fact.kind];
    if (title) node.title = title;
    return node;
  });
  return el('p', 'facts', ...line);
}

function header(
  view: CardView,
  title: string,
  subtitle: string,
  link: string | null,
  actions: CardActions,
  copy: CardCopy
) {
  const logo = el('img', 'logo');
  logo.src = view.logoUrl;
  logo.alt = '';
  const open = link
    ? button('link', copy.open, () => actions.open(link), false, copy.open, icon('external'))
    : null;
  return el(
    'header',
    'head',
    logo,
    el('div', 'heading', el('h2', null, title), el('p', null, subtitle)),
    open
  );
}

function freeTone(name: string, taken: Set<number>): number {
  let tone = avatarToneOf(name);
  for (let tries = 1; taken.has(tone) && tries < AVATAR_TONES; tries += 1) {
    tone = (tone + 1) % AVATAR_TONES;
  }
  taken.add(tone);
  return tone;
}

function faces(names: string[]): HTMLElement {
  const row = el('span', 'faces');
  const taken = new Set<number>();
  for (const name of names) {
    const face = el('span', `face tone${freeTone(name, taken)}`, initialsOf(name));
    face.setAttribute('title', name);
    row.append(face);
  }
  return row;
}

function scoreTone(score: number): string | null {
  if (score > 0) return 'pos';
  if (score < 0) return 'neg';
  return null;
}

function starFill(stars: number, star: number): string {
  if (stars >= star) return 'full';
  if (stars >= star - 0.5) return 'half';
  return 'empty';
}

function ratingHint(view: CardView, copy: CardCopy): string {
  if (view.ratingSaved) return copy.ratingSaved;
  if (view.stars > 0) return copy.myRating(starsText(view.stars, view.locale));
  return copy.notRated;
}

function scoreBar(movie: NightMovie): HTMLElement {
  const total = movie.votesUp + movie.votesDown;
  const up = el('i', 'up');
  const down = el('i', 'down');
  up.style.width = `${total ? (100 * movie.votesUp) / total : 0}%`;
  down.style.width = `${total ? (100 * movie.votesDown) / total : 0}%`;
  const tone = scoreTone(movie.score);
  return el(
    'div',
    'score',
    el('strong', tone, scoreText(movie.score)),
    el('span', 'bar', up, down)
  );
}

function voteButtons(
  card: NightCard,
  movie: NightMovie,
  view: CardView,
  actions: CardActions,
  copy: CardCopy
) {
  const limited = voteLimitReached(card) && (movie.myVote ?? 0) === 0;
  const voteButton = (value: 1 | -1) => {
    const on = movie.myVote === value;
    const label = value > 0 ? copy.voteFor(movie.title) : copy.voteAgainst(movie.title);
    const node = button(
      on ? 'vote on' : 'vote',
      label,
      () => actions.vote(movie, value),
      view.busy || limited,
      icon(value > 0 ? 'thumbsUp' : 'thumbsDown'),
      String(value > 0 ? movie.votesUp : movie.votesDown)
    );
    node.setAttribute('aria-pressed', String(on));
    return node;
  };
  const seen = button(
    movie.seenByMe ? 'vote eye on' : 'vote eye',
    copy.markSeen(movie.title),
    () => actions.toggleSeen(movie),
    view.busy || movie.mySeenAutomatic,
    icon('eye')
  );
  seen.setAttribute('aria-pressed', String(movie.seenByMe));
  return el('div', 'votes', voteButton(1), voteButton(-1), seen);
}

function movieCard(
  card: NightCard,
  movie: NightMovie,
  view: CardView,
  actions: CardActions,
  copy: CardCopy
) {
  const ratingTitle = card.ratingSource === 'letterboxd' ? copy.letterboxdRating : copy.tmdbRating;
  const seen =
    movie.seenBy.length > 0
      ? el('p', 'seen', copy.seenBy, faces(movie.seenBy))
      : el('p', 'seen muted', copy.nobodySaw);
  return el(
    'article',
    movie.winner ? 'movie won' : 'movie',
    poster(movie.posterUrl),
    movie.winner ? el('p', 'ribbon', copy.winner) : null,
    el('h3', null, movie.title),
    facts(
      {
        year: movie.year,
        runtimeMinutes: movie.runtimeMinutes,
        rating: movie.ratingOutOf10,
        ratingTitle,
      },
      card.ratingScale,
      view,
      copy
    ),
    el('p', 'by', copy.proposedBy(movie.proposedBy)),
    seen,
    scoreBar(movie),
    canVote(card) ? voteButtons(card, movie, view, actions, copy) : null
  );
}

function rateSection(
  card: NightCard,
  movie: NightMovie,
  view: CardView,
  actions: CardActions,
  copy: CardCopy
) {
  const ratingTitle = card.ratingSource === 'letterboxd' ? copy.letterboxdRating : copy.tmdbRating;
  const details = el(
    'div',
    'rate-details',
    el('p', 'ribbon', copy.winner),
    el('h3', null, movie.title),
    facts(
      {
        year: movie.year,
        runtimeMinutes: movie.runtimeMinutes,
        rating: movie.ratingOutOf10,
        ratingTitle,
      },
      card.ratingScale,
      view,
      copy
    )
  );
  if (!card.iJoined) return el('div', 'rate', poster(movie.posterUrl, 'rate-poster'), details);
  const stars = el('div', 'stars');
  stars.setAttribute('role', 'group');
  stars.setAttribute('aria-label', copy.rateTitle);
  for (let star = 1; star <= 5; star += 1) {
    const fill = starFill(view.stars, star);
    stars.append(
      button(
        `star-button ${fill}`,
        copy.rateStar(starsText(star, view.locale)),
        () => actions.pickStars(star),
        view.busy,
        el('span', 'star-empty', icon('star', 'icon')),
        el('span', 'star-fill', icon('star', 'icon'))
      )
    );
  }
  details.append(stars, el('p', 'hint', ratingHint(view, copy)));
  const save = button(
    'primary',
    copy.saveRating,
    () => actions.saveRating(movie),
    view.busy || view.stars <= 0 || view.ratingSaved,
    copy.saveRating
  );
  return el(
    'div',
    'rate-block',
    el('div', 'rate', poster(movie.posterUrl, 'rate-poster'), details),
    el('div', 'actions', save)
  );
}

const EMPTY_POSTER_SLOTS = 4;

function emptyNight(card: NightCard, copy: CardCopy): Child[] {
  const slots = Array.from({ length: EMPTY_POSTER_SLOTS }, () => el('div', 'ghost', icon('film')));
  const told =
    card.group && card.group.members.length > 0
      ? el('p', 'told', faces(card.group.members), copy.groupTold(card.group.name))
      : null;
  return [
    el('div', 'ghosts', ...slots),
    el('div', 'lead', el('strong', null, copy.noMovies), el('span', null, copy.noMoviesHint)),
    told,
  ];
}

function howItWon(card: NightCard, movie: NightMovie, copy: CardCopy): string | null {
  if (movie.wonBy === 'host') return copy.wonByHost;
  if (movie.wonBy === 'draw' && card.drawPool > 1) return copy.wonByDraw(card.drawPool);
  return null;
}

function winnerHero(card: NightCard, movie: NightMovie, view: CardView, copy: CardCopy) {
  const ratingTitle = card.ratingSource === 'letterboxd' ? copy.letterboxdRating : copy.tmdbRating;
  const how = howItWon(card, movie, copy);
  return el(
    'div',
    'hero',
    poster(movie.posterUrl, 'hero-poster'),
    el(
      'div',
      'hero-details',
      el('p', 'overline', icon('trophy'), copy.winner),
      el('h3', null, movie.title),
      facts(
        {
          year: movie.year,
          runtimeMinutes: movie.runtimeMinutes,
          rating: movie.ratingOutOf10,
          ratingTitle,
        },
        card.ratingScale,
        view,
        copy
      ),
      el(
        'p',
        'by',
        movie.votesUp > 0
          ? copy.proposedWithVotes(movie.proposedBy, movie.votesUp)
          : copy.proposedBy(movie.proposedBy)
      ),
      how ? el('p', 'how', how) : null
    )
  );
}

function otherMovieRow(card: NightCard, movie: NightMovie, view: CardView, copy: CardCopy) {
  const ratingTitle = card.ratingSource === 'letterboxd' ? copy.letterboxdRating : copy.tmdbRating;
  return el(
    'div',
    'row',
    poster(movie.posterUrl, 'row-poster'),
    el(
      'div',
      'row-details',
      el('strong', null, movie.title),
      facts(
        {
          year: movie.year,
          runtimeMinutes: movie.runtimeMinutes,
          rating: movie.ratingOutOf10,
          ratingTitle,
        },
        card.ratingScale,
        view,
        copy
      )
    ),
    el(
      'span',
      ['row-score', scoreTone(movie.score)].filter(Boolean).join(' '),
      scoreText(movie.score)
    )
  );
}

function decidedNight(
  card: NightCard,
  winners: NightMovie[],
  view: CardView,
  copy: CardCopy
): Child[] {
  const others = shownMovies(card).filter((movie) => !movie.winner);
  return [
    ...winners.map((movie) => winnerHero(card, movie, view, copy)),
    others.length > 0 ? el('p', 'section-label', copy.otherMovies) : null,
    others.length > 0
      ? el('div', 'others', ...others.map((movie) => otherMovieRow(card, movie, view, copy)))
      : null,
  ];
}

function nightBody(card: NightCard, view: CardView, actions: CardActions, copy: CardCopy): Child[] {
  const toRate = winnerToRate(card);
  if (toRate) return [rateSection(card, toRate, view, actions, copy)];
  if (card.movies.length === 0) return emptyNight(card, copy);
  const winners = knownWinners(card);
  if (winners.length > 0) return decidedNight(card, winners, view, copy);
  const shown = shownMovies(card);
  const hidden = card.movies.length - shown.length;
  const showsQuota = canVote(card) && card.maxVotesPerPerson != null;
  return [
    el('div', 'rail', ...shown.map((movie) => movieCard(card, movie, view, actions, copy))),
    hidden > 0 ? el('p', 'note', copy.moreMovies(hidden)) : null,
    showsQuota
      ? el('p', 'note', copy.votesUsed(votesUsed(card), card.maxVotesPerPerson ?? 0))
      : null,
    !card.iJoined && card.status !== FINISHED ? el('p', 'note', copy.joinToAct) : null,
  ];
}

function renderNight(card: NightCard, view: CardView, actions: CardActions, copy: CardCopy) {
  const subtitle = `${nightWhen(card.date, card.time, view.locale)}, ${copy.people(card.participants.length)}`;
  return [
    header(view, card.title, subtitle, card.url, actions, copy),
    ...nightBody(card, view, actions, copy),
  ];
}

function proposeButton(item: SearchResult, view: CardView, actions: CardActions, copy: CardCopy) {
  if (item.alreadyProposed) {
    return button(
      'primary done',
      copy.proposed,
      () => undefined,
      true,
      icon('check'),
      copy.proposed
    );
  }
  return button(
    'primary',
    copy.proposeTitle(item.title),
    () => actions.propose(item),
    view.busy,
    copy.propose
  );
}

function searchSubtitle(card: SearchCard, copy: CardCopy): string {
  const target = card.proposeIn;
  if (!target) return copy.results(card.items.length);
  return target.iJoined ? copy.searchIn(target.title) : copy.searchJoin(target.title);
}

function searchItem(
  card: SearchCard,
  item: SearchResult,
  view: CardView,
  actions: CardActions,
  copy: CardCopy
) {
  const target = card.proposeIn;
  const platforms = el('p', 'platforms');
  for (const platform of item.platforms) {
    const logo = el('img', 'platform');
    logo.src = platform.logoUrl;
    logo.alt = platform.name;
    logo.title = platform.name;
    platforms.append(logo);
  }
  const cta = target?.iJoined === true ? proposeButton(item, view, actions, copy) : null;
  return el(
    'article',
    'movie',
    poster(item.posterUrl),
    el('h3', null, item.title),
    facts(
      {
        year: item.year,
        runtimeMinutes: item.runtimeMinutes,
        rating: item.tmdbRating,
        ratingTitle: copy.tmdbRating,
      },
      card.ratingScale,
      view,
      copy
    ),
    item.platforms.length > 0 ? platforms : null,
    cta
  );
}

function renderSearch(card: SearchCard, view: CardView, actions: CardActions, copy: CardCopy) {
  const target = card.proposeIn;
  const title = view.query ? copy.searchTitle(view.query) : copy.results(card.items.length);
  return [
    header(view, title, searchSubtitle(card, copy), target?.url ?? null, actions, copy),
    card.items.length === 0
      ? el('p', 'empty', copy.noResults)
      : el('div', 'rail', ...card.items.map((item) => searchItem(card, item, view, actions, copy))),
  ];
}

export function renderCard(view: CardView, actions: CardActions): HTMLElement {
  const copy = copyFor(view.locale);
  const parts =
    view.card.kind === 'night'
      ? renderNight(view.card, view, actions, copy)
      : renderSearch(view.card, view, actions, copy);
  const failure = view.failed ? el('p', 'error', copy.failed) : null;
  failure?.setAttribute('role', 'alert');
  const root = el('section', 'card', ...parts, failure);
  root.setAttribute('aria-busy', String(view.busy));
  return root;
}
