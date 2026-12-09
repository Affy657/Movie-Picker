import type { ApiSchemas } from '@/shared/api/contract';

export type WatchProviderOffer = ApiSchemas['WatchProviderOfferResponse'];

export type MovieMediaType = ApiSchemas['MovieMediaType'];

type ServedTitle = ApiSchemas['WatchlistItemResponse'];

export type TitleSummary = Pick<
  ServedTitle,
  'tmdbId' | 'mediaType' | 'title' | 'year' | 'posterPath'
> &
  Partial<Pick<ServedTitle, 'genreIds' | 'voteAverage' | 'runtimeMinutes'>>;

export type AddTitleBody = Omit<TitleSummary, 'mediaType'> & {
  mediaType?: MovieMediaType;
};

export type CatalogTitle = Omit<AddTitleBody, 'tmdbId'> & {
  id: number;
};

export type FavoriteTitle = ApiSchemas['FavoriteTitleResponse'];

export type MovieRating = ApiSchemas['MovieRatingResponse'];

export type MovieReactionKind = ApiSchemas['MovieReactionKind'];

export type MovieReactionSummary = ApiSchemas['MovieReactionSummaryResponse'];

type ServedMovie = ApiSchemas['MovieWithScoreResponse'];

export type MovieData = Pick<
  ServedMovie,
  | 'eventId'
  | 'participantId'
  | 'tmdbId'
  | 'title'
  | 'year'
  | 'posterPath'
  | 'proposerPseudo'
  | 'score'
  | 'up'
  | 'down'
> &
  Partial<
    Pick<
      ServedMovie,
      | 'mediaType'
      | 'pitchNote'
      | 'excludedFromWheel'
      | 'genreIds'
      | 'proposerHandle'
      | 'voteAverage'
      | 'watchProviders'
      | 'tmdbWatchPageUrl'
      | 'runtimeMinutes'
      | 'releaseDate'
      | 'contentWarnings'
      | 'ageRating'
      | 'createdAt'
      | 'seenCount'
      | 'seenByPseudos'
      | 'mySeenAutomatic'
      | 'votersUpPseudos'
      | 'ratings'
      | 'reactions'
      | 'myVote'
    >
  > & {
    id: string;
    pendingVote?: boolean;
    aboveAgeLimit?: boolean;
    offTheme?: boolean;
  };

export type ParticipantData = Pick<ApiSchemas['ParticipantResponse'], 'eventId' | 'pseudo'> & {
  id: string;
};
