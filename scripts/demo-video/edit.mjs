import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { loadTakes, render } from './compose.mjs';
import { API, json, login, HOST } from './session.mjs';

const TAKES = path.resolve(process.env.DEMO_TAKES ?? 'artifacts/demo/takes');
const OUTPUT = path.resolve(process.env.DEMO_OUTPUT ?? 'artifacts/demo/movie-picker.mp4');
const LOGO = pathToFileURL(path.resolve('apps/web/public/logo.svg')).href;

const SCREEN = [1920, 1080];
const WINDOW = { left: 180, top: 135, width: 1560, bar: 44, frame: [1280, 800] };
const SUBJECT = [960, 640];
const WIDE = [1, 0, 0];

const takeManifests = loadTakes(TAKES, [
  'create',
  'join',
  'guest',
  'propose',
  'vote',
  'wheel',
  'rate',
  'film',
  'group',
  'top500',
  'phone-home',
  'phone-night',
  'phone-film',
]);

function mark(take, name) {
  const found = takeManifests[take].marks[name];
  if (!found) throw new Error(`take ${take} has no mark ${name}`);
  return found;
}

const at = (take, name) => mark(take, name).t;
const end = (take) => takeManifests[take].duration;

function centre(take, name, [dx, dy] = [0, 0]) {
  const { box } = mark(take, name);
  if (!box) throw new Error(`mark ${name} of ${take} has no box`);
  return [box.x + box.width / 2 + dx, box.y + box.height / 2 + dy];
}

function view(point, scale, target = SUBJECT) {
  const ratio = WINDOW.width / WINDOW.frame[0];
  const size = [WINDOW.width, WINDOW.bar + WINDOW.frame[1] * ratio];
  const corner = [WINDOW.left, WINDOW.top];
  const local = [point[0] * ratio, WINDOW.bar + point[1] * ratio];
  const offsets = [0, 1].map((axis) => {
    const half = size[axis] / 2;
    const pivot = corner[axis] + half;
    const wanted = target[axis] - pivot - scale * (local[axis] - half);
    const low = SCREEN[axis] - pivot - scale * half;
    const high = scale * half - pivot;
    return low <= high ? Math.min(high, Math.max(low, wanted)) : wanted;
  });
  return [scale, ...offsets];
}

function cut(take, pieces, { start = WIDE, beats = [] } = {}) {
  const timeMap = [];
  const spans = [];
  let local = 0;
  for (const [from, to, speed = 1] of pieces) {
    const last = timeMap.at(-1);
    if (last?.[1] !== from) {
      if (last) local += 0.001;
      timeMap.push([local, from]);
    }
    spans.push({ from, to, speed, begin: local });
    local += (to - from) / speed;
    timeMap.push([local, to]);
  }
  const toLocal = (raw) => {
    const span = spans.find((candidate) => raw <= candidate.to) ?? spans.at(-1);
    return span.begin + (Math.min(Math.max(raw, span.from), span.to) - span.from) / span.speed;
  };
  const camera = [[0, ...start]];
  let current = start;
  for (const [raw, next, length = 0.8] of beats) {
    const begin = Math.max(toLocal(raw), camera.at(-1)[0]);
    camera.push([begin, ...current], [begin + length, ...next]);
    current = next;
  }
  const shot = { take, timeMap, duration: local, camera };
  Object.defineProperty(shot, 'at', { value: toLocal });
  return shot;
}

function step(number, text, sub, options = {}) {
  return { caption: { step: String(number), text, sub }, ...options };
}

function sequence(scenes) {
  let clock = 0;
  return scenes.map(({ overlap = 0, ...scene }) => {
    const start = Math.max(0, clock - overlap);
    clock = start + scene.duration;
    return { ...scene, start };
  });
}

