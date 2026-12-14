import { dot, roundRect, withAlpha, type Ctx } from './drawPopcornShapes';
import { popcornAlpha, popcornMix } from './popcornColor';
import {
  hallFrontRow,
  hallGeometry,
  hallPerspectiveY,
  hallRows,
  hallSeamAtEdge,
  type HallGeometry,
  type HallScreen,
  type PopcornRoomView,
} from './popcornHall';
import type { PopcornHallPaint } from './popcornPalette';
import type { PopcornRoom } from './popcornRun';
import type { PopcornTint } from './popcornTint';

type Size = Pick<PopcornRoomView, 'width' | 'height' | 'groundY'>;

type Painter = {
  layer: Ctx;
  hall: PopcornHallPaint;
  size: Size;
  geometry: HallGeometry;
  light: number;
  shade: (color: string) => string;
};

type IndoorLook = {
  wallTop: string;
  wallBottom: string;
  seat: string;
  seatEdge: string;
  rowSeat: string;
};

const ROOM_DARKNESS = 0.55;
const OPEN_AIR_DARKNESS = 0.45;
const SPILL_STRENGTH = 0.34;
const SPILL = { centreY: 0.7, inner: 0.3, outer: 0.62 } as const;
const FRONT_SEAT = { width: 40, height: 22, radius: 8 } as const;
const ROW_SEAT_RADIUS = 7;
const SEAT_EDGE = { x: 6, y: 3, width: 28, height: 2, alpha: 0.5 } as const;
const DECK_STRIPES = 5;
const BLUE_PANELS = [0, 0.3, 0.52, 0.7, 0.84, 0.95];
const LED_Y = 8;
const DRAPE_FOLDS = 7;
const VALANCE_SCALLOPS = 16;
const BULBS = 6;
const WIRE_STEPS = 20;
const SKY_SUNSET_SHARE = 0.69;
const SKY_SPAN = 0.8;

export function hallDarkness(room: PopcornRoom, light: number): number {
  const darkness = ROOM_DARKNESS * (1 - light);
  return room === 'open' ? darkness * OPEN_AIR_DARKNESS : darkness;
}

function indoorLook(hall: PopcornHallPaint, room: PopcornRoom): IndoorLook {
  if (room === 'palace')
    return {
      wallTop: hall.palaceWallTop,
      wallBottom: hall.palaceWallBottom,
      seat: hall.palaceSeat,
      seatEdge: hall.palaceSeatEdge,
      rowSeat: hall.palaceRowSeat,
    };
  return {
    wallTop: hall.blueWallTop,
    wallBottom: hall.blueWallBottom,
    seat: hall.blueSeat,
    seatEdge: hall.blueSeatEdge,
    rowSeat: hall.blueRowSeat,
  };
}

