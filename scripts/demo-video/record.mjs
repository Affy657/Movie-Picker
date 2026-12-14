import { chromium, devices } from '@playwright/test';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { createDirector, installCursor, pause, startTake } from './recorder.mjs';
import {
  API_ORIGIN,
  FRIENDS,
  GUEST_NAME,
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
  proposeMovie,
  react,
  searchMovie,
  vote,
} from './session.mjs';

const TAKES = path.resolve(process.env.DEMO_TAKES ?? 'artifacts/demo/takes');
const WEB_PORT = Number(process.env.DEMO_WEB_PORT ?? 5173);
const API_PORT = Number(process.env.DEMO_API_PORT ?? 4000);
const DESKTOP = { width: 1280, height: 800 };
const PHONE = { ...devices['iPhone 13'], colorScheme: 'dark', locale: 'fr-FR' };
const FRIEND_PROPOSALS = [
  'Dune : Deuxième partie',
  'Everything Everywhere All at Once',
  'La La Land',
  'Spider-Man : Across the Spider-Verse',
];
const WATCHLIST = [
  'Past Lives',
  'Aftersun',
  'Whiplash',
  'Ratatouille',
  'Coco',
  'Oppenheimer',
  'Anatomie d’une chute',
  'Perfect Days',
];
const GROUP_WATCHLIST = [
  'Le Garçon et le Héron',
  'Killers of the Flower Moon',
  'Barbie',
  'Poor Things',
  'The Holdovers',
];
const DEMO_STYLE = `
  [aria-label*="Connexion rapide compte développeur"] { display: none !important; }
`;

const only = process.argv.slice(2);
const wanted = (name) => only.length === 0 || only.includes(name);

function startingSoon(minutes) {
  const start = new Date(Math.ceil((Date.now() + minutes * 60e3) / 60e3) * 60e3);
  const [date, time] = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Europe/Paris',
    dateStyle: 'short',
    timeStyle: 'short',
  })
    .format(start)
    .split(' ');
  return { date, time, at: start.getTime() };
}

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

async function newContext(browser, options, { signedIn = true } = {}) {
  const context = await browser.newContext({ colorScheme: 'dark', locale: 'fr-FR', ...options });
  await installCursor(context);
  await context.addInitScript(polyfillInsecureOrigin);
  await context.addInitScript(
    ([style, signed]) => {
      localStorage.setItem(
        'moviepicker-consent',
        JSON.stringify({ decided: true, analytics: false })
      );
      if (signed) localStorage.setItem('mp.session-hint', '1');
      const inject = () => {
        const sheet = document.createElement('style');
        sheet.textContent = style;
        document.head.appendChild(sheet);
      };
      if (document.head) inject();
      else document.addEventListener('DOMContentLoaded', inject);
    },
    [DEMO_STYLE, signedIn]
  );
  return context;
}