function createScene() {
  const clicked = at('create', 'newClicked');
  const typing = at('create', 'typeStart');
  const created = at('create', 'createClicked');
  const shot = cut(
    'create',
    [
      [clicked - 1.1, clicked + 0.9, 1.2],
      [clicked + 0.9, typing - 0.2, 3],
      [typing - 0.2, at('create', 'typed') + 0.1, 1.2],
      [at('create', 'typed') + 0.1, created + 0.3, 2.6],
      [created + 0.3, at('create', 'created') + 1.3],
    ],
    {
      beats: [
        [clicked + 0.5, view(centre('create', 'dialog', [0, 40]), 1.3)],
        [typing - 0.4, view(centre('create', 'typed'), 1.85), 0.7],
        [created + 0.2, view(centre('create', 'created'), 1.55), 0.7],
      ],
    }
  );
  return {
    type: 'take',
    ...shot,
    enter: 'whip',
    overlap: 0.25,
    ...step(1, 'Créez la *soirée*', 'Un nom, une date, et c’est prêt.'),
  };
}

function joinScene() {
  const alice = at('join', 'joined-Alice');
  const shot = cut(
    'join',
    [
      [0, 1.0, 1.8],
      [1.0, alice + 0.2],
      [alice + 0.2, at('join', 'participants') + 1.3, 1.5],
    ],
    {
      start: view(centre('join', 'invite'), 1.4),
      beats: [[alice - 0.1, view(centre('join', 'participants', [-28, 0]), 2.2), 0.8]],
    }
  );
  return {
    type: 'take',
    ...shot,
    enter: 'cut',
    flashes: [0],
    ...step(2, 'Invitez d’un *lien*', 'Vos amis rejoignent en un clic.'),
  };
}

function guestScene() {
  const typing = at('guest', 'typeStart');
  const shot = cut(
    'guest',
    [
      [0.2, typing, 1.3],
      [typing, at('guest', 'joined') + 1.4],
    ],
    { beats: [[typing - 0.4, [1.08, 0, 0], 0.9]] }
  );
  return {
    type: 'take',
    ...shot,
    frame: 'phone',
    width: 520,
    x: 1060,
    y: 82,
    enter: 'up',
    overlap: 0.2,
    caption: {
      step: '3',
      text: 'Même *sans compte*',
      sub: 'Un prénom suffit pour entrer.',
      top: 440,
      left: 140,
    },
  };
}

function pickScene() {
  const opened = at('propose', 'proposeClicked');
  const streaming = at('propose', 'streamingClicked');
  const short = at('propose', 'shortClicked');
  const picked = at('propose', 'pickClicked');
  const proposed = at('propose', 'proposeDone');
  const shot = cut(
    'propose',
    [
      [opened - 0.9, opened + 0.8],
      [opened + 0.8, streaming - 0.6, 3],
      [streaming - 0.6, short + 0.8, 1.25],
      [short + 0.8, picked - 0.5, 3],
      [picked - 0.5, picked + 2.2],
      [picked + 2.2, proposed - 0.5, 3],
      [proposed - 0.5, proposed + 1.0],
    ],
    {
      beats: [
        [opened + 0.4, view(centre('propose', 'filters', [230, 120]), 1.6), 0.8],
        [picked - 0.9, view(centre('propose', 'pick', [160, -90]), 1.6), 0.6],
        [picked + 0.15, view(centre('propose', 'propose', [40, -200]), 1.55), 0.6],
        [proposed + 0.1, view(centre('propose', 'dialog', [0, 160]), 1.45), 0.6],
      ],
    }
  );
  return {
    type: 'take',
    ...shot,
    enter: 'whip',
    overlap: 0.25,
    ...step(4, 'Filtrez, puis *piochez*', 'La pioche tire un film de votre liste.'),
  };
}

