import {
  errorTextOf,
  nextStars,
  readCard,
  type Card,
  type NightCard,
  type NightMovie,
  type SearchResult,
} from './cardData';
import { cardLocaleOf } from './copy';
import { createHostConnection, type HostConnection } from './hostConnection';
import { renderCard, type CardView } from './render';

export const PROTOCOL_VERSION = '2026-01-26';

type HostContext = {
  theme?: string;
  locale?: string;
  styles?: { variables?: Record<string, string | undefined>; css?: { fonts?: string } };
};

type CardWindow = Pick<Window, 'parent' | 'addEventListener' | 'document'> & {
  ResizeObserver?: typeof ResizeObserver;
};

const MOVIE_PICKER = 'Movie Picker';

export type CardApp = {
  connection: HostConnection;
  ready: Promise<void>;
};

export function startCardApp(
  win: CardWindow,
  root: HTMLElement,
  logoUrl: string,
  isFromHost: (event: MessageEvent) => boolean = (event) => event.source === win.parent
): CardApp {
  const connection = createHostConnection(win.parent, win, isFromHost);
  const doc = win.document;
  let context: HostContext = {};
  let card: Card | null = null;
  let query: string | null = null;
  let busy = false;
  let failed = false;
  let stars = 0;
  let ratingSaved = false;

  const reportSize = () => {
    const box = doc.documentElement.getBoundingClientRect();
    connection.notify('ui/notifications/size-changed', {
      width: Math.ceil(box.width),
      height: Math.ceil(box.height),
    });
  };

  const draw = () => {
    if (!card) return;
    const view: CardView = {
      card,
      query,
      busy,
      failed,
      stars,
      ratingSaved,
      locale: cardLocaleOf(context.locale),
      logoUrl,
    };
    root.replaceChildren(renderCard(view, actions));
    reportSize();
  };

  const applyContext = () => {
    const html = doc.documentElement;
    if (context.theme === 'light' || context.theme === 'dark') html.dataset.theme = context.theme;
    for (const [name, value] of Object.entries(context.styles?.variables ?? {})) {
      if (value) html.style.setProperty(name, value);
    }
    const fonts = context.styles?.css?.fonts;
    if (fonts && !doc.getElementById('host-fonts')) {
      const style = doc.createElement('style');
      style.id = 'host-fonts';
      style.textContent = fonts;
      doc.head.append(style);
    }
    html.lang = cardLocaleOf(context.locale);
  };

  const show = (next: Card | null) => {
    if (!next) return;
    if (next.kind === 'night') {
      const mine = next.movies.find((movie) => movie.winner)?.myRatingOutOf10;
      if (!ratingSaved) stars = mine ? mine / 2 : stars;
    }
    card = next;
    draw();
  };

  const callTool = async (name: string, args: Record<string, unknown>) => {
    const result = await connection.request('tools/call', { name, arguments: args });
    const error = errorTextOf(result);
    if (error) throw new Error(error);
    return result;
  };

  const tellModel = (text: string) => {
    connection
      .request('ui/update-model-context', { content: [{ type: 'text', text }] })
      .catch(() => undefined);
  };

  const act = async (work: () => Promise<void>) => {
    if (busy) return;
    busy = true;
    failed = false;
    draw();
    try {
      await work();
    } catch {
      failed = true;
    } finally {
      busy = false;
      draw();
    }
  };

  const refreshNight = async (night: NightCard) => {
    show(readCard(await callTool('get_movie_night', { slug: night.slug })));
  };

  const nightAction = (
    name: string,
    movie: NightMovie,
    args: Record<string, unknown>,
    said: string,
    onDone: () => void = () => undefined
  ) => {
    if (card?.kind !== 'night') return;
    const night = card;
    void act(async () => {
      await callTool(name, { slug: night.slug, movieId: movie.movieId, ...args });
      onDone();
      tellModel(said);
      await refreshNight(night);
    });
  };

  const actions = {
    open: (url: string) => {
      connection.request('ui/open-link', { url }).catch(() => undefined);
    },
    vote: (movie: NightMovie, value: 1 | -1) => {
      if (movie.myVote === value) {
        nightAction(
          'clear_my_vote',
          movie,
          {},
          `On the ${MOVIE_PICKER} card, the user removed their vote on ${movie.title}.`
        );
        return;
      }
      const side = value > 0 ? 'for' : 'against';
      nightAction(
        'vote_for_movie',
        movie,
        { vote: value > 0 ? 'up' : 'down' },
        `On the ${MOVIE_PICKER} card, the user voted ${side} ${movie.title}.`
      );
    },
    toggleSeen: (movie: NightMovie) => {
      if (movie.seenByMe) {
        nightAction(
          'unmark_movie_seen',
          movie,
          {},
          `On the ${MOVIE_PICKER} card, the user unmarked ${movie.title} as seen.`
        );
        return;
      }
      nightAction(
        'mark_movie_seen',
        movie,
        {},
        `On the ${MOVIE_PICKER} card, the user marked ${movie.title} as seen.`
      );
    },
    propose: (item: SearchResult) => {
      if (card?.kind !== 'search' || !card.proposeIn) return;
      const search = card;
      const target = card.proposeIn;
      void act(async () => {
        await callTool('propose_movie', {
          slug: target.slug,
          tmdbId: item.tmdbId,
          mediaType: item.mediaType,
        });
        tellModel(
          `On the ${MOVIE_PICKER} card, the user proposed ${item.title} in ${target.title}.`
        );
        card = {
          ...search,
          items: search.items.map((entry) =>
            entry === item ? { ...entry, alreadyProposed: true } : entry
          ),
        };
      });
    },
    pickStars: (tapped: number) => {
      stars = nextStars(stars, tapped);
      ratingSaved = false;
      draw();
    },
    saveRating: (movie: NightMovie) => {
      const chosen = stars;
      nightAction(
        'rate_movie',
        movie,
        { stars: chosen },
        `On the ${MOVIE_PICKER} card, the user rated ${movie.title} ${chosen} out of 5.`,
        () => {
          ratingSaved = true;
        }
      );
    },
  };

  connection.onNotification('ui/notifications/tool-input', (params) => {
    const args = (params as { arguments?: { query?: unknown } } | undefined)?.arguments;
    query = typeof args?.query === 'string' ? args.query : null;
  });
  connection.onNotification('ui/notifications/tool-result', (params) => show(readCard(params)));
  connection.onNotification('ui/notifications/host-context-changed', (params) => {
    context = { ...context, ...(params as HostContext) };
    applyContext();
    draw();
  });
  connection.onRequest('ui/resource-teardown', () => ({}));
  connection.onRequest('ping', () => ({}));

  const ready = connection
    .request('ui/initialize', {
      appCapabilities: { availableDisplayModes: ['inline'] },
      appInfo: { name: 'movie-picker', version: '1.0.0' },
      protocolVersion: PROTOCOL_VERSION,
    })
    .then((initialized) => {
      context = (initialized as { hostContext?: HostContext } | undefined)?.hostContext ?? {};
      applyContext();
      connection.notify('ui/notifications/initialized', {});
      if (win.ResizeObserver) new win.ResizeObserver(reportSize).observe(doc.body);
      draw();
    })
    .catch(() => undefined);

  return { connection, ready };
}
