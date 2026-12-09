import { chromium } from '@playwright/test';
import { mkdirSync, renameSync } from 'node:fs';
import path from 'node:path';
import {
  GUESTS,
  HOST,
  PICKS,
  eventDate,
  json,
  listOf,
  login,
  presentHost,
} from './demo-session.mjs';

const WEB = process.env.CAPTURE_WEB_URL ?? 'http://localhost:5173';
const OUT = path.resolve(process.env.CAPTURE_OUT ?? 'artifacts/demo');
const VIEWPORT = { width: 1280, height: 800 };
const BEAT_MS = 1400;

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function createEvent(host) {
  const created = await json(
    host.post('/api/v1/events', {
      data: { title: 'Soirée du vendredi', date: eventDate(), time: '20:30' },
    }),
    'create event'
  );
  await json(
    host.patch(`/api/v1/events/${created.slug}/config`, { data: { wheelMode: 'weightedByVotes' } }),
    'weighted wheel'
  );
  return { slug: created.slug, hostParticipant: created.creatorParticipant._id };
}

async function joinGuests(slug) {
  const guests = [];
  for (const guest of GUESTS) {
    const context = await login(guest);
    const joined = await json(
      context.post(`/api/v1/events/${slug}/join`, { data: { pseudo: guest.pseudo } }),
      `join ${guest.pseudo}`
    );
    guests.push({ context, participantId: joined.participant?._id ?? joined._id });
    await pause(BEAT_MS);
  }
  return guests;
}

async function proposeMovies(slug, voters) {
  for (const [position, query] of PICKS.entries()) {
    const proposer = voters[position % voters.length];
    const found = await json(
      proposer.context.get(`/api/v1/movies/search?q=${encodeURIComponent(query)}`),
      `search ${query}`
    );
    const movie = listOf(found)[0];
    if (!movie) continue;
    await json(
      proposer.context.post(`/api/v1/events/${slug}/movies`, {
        data: {
          tmdbId: movie.id,
          mediaType: movie.mediaType,
          title: movie.title,
          year: movie.year,
          posterPath: movie.posterPath,
          participantId: proposer.participantId,
        },
      }),
      `add ${query}`
    );
    await pause(BEAT_MS);
  }
}

async function voteForMovies(slug, voters) {
  const movies = listOf(
    await json(
      voters[0].context.get(
        `/api/v1/events/${slug}/movies?participantId=${voters[0].participantId}`
      ),
      'list movies'
    )
  );
  for (const [index, voter] of voters.entries()) {
    for (const [position, movie] of movies.entries()) {
      if ((position + index) % 7 === 3) continue;
      const value = (position + index) % 5 === 0 ? -1 : 1;
      await json(
        voter.context.post(`/api/v1/events/${slug}/movies/${movie._id}/vote`, {
          data: { participantId: voter.participantId, value },
        }),
        `vote ${movie.title}`
      );
    }
    await pause(BEAT_MS / 2);
  }
}

async function dismissOverlays(page) {
  for (const label of [/c.est not/i, /tout refuser/i]) {
    const button = page.getByRole('button', { name: label });
    if (await button.isVisible().catch(() => false)) {
      await button.click().catch(() => {});
    }
  }
}

const host = await login(HOST);
await presentHost(host);
const { slug, hostParticipant } = await createEvent(host);
console.log('event', slug);

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: VIEWPORT,
  colorScheme: 'light',
  locale: 'fr-FR',
  storageState: await host.storageState(),
  recordVideo: { dir: OUT, size: VIEWPORT },
});
await context.addInitScript(() => {
  localStorage.setItem('moviepicker-consent', JSON.stringify({ decided: true, analytics: false }));
  localStorage.setItem('moviepicker-theme', 'light');
  localStorage.setItem('moviepicker-locale', 'fr');
  localStorage.setItem('mp.session-hint', '1');
});

const page = await context.newPage();
await page.goto(`${WEB}/e/${slug}`, { waitUntil: 'networkidle' });
await dismissOverlays(page);
await pause(BEAT_MS * 2);

const guests = await joinGuests(slug);
const voters = [{ context: host, participantId: hostParticipant }, ...guests];
await proposeMovies(slug, voters);
await voteForMovies(slug, voters);
await pause(BEAT_MS * 2);

await page.getByRole('button', { name: /lancer la roue/i }).click();
await page.getByText(/film sélectionné/i).waitFor({ timeout: 20000 });
await pause(BEAT_MS * 2);

const video = page.video();
await context.close();
await browser.close();
const recorded = await video.path();
const target = path.join(OUT, 'demo.webm');
renameSync(recorded, target);
console.log('saved', target);