function arrivalsScene() {
  const grid = view(centre('propose', 'grid', [383, 143]), 1.3);
  const shot = cut('propose', [[at('propose', 'closed') - 0.2, end('propose'), 1.5]], {
    start: grid,
  });
  return {
    type: 'take',
    ...shot,
    enter: 'cut',
    flashes: [0],
    ...step(5, 'Chacun *propose*', 'Chaque ami ajoute ses envies.'),
  };
}

function voteScene() {
  const friends = at('vote', 'friends');
  const shot = cut(
    'vote',
    [
      [at('vote', 'card') - 0.1, at('vote', 'voted') + 0.6],
      [at('vote', 'voted') + 0.6, at('vote', 'reactClicked') - 0.3, 1.8],
      [at('vote', 'reactClicked') - 0.3, at('vote', 'reacted') + 0.2, 1.1],
      [friends + 0.2, end('vote'), 1.5],
    ],
    {
      start: view(centre('vote', 'card', [10, 110]), 1.5),
      beats: [[friends - 0.1, view(centre('vote', 'card', [180, 140]), 1.12), 1.0]],
    }
  );
  return {
    type: 'take',
    ...shot,
    enter: 'whip',
    overlap: 0.25,
    ...step(6, 'Votez, *réagissez*', 'Le classement bouge en direct.'),
  };
}

function wheelScene() {
  const launched = at('wheel', 'launchClicked');
  const winner = at('wheel', 'winner');
  const shot = cut(
    'wheel',
    [
      [launched - 0.9, launched + 0.6],
      [launched + 0.6, winner - 0.6, 2],
      [winner - 0.6, end('wheel') - 0.6],
    ],
    {
      beats: [
        [launched + 0.4, view(centre('wheel', 'wheel'), 1.45), 0.8],
        [winner - 0.4, view(centre('wheel', 'winner'), 1.5), 0.6],
      ],
    }
  );
  return {
    type: 'take',
    ...shot,
    enter: 'whip',
    overlap: 0.25,
    flashes: [shot.at(winner)],
    ...step(7, 'La roue *tranche*', 'Fini les débats, le film est choisi.'),
  };
}

function rateScene() {
  const clicked = at('rate', 'rateClicked');
  const hovered = at('rate', 'hovered');
  const shot = cut(
    'rate',
    [
      [0.6, clicked + 0.5, 1.2],
      [clicked + 0.5, hovered - 0.8, 2],
      [hovered - 0.8, at('rate', 'rated') + 1.6],
    ],
    {
      start: view(centre('rate', 'winner'), 1.4),
      beats: [[clicked + 0.3, view(centre('rate', 'dialog', [0, 10]), 1.6), 0.7]],
    }
  );
  return {
    type: 'take',
    ...shot,
    enter: 'whip',
    overlap: 0.25,
    ...step(8, 'Puis chacun *note*', 'Les notes de la soirée, après le film.'),
  };
}

function tourScene(text, sub, shot) {
  return { type: 'take', ...shot, enter: 'whip', overlap: 0.25, caption: { text, sub } };
}

function filmScene() {
  const hovered = at('film', 'hovered');
  const hero = centre('film', 'title');
  const shot = cut(
    'film',
    [
      [0.6, hovered + 0.4, 1.3],
      [hovered + 0.4, at('film', 'scrolled') + 0.6, 1.6],
    ],
    {
      start: view([hero[0] - 140, hero[1] + 110], 1.45),
      beats: [[hovered + 0.3, view([hero[0] - 140, hero[1] + 190], 1.15), 1.0]],
    }
  );
  return tourScene('Chaque film en *détail*', 'Notes, plateformes, bandes-annonces.', shot);
}

function groupScene() {
  const clicked = at('group', 'rankingClicked');
  const shot = cut(
    'group',
    [
      [0.8, at('group', 'scrolled') + 0.4, 1.3],
      [clicked - 0.6, end('group')],
    ],
    {
      start: view(centre('group', 'upcoming', [120, 40]), 1.45),
      beats: [[clicked - 0.1, view(centre('group', 'ranking', [0, -120]), 1.6), 0.6]],
    }
  );
  return tourScene('Vos *groupes* d’amis', 'Prochaine soirée, envies communes, classement.', shot);
}

