export type CardLocale = 'fr' | 'en';

export type CardCopy = {
  open: string;
  people: (count: number) => string;
  proposedBy: (pseudo: string) => string;
  seenBy: string;
  nobodySaw: string;
  voteFor: (title: string) => string;
  voteAgainst: (title: string) => string;
  markSeen: (title: string) => string;
  votesUsed: (used: number, max: number) => string;
  noMovies: string;
  moreMovies: (count: number) => string;
  winner: string;
  rateTitle: string;
  rateStar: (stars: string) => string;
  myRating: (stars: string) => string;
  notRated: string;
  saveRating: string;
  ratingSaved: string;
  joinToAct: string;
  searchTitle: (query: string) => string;
  searchIn: (night: string) => string;
  searchJoin: (night: string) => string;
  results: (count: number) => string;
  noResults: string;
  propose: string;
  proposeTitle: (title: string) => string;
  proposed: string;
  runtime: string;
  tmdbRating: string;
  letterboxdRating: string;
  failed: string;
};

const fr: CardCopy = {
  open: 'Ouvrir',
  people: (count) => (count > 1 ? `${count} participants` : `${count} participant`),
  proposedBy: (pseudo) => `Proposé par ${pseudo}`,
  seenBy: 'Déjà vu',
  nobodySaw: 'Personne ne l’a vu',
  voteFor: (title) => `Voter pour ${title}`,
  voteAgainst: (title) => `Voter contre ${title}`,
  markSeen: (title) => `J’ai déjà vu ${title}`,
  votesUsed: (used, max) => `Votes posés\u00a0: ${used} sur ${max}`,
  noMovies: 'Aucun film pour l’instant',
  moreMovies: (count) => `Et ${count} autres dans la soirée`,
  winner: 'Film gagnant',
  rateTitle: 'Votre note',
  rateStar: (stars) => `${stars} sur 5`,
  myRating: (stars) => `Votre note\u00a0: ${stars} sur 5`,
  notRated: 'Touchez une étoile, deux fois pour une demi-étoile',
  saveRating: 'Enregistrer ma note',
  ratingSaved: 'Note enregistrée',
  joinToAct: 'Rejoignez la soirée sur Movie Picker pour voter',
  searchTitle: (query) => `«\u00a0${query}\u00a0»`,
  searchIn: (night) => `À proposer dans ${night}`,
  searchJoin: (night) => `Rejoignez ${night} pour proposer un film`,
  results: (count) => (count > 1 ? `${count} résultats` : `${count} résultat`),
  noResults: 'Aucun film trouvé',
  propose: 'Proposer',
  proposeTitle: (title) => `Proposer ${title}`,
  proposed: 'Proposé',
  runtime: 'Durée',
  tmdbRating: 'Note TMDB',
  letterboxdRating: 'Note Letterboxd',
  failed: 'L’action n’a pas abouti. Réessayez ou ouvrez la soirée.',
};

const en: CardCopy = {
  open: 'Open',
  people: (count) => (count > 1 ? `${count} people` : `${count} person`),
  proposedBy: (pseudo) => `Proposed by ${pseudo}`,
  seenBy: 'Seen',
  nobodySaw: 'Nobody has seen it',
  voteFor: (title) => `Vote for ${title}`,
  voteAgainst: (title) => `Vote against ${title}`,
  markSeen: (title) => `I have seen ${title}`,
  votesUsed: (used, max) => `Votes cast: ${used} of ${max}`,
  noMovies: 'No movies yet',
  moreMovies: (count) => `And ${count} more in the night`,
  winner: 'Winning movie',
  rateTitle: 'Your rating',
  rateStar: (stars) => `${stars} out of 5`,
  myRating: (stars) => `Your rating: ${stars} out of 5`,
  notRated: 'Tap a star, twice for half a star',
  saveRating: 'Save my rating',
  ratingSaved: 'Rating saved',
  joinToAct: 'Join the night on Movie Picker to vote',
  searchTitle: (query) => `“${query}”`,
  searchIn: (night) => `To propose in ${night}`,
  searchJoin: (night) => `Join ${night} to propose a movie`,
  results: (count) => (count > 1 ? `${count} results` : `${count} result`),
  noResults: 'No movies found',
  propose: 'Propose',
  proposeTitle: (title) => `Propose ${title}`,
  proposed: 'Proposed',
  runtime: 'Runtime',
  tmdbRating: 'TMDB rating',
  letterboxdRating: 'Letterboxd rating',
  failed: 'That did not work. Try again or open the night.',
};

export function cardLocaleOf(locale: string | undefined): CardLocale {
  return locale?.toLowerCase().startsWith('en') ? 'en' : 'fr';
}

export function copyFor(locale: CardLocale): CardCopy {
  return locale === 'en' ? en : fr;
}
