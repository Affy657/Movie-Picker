import { chromium, devices } from '@playwright/test';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createDirector, installCursor, pause, startTake } from './recorder.mjs';
import {
  API_ORIGIN,
  FRIENDS,
  HOST,
  WEB_ORIGIN,
  browserArgs,
  eventMovies,
  joinEvent,
  json,
  listOf,
  login,
  polyfillInsecureOrigin,
  present,
  tomorrow,
  proposeMovie,
  react,
  searchMovie,
  vote,
} from './session.mjs';

const TAKES = path.resolve(process.env.DEMO_TAKES ?? 'artifacts/demo/takes');
const WEB_PORT = Number(process.env.DEMO_WEB_PORT ?? 5173);
const API_PORT = Number(process.env.DEMO_API_PORT ?? 4000);
const DESKTOP = { width: 1280, height: 800 };
const LIVE_PROPOSAL = 'Interstellar';
const FRIEND_PROPOSALS = [
  'Dune : Deuxième partie',
  'Everything Everywhere All at Once',
  'La La Land',
  'Spider-Man : Across the Spider-Verse',
  'Mad Max : Fury Road',
];
const WATCHLIST = [
  'Oppenheimer',
  'Past Lives',
  'Anatomie d’une chute',
  'Perfect Days',
  'Aftersun',
  'Le Garçon et le Héron',
];
const FAVORITES = [
  'Le Voyage de Chihiro',
  'Retour vers le futur',
  'Le Seigneur des anneaux : La Communauté de l’anneau',
  'Amélie Poulain',
];

const only = process.argv.slice(2);
const wanted = (name) => only.length === 0 || only.includes(name);

async function signIn(page, user) {
  await page.goto(`${WEB_ORIGIN}/`, { waitUntil: 'domcontentloaded' });
  await page.evaluate(
    async ([origin, email, password]) =>
      fetch(`${origin}/api/v1/auth/login`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password }),
      }),
    [API_ORIGIN, user.email, user.password]
  );
}

async function newContext(browser, options) {
  const context = await browser.newContext({ colorScheme: 'dark', locale: 'fr-FR', ...options });
  await installCursor(context);
  await context.addInitScript(polyfillInsecureOrigin);
  await context.addInitScript(() => {
    localStorage.setItem(
      'moviepicker-consent',
      JSON.stringify({ decided: true, analytics: false })
    );
    localStorage.setItem('mp.session-hint', '1');
    localStorage.setItem('mp.install-prompt-dismissed', '1');
  });
  return context;
}