function topScene() {
  const shot = cut('top500', [[0.4, end('top500'), 1.3]], {
    start: view([640, 330], 1.25),
    beats: [[2.0, view([640, 380], 1.3), 2.0]],
  });
  return tourScene('Le *top 500* Letterboxd', 'Des classiques à piocher.', shot);
}

export function timeline(posters) {
  return sequence([
    {
      type: 'title',
      duration: 2.8,
      wall: { posters },
      lines: [{ text: 'Ce soir, on regarde *quoi* ?' }],
      stagger: 0.12,
      exit: 'zoom',
      exitLength: 0.3,
    },
    {
      type: 'title',
      duration: 2.5,
      overlap: 0.2,
      glow: true,
      enter: 'zoom',
      lines: [{ logo: LOGO }, { text: 'Le film du soir, choisi ensemble.', small: true }],
      stagger: 0.18,
      exit: 'whip',
      exitLength: 0.25,
    },
    createScene(),
    joinScene(),
    guestScene(),
    pickScene(),
    arrivalsScene(),
    voteScene(),
    wheelScene(),
    rateScene(),
    {
      type: 'title',
      duration: 1.8,
      glow: true,
      enter: 'zoom',
      enterLength: 0.25,
      lines: [{ text: 'Et ce n’est que le *début*.' }],
      stagger: 0.08,
      exit: 'whip',
      exitLength: 0.22,
    },
    filmScene(),
    groupScene(),
    topScene(),
    {
      type: 'takes',
      duration: 4.2,
      overlap: 0.2,
      enter: 'cut',
      flashes: [0],
      caption: { text: 'Aussi sur *téléphone*', sub: 'Installable comme une app.' },
      items: [
        { take: 'phone-home', frame: 'phone', x: 196, y: 245, width: 440, from: 0.3 },
        { take: 'phone-night', frame: 'phone', x: 724, y: 215, width: 440, from: 0.4, delay: 0.12 },
        { take: 'phone-film', frame: 'phone', x: 1252, y: 245, width: 440, from: 0.5, delay: 0.24 },
      ],
    },
    {
      type: 'title',
      duration: 3.8,
      overlap: 0.1,
      glow: true,
      enter: 'zoom',
      lines: [{ logo: LOGO }, { text: 'movie-picker.fr', small: true }],
      chips: ['Gratuit', 'Sans pub', 'Un lien suffit pour rejoindre'],
      stagger: 0.16,
    },
  ]);
}

async function posterWall() {
  const context = await login(HOST);
  const showcase = await json(context.get(`${API}/api/v1/movies/showcase`), 'showcase');
  const files = JSON.stringify(showcase).match(/\/w\d+\/[A-Za-z0-9]+\.jpg/g) ?? [];
  return [...new Set(files.map((file) => file.replace(/^\/w\d+\//, '')))]
    .slice(0, 60)
    .map((file) => `${API}/api/v1/posters/tmdb/w342/${file}`);
}

const scenes = timeline(await posterWall());
const args = process.argv.slice(2);
if (args.includes('--plan')) {
  for (const scene of scenes) {
    const label = scene.take ?? scene.lines?.[0]?.text ?? scene.type;
    console.log(`${scene.start.toFixed(2).padStart(6)}  ${scene.duration.toFixed(2)}  ${label}`);
  }
  process.exit(0);
}
const stills = args.map(Number).filter((value) => !Number.isNaN(value));
mkdirSync(path.dirname(OUTPUT), { recursive: true });
if (stills.length) {
  await render({ timeline: scenes, takeManifests, output: '/tmp/stills/edit', stills });
} else {
  await render({ timeline: scenes, takeManifests, output: OUTPUT });
  console.log('saved', OUTPUT);
}