function glow(layer: Ctx, x: number, y: number, radius: number, color: string, alpha: number) {
  if (alpha <= 0) return;
  const halo = layer.createRadialGradient(x, y, 1, x, y, radius);
  halo.addColorStop(0, popcornAlpha(color, alpha));
  halo.addColorStop(1, popcornAlpha(color, 0));
  layer.fillStyle = halo;
  layer.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

function polygon(layer: Ctx, points: ReadonlyArray<readonly [number, number]>) {
  layer.beginPath();
  points.forEach(([x, y], index) => (index === 0 ? layer.moveTo(x, y) : layer.lineTo(x, y)));
  layer.closePath();
  layer.fill();
}

function sideWall(painter: Painter, side: -1 | 1) {
  const { layer, geometry, size } = painter;
  const back = side < 0 ? geometry.left : geometry.right;
  const edge = side < 0 ? 0 : size.width;
  polygon(layer, [
    [back, 0],
    [back, geometry.floor],
    [edge, hallSeamAtEdge(geometry, size.width, side)],
    [edge, 0],
  ]);
}

function floorPlane(painter: Painter) {
  const { layer, geometry, size } = painter;
  polygon(layer, [
    [geometry.left, geometry.floor],
    [geometry.right, geometry.floor],
    [size.width, hallSeamAtEdge(geometry, size.width, 1)],
    [size.width, size.height],
    [0, size.height],
    [0, hallSeamAtEdge(geometry, size.width, -1)],
  ]);
}

function backWall(painter: Painter, look: IndoorLook) {
  const { layer, geometry } = painter;
  const wall = layer.createLinearGradient(0, 0, 0, geometry.floor);
  wall.addColorStop(0, look.wallTop);
  wall.addColorStop(1, look.wallBottom);
  layer.fillStyle = wall;
  layer.fillRect(geometry.left, 0, geometry.right - geometry.left, geometry.floor);
}

function drape(painter: Painter, side: -1 | 1) {
  const { layer, geometry, hall } = painter;
  const { screen } = geometry;
  const centre = screen.x + screen.width / 2;
  const mirror = (x: number) => (side < 0 ? x : 2 * centre - x);
  const lerp = (from: number, to: number, t: number) => from + (to - from) * t;
  const outer = geometry.left - 1;
  const top = 8;
  const inner = screen.x + 6;
  const tieY = screen.y + screen.height * 0.64;
  const tieX = outer + (inner - outer) * 0.42;
  const bottom = geometry.floor - 3;
  const foot = tieX + 5;
  const edgePath = (t: number) => {
    layer.moveTo(mirror(lerp(outer, inner, t)), top);
    layer.bezierCurveTo(
      mirror(lerp(outer, inner, t)),
      top + (tieY - top) * 0.45,
      mirror(lerp(outer, tieX + 6, t)),
      tieY - 10,
      mirror(lerp(outer, tieX, t)),
      tieY
    );
    layer.quadraticCurveTo(
      mirror(lerp(outer, tieX - 2, t)),
      tieY + 10,
      mirror(lerp(outer, foot, t)),
      bottom
    );
  };
  const cloth = layer.createLinearGradient(mirror(outer), 0, mirror(inner), 0);
  cloth.addColorStop(0, hall.palaceCurtainFold);
  cloth.addColorStop(0.6, hall.palaceCurtain);
  cloth.addColorStop(1, hall.palaceCurtainLight);
  layer.fillStyle = cloth;
  layer.beginPath();
  layer.moveTo(mirror(outer), top);
  edgePath(1);
  layer.lineTo(mirror(outer), bottom);
  layer.closePath();
  layer.fill();
  for (let fold = 1; fold < DRAPE_FOLDS; fold += 1) {
    const t = fold / DRAPE_FOLDS;
    layer.beginPath();
    edgePath(t);
    layer.strokeStyle = hall.palaceCurtainFold;
    layer.lineWidth = 2.2;
    layer.stroke();
    layer.beginPath();
    edgePath(Math.min(1, t + 0.045));
    layer.strokeStyle = hall.palaceCurtainLight;
    layer.lineWidth = 0.8;
    layer.stroke();
  }
  layer.beginPath();
  edgePath(1);
  layer.strokeStyle = hall.palaceCurtainLight;
  layer.lineWidth = 1;
  layer.stroke();
  tieback(layer, hall.palaceGold, { mirror, outer, tieX, tieY });
}

function tieback(
  layer: Ctx,
  gold: string,
  {
    mirror,
    outer,
    tieX,
    tieY,
  }: { mirror: (x: number) => number; outer: number; tieX: number; tieY: number }
) {
  layer.strokeStyle = gold;
  layer.lineWidth = 2.4;
  layer.lineCap = 'round';
  layer.beginPath();
  layer.moveTo(mirror(outer + 1), tieY - 3);
  layer.quadraticCurveTo(mirror((outer + tieX) / 2), tieY + 3, mirror(tieX + 1), tieY);
  layer.stroke();
  layer.fillStyle = gold;
  dot(layer, mirror(tieX + 1), tieY + 0.5, 2.2);
  polygon(layer, [
    [mirror(tieX - 0.6), tieY + 2],
    [mirror(tieX + 2.6), tieY + 2],
    [mirror(tieX + 3.6), tieY + 11],
    [mirror(tieX - 1.6), tieY + 11],
  ]);
}

function valance(painter: Painter) {
  const { layer, geometry, hall } = painter;
  const width = geometry.right - geometry.left;
  const scallop = width / VALANCE_SCALLOPS;
  layer.fillStyle = hall.palaceCurtain;
  layer.fillRect(geometry.left, 0, width, 10);
  for (let index = 0; index < VALANCE_SCALLOPS; index += 1) {
    const x = geometry.left + index * scallop;
    layer.beginPath();
    layer.moveTo(x, 9);
    layer.quadraticCurveTo(x + scallop / 2, 22, x + scallop, 9);
    layer.fill();
  }
  layer.strokeStyle = hall.palaceGold;
  layer.lineWidth = 1.5;
  for (let index = 0; index < VALANCE_SCALLOPS; index += 1) {
    const x = geometry.left + index * scallop;
    layer.beginPath();
    layer.moveTo(x, 10);
    layer.quadraticCurveTo(x + scallop / 2, 23, x + scallop, 10);
    layer.stroke();
  }
  layer.fillStyle = hall.palaceGold;
  layer.fillRect(geometry.left, 0, width, 2);
}

function paintPalace(painter: Painter) {
  const { layer, geometry, hall, size } = painter;
  const { screen } = geometry;
  layer.fillStyle = hall.palaceVoid;
  layer.fillRect(0, 0, size.width, size.height);
  layer.fillStyle = hall.palaceSideWall;
  sideWall(painter, -1);
  sideWall(painter, 1);
  layer.fillStyle = hall.palacePilaster;
  for (const share of [0.25, 0.7]) {
    for (const side of [-1, 1] as const) {
      const inset = geometry.left * share;
      const x = side < 0 ? inset : size.width - inset;
      const bottom = hallSeamAtEdge(geometry, size.width, side) - inset * geometry.slope;
      layer.fillRect(x - 3, 0, 6, bottom);
    }
  }
  backWall(painter, indoorLook(hall, 'palace'));
  layer.fillStyle = hall.palaceArch;
  layer.beginPath();
  layer.moveTo(screen.x - 8, screen.y + screen.height + 5);
  layer.lineTo(screen.x - 8, screen.y + 8);
  layer.quadraticCurveTo(
    screen.x + screen.width / 2,
    screen.y - 16,
    screen.x + screen.width + 8,
    screen.y + 8
  );
  layer.lineTo(screen.x + screen.width + 8, screen.y + screen.height + 5);
  layer.closePath();
  layer.fill();
  layer.fillStyle = hall.palaceFloor;
  floorPlane(painter);
  layer.fillStyle = hall.palaceStage;
  layer.fillRect(geometry.left, geometry.floor - 5, geometry.right - geometry.left, 8);
  layer.fillStyle = hall.palaceStageLip;
  layer.fillRect(geometry.left, geometry.floor - 5, geometry.right - geometry.left, 1.5);
  drape(painter, -1);
  drape(painter, 1);
  valance(painter);
}

function shellSconce(painter: Painter, x: number, y: number) {
  const { layer, hall, light } = painter;
  const scale = 1.1;
  glow(layer, x, y - 4 * scale, 44 * scale, hall.palaceSconceGlow, 0.5 * light + 0.12);
  layer.fillStyle = light > 0.2 ? hall.palaceSconceLit : hall.palaceSconceOff;
  layer.beginPath();
  layer.moveTo(x, y + 4 * scale);
  for (let ray = 0; ray <= 6; ray += 1) {
    const angle = Math.PI + (ray / 6) * Math.PI;
    layer.lineTo(x + Math.cos(angle) * 9 * scale, y + Math.sin(angle) * 9 * scale);
  }
  layer.closePath();
  layer.fill();
  layer.fillStyle = hall.palaceSconceStem;
  layer.fillRect(x - scale, y + 4 * scale, 2 * scale, 6 * scale);
}

function paintPalaceLights(painter: Painter) {
  const { geometry, size } = painter;
  for (const side of [-1, 1] as const) {
    const x = side < 0 ? geometry.left * 0.47 : size.width - geometry.left * 0.47;
    shellSconce(painter, x, hallPerspectiveY(geometry, size.width, x, 46));
  }
}

function paintBlue(painter: Painter) {
  const { layer, geometry, hall, size } = painter;
  const { screen } = geometry;
  layer.fillStyle = hall.blueSideWall;
  sideWall(painter, -1);
  sideWall(painter, 1);
  layer.fillStyle = hall.bluePanel;
  for (const side of [-1, 1] as const) {
    for (let index = 0; index < BLUE_PANELS.length - 1; index += 2) {
      const near = geometry.left * (BLUE_PANELS[index] ?? 0);
      const far = geometry.left * (BLUE_PANELS[index + 1] ?? 0);
      const xNear = side < 0 ? near : size.width - near;
      const xFar = side < 0 ? far : size.width - far;
      polygon(layer, [
        [xNear, 0],
        [xFar, 0],
        [xFar, hallPerspectiveY(geometry, size.width, xFar, geometry.floor)],
        [xNear, hallPerspectiveY(geometry, size.width, xNear, geometry.floor)],
      ]);
    }
  }
  backWall(painter, indoorLook(hall, 'blue'));
  layer.fillStyle = hall.blueMask;
  roundRect(layer, screen.x - 6, screen.y - 5, screen.width + 12, screen.height + 10, 3);
  layer.fillStyle = hall.blueFloor;
  floorPlane(painter);
  layer.fillStyle = hall.blueStage;
  layer.fillRect(geometry.left, geometry.floor - 3, geometry.right - geometry.left, 4);
}

function exitSign(layer: Ctx, hall: PopcornHallPaint, x: number, y: number) {
  glow(layer, x + 10, y + 5, 20, hall.blueExitGlow, 0.4);
  layer.fillStyle = hall.blueExitSign;
  roundRect(layer, x, y, 20, 10, 2);
  layer.strokeStyle = hall.blueExitMark;
  layer.fillStyle = hall.blueExitMark;
  dot(layer, x + 6, y + 2.8, 1.2);
  layer.lineWidth = 1.1;
  layer.lineCap = 'round';
  layer.beginPath();
  layer.moveTo(x + 5.6, y + 4.2);
  layer.lineTo(x + 4.8, y + 6.8);
  layer.lineTo(x + 3, y + 8.6);
  layer.moveTo(x + 4.8, y + 6.8);
  layer.lineTo(x + 7, y + 8.6);
  layer.moveTo(x + 3.4, y + 5.2);
  layer.lineTo(x + 8, y + 5.6);
  layer.moveTo(x + 11, y + 5);
  layer.lineTo(x + 17, y + 5);
  layer.moveTo(x + 15, y + 3);
  layer.lineTo(x + 17, y + 5);
  layer.lineTo(x + 15, y + 7);
  layer.stroke();
}

function exitDoor(painter: Painter) {
  const { layer, geometry, hall, size } = painter;
  const near = geometry.left * 0.6;
  const far = geometry.left * 0.82;
  const top = (x: number) => hallPerspectiveY(geometry, size.width, x, geometry.floor - 30);
  const bottom = (x: number) => hallPerspectiveY(geometry, size.width, x, geometry.floor);
  layer.fillStyle = hall.blueDoor;
  polygon(layer, [
    [near, top(near)],
    [far, top(far)],
    [far, bottom(far)],
    [near, bottom(near)],
  ]);
  layer.strokeStyle = hall.blueDoorFrame;
  layer.lineWidth = 1;
  layer.beginPath();
  layer.moveTo(near, bottom(near));
  layer.lineTo(near, top(near));
  layer.lineTo(far, top(far));
  layer.lineTo(far, bottom(far));
  layer.stroke();
  const middle = (near + far) / 2;
  exitSign(layer, hall, middle - 10, top(middle) - 15);
}

function ledLine(painter: Painter, trace: () => void) {
  const { layer, hall } = painter;
  layer.lineCap = 'round';
  layer.strokeStyle = popcornAlpha(hall.blueLedHalo, 0.25);
  layer.lineWidth = 6;
  layer.beginPath();
  trace();
  layer.stroke();
  layer.strokeStyle = hall.blueLed;
  layer.lineWidth = 1.5;
  layer.beginPath();
  trace();
  layer.stroke();
}

function aisleLights(painter: Painter) {
  const { layer, hall, size } = painter;
  for (const row of [...hallRows('blue', size), hallFrontRow('blue', size)]) {
    const first = row.seats[0];
    const last = row.seats.at(-1);
    if (first === undefined || last === undefined) continue;
    for (const x of [first - 9 * row.scale, last + row.seatWidth + 9 * row.scale]) {
      if (x < 2 || x > size.width - 2) continue;
      glow(layer, x, row.top + row.seatHeight, 7 * row.scale, hall.blueLed, 0.7);
      layer.fillStyle = hall.blueAisleLight;
      dot(layer, x, row.top + row.seatHeight, 1.3 * row.scale + 0.3);
    }
  }
}

function paintBlueLights(painter: Painter) {
  const { layer, geometry, size } = painter;
  for (const side of [-1, 1] as const) {
    const back = side < 0 ? geometry.left : geometry.right;
    const edge = side < 0 ? 0 : size.width;
    ledLine(painter, () => {
      layer.moveTo(back, LED_Y);
      layer.lineTo(edge, hallPerspectiveY(geometry, size.width, edge, LED_Y));
    });
  }
  ledLine(painter, () => {
    layer.moveTo(geometry.left + 4, LED_Y);
    layer.lineTo(geometry.right - 4, LED_Y);
  });
  exitDoor(painter);
  aisleLights(painter);
}

function skyAt(hall: PopcornHallPaint, light: number): [string, string, string] {
  const t = (1 - light) / SKY_SPAN;
  const evening = Math.min(1, t / SKY_SUNSET_SHARE);
  const night = Math.max(0, (t - SKY_SUNSET_SHARE) / (1 - SKY_SUNSET_SHARE));
  const sunset = [hall.openSunsetTop, hall.openSunsetMiddle, hall.openSunsetLow];
  const dusk = [hall.openDuskTop, hall.openDuskMiddle, hall.openDuskLow];
  const dark = [hall.openNightTop, hall.openNightMiddle, hall.openNightLow];
  const at = (index: number) =>
    night > 0
      ? popcornMix(dusk[index] ?? '', dark[index] ?? '', night)
      : popcornMix(sunset[index] ?? '', dusk[index] ?? '', evening);
  return [at(0), at(1), at(2)];
}

function hills(painter: Painter, base: number, height: number, seed: number) {
  const { layer, size } = painter;
  layer.beginPath();
  layer.moveTo(0, base + 2);
  for (let x = 0; x <= size.width + 8; x += 8) {
    const wave = Math.sin(x / 70 + seed) * 0.6 + Math.sin(x / 31 + seed * 2.3) * 0.4;
    layer.lineTo(x, base - height * (0.5 + 0.5 * wave));
  }
  layer.lineTo(size.width, base + 2);
  layer.closePath();
  layer.fill();
}

function pine(layer: Ctx, x: number, base: number, height: number) {
  layer.fillRect(x - height * 0.05, base - height * 0.12, height * 0.1, height * 0.14);
  for (const [top, bottom, spread] of [
    [1, 0.55, 0.26],
    [0.75, 0.3, 0.34],
    [0.5, 0.1, 0.42],
  ] as const)
    polygon(layer, [
      [x, base - height * top],
      [x + height * spread, base - height * bottom],
      [x - height * spread, base - height * bottom],
    ]);
}

function sunAndMoon(painter: Painter, horizon: number, skyTop: string) {
  const { layer, hall, size, light } = painter;
  const sun = Math.max(0, (light - 0.4) / 0.6);
  if (sun > 0) {
    glow(layer, size.width * 0.9, horizon - 34, 56, hall.openSunGlow, 0.6 * sun);
    layer.fillStyle = popcornAlpha(hall.openSun, sun);
    dot(layer, size.width * 0.9, horizon - 34, 12);
  }
  const night = Math.max(0, Math.min(1, (0.45 - light) / 0.25));
  if (night <= 0) return;
  glow(layer, size.width * 0.09, 34, 30, hall.openMoonGlow, 0.25 * night);
  layer.fillStyle = popcornAlpha(hall.openMoon, night);
  dot(layer, size.width * 0.09, 34, 9);
  layer.fillStyle = popcornAlpha(skyTop, night);
  dot(layer, size.width * 0.09 + 4, 31, 8);
}

function paintOpen(painter: Painter) {
  const { layer, geometry, hall, size, light } = painter;
  const { screen } = geometry;
  const horizon = geometry.floor - 4;
  const dark = 1 - light;
  const [top, middle, low] = skyAt(hall, light);
  const sky = layer.createLinearGradient(0, 0, 0, horizon);
  sky.addColorStop(0, top);
  sky.addColorStop(0.6, middle);
  sky.addColorStop(1, low);
  layer.fillStyle = sky;
  layer.fillRect(0, 0, size.width, size.height);
  sunAndMoon(painter, horizon, top);
  layer.fillStyle = popcornMix(hall.openHillFarDay, hall.openHillFarNight, dark);
  hills(painter, horizon, 24, 0.4);
  layer.fillStyle = popcornMix(hall.openHillNearDay, hall.openHillNearNight, dark);
  hills(painter, horizon, 12, 2.1);
  const grass = layer.createLinearGradient(0, horizon, 0, size.groundY);
  grass.addColorStop(0, popcornMix(hall.openGrassTopDay, hall.openGrassTopNight, dark));
  grass.addColorStop(1, popcornMix(hall.openGrassBottomDay, hall.openGrassBottomNight, dark));
  layer.fillStyle = grass;
  layer.fillRect(0, horizon, size.width, size.height - horizon);
  layer.fillStyle = popcornMix(hall.openPineDay, hall.openPineNight, dark);
  for (const [x, height] of [
    [14, 66],
    [44, 48],
    [size.width - 18, 70],
    [size.width - 50, 46],
  ] as const)
    pine(layer, x, horizon + 6, height);
  layer.fillStyle = hall.openPost;
  for (const x of [screen.x + 26, screen.x + screen.width - 30])
    layer.fillRect(x, screen.y + screen.height, 4, horizon + 4 - screen.y - screen.height);
  layer.fillStyle = hall.openScreenFrame;
  roundRect(layer, screen.x - 4, screen.y - 4, screen.width + 8, screen.height + 8, 3);
}

function lightPole(painter: Painter, x: number, base: number) {
  const { layer, hall } = painter;
  layer.fillStyle = hall.openPost;
  layer.fillRect(x - 1.5, 4, 3, base - 4);
  layer.fillRect(x - 4, base - 1, 8, 2);
}

function stringLights(
  painter: Painter,
  from: { x: number; y: number },
  to: { x: number; y: number }
) {
  const { layer, hall, light } = painter;
  const sag = 14;
  const point = (t: number) => ({
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t + sag * 4 * t * (1 - t),
  });
  layer.strokeStyle = hall.openWire;
  layer.lineWidth = 1;
  layer.beginPath();
  for (let step = 0; step <= WIRE_STEPS; step += 1) {
    const { x, y } = point(step / WIRE_STEPS);
    if (step === 0) layer.moveTo(x, y);
    else layer.lineTo(x, y);
  }
  layer.stroke();
  const lit = 0.45 + 0.55 * light;
  for (let index = 1; index < BULBS; index += 1) {
    const { x, y } = point(index / BULBS);
    glow(layer, x, y + 3, 10, hall.openBulbGlow, 0.55 * lit);
    layer.fillStyle = popcornMix(hall.openBulbOff, hall.openBulbOn, lit);
    dot(layer, x, y + 3, 2.2);
  }
}

function paintOpenLights(painter: Painter) {
  const { geometry, size } = painter;
  const { screen } = geometry;
  const base = geometry.floor + 22;
  lightPole(painter, 30, base);
  lightPole(painter, size.width - 30, base);
  stringLights(painter, { x: 30, y: 6 }, { x: screen.x - 4, y: screen.y - 2 });
  stringLights(
    painter,
    { x: screen.x + screen.width + 4, y: screen.y - 2 },
    { x: size.width - 30, y: 6 }
  );
}

function deckChair(painter: Painter, x: number, top: number, scale: number) {
  const { layer, hall, shade } = painter;
  layer.save();
  layer.translate(x, top);
  layer.scale(scale, scale);
  for (let index = 0; index < DECK_STRIPES; index += 1) {
    layer.fillStyle = shade(index % 2 === 0 ? hall.openDeckStripe : hall.openDeckCloth);
    const topLeft = 5 + index * 6;
    const bottomLeft = 9 + index * 4.4;
    polygon(layer, [
      [topLeft, 3],
      [topLeft + 6, 3],
      [bottomLeft + 4.4, 17],
      [bottomLeft, 17],
    ]);
  }
  layer.fillStyle = shade(hall.openDeckWood);
  layer.fillRect(3, 1, 34, 3);
  layer.fillRect(1, 12, 9, 2);
  layer.fillRect(30, 12, 9, 2);
  layer.fillRect(3, 14, 2, 8);
  layer.fillRect(35, 14, 2, 8);
  layer.restore();
}

function paintSeats(painter: Painter, room: PopcornRoom) {
  const { layer, hall, size, shade } = painter;
  const front = hallFrontRow(room, size);
  if (room === 'open') {
    for (const row of [...hallRows(room, size), front])
      for (const x of row.seats) deckChair(painter, x, row.top, row.scale);
    return;
  }
  const look = indoorLook(hall, room);
  for (const row of hallRows(room, size)) {
    for (const x of row.seats) {
      layer.fillStyle = shade(look.rowSeat);
      roundRect(layer, x, row.top, row.seatWidth, row.seatHeight, ROW_SEAT_RADIUS * row.scale);
      layer.fillStyle = shade(look.seatEdge);
      withAlpha(layer, SEAT_EDGE.alpha, () =>
        layer.fillRect(
          x + SEAT_EDGE.x * row.scale,
          row.top + SEAT_EDGE.y * row.scale,
          SEAT_EDGE.width * row.scale,
          SEAT_EDGE.height * row.scale
        )
      );
    }
  }
  for (const x of front.seats) {
    layer.fillStyle = shade(look.seat);
    roundRect(layer, x, front.top, FRONT_SEAT.width, FRONT_SEAT.height, FRONT_SEAT.radius);
    layer.fillStyle = shade(look.seatEdge);
    layer.fillRect(x + SEAT_EDGE.x, front.top + SEAT_EDGE.y, SEAT_EDGE.width, SEAT_EDGE.height);
  }
}

function veil(layer: Ctx, size: Size, screen: HallScreen, fill: string | CanvasGradient) {
  layer.fillStyle = fill;
  layer.beginPath();
  layer.rect(0, 0, size.width, size.groundY);
  layer.rect(screen.x, screen.y, screen.width, screen.height);
  layer.fill('evenodd');
}

function spill(painter: Painter, tint: PopcornTint) {
  const { layer, size, geometry, light } = painter;
  const strength = SPILL_STRENGTH * (1 - light) * tint.strength;
  if (strength <= 0) return;
  const { screen } = geometry;
  const x = screen.x + screen.width / 2;
  const y = screen.y + screen.height * SPILL.centreY;
  const halo = layer.createRadialGradient(
    x,
    y,
    screen.height * SPILL.inner,
    x,
    y,
    size.width * SPILL.outer
  );
  halo.addColorStop(0, popcornAlpha(tint.color, strength));
  halo.addColorStop(1, popcornAlpha(tint.color, 0));
  veil(layer, size, screen, halo);
}

export type HallBackdrop = { room: PopcornRoom; light: number; tint: PopcornTint | null };

export function paintHallBackdrop(
  layer: Ctx,
  hall: PopcornHallPaint,
  size: Size,
  { room, light, tint }: HallBackdrop
) {
  const geometry = hallGeometry(size);
  const darkness = hallDarkness(room, light);
  const painter: Painter = {
    layer,
    hall,
    size,
    geometry,
    light,
    shade: (color) => popcornMix(color, hall.night, darkness),
  };
  layer.fillStyle = hall.night;
  layer.fillRect(0, 0, size.width, size.height);
  if (room === 'blue') paintBlue(painter);
  else if (room === 'open') paintOpen(painter);
  else paintPalace(painter);
  if (darkness > 0)
    withAlpha(layer, darkness, () => veil(layer, size, geometry.screen, hall.night));
  if (tint) spill(painter, tint);
  paintSeats(painter, room);
  if (room === 'blue') paintBlueLights(painter);
  else if (room === 'open') paintOpenLights(painter);
  else paintPalaceLights(painter);
}
