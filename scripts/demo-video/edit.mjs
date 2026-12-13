import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadTakes, render } from './compose.mjs';
import { API, json, login, HOST } from './session.mjs';

const TAKES = path.resolve(process.env.DEMO_TAKES ?? 'artifacts/demo/takes');
const OUTPUT = path.resolve(process.env.DEMO_OUTPUT ?? 'artifacts/demo/movie-picker.mp4');
const LOGO = pathToFileURL(path.resolve('apps/web/public/logo.svg')).href;

const WINDOW = { width: 1560, frameWidth: 1280, top: 135, bar: 44 };

function focusOn(x, y, scale) {
  const ratio = WINDOW.width / WINDOW.frameWidth;
  const centerX = WINDOW.width / 2;
  const centerY = (WINDOW.bar + 800 * ratio) / 2;
  const pointX = x * ratio;
  const pointY = WINDOW.bar + y * ratio;
  return [scale, (centerX - pointX) * scale, (centerY - pointY) * scale];
}

async function posterWall() {
  const context = await login(HOST);
  const showcase = await json(context.get(`${API}/api/v1/movies/showcase`), 'showcase');
  const files = JSON.stringify(showcase).match(/\/w\d+\/[A-Za-z0-9]+\.jpg/g) ?? [];
  return [...new Set(files.map((file) => file.replace(/^\/w\d+\//, '')))]
    .slice(0, 60)
    .map((file) => `${API}/api/v1/posters/tmdb/w342/${file}`);
}

function quick(take, start, caption, options = {}) {
  return {
    type: 'take',
    take,
    start,
    duration: options.duration ?? 1.45,
    enter: 'whip',
    enterLength: 0.3,
    caption: { text: caption },
    captionDelay: 0.02,
    captionStagger: 0.035,
    ...options,
  };
}

export function timeline(posters) {
  const step = (number, text) => ({ step: String(number), text });
  return [
    {
      type: 'title',
      start: 0,
      duration: 2.75,
      wall: { posters },
      lines: [{ text: 'Ce soir, on regarde *quoi* ?' }],
      stagger: 0.12,
      exit: 'zoom',
      exitLength: 0.3,
    },
    {
      type: 'title',
      start: 2.55,
      duration: 1.85,
      glow: true,
      enter: 'zoom',
      lines: [{ logo: LOGO }, { text: 'Le film du soir, choisi ensemble.', small: true }],
      stagger: 0.18,
      exit: 'whip',
      exitLength: 0.25,
    },
    {
      type: 'take',
      take: 'create',
      start: 4.25,
      duration: 3.9,
      enter: 'whip',
      caption: step(1, 'Créez la *soirée*'),
      timeMap: [
        [0, 2.2],
        [2.6, 8.6],
        [2.85, 9.7],
        [3.9, 12.4],
      ],
      camera: [
        [0, 1, 0, 0],
        [3.9, 1.1, 0, 10],
      ],
    },
    {
      type: 'take',
      take: 'join',
      start: 8.1,
      duration: 2.4,
      enter: 'cut',
      caption: step(2, 'Les amis *débarquent*'),
      timeMap: [
        [0, 0.2],
        [2.4, 3.1],
      ],
      camera: [
        [0, 1, 0, 0],
        [0.5, ...focusOn(300, 112, 1.9), 'out'],
      ],
      flashes: [0],
    },
    {
      type: 'take',
      take: 'propose',
      start: 10.45,
      duration: 4.6,
      enter: 'whip',
      caption: step(3, 'Chacun *propose*'),
      timeMap: [
        [0, 2.9],
        [1.6, 6.6],
        [2.2, 9.8],
        [2.5, 12.6],
        [4.6, 16.0],
      ],
      camera: [
        [0, 1.12, 0, 60],
        [2.3, 1.12, 0, 60],
        [2.6, 1, 0, 0],
        [4.6, 1.08, 0, 40],
      ],
    },
    {
      type: 'take',
      take: 'vote',
      start: 15.0,
      duration: 2.7,
      enter: 'whip',
      caption: step(4, 'Tout le monde *vote*'),
      timeMap: [
        [0, 0.3],
        [2.7, 5.6],
      ],
      camera: [
        [0, ...focusOn(560, 260, 1.5)],
        [2.7, ...focusOn(560, 250, 1.62)],
      ],
    },
    {
      type: 'take',
      take: 'wheel',
      start: 17.65,
      duration: 5.8,
      enter: 'whip',
      caption: step(5, 'La roue *tranche*'),
      timeMap: [
        [0, 1.2],
        [1.0, 3.4],
        [3.3, 8.2],
        [4.2, 9.9],
        [5.8, 12.0],
      ],
      camera: [
        [0, 1, 0, 0],
        [1.1, ...focusOn(640, 400, 1.3)],
        [4.1, ...focusOn(640, 400, 1.42)],
        [4.4, 1.08, 0, 0, 'out'],
      ],
      flashes: [4.2],
    },
    {
      type: 'title',
      start: 23.4,
      duration: 1.5,
      glow: true,
      enter: 'zoom',
      enterLength: 0.25,
      lines: [{ text: 'Et ce n’est que le *début*.' }],
      stagger: 0.08,
      exit: 'whip',
      exitLength: 0.22,
    },
    quick('film', 24.75, 'Chaque film en *détail*', { from: 0.6, rate: 1.8 }),
    quick('top500', 26.2, 'Le *top 500* Letterboxd', { from: 0.5, rate: 1.6 }),
    quick('group', 27.65, 'Vos *groupes* d’amis', {
      timeMap: [
        [0, 0.8],
        [0.6, 2.0],
        [1.45, 4.2],
      ],
    }),
    quick('bilan', 29.1, 'Le *bilan* de l’année', {
      duration: 1.7,
      timeMap: [
        [0, 1.0],
        [1.7, 6.2],
      ],
    }),
    quick('avatars', 30.8, '96 *avatars* de cinéma', {
      timeMap: [
        [0, 1.4],
        [1.45, 4.6],
      ],
    }),
    quick('profile', 32.25, 'Votre *profil* de cinéphile', { from: 0.4, rate: 2 }),
    quick('popcorn', 33.7, 'Un *mini-jeu* caché', {
      timeMap: [
        [0, 2.4],
        [1.45, 6.2],
      ],
      camera: [
        [0, ...focusOn(545, 280, 1.9)],
        [1.45, ...focusOn(545, 280, 2.1)],
      ],
    }),
    {
      type: 'takes',
      start: 35.15,
      duration: 3.6,
      enter: 'cut',
      caption: { text: 'Aussi sur *téléphone*' },
      flashes: [0],
      items: [
        {
          take: 'phone-home',
          frame: 'phone',
          x: 232,
          y: 215,
          width: 400,
          delay: 0,
          timeMap: [
            [0, 0.4],
            [3.6, 4.3],
          ],
        },
        {
          take: 'phone',
          frame: 'phone',
          x: 744,
          y: 175,
          width: 400,
          delay: 0.12,
          timeMap: [
            [0, 0.3],
            [3.5, 5.0],
          ],
        },
        {
          take: 'phone-bilan',
          frame: 'phone',
          x: 1256,
          y: 215,
          width: 400,
          delay: 0.24,
          timeMap: [
            [0, 0.8],
            [3.4, 3.4],
          ],
        },
      ],
    },
    {
      type: 'title',
      start: 38.6,
      duration: 3.6,
      glow: true,
      enter: 'zoom',
      lines: [{ logo: LOGO }, { text: 'movie-picker.fr', small: true }],
      chips: ['Gratuit', 'Sans pub', 'Un lien suffit pour rejoindre'],
      stagger: 0.16,
    },
  ];
}

const takeManifests = loadTakes(TAKES, [
  'create',
  'join',
  'propose',
  'vote',
  'wheel',
  'film',
  'top500',
  'group',
  'bilan',
  'avatars',
  'profile',
  'popcorn',
  'phone',
  'phone-home',
  'phone-bilan',
]);
const posters = await posterWall();
const stills = process.argv
  .slice(2)
  .map(Number)
  .filter((value) => !Number.isNaN(value));
mkdirSync(path.dirname(OUTPUT), { recursive: true });
if (stills.length) {
  await render({ timeline: timeline(posters), takeManifests, output: '/tmp/stills/edit', stills });
} else {
  await render({ timeline: timeline(posters), takeManifests, output: OUTPUT });
  console.log('saved', OUTPUT);
}
