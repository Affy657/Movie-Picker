const stage = document.getElementById('stage');
const flash = document.getElementById('flash');
const scenes = [];
let takes = {};

const clamp = (value, min = 0, max = 1) => Math.min(max, Math.max(min, value));
const easeOutCubic = (x) => 1 - (1 - x) ** 3;
const easeInOutCubic = (x) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);
const easeOutBack = (x) => 1 + 2.4 * (x - 1) ** 3 + 1.4 * (x - 1) ** 2;
const EASINGS = { out: easeOutCubic, inOut: easeInOutCubic, back: easeOutBack, linear: (x) => x };
const STATUS_ICONS = [
  '<svg viewBox="0 0 18 12"><rect x="0" y="8" width="3" height="4" rx="1"/><rect x="5" y="5.5" width="3" height="6.5" rx="1"/><rect x="10" y="3" width="3" height="9" rx="1"/><rect x="15" y="0" width="3" height="12" rx="1"/></svg>',
  '<svg viewBox="0 0 16 12"><path d="M8 2.3c2.4 0 4.6.9 6.3 2.5l1.3-1.4A11 11 0 0 0 8 .4 11 11 0 0 0 .4 3.4l1.3 1.4A9.1 9.1 0 0 1 8 2.3z"/><path d="M8 5.9c1.4 0 2.7.5 3.7 1.4L13 5.9A7.3 7.3 0 0 0 8 4a7.3 7.3 0 0 0-5 1.9l1.3 1.4c1-.9 2.3-1.4 3.7-1.4z"/><path d="M8 9.4c.5 0 1 .2 1.3.5L8 11.6 6.7 9.9c.3-.3.8-.5 1.3-.5z"/></svg>',
  '<svg viewBox="0 0 28 13"><rect x="0.6" y="0.6" width="23.4" height="11.8" rx="3.6" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="1.2"/><rect x="2.4" y="2.4" width="19.8" height="8.2" rx="2.2"/><path d="M25.6 4.4v4.2c.9-.3 1.5-1.2 1.5-2.1s-.6-1.8-1.5-2.1z" fill-opacity=".45"/></svg>',
].join('');

function keyframes(points, time) {
  if (!points?.length) return null;
  if (time <= points[0][0]) return points[0].slice(1, 4);
  for (let index = 1; index < points.length; index += 1) {
    const [end, ...target] = points[index];
    if (time <= end) {
      const [begin, ...origin] = points[index - 1];
      const ease = EASINGS[target[3] ?? 'inOut'];
      const progress = ease(clamp((time - begin) / (end - begin)));
      return [0, 1, 2].map((axis) => origin[axis] + (target[axis] - origin[axis]) * progress);
    }
  }
  return points.at(-1).slice(1, 4);
}

function rich(text) {
  return text
    .split(' ')
    .map((word) => {
      const emphasised = /^\*.*\*[,.!?]?$/.test(word);
      const clean = word.replaceAll('*', '');
      return `<span class="word">${emphasised ? `<em>${clean}</em>` : clean}</span>`;
    })
    .join(' ');
}

function takeTime(spec, local) {
  if (!spec.timeMap) return (spec.from ?? 0) + local * (spec.rate ?? 1);
  const map = spec.timeMap;
  if (local <= map[0][0]) return map[0][1];
  for (let index = 1; index < map.length; index += 1) {
    const [end, target] = map[index];
    if (local <= end) {
      const [begin, origin] = map[index - 1];
      return origin + ((local - begin) / (end - begin)) * (target - origin);
    }
  }
  return map.at(-1)[1];
}

function frameAt(take, time) {
  const frames = take.frames;
  let low = 0;
  let high = frames.length - 1;
  while (low < high) {
    const middle = (low + high + 1) >> 1;
    if (frames[middle].t <= time) low = middle;
    else high = middle - 1;
  }
  return `${take.base}/${frames[low].file}`;
}

