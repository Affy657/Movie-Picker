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

const TOUR = [
  'explore',
  'film',
  'lists',
  'group',
  'settings',
  'notifications',
  'profile',
  'appearance',
  'popcorn',
  'tech',
];

const takeManifests = loadTakes(TAKES, [
  'create',
  'propose',
  'join',
  'guest',
  'proposals',
  'vote',
  'wheel',
  'rate',
  ...TOUR,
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

const RATIO = WINDOW.width / WINDOW.frame[0];
const HALF = [WINDOW.width / 2, (WINDOW.bar + WINDOW.frame[1] * RATIO) / 2];
const PIVOT = [WINDOW.left + HALF[0], WINDOW.top + HALF[1]];
const inWindow = (point) => [point[0] * RATIO, WINDOW.bar + point[1] * RATIO];

function view(point, scale, target = SUBJECT) {
  const local = inWindow(point);
  const offsets = [0, 1].map((axis) => {
    const wanted = target[axis] - PIVOT[axis] - scale * (local[axis] - HALF[axis]);
    const low = SCREEN[axis] - PIVOT[axis] - scale * HALF[axis];
    const high = scale * HALF[axis] - PIVOT[axis];
    return low <= high ? Math.min(high, Math.max(low, wanted)) : wanted;
  });
  return [scale, ...offsets];
}

function project(point, [scale, ...offsets]) {
  const local = inWindow(point);
  return [0, 1].map((axis) => PIVOT[axis] + offsets[axis] + scale * (local[axis] - HALF[axis]));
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

function fit(from, to, seconds) {
  return [from, to, (to - from) / seconds];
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
      [created + 0.3, at('create', 'created') + 0.9],
    ],
    {
      beats: [
        [clicked + 0.5, view(centre('create', 'dialog', [0, 14]), 1.15)],
        [typing - 0.4, view(centre('create', 'typed'), 1.85), 0.7],
        [created + 0.2, view(centre('create', 'created', [0, -53]), 1.55), 0.7],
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

function inviteScene() {
  const created = at('create', 'created');
  const copied = at('create', 'copied');
  const proposed = at('create', 'proposeClicked');
  const close = view(centre('create', 'link'), 1.9);
  const shot = cut(
    'create',
    [
      [created + 0.9, copied - 0.8, 1.4],
      [copied - 0.8, copied + 1.2],
      [copied + 1.2, proposed + 0.25, 1.3],
    ],
    {
      start: view(centre('create', 'created'), 1.55),
      beats: [
        [created + 1.0, close, 0.7],
        [copied + 0.9, view(centre('create', 'proposeAction', [0, -90]), 1.6), 0.6],
      ],
    }
  );
  const [x, y] = project(centre('create', 'copied'), close);
  return {
    type: 'take',
    ...shot,
    enter: 'cut',
    flashes: [0],
    rings: [{ at: shot.at(copied) - 0.1, x, y, size: 110 }],
    ...step(2, 'Invitez d’un *lien*', 'Copiez-le, envoyez-le à vos amis.'),
  };
}

function pickScene() {
  const streaming = at('propose', 'streamingClicked');
  const short = at('propose', 'shortClicked');
  const picked = at('propose', 'pickClicked');
  const proposed = at('propose', 'proposeDone');
  const shot = cut(
    'propose',
    [
      [0.1, streaming - 0.6, 1.6],
      [streaming - 0.6, short + 0.8, 1.25],
      [short + 0.8, picked - 0.5, 3],
      [picked - 0.5, picked + 2.2],
      [picked + 2.2, proposed - 0.5, 3],
      [proposed - 0.5, proposed + 1.0],
    ],
    {
      start: view(centre('propose', 'filters', [230, 120]), 1.6),
      beats: [
        [picked - 0.9, view(centre('propose', 'pick', [160, -90]), 1.6), 0.6],
        [picked + 0.15, view(centre('propose', 'propose', [40, -200]), 1.55), 0.6],
      ],
    }
  );
  return {
    type: 'take',
    ...shot,
    enter: 'whip',
    overlap: 0.25,
    ...step(3, 'Filtrez, puis *piochez*', 'La pioche tire un film de votre liste.'),
  };
}

function joinScene() {
  const list = at('join', 'list');
  const full = at('join', 'full');
  const shot = cut(
    'join',
    [
      [Math.max(0, at('join', 'toggle') - 0.2), list - 0.2, 1.2],
      [list - 0.2, full + 1.0, 1.5],
    ],
    {
      start: view(centre('join', 'toggle', [60, 20]), 1.5),
      beats: [[list - 0.5, view(centre('join', 'full'), 1.25, [1080, 600]), 0.7]],
    }
  );
  return {
    type: 'take',
    ...shot,
    enter: 'whip',
    overlap: 0.25,
    ...step(4, 'Vos amis *arrivent*', 'Un clic sur le lien, et ils sont là.'),
  };
}

function guestScene() {
  const typing = at('guest', 'typeStart');
  const shot = cut(
    'guest',
    [
      [0.2, typing, 1.3],
      [typing, at('guest', 'joinClicked') + 0.2],
      [at('guest', 'noticeClosed') + 0.1, end('guest') - 0.3],
    ],
    { beats: [[typing - 0.4, [1.06, 0, 30], 0.9]] }
  );
  return {
    type: 'take',
    ...shot,
    frame: 'phone',
    width: 420,
    x: 1110,
    y: 66,
    enter: 'up',
    overlap: 0.2,
    caption: {
      step: '5',
      text: 'Même *sans compte*',
      sub: 'Un prénom suffit pour entrer.',
      top: 440,
      left: 200,
    },
  };
}

function proposalsScene() {
  const grid = view(centre('proposals', 'grid', [383, 143]), 1.3);
  const shot = cut('proposals', [[at('proposals', 'start') - 0.2, end('proposals'), 1.5]], {
    start: grid,
  });
  return {
    type: 'take',
    ...shot,
    enter: 'whip',
    overlap: 0.25,
    ...step(6, 'Chacun *propose*', 'Chaque ami ajoute ses envies.'),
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
    ...step(7, 'Votez, *réagissez*', 'Le classement bouge en direct.'),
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
    ...step(8, 'La roue *tranche*', 'Fini les débats, le film est choisi.'),
  };
}

function platformScene() {
  const hovered = at('rate', 'logoHovered');
  const clicked = at('rate', 'logoClicked');
  const logo = centre('rate', 'logoHovered');
  const close = view(centre('rate', 'logos', [40, -10]), 1.9);
  const shot = cut(
    'rate',
    [
      [0.5, hovered - 0.9, 1.2],
      [hovered - 0.9, clicked + 1.0],
    ],
    {
      start: view(centre('rate', 'winner'), 1.35),
      beats: [[hovered - 1.4, close, 0.8]],
    }
  );
  const [x, y] = project(logo, close);
  return {
    type: 'take',
    ...shot,
    enter: 'whip',
    overlap: 0.25,
    rings: [{ at: shot.at(clicked) - 0.1, x, y, size: 120 }],
    ...step(9, 'Lancez-le en un *clic*', 'Chaque logo ouvre le film sur sa plateforme.'),
  };
}

function rateScene() {
  const clicked = at('rate', 'rateClicked');
  const hovered = at('rate', 'hovered');
  const shot = cut(
    'rate',
    [
      [at('rate', 'logoClicked') + 0.8, clicked + 0.5, 1.2],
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
    ...step(10, 'Puis chacun *note*', 'Les notes de la soirée, après le film.'),
  };
}

function tourScene(text, sub, shot) {
  return { type: 'take', ...shot, enter: 'whip', overlap: 0.25, caption: { text, sub } };
}

function exploreScene() {
  const scrolled = at('explore', 'scrolled');
  const clicked = at('explore', 'chipClicked');
  const shot = cut(
    'explore',
    [fit(0.3, 1.3, 0.8), fit(1.3, scrolled, 1.2), fit(scrolled, clicked + 1.3, 1.8)],
    {
      start: view(centre('explore', 'hero', [180, 120]), 1.3),
      beats: [[scrolled - 0.4, view(centre('explore', 'streaming', [0, 20]), 1.3), 0.8]],
    }
  );
  return tourScene('Trouvez *quoi regarder*', 'Tendances, au cinéma, sur vos plateformes.', shot);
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

function listsScene() {
  const shot = cut('lists', [fit(0.3, 1.5, 1.0), fit(1.5, at('lists', 'scrolled') + 1.0, 2.2)], {
    start: view([640, 360], 1.2),
  });
  return tourScene(
    'Toutes vos *listes*',
    'À voir, vus, partagées, synchronisées avec Letterboxd.',
    shot
  );
}

function pollScene() {
  const free = at('group', 'free');
  const answered = at('group', 'answered');
  const close = view(centre('group', 'poll'), 1.45);
  const shot = cut('group', [fit(0.2, free - 0.7, 0.9), [free - 0.7, answered + 1.1]], {
    start: close,
  });
  const [x, y] = project(centre('group', 'free'), close);
  return {
    ...tourScene('Trouvez la *date*', 'Chacun coche ses soirs libres.', shot),
    rings: [{ at: shot.at(free) - 0.1, x, y, size: 100 }],
  };
}

function groupScene() {
  const answered = at('group', 'answered');
  const scrolled = at('group', 'scrolled');
  const history = at('group', 'history');
  const shot = cut(
    'group',
    [
      fit(answered + 1.1, scrolled + 1.0, 1.5),
      fit(scrolled + 1.0, history + 0.2, 1.0),
      [history + 0.2, end('group') - 0.3],
    ],
    {
      start: view([640, 430], 1.15),
      beats: [[history - 0.4, view(centre('group', 'history', [0, 20]), 1.3), 0.8]],
    }
  );
  return tourScene(
    'Vos *groupes* d’amis',
    'Envies communes, classement, historique des soirées.',
    shot
  );
}

function settingsScene() {
  const toggle = at('settings', 'toggle');
  const opened = at('settings', 'opened');
  const scrolled = at('settings', 'scrolled');
  const shot = cut(
    'settings',
    [
      fit(toggle - 0.9, opened + 0.6, 1.3),
      fit(opened + 0.6, scrolled + 0.3, 1.8),
      [scrolled + 0.3, scrolled + 1.2],
    ],
    { start: view(centre('settings', 'opened', [0, 40]), 1.4) }
  );
  return tourScene('Réglez la *soirée*', 'Modèles, limites, thème imposé, âge maximal.', shot);
}

function notificationsScene() {
  const shot = cut('notifications', [fit(0.2, end('notifications') - 0.2, 3.0)], {
    start: view(centre('notifications', 'arrival'), 1.7),
  });
  return tourScene(
    'Ne ratez *rien*',
    'Un film de votre liste arrive en streaming ? Vous êtes prévenu.',
    shot
  );
}

function profileScene() {
  const shot = cut(
    'profile',
    [fit(0.3, 1.6, 1.2), fit(1.6, at('profile', 'scrolled') + 1.2, 2.2)],
    { start: view([640, 360], 1.15) }
  );
  return tourScene('Votre *profil* ciné', 'Avatar de film, cadre, favoris, statistiques.', shot);
}

function appearanceScene() {
  const accents = at('appearance', 'accents');
  const light = at('appearance', 'light');
  const shot = cut('appearance', [fit(0.3, accents, 1.9), [accents, light + 1.1]], {
    start: view(centre('appearance', 'panel', [60, -50]), 1.6),
  });
  return tourScene('À *votre* goût', 'Clair ou sombre, huit couleurs d’accent.', shot);
}

function popcornScene() {
  const game = at('popcorn', 'game');
  const started = at('popcorn', 'started');
  const shot = cut(
    'popcorn',
    [fit(game - 0.6, started + 0.1, 0.6), fit(started + 0.1, at('popcorn', 'played'), 2.6)],
    { start: view(centre('popcorn', 'game', [0, -130]), 1.6) }
  );
  return tourScene('Un *mini-jeu* en bonus', 'Pop-corn, pour patienter avant le film.', shot);
}

function techScene() {
  const shot = cut('tech', [fit(0.3, 1.5, 1.0), fit(1.5, at('tech', 'scrolled') + 1.0, 2.2)], {
    start: view(centre('tech', 'title', [160, 170]), 1.25),
  });
  return tourScene('Sous le *capot*', 'Tests, architecture et choix techniques documentés.', shot);
}

function still(take, at, placement) {
  return { take, from: at, rate: 0, enter: 'up', ...placement };
}

function opening(posters) {
  return {
    type: 'hero',
    duration: 3.4,
    overlap: 0.2,
    enter: 'zoom',
    exit: 'whip',
    exitLength: 0.25,
    wall: { posters, veil: 'top' },
    brand: { align: 'top', logo: LOGO, tagline: 'Le film du soir, choisi *ensemble*.' },
    stagger: 0.12,
    items: [
      still('vote', end('vote') - 0.4, {
        frame: 'window',
        x: 250,
        y: 470,
        width: 1180,
        delay: 0.35,
        camera: [
          [0, 1, 0, 0],
          [3.4, 1.03, 0, -18, 'linear'],
        ],
      }),
      still('phone-night', 0.6, { frame: 'phone', x: 1330, y: 390, width: 300, delay: 0.55 }),
    ],
  };
}

function ending(posters) {
  const tilt = 'perspective(2400px) rotateY(-14deg)';
  return {
    type: 'hero',
    duration: 4.8,
    overlap: 0.1,
    enter: 'zoom',
    wall: { posters, veil: 'left' },
    brand: {
      align: 'left',
      logo: LOGO,
      tagline: 'Moins de débats, plus de *films*.',
      url: 'movie-picker.fr',
      chips: ['Gratuit', 'Sans pub', 'Sans compte pour vos invités'],
    },
    stagger: 0.12,
    chipsDelay: 1.1,
    items: [
      still('rate', 1.0, { frame: 'window', x: 1000, y: 200, width: 840, delay: 0.25, tilt }),
      still('phone-home', 0.6, { frame: 'phone', x: 1560, y: 330, width: 270, delay: 0.45, tilt }),
    ],
  };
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
    opening(posters),
    createScene(),
    inviteScene(),
    pickScene(),
    joinScene(),
    guestScene(),
    proposalsScene(),
    voteScene(),
    wheelScene(),
    platformScene(),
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
    exploreScene(),
    filmScene(),
    listsScene(),
    pollScene(),
    groupScene(),
    settingsScene(),
    notificationsScene(),
    profileScene(),
    appearanceScene(),
    popcornScene(),
    techScene(),
    {
      type: 'takes',
      duration: 4.4,
      overlap: 0.2,
      enter: 'cut',
      flashes: [0],
      caption: {
        text: 'Aussi sur *téléphone*',
        sub: 'Installable comme une app.',
        top: 440,
        left: 80,
      },
      items: [
        { take: 'phone-home', frame: 'phone', x: 790, y: 175, width: 330, from: 0.3 },
        {
          take: 'phone-night',
          frame: 'phone',
          x: 1150,
          y: 145,
          width: 330,
          from: 0.4,
          delay: 0.12,
        },
        { take: 'phone-film', frame: 'phone', x: 1510, y: 175, width: 330, from: 0.5, delay: 0.24 },
      ],
    },
    ending(posters),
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
