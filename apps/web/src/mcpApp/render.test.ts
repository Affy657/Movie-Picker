import { within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { nightCard, nightMovie, searchCard, searchResult } from '@/test-utils/mcpCards';
import type { Card } from './cardData';
import { renderCard, type CardActions, type CardView } from './render';

const asWritten = { normalizer: (text: string) => text.trim() };

function actionsSpy(): CardActions {
  return {
    open: vi.fn(),
    vote: vi.fn(),
    toggleSeen: vi.fn(),
    propose: vi.fn(),
    pickStars: vi.fn(),
    saveRating: vi.fn(),
  };
}

function show(card: Card, view: Partial<CardView> = {}, actions = actionsSpy()) {
  const root = renderCard(
    {
      card,
      query: null,
      busy: false,
      failed: false,
      stars: 0,
      ratingSaved: false,
      locale: 'fr',
      logoUrl: 'data:logo',
      ...view,
    },
    actions
  );
  document.body.replaceChildren(root);
  return { root, ui: within(root), actions };
}

const whiplash = nightMovie({
  movieId: 'whiplash',
  title: 'Whiplash',
  score: 4,
  votesUp: 4,
  votesDown: 0,
  myVote: 1,
  seenBy: ['Antoine'],
  runtimeMinutes: 106,
  ratingOutOf10: 8.4,
  posterUrl: 'https://api.example/api/v1/posters/w.jpg',
});
const parasite = nightMovie({
  movieId: 'parasite',
  title: 'Parasite',
  score: -1,
  votesUp: 1,
  votesDown: 2,
});

describe('the card of a movie night', () => {
  it('names the night, its date and its people, and opens it', () => {
    const { ui, actions } = show(nightCard({ movies: [whiplash] }));

    expect(ui.getByRole('heading', { level: 2, name: 'Soirée chez Léa' })).toBeInTheDocument();
    expect(
      ui.getByText('Samedi 26 décembre, 21\u00a0h, 2 participants', asWritten)
    ).toBeInTheDocument();
    ui.getByRole('button', { name: 'Ouvrir' }).click();
    expect(actions.open).toHaveBeenCalledWith('https://www.movie-picker.fr/e/soiree');
  });

  it('shows each movie like the night does', () => {
    const { ui, root } = show(nightCard({ movies: [parasite, whiplash] }));

    const cards = root.querySelectorAll('article');
    expect(within(cards[0] as HTMLElement).getByText('Whiplash')).toBeInTheDocument();
    const card = within(cards[0] as HTMLElement);
    expect(cards[0]?.querySelector('.facts')).toHaveTextContent('20141h464,2/5');
    expect(card.getByText('1h46')).toHaveAttribute('title', 'Durée');
    expect(card.getByText('4,2/5')).toHaveAttribute('title', 'Note TMDB');
    expect(card.getByText('Proposé par Léa')).toBeInTheDocument();
    expect(card.getByTitle('Antoine')).toHaveTextContent('A');
    expect(card.getByText('+4')).toHaveClass('pos');
    expect(cards[0]?.querySelector('img.poster')).toHaveAttribute(
      'src',
      'https://api.example/api/v1/posters/w.jpg'
    );
    expect(ui.getByText('Personne ne l’a vu')).toBeInTheDocument();
    expect(ui.getByText('-1')).toHaveClass('neg');
    expect(cards[1]?.querySelector('.poster.blank')).not.toBeNull();
  });

  it('names the Letterboxd rating when the host chose it', () => {
    const { ui } = show(
      nightCard({ movies: [whiplash], ratingSource: 'letterboxd', ratingScale: 'ten' })
    );

    expect(ui.getByText('8,4/10')).toHaveAttribute('title', 'Note Letterboxd');
  });

  it('votes, takes back a vote and marks a movie seen from its buttons', () => {
    const { ui, actions } = show(nightCard({ movies: [whiplash, parasite] }));

    const voteFor = ui.getByRole('button', { name: 'Voter pour Whiplash' });
    expect(voteFor).toHaveAttribute('aria-pressed', 'true');
    expect(voteFor).toHaveTextContent('4');
    voteFor.click();
    ui.getByRole('button', { name: 'Voter contre Parasite' }).click();
    ui.getByRole('button', { name: 'J’ai déjà vu Parasite' }).click();

    expect(actions.vote).toHaveBeenNthCalledWith(1, whiplash, 1);
    expect(actions.vote).toHaveBeenNthCalledWith(2, parasite, -1);
    expect(actions.toggleSeen).toHaveBeenCalledWith(parasite);
  });

  it('greys the votes of movies without the user’s vote once the limit is reached', () => {
    const { ui } = show(nightCard({ movies: [whiplash, parasite], maxVotesPerPerson: 1 }));

    expect(ui.getByText('Votes posés\u00a0: 1 sur 1', asWritten)).toBeInTheDocument();
    expect(ui.getByRole('button', { name: 'Voter pour Whiplash' })).toBeEnabled();
    expect(ui.getByRole('button', { name: 'Voter pour Parasite' })).toBeDisabled();
    expect(ui.getByRole('button', { name: 'J’ai déjà vu Parasite' })).toBeEnabled();
  });

  it('keeps a seen mark that the app set by itself', () => {
    const automatic = nightMovie({ title: 'Heat', seenByMe: true, mySeenAutomatic: true });

    const { ui } = show(nightCard({ movies: [automatic] }));

    const seen = ui.getByRole('button', { name: 'J’ai déjà vu Heat' });
    expect(seen).toBeDisabled();
    expect(seen).toHaveAttribute('aria-pressed', 'true');
  });

  it('lets a visitor read the night without buttons', () => {
    const { ui } = show(nightCard({ iJoined: false, movies: [whiplash] }));

    expect(ui.queryByRole('button', { name: /Voter/ })).toBeNull();
    expect(ui.getByText('Rejoignez la soirée sur Movie Picker pour voter')).toBeInTheDocument();
  });

  it('shows eight movies and counts the others', () => {
    const movies = Array.from({ length: 10 }, (_, index) =>
      nightMovie({ movieId: `m${index}`, title: `Film ${index}` })
    );

    const { root, ui } = show(nightCard({ movies }));

    expect(root.querySelectorAll('article')).toHaveLength(8);
    expect(ui.getByText('Et 2 autres dans la soirée')).toBeInTheDocument();
  });

  it('marks the winner of a finished night without a winner to rate', () => {
    const { ui } = show(nightCard({ status: 'finished', movies: [nightMovie({ winner: false })] }));

    expect(ui.queryByRole('button', { name: /Voter/ })).toBeNull();
    expect(ui.queryByText('Rejoignez la soirée sur Movie Picker pour voter')).toBeNull();
  });

  it('speaks English when the host does', () => {
    const { ui } = show(nightCard({ movies: [whiplash] }), { locale: 'en' });

    expect(ui.getByText('Saturday 26 December, 21:00, 2 people')).toBeInTheDocument();
    expect(ui.getByRole('button', { name: 'Vote for Whiplash' })).toBeInTheDocument();
  });

  it('holds every button while an action runs, and says when it failed', () => {
    const { root, ui } = show(nightCard({ movies: [parasite] }), { busy: true, failed: true });

    expect(root).toHaveAttribute('aria-busy', 'true');
    expect(ui.getByRole('button', { name: 'Voter pour Parasite' })).toBeDisabled();
    expect(ui.getByRole('alert')).toHaveTextContent('L’action n’a pas abouti.');
  });
});

describe('a night that has no movie yet', () => {
  it('shows empty poster slots and says how friends propose theirs', () => {
    const { root, ui } = show(nightCard({ movies: [] }));

    expect(root.querySelectorAll('.ghost')).toHaveLength(4);
    expect(ui.getByText('Aucun film proposé pour l’instant')).toBeInTheDocument();
    expect(
      ui.getByText(
        'Partagez le lien de la soirée\u00a0: chacun pourra proposer ses films et voter.',
        asWritten
      )
    ).toBeInTheDocument();
    expect(ui.queryByText(/est prévenu/)).toBeNull();
  });

  it('shows the group that was told, with the faces of its members', () => {
    const { ui } = show(
      nightCard({ movies: [], group: { name: 'Ciné du jeudi', members: ['Léa', 'Tom'] } })
    );

    expect(ui.getByText('Ciné du jeudi est prévenu')).toBeInTheDocument();
    expect(ui.getByTitle('Léa')).toHaveTextContent('L');
    expect(ui.getByTitle('Tom')).toHaveTextContent('T');
  });

  it('gives each face of the row its own colour', () => {
    const { root } = show(
      nightCard({
        movies: [],
        group: { name: 'Ciné du jeudi', members: ['Léa', 'Antoine', 'Sarah', 'Tom'] },
      })
    );

    const tones = [...root.querySelectorAll('.told .face')].map((face) => face.className);
    expect(new Set(tones).size).toBe(4);
  });

  it('names no group when it has nobody else to tell', () => {
    const { ui } = show(nightCard({ movies: [], group: { name: 'Solo', members: [] } }));

    expect(ui.queryByText('Solo est prévenu')).toBeNull();
  });
});

describe('a night whose winner is known', () => {
  const won = nightMovie({
    ...whiplash,
    winner: true,
    wonBy: 'draw',
  });
  const drawn = nightCard({ movies: [parasite, won], drawPool: 3 });

  it('puts the winner first and large, with who proposed it and how it won', () => {
    const { root, ui } = show(drawn);

    const hero = root.querySelector('.hero') as HTMLElement;
    expect(within(hero).getByText('Film gagnant')).toBeInTheDocument();
    expect(within(hero).getByRole('heading', { level: 3, name: 'Whiplash' })).toBeInTheDocument();
    expect(within(hero).getByText('Proposé par Léa, 4 votes pour')).toBeInTheDocument();
    expect(within(hero).getByText('Tiré au sort parmi 3 films')).toBeInTheDocument();
    expect(ui.queryByText(/Votes posés/)).toBeNull();
  });

  it('lists the other movies with their score and no vote button', () => {
    const { root, ui } = show(drawn);

    expect(ui.getByText('Les autres films')).toBeInTheDocument();
    const rows = root.querySelectorAll('.row');
    expect(rows).toHaveLength(1);
    expect(within(rows[0] as HTMLElement).getByText('Parasite')).toBeInTheDocument();
    expect(within(rows[0] as HTMLElement).getByText('-1')).toBeInTheDocument();
    expect(ui.queryByRole('button', { name: /Voter/ })).toBeNull();
  });

  it('says when the host chose the winner, and counts a single vote', () => {
    const chosen = nightMovie({ ...won, wonBy: 'host', votesUp: 1 });
    const { ui } = show(nightCard({ movies: [chosen] }));

    expect(ui.getByText('Choisi par l’hôte')).toBeInTheDocument();
    expect(ui.getByText('Proposé par Léa, 1 vote pour')).toBeInTheDocument();
    expect(ui.queryByText('Les autres films')).toBeNull();
  });

  it('leaves out the votes when nobody voted for the winner, and the draw of a single movie', () => {
    const lone = nightMovie({ ...won, votesUp: 0 });
    const { ui } = show(nightCard({ movies: [lone], drawPool: 1 }));

    expect(ui.getByText('Proposé par Léa')).toBeInTheDocument();
    expect(ui.queryByText(/Tiré au sort/)).toBeNull();
  });

  it('speaks English when the host does', () => {
    const { ui } = show(drawn, { locale: 'en' });

    expect(ui.getByText('Winning movie')).toBeInTheDocument();
    expect(ui.getByText('Proposed by Léa, 4 votes for')).toBeInTheDocument();
    expect(ui.getByText('Drawn among 3 movies')).toBeInTheDocument();
    expect(ui.getByText('Other movies')).toBeInTheDocument();
  });
});

describe('the rating of a finished night', () => {
  const dune = nightMovie({ movieId: 'dune', title: 'Dune', winner: true, ratingOutOf10: 7.8 });
  const finished = nightCard({ status: 'finished', movies: [nightMovie(), dune] });

  it('offers the stars of the winner, and saves the rating once picked', () => {
    const { ui, actions } = show(finished, { stars: 3.5 });

    expect(ui.getByText('Film gagnant')).toBeInTheDocument();
    expect(ui.getByText('Dune')).toBeInTheDocument();
    const stars = ui.getByRole('group', { name: 'Votre note' });
    const buttons = within(stars).getAllByRole('button');
    expect(buttons.map((button) => button.className)).toEqual([
      'star-button full',
      'star-button full',
      'star-button full',
      'star-button half',
      'star-button empty',
    ]);
    expect(ui.getByText('Votre note\u00a0: 3,5 sur 5', asWritten)).toBeInTheDocument();
    within(stars).getByRole('button', { name: '5 sur 5' }).click();
    ui.getByRole('button', { name: 'Enregistrer ma note' }).click();

    expect(actions.pickStars).toHaveBeenCalledWith(5);
    expect(actions.saveRating).toHaveBeenCalledWith(dune);
  });

  it('waits for a star before saving, and says once the rating is saved', () => {
    expect(show(finished).ui.getByRole('button', { name: 'Enregistrer ma note' })).toBeDisabled();
    expect(
      show(finished).ui.getByText('Touchez une étoile, deux fois pour une demi-étoile')
    ).toBeInTheDocument();

    const saved = show(finished, { stars: 4, ratingSaved: true }).ui;
    expect(saved.getByText('Note enregistrée')).toBeInTheDocument();
    expect(saved.getByRole('button', { name: 'Enregistrer ma note' })).toBeDisabled();
  });

  it('shows the winner without stars to a visitor', () => {
    const { ui } = show(nightCard({ ...finished, iJoined: false }));

    expect(ui.getByText('Dune')).toBeInTheDocument();
    expect(ui.queryByRole('group', { name: 'Votre note' })).toBeNull();
  });
});

describe('the card of search results', () => {
  it('offers to propose each result in the night', () => {
    const heat = searchResult();
    const { ui, actions } = show(
      searchCard({
        items: [heat, searchResult({ tmdbId: 1, title: 'The Town', alreadyProposed: true })],
      }),
      {
        query: 'casse',
      }
    );

    expect(ui.getByRole('heading', { level: 2, name: '«\u00a0casse\u00a0»' })).toBeInTheDocument();
    expect(ui.getByText('À proposer dans Soirée chez Léa')).toBeInTheDocument();
    expect(ui.getAllByRole('img', { name: 'Canal+' })[0]).toHaveAttribute(
      'src',
      'https://image.tmdb.org/t/p/w92/canal.png'
    );
    ui.getByRole('button', { name: 'Proposer Heat' }).click();
    expect(actions.propose).toHaveBeenCalledWith(heat);
    expect(ui.getByRole('button', { name: 'Proposé' })).toBeDisabled();
  });

  it('asks to join the night before proposing', () => {
    const { ui } = show(
      searchCard({
        proposeIn: { slug: 's', title: 'Soirée chez Léa', iJoined: false, url: 'https://x' },
      })
    );

    expect(ui.getByText('Rejoignez Soirée chez Léa pour proposer un film')).toBeInTheDocument();
    expect(ui.queryByRole('button', { name: /Proposer/ })).toBeNull();
  });

  it('counts the results of a search outside any night', () => {
    const { ui } = show(searchCard({ proposeIn: null, items: [searchResult({ platforms: [] })] }));

    expect(ui.getAllByText('1 résultat')).toHaveLength(2);
    expect(ui.queryByRole('button', { name: 'Ouvrir' })).toBeNull();
    expect(ui.queryByRole('button', { name: /Proposer/ })).toBeNull();
  });

  it('says when nothing was found', () => {
    const { ui } = show(searchCard({ items: [] }));

    expect(ui.getByText('Aucun film trouvé')).toBeInTheDocument();
  });
});