function element(tag, className, parent) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  parent.appendChild(node);
  return node;
}

function buildTake(spec, root) {
  const take = takes[spec.take];
  if (!take) throw new Error(`missing take ${spec.take}`);
  let holder;
  let image;
  if (spec.frame === 'phone') {
    holder = element('div', 'phone', root);
    const width = spec.width ?? 400;
    holder.style.setProperty('--w', `${width}px`);
    for (const button of ['action', 'volume-up', 'volume-down', 'power']) {
      element('i', `button ${button}`, holder);
    }
    const screen = element('div', 'screen', holder);
    image = element('img', '', screen);
    const status = element('div', 'status', screen);
    element('span', 'clock', status).textContent = spec.clock ?? '20:58';
    element('span', 'icons', status).innerHTML = STATUS_ICONS;
    element('div', 'island', screen);
    element('div', 'home', screen);
    holder.style.left = `${spec.x ?? 960 - width * 0.534}px`;
    holder.style.top = `${spec.y ?? 60}px`;
  } else {
    holder = element('div', 'window', root);
    const bar = element('div', 'bar', holder);
    element('i', '', bar);
    element('i', '', bar);
    element('i', '', bar);
    const url = element('div', 'url', bar);
    url.textContent = spec.url ?? 'movie-picker.fr';
    image = element('img', '', holder);
    const width = spec.width ?? 1560;
    holder.style.width = `${width}px`;
    holder.style.left = `${spec.x ?? (1920 - width) / 2}px`;
    holder.style.top = `${spec.y ?? 135}px`;
  }
  return { holder, image, take };
}

function buildCaption(spec, root) {
  if (!spec.caption) return null;
  const caption = element('div', 'caption', root);
  if (spec.caption.step) element('div', 'step', caption).textContent = spec.caption.step;
  const body = element('div', 'body', caption);
  element('div', 'text', body).innerHTML = rich(spec.caption.text);
  if (spec.caption.sub) element('div', 'sub', body).innerHTML = rich(spec.caption.sub);
  if (spec.caption.top !== undefined) caption.style.top = `${spec.caption.top}px`;
  if (spec.caption.left !== undefined) caption.style.left = `${spec.caption.left}px`;
  return caption;
}

function buildTitle(spec, root) {
  const title = element('div', 'title', root);
  for (const line of spec.lines) {
    const node = element('div', `line ${line.small ? 'small' : ''}`, title);
    node.innerHTML = line.logo
      ? `<span class="word logo"><img src="${line.logo}">movie <b>picker</b></span>`
      : rich(line.text);
  }
  return [...title.querySelectorAll('.word')];
}

function buildWall(spec, root) {
  const veil = spec.veil ? `veil ${spec.veil}` : 'veil';
  const wall = element('div', 'wall', root);
  const rows = [];
  const perRow = 14;
  for (let index = 0; index < 5; index += 1) {
    const row = element('div', 'row', wall);
    for (let column = 0; column < perRow; column += 1) {
      const poster = spec.posters[(index * 5 + column * 3) % spec.posters.length];
      element('img', '', row).src = poster;
    }
    rows.push(row);
  }
  element('div', veil, root);
  return rows;
}

function buildChips(spec, root) {
  if (!spec.chips) return [];
  const chips = element('div', 'chips', root);
  return spec.chips.map((text) => {
    const chip = element('span', '', chips);
    chip.textContent = text;
    return chip;
  });
}

function buildBrand(spec, root) {
  const brand = element('div', `brand ${spec.align ?? 'left'}`, root);
  const logo = element('div', 'logo', brand);
  logo.innerHTML = `<img src="${spec.logo}">movie <b>picker</b>`;
  const parts = [logo];
  if (spec.tagline) {
    const tagline = element('div', 'tagline', brand);
    tagline.innerHTML = rich(spec.tagline);
    parts.push(...tagline.querySelectorAll('.word'));
  }
  if (spec.url) {
    const url = element('div', 'url', brand);
    url.textContent = spec.url;
    parts.push(url);
  }
  const chips = buildChips(spec, brand);
  return { parts, chips };
}