async function refreshLibrary(host) {
  const watchlist = listOf(await json(host.get('/api/v1/watchlist'), 'watchlist'));
  for (const item of watchlist) await host.delete(`/api/v1/watchlist/${item.tmdbId}`);
  for (const query of WATCHLIST) {
    const movie = await searchMovie(host, query);
    if (!movie) continue;
    await host.post('/api/v1/watchlist', {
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

async function prepareCast() {
  const host = await login(HOST);
  await present(host, HOST);
  const friends = [];
  for (const friend of FRIENDS) {
    const context = await login(friend);
    await present(context, friend);
    friends.push({ ...friend, context });
  }
  await refreshLibrary(host);
  const watched = new Set(
    listOf(await json(host.get('/api/v1/users/me/watched-movies'), 'watched')).map(
      (item) => item.tmdbId
    )
  );
  const proposals = [];
  for (const query of FRIEND_PROPOSALS) {
    const movie = await searchMovie(host, query);
    if (movie && !watched.has(movie.id)) proposals.push(movie);
  }
  return { host, friends, proposals };
}

async function take(page, name, scene) {
  const directory = path.join(TAKES, name);
  rmSync(directory, { recursive: true, force: true });
  const viewport = page.viewportSize();
  const recording = await startTake(page, directory, {
    maxWidth: viewport.width,
    maxHeight: viewport.height,
  });
  await scene(recording);
  const result = await recording.stop();
  console.log(`take ${name}: ${result.duration.toFixed(1)} s, ${result.count} frames`);
}

async function settle(page) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  await pause(400);
}

async function liveNight(browser, cast) {
  const context = await newContext(browser, { viewport: DESKTOP });
  const page = await context.newPage();
  const director = createDirector(page);
  await signIn(page, HOST);
  await page.goto(`${WEB_ORIGIN}/`, { waitUntil: 'networkidle' });
  await settle(page);
  await page.mouse.move(640, 420);

  await take(page, 'create', async () => {
    await pause(500);
    await director.click(page.getByRole('button', { name: /nouvelle soirée/i }).first(), 650);
    await page.getByRole('dialog').waitFor();
    await pause(700);
    const name = page.getByRole('dialog').getByLabel(/nom/i);
    await director.click(name, 450);
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.type('Soirée du vendredi', { delay: 45 });
    await pause(250);
    await director.click(page.getByRole('button', { name: /créer la soirée/i }), 500);
    const open = page.getByRole('button', { name: /ouvrir la soirée/i });
    await open.waitFor();
    await pause(1100);
    await director.click(open, 450);
    await page.waitForURL(/\/e\//);
    await settle(page);
    await pause(600);
  });

  const slug = page.url().split('/e/')[1].split(/[?#/]/)[0];
  writeFileSync(path.join(TAKES, 'night.json'), JSON.stringify({ slug }));
  await json(
    cast.host.patch(`/api/v1/events/${slug}/config`, { data: { date: tomorrow(), time: '20:30' } }),
    'schedule night'
  );
  await page.reload({ waitUntil: 'networkidle' });
  await settle(page);
  await page.mouse.move(700, 500);
  const voters = [];
  await take(page, 'join', async () => {
    await pause(600);
    for (const friend of cast.friends) {
      const participantId = await joinEvent(friend.context, slug, friend.profile.displayName);
      voters.push({ context: friend.context, participantId });
      await pause(900);
    }
    await pause(900);
  });

  await take(page, 'propose', async () => {
    await director.click(page.getByRole('button', { name: 'Affichage grille' }), 500);
    await pause(300);
    await director.click(page.getByRole('button', { name: 'Proposer un film' }).first(), 550);
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    await director.type(dialog.getByRole('searchbox').first(), LIVE_PROPOSAL, 70);
    const propose = dialog.getByRole('button', { name: /^proposer/i }).first();
    await propose.waitFor();
    await pause(500);
    await director.click(propose, 500);
    await pause(500);
    await director.click(dialog.getByRole('button', { name: /fermer/i }).last(), 450);
    await pause(300);
    for (const [index, movie] of cast.proposals.slice(0, 4).entries()) {
      const proposer = voters[index % voters.length];
      await proposeMovie(proposer.context, slug, proposer.participantId, movie);
      await pause(650);
    }
    await pause(900);
  });

  await take(page, 'vote', async () => {
    const movies = await eventMovies(voters[0].context, slug, voters[0].participantId);
    const cards = page.getByRole('button', { name: /^voter pour/i }).filter({ visible: true });
    await director.click(cards.nth(0), 600);
    await pause(250);
    await director.click(cards.nth(1), 450);
    await page.evaluate(() => window.scrollTo({ top: 0 }));
    for (const [index, voter] of voters.entries()) {
      for (const [position, movie] of movies.entries()) {
        if ((position + index) % 3 === 0) continue;
        await vote(voter.context, slug, movie._id, voter.participantId, 1);
      }
      await react(
        voter.context,
        slug,
        movies[index % movies.length]._id,
        voter.participantId,
        ['fire', 'love', 'laugh'][index]
      );
      await pause(450);
    }
    await pause(1200);
  });

  await take(page, 'wheel', async () => {
    await page.mouse.wheel(0, -2000);
    await pause(300);
    await director.click(page.getByRole('button', { name: /lancer la roue/i }), 650);
    await page.getByText(/film sélectionné/i).waitFor({ timeout: 25000 });
    await pause(2200);
  });

  await context.close();
  return { slug };
}

async function montage(browser) {
  const context = await newContext(browser, { viewport: DESKTOP });
  const page = await context.newPage();
  const director = createDirector(page);
  await signIn(page, HOST);
  const group = listOf(await json((await login(HOST)).get('/api/v1/groups'), 'groups'))[0];

  const visit = async (url) => {
    await page.goto(`${WEB_ORIGIN}${url}`, { waitUntil: 'networkidle' });
    await settle(page);
    await page.mouse.move(900, 500);
  };

  if (wanted('film')) {
    await visit('/film/693134');
    await take(page, 'film', async () => {
      await pause(700);
      await director.hover(page.getByRole('button', { name: /proposer dans une soirée/i }), 600);
      await pause(400);
      await director.scrollBy(420, 900);
      await pause(500);
    });
  }

  if (wanted('group') && group) {
    await visit(`/groupes/${group.id}`);
    await take(page, 'group', async () => {
      await pause(500);
      await director.scrollBy(260, 700);
      await director.click(page.getByRole('button', { name: /tout le classement/i }), 600);
      await pause(1800);
    });
  }

  if (wanted('bilan') && group) {
    await visit(`/groupes/${group.id}/bilan/2026`);
    await take(page, 'bilan', async () => {
      await pause(700);
      for (let card = 0; card < 4; card += 1) {
        await director.click(page.getByRole('button', { name: /suivant/i }).first(), 350);
        await pause(800);
      }
    });
  }

  if (wanted('avatars')) {
    await visit('/settings/profil');
    await take(page, 'avatars', async () => {
      await director.click(page.getByRole('button', { name: /changer l.avatar/i }), 600);
      await pause(900);
      const portraits = page.getByRole('dialog').getByRole('radio');
      await director.hover(portraits.nth(9), 500);
      await director.hover(portraits.nth(14), 400);
      await director.click(portraits.nth(6), 400);
      await pause(900);
    });
  }

  if (wanted('profile')) {
    await visit('/u/utilisateur_dev');
    await take(page, 'profile', async () => {
      await pause(600);
      await director.scrollBy(380, 900);
      await pause(600);
    });
  }

  if (wanted('popcorn')) {
    await visit('/');
    await take(page, 'popcorn', async () => {
      await director.click(page.getByRole('button', { name: /mini-jeu pop-corn/i }), 700);
      await pause(1200);
      for (let jump = 0; jump < 8; jump += 1) {
        await page.keyboard.press('Space');
        await pause(520);
      }
    });
  }

  await context.close();
}

async function publicPages(browser) {
  const context = await newContext(browser, { viewport: DESKTOP });
  const page = await context.newPage();
  const director = createDirector(page);
  await page.goto('https://www.movie-picker.fr/films/top-500-letterboxd', {
    waitUntil: 'networkidle',
  });
  await settle(page);
  await page.mouse.move(900, 500);
  await take(page, 'top500', async () => {
    await pause(600);
    await director.scrollBy(500, 1300);
    await pause(400);
  });
  await context.close();
}

async function phone(browser, slug) {
  const context = await newContext(browser, {
    ...devices['iPhone 13'],
    colorScheme: 'dark',
    locale: 'fr-FR',
  });
  const page = await context.newPage();
  const director = createDirector(page);
  await signIn(page, HOST);
  const shoot = async (name, url, scene) => {
    await page.goto(`${WEB_ORIGIN}${url}`, { waitUntil: 'networkidle' });
    await settle(page);
    await take(page, name, scene);
  };
  await shoot('phone', `/e/${slug}`, async () => {
    await pause(500);
    await director.scrollBy(500, 1400);
    await pause(300);
    await director.scrollBy(-500, 700);
    await pause(600);
  });
  await shoot('phone-home', '/', async () => {
    await pause(500);
    await director.scrollBy(700, 1800);
    await pause(500);
  });
  await shoot('phone-bilan', '/bilan/2026', async () => {
    await pause(900);
    for (let card = 0; card < 3; card += 1) {
      await page.mouse.click(330, 400);
      await pause(900);
    }
  });
  await context.close();
}

const browser = await chromium.launch({ args: browserArgs(WEB_PORT, API_PORT) });
const cast = await prepareCast();
let night;
if (wanted('night')) night = await liveNight(browser, cast);
if (['film', 'group', 'bilan', 'avatars', 'profile', 'popcorn'].some(wanted))
  await montage(browser);
if (wanted('top500')) await publicPages(browser);
if (wanted('phone')) {
  const saved = path.join(TAKES, 'night.json');
  const slug =
    night?.slug ?? (existsSync(saved) ? JSON.parse(readFileSync(saved, 'utf8')).slug : null);
  if (!slug) throw new Error('record the night before the phone takes');
  await phone(browser, slug);
}
await browser.close();
