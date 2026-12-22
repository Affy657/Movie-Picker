import type { NightCard, NightMovie, SearchCard, SearchResult } from '@/mcpApp/cardData';

export function nightMovie(overrides: Partial<NightMovie> = {}): NightMovie {
  return {
    movieId: 'm1',
    tmdbId: 1,
    mediaType: 'movie',
    title: 'Whiplash',
    year: '2014',
    proposedBy: 'Léa',
    score: 0,
    votesUp: 0,
    votesDown: 0,
    myVote: null,
    seenBy: [],
    winner: false,
    myRatingOutOf10: null,
    posterUrl: null,
    runtimeMinutes: null,
    ratingOutOf10: null,
    seenByMe: false,
    mySeenAutomatic: false,
    wonBy: null,
    ...overrides,
  };
}

export function nightCard(overrides: Partial<NightCard> = {}): NightCard {
  return {
    kind: 'night',
    slug: 'soiree',
    title: 'Soirée chez Léa',
    date: '2026-12-26',
    time: '21:00',
    status: 'upcoming',
    iJoined: true,
    participants: ['Léa', 'Adrien'],
    movies: [nightMovie()],
    url: 'https://www.movie-picker.fr/e/soiree',
    ratingSource: 'tmdb',
    ratingScale: 'five',
    maxVotesPerPerson: null,
    drawPool: 1,
    group: null,
    ...overrides,
  };
}

export function searchResult(overrides: Partial<SearchResult> = {}): SearchResult {
  return {
    tmdbId: 949,
    mediaType: 'movie',
    title: 'Heat',
    year: '1995',
    tmdbRating: 8,
    runtimeMinutes: 170,
    posterUrl: 'https://image.tmdb.org/t/p/w154/heat.jpg',
    platforms: [{ name: 'Canal+', logoUrl: 'https://image.tmdb.org/t/p/w92/canal.png' }],
    alreadyProposed: false,
    ...overrides,
  };
}

export function searchCard(overrides: Partial<SearchCard> = {}): SearchCard {
  return {
    kind: 'search',
    items: [searchResult()],
    proposeIn: {
      slug: 'soiree',
      title: 'Soirée chez Léa',
      iJoined: true,
      url: 'https://www.movie-picker.fr/e/soiree',
    },
    ratingScale: 'five',
    ...overrides,
  };
}
