import { request } from '@playwright/test';

export const API = process.env.DEMO_API_URL ?? 'http://localhost:4000';
export const WEB_ORIGIN = 'http://www.movie-picker.fr';
export const API_ORIGIN = 'http://api.movie-picker.fr';

export const HOST = {
  email: 'dev@test.local',
  password: 'DevTest123!',
  profile: { displayName: 'Adrien', avatarId: 'aviator', uiTheme: 'dark', accentColor: 'default' },
  frame: 'flame',
};

export const FRIENDS = [
  {
    email: 'alice@test.local',
    password: 'AliceTest123!',
    profile: { displayName: 'Alice', avatarId: 'witch' },
  },
  {
    email: 'bob@test.local',
    password: 'BobTest12345!',
    profile: { displayName: 'Bob', avatarId: 'detective' },
  },
  {
    email: 'carla@test.local',
    password: 'CarlaTest123!',
    profile: { displayName: 'Carla', avatarId: 'astronaut' },
  },
  {
    email: 'hugo@test.local',
    password: 'HugoTest1234!',
    profile: { displayName: 'Hugo', avatarId: 'pirate' },
  },
  {
    email: 'ines@test.local',
    password: 'InesTest1234!',
    profile: { displayName: 'Inès', avatarId: 'elf' },
  },
  {
    email: 'malik@test.local',
    password: 'MalikTest1234!',
    profile: { displayName: 'Malik', avatarId: 'gladiator' },
  },
  {
    email: 'sarah@test.local',
    password: 'SarahTest1234!',
    profile: { displayName: 'Sarah', avatarId: 'femme-fatale' },
  },
  {
    email: 'tom@test.local',
    password: 'TomTest12345!',
    profile: { displayName: 'Tom', avatarId: 'sheriff' },
  },
];

export const GUEST_NAME = 'Léa';

export function browserArgs(webPort, apiPort) {
  return [
    `--host-resolver-rules=MAP www.movie-picker.fr:80 127.0.0.1:${webPort}, MAP api.movie-picker.fr:80 127.0.0.1:${apiPort}`,
    `--unsafely-treat-insecure-origin-as-secure=${WEB_ORIGIN},${API_ORIGIN}`,
  ];
}

export async function json(promise, label) {
  const response = await promise;
  if (!response.ok()) throw new Error(`${label}: ${response.status()} ${await response.text()}`);
  return response.status() === 204 ? null : response.json();
}

export function listOf(payload) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== 'object') return [];
  return Object.values(payload).find((value) => Array.isArray(value)) ?? [];
}

export async function login(user) {
  const context = await request.newContext({ baseURL: API });
  const credentials = { email: user.email, password: user.password };
  const signedIn = await context.post('/api/v1/auth/login', { data: credentials });
  if (signedIn.ok()) return context;
  await json(
    context.post('/api/v1/auth/register', {
      data: { ...credentials, displayName: user.profile.displayName },
    }),
    `register ${user.email}`
  );
  await json(context.post('/api/v1/auth/login', { data: credentials }), `login ${user.email}`);
  return context;
}

export async function present(context, user) {
  await json(context.patch('/api/v1/auth/me', { data: user.profile }), `profile ${user.email}`);
  if (user.frame) {
    await context.put('/api/v1/users/me/avatar-frame', { data: { frame: user.frame } });
  }
}

export async function searchMovie(context, query) {
  const found = await json(
    context.get(`/api/v1/movies/search?q=${encodeURIComponent(query)}`),
    `search ${query}`
  );
  return listOf(found)[0] ?? null;
}

export async function joinEvent(context, slug, pseudo) {
  const joined = await json(
    context.post(`/api/v1/events/${slug}/join`, { data: { pseudo } }),
    `join ${pseudo}`
  );
  return joined.participant?._id ?? joined._id;
}

export async function proposeMovie(context, slug, participantId, movie) {
  return json(
    context.post(`/api/v1/events/${slug}/movies`, {
      data: {
        tmdbId: movie.id,
        mediaType: movie.mediaType,
        title: movie.title,
        year: movie.year,
        posterPath: movie.posterPath,
        genreIds: movie.genreIds,
        participantId,
      },
    }),
    `add ${movie.title}`
  );
}

export async function eventMovies(context, slug, participantId) {
  return listOf(
    await json(
      context.get(`/api/v1/events/${slug}/movies?participantId=${participantId}`),
      'list movies'
    )
  );
}

export async function vote(context, slug, movieId, participantId, value = 1) {
  await json(
    context.post(`/api/v1/events/${slug}/movies/${movieId}/vote`, {
      data: { participantId, value },
    }),
    'vote'
  );
}

export async function react(context, slug, movieId, participantId, reaction) {
  await context.post(`/api/v1/events/${slug}/movies/${movieId}/reactions`, {
    data: { participantId, reaction },
  });
}

export function polyfillInsecureOrigin() {
  if (typeof crypto.randomUUID === 'function') return;
  crypto.randomUUID = () => {
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  };
}