async function addToWatchlist(context, route, queries) {
  for (const query of queries) {
    const movie = await searchMovie(context, query);
    if (!movie) continue;
    await context.post(route, {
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

async function prepareCast() {
  const host = await login(HOST);
  await present(host, HOST);
  const friends = [];
  for (const friend of FRIENDS) {
    const context = await login(friend);
    await present(context, friend);
    friends.push({ ...friend, context });
  }
  const watchlist = listOf(await json(host.get('/api/v1/watchlist'), 'watchlist'));
  for (const item of watchlist) await host.delete(`/api/v1/watchlist/${item.tmdbId}`);
  await addToWatchlist(host, '/api/v1/watchlist', WATCHLIST);
  const group = listOf(await json(host.get('/api/v1/groups'), 'groups'))[0];
  if (group) {
    const groupList = listOf(
      await json(host.get(`/api/v1/groups/${group.id}/watchlist`), 'group list')
    );
    if (groupList.length < 3) {
      await addToWatchlist(host, `/api/v1/groups/${group.id}/watchlist/items`, GROUP_WATCHLIST);
    }
  }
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
  return { host, friends, proposals, group };
}

async function take(page, name, scene) {
  const directory = path.join(TAKES, name);
  rmSync(directory, { recursive: true, force: true });
  const viewport = page.viewportSize();
  const recording = await startTake(page, directory, {
    maxWidth: viewport.width,
    maxHeight: viewport.height,
  });
  try {
    await scene(recording);
  } finally {
    const result = await recording.stop();
    console.log(`take ${name}: ${result.duration.toFixed(1)} s, ${result.count} frames`);
  }
}

async function settle(page) {
  await page.waitForLoadState('networkidle').catch(() => {});
  await page.evaluate(() => document.fonts.ready);
  await pause(400);
}

async function callApi(page, method, route, body) {
  return page.evaluate(
    async ([origin, verb, target, payload]) => {
      const response = await fetch(`${origin}${target}`, {
        method: verb,
        credentials: 'include',
        headers: { 'content-type': 'application/json' },
        body: payload ? JSON.stringify(payload) : undefined,
      });
      return response.ok ? response.json().catch(() => null) : null;
    },
    [API_ORIGIN, method, route, body]
  );
}

async function guestJoins(browser, slug) {
  const context = await newContext(browser, PHONE, { signedIn: false });
  const page = await context.newPage();
  const director = createDirector(page);
  await page.goto(`${WEB_ORIGIN}/e/${slug}`, { waitUntil: 'networkidle' });
  await settle(page);
  let participantId;
  await take(page, 'guest', async (rec) => {
    await pause(700);
    const name = page.getByLabel(/votre prénom/i);
    await rec.mark('name', name);
    await director.click(name, 500);
    await rec.mark('typeStart');
    await page.keyboard.type(GUEST_NAME, { delay: 110 });
    await pause(350);
    const joined = page.waitForResponse((response) =>
      /\/(guest-)?join$/.test(new URL(response.url()).pathname)
    );
    await director.click(page.getByRole('button', { name: /^rejoindre$/i }), 450);
    await rec.mark('joinClicked');
    const payload = await (await joined).json();
    participantId = payload.participant?._id ?? payload._id;
    await settle(page);
    await rec.mark('joined');
    await pause(1600);
  });
  return { page, context, participantId };
}

async function liveNight(browser, cast) {
  const context = await newContext(browser, { viewport: DESKTOP });
  const page = await context.newPage();
  const director = createDirector(page);
  await signIn(page, HOST);
  await page.goto(`${WEB_ORIGIN}/`, { waitUntil: 'networkidle' });
  await settle(page);
  await page.mouse.move(640, 420);

  await take(page, 'create', async (rec) => {
    await pause(900);
    await director.click(page.getByRole('button', { name: /nouvelle soirée/i }).first(), 800);
    await rec.mark('newClicked');
    await page.getByRole('dialog').waitFor();
    await pause(900);
    await rec.mark('dialog', page.getByRole('dialog'));
    const name = page.getByRole('dialog').getByLabel(/nom/i);
    await director.click(name, 600);
    await rec.mark('typeStart');
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.type('Soirée du vendredi', { delay: 70 });
    await pause(500);
    await rec.mark('typed', name);
    await director.click(page.getByRole('button', { name: /créer la soirée/i }), 650);
    await rec.mark('createClicked');
    const open = page.getByRole('button', { name: /ouvrir la soirée/i });
    await open.waitFor();
    await pause(300);
    await rec.mark('created', page.getByRole('dialog'));
    await pause(1500);
    await director.click(open, 600);
    await page.waitForURL(/\/e\//);
    await settle(page);
    await rec.mark('opened');
    await pause(500);
  });

  const slug = page.url().split('/e/')[1].split(/[?#/]/)[0];
  writeFileSync(path.join(TAKES, 'night.json'), JSON.stringify({ slug }));
  const startsAt = startingSoon(7);
  await json(
    cast.host.patch(`/api/v1/events/${slug}/config`, {
      data: { date: startsAt.date, time: startsAt.time },
    }),
    'schedule night'
  );
  await page.reload({ waitUntil: 'networkidle' });
  await settle(page);
  await page.mouse.move(700, 500);

  const voters = [];
  await take(page, 'join', async (rec) => {
    await rec.mark('invite', page.getByRole('region', { name: 'Invitez vos amis' }));
    await pause(900);
    await director.click(page.getByRole('button', { name: /^copier$/i }), 700);
    await rec.mark('copied');
    await pause(1400);
    for (const friend of cast.friends.slice(0, 2)) {
      const participantId = await joinEvent(friend.context, slug, friend.profile.displayName);
      voters.push({ context: friend.context, participantId });
      await rec.mark(`joined-${friend.profile.displayName}`);
      await pause(1500);
    }
    await page
      .getByText(/^3 participants$/)
      .first()
      .waitFor({ timeout: 20000 });
    await rec.mark('participants', page.getByText(/^3 participants$/).first());
    await pause(1800);
  });

  const guest = await guestJoins(browser, slug);
  await page.reload({ waitUntil: 'networkidle' });
  await settle(page);
  await page.mouse.move(700, 500);

  await take(page, 'propose', async (rec) => {
    await director.click(page.getByRole('button', { name: 'Affichage grille' }), 600);
    await rec.mark('gridClicked');
    await pause(400);
    await director.click(page.getByRole('button', { name: 'Proposer un film' }).first(), 700);
    await rec.mark('proposeClicked');
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    await pause(1200);
    await rec.mark('dialog', dialog);
    await rec.mark('filters', dialog.getByRole('button', { name: /en streaming/i }));
    await director.click(dialog.getByRole('button', { name: /en streaming/i }), 650);
    await rec.mark('streamingClicked');
    await pause(700);
    await director.click(dialog.getByRole('button', { name: /moins de 2 h/i }), 500);
    await rec.mark('shortClicked');
    await pause(900);
    await rec.mark('pick', dialog.getByRole('button', { name: /piocher parmi/i }));
    await director.click(dialog.getByRole('button', { name: /piocher parmi/i }), 700);
    await rec.mark('pickClicked');
    await pause(600);
    await rec.mark('picked', dialog);
    await pause(1600);
    const propose = dialog.getByRole('button', { name: /^proposer/i }).first();
    await rec.mark('propose', propose);
    await director.click(propose, 650);
    await rec.mark('proposeDone');
    await pause(1000);
    await director.click(dialog.getByRole('button', { name: /fermer/i }).last(), 600);
    await rec.mark('closeClicked');
    await pause(500);
    await rec.mark('closed');
    const proposers = [...voters, { context: null, participantId: guest.participantId }];
    for (const [index, movie] of cast.proposals.entries()) {
      const proposer = proposers[index % proposers.length];
      if (proposer.context) {
        await proposeMovie(proposer.context, slug, proposer.participantId, movie);
      } else {
        await callApi(guest.page, 'POST', `/api/v1/events/${slug}/movies`, {
          tmdbId: movie.id,
          mediaType: movie.mediaType,
          title: movie.title,
          year: movie.year,
          posterPath: movie.posterPath,
          genreIds: movie.genreIds,
          participantId: guest.participantId,
        });
      }
      await pause(900);
    }
    await pause(1200);
    await rec.mark('grid', page.locator('li[data-flip-key]').first());
  });

  await take(page, 'vote', async (rec) => {
    const movies = await eventMovies(voters[0].context, slug, voters[0].participantId);
    const buttons = page.getByRole('button', { name: /^voter pour/i }).filter({ visible: true });
    await pause(500);
    await rec.mark('card', buttons.nth(1).locator('xpath=ancestor::li[@data-flip-key][1]'));
    await director.click(buttons.nth(1), 700);
    await rec.mark('voted');
    await pause(600);
    await director.click(
      page
        .getByRole('button', { name: /^réagir à/i })
        .filter({ visible: true })
        .nth(1),
      600
    );
    await rec.mark('reactClicked');
    await pause(700);
    await rec.mark('palette', page.getByRole('menu'));
    await director.click(page.getByRole('menuitemcheckbox', { name: 'Trop envie' }), 450);
    await pause(700);
    await rec.mark('reacted');
    await page.evaluate(() => window.scrollTo({ top: 0 }));
    await rec.mark('friends');
    for (const [index, voter] of voters.entries()) {
      for (const [position, movie] of movies.entries()) {
        if ((position + index) % 3 === 0) continue;
        await vote(voter.context, slug, movie._id, voter.participantId, 1);
      }
      await react(
        voter.context,
        slug,
        movies[(index + 2) % movies.length]._id,
        voter.participantId,
        ['love', 'laugh'][index]
      );
      await pause(900);
    }
    for (const movie of movies.slice(0, 2)) {
      await callApi(guest.page, 'POST', `/api/v1/events/${slug}/movies/${movie._id}/vote`, {
        participantId: guest.participantId,
        value: 1,
      });
    }
    await pause(1800);
  });

  await take(page, 'wheel', async (rec) => {
    await page.evaluate(() => window.scrollTo({ top: 0 }));
    await pause(400);
    await director.click(page.getByRole('button', { name: /lancer la roue/i }), 800);
    await rec.mark('launchClicked');
    await page.getByRole('dialog').waitFor();
    await pause(300);
    await rec.mark('wheel', page.getByRole('dialog'));
    await page.getByText(/film sélectionné/i).waitFor({ timeout: 25000 });
    await rec.mark('winner', page.getByRole('dialog'));
    await pause(3000);
  });

  const wait = startsAt.at + 5000 - Date.now();
  if (wait > 0) {
    console.log(`waiting ${Math.round(wait / 1000)} s for the night to start`);
    await pause(wait);
  }
  await page.reload({ waitUntil: 'networkidle' });
  await settle(page);
  await page.mouse.move(700, 500);

  await take(page, 'rate', async (rec) => {
    await pause(900);
    const rate = page.getByRole('button', { name: /donner la première note/i }).first();
    await rec.mark('winner', rate.locator('xpath=ancestor::section[1]'));
    await director.click(rate, 800);
    await rec.mark('rateClicked');
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    await pause(500);
    await rec.mark('dialog', dialog);
    await pause(700);
    await director.hover(dialog.getByRole('button', { name: 'Noter 3 étoiles' }), 600);
    await rec.mark('hovered');
    await pause(400);
    await director.click(dialog.getByRole('button', { name: 'Noter 5 étoiles' }), 500);
    await rec.mark('rated');
    await pause(2200);
  });

  await guest.context.close();
  await context.close();
  return { slug };
}

async function tour(browser, cast) {
  const context = await newContext(browser, { viewport: DESKTOP });
  const page = await context.newPage();
  const director = createDirector(page);
  await signIn(page, HOST);

  const visit = async (url) => {
    await page.goto(`${WEB_ORIGIN}${url}`, { waitUntil: 'networkidle' });
    await settle(page);
    await page.mouse.move(900, 520);
  };

  if (wanted('film')) {
    await visit('/film/693134');
    await take(page, 'film', async (rec) => {
      await rec.mark('title', page.getByRole('heading', { level: 1 }));
      await pause(1200);
      await rec.mark('ratings', page.getByText(/^TMDB$/).first());
      await director.hover(page.getByText(/^TMDB$/).first(), 700);
      await pause(900);
      const propose = page.getByRole('button', { name: /proposer dans une soirée/i });
      await rec.mark('actions', propose);
      await director.hover(propose, 700);
      await rec.mark('hovered');
      await pause(900);
      await director.scrollBy(380, 1200);
      await rec.mark('scrolled');
      await pause(1200);
    });
  }

  if (wanted('group') && cast.group) {
    await visit(`/groupes/${cast.group.id}`);
    await page
      .getByRole('heading', { name: /^Votre année \d{4}$/ })
      .locator('xpath=../..')
      .evaluateAll((cards) => {
        for (const card of cards) card.style.display = 'none';
      });
    await take(page, 'group', async (rec) => {
      await rec.mark('title', page.getByRole('heading', { level: 1 }));
      await rec.mark('upcoming', page.getByText('Jeudi ciné des copains').first());
      await pause(1200);
      await director.scrollBy(300, 1100);
      await rec.mark('scrolled');
      await pause(1400);
      await director.click(page.getByRole('button', { name: /tout le classement/i }), 800);
      await rec.mark('rankingClicked');
      await pause(500);
      await rec.mark('ranking', page.getByRole('dialog'));
      await pause(1900);
    });
  }

  await context.close();
}

async function publicPages(browser) {
  const context = await newContext(browser, { viewport: DESKTOP }, { signedIn: false });
  const page = await context.newPage();
  const director = createDirector(page);
  await page.goto('https://www.movie-picker.fr/films/top-500-letterboxd', {
    waitUntil: 'networkidle',
  });
  await settle(page);
  await page.mouse.move(900, 500);
  await take(page, 'top500', async (rec) => {
    await pause(1200);
    await director.scrollBy(420, 1800);
    await pause(900);
  });
  await context.close();
}

async function phones(browser, slug) {
  const context = await newContext(browser, PHONE);
  const page = await context.newPage();
  const director = createDirector(page);
  await signIn(page, HOST);
  const shoot = async (name, url, scene) => {
    await page.goto(`${WEB_ORIGIN}${url}`, { waitUntil: 'networkidle' });
    await settle(page);
    await take(page, name, scene);
  };
  await shoot('phone-night', `/e/${slug}`, async () => {
    await pause(700);
    await director.scrollBy(520, 1800);
    await pause(900);
  });
  await shoot('phone-home', '/', async () => {
    await pause(700);
    await director.scrollBy(700, 2200);
    await pause(700);
  });
  await shoot('phone-film', '/film/693134', async () => {
    await pause(900);
    await director.scrollBy(500, 1800);
    await pause(700);
  });
  await context.close();
}

const browser = await chromium.launch({ args: browserArgs(WEB_PORT, API_PORT) });
const cast = await prepareCast();
let night;
if (wanted('night')) night = await liveNight(browser, cast);
if (['film', 'group'].some(wanted)) await tour(browser, cast);
if (wanted('top500')) await publicPages(browser);
if (wanted('phone')) {
  const saved = path.join(TAKES, 'night.json');
  const slug =
    night?.slug ?? (existsSync(saved) ? JSON.parse(readFileSync(saved, 'utf8')).slug : null);
  if (!slug) throw new Error('record the night before the phone takes');
  await phones(browser, slug);
}
await browser.close();