function buildRings(spec, root) {
  return (spec.rings ?? []).map((ring) => {
    const node = element('div', 'ring', root);
    node.style.width = `${ring.size}px`;
    node.style.height = `${ring.size}px`;
    node.style.left = `${ring.x - ring.size / 2}px`;
    node.style.top = `${ring.y - ring.size / 2}px`;
    return { ring, node };
  });
}

function animateRings(rings, local) {
  for (const { ring, node } of rings) {
    const pulses = ring.pulses ?? 2;
    let visible = false;
    for (let pulse = 0; pulse < pulses; pulse += 1) {
      const progress = (local - ring.at - pulse * 0.45) / 0.8;
      if (progress < 0 || progress > 1) continue;
      visible = true;
      node.style.opacity = String(1 - progress);
      node.style.transform = `scale(${0.55 + progress * 0.75})`;
    }
    node.style.display = visible ? 'block' : 'none';
  }
}

function setup({ timeline, takeManifests }) {
  takes = takeManifests;
  timeline.forEach((spec, index) => {
    const root = element('div', 'scene', stage);
    root.style.zIndex = String(index + 1);
    const scene = { spec, root };
    if (spec.glow) scene.glow = element('div', 'glow', root);
    if (spec.wall) scene.rows = buildWall(spec.wall, root);
    if (spec.type === 'take') Object.assign(scene, buildTake(spec, root));
    if (spec.items) {
      scene.items = spec.items.map((item) => ({ item, ...buildTake(item, root) }));
    }
    scene.caption = buildCaption(spec, root);
    if (spec.lines) scene.words = buildTitle(spec, root);
    scene.chips = buildChips(spec, root);
    if (spec.brand) {
      const brand = buildBrand(spec.brand, root);
      scene.words = brand.parts;
      scene.chips = brand.chips;
    }
    scene.rings = buildRings(spec, root);
    scenes.push(scene);
  });
  return Promise.all(
    [...stage.querySelectorAll('.wall img, .title img, .brand img')].map((image) =>
      image.decode().catch(() => {})
    )
  );
}

function enterTransform(kind, local, length = 0.42) {
  const progress = clamp(local / length);
  if (kind === 'cut' || progress >= 1) return { transform: '', opacity: 1, blur: 0 };
  const eased = easeOutCubic(progress);
  if (kind === 'whip') {
    return {
      transform: `translateX(${(1 - eased) * 1500}px) skewX(${(1 - eased) * -8}deg)`,
      opacity: 1,
      blur: (1 - eased) * 18,
    };
  }
  if (kind === 'up') {
    return { transform: `translateY(${(1 - eased) * 1100}px)`, opacity: 1, blur: (1 - eased) * 10 };
  }
  if (kind === 'zoom') {
    return { transform: `scale(${1.6 - 0.6 * eased})`, opacity: eased, blur: (1 - eased) * 14 };
  }
  return { transform: '', opacity: eased, blur: 0 };
}

function exitTransform(kind, remaining, length = 0.3) {
  const progress = clamp(1 - remaining / length);
  if (!kind || progress <= 0) return null;
  const eased = progress ** 2;
  if (kind === 'whip') {
    return {
      transform: `translateX(${-eased * 1500}px) skewX(${eased * 8}deg)`,
      blur: eased * 18,
      opacity: 1,
    };
  }
  if (kind === 'zoom')
    return { transform: `scale(${1 + eased * 0.5})`, blur: eased * 12, opacity: 1 - eased };
  return { transform: '', blur: 0, opacity: 1 - eased };
}

