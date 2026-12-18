import { mongosh } from '../mongo-replica-set.mjs';
import { eventMovies, joinEvent, json, listOf, proposeMovie, searchMovie } from './session.mjs';

const CONTAINER = process.env.DEMO_MONGO_CONTAINER ?? 'mp-mongo';
const DATABASE = process.env.DEMO_MONGO_DATABASE ?? 'moviepicker_dev';
const HOST_NAME = 'Adrien';

const PAST_NIGHTS = [
  {
    title: 'Soirée frissons',
    daysAgo: 3,
    host: 'Inès',
    films: [
      ['Inès', 'Get Out'],
      ['Malik', 'Alien, le huitième passager'],
      ['Tom', 'Scream'],
    ],
    absent: ['Bob'],
    ratings: [8, 9, 7, 9, 8, 10, 7, 8, 9],
  },
  {
    title: 'Dimanche Ghibli',
    daysAgo: 10,
    host: 'Carla',
    films: [
      ['Carla', 'Le Voyage de Chihiro'],
      ['Sarah', 'Mon voisin Totoro'],
      ['Hugo', 'Princesse Mononoké'],
    ],
    absent: ['Malik', 'Tom'],
    ratings: [10, 9, 9, 10, 8, 9, 10],
  },
  {
    title: 'Nuit de l’action',
    daysAgo: 17,
    host: 'Malik',
    films: [
      ['Malik', 'Mad Max: Fury Road'],
      ['Hugo', 'Gladiator'],
      ['Tom', 'John Wick'],
    ],
    absent: ['Carla', 'Sarah'],
    ratings: [9, 8, 7, 9, 8, 6, 8],
  },
  {
    title: 'Classiques français',
    daysAgo: 24,
    host: HOST_NAME,
    films: [
      [HOST_NAME, 'La Haine'],
      ['Sarah', 'Le Dîner de cons'],
      ['Bob', 'Les Tontons flingueurs'],
    ],
    absent: ['Inès'],
    ratings: [9, 8, 9, 7, 8, 9, 8, 7],
  },
  {
    title: 'Soirée Pixar',
    daysAgo: 31,
    host: 'Alice',
    films: [
      ['Inès', 'Vice-versa'],
      ['Alice', 'Wall-E'],
      ['Carla', 'Là-haut'],
    ],
    absent: ['Malik', 'Hugo'],
    ratings: [8, 9, 9, 8, 10, 7, 8],
  },
  {
    title: 'L’anniversaire de Sarah',
    daysAgo: 38,
    host: 'Sarah',
    films: [
      ['Sarah', 'Mamma Mia !'],
      ['Inès', 'Grease'],
      ['Alice', 'Moulin Rouge'],
    ],
    absent: [],
    ratings: [7, 8, 9, 6, 8, 9, 7, 8, 8],
  },
];

const SHARED_WISHES = {
  Alice: ['Past Lives', 'Aftersun', 'Oppenheimer'],
  Bob: ['Oppenheimer', 'Whiplash', 'Le Garçon et le Héron'],
  Carla: ['Perfect Days', 'Past Lives', 'Coco'],
  Hugo: ['Whiplash', 'Oppenheimer', 'Anatomie d’une chute'],
  Inès: ['Coco', 'Aftersun', 'Past Lives'],
  Malik: ['Anatomie d’une chute', 'Whiplash'],
  Sarah: ['Perfect Days', 'Coco', 'Aftersun'],
  Tom: ['Oppenheimer', 'Anatomie d’une chute'],
};

function run(script) {
  const result = mongosh(
    CONTAINER,
    `db = db.getSiblingDB(${JSON.stringify(DATABASE)});\n${script}`
  );
  if (!result.ok) throw new Error(`mongosh failed: ${result.output}`);
  return result.output;
}

function parisNight(daysAgo) {
  const day = new Date(Date.now() - daysAgo * 86400e3);
  const date = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(day);
  const start = new Date(`${date}T20:00:00Z`);
  return { date, start };
}

