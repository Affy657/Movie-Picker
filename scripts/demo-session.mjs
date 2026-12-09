import { request } from '@playwright/test';

const API = process.env.CAPTURE_API_URL ?? 'http://localhost:4000';

export const HOST = { email: 'david@test.local', password: 'DavidTest123!' };
export const GUESTS = [
  { email: 'alice@test.local', password: 'AliceTest123!', pseudo: 'Alice' },
  { email: 'bob@test.local', password: 'BobTest12345!', pseudo: 'Bob' },
  { email: 'carla@test.local', password: 'CarlaTest123!', pseudo: 'Carla' },
];
export const PICKS = [
  'Dune',
  'Interstellar',
  'Parasite',
  'Blade Runner 2049',
  'Whiplash',
  'Le Voyage de Chihiro',
];

export function eventDate() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return date.toISOString().slice(0, 10);
}

export async function login(user) {
  const context = await request.newContext({ baseURL: API });
  const res = await context.post('/api/v1/auth/login', {
    data: { email: user.email, password: user.password },
  });
  if (!res.ok()) throw new Error(`login ${user.email}: ${res.status()}`);
  return context;
}

export async function json(promise, label) {
  const res = await promise;
  if (!res.ok()) throw new Error(`${label}: ${res.status()} ${await res.text()}`);
  return res.status() === 204 ? null : res.json();
}

export function listOf(payload) {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== 'object') return [];
  const found = Object.values(payload).find((value) => Array.isArray(value));
  return found ?? [];
}

export async function presentHost(host) {
  await json(
    host.patch('/api/v1/auth/me', {
      data: {
        displayName: 'Adrien',
        handle: 'adrien',
        bio: 'Soirées ciné entre amis, un vendredi sur deux.',
        uiTheme: 'light',
        accentColor: 'default',
        isProfilePublic: true,
        isWatchlistPublic: true,
      },
    }),
    'patch profile'
  );
}