function animateWords(words, local, stagger, start = 0) {
  words.forEach((word, index) => {
    const progress = clamp((local - start - index * stagger) / 0.38);
    const eased = easeOutBack(progress);
    word.style.opacity = String(clamp(progress * 2.2));
    word.style.transform = `translateY(${(1 - eased) * 70}px) scale(${1.25 - 0.25 * clamp(eased, 0, 2)})`;
    word.style.filter = progress < 1 ? `blur(${(1 - progress) * 10}px)` : 'none';
  });
}

function placeImage(state, time) {
  const source = frameAt(state.take, time);
  if (state.image.dataset.source !== source) {
    state.image.dataset.source = source;
    state.image.src = source;
    return state.image.decode().catch(() => {});
  }
  return null;
}

function cameraTransform(points, local) {
  const camera = keyframes(points, local);
  if (!camera) return '';
  const [scale, x, y] = camera;
  return `translate(${x}px, ${y}px) scale(${scale})`;
}

async function renderAt(time) {
  const pending = [];
  let flashOpacity = 0;
  for (const scene of scenes) {
    const { spec, root } = scene;
    const local = time - spec.start;
    const active = local >= 0 && local < spec.duration;
    for (const at of spec.flashes ?? []) {
      const since = time - spec.start - at;
      if (since >= 0 && since < 0.22)
        flashOpacity = Math.max(flashOpacity, 0.4 * (1 - since / 0.22));
    }
    if (!active) {
      root.style.display = 'none';
      continue;
    }
    root.style.display = 'block';
    const enter = enterTransform(spec.enter ?? 'cut', local, spec.enterLength);
    const exit = exitTransform(spec.exit, spec.duration - local, spec.exitLength);
    const motion = exit ?? enter;
    root.style.transform = motion.transform;
    root.style.opacity = String(motion.opacity);
    root.style.filter = motion.blur > 0.3 ? `blur(${motion.blur}px)` : 'none';

    if (scene.rows) {
      scene.rows.forEach((row, index) => {
        const direction = index % 2 ? 1 : -1;
        const speed = 90 + index * 25;
        row.style.transform = `translateX(${-400 + direction * local * speed}px)`;
      });
    }
    if (scene.glow) {
      scene.glow.style.transform = `translate(${Math.sin(local * 0.8) * 120}px, ${Math.cos(local * 0.6) * 60}px)`;
    }
    if (scene.image) {
      const wait = placeImage(scene, takeTime(spec, local));
      if (wait) pending.push(wait);
      scene.holder.style.transform = cameraTransform(spec.camera, local);
    }
    if (scene.items) {
      for (const state of scene.items) {
        const itemLocal = local - (state.item.delay ?? 0);
        state.holder.style.display = itemLocal < 0 ? 'none' : 'block';
        if (itemLocal < 0) continue;
        const wait = placeImage(state, takeTime(state.item, itemLocal));
        if (wait) pending.push(wait);
        const entrance = enterTransform(state.item.enter ?? 'up', itemLocal, 0.45);
        const camera = cameraTransform(state.item.camera, itemLocal);
        state.holder.style.transform = `${entrance.transform} ${camera} ${state.item.tilt ?? ''}`;
        state.holder.style.filter = entrance.blur > 0.3 ? `blur(${entrance.blur}px)` : 'none';
      }
    }
    if (scene.caption) {
      animateWords(
        [...scene.caption.querySelectorAll('.step, .word')],
        local,
        spec.captionStagger ?? 0.07,
        spec.captionDelay ?? 0.12
      );
    }
    if (scene.words) animateWords(scene.words, local, spec.stagger ?? 0.09, spec.textDelay ?? 0.1);
    animateRings(scene.rings, local);
    scene.chips.forEach((chip, index) => {
      const progress = clamp((local - (spec.chipsDelay ?? 0.5) - index * 0.12) / 0.35);
      chip.style.opacity = String(progress);
      chip.style.transform = `translateY(${(1 - easeOutBack(progress)) * 40}px)`;
    });
  }
  flash.style.opacity = String(flashOpacity);
  await Promise.all(pending);
}

window.setupStage = setup;
window.renderAt = renderAt;
