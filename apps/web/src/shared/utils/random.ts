const UINT32_RANGE = 2 ** 32;
const UINT32_MAX = 0xffffffff;

function randomUint32(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0]!;
}

export function randomIndex(length: number): number {
  const unbiasedLimit = UINT32_RANGE - (UINT32_RANGE % length);
  let draw = randomUint32();
  while (draw >= unbiasedLimit) draw = randomUint32();
  return draw % length;
}

export function randomCenteredUnit(): number {
  return randomUint32() / UINT32_MAX - 0.5;
}

const MAX_RANDOM_VALUES_PER_CALL = 65_536 / Uint32Array.BYTES_PER_ELEMENT;

export function randomSignedUnits(count: number): Float32Array {
  const draws = new Uint32Array(count);
  for (let start = 0; start < count; start += MAX_RANDOM_VALUES_PER_CALL) {
    crypto.getRandomValues(draws.subarray(start, start + MAX_RANDOM_VALUES_PER_CALL));
  }
  return Float32Array.from(draws, (draw) => (draw / UINT32_MAX) * 2 - 1);
}