function tomorrow() {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(
    new Date(Date.now() + 86400e3)
  );
}

async function addWishes(person, titles) {
  const current = listOf(await json(person.context.get('/api/v1/watchlist'), 'watchlist'));
  const known = new Set(current.map((item) => item.tmdbId));
  for (const query of titles) {
    const movie = await searchMovie(person.context, query);
    if (!movie || known.has(movie.id)) continue;
    await person.context.post('/api/v1/watchlist', {
      data: {
        tmdbId: movie.id,
        mediaType: movie.mediaType,
        title: movie.title,
        year: movie.year,
        posterPath: movie.posterPath,
        voteAverage: movie.voteAverage,
        runtimeMinutes: movie.runtimeMinutes,
        genreIds: movie.genreIds,
      },
    });
  }
}

async function seedNight(night, people, groupId) {
  const host = people[night.host];
  const created = await json(
    host.context.post('/api/v1/events', {
      data: { title: night.title, date: tomorrow(), time: '21:00', groupId },
    }),
    `create ${night.title}`
  );
  const slug = created.slug;
  const participants = { [night.host]: created.creatorParticipant._id };
  for (const [name, person] of Object.entries(people)) {
    if (name === night.host || night.absent.includes(name)) continue;
    participants[name] = await joinEvent(person.context, slug, person.displayName);
  }
  const proposed = [];
  for (const [name, query] of night.films) {
    const movie = await searchMovie(people[name].context, query);
    if (!movie) throw new Error(`no TMDB match for ${query}`);
    await proposeMovie(people[name].context, slug, participants[name], movie);
    proposed.push(movie.id);
  }
  const movies = await eventMovies(host.context, slug, participants[night.host]);
  const winner = movies.find((movie) => movie.tmdbId === proposed[0]);
  if (!winner) throw new Error(`winner of ${night.title} not found`);
  const { date, start } = parisNight(night.daysAgo);
  const picked = new Date(start.getTime() + 30 * 60e3);
  const closed = new Date(start.getTime() + 3 * 3600e3);
  const ratings = Object.values(participants)
    .slice(0, night.ratings.length)
    .map((participantId, index) => ({ participantId, value: night.ratings[index] }));
  run(`
    const event = db.events.findOne({ slug: ${JSON.stringify(slug)} });
    const at = (value) => new Date(value);
    db.events.updateOne({ _id: event._id }, {
      $set: {
        date: ${JSON.stringify(date)},
        time: '21:00',
        startAtUtc: at(${JSON.stringify(start.toISOString())}),
        closedAt: at(${JSON.stringify(closed.toISOString())}),
        winners: [{ movieId: ObjectId(${JSON.stringify(winner._id)}), pickMethod: 'wheel', pickedAt: at(${JSON.stringify(picked.toISOString())}) }],
        updatedAt: new Date(),
      },
      $inc: { version: 1, writeSeq: 1 },
    });
    db.movie_ratings.insertMany(${JSON.stringify(ratings)}.map((rating) => ({
      movieId: ObjectId(${JSON.stringify(winner._id)}),
      eventId: event._id,
      participantId: ObjectId(rating.participantId),
      value: rating.value,
      createdAt: at(${JSON.stringify(closed.toISOString())}),
      updatedAt: at(${JSON.stringify(closed.toISOString())}),
    })));
  `);
}

export async function fillGroupHistory({ host, friends, group }) {
  const people = { [HOST_NAME]: { context: host, displayName: HOST_NAME } };
  for (const friend of friends) {
    people[friend.profile.displayName] = {
      context: friend.context,
      displayName: friend.profile.displayName,
    };
  }
  for (const [name, titles] of Object.entries(SHARED_WISHES)) {
    if (people[name]) await addWishes(people[name], titles);
  }
  const titles = JSON.stringify(PAST_NIGHTS.map((night) => night.title));
  const existing = Number(run(`print(db.events.countDocuments({ title: { $in: ${titles} } }))`));
  if (existing > 0) return;
  for (const night of PAST_NIGHTS) await seedNight(night, people, group.id);
}
