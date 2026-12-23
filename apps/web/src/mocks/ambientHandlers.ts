import { http, HttpResponse } from 'msw';
import { apiErrorJson, apiJson } from './apiJson';
import {
  TEST_API_V1,
  authMeGuestHandler,
  createLetterboxdImportsHandler,
  eventLimitsHandler,
} from './handlers';

const V1 = TEST_API_V1;

const notFound = () => apiErrorJson(404, 'not_found');

const missingStaticAsset = () => new HttpResponse(null, { status: 404 });

export const ambientHandlers = [
  authMeGuestHandler,
  eventLimitsHandler,
  http.get(`${V1}/auth/oauth/providers`, () =>
    apiJson<'OAuthProvidersResponse'>({ providers: [] })
  ),
  http.get(`${V1}/notifications/inbox/unread-count`, () =>
    apiJson<'NotificationUnreadCountResponse'>({ unreadCount: 0 })
  ),
  createLetterboxdImportsHandler(() => ({})),
  http.get(`${V1}/users/me/year-reviews`, () => apiJson<'YearReviewYearsResponse'>({ years: [] })),
  http.get(`${V1}/users/me/year-reviews/:year`, notFound),
  http.get(`${V1}/groups/:id/year-reviews`, () =>
    apiJson<'YearReviewYearsResponse'>({ years: [] })
  ),
  http.get(`${V1}/groups/:id/year-reviews/:year`, notFound),
  http.post(`${V1}/usage-counts`, () => new HttpResponse(null, { status: 204 })),
  http.get(`${V1}/groups`, () =>
    apiJson<'MyGroupsResponse'>({ groups: [], invitations: [], nextNights: [], showcases: [] })
  ),
  http.get(`${V1}/groups/watchlists`, () =>
    apiJson<'FriendGroupWatchlistsResponse'>({ items: [] })
  ),
  http.get(`${V1}/lists`, () => apiJson<'MovieListsResponse'>({ items: [] })),
  http.get(`${V1}/users/me/event-templates`, () =>
    apiJson<'EventTemplateListResponse'>({ items: [] })
  ),
  http.get(`${V1}/events/mine`, () =>
    apiJson<'MyEventsListResponse'>({
      events: [],
      hasMore: false,
      totalActive: 0,
      totalFinished: 0,
    })
  ),
  http.get(`${V1}/watchlist`, () =>
    apiJson<'WatchlistResponse'>({ items: [], total: 0, hasMore: false })
  ),
  http.get(`${V1}/watchlist/availability`, () =>
    apiJson<'WatchlistAvailabilityResponse'>({ items: [], partial: false, hasMore: false })
  ),
  http.get(`${V1}/movies/showcase`, () =>
    apiJson<'MovieShowcaseListResponse'>({
      section: 'trending',
      theme: null,
      items: [],
      disclaimer: '',
      tmdbAttributionUrl: '',
    })
  ),
  http.get(`${V1}/movies/showcase/themes`, () =>
    apiJson<'MovieShowcaseThemeListResponse'>({ items: [] })
  ),
  http.get(`${V1}/movies/collections`, () =>
    apiJson<'MovieCollectionListResponse'>({ items: [], disclaimer: '', tmdbAttributionUrl: '' })
  ),
  http.get(`${V1}/movies/letterboxd-top`, () =>
    apiJson<'LetterboxdTopResponse'>({ ready: false, updatedAt: null, url: '', items: [] })
  ),
  http.get(`${V1}/movies/letterboxd-top/ranks`, () =>
    apiJson<'LetterboxdTopRanksResponse'>({ ready: false, ranks: [] })
  ),
  http.get(`${V1}/movies/tmdb/:tmdbId/trigger-warnings`, () =>
    apiJson<'TriggerWarningsResponse'>({ warnings: [] })
  ),
  http.get(`${V1}/movies/tmdb/:tmdbId/letterboxd-rating`, () =>
    apiJson<'LetterboxdRatingResponse'>({ rating: null })
  ),
  http.get(`${V1}/movies/tmdb/:tmdbId/friends-watched`, () =>
    apiJson<'FriendsWatchedResponse'>({ friends: [] })
  ),
  http.get(`${V1}/movies/tmdb/:tmdbId/streaming-links`, () =>
    apiJson<'StreamingLinksResponse'>({ links: [], bundles: [] })
  ),
  http.get(`${V1}/events/:slug/watchers`, () => apiJson<'NightWatchersResponse'>({ titles: [] })),
  http.get('http://localhost:3000/logo.svg', missingStaticAsset),
  http.get('https://api.dicebear.com/*', missingStaticAsset),
];
