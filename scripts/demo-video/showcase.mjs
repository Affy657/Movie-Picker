import { mongosh } from '../mongo-replica-set.mjs';
import { json, searchMovie } from './session.mjs';

const CONTAINER = process.env.DEMO_MONGO_CONTAINER ?? 'mp-mongo';
const DATABASE = process.env.DEMO_MONGO_DATABASE ?? 'moviepicker_dev';
const FAVORITES = ['Le Voyage de Chihiro', 'Heat', 'La Haine'];
const BANNER = 'Le Voyage de Chihiro';
const POLL_TITLE = 'Ciné de janvier';
const POLL_ANSWERS = {
  Alice: ['available', 'available', 'maybe'],
  Bob: ['unavailable', 'available', 'available'],
  Carla: ['available', 'maybe', 'available'],
  Hugo: ['available', 'available', 'unavailable'],
  Inès: ['maybe', 'available', 'available'],
  Malik: ['available', 'available', 'available'],
  Sarah: ['unavailable', 'available', 'maybe'],
};
const ARRIVAL_CANDIDATES = [
  'Past Lives',
  'Perfect Days',
  'Aftersun',
  'Anatomie d’une chute',
  'Whiplash',
  'Coco',
];
const ARRIVAL_HOURS_AGO = [0.05, 26];

function run(script) {
  const result = mongosh(
    CONTAINER,
    `db = db.getSiblingDB(${JSON.stringify(DATABASE)});\n${script}`
  );
  if (!result.ok) throw new Error(`mongosh failed: ${result.output}`);
  return result.output;
}

function parisDay(daysAhead) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Paris' }).format(
    new Date(Date.now() + daysAhead * 86400e3)
  );
}

async function details(context, tmdbId) {
  return json(context.get(`/api/v1/movies/tmdb/${tmdbId}/details`), `details ${tmdbId}`);
}

async function addFavorites(host) {
  for (const query of FAVORITES) {
    const movie = await searchMovie(host, query);
    if (!movie) continue;
    await host.post('/api/v1/users/me/favorites', {
      data: {
        tmdbId: movie.id,
        mediaType: movie.mediaType,
        title: movie.title,
        year: movie.year,
        posterPath: movie.posterPath,
      },
    });
  }
}

async function setBanner(host) {
  const movie = await searchMovie(host, BANNER);
  if (!movie) return;
  const { backdropPath } = await details(host, movie.id);
  const imagePath = backdropPath?.match(/\/[A-Za-z0-9_-]+\.(jpg|jpeg|png|webp)$/)?.[0];
  if (!imagePath) return;
  await json(
    host.put('/api/v1/users/me/banner', { data: { source: 'film', tmdbId: movie.id, imagePath } }),
    'banner'
  );
}

async function openPoll(host, friends, group) {
  const route = `/api/v1/groups/${group.id}/availability-poll`;
  const opened = await host.post(route, {
    data: {
      title: POLL_TITLE,
      slots: [9, 10, 16].map((days) => ({ date: parisDay(days), time: '21:00' })),
    },
  });
  if (!opened.ok()) return;
  const poll = await opened.json();
  const pollId = poll.id ?? poll.poll?.id;
  const slots = poll.slots ?? poll.poll?.slots ?? [];
  for (const friend of friends) {
    const answers = POLL_ANSWERS[friend.profile.displayName];
    if (!answers) continue;
    for (const [index, choice] of answers.entries()) {
      if (!slots[index]) continue;
      await friend.context.put(`${route}/${pollId}/answers/${slots[index].id}`, {
        data: { choice },
      });
    }
  }
}

const NIGHT_NAMES = [
  'Soirée chez Bob',
  'Ciné du mardi',
  'Séance rattrapage',
  'Soirée canapé',
  'Ciné-club de Carla',
  'Nuit des cultes',
  'Soirée plaid',
  'Ciné entre collègues',
  'Soirée popcorn',
  'Ciné du dimanche soir',
  'Soirée d’Alice',
  'Marathon du samedi',
];

async function userIdOf(host) {
  const { userId } = await json(host.get('/api/v1/auth/me'), 'me');
  return userId;
}

function renameSeedNights() {
  run(`
    const names = ${JSON.stringify(NIGHT_NAMES)};
    db.events.find({ title: /seed/i }).sort({ _id: 1 }).toArray().forEach((event, index) => {
      const suffix = index < names.length ? '' : ' ' + (Math.floor(index / names.length) + 1);
      db.events.updateOne({ _id: event._id }, { $set: { title: names[index % names.length] + suffix } });
    });
  `);
}

async function clearNotifications(host) {
  const userId = await userIdOf(host);
  run(`db.user_notifications.deleteMany({ userId: ${JSON.stringify(userId)} });`);
}

export async function announceArrivals(host) {
  const userId = await userIdOf(host);
  const arrivals = [];
  for (const query of ARRIVAL_CANDIDATES) {
    if (arrivals.length === ARRIVAL_HOURS_AGO.length) break;
    const movie = await searchMovie(host, query);
    const subscription = movie?.watchProviders?.find((offer) => offer.type === 'flatrate');
    if (!subscription) continue;
    const hoursAgo = ARRIVAL_HOURS_AGO[arrivals.length];
    arrivals.push({
      userId,
      type: 21,
      tmdbId: movie.id,
      mediaType: movie.mediaType,
      movieTitle: movie.title,
      providers: [{ name: subscription.name, logoPath: subscription.logoPath }],
      isRead: false,
      isWithheld: false,
      createdAt: new Date(Date.now() - hoursAgo * 3600e3).toISOString(),
    });
  }
  if (arrivals.length === 0) return;
  run(`
    db.user_notifications.deleteMany({ userId: ${JSON.stringify(userId)}, type: 21 });
    db.user_notifications.insertMany(${JSON.stringify(arrivals)}.map((item) => ({ ...item, createdAt: new Date(item.createdAt) })));
  `);
}

export async function prepareShowcase({ host, friends, group }) {
  await addFavorites(host);
  await setBanner(host);
  if (group) await openPoll(host, friends, group);
  renameSeedNights();
  await clearNotifications(host);
}
